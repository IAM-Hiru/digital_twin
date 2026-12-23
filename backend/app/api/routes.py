"""REST API and WebSocket endpoints for Apex TwinBMS."""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from app.database.supabase_db import db_manager
from app.schemas.models import (
    BuildingSettings,
    DeviceToggleRequest,
    RoomConfigUpdate,
    SimulationControlRequest,
)
from app.services.ai_optimizer import ai_optimizer
from app.simulation.engine import sim_engine
from app.websocket.manager import ws_manager

router = APIRouter()


@router.get("/api/health")
async def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "Apex TwinBMS API",
        "database_mode": db_manager.mode,
        "database_endpoint": db_manager.safe_endpoint_label(),
        "verified_tables": db_manager.verified_tables,
        "simulation_running": sim_engine.running,
        "ml_model_trained": ai_optimizer.regressor is not None,
        "data_disclaimer": "DEMO / SIMULATED DATA (software-only virtual IoT sensors)",
    }


@router.get("/api/dashboard")
async def get_dashboard() -> dict[str, Any]:
    snapshot = await sim_engine.build_live_snapshot()
    tariff = float(sim_engine.settings.get("electricity_tariff_usd", 0.16))
    ai_data = ai_optimizer.generate_recommendations(
        rooms=sim_engine.rooms,
        devices=sim_engine.devices,
        outdoor_temp=sim_engine.outdoor_temp_c,
        tariff_usd=tariff,
        sim_hour=sim_engine.sim_clock.hour,
    )

    # Pull recent energy trend buckets from Supabase telemetry_history
    docs = await db_manager.fetch_all("telemetry_history", order_desc="timestamp", limit=360)
    buckets: dict[str, dict[str, Any]] = {}
    for d in reversed(docs):
        ts_label = d["timestamp"][:16].replace("T", " ")
        bucket = buckets.setdefault(ts_label, {"label": ts_label[11:16] or ts_label, "timestamp": d["timestamp"], "energy_kw": 0.0, "occupancy": 0})
        bucket["energy_kw"] += float(d.get("energy_kw", 0.0))
        bucket["occupancy"] += int(d.get("occupancy", 0))

    trend_series = [
        {
            "label": v["label"],
            "timestamp": v["timestamp"],
            "energy_kw": round(v["energy_kw"], 2),
            "occupancy": v["occupancy"],
        }
        for v in list(buckets.values())[-18:]
    ]

    return {
        **snapshot,
        "energy_trend": trend_series,
        "ai_summary": ai_data["summary"],
        "top_recommendations": ai_data["recommendations"][:4],
        "database_mode": db_manager.mode,
    }


@router.get("/api/rooms")
async def list_rooms(
    floor: int | None = None,
    zone: str | None = None,
    search: str | None = None,
) -> dict[str, Any]:
    rooms = list(sim_engine.rooms)
    if floor is not None:
        rooms = [r for r in rooms if r["floor"] == floor]
    if zone:
        rooms = [r for r in rooms if r["zone"] == zone]
    if search:
        q = search.lower().strip()
        rooms = [r for r in rooms if q in r["id"].lower() or q in r["name"].lower() or q in r["zone"].lower()]
    return {"rooms": rooms, "total": len(rooms), "data_label": "DEMO / SIMULATED DATA"}


@router.get("/api/rooms/{room_id}")
async def get_room_detail(room_id: str) -> dict[str, Any]:
    room = next((r for r in sim_engine.rooms if r["id"] == room_id), None)
    if not room:
        raise HTTPException(status_code=404, detail=f"Room {room_id} not found")

    devices = [d for d in sim_engine.devices if d["room_id"] == room_id]
    history = await db_manager.fetch_all(
        "telemetry_history", filters={"room_id": room_id}, order_desc="timestamp", limit=24
    )
    alerts = await db_manager.fetch_all(
        "alerts", filters={"room_id": room_id}, order_desc="timestamp", limit=10
    )
    return {
        "room": room,
        "devices": devices,
        "history": list(reversed(history)),
        "alerts": alerts,
        "data_label": "DEMO / SIMULATED DATA",
    }


