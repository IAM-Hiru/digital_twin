import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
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

const MainContent: React.FC = () => {
  const { activeTab, error, refreshDashboard } = useBuilding();

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-lg border border-rose-500/30 bg-[#161013] p-8 text-center">
        <AlertTriangle className="mb-3 h-8 w-8 text-rose-400" />
        <h2 className="text-sm font-semibold text-rose-200">Backend Connection Unavailable</h2>
        <p className="mt-1 max-w-md text-xs text-zinc-400">{error}</p>
        <button
          onClick={refreshDashboard}
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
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
