"""Deterministic initial building blueprint, virtual devices, and historical telemetry generator."""

from __future__ import annotations

import math
import random
from datetime import datetime, timedelta, timezone
from typing import Any

from app.schemas.models import BuildingSettings

FLOOR_HEIGHT = 4.0

ROOM_BLUEPRINTS: list[dict[str, Any]] = [
    # Floor 1
    {
        "id": "F1-LOBBY",
        "name": "Main Atrium & Reception",
        "floor": 1,
        "zone": "public",
        "area_sqm": 180.0,
        "capacity": 40,
        "base_temp": 22.8,
        "base_humidity": 46.0,
        "base_co2": 540.0,
        "base_occupancy": 18,
        "target_temp": 22.5,
        "spatial": {"x": -5.0, "y": 1.7, "z": -4.6, "width": 13.2, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F1-CONF",
        "name": "Executive Briefing Room",
        "floor": 1,
        "zone": "meeting",
        "area_sqm": 72.0,
        "capacity": 20,
        "base_temp": 22.4,
        "base_humidity": 44.0,
        "base_co2": 620.0,
        "base_occupancy": 11,
        "target_temp": 22.0,
        "spatial": {"x": 6.8, "y": 1.7, "z": -4.6, "width": 9.6, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F1-SEC",
        "name": "Security & BMS Operations",
        "floor": 1,
        "zone": "ops",
        "area_sqm": 54.0,
        "capacity": 10,
        "base_temp": 21.8,
        "base_humidity": 42.0,
        "base_co2": 510.0,
        "base_occupancy": 5,
        "target_temp": 21.5,
        "spatial": {"x": -7.0, "y": 1.7, "z": 4.6, "width": 9.2, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F1-CAFE",
        "name": "Atrium Lounge & Pantry",
        "floor": 1,
        "zone": "amenity",
        "area_sqm": 88.0,
        "capacity": 26,
        "base_temp": 23.2,
        "base_humidity": 49.0,
        "base_co2": 580.0,
        "base_occupancy": 12,
        "target_temp": 22.5,
        "spatial": {"x": 4.8, "y": 1.7, "z": 4.6, "width": 13.6, "depth": 6.0, "height": 3.2},
    },
    # Floor 2
    {
        "id": "F2-OPEN",
        "name": "Engineering Studio",
        "floor": 2,
        "zone": "workspace",
        "area_sqm": 165.0,
        "capacity": 36,
        "base_temp": 23.1,
        "base_humidity": 45.0,
        "base_co2": 640.0,
        "base_occupancy": 24,
        "target_temp": 22.5,
        "spatial": {"x": -4.4, "y": 5.7, "z": -4.6, "width": 14.4, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F2-LAB",
        "name": "IoT & Prototyping Lab",
        "floor": 2,
        "zone": "lab",
        "area_sqm": 76.0,
        "capacity": 14,
        "base_temp": 23.8,
        "base_humidity": 43.0,
        "base_co2": 590.0,
        "base_occupancy": 7,
        "target_temp": 22.0,
        "spatial": {"x": 7.4, "y": 5.7, "z": -4.6, "width": 8.4, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F2-SERVER",
        "name": "Edge Data Center",
        "floor": 2,
        "zone": "critical",
        "area_sqm": 48.0,
        "capacity": 4,
        "base_temp": 20.4,
        "base_humidity": 38.0,
        "base_co2": 450.0,
        "base_occupancy": 1,
        "target_temp": 19.5,
        "spatial": {"x": -6.8, "y": 5.7, "z": 4.6, "width": 9.6, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F2-MEET",
        "name": "Systems Collaboration Hub",
        "floor": 2,
        "zone": "meeting",
        "area_sqm": 60.0,
        "capacity": 18,
        "base_temp": 22.6,
        "base_humidity": 46.0,
        "base_co2": 560.0,
        "base_occupancy": 0,
        "target_temp": 22.5,
        "spatial": {"x": 5.0, "y": 5.7, "z": 4.6, "width": 13.2, "depth": 6.0, "height": 3.2},
    },
    # Floor 3
    {
        "id": "F3-EXEC",
        "name": "Executive Operations Suite",
        "floor": 3,
        "zone": "workspace",
        "area_sqm": 96.0,
        "capacity": 12,
        "base_temp": 22.2,
        "base_humidity": 44.0,
        "base_co2": 495.0,
        "base_occupancy": 6,
        "target_temp": 22.0,
        "spatial": {"x": -6.0, "y": 9.7, "z": -4.6, "width": 11.2, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F3-RND",
        "name": "AI & Simulation Pod",
        "floor": 3,
        "zone": "workspace",
        "area_sqm": 112.0,
        "capacity": 22,
        "base_temp": 22.9,
        "base_humidity": 45.0,
        "base_co2": 610.0,
        "base_occupancy": 14,
        "target_temp": 22.5,
        "spatial": {"x": 5.8, "y": 9.7, "z": -4.6, "width": 11.6, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F3-BOARD",
        "name": "Summit Boardroom",
        "floor": 3,
        "zone": "meeting",
        "area_sqm": 84.0,
        "capacity": 24,
        "base_temp": 22.5,
        "base_humidity": 45.0,
        "base_co2": 520.0,
        "base_occupancy": 0,
        "target_temp": 22.5,
        "spatial": {"x": -4.6, "y": 9.7, "z": 4.6, "width": 14.0, "depth": 6.0, "height": 3.2},
    },
    {
        "id": "F3-SOLAR",
        "name": "Inverter & MEP Utility Bay",
        "floor": 3,
        "zone": "utility",
        "area_sqm": 44.0,
        "capacity": 4,
        "base_temp": 24.4,
        "base_humidity": 41.0,
        "base_co2": 445.0,
        "base_occupancy": 1,
        "target_temp": 23.5,
        "spatial": {"x": 7.2, "y": 9.7, "z": 4.6, "width": 8.8, "depth": 6.0, "height": 3.2},
    },
]


def build_initial_settings() -> dict[str, Any]:
    return BuildingSettings().model_dump()


def build_initial_rooms() -> list[dict[str, Any]]:
    rooms: list[dict[str, Any]] = []
    for bp in ROOM_BLUEPRINTS:
        area_factor = bp["area_sqm"] / 100.0
        occ = bp["base_occupancy"]
        is_occupied = occ > 0 or bp["zone"] in ("critical", "utility", "ops")
        base_kw = round((1.4 * area_factor + (0.45 if is_occupied else 0.12) + (1.8 if bp["zone"] == "critical" else 0.0)), 2)
        rooms.append(
            {
                "id": bp["id"],
                "name": bp["name"],
                "floor": bp["floor"],
                "zone": bp["zone"],
                "area_sqm": bp["area_sqm"],
                "capacity": bp["capacity"],
                "status": "optimal",
                "temperature": bp["base_temp"],
                "humidity": bp["base_humidity"],
                "co2_ppm": bp["base_co2"],
                "aqi": 28.0 if bp["zone"] != "lab" else 34.0,
                "occupancy": occ,
                "energy_kw": base_kw,
                "daily_kwh": round(base_kw * 11.4, 2),
                "target_temp": bp["target_temp"],
                "fire_detected": False,
                "smoke_level": 0.0,
                "spatial": bp["spatial"],
                "simulated": True,
            }
        )
    return rooms


def build_initial_devices() -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc).isoformat()
    devices: list[dict[str, Any]] = []
    for bp in ROOM_BLUEPRINTS:
        rid = bp["id"]
        rname = bp["name"]
        floor = bp["floor"]
        area_scale = max(0.65, bp["area_sqm"] / 100.0)
        occupied = bp["base_occupancy"] > 0
        always_on = bp["zone"] in ("critical", "ops", "public", "utility")

        # Keep F2-MEET intentionally wasting light on initial seed for realistic AI recommendation demo
        light_on = occupied or always_on or rid == "F2-MEET"
        ac_on = occupied or bp["zone"] in ("critical", "ops", "public")
        fan_on = occupied or bp["zone"] in ("critical", "lab")
        hvac_on = bp["zone"] in ("public", "workspace", "critical", "ops", "lab")

        specs = [
            ("light", f"{rid}-LGT", f"{rname} Smart LED Array", round(0.28 * area_scale, 2), light_on, None),
            ("ac", f"{rid}-AC", f"{rname} VRF Climate Unit", round(2.1 * area_scale, 2), ac_on, bp["target_temp"]),
            ("fan", f"{rid}-FAN", f"{rname} EC Circulator", round(0.16 * area_scale, 2), fan_on, None),
            ("hvac", f"{rid}-HVAC", f"{rname} AHU Damper", round(1.35 * area_scale, 2), hvac_on, None),
        ]

        for dtype, did, dname, rated_kw, is_on, target_temp in specs:
            current_kw = round(rated_kw * (0.72 if dtype == "ac" else 0.85), 2) if is_on else 0.0
            devices.append(
                {
                    "id": did,
                    "name": dname,
                    "type": dtype,
                    "room_id": rid,
                    "room_name": rname,
                    "floor": floor,
                    "is_on": is_on,
                    "status": "online" if is_on else "standby",
                    "rated_kw": rated_kw,
                    "current_kw": current_kw,
                    "level": 85 if is_on else 0,
                    "target_temp": target_temp,
                    "last_changed": now,
                    "simulated": True,
                }
            )
    return devices


def build_initial_device_logs(devices: list[dict[str, Any]]) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    logs: list[dict[str, Any]] = []
    for idx, dev in enumerate(devices[:12]):
        ts = (now - timedelta(minutes=(idx + 1) * 14)).isoformat()
        logs.append(
            {
                "id": f"LOG-SEED-{idx + 1:03d}",
                "timestamp": ts,
                "device_id": dev["id"],
                "device_name": dev["name"],
                "device_type": dev["type"],
                "room_id": dev["room_id"],
                "room_name": dev["room_name"],
                "action": "schedule_sync",
                "previous_state": "standby",
                "new_state": "online" if dev["is_on"] else "standby",
                "source": "bms_scheduler",
            }
        )
    return logs


def build_historical_telemetry(days: int = 30) -> list[dict[str, Any]]:
    """Generate deterministic 30-day multi-room historical readings for analytics & ML training."""
    rng = random.Random(42)
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    records: list[dict[str, Any]] = []

    # 4 snapshots per day over 30 days = 120 timestamps * 12 rooms = 1,440 records
    hours_offsets = [3, 9, 14, 19]
    for day_back in range(days, 0, -1):
        day_dt = now - timedelta(days=day_back)
        is_weekend = day_dt.weekday() >= 5
        for hr in hours_offsets:
            ts = day_dt.replace(hour=hr)
            # Diurnal outdoor curve
            outdoor_temp = 20.5 + 7.5 * math.sin((hr - 6) * math.pi / 12.0) + rng.uniform(-0.8, 0.8)
            day_occ_factor = (0.18 if is_weekend else 1.0) * (
                0.15 if hr == 3 else 0.85 if hr == 9 else 0.95 if hr == 14 else 0.42
            )

            for bp in ROOM_BLUEPRINTS:
                occ_ratio = min(1.0, max(0.0, day_occ_factor + rng.uniform(-0.12, 0.14)))
                if bp["zone"] == "critical":
                    occ = 1 if hr in (9, 14) else 0
                elif bp["zone"] == "utility":
                    occ = 1 if hr == 9 else 0
                else:
                    occ = int(round(bp["capacity"] * occ_ratio * 0.65))

                lights_on = 1 if (occ > 0 or bp["zone"] in ("critical", "ops", "public")) else 0
                ac_on = 1 if (occ > 0 or bp["zone"] == "critical" or outdoor_temp > 25.0) else 0
                hvac_on = 1 if (occ > 2 or bp["zone"] in ("critical", "public", "workspace")) else 0

                area_factor = bp["area_sqm"] / 100.0
                cooling_delta = max(0.0, outdoor_temp - bp["target_temp"])
                expected_kw = (
                    (0.28 * area_factor * lights_on)
                    + ((1.15 + 0.12 * cooling_delta) * area_factor * ac_on)
                    + (0.95 * area_factor * hvac_on)
                    + (0.045 * occ)
                    + (1.85 if bp["zone"] == "critical" else 0.18)
                )
                noise = rng.uniform(-0.14, 0.16)
                energy_kw = round(max(0.15, expected_kw + noise), 3)
                temp = round(
                    bp["target_temp"] + (0.4 if ac_on else 1.8) + 0.03 * occ + rng.uniform(-0.35, 0.35),
                    2,
                )
                humidity = round(bp["base_humidity"] + (3.2 if not ac_on else -1.1) + rng.uniform(-2.0, 2.0), 1)
                co2 = round(420.0 + occ * 18.5 + (0.0 if hvac_on else 140.0) + rng.uniform(-15, 25), 0)

                records.append(
                    {
                        "timestamp": ts.isoformat(),
                        "hour": hr,
                        "day_of_week": ts.weekday(),
                        "room_id": bp["id"],
                        "room_name": bp["name"],
                        "floor": bp["floor"],
                        "zone": bp["zone"],
                        "area_sqm": bp["area_sqm"],
                        "occupancy": occ,
                        "temperature": temp,
                        "humidity": humidity,
                        "co2_ppm": co2,
                        "outdoor_temp": round(outdoor_temp, 2),
                        "lights_on": lights_on,
                        "ac_on": ac_on,
                        "hvac_on": hvac_on,
                        "energy_kw": energy_kw,
                        "energy_kwh_6h": round(energy_kw * 6.0, 2),
                        "simulated": True,
                    }
                )
    return records