@router.put("/api/rooms/{room_id}/config")
async def update_room_config(room_id: str, payload: RoomConfigUpdate) -> dict[str, Any]:
    room = next((r for r in sim_engine.rooms if r["id"] == room_id), None)
    if not room:
        raise HTTPException(status_code=404, detail=f"Room {room_id} not found")

    if payload.name is not None:
        room["name"] = payload.name.strip() or room["name"]
    if payload.capacity is not None:
        room["capacity"] = payload.capacity
        room["occupancy"] = min(room["occupancy"], payload.capacity)
    if payload.target_temp is not None:
        room["target_temp"] = round(payload.target_temp, 1)
        for d in sim_engine.devices:
            if d["room_id"] == room_id and d["type"] == "ac":
                d["target_temp"] = room["target_temp"]
                await db_manager.upsert_one("devices", dict(d))

    await db_manager.upsert_one("rooms", dict(room))
    await db_manager.save_snapshot()
    return {"room": room}


@router.get("/api/devices")
async def list_devices(
    room_id: str | None = None,
    device_type: str | None = None,
    floor: int | None = None,
) -> dict[str, Any]:
    devices = list(sim_engine.devices)
    if room_id:
        devices = [d for d in devices if d["room_id"] == room_id]
    if device_type:
        devices = [d for d in devices if d["type"] == device_type]
    if floor is not None:
        devices = [d for d in devices if d["floor"] == floor]
    return {"devices": devices, "total": len(devices), "data_label": "DEMO / SIMULATED DATA"}


@router.post("/api/devices/{device_id}/toggle")
async def toggle_device(device_id: str, body: DeviceToggleRequest) -> dict[str, Any]:
    updated = await sim_engine.toggle_device(
        device_id=device_id,
        is_on=body.is_on,
        level=body.level,
        target_temp=body.target_temp,
        source=body.source,
    )
    if not updated:
        raise HTTPException(status_code=404, detail=f"Device {device_id} not found")
    return {"device": updated}


@router.get("/api/devices/logs")
async def get_device_logs(limit: int = Query(default=40, ge=1, le=200)) -> dict[str, Any]:
    logs = await db_manager.fetch_all("device_logs", order_desc="timestamp", limit=limit)
    return {"logs": logs}


