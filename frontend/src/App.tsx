import React, { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { AlertTriangle, RefreshCw, Server } from "lucide-react";
import { BuildingProvider, useBuilding } from "./store/BuildingContext";
import { AppShell } from "./layouts/AppShell";
import { OverviewDashboard } from "./features/dashboard/OverviewDashboard";
import { DigitalTwinView } from "./features/twin3d/DigitalTwinView";
import { RoomsView } from "./features/rooms/RoomsView";
import { DevicesView } from "./features/devices/DevicesView";
import { EnergyAnalyticsView } from "./features/analytics/EnergyAnalyticsView";
import { EnvironmentView } from "./features/analytics/EnvironmentView";
import { OccupancyView } from "./features/analytics/OccupancyView";
import { AlertsView } from "./features/alerts/AlertsView";
import { AIOptimizationView } from "./features/ai/AIOptimizationView";
import { ReportsView, SettingsView } from "./features/reports/ReportsSettingsView";
import { getApiBaseUrl, setApiBaseUrl } from "./services/api";

const MainContent: React.FC = () => {
  const { activeTab, error, refreshDashboard } = useBuilding();
  const [backendInput, setBackendInput] = useState(getApiBaseUrl());
  const isNative = Capacitor.isNativePlatform();
  const activeTarget = getApiBaseUrl() || "Same-origin proxy (/api)";

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-lg border border-rose-500/30 bg-[#161013] p-6 text-center">
        <AlertTriangle className="mb-3 h-8 w-8 text-rose-400" />
        <h2 className="text-sm font-semibold text-rose-200">Connecting to Backend Server</h2>
        <p className="mt-1 max-w-md text-xs text-zinc-400">
          Could not reach <span className="font-mono text-zinc-200">{activeTarget}</span>. If your Render
          free backend was sleeping, wait 20–30s and click Retry.
        </p>

        <div className="mt-5 w-full max-w-md space-y-2 rounded-lg border border-white/[0.1] bg-[#101216] p-4 text-left">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            <Server className="h-3.5 w-3.5 text-amber-300" />
            Backend API URL
          </label>
          <input
            type="url"
            value={backendInput}
            onChange={(e) => setBackendInput(e.target.value)}
            placeholder="https://your-backend.onrender.com"
            className="w-full rounded border border-white/[0.12] bg-[#15181E] px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {isNative ? (
              <button
                type="button"
                onClick={() => setBackendInput("http://10.0.2.2:8000")}
                className="rounded border border-white/[0.1] px-2 py-1 font-mono text-[10px] text-zinc-400 hover:text-zinc-200"
              >
                Emulator (10.0.2.2)
              </button>
            ) : (
              <span className="text-[11px] text-zinc-500">Paste your Render HTTPS URL</span>
            )}
            <button
              type="button"
              onClick={() => {
                setApiBaseUrl(backendInput);
                window.location.reload();
              }}
              className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Save & Connect
            </button>
          </div>
        </div>

        <button
          onClick={refreshDashboard}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-white/[0.12] bg-[#15181E] px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-zinc-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry Connection
        </button>
      </div>
    );
  }

  switch (activeTab) {
    case "dashboard":
      return <OverviewDashboard />;
    case "twin3d":
      return <DigitalTwinView />;
    case "rooms":
      return <RoomsView />;
    case "devices":
      return <DevicesView />;
    case "energy":
      return <EnergyAnalyticsView />;
    case "environment":
      return <EnvironmentView />;
    case "occupancy":
      return <OccupancyView />;
    case "alerts":
      return <AlertsView />;
    case "ai":
      return <AIOptimizationView />;
    case "reports":
      return <ReportsView />;
    case "settings":
      return <SettingsView />;
    default:
      return <OverviewDashboard />;
  }
};

export function App() {
  return (
    <BuildingProvider>
      <AppShell>
        <MainContent />
      </AppShell>
    </BuildingProvider>
  );
}

export default App;
