"""Dedicated real-time software simulation engine for Apex TwinBMS."""

from __future__ import annotations

import asyncio
import logging
import math
import random
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from app.config import settings
from app.database.supabase_db import db_manager
from app.models.seed_data import (
    build_historical_telemetry,
    build_initial_device_logs,
    build_initial_devices,
    build_initial_rooms,
    build_initial_settings,
)
from app.schemas.models import ScenarioId
from app.services.ai_optimizer import ai_optimizer
from app.websocket.manager import ws_manager

logger = logging.getLogger("twinbms.sim")


class SimulationEngine:
    def __init__(self) -> None:
        self.running: bool = True
        self.speed: float = 1.0
        self.scenario: ScenarioId = "normal"
        self.tick_count: int = 0
        self.sim_clock: datetime = datetime.now(timezone.utc).replace(hour=13, minute=30, second=0, microsecond=0)
        self.outdoor_temp_c: float = 26.4
        self.outdoor_humidity_pct: float = 48.0
        self.solar_generation_kw: float = 14.2
        self._task: asyncio.Task | None = None
        self._rng = random.Random(108)
        self._lock = asyncio.Lock()
        self._alert_cooldowns: dict[str, int] = {}

        # In-memory working mirrors backed by Supabase
        self.settings: dict[str, Any] = build_initial_settings()
        self.rooms: list[dict[str, Any]] = []
        self.devices: list[dict[str, Any]] = []

    async def initialize(self) -> None:
        """Load persisted state from Supabase or seed initial building & 30-day history."""
        existing_settings = await db_manager.fetch_one("building_settings", filters={"id": "default"})
        if existing_settings:
            existing_settings.pop("id", None)
            existing_settings.pop("updated_at", None)
            self.settings = existing_settings
            self.speed = float(existing_settings.get("simulation_speed", 1.0))
        else:
            self.settings = build_initial_settings()
            await db_manager.upsert_one("building_settings", {"id": "default", **self.settings})

        rooms = await db_manager.fetch_all("rooms", limit=50)
        if rooms:
            self.rooms = sorted(rooms, key=lambda r: (r["floor"], r["id"]))
        else:
            self.rooms = build_initial_rooms()
            await db_manager.upsert_many("rooms", [dict(r) for r in self.rooms])

        devices = await db_manager.fetch_all("devices", limit=200)
        if devices:
            self.devices = sorted(devices, key=lambda d: (d["floor"], d["room_id"], d["type"]))
        else:
            self.devices = build_initial_devices()
            await db_manager.upsert_many("devices", [dict(d) for d in self.devices])

        logs_count = await db_manager.count("device_logs")
        if logs_count == 0:
            seed_logs = build_initial_device_logs(self.devices)
            if seed_logs:
                await db_manager.insert_many("device_logs", seed_logs)

        hist_count = await db_manager.count("telemetry_history")
        if hist_count == 0:
            history_docs = build_historical_telemetry(days=30)
            await db_manager.insert_many("telemetry_history", history_docs)
            logger.info("Seeded %d historical telemetry rows into Supabase.", len(history_docs))

        alerts_count = await db_manager.count("alerts")
        if alerts_count == 0:
            await self._create_alert(
                room=self.rooms[7],  # F2-MEET idle lighting
                category="energy_waste",
                severity="info",
                title="Unoccupied Lighting Detected",
                description="Systems Collaboration Hub has 0 occupants with Smart LED Array active.",
                metric_value=0.17,
                threshold_value=0.05,
            )

        await ai_optimizer.train_from_history()
        await db_manager.save_snapshot()

    def start_loop(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run_loop())

    async def stop_loop(self) -> None:
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass

    async def _run_loop(self) -> None:
        while True:
            try:
                sleep_sec = max(0.4, settings.default_sim_tick_sec / max(0.5, self.speed))
                await asyncio.sleep(sleep_sec)
                if self.running:
                    await self.step_simulation()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.exception("Simulation tick error: %s", exc)
                await asyncio.sleep(2.0)

    def get_state(self) -> dict[str, Any]:
        return {
            "running": self.running,
            "speed": self.speed,
            "scenario": self.scenario,
            "tick_count": self.tick_count,
            "simulated_clock": self.sim_clock.isoformat(),
            "outdoor_temp_c": round(self.outdoor_temp_c, 1),
            "outdoor_humidity_pct": round(self.outdoor_humidity_pct, 1),
            "solar_generation_kw": round(self.solar_generation_kw, 2),
            "data_label": "DEMO / SIMULATED DATA",
        }

    async def apply_scenario(self, scenario: ScenarioId) -> dict[str, Any]:
        async with self._lock:
            self.scenario = scenario
            self._alert_cooldowns.clear()
            now_iso = datetime.now(timezone.utc).isoformat()

            # Reset fire flags when switching away from fire_drill
            for r in self.rooms:
                if scenario != "fire_drill":
                    r["fire_detected"] = False
                    r["smoke_level"] = 0.0
                    if r["temperature"] > 34.0:
                        r["temperature"] = 23.5

            if scenario == "normal":
                self.outdoor_temp_c = 26.2
                self.outdoor_humidity_pct = 47.0
                for r in self.rooms:
                    r["aqi"] = 27.0 if r["zone"] != "lab" else 34.0
                    r["co2_ppm"] = min(r["co2_ppm"], 680.0)
            elif scenario == "peak_load":
                self.outdoor_temp_c = 34.8
                self.outdoor_humidity_pct = 58.0
                for r in self.rooms:
                    r["occupancy"] = min(r["capacity"], max(r["occupancy"], int(r["capacity"] * 0.85)))
                for d in self.devices:
                    if d["type"] in ("ac", "hvac", "light"):
                        d["is_on"] = True
                        d["status"] = "online"
                        d["level"] = 100
                        d["last_changed"] = now_iso
            elif scenario == "fire_drill":
                target = next((r for r in self.rooms if r["id"] == "F2-LAB"), self.rooms[0])
                target["fire_detected"] = True
                target["temperature"] = 48.5
                target["smoke_level"] = 86.0
                target["aqi"] = 215.0
                await self._create_alert(
                    room=target,
                    category="fire_detection",
                    severity="critical",
                    title="SIMULATED FIRE & SMOKE ALARM",
                    description=f"Thermal spike ({target['temperature']:.1f}°C) & smoke optical density triggered in {target['name']}.",
                    metric_value=target["temperature"],
                    threshold_value=self.settings["thresholds"]["fire_temp_c"],
                )
            elif scenario == "co2_surge":
                for rid in ("F1-CONF", "F3-BOARD"):
                    r = next((rm for rm in self.rooms if rm["id"] == rid), None)
                    if r:
                        r["occupancy"] = max(16, int(r["capacity"] * 0.9))
                        r["co2_ppm"] = 1180.0
                    for d in self.devices:
                        if d["room_id"] == rid and d["type"] in ("fan", "hvac"):
                            d["is_on"] = False
                            d["status"] = "standby"
                            d["current_kw"] = 0.0
                            d["last_changed"] = now_iso
            elif scenario == "energy_waste":
                for rid in ("F2-OPEN", "F2-MEET", "F3-BOARD"):
                    r = next((rm for rm in self.rooms if rm["id"] == rid), None)
                    if r:
                        r["occupancy"] = 0
                    for d in self.devices:
                        if d["room_id"] == rid and d["type"] in ("light", "ac"):
                            d["is_on"] = True
                            d["status"] = "online"
                            d["level"] = 100
                            if d["type"] == "ac":
                                d["target_temp"] = 18.5
                            d["last_changed"] = now_iso

            await self._sync_rooms_and_devices_to_db()
            payload = await self.build_live_snapshot()
            await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})
            return self.get_state()

    async def reset_simulation(self) -> dict[str, Any]:
        async with self._lock:
            self.scenario = "normal"
            self.tick_count = 0
            self.sim_clock = datetime.now(timezone.utc).replace(hour=13, minute=30, second=0, microsecond=0)
            self.outdoor_temp_c = 26.4
            self.outdoor_humidity_pct = 48.0
            self.rooms = build_initial_rooms()
            self.devices = build_initial_devices()
            self._alert_cooldowns.clear()
            ai_optimizer.applied_ids.clear()

            await db_manager.upsert_many("rooms", [dict(r) for r in self.rooms])
            await db_manager.upsert_many("devices", [dict(d) for d in self.devices])
            await db_manager.update_where("alerts", {"resolved": False}, {"resolved": True})
            await db_manager.save_snapshot()

            payload = await self.build_live_snapshot()
            await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})
            return self.get_state()

    async def step_simulation(self) -> None:
        async with self._lock:
            self.tick_count += 1
            self.sim_clock = self.sim_clock + timedelta(minutes=5)
            hr = self.sim_clock.hour + self.sim_clock.minute / 60.0

            # Outdoor weather drift
            base_out = 33.5 if self.scenario == "peak_load" else 25.0
            self.outdoor_temp_c = round(
                base_out + 4.2 * math.sin((hr - 8.0) * math.pi / 12.0) + self._rng.uniform(-0.15, 0.15),
                1,
            )
            self.outdoor_humidity_pct = round(
                max(28.0, min(78.0, self.outdoor_humidity_pct + self._rng.uniform(-0.6, 0.6))),
                1,
            )
            sun_factor = max(0.0, math.sin((hr - 6.0) * math.pi / 12.0))
            self.solar_generation_kw = round(18.5 * sun_factor + self._rng.uniform(-0.4, 0.4), 2)

            thresholds = self.settings["thresholds"]
            devices_by_room: dict[str, list[dict[str, Any]]] = {}
            for d in self.devices:
                devices_by_room.setdefault(d["room_id"], []).append(d)

            for room in self.rooms:
                rid = room["id"]
                devs = devices_by_room.get(rid, [])
                light_dev = next((d for d in devs if d["type"] == "light"), None)
                ac_dev = next((d for d in devs if d["type"] == "ac"), None)
                fan_dev = next((d for d in devs if d["type"] == "fan"), None)
                hvac_dev = next((d for d in devs if d["type"] == "hvac"), None)

                # Occupancy stochastic drift
                if self.scenario == "energy_waste" and rid in ("F2-OPEN", "F2-MEET", "F3-BOARD"):
                    room["occupancy"] = 0
                elif self.scenario == "co2_surge" and rid in ("F1-CONF", "F3-BOARD"):
                    room["occupancy"] = max(15, int(room["capacity"] * 0.85))
                elif room["zone"] not in ("critical", "utility"):
                    delta_occ = self._rng.choice([-1, 0, 0, 0, 1])
                    room["occupancy"] = max(0, min(room["capacity"], room["occupancy"] + delta_occ))

                occ = room["occupancy"]

                # Thermal dynamics
                ac_on = bool(ac_dev and ac_dev["is_on"])
                hvac_on = bool(hvac_dev and hvac_dev["is_on"])
                fan_on = bool(fan_dev and fan_dev["is_on"])
                light_on = bool(light_dev and light_dev["is_on"])

                ac_target = float(ac_dev["target_temp"]) if (ac_dev and ac_dev.get("target_temp")) else float(room["target_temp"])
                heat_gain = 0.035 * occ + 0.025 * (self.outdoor_temp_c - room["temperature"])
                if room["zone"] == "critical":
                    heat_gain += 0.36
                if self.scenario == "fire_drill" and rid == "F2-LAB":
                    room["fire_detected"] = True
                    room["temperature"] = round(min(68.0, room["temperature"] + self._rng.uniform(0.6, 1.4)), 1)
                    room["smoke_level"] = round(min(100.0, room["smoke_level"] + self._rng.uniform(1.5, 4.0)), 1)
                    room["aqi"] = round(min(300.0, room["aqi"] + self._rng.uniform(4.0, 9.0)), 1)
                else:
                    cooling_pull = 0.0
                    if ac_on:
                        cooling_pull += 0.24 * (room["temperature"] - ac_target)
                    if hvac_on:
                        cooling_pull += 0.07 * (room["temperature"] - 22.0)
                    new_temp = room["temperature"] + heat_gain - cooling_pull + self._rng.uniform(-0.08, 0.08)
                    room["temperature"] = round(max(16.5, min(39.0, new_temp)), 1)
                    room["smoke_level"] = round(max(0.0, room["smoke_level"] - 5.0), 1)
                    target_aqi = 24.0 + (occ * 0.45) + (12.0 if not hvac_on else 0.0)
                    room["aqi"] = round(room["aqi"] + 0.2 * (target_aqi - room["aqi"]) + self._rng.uniform(-0.8, 0.8), 1)

                # Humidity
                target_hum = self.outdoor_humidity_pct * 0.68 + occ * 0.35 - (4.5 if ac_on else 0.0)
                room["humidity"] = round(
                    max(25.0, min(85.0, room["humidity"] + 0.15 * (target_hum - room["humidity"]) + self._rng.uniform(-0.3, 0.3))),
                    1,
                )

                # CO2 ppm
                vent_rate = (0.28 if hvac_on else 0.04) + (0.18 if fan_on else 0.0)
                co2_gen = occ * 18.0
                steady_co2 = 420.0 + (co2_gen / max(0.08, vent_rate)) * 0.22
                room["co2_ppm"] = round(
                    max(400.0, min(2200.0, room["co2_ppm"] + 0.22 * (steady_co2 - room["co2_ppm"]) + self._rng.uniform(-6.0, 6.0))),
                    0,
                )

                # Update each virtual device live kW draw
                room_kw = 0.08 + 0.03 * occ + (1.75 if room["zone"] == "critical" else 0.0)
                for dev in devs:
                    if dev["status"] == "fault":
                        dev["current_kw"] = 0.0
                        continue
                    if not dev["is_on"]:
                        dev["current_kw"] = 0.0
                        continue
                    if dev["type"] == "ac":
                        delta = max(0.0, room["temperature"] - ac_target)
                        load_factor = min(1.25, 0.48 + 0.14 * delta)
                        dev["current_kw"] = round(dev["rated_kw"] * load_factor, 2)
                    else:
                        level_scale = max(0.25, dev.get("level", 85) / 100.0)
                        dev["current_kw"] = round(dev["rated_kw"] * level_scale, 2)
                    room_kw += dev["current_kw"]

                room["energy_kw"] = round(room_kw, 2)
                room["daily_kwh"] = round(room["daily_kwh"] + room_kw * (5.0 / 60.0), 2)

                # Evaluate room status & thresholds
                await self._evaluate_room_alerts(room, thresholds)

            await self._sync_rooms_and_devices_to_db()

            # Persist historical telemetry every 3 ticks (~6s)
            if self.tick_count % 3 == 0:
                await self._persist_telemetry_batch()

            if self.tick_count % 10 == 0:
                await db_manager.save_snapshot()

            payload = await self.build_live_snapshot()
            await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})

    async def _evaluate_room_alerts(self, room: dict[str, Any], thresholds: dict[str, Any]) -> None:
        rid = room["id"]
        status = "optimal"

        if room["fire_detected"] or room["temperature"] >= thresholds["fire_temp_c"]:
            status = "critical"
            await self._maybe_emit_alert(
                key=f"fire:{rid}",
                room=room,
                category="fire_detection",
                severity="critical",
                title="SIMULATED FIRE ALARM",
                description=f"Critical thermal signature ({room['temperature']}°C) and smoke in {room['name']}.",
                metric=room["temperature"],
                limit=thresholds["fire_temp_c"],
            )
        elif room["temperature"] >= thresholds["max_temp_c"]:
            status = "warning"
            await self._maybe_emit_alert(
                key=f"temp:{rid}",
                room=room,
                category="high_temperature",
                severity="warning",
                title="High Zone Temperature",
                description=f"Temperature reached {room['temperature']}°C (limit {thresholds['max_temp_c']}°C).",
                metric=room["temperature"],
                limit=thresholds["max_temp_c"],
            )

        if room["co2_ppm"] >= thresholds["max_co2_ppm"]:
            if status != "critical":
                status = "warning"
            await self._maybe_emit_alert(
                key=f"co2:{rid}",
                room=room,
                category="excessive_co2",
                severity="warning" if room["co2_ppm"] < 1400 else "critical",
                title="Excessive CO2 Concentration",
                description=f"Indoor CO2 at {room['co2_ppm']:.0f} ppm in {room['name']} (limit {thresholds['max_co2_ppm']:.0f} ppm).",
                metric=room["co2_ppm"],
                limit=thresholds["max_co2_ppm"],
            )

        if room["energy_kw"] >= thresholds["abnormal_room_kw"]:
            if status == "optimal":
                status = "elevated"
            await self._maybe_emit_alert(
                key=f"kw:{rid}",
                room=room,
                category="abnormal_energy",
                severity="warning",
                title="Abnormal Power Draw",
                description=f"{room['name']} drawing {room['energy_kw']:.2f} kW above nominal threshold ({thresholds['abnormal_room_kw']} kW).",
                metric=room["energy_kw"],
                limit=thresholds["abnormal_room_kw"],
            )

        if room["humidity"] >= thresholds["max_humidity_pct"] and status == "optimal":
            status = "elevated"

        room["status"] = status

    async def _maybe_emit_alert(
        self,
        key: str,
        room: dict[str, Any],
        category: str,
        severity: str,
        title: str,
        description: str,
        metric: float,
        limit: float,
    ) -> None:
        last_tick = self._alert_cooldowns.get(key, -999)
        if self.tick_count - last_tick < 12:
            return
        self._alert_cooldowns[key] = self.tick_count
        await self._create_alert(room, category, severity, title, description, metric, limit)

    async def _create_alert(
        self,
        room: dict[str, Any],
        category: str,
        severity: str,
        title: str,
        description: str,
        metric_value: float,
        threshold_value: float,
    ) -> dict[str, Any]:
        alert = {
            "id": f"ALT-{uuid.uuid4().hex[:8].upper()}",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "room_id": room["id"],
            "room_name": room["name"],
            "floor": room["floor"],
            "category": category,
            "severity": severity,
            "title": title,
            "description": description,
            "metric_value": round(float(metric_value), 2),
            "threshold_value": round(float(threshold_value), 2),
            "acknowledged": False,
            "acknowledged_at": None,
            "resolved": False,
            "simulated": True,
        }
        await db_manager.insert_one("alerts", dict(alert))
        return alert

    async def _sync_rooms_and_devices_to_db(self) -> None:
        await db_manager.upsert_many("rooms", [dict(r) for r in self.rooms])
        await db_manager.upsert_many("devices", [dict(d) for d in self.devices])

    async def _persist_telemetry_batch(self) -> None:
        ts = datetime.now(timezone.utc).isoformat()
        hr = self.sim_clock.hour
        dow = self.sim_clock.weekday()
        devices_by_room: dict[str, list[dict[str, Any]]] = {}
        for d in self.devices:
            devices_by_room.setdefault(d["room_id"], []).append(d)

        docs = []
        for r in self.rooms:
            devs = devices_by_room.get(r["id"], [])
            docs.append(
                {
                    "timestamp": ts,
                    "hour": hr,
                    "day_of_week": dow,
                    "room_id": r["id"],
                    "room_name": r["name"],
                    "floor": r["floor"],
                    "zone": r["zone"],
                    "area_sqm": r["area_sqm"],
                    "occupancy": r["occupancy"],
                    "temperature": r["temperature"],
                    "humidity": r["humidity"],
                    "co2_ppm": r["co2_ppm"],
                    "outdoor_temp": self.outdoor_temp_c,
                    "lights_on": 1 if any(d["type"] == "light" and d["is_on"] for d in devs) else 0,
                    "ac_on": 1 if any(d["type"] == "ac" and d["is_on"] for d in devs) else 0,
                    "hvac_on": 1 if any(d["type"] == "hvac" and d["is_on"] for d in devs) else 0,
                    "energy_kw": r["energy_kw"],
                    "energy_kwh_6h": round(r["energy_kw"] * 0.25, 3),
                    "simulated": True,
                }
            )
        if docs:
            await db_manager.insert_many("telemetry_history", docs)

    async def toggle_device(
        self,
        device_id: str,
        is_on: bool | None = None,
        level: int | None = None,
        target_temp: float | None = None,
        source: str = "manual_operator",
    ) -> dict[str, Any] | None:
        async with self._lock:
            dev = next((d for d in self.devices if d["id"] == device_id), None)
            if dev is None:
                return None

            prev_state = f"{'ON' if dev['is_on'] else 'OFF'}" + (
                f" ({dev['target_temp']}°C)" if dev.get("target_temp") else ""
            )

            if is_on is not None:
                dev["is_on"] = is_on
            elif level is None and target_temp is None:
                dev["is_on"] = not dev["is_on"]

            if level is not None:
                dev["level"] = level
                if level == 0:
                    dev["is_on"] = False
                elif is_on is None:
                    dev["is_on"] = True

            if target_temp is not None and dev["type"] == "ac":
                dev["target_temp"] = round(target_temp, 1)

            dev["status"] = "online" if dev["is_on"] else "standby"
            if dev["is_on"] and dev["level"] == 0:
                dev["level"] = 85
            dev["current_kw"] = round(dev["rated_kw"] * max(0.3, dev["level"] / 100.0), 2) if dev["is_on"] else 0.0
            dev["last_changed"] = datetime.now(timezone.utc).isoformat()

            new_state = f"{'ON' if dev['is_on'] else 'OFF'}" + (
                f" ({dev['target_temp']}°C)" if dev.get("target_temp") else ""
            )

            # Recompute owning room energy immediately
            room = next((r for r in self.rooms if r["id"] == dev["room_id"]), None)
            if room:
                if target_temp is not None and dev["type"] == "ac":
                    room["target_temp"] = round(target_temp, 1)
                room_devs = [d for d in self.devices if d["room_id"] == room["id"]]
                base_load = 0.08 + 0.03 * room["occupancy"] + (1.75 if room["zone"] == "critical" else 0.0)
                room["energy_kw"] = round(base_load + sum(d["current_kw"] for d in room_devs), 2)
                await db_manager.upsert_one("rooms", dict(room))

            await db_manager.upsert_one("devices", dict(dev))

            log_entry = {
                "id": f"LOG-{uuid.uuid4().hex[:8].upper()}",
                "timestamp": dev["last_changed"],
                "device_id": dev["id"],
                "device_name": dev["name"],
                "device_type": dev["type"],
                "room_id": dev["room_id"],
                "room_name": dev["room_name"],
                "action": "setpoint_update" if target_temp is not None else "power_toggle",
                "previous_state": prev_state,
                "new_state": new_state,
                "source": source,
            }
            await db_manager.insert_one("device_logs", dict(log_entry))
            await db_manager.save_snapshot()

            payload = await self.build_live_snapshot()
            await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})
            return dev

    async def build_live_snapshot(self) -> dict[str, Any]:
        alerts = await db_manager.fetch_all("alerts", order_desc="timestamp", limit=50)
        unack_alerts = [a for a in alerts if not a.get("acknowledged")]

        total_kw = round(sum(r["energy_kw"] for r in self.rooms), 2)
        avg_temp = round(sum(r["temperature"] for r in self.rooms) / max(1, len(self.rooms)), 1)
        avg_hum = round(sum(r["humidity"] for r in self.rooms) / max(1, len(self.rooms)), 1)
        avg_co2 = round(sum(r["co2_ppm"] for r in self.rooms) / max(1, len(self.rooms)), 0)
        occupied_rooms = sum(1 for r in self.rooms if r["occupancy"] > 0)
        total_occupants = sum(r["occupancy"] for r in self.rooms)
        active_devices = sum(1 for d in self.devices if d["is_on"])

        critical_count = sum(1 for a in unack_alerts if a["severity"] == "critical")
        warning_count = sum(1 for a in unack_alerts if a["severity"] == "warning")
        health_score = max(40, 100 - critical_count * 24 - warning_count * 7)
        health_status = "critical" if critical_count > 0 else "degraded" if warning_count > 0 else "nominal"

        return {
            "simulation": self.get_state(),
            "kpis": {
                "total_energy_kw": total_kw,
                "total_daily_kwh": round(sum(r["daily_kwh"] for r in self.rooms), 1),
                "avg_temperature_c": avg_temp,
                "avg_humidity_pct": avg_hum,
                "avg_co2_ppm": avg_co2,
                "occupied_rooms": occupied_rooms,
                "total_rooms": len(self.rooms),
                "total_occupants": total_occupants,
                "active_devices": active_devices,
                "total_devices": len(self.devices),
                "active_alerts": len(unack_alerts),
                "health_score": health_score,
                "health_status": health_status,
            },
            "rooms": self.rooms,
            "devices": self.devices,
            "recent_alerts": alerts[:12],
        }


sim_engine = SimulationEngine()