@router.get("/api/analytics/energy")
async def get_energy_analytics(
    range: Literal["daily", "weekly", "monthly"] = "daily",
    floor: int | None = None,
) -> dict[str, Any]:
    filters = {"floor": floor} if floor is not None else None
    docs = await db_manager.fetch_all("telemetry_history", filters=filters, order_desc="timestamp", limit=2200)

    # Group by timeframe
    grouped: dict[str, dict[str, float]] = defaultdict(lambda: {"kwh": 0.0, "kw_sum": 0.0, "count": 0.0})
    hourly_profile: dict[int, list[float]] = defaultdict(list)

    for d in reversed(docs):
        ts = d["timestamp"]
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        kw = float(d.get("energy_kw", 0.0))
        kwh = float(d.get("energy_kwh_6h", kw * 0.5))
        hourly_profile[dt.hour].append(kw)

        if range == "daily":
            key = dt.strftime("%H:00")
        elif range == "weekly":
            key = dt.strftime("%a %m/%d")
        else:
            key = dt.strftime("%m/%d")

        grouped[key]["kwh"] += kwh
        grouped[key]["kw_sum"] += kw
        grouped[key]["count"] += 1.0

    # Keep clean window
    window_limit = 24 if range == "daily" else 7 if range == "weekly" else 30
    series = [
        {
            "label": k,
            "kwh": round(v["kwh"], 1),
            "avg_kw": round(v["kw_sum"] / max(1.0, v["count"]), 2),
        }
        for k, v in list(grouped.items())[-window_limit:]
    ]

    # Room-wise live & daily
    rooms = [r for r in sim_engine.rooms if floor is None or r["floor"] == floor]
    room_usage = sorted(
        [
            {
                "room_id": r["id"],
                "room_name": r["name"],
                "floor": r["floor"],
                "live_kw": r["energy_kw"],
                "daily_kwh": r["daily_kwh"],
                "intensity_w_sqm": round((r["energy_kw"] * 1000.0) / r["area_sqm"], 1),
            }
            for r in rooms
        ],
        key=lambda x: -x["daily_kwh"],
    )

    # Device-type live breakdown
    devs = [d for d in sim_engine.devices if floor is None or d["floor"] == floor]
    dev_type_totals: dict[str, float] = defaultdict(float)
    for d in devs:
        dev_type_totals[d["type"]] += float(d["current_kw"])
    device_usage = [
        {"type": k.upper(), "live_kw": round(v, 2)}
        for k, v in sorted(dev_type_totals.items(), key=lambda item: -item[1])
    ]

    # Peak hours
    peak_hours = sorted(
        [
            {"hour": f"{hr:02d}:00", "avg_kw": round(sum(vals) / len(vals), 2)}
            for hr, vals in hourly_profile.items()
        ],
        key=lambda x: -x["avg_kw"],
    )

    total_area = sum(r["area_sqm"] for r in rooms) or 1.0
    total_daily_kwh = round(sum(r["daily_kwh"] for r in rooms), 1)
    live_kw = round(sum(r["energy_kw"] for r in rooms), 2)
    solar_kw = sim_engine.solar_generation_kw

    return {
        "range": range,
        "series": series,
        "room_usage": room_usage,
        "device_usage": device_usage,
        "peak_periods": peak_hours[:6],
        "efficiency": {
            "live_total_kw": live_kw,
            "daily_total_kwh": total_daily_kwh,
            "eui_kwh_per_sqm_day": round(total_daily_kwh / total_area, 3),
            "solar_offset_pct": round(min(100.0, (solar_kw / max(0.5, live_kw)) * 100.0), 1),
            "solar_generation_kw": solar_kw,
            "estimated_daily_cost_usd": round(total_daily_kwh * float(sim_engine.settings.get("electricity_tariff_usd", 0.16)), 2),
        },
        "data_label": "DEMO / SIMULATED DATA",
    }


@router.get("/api/analytics/environment")
async def get_environment_analytics() -> dict[str, Any]:
    thresholds = sim_engine.settings["thresholds"]
    rooms_env = []
    exceedances = 0
    for r in sim_engine.rooms:
        flags = []
        if r["temperature"] >= thresholds["max_temp_c"]:
            flags.append("high_temp")
        if r["humidity"] >= thresholds["max_humidity_pct"]:
            flags.append("high_humidity")
        if r["co2_ppm"] >= thresholds["max_co2_ppm"]:
            flags.append("high_co2")
        if r["aqi"] >= thresholds["max_aqi"]:
            flags.append("high_aqi")
        if flags:
            exceedances += 1
        rooms_env.append({**r, "threshold_flags": flags})

    docs = await db_manager.fetch_all("telemetry_history", order_desc="timestamp", limit=240)
    by_ts: dict[str, dict[str, Any]] = {}
    for d in reversed(docs):
        key = d["timestamp"][:16]
        bucket = by_ts.setdefault(key, {"label": key[11:16], "temps": [], "hums": [], "co2s": []})
        bucket["temps"].append(float(d.get("temperature", 22.0)))
        bucket["hums"].append(float(d.get("humidity", 45.0)))
        bucket["co2s"].append(float(d.get("co2_ppm", 500.0)))

    trend = [
        {
            "label": b["label"],
            "avg_temp": round(sum(b["temps"]) / len(b["temps"]), 1),
            "avg_humidity": round(sum(b["hums"]) / len(b["hums"]), 1),
            "avg_co2": round(sum(b["co2s"]) / len(b["co2s"]), 0),
        }
        for b in list(by_ts.values())[-16:]
    ]

    return {
        "thresholds": thresholds,
        "exceedance_rooms_count": exceedances,
        "outdoor": {
            "temperature_c": sim_engine.outdoor_temp_c,
            "humidity_pct": sim_engine.outdoor_humidity_pct,
        },
        "rooms": rooms_env,
        "trend": trend,
        "data_label": "DEMO / SIMULATED DATA",
    }


