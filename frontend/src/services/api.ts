import type {
  AIOptimizationResponse,
  AlertItem,
  BuildingSettings,
  DeviceActivityLog,
  LiveTelemetryFrame,
  Room,
  ScenarioId,
  SimulationState,
  VirtualDevice,
} from "../types/bms";

const API_OVERRIDE_KEY = "twinbms_api_base";

export function getApiBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(API_OVERRIDE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
  } catch {
    // ignore storage restrictions
  }
  return (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");
}

export function setApiBaseUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, "");
    if (clean) {
      window.localStorage.setItem(API_OVERRIDE_KEY, clean);
    } else {
      window.localStorage.removeItem(API_OVERRIDE_KEY);
    }
  } catch {
    // ignore
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    request<{
      status: string;
      database_mode: string;
      database_endpoint: string;
      verified_tables: string[];
      ml_model_trained: boolean;
    }>("/api/health"),

  getDashboard: () =>
    request<
      LiveTelemetryFrame & {
        energy_trend: { label: string; timestamp: string; energy_kw: number; occupancy: number }[];
        ai_summary: AIOptimizationResponse["summary"];
        top_recommendations: AIOptimizationResponse["recommendations"];
        database_mode: string;
      }
    >("/api/dashboard"),

  getRoomDetail: (roomId: string) =>
    request<{
      room: Room;
      devices: VirtualDevice[];
      history: Array<Record<string, unknown>>;
      alerts: AlertItem[];
    }>(`/api/rooms/${roomId}`),

  updateRoomConfig: (roomId: string, payload: { name?: string; capacity?: number; target_temp?: number }) =>
    request<{ room: Room }>(`/api/rooms/${roomId}/config`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  toggleDevice: (
    deviceId: string,
    payload: { is_on?: boolean; level?: number; target_temp?: number; source?: string }
  ) =>
    request<{ device: VirtualDevice }>(`/api/devices/${deviceId}/toggle`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getDeviceLogs: (limit = 40) => request<{ logs: DeviceActivityLog[] }>(`/api/devices/logs?limit=${limit}`),

  getEnergyAnalytics: (range: "daily" | "weekly" | "monthly", floor?: number) =>
    request<{
      range: string;
      series: { label: string; kwh: number; avg_kw: number }[];
      room_usage: {
        room_id: string;
        room_name: string;
        floor: number;
        live_kw: number;
        daily_kwh: number;
        intensity_w_sqm: number;
      }[];
      device_usage: { type: string; live_kw: number }[];
      peak_periods: { hour: string; avg_kw: number }[];
      efficiency: {
        live_total_kw: number;
        daily_total_kwh: number;
        eui_kwh_per_sqm_day: number;
        solar_offset_pct: number;
        solar_generation_kw: number;
        estimated_daily_cost_usd: number;
      };
    }>(`/api/analytics/energy?range=${range}${floor ? `&floor=${floor}` : ""}`),

  getEnvironmentAnalytics: () =>
    request<{
      thresholds: BuildingSettings["thresholds"];
      exceedance_rooms_count: number;
      outdoor: { temperature_c: number; humidity_pct: number };
      rooms: Array<Room & { threshold_flags: string[] }>;
      trend: { label: string; avg_temp: number; avg_humidity: number; avg_co2: number }[];
    }>("/api/analytics/environment"),

  getOccupancyAnalytics: () =>
    request<{
      summary: {
        total_occupants: number;
        total_capacity: number;
        utilization_pct: number;
        occupied_rooms: number;
        empty_rooms: number;
      };
      floor_distribution: { floor: string; occupants: number; capacity: number; utilization_pct: number }[];
      hourly_trend: { hour: string; avg_occupants: number }[];
      rooms: {
        id: string;
        name: string;
        floor: number;
        zone: string;
        occupancy: number;
        capacity: number;
        utilization_pct: number;
        status: "occupied" | "empty";
      }[];
    }>("/api/analytics/occupancy"),

  getAlerts: (severity?: string, acknowledged?: boolean) => {
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (acknowledged !== undefined) params.set("acknowledged", String(acknowledged));
    return request<{ alerts: AlertItem[]; total: number }>(`/api/alerts?${params.toString()}`);
  },

  acknowledgeAlert: (alertId: string) =>
    request<{ acknowledged: boolean }>(`/api/alerts/${alertId}/acknowledge`, { method: "POST" }),

  acknowledgeAllAlerts: () =>
    request<{ acknowledged_count: number }>("/api/alerts/acknowledge-all", { method: "POST" }),

  getAIRecommendations: () => request<AIOptimizationResponse>("/api/ai/recommendations"),

  applyAIRecommendation: (recId: string) =>
    request<{ applied: boolean; affected_devices: string[] }>(`/api/ai/apply/${recId}`, {
      method: "POST",
    }),

  retrainAIModel: () =>
    request<{ status: string; model_metadata: AIOptimizationResponse["model_metadata"] }>("/api/ai/retrain", {
      method: "POST",
    }),

  controlSimulation: (payload: {
    action: "start" | "pause" | "reset" | "set_speed" | "set_scenario";
    speed?: number;
    scenario?: ScenarioId;
  }) =>
    request<SimulationState>("/api/simulation/control", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getReport: (reportType: "daily" | "weekly" | "monthly" | "environment") =>
    request<{
      report_type: string;
      title: string;
      generated_at: string;
      building_name: string;
      data_label: string;
      rows: Record<string, string | number>[];
    }>(`/api/reports/${reportType}?format=json`),

  getReportCsvUrl: (reportType: "daily" | "weekly" | "monthly" | "environment") =>
    `${getApiBaseUrl()}/api/reports/${reportType}?format=csv`,

  getSettings: () =>
    request<{ settings: BuildingSettings; database_mode: string; database_uri: string }>("/api/settings"),

  updateSettings: (settings: BuildingSettings) =>
    request<{ settings: BuildingSettings }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),
};

export function createTelemetryWebSocketUrl(): string {
  const customBase = getApiBaseUrl();
  if (customBase) {
    const wsBase = customBase.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
    return `${wsBase}/ws/telemetry`;
  }
  const wsOverride = import.meta.env.VITE_WS_URL;
  if (wsOverride) return wsOverride;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/telemetry`;
}
