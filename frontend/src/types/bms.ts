export type DeviceType = "light" | "ac" | "fan" | "hvac";
export type AlertSeverity = "info" | "warning" | "critical";
export type RoomStatus = "optimal" | "elevated" | "warning" | "critical";
export type ScenarioId = "normal" | "peak_load" | "fire_drill" | "co2_surge" | "energy_waste";

export type NavTab =
  | "dashboard"
  | "twin3d"
  | "rooms"
  | "devices"
  | "energy"
  | "environment"
  | "occupancy"
  | "alerts"
  | "ai"
  | "reports"
  | "settings";

export interface SpatialBox {
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
}

export interface Room {
  id: string;
  name: string;
  floor: number;
  zone: string;
  area_sqm: number;
  capacity: number;
  status: RoomStatus;
  temperature: number;
  humidity: number;
  co2_ppm: number;
  aqi: number;
  occupancy: number;
  energy_kw: number;
  daily_kwh: number;
  target_temp: number;
  fire_detected: boolean;
  smoke_level: number;
  spatial: SpatialBox;
  simulated: boolean;
}

export interface VirtualDevice {
  id: string;
  name: string;
  type: DeviceType;
  room_id: string;
  room_name: string;
  floor: number;
  is_on: boolean;
  status: "online" | "standby" | "fault";
  rated_kw: number;
  current_kw: number;
  level: number;
  target_temp: number | null;
  last_changed: string;
  simulated: boolean;
}

export interface DeviceActivityLog {
  id: string;
  timestamp: string;
  device_id: string;
  device_name: string;
  device_type: DeviceType;
  room_id: string;
  room_name: string;
  action: string;
  previous_state: string;
  new_state: string;
  source: string;
}

export interface AlertItem {
  id: string;
  timestamp: string;
  room_id: string;
  room_name: string;
  floor: number;
  category: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  metric_value: number;
  threshold_value: number;
  acknowledged: boolean;
  acknowledged_at: string | null;
  resolved: boolean;
  simulated: boolean;
}

export interface SimulationState {
  running: boolean;
  speed: number;
  scenario: ScenarioId;
  tick_count: number;
  simulated_clock: string;
  outdoor_temp_c: number;
  outdoor_humidity_pct: number;
  solar_generation_kw: number;
  data_label: string;
}

export interface DashboardKPIs {
  total_energy_kw: number;
  total_daily_kwh: number;
  avg_temperature_c: number;
  avg_humidity_pct: number;
  avg_co2_ppm: number;
  occupied_rooms: number;
  total_rooms: number;
  total_occupants: number;
  active_devices: number;
  total_devices: number;
  active_alerts: number;
  health_score: number;
  health_status: "nominal" | "degraded" | "critical";
}

export interface LiveTelemetryFrame {
  simulation: SimulationState;
  kpis: DashboardKPIs;
  rooms: Room[];
  devices: VirtualDevice[];
  recent_alerts: AlertItem[];
}

export interface OptimizationRecommendation {
  id: string;
  source_type: "RULE_ENGINE" | "ML_MODEL";
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
  room_id: string | null;
  room_name: string | null;
  estimated_kw_savings: number;
  estimated_daily_usd: number;
  confidence: number;
  action_label: string | null;
  action_payload: Record<string, unknown> | null;
  applied: boolean;
}

export interface AIOptimizationResponse {
  model_metadata: {
    trained: boolean;
    regressor_algorithm: string;
    anomaly_algorithm: string;
    training_samples: number;
    validation_r2: number;
    validation_mae_kw: number;
    features: string[];
    last_trained_at: string | null;
    note: string;
  };
  summary: {
    total_recommendations: number;
    rule_based_count: number;
    ml_based_count: number;
    potential_kw_reduction: number;
    potential_daily_usd: number;
  };
  recommendations: OptimizationRecommendation[];
  room_diagnostics: {
    room_id: string;
    room_name: string;
    floor: number;
    actual_kw: number;
    ml_expected_kw: number;
    residual_kw: number;
    anomaly_detected: boolean;
    intensity_w_per_sqm: number;
  }[];
  load_forecast_6h: {
    hour_label: string;
    predicted_baseline_kw: number;
    predicted_optimized_kw: number;
    savings_kw: number;
  }[];
}

export interface ThresholdSettings {
  max_temp_c: number;
  min_temp_c: number;
  max_humidity_pct: number;
  max_co2_ppm: number;
  max_aqi: number;
  abnormal_room_kw: number;
  fire_temp_c: number;
}

export interface BuildingSettings {
  building_name: string;
  location: string;
  total_floors: number;
  total_area_sqm: number;
  electricity_tariff_usd: number;
  simulation_speed: number;
  notifications_enabled: boolean;
  auto_mitigation_alerts: boolean;
  thresholds: ThresholdSettings;
}

export interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  tone: "info" | "success" | "warning" | "error";
}