@router.get("/api/analytics/occupancy")
async def get_occupancy_analytics() -> dict[str, Any]:
    rooms = sim_engine.rooms
    occupied = [r for r in rooms if r["occupancy"] > 0]
    empty = [r for r in rooms if r["occupancy"] == 0]
    total_occ = sum(r["occupancy"] for r in rooms)
    total_cap = sum(r["capacity"] for r in rooms) or 1

    floor_dist = []
    for f in (1, 2, 3):
        f_rooms = [r for r in rooms if r["floor"] == f]
        f_occ = sum(r["occupancy"] for r in f_rooms)
        f_cap = sum(r["capacity"] for r in f_rooms) or 1
        floor_dist.append(
            {
                "floor": f"Floor {f}",
                "occupants": f_occ,
                "capacity": f_cap,
                "utilization_pct": round((f_occ / f_cap) * 100.0, 1),
            }
        )

    docs = await db_manager.fetch_all("telemetry_history", order_desc="timestamp", limit=360)
    by_hr: dict[int, list[int]] = defaultdict(list)
    for d in docs:
        by_hr[int(d.get("hour", 12))].append(int(d.get("occupancy", 0)))

    # Aggregate average building occupancy by hour of day
    hourly_trend = [
        {"hour": f"{hr:02d}:00", "avg_occupants": round((sum(vals) / len(vals)) * len(rooms), 1)}
        for hr, vals in sorted(by_hr.items())
    ]

    return {
        "summary": {
            "total_occupants": total_occ,
            "total_capacity": total_cap,
            "utilization_pct": round((total_occ / total_cap) * 100.0, 1),
            "occupied_rooms": len(occupied),
            "empty_rooms": len(empty),
        },
        "floor_distribution": floor_dist,
        "hourly_trend": hourly_trend,
        "rooms": [
            {
                "id": r["id"],
                "name": r["name"],
                "floor": r["floor"],
                "zone": r["zone"],
                "occupancy": r["occupancy"],
                "capacity": r["capacity"],
                "utilization_pct": round((r["occupancy"] / max(1, r["capacity"])) * 100.0, 1),
                "status": "occupied" if r["occupancy"] > 0 else "empty",
            }
            for r in rooms
        ],
        "data_label": "DEMO / SIMULATED DATA",
    }


@router.get("/api/alerts")
async def list_alerts(
    severity: str | None = None,
    acknowledged: bool | None = None,
    limit: int = Query(default=60, ge=1, le=200),
) -> dict[str, Any]:
    query: dict[str, Any] = {}
    if severity:
        query["severity"] = severity
    if acknowledged is not None:
        query["acknowledged"] = acknowledged
    alerts = await db_manager.fetch_all("alerts", filters=query or None, order_desc="timestamp", limit=limit)
    return {"alerts": alerts, "total": len(alerts), "data_label": "DEMO / SIMULATED DATA"}


@router.post("/api/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(alert_id: str) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    updated_count = await db_manager.update_where(
        "alerts",
        {"id": alert_id},
        {"acknowledged": True, "acknowledged_at": now_iso},
    )
    if updated_count == 0:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")
    await db_manager.save_snapshot()
    payload = await sim_engine.build_live_snapshot()
    await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})
    return {"acknowledged": True, "alert_id": alert_id}


