"""Transparent AI & Rule-Based Energy Optimization Engine.

Clearly distinguishes:
1. RULE_ENGINE: Deterministic building control heuristics (unoccupied loads, setpoint drift, CO2 ventilation).
2. ML_MODEL: Real scikit-learn RandomForestRegressor + IsolationForest trained on Supabase historical telemetry.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

from app.database.supabase_db import db_manager

logger = logging.getLogger("twinbms.ai")


class AIOptimizationService:
    def __init__(self) -> None:
        self.regressor: RandomForestRegressor | None = None
        self.anomaly_detector: IsolationForest | None = None
        self.training_samples: int = 0
        self.r2: float = 0.0
        self.mae_kw: float = 0.0
        self.last_trained_at: str | None = None
        self.feature_names: list[str] = [
            "hour",
            "outdoor_temp",
            "occupancy",
            "area_sqm",
            "lights_on",
            "ac_on",
            "hvac_on",
        ]
        self.applied_ids: set[str] = set()

    async def train_from_history(self) -> dict[str, Any]:
        """Train RandomForestRegressor and IsolationForest from Supabase telemetry_history."""
        docs = await db_manager.fetch_all("telemetry_history", order_desc="timestamp", limit=2000)
        if len(docs) < 40:
            logger.warning("Insufficient historical samples (%d) for ML training.", len(docs))
            return self.get_model_metadata()

        X_rows: list[list[float]] = []
        y_rows: list[float] = []
        for d in docs:
            X_rows.append(
                [
                    float(d.get("hour", 12)),
                    float(d.get("outdoor_temp", 24.0)),
                    float(d.get("occupancy", 0)),
                    float(d.get("area_sqm", 80.0)),
                    float(d.get("lights_on", 0)),
                    float(d.get("ac_on", 0)),
                    float(d.get("hvac_on", 0)),
                ]
            )
            y_rows.append(float(d.get("energy_kw", 1.0)))

        X = np.array(X_rows, dtype=np.float64)
        y = np.array(y_rows, dtype=np.float64)

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        reg = RandomForestRegressor(n_estimators=60, max_depth=10, random_state=42, n_jobs=1)
        reg.fit(X_train, y_train)
        preds = reg.predict(X_test)

        iso = IsolationForest(contamination=0.06, random_state=42)  # type: ignore[arg-type]
        iso.fit(np.column_stack([X, y]))

        self.regressor = reg
        self.anomaly_detector = iso
        self.training_samples = len(docs)
        self.r2 = round(float(r2_score(y_test, preds)), 3)
        self.mae_kw = round(float(mean_absolute_error(y_test, preds)), 3)
        self.last_trained_at = datetime.now(timezone.utc).isoformat()

        logger.info(
            "ML models trained on %d Supabase telemetry records (R2=%.3f, MAE=%.3f kW)",
            self.training_samples,
            self.r2,
            self.mae_kw,
        )
        return self.get_model_metadata()

    def get_model_metadata(self) -> dict[str, Any]:
        return {
            "trained": self.regressor is not None,
            "regressor_algorithm": "scikit-learn RandomForestRegressor (n_estimators=60)",
            "anomaly_algorithm": "scikit-learn IsolationForest (contamination=0.06)",
            "training_samples": self.training_samples,
            "validation_r2": self.r2,
            "validation_mae_kw": self.mae_kw,
            "features": self.feature_names,
            "last_trained_at": self.last_trained_at,
            "note": "Trained live on simulated Supabase historical telemetry; rule-based heuristics are reported separately.",
        }

    def predict_room_kw(self, features: list[float]) -> float | None:
        if self.regressor is None:
            return None
        val = float(self.regressor.predict(np.array([features], dtype=np.float64))[0])
        return round(max(0.05, val), 2)

    def forecast_building_load(
        self,
        rooms: list[dict[str, Any]],
        devices_by_room: dict[str, list[dict[str, Any]]],
        outdoor_temp: float,
        base_hour: int,
    ) -> list[dict[str, Any]]:
        """Generate a 6-hour ML forecast comparing baseline vs optimized operation."""
        if self.regressor is None:
            return []

        forecast: list[dict[str, Any]] = []
        for step in range(1, 7):
            hr = (base_hour + step) % 24
            future_outdoor = outdoor_temp + 1.8 * np.sin((hr - 9) * np.pi / 12.0)
            baseline_kw = 0.0
            optimized_kw = 0.0

            for room in rooms:
                devs = devices_by_room.get(room["id"], [])
                lgt = 1.0 if any(d["type"] == "light" and d["is_on"] for d in devs) else 0.0
                ac = 1.0 if any(d["type"] == "ac" and d["is_on"] for d in devs) else 0.0
                hvac = 1.0 if any(d["type"] == "hvac" and d["is_on"] for d in devs) else 0.0
                occ = float(room["occupancy"])

                feat_base = [float(hr), float(future_outdoor), occ, float(room["area_sqm"]), lgt, ac, hvac]
                pred_base = float(self.regressor.predict(np.array([feat_base]))[0])
                baseline_kw += max(0.1, pred_base)

                # Optimized policy: turn off lights & AC if room empty and non-critical
                opt_lgt = lgt if (occ > 0 or room["zone"] in ("critical", "ops", "public")) else 0.0
                opt_ac = ac if (occ > 0 or room["zone"] in ("critical", "ops")) else 0.0
                feat_opt = [float(hr), float(future_outdoor), occ, float(room["area_sqm"]), opt_lgt, opt_ac, hvac]
                pred_opt = float(self.regressor.predict(np.array([feat_opt]))[0])
                optimized_kw += max(0.1, min(pred_base, pred_opt))

            forecast.append(
                {
                    "hour_label": f"{hr:02d}:00",
                    "predicted_baseline_kw": round(baseline_kw, 2),
                    "predicted_optimized_kw": round(optimized_kw, 2),
                    "savings_kw": round(max(0.0, baseline_kw - optimized_kw), 2),
                }
            )
        return forecast

    def generate_recommendations(
        self,
        rooms: list[dict[str, Any]],
        devices: list[dict[str, Any]],
        outdoor_temp: float,
        tariff_usd: float,
        sim_hour: int,
    ) -> dict[str, Any]:
        devices_by_room: dict[str, list[dict[str, Any]]] = {}
        for d in devices:
            devices_by_room.setdefault(d["room_id"], []).append(d)

        recommendations: list[dict[str, Any]] = []
        room_ml_diagnostics: list[dict[str, Any]] = []

        # 1. Deterministic Rule-Based Engine
        for room in rooms:
            rid = room["id"]
            rname = room["name"]
            devs = devices_by_room.get(rid, [])
            is_critical = room["zone"] in ("critical", "ops", "utility")

            lights = [d for d in devs if d["type"] == "light" and d["is_on"]]
            acs = [d for d in devs if d["type"] == "ac" and d["is_on"]]
            fans = [d for d in devs if d["type"] == "fan"]

            if room["occupancy"] == 0 and not is_critical and (lights or acs):
                wasted_kw = round(sum(d["current_kw"] for d in lights + acs), 2)
                rec_id = f"RULE-IDLE-{rid}"
                recommendations.append(
                    {
                        "id": rec_id,
                        "source_type": "RULE_ENGINE",
                        "priority": "high" if wasted_kw >= 1.0 else "medium",
                        "title": f"Shut down idle load in {rname}",
                        "description": (
                            f"Occupancy is 0 while {len(lights) + len(acs)} climate/lighting device(s) "
                            f"remain active ({wasted_kw:.2f} kW continuous draw)."
                        ),
                        "room_id": rid,
                        "room_name": rname,
                        "estimated_kw_savings": wasted_kw,
                        "estimated_daily_usd": round(wasted_kw * 8.0 * tariff_usd, 2),
                        "confidence": 0.99,
                        "action_label": "Turn Off Idle Devices",
                        "action_payload": {
                            "type": "turn_off_devices",
                            "room_id": rid,
                            "device_types": ["light", "ac"],
                        },
                        "applied": rec_id in self.applied_ids,
                    }
                )

            # Over-cooling rule
            for ac in acs:
                sp = ac.get("target_temp") or room.get("target_temp", 22.0)
                if sp < 21.0 and room["zone"] != "critical":
                    est_save = round(ac["current_kw"] * 0.22, 2)
                    rec_id = f"RULE-SETPOINT-{rid}"
                    recommendations.append(
                        {
                            "id": rec_id,
                            "source_type": "RULE_ENGINE",
                            "priority": "medium",
                            "title": f"Raise VRF cooling setpoint in {rname}",
                            "description": (
                                f"AC setpoint is {sp:.1f}°C in a non-server zone. Raising to 23.0°C reduces "
                                f"compressor duty cycle without thermal discomfort."
                            ),
                            "room_id": rid,
                            "room_name": rname,
                            "estimated_kw_savings": est_save,
                            "estimated_daily_usd": round(est_save * 10.0 * tariff_usd, 2),
                            "confidence": 0.95,
                            "action_label": "Set AC to 23.0°C",
                            "action_payload": {
                                "type": "set_ac_temp",
                                "room_id": rid,
                                "target_temp": 23.0,
                            },
                            "applied": rec_id in self.applied_ids,
                        }
                    )

            # CO2 ventilation rule
            if room["co2_ppm"] > 900 and any(not f["is_on"] for f in fans):
                rec_id = f"RULE-VENT-{rid}"
                recommendations.append(
                    {
                        "id": rec_id,
                        "source_type": "RULE_ENGINE",
                        "priority": "high",
                        "title": f"Boost fresh air circulation in {rname}",
                        "description": (
                            f"CO2 reached {room['co2_ppm']:.0f} ppm while EC circulator is offline. "
                            f"Engaging ventilation prevents cognitive fatigue (+0.16 kW minor load)."
                        ),
                        "room_id": rid,
                        "room_name": rname,
                        "estimated_kw_savings": 0.0,
                        "estimated_daily_usd": 0.0,
                        "confidence": 0.98,
                        "action_label": "Enable Ventilation Fan",
                        "action_payload": {
                            "type": "turn_on_devices",
                            "room_id": rid,
                            "device_types": ["fan", "hvac"],
                        },
                        "applied": rec_id in self.applied_ids,
                    }
                )

            # 2. ML Model Inference & Anomaly Detection
            lgt_flag = 1.0 if lights else 0.0
            ac_flag = 1.0 if acs else 0.0
            hvac_flag = 1.0 if any(d["type"] == "hvac" and d["is_on"] for d in devs) else 0.0
            feat = [
                float(sim_hour),
                float(outdoor_temp),
                float(room["occupancy"]),
                float(room["area_sqm"]),
                lgt_flag,
                ac_flag,
                hvac_flag,
            ]
            predicted_kw = self.predict_room_kw(feat)
            actual_kw = float(room["energy_kw"])
            residual_kw = round(actual_kw - (predicted_kw or actual_kw), 2)

            is_anomaly = False
            if self.anomaly_detector is not None and predicted_kw is not None:
                score = int(self.anomaly_detector.predict(np.array([feat + [actual_kw]], dtype=np.float64))[0])
                is_anomaly = score == -1 or residual_kw > 1.35

            room_ml_diagnostics.append(
                {
                    "room_id": rid,
                    "room_name": rname,
                    "floor": room["floor"],
                    "actual_kw": round(actual_kw, 2),
                    "ml_expected_kw": predicted_kw if predicted_kw is not None else round(actual_kw, 2),
                    "residual_kw": residual_kw,
                    "anomaly_detected": is_anomaly,
                    "intensity_w_per_sqm": round((actual_kw * 1000.0) / room["area_sqm"], 1),
                }
            )

            if is_anomaly and residual_kw > 0.65:
                rec_id = f"ML-ANOM-{rid}"
                recommendations.append(
                    {
                        "id": rec_id,
                        "source_type": "ML_MODEL",
                        "priority": "high" if residual_kw > 1.5 else "medium",
                        "title": f"ML Anomaly: Excess load in {rname}",
                        "description": (
                            f"RandomForest expects {predicted_kw:.2f} kW for current occupancy ({room['occupancy']}) "
                            f"and {outdoor_temp:.1f}°C ambient, but live draw is {actual_kw:.2f} kW (+{residual_kw:.2f} kW residual)."
                        ),
                        "room_id": rid,
                        "room_name": rname,
                        "estimated_kw_savings": round(residual_kw * 0.75, 2),
                        "estimated_daily_usd": round(residual_kw * 0.75 * 10.0 * tariff_usd, 2),
                        "confidence": max(0.72, min(0.96, self.r2)),
                        "action_label": "Trim HVAC & Lighting",
                        "action_payload": {
                            "type": "optimize_room",
                            "room_id": rid,
                        },
                        "applied": rec_id in self.applied_ids,
                    }
                )

        # Sort high priority first
        priority_rank = {"high": 0, "medium": 1, "low": 2}
        recommendations.sort(key=lambda r: (r["applied"], priority_rank.get(r["priority"], 2), -r["estimated_kw_savings"]))

        forecast = self.forecast_building_load(rooms, devices_by_room, outdoor_temp, sim_hour)
        total_potential_kw = round(sum(r["estimated_kw_savings"] for r in recommendations if not r["applied"]), 2)

        return {
            "model_metadata": self.get_model_metadata(),
            "summary": {
                "total_recommendations": len(recommendations),
                "rule_based_count": sum(1 for r in recommendations if r["source_type"] == "RULE_ENGINE"),
                "ml_based_count": sum(1 for r in recommendations if r["source_type"] == "ML_MODEL"),
                "potential_kw_reduction": total_potential_kw,
                "potential_daily_usd": round(sum(r["estimated_daily_usd"] for r in recommendations if not r["applied"]), 2),
            },
            "recommendations": recommendations,
            "room_diagnostics": sorted(room_ml_diagnostics, key=lambda x: -x["actual_kw"]),
            "load_forecast_6h": forecast,
        }


ai_optimizer = AIOptimizationService()
