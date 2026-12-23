"""Comprehensive Phase 8 integration tests for Apex TwinBMS (Supabase + Fallback)."""

from __future__ import annotations

import asyncio
import httpx

from app.config import settings
from app.database.supabase_db import TABLES, db_manager
from app.main import app, lifespan
from app.simulation.engine import sim_engine


async def _run_workflow():
    async with lifespan(app):
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            # 1. Health, Supabase/fallback mode & all 6 tables verified
            r_health = await client.get("/api/health")
            assert r_health.status_code == 200
            health = r_health.json()
            assert health["status"] == "ok"
            assert health["database_mode"] in ("supabase", "supabase-local-fallback")
            assert set(health["verified_tables"]) == set(TABLES)
            assert health["ml_model_trained"] is True

            # Verify all 6 tables have live rows/queryability
            for table in ("building_settings", "rooms", "devices", "device_logs", "alerts", "telemetry_history"):
                cnt = await db_manager.count(table)
                assert cnt >= 1, f"Expected seeded rows in table {table}"

            # 2. Dashboard KPIs & room retrieval
            r_dash = await client.get("/api/dashboard")
            assert r_dash.status_code == 200
            dash = r_dash.json()
            assert len(dash["rooms"]) == 12
            assert len(dash["devices"]) == 48
            assert dash["simulation"]["data_label"] == "DEMO / SIMULATED DATA"

            r_rooms = await client.get("/api/rooms?floor=2")
            assert r_rooms.status_code == 200
            assert all(r["floor"] == 2 for r in r_rooms.json()["rooms"])

            r_room_detail = await client.get("/api/rooms/F2-LAB")
            assert r_room_detail.status_code == 200
            assert len(r_room_detail.json()["devices"]) == 4

            # 3. Devices by room, device toggle & device_logs persistence
            r_room_devs = await client.get("/api/devices?room_id=F2-LAB")
            assert r_room_devs.status_code == 200
            assert len(r_room_devs.json()["devices"]) == 4

            dev_id = dash["devices"][0]["id"]
            was_on = dash["devices"][0]["is_on"]
            r_toggle = await client.post(f"/api/devices/{dev_id}/toggle", json={"is_on": not was_on})
            assert r_toggle.status_code == 200
            assert r_toggle.json()["device"]["is_on"] is (not was_on)

            r_logs = await client.get("/api/devices/logs?limit=10")
            assert r_logs.status_code == 200
            assert any(log["device_id"] == dev_id for log in r_logs.json()["logs"])

            # 4. Simulation tick + telemetry insertion
            before_hist = await db_manager.count("telemetry_history")
            # Advance 3 ticks so _persist_telemetry_batch triggers
            for _ in range(3):
                await sim_engine.step_simulation()
            after_hist = await db_manager.count("telemetry_history")
            assert after_hist >= before_hist + 12

            # 5. Alert creation & acknowledgement
            r_fire = await client.post("/api/simulation/control", json={"action": "set_scenario", "scenario": "fire_drill"})
            assert r_fire.status_code == 200
            assert r_fire.json()["scenario"] == "fire_drill"

            r_alerts = await client.get("/api/alerts?severity=critical")
            assert r_alerts.status_code == 200
            crit_alerts = r_alerts.json()["alerts"]
            assert len(crit_alerts) >= 1

            r_ack = await client.post(f"/api/alerts/{crit_alerts[0]['id']}/acknowledge")
            assert r_ack.status_code == 200
            assert r_ack.json()["acknowledged"] is True

            # 6. AI recommendations & execution
            await client.post("/api/simulation/control", json={"action": "set_scenario", "scenario": "energy_waste"})
            r_ai = await client.get("/api/ai/recommendations")
            assert r_ai.status_code == 200
            ai_data = r_ai.json()
            assert ai_data["model_metadata"]["trained"] is True
            assert len(ai_data["load_forecast_6h"]) == 6

            rec_to_apply = next((r for r in ai_data["recommendations"] if r.get("action_payload")), None)
            if rec_to_apply:
                r_apply = await client.post(f"/api/ai/apply/{rec_to_apply['id']}")
                assert r_apply.status_code == 200
                assert r_apply.json()["applied"] is True

            # 7. Historical analytics, settings & CSV reports
            for rng in ("daily", "weekly", "monthly"):
                r_eng = await client.get(f"/api/analytics/energy?range={rng}")
                assert r_eng.status_code == 200
                assert len(r_eng.json()["series"]) >= 1

            r_env = await client.get("/api/analytics/environment")
            assert r_env.status_code == 200
            assert len(r_env.json()["rooms"]) == 12

            r_occ = await client.get("/api/analytics/occupancy")
            assert r_occ.status_code == 200
            assert len(r_occ.json()["floor_distribution"]) == 3

            r_settings = await client.get("/api/settings")
            assert r_settings.status_code == 200
            assert "settings" in r_settings.json()
            # Ensure no secret key is leaked in settings response
            assert "SERVICE_ROLE" not in r_settings.text

            r_csv = await client.get("/api/reports/daily?format=csv")
            assert r_csv.status_code == 200
            assert "room_id" in r_csv.text

            # Reset clean
            r_reset = await client.post("/api/simulation/control", json={"action": "reset"})
            assert r_reset.status_code == 200
            assert r_reset.json()["scenario"] == "normal"

    # 8. Verify local fallback snapshot persistence when in fallback mode
    if db_manager.mode == "supabase-local-fallback":
        assert settings.snapshot_path.exists()


def test_full_backend_workflow():
    asyncio.run(_run_workflow())