@router.post("/api/alerts/acknowledge-all")
async def acknowledge_all_alerts() -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    updated_count = await db_manager.update_where(
        "alerts",
        {"acknowledged": False},
        {"acknowledged": True, "acknowledged_at": now_iso},
    )
    await db_manager.save_snapshot()
    payload = await sim_engine.build_live_snapshot()
    await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})
    return {"acknowledged_count": updated_count}


@router.get("/api/ai/recommendations")
async def get_ai_recommendations() -> dict[str, Any]:
    tariff = float(sim_engine.settings.get("electricity_tariff_usd", 0.16))
    result = ai_optimizer.generate_recommendations(
        rooms=sim_engine.rooms,
        devices=sim_engine.devices,
        outdoor_temp=sim_engine.outdoor_temp_c,
        tariff_usd=tariff,
        sim_hour=sim_engine.sim_clock.hour,
    )
    return {**result, "data_label": "DEMO / SIMULATED DATA"}


@router.post("/api/ai/apply/{recommendation_id}")
async def apply_ai_recommendation(recommendation_id: str) -> dict[str, Any]:
    tariff = float(sim_engine.settings.get("electricity_tariff_usd", 0.16))
    result = ai_optimizer.generate_recommendations(
        rooms=sim_engine.rooms,
        devices=sim_engine.devices,
        outdoor_temp=sim_engine.outdoor_temp_c,
        tariff_usd=tariff,
        sim_hour=sim_engine.sim_clock.hour,
    )
    rec = next((r for r in result["recommendations"] if r["id"] == recommendation_id), None)
    if not rec:
        raise HTTPException(status_code=404, detail="Recommendation not found or already resolved")

    payload = rec.get("action_payload") or {}
    act_type = payload.get("type")
    rid = payload.get("room_id")

    affected_devices = []
    if act_type == "turn_off_devices":
        dtypes = payload.get("device_types", [])
        for d in [dev for dev in sim_engine.devices if dev["room_id"] == rid and dev["type"] in dtypes]:
            updated = await sim_engine.toggle_device(d["id"], is_on=False, source=f"ai_optimizer:{recommendation_id}")
            if updated:
                affected_devices.append(updated["id"])
    elif act_type == "turn_on_devices":
        dtypes = payload.get("device_types", [])
        for d in [dev for dev in sim_engine.devices if dev["room_id"] == rid and dev["type"] in dtypes]:
            updated = await sim_engine.toggle_device(d["id"], is_on=True, source=f"ai_optimizer:{recommendation_id}")
            if updated:
                affected_devices.append(updated["id"])
    elif act_type == "set_ac_temp":
        target = float(payload.get("target_temp", 23.0))
        for d in [dev for dev in sim_engine.devices if dev["room_id"] == rid and dev["type"] == "ac"]:
            updated = await sim_engine.toggle_device(d["id"], is_on=True, target_temp=target, source=f"ai_optimizer:{recommendation_id}")
            if updated:
                affected_devices.append(updated["id"])
    elif act_type == "optimize_room":
        for d in [dev for dev in sim_engine.devices if dev["room_id"] == rid and dev["type"] in ("light", "ac")]:
            if d["type"] == "ac":
                updated = await sim_engine.toggle_device(d["id"], is_on=True, target_temp=23.5, source=f"ai_optimizer:{recommendation_id}")
            else:
                updated = await sim_engine.toggle_device(d["id"], level=60, source=f"ai_optimizer:{recommendation_id}")
            if updated:
                affected_devices.append(updated["id"])

    ai_optimizer.applied_ids.add(recommendation_id)
    return {"applied": True, "recommendation_id": recommendation_id, "affected_devices": affected_devices}


@router.post("/api/ai/retrain")
async def retrain_ai_model() -> dict[str, Any]:
    meta = await ai_optimizer.train_from_history()
    return {"status": "retrained", "model_metadata": meta}


@router.get("/api/simulation/state")
async def get_simulation_state() -> dict[str, Any]:
    return sim_engine.get_state()


