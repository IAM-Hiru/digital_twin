import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Box,
  Command,
  Compass,
  DoorOpen,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Sparkles,
  Sun,
  Thermometer,
  Users,
  X,
} from "lucide-react";
import { useBuilding } from "../store/BuildingContext";
import type { NavTab, ScenarioId } from "../types/bms";
import { ToastStack } from "../components/ui/Primitives";

const NAV_GROUPS: {
  label: string;
  items: { id: NavTab; label: string; shortLabel: string; icon: React.ReactNode }[];
}[] = [
  {
    label: "Spatial & Control",
    items: [
      { id: "dashboard", label: "Control Overview", shortLabel: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
      { id: "twin3d", label: "3D Building Studio", shortLabel: "3D Twin", icon: <Box className="h-4 w-4" /> },
      { id: "rooms", label: "Zone Directory", shortLabel: "Zones", icon: <DoorOpen className="h-4 w-4" /> },
      { id: "devices", label: "Actuator Matrix", shortLabel: "Devices", icon: <Sliders className="h-4 w-4" /> },
    ],
  },
  {
    label: "Telemetry & Audit",
    items: [
      { id: "energy", label: "Energy Analytics", shortLabel: "Energy", icon: <BarChart3 className="h-4 w-4" /> },
      { id: "environment", label: "Indoor Environment", shortLabel: "Climate", icon: <Thermometer className="h-4 w-4" /> },
      { id: "occupancy", label: "Space Utilization", shortLabel: "Occupancy", icon: <Users className="h-4 w-4" /> },
      { id: "alerts", label: "Incidents & Alerts", shortLabel: "Alerts", icon: <AlertTriangle className="h-4 w-4" /> },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { id: "ai", label: "Optimization Engine", shortLabel: "Optimizer", icon: <Sparkles className="h-4 w-4" /> },
      { id: "reports", label: "Reports & CSV", shortLabel: "Reports", icon: <FileSpreadsheet className="h-4 w-4" /> },
      { id: "settings", label: "System Settings", shortLabel: "Settings", icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

const SCENARIOS: { id: ScenarioId; label: string }[] = [
  { id: "normal", label: "Normal Ops" },
  { id: "peak_load", label: "Peak Heatwave" },
  { id: "fire_drill", label: "Fire Drill (F2-LAB)" },
  { id: "co2_surge", label: "CO2 Surge" },
  { id: "energy_waste", label: "Idle Waste" },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeTab,
    setActiveTab,
    wsConnected,
    simulation,
    kpis,
    rooms,
    openRoomInTwin,
    controlSimulation,
    toasts,
    dismissToast,
  } = useBuilding();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery("");
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const simTime = simulation?.simulated_clock
    ? new Date(simulation.simulated_clock).toISOString().slice(11, 16)
    : "--:--";

  const activeNavMeta = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.id === activeTab);
      if (found) return found;
    }
    return NAV_GROUPS[0].items[0];
  }, [activeTab]);

  const cmdMatches = useMemo(() => {
    const q = cmdQuery.toLowerCase().trim();
    const navItems = NAV_GROUPS.flatMap((g) => g.items).filter(
      (i) => !q || i.label.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)
    );
    const roomItems = rooms
      .filter((r) => !q || r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
      .slice(0, 6);
    return { navItems, roomItems };
  }, [cmdQuery, rooms]);

  const renderSidebar = (mobile = false) => {
    const collapsed = !mobile && sidebarCollapsed;
    return (
      <div className="flex h-full flex-col border-r border-white/[0.07] bg-[#0D0F12] transition-all duration-200">
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-white/[0.07] px-3.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-400/35 bg-amber-400/10 text-amber-300">
              <Compass className="h-4 w-4" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-display text-xs font-bold tracking-[0.12em] text-zinc-100 uppercase">
                  Apex TwinBMS
                </div>
                <div className="truncate font-mono text-[10px] text-zinc-500">MERIDIAN · WING A</div>
              </div>
            )}
          </div>

          {mobile ? (
            <button
              onClick={() => setMobileNavOpen(false)}
              className="rounded p-1 text-zinc-400 hover:text-zinc-100"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="rounded p-1.5 text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  const alertCount = item.id === "alerts" ? kpis?.active_alerts || 0 : 0;
                  return (
                    <button
                      key={item.id}
                      title={collapsed ? item.label : undefined}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`group relative flex w-full items-center ${
                        collapsed ? "justify-center px-2" : "justify-between px-2.5"
                      } rounded-md py-2 text-left text-[13px] font-medium transition-all duration-150 ${
                        active
                          ? "bg-amber-400/[0.11] text-amber-200"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-amber-400" />
                      )}
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`transition-colors ${
                            active ? "text-amber-300" : "text-zinc-500 group-hover:text-zinc-300"
                          }`}
                        >
                          {item.icon}
                        </span>
                        {!collapsed && <span>{item.label}</span>}
                      </span>
                      {!collapsed && alertCount > 0 && (
                        <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                          {alertCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Status Card */}
        {!collapsed ? (
          <div className="border-t border-white/[0.07] p-3">
            <div className="rounded-md border border-white/[0.07] bg-[#13161B] px-3 py-2.5">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <Activity className="h-3 w-3 text-teal-400" />
                  Digital Twin Sim
                </span>
                <span className="text-amber-300">VIRTUAL</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                Software sensor telemetry & actuators backed by Supabase.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex justify-center border-t border-white/[0.07] py-3">
            <Activity className="h-4 w-4 text-teal-400" />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#0B0C0E] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-zinc-100">
      {/* Desktop Collapsible Rail */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          sidebarCollapsed ? "w-[68px]" : "w-60"
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64">{renderSidebar(true)}</div>
          <div
            className="flex-1 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Command Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0F1115]/95 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md border border-white/[0.1] p-1.5 text-zinc-300 hover:bg-white/[0.06] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-xs">
              <span className="hidden font-mono text-zinc-500 sm:inline">MERIDIAN-A</span>
              <span className="hidden text-zinc-600 sm:inline">/</span>
              <span className="font-display font-semibold tracking-wide text-zinc-100">
                {activeNavMeta.label}
              </span>
            </div>

            <div className="flex items-center gap-2 border-l border-white/[0.08] pl-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-medium ${
                  wsConnected
                    ? "border-teal-400/30 bg-teal-400/10 text-teal-300"
                    : "border-amber-400/30 bg-amber-400/10 text-amber-300"
                }`}
              >
                <Radio className={`h-3 w-3 ${wsConnected ? "animate-pulse" : ""}`} />
                {wsConnected ? "LIVE STREAM" : "SYNCING"}
              </span>

              <span className="hidden rounded border border-white/[0.1] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-400 md:inline-block">
                SIMULATED DATA
              </span>
            </div>

            {simulation && (
              <div className="hidden items-center gap-3 border-l border-white/[0.08] pl-3 font-mono text-xs text-zinc-400 xl:flex">
                <span>{simTime} UTC</span>
                <span>OUT {simulation.outdoor_temp_c.toFixed(1)}°C</span>
                <span className="flex items-center gap-1 text-amber-300">
                  <Sun className="h-3.5 w-3.5" />
                  {simulation.solar_generation_kw.toFixed(1)} kW
                </span>
              </div>
            )}
          </div>

          {/* Right Controls: Command Search + Simulation Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery("");
              }}
              className="hidden items-center gap-2 rounded-md border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-400 transition-colors hover:border-amber-400/35 hover:text-zinc-200 sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick Jump</span>
              <kbd className="inline-flex items-center gap-0.5 rounded border border-white/[0.1] bg-[#0B0C0E] px-1 py-0.5 font-mono text-[10px] text-zinc-400">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            <div className="flex items-center rounded-md border border-white/[0.1] bg-[#15181E]">
              <button
                onClick={() =>
                  controlSimulation({ action: simulation?.running ? "pause" : "start" })
                }
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.05]"
                title={simulation?.running ? "Pause simulation" : "Start simulation"}
              >
                {simulation?.running ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-teal-400" />
                    <span className="hidden sm:inline">Start</span>
                  </>
                )}
              </button>
              <div className="h-4 w-px bg-white/[0.08]" />
              <button
                onClick={() => controlSimulation({ action: "reset" })}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.05]"
                title="Reset simulation to baseline"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>

            <select
              aria-label="Simulation speed"
              value={simulation?.speed ?? 1}
              onChange={(e) =>
                controlSimulation({ action: "set_speed", speed: Number(e.target.value) })
              }
              className="rounded-md border border-white/[0.1] bg-[#15181E] px-2 py-1.5 font-mono text-xs text-zinc-200 focus:border-amber-400 focus:outline-none"
            >
              <option value={0.5}>0.5x</option>
              <option value={1}>1x</option>
              <option value={2}>2x</option>
              <option value={5}>5x</option>
            </select>

            <select
              aria-label="Simulation demo scenario"
              value={simulation?.scenario ?? "normal"}
              onChange={(e) =>
                controlSimulation({
                  action: "set_scenario",
                  scenario: e.target.value as ScenarioId,
                })
              }
              className={`rounded-md border px-2.5 py-1.5 text-xs font-medium focus:outline-none ${
                simulation?.scenario === "fire_drill"
                  ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                  : simulation?.scenario && simulation.scenario !== "normal"
                    ? "border-amber-400/45 bg-amber-400/10 text-amber-200"
                    : "border-white/[0.1] bg-[#15181E] text-zinc-200"
              }`}
            >
              {SCENARIOS.map((sc) => (
                <option key={sc.id} value={sc.id} className="bg-[#121417] text-zinc-100">
                  Scenario: {sc.label}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Main Content Area: Full-bleed for 3D Twin Studio, spaced dots for analytics */}
        <main
          className={`flex-1 overflow-y-auto ${
            activeTab === "twin3d" ? "bg-[#08090B] p-0" : "architectural-dots p-4 md:p-6"
          }`}
        >
          <div key={activeTab} className="view-enter h-full">
            {children}
          </div>
        </main>
      </div>

      {/* Ctrl+K Quick Command Palette */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20 backdrop-blur-sm"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-white/[0.12] bg-[#121417] shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
              <Search className="h-4 w-4 text-zinc-400" />
              <input
                autoFocus
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to view or 3D room (e.g. F2-LAB, Energy, 3D)..."
                className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none"
              />
              <button
                onClick={() => setCmdOpen(false)}
                className="rounded border border-white/[0.1] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-3">
              {cmdMatches.navItems.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Modules
                  </div>
                  {cmdMatches.navItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setCmdOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-amber-400/10 hover:text-amber-200"
                    >
                      <span className="text-zinc-400">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {cmdMatches.roomItems.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Jump to 3D Zone
                  </div>
                  {cmdMatches.roomItems.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        openRoomInTwin(r.id);
                        setCmdOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-amber-400/10"
                    >
                      <span>
                        <strong className="font-mono text-amber-300">{r.id}</strong> · {r.name}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {r.temperature.toFixed(1)}°C · {r.energy_kw.toFixed(1)} kW
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
