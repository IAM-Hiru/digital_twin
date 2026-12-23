import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, createTelemetryWebSocketUrl } from "../services/api";
import type {
  AlertItem,
  DashboardKPIs,
  NavTab,
  Room,
  ScenarioId,
  SimulationState,
  ToastMessage,
  VirtualDevice,
} from "../types/bms";

interface BuildingContextValue {
  loading: boolean;
  error: string | null;
  wsConnected: boolean;
  databaseMode: string;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedRoomId: string | null;
  setSelectedRoomId: (roomId: string | null) => void;
  openRoomInTwin: (roomId: string) => void;
  openRoomInRooms: (roomId: string) => void;
  simulation: SimulationState | null;
  kpis: DashboardKPIs | null;
  rooms: Room[];
  devices: VirtualDevice[];
  recentAlerts: AlertItem[];
  energyTrend: { label: string; timestamp: string; energy_kw: number; occupancy: number }[];
  toggleDevice: (
    deviceId: string,
    payload: { is_on?: boolean; level?: number; target_temp?: number; source?: string }
  ) => Promise<void>;
  controlSimulation: (payload: {
    action: "start" | "pause" | "reset" | "set_speed" | "set_scenario";
    speed?: number;
    scenario?: ScenarioId;
  }) => Promise<void>;
  acknowledgeAlert: (alertId: string) => Promise<void>;
  refreshDashboard: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (title: string, detail?: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: (id: string) => void;
}

const BuildingContext = createContext<BuildingContextValue | undefined>(undefined);

export const BuildingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [databaseMode, setDatabaseMode] = useState("connecting");
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>("F1-LOBBY");

  const [simulation, setSimulation] = useState<SimulationState | null>(null);
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [devices, setDevices] = useState<VirtualDevice[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<AlertItem[]>([]);
  const [energyTrend, setEnergyTrend] = useState<
    { label: string; timestamp: string; energy_kw: number; occupancy: number }[]
  >([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const lastAlertIdRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const pushToast = useCallback(
    (title: string, detail?: string, tone: ToastMessage["tone"] = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await api.getDashboard();
      setSimulation(data.simulation);
      setKpis(data.kpis);
      setRooms(data.rooms);
      setDevices(data.devices);
      setRecentAlerts(data.recent_alerts);
      setEnergyTrend(data.energy_trend);
      setDatabaseMode(data.database_mode);
      if (data.recent_alerts.length > 0) {
        lastAlertIdRef.current = data.recent_alerts[0].id;
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach TwinBMS backend");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  useEffect(() => {
    let reconnectTimer: number | undefined;
    let pingTimer: number | undefined;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const ws = new WebSocket(createTelemetryWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setError(null);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "telemetry_frame" && msg.payload) {
            const p = msg.payload;
            setSimulation(p.simulation);
            setKpis(p.kpis);
            setRooms(p.rooms);
            setDevices(p.devices);
            setRecentAlerts(p.recent_alerts);

            // Append live point to dashboard energy trend
            setEnergyTrend((prev) => {
              const clock = new Date(p.simulation.simulated_clock);
              const label = `${String(clock.getUTCHours()).padStart(2, "0")}:${String(
                clock.getUTCMinutes()
              ).padStart(2, "0")}`;
              const nextPt = {
                label,
                timestamp: p.simulation.simulated_clock,
                energy_kw: p.kpis.total_energy_kw,
                occupancy: p.kpis.total_occupants,
              };
              const last = prev[prev.length - 1];
              if (last && last.label === label) {
                return [...prev.slice(0, -1), nextPt];
              }
              return [...prev.slice(-17), nextPt];
            });

            // Surface toast when a new critical/warning alert appears
            const topAlert: AlertItem | undefined = p.recent_alerts?.[0];
            if (topAlert && !topAlert.acknowledged && topAlert.id !== lastAlertIdRef.current) {
              lastAlertIdRef.current = topAlert.id;
              if (topAlert.severity === "critical") {
                pushToast(topAlert.title, `${topAlert.room_name} — ${topAlert.description}`, "error");
              } else if (topAlert.severity === "warning") {
                pushToast(topAlert.title, `${topAlert.room_name}`, "warning");
              }
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) window.clearInterval(pingTimer);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [pushToast]);

  const toggleDevice = useCallback(
    async (
      deviceId: string,
      payload: { is_on?: boolean; level?: number; target_temp?: number; source?: string }
    ) => {
      try {
        const res = await api.toggleDevice(deviceId, payload);
        pushToast(
          `${res.device.name}`,
          `${res.device.is_on ? "Engaged" : "Standby"}${
            res.device.target_temp ? ` · ${res.device.target_temp}°C` : ""
          }`,
          "success"
        );
      } catch (err) {
        pushToast("Device Control Failed", err instanceof Error ? err.message : "Error", "error");
      }
    },
    [pushToast]
  );

  const controlSimulation = useCallback(
    async (payload: {
      action: "start" | "pause" | "reset" | "set_speed" | "set_scenario";
      speed?: number;
      scenario?: ScenarioId;
    }) => {
      try {
        const nextState = await api.controlSimulation(payload);
        setSimulation(nextState);
        if (payload.action === "reset") {
          pushToast("Simulation Reset", "Restored baseline building telemetry", "info");
        } else if (payload.action === "set_scenario") {
          pushToast("Scenario Activated", `Mode: ${payload.scenario?.replace("_", " ").toUpperCase()}`, "info");
        }
      } catch (err) {
        pushToast("Simulation Control Error", err instanceof Error ? err.message : "Error", "error");
      }
    },
    [pushToast]
  );

  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      try {
        await api.acknowledgeAlert(alertId);
        pushToast("Alert Acknowledged", alertId, "success");
      } catch (err) {
        pushToast("Acknowledgement Failed", err instanceof Error ? err.message : "Error", "error");
      }
    },
    [pushToast]
  );

  const openRoomInTwin = useCallback((roomId: string) => {
    setSelectedRoomId(roomId);
    setActiveTab("twin3d");
  }, []);

  const openRoomInRooms = useCallback((roomId: string) => {
    setSelectedRoomId(roomId);
    setActiveTab("rooms");
  }, []);

  return (
    <BuildingContext.Provider
      value={{
        loading,
        error,
        wsConnected,
        databaseMode,
        activeTab,
        setActiveTab,
        selectedRoomId,
        setSelectedRoomId,
        openRoomInTwin,
        openRoomInRooms,
        simulation,
        kpis,
        rooms,
        devices,
        recentAlerts,
        energyTrend,
        toggleDevice,
        controlSimulation,
        acknowledgeAlert,
        refreshDashboard,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </BuildingContext.Provider>
  );
};

export function useBuilding(): BuildingContextValue {
  const ctx = useContext(BuildingContext);
  if (!ctx) throw new Error("useBuilding must be used within BuildingProvider");
  return ctx;
}