@router.post("/api/simulation/control")
async def control_simulation(body: SimulationControlRequest) -> dict[str, Any]:
    if body.action == "start":
        sim_engine.running = True
    elif body.action == "pause":
        sim_engine.running = False
    elif body.action == "reset":
        await sim_engine.reset_simulation()
    elif body.action == "set_speed" and body.speed is not None:
        sim_engine.speed = body.speed
        sim_engine.settings["simulation_speed"] = body.speed
        await db_manager.upsert_one("building_settings", {"id": "default", **sim_engine.settings})
    elif body.action == "set_scenario" and body.scenario is not None:
        await sim_engine.apply_scenario(body.scenario)

    payload = await sim_engine.build_live_snapshot()
    await ws_manager.broadcast({"type": "telemetry_frame", "payload": payload})
    return sim_engine.get_state()


@router.get("/api/reports/{report_type}")
async def generate_report(
    report_type: Literal["daily", "weekly", "monthly", "environment"],
    format: Literal["json", "csv"] = "json",
) -> Any:
    generated_at = datetime.now(timezone.utc).isoformat()
    tariff = float(sim_engine.settings.get("electricity_tariff_usd", 0.16))

    if report_type == "environment":
        rows = [
            {
                "room_id": r["id"],
                "room_name": r["name"],
                "floor": r["floor"],
                "temperature_c": r["temperature"],
                "humidity_pct": r["humidity"],
                "co2_ppm": r["co2_ppm"],
                "aqi": r["aqi"],
                "status": r["status"],
            }
            for r in sim_engine.rooms
        ]
        title = "Indoor Environmental Quality (IEQ) Audit Report"
    else:
        multiplier = 1.0 if report_type == "daily" else 7.0 if report_type == "weekly" else 30.0
        rows = [
            {
                "room_id": r["id"],
                "room_name": r["name"],
                "floor": r["floor"],
                "zone": r["zone"],
                "area_sqm": r["area_sqm"],
                "live_kw": r["energy_kw"],
                "period_kwh": round(r["daily_kwh"] * multiplier, 1),
                "estimated_cost_usd": round(r["daily_kwh"] * multiplier * tariff, 2),
                "occupancy": r["occupancy"],
            }
            for r in sim_engine.rooms
        ]
        title = f"{report_type.capitalize()} Building Energy & Performance Report"

    if format == "csv":
        output = io.StringIO()
        if rows:
            writer = csv.DictWriter(output, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        output.seek(0)
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=apex_twinbms_{report_type}_report.csv"},
        )

    return {
        "report_type": report_type,
        "title": title,
        "generated_at": generated_at,
        "building_name": sim_engine.settings["building_name"],
        "data_label": "DEMO / SIMULATED DATA",
        "rows": rows,
    }


@router.get("/api/settings")
async def get_settings() -> dict[str, Any]:
    return {
        "settings": sim_engine.settings,
        "database_mode": db_manager.mode,
        "database_uri": db_manager.safe_endpoint_label(),
    }


@router.put("/api/settings")
async def update_settings(payload: BuildingSettings) -> dict[str, Any]:
    data = payload.model_dump()
    sim_engine.settings = data
    sim_engine.speed = float(data.get("simulation_speed", 1.0))
    await db_manager.upsert_one("building_settings", {"id": "default", **data})
    await db_manager.save_snapshot()
    live = await sim_engine.build_live_snapshot()
    await ws_manager.broadcast({"type": "telemetry_frame", "payload": live})
    return {"settings": sim_engine.settings}


@router.websocket("/ws/telemetry")
async def telemetry_websocket(websocket: WebSocket) -> None:
    await ws_manager.connect(websocket)
    try:
        initial = await sim_engine.build_live_snapshot()
        await websocket.send_json({"type": "telemetry_frame", "payload": initial})
        while True:
            # Keep socket alive and process client ping/refresh requests
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)
