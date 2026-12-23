"""Pydantic schemas for the Smart Building Digital Twin API and simulation."""

from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

DeviceType = Literal["light", "ac", "fan", "hvac"]
AlertSeverity = Literal["info", "warning", "critical"]
RoomStatus = Literal["optimal", "elevated", "warning", "critical"]
ScenarioId = Literal["normal", "peak_load", "fire_drill", "co2_surge", "energy_waste"]


class SpatialBox(BaseModel):
    x: float
    y: float
    z: float
    width: float
    depth: float
    height: float


class RoomModel(BaseModel):
    id: str
    name: str
    floor: int
    zone: str
    area_sqm: float
    capacity: int
    status: RoomStatus = "optimal"
    temperature: float
    humidity: float
    co2_ppm: float
    aqi: float
    occupancy: int
    energy_kw: float
    daily_kwh: float
    target_temp: float = 22.5
    fire_detected: bool = False
    smoke_level: float = 0.0
    spatial: SpatialBox
    simulated: bool = True


class RoomConfigUpdate(BaseModel):
    name: Optional[str] = None
    capacity: Optional[int] = Field(default=None, ge=1, le=200)
    target_temp: Optional[float] = Field(default=None, ge=16.0, le=30.0)


class VirtualDevice(BaseModel):
    id: str
    name: str
    type: DeviceType
    room_id: str
    room_name: str
    floor: int
    is_on: bool
    status: Literal["online", "standby", "fault"] = "online"
    rated_kw: float
    current_kw: float
    level: int = Field(default=100, ge=0, le=100)
    target_temp: Optional[float] = None
    last_changed: str
    simulated: bool = True


class DeviceToggleRequest(BaseModel):
    is_on: Optional[bool] = None
    level: Optional[int] = Field(default=None, ge=0, le=100)
    target_temp: Optional[float] = Field(default=None, ge=16.0, le=30.0)
    source: str = "manual_operator"


class DeviceActivityLog(BaseModel):
    id: str
    timestamp: str
    device_id: str
    device_name: str
    device_type: DeviceType
    room_id: str
    room_name: str
    action: str
    previous_state: str
    new_state: str
    source: str


class AlertItem(BaseModel):
    id: str
    timestamp: str
    room_id: str
    room_name: str
    floor: int
    category: str
    severity: AlertSeverity
    title: str
    description: str
    metric_value: float
    threshold_value: float
    acknowledged: bool = False
    acknowledged_at: Optional[str] = None
    resolved: bool = False
    simulated: bool = True


class ThresholdSettings(BaseModel):
    max_temp_c: float = Field(default=27.5, ge=20.0, le=45.0)
    min_temp_c: float = Field(default=18.0, ge=10.0, le=24.0)
    max_humidity_pct: float = Field(default=68.0, ge=40.0, le=90.0)
    max_co2_ppm: float = Field(default=1000.0, ge=600.0, le=2500.0)
    max_aqi: float = Field(default=85.0, ge=25.0, le=300.0)
    abnormal_room_kw: float = Field(default=5.8, ge=1.0, le=25.0)
    fire_temp_c: float = Field(default=44.0, ge=35.0, le=80.0)


class BuildingSettings(BaseModel):
    building_name: str = "Apex Meridian Tower — Wing A"
    location: str = "Tech District · Sector 4"
    total_floors: int = 3
    total_area_sqm: float = 1079.0
    electricity_tariff_usd: float = 0.16
    simulation_speed: float = Field(default=1.0, ge=0.5, le=5.0)
    notifications_enabled: bool = True
    auto_mitigation_alerts: bool = True
    thresholds: ThresholdSettings = Field(default_factory=ThresholdSettings)


class SimulationControlRequest(BaseModel):
    action: Literal["start", "pause", "reset", "set_speed", "set_scenario"]
    speed: Optional[float] = Field(default=None, ge=0.5, le=5.0)
    scenario: Optional[ScenarioId] = None


class SimulationState(BaseModel):
    running: bool
    speed: float
    scenario: ScenarioId
    tick_count: int
    simulated_clock: str
    outdoor_temp_c: float
    outdoor_humidity_pct: float
    solar_generation_kw: float
    data_label: str = "DEMO / SIMULATED DATA"


class OptimizationRecommendation(BaseModel):
    id: str
    source_type: Literal["RULE_ENGINE", "ML_MODEL"]
    priority: Literal["high", "medium", "low"]
    title: str
    description: str
    room_id: Optional[str] = None
    room_name: Optional[str] = None
    estimated_kw_savings: float
    estimated_daily_usd: float
    confidence: float
    action_label: Optional[str] = None
    action_payload: Optional[dict] = None
    applied: bool = False
