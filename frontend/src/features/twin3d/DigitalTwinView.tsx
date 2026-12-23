import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Box,
  Compass,
  Crosshair,
  Droplets,
  Eye,
  Fan,
  Flame,
  Layers,
  Lightbulb,
  Maximize2,
  Minimize2,
  Minus,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Power,
  RotateCcw,
  Sliders,
  Sun,
  Tag,
  Thermometer,
  Users,
  Wind,
  Zap,
} from "lucide-react";
import { useBuilding } from "../../store/BuildingContext";
import { BuildingScene, type CameraPreset, type TwinColorMode } from "../../three/BuildingScene";
import { StatusBadge } from "../../components/ui/Primitives";

class SceneErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center bg-[#08090B] p-6 text-center">
          <AlertTriangle className="mb-2 h-8 w-8 text-amber-400" />
          <p className="text-sm font-semibold text-zinc-200">3D WebGL Context Fallback</p>
          <p className="mt-1 max-w-md text-xs text-zinc-400">{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

export const DigitalTwinView: React.FC = () => {
  const {
    rooms,
    devices,
    kpis,
    recentAlerts,
    selectedRoomId,
    setSelectedRoomId,
    toggleDevice,
    pushToast,
  } = useBuilding();

  const [activeFloor, setActiveFloor] = useState<number | "all">("all");
  const [explodeGap, setExplodeGap] = useState<number>(0);
  const [colorMode, setColorMode] = useState<TwinColorMode>("status");
  const [showLabels, setShowLabels] = useState(true);
  const [showShell, setShowShell] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [daylight, setDaylight] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("iso");
  const [resetSignal, setResetSignal] = useState(0);
  const [standaloneMode, setStandaloneMode] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [batchBusy, setBatchBusy] = useState(false);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const roomDevices = useMemo(
    () => (selectedRoom ? devices.filter((d) => d.room_id === selectedRoom.id) : []),
    [devices, selectedRoom]
  );

  const roomAlerts = useMemo(
    () =>
      selectedRoom
        ? recentAlerts.filter((a) => a.room_id === selectedRoom.id && !a.acknowledged)
        : [],
    [recentAlerts, selectedRoom]
  );

  const handleBatchLights = async (turnOn: boolean) => {
    setBatchBusy(true);
    try {
      const targets = devices.filter(
        (d) => d.type === "light" && (activeFloor === "all" || d.floor === activeFloor) && d.is_on !== turnOn
      );
      await Promise.all(
        targets.map((d) => toggleDevice(d.id, { is_on: turnOn, source: "3d_master_control" }))
      );
      pushToast(
        turnOn ? "Zone Lighting Engaged" : "Zone Lighting Shut Off",
        `${targets.length} light group(s) updated`,
        "success"
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const handleEcoHvac = async () => {
    setBatchBusy(true);
    try {
      const targets = devices.filter(
        (d) =>
          d.type === "ac" &&
          (activeFloor === "all" || d.floor === activeFloor) &&
          d.room_id !== "F2-SERVER"
      );
      await Promise.all(
        targets.map((d) => toggleDevice(d.id, { is_on: true, target_temp: 23.5, source: "3d_eco_hvac" }))
      );
      pushToast("Eco Climate Applied", "Non-critical VRF units set to 23.5°C", "success");
    } finally {
      setBatchBusy(false);
    }
  };

  const containerClass = standaloneMode
    ? "fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-[#08090B] lg:flex-row"
    : "relative flex h-full min-h-[calc(100vh-4.5rem)] w-full flex-col overflow-hidden bg-[#08090B] lg:flex-row";

  return (
    <div className={containerClass}>
      {/* Full-Bleed Interactive 3D Viewport */}
      <div className="relative min-h-[55vh] flex-1 overflow-hidden touch-none">
        <SceneErrorBoundary>
          <BuildingScene
            rooms={rooms}
            devices={devices}
            alerts={recentAlerts}
            selectedRoomId={selectedRoom?.id ?? null}
            onSelectRoom={(rid) => {
              setSelectedRoomId(rid);
              setInspectorOpen(true);
            }}
            activeFloor={activeFloor}
            explodeGap={explodeGap}
            colorMode={colorMode}
            showLabels={showLabels}
            showShell={showShell}
            autoOrbit={autoOrbit}
            daylight={daylight}
            cameraPreset={cameraPreset}
            resetSignal={resetSignal}
          />
        </SceneErrorBoundary>

        {/* Top-Left Floating Spatial Controls */}
        <div className="pointer-events-auto absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#101216]/85 px-2.5 py-1.5 shadow-float backdrop-blur-md">
            <span className="mr-1 hidden items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300 sm:inline-flex">
              <Box className="h-3.5 w-3.5" />
              3D Studio
            </span>

            {(["all", 1, 2, 3] as const).map((f) => (
              <button
                key={String(f)}
                onClick={() => {
                  setActiveFloor(f);
                  setCameraPreset("iso");
                  setResetSignal((n) => n + 1);
                }}
                className={`rounded px-2 py-1 font-mono text-xs transition-colors ${
                  activeFloor === f
                    ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40"
                    : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                }`}
              >
                {f === "all" ? "ALL" : `F${f}`}
              </button>
            ))}

            <div className="mx-1 h-4 w-px bg-white/[0.1]" />

            <button
              onClick={() => setExplodeGap((g) => (g > 0 ? 0 : 2.6))}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                explodeGap > 0
                  ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40"
                  : "text-zinc-300 hover:bg-white/[0.06]"
              }`}
              title="Vertically separate floor decks"
            >
              <Layers className="h-3.5 w-3.5" />
              Explode
            </button>

            {explodeGap > 0 && (
              <input
                type="range"
                min={0.5}
                max={4.5}
                step={0.2}
                value={explodeGap}
                onChange={(e) => setExplodeGap(Number(e.target.value))}
                aria-label="Floor separation spacing"
                className="w-16 accent-amber-400"
              />
            )}

            <button
              onClick={() => setShowShell((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                showShell
                  ? "bg-white/[0.08] text-zinc-100"
                  : "text-zinc-400 hover:bg-white/[0.06]"
              }`}
              title="Toggle glass facade shell"
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Shell</span>
            </button>

            <button
              onClick={() => setShowLabels((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                showLabels
                  ? "bg-white/[0.08] text-zinc-100"
                  : "text-zinc-400 hover:bg-white/[0.06]"
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Tags</span>
            </button>

            <button
              onClick={() => setAutoOrbit((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                autoOrbit
                  ? "bg-teal-400/20 text-teal-200 ring-1 ring-teal-400/40"
                  : "text-zinc-400 hover:bg-white/[0.06]"
              }`}
              title="Turntable auto-orbit"
            >
              <Orbit className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Orbit</span>
            </button>

            <button
              onClick={() => setDaylight((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                daylight
                  ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40"
                  : "text-zinc-400 hover:bg-white/[0.06]"
              }`}
              title="Toggle ambient studio light"
            >
              <Sun className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Top-Right: Layer Mode + Standalone Fullscreen + Inspector Toggle */}
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#101216]/85 px-2.5 py-1.5 shadow-float backdrop-blur-md">
            <select
              aria-label="3D visualization layer"
              value={colorMode}
              onChange={(e) => setColorMode(e.target.value as TwinColorMode)}
              className="rounded border border-white/[0.1] bg-[#171A20] px-2 py-1 text-xs text-zinc-200 focus:border-amber-400 focus:outline-none"
            >
              <option value="status">Layer: Health & Alerts</option>
              <option value="temperature">Layer: Thermal Heatmap</option>
              <option value="energy">Layer: Power Load</option>
              <option value="occupancy">Layer: Occupancy</option>
            </select>

            <button
              onClick={() => setStandaloneMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                standaloneMode
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-200"
                  : "border-white/[0.1] bg-[#171A20] text-zinc-200 hover:border-amber-400/35"
              }`}
              title={standaloneMode ? "Exit standalone 3D studio" : "Operate 3D building standalone"}
            >
              {standaloneMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{standaloneMode ? "Exit Fullscreen" : "Standalone 3D"}</span>
            </button>

            <button
              onClick={() => setInspectorOpen((v) => !v)}
              className="rounded border border-white/[0.1] bg-[#171A20] p-1.5 text-zinc-300 hover:text-zinc-100"
              title={inspectorOpen ? "Hide zone inspector" : "Show zone inspector"}
              aria-label={inspectorOpen ? "Hide zone inspector" : "Show zone inspector"}
            >
              {inspectorOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Bottom-Left Color Legend + Live Summary */}
        <div className="pointer-events-none absolute bottom-16 left-3.5 hidden flex-wrap items-center gap-3 rounded-lg border border-white/[0.08] bg-[#101216]/85 px-3 py-1.5 font-mono text-[11px] text-zinc-300 backdrop-blur-md xl:flex">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-teal-400" />
            Optimal
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Warning
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Critical / Fire
          </span>
          {kpis && (
            <span className="border-l border-white/[0.1] pl-3 text-zinc-400">
              {kpis.total_energy_kw.toFixed(1)} kW · {kpis.avg_temperature_c.toFixed(1)}°C ·{" "}
              {kpis.total_occupants} pax · {kpis.active_devices}/{kpis.total_devices} on
            </span>
          )}
        </div>

        {/* Bottom-Center Floating Camera & Standalone Building Operations Dock */}
        <div className="pointer-events-auto absolute bottom-3 left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#101216]/90 px-2.5 py-1.5 shadow-float backdrop-blur-md">
          {(
            [
              ["iso", "Iso"],
              ["top", "Plan"],
              ["front", "Elevation"],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              onClick={() => {
                setCameraPreset(preset);
                setResetSignal((n) => n + 1);
              }}
              className={`rounded px-2 py-1 font-mono text-[11px] transition-colors ${
                cameraPreset === preset
                  ? "bg-amber-400/20 text-amber-200"
                  : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              }`}
            >
              {label}
            </button>
          ))}

          <button
            onClick={() => {
              setCameraPreset("focus");
              setResetSignal((n) => n + 1);
            }}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] transition-colors ${
              cameraPreset === "focus"
                ? "bg-amber-400/20 text-amber-200"
                : "text-zinc-300 hover:bg-white/[0.06]"
            }`}
            title="Fly camera to selected room"
          >
            <Crosshair className="h-3 w-3" />
            Focus
          </button>

          <button
            onClick={() => {
              setActiveFloor("all");
              setExplodeGap(0);
              setCameraPreset("iso");
              setResetSignal((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] text-zinc-300 hover:bg-white/[0.06]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>

          <div className="mx-1 hidden h-4 w-px bg-white/[0.12] sm:block" />

          <button
            disabled={batchBusy}
            onClick={() => handleBatchLights(false)}
            className="hidden items-center gap-1 rounded border border-white/[0.08] bg-[#171A20] px-2 py-1 text-[11px] text-zinc-300 hover:border-amber-400/40 hover:text-amber-200 sm:inline-flex"
            title="Turn off all lights on active floor"
          >
            <Lightbulb className="h-3 w-3 text-zinc-400" />
            Lights Off
          </button>

          <button
            disabled={batchBusy}
            onClick={() => handleBatchLights(true)}
            className="hidden items-center gap-1 rounded border border-white/[0.08] bg-[#171A20] px-2 py-1 text-[11px] text-zinc-300 hover:border-amber-400/40 hover:text-amber-200 md:inline-flex"
            title="Turn on all lights on active floor"
          >
            <Lightbulb className="h-3 w-3 text-amber-300" />
            Lights On
          </button>

          <button
            disabled={batchBusy}
            onClick={handleEcoHvac}
            className="hidden items-center gap-1 rounded border border-teal-400/25 bg-teal-400/10 px-2 py-1 text-[11px] font-medium text-teal-300 hover:bg-teal-400/20 md:inline-flex"
            title="Set non-critical VRF climate units to 23.5°C"
          >
            <Sliders className="h-3 w-3" />
            Eco HVAC
          </button>
        </div>
      </div>

      {/* Collapsible Floating/Docked Right Zone Command Inspector */}
      {inspectorOpen && (
        <aside className="flex max-h-[42vh] w-full shrink-0 flex-col border-t border-white/[0.08] bg-[#101216]/95 backdrop-blur-md lg:max-h-none lg:w-[360px] lg:border-t-0 lg:border-l">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
            <div>
              <div className="font-display text-xs font-semibold uppercase tracking-[0.09em] text-zinc-200">
                Zone Command Inspector
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                {selectedRoom ? `${selectedRoom.id} · Floor ${selectedRoom.floor}` : "Click a 3D zone"}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {selectedRoom && <StatusBadge status={selectedRoom.status} />}
              <button
                onClick={() => setInspectorOpen(false)}
                className="rounded border border-white/[0.1] p-1 text-zinc-400 hover:text-zinc-100 lg:hidden"
                aria-label="Close inspector"
              >
                <PanelRightClose className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {selectedRoom ? (
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-zinc-100">
                    {selectedRoom.name}
                  </h3>
                  <span className="rounded border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                    {selectedRoom.zone}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-zinc-400">
                  {selectedRoom.area_sqm} m² · Cap {selectedRoom.capacity} · SIMULATED
                </p>
              </div>

              {selectedRoom.fire_detected && (
                <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/50 bg-rose-500/15 p-3 text-rose-200">
                  <Flame className="mt-0.5 h-4 w-4 shrink-0 text-rose-400 animate-pulse" />
                  <div className="text-xs">
                    <p className="font-semibold">Simulated Fire & Smoke Active</p>
                    <p className="mt-0.5 text-rose-200/80">
                      Smoke {selectedRoom.smoke_level.toFixed(0)}% · Temp {selectedRoom.temperature.toFixed(1)}°C
                    </p>
                  </div>
                </div>
              )}

              {roomAlerts.length > 0 && !selectedRoom.fire_detected && (
                <div className="rounded-lg border border-amber-400/35 bg-amber-400/10 p-2.5 text-xs text-amber-200">
                  <span className="font-semibold">{roomAlerts[0].title}:</span> {roomAlerts[0].description}
                </div>
              )}

              {/* Live Telemetry Tiles */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-white/[0.07] bg-[#15181E] p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Thermometer className="h-3.5 w-3.5 text-amber-300" />
                    Temperature
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
                    {selectedRoom.temperature.toFixed(1)} <span className="text-xs text-zinc-400">°C</span>
                  </div>
                </div>

                <div className="rounded-md border border-white/[0.07] bg-[#15181E] p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Droplets className="h-3.5 w-3.5 text-teal-300" />
                    Humidity
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
                    {selectedRoom.humidity.toFixed(1)} <span className="text-xs text-zinc-400">%</span>
                  </div>
                </div>

                <div className="rounded-md border border-white/[0.07] bg-[#15181E] p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Wind className="h-3.5 w-3.5 text-teal-300" />
                    CO2 / IAQ
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
                    {selectedRoom.co2_ppm.toFixed(0)} <span className="text-xs text-zinc-400">ppm</span>
                  </div>
                </div>

                <div className="rounded-md border border-white/[0.07] bg-[#15181E] p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                    Live Draw
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
                    {selectedRoom.energy_kw.toFixed(2)} <span className="text-xs text-zinc-400">kW</span>
                  </div>
                </div>
              </div>

              {/* Occupancy Progress */}
              <div className="rounded-md border border-white/[0.07] bg-[#15181E] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <Users className="h-3.5 w-3.5 text-amber-300" />
                    Occupancy
                  </span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {selectedRoom.occupancy} / {selectedRoom.capacity}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (selectedRoom.occupancy / Math.max(1, selectedRoom.capacity)) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Direct Virtual Actuators */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    3D Room Actuators
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">{roomDevices.length} UNITS</span>
                </div>
                <div className="space-y-2">
                  {roomDevices.map((dev) => (
                    <div
                      key={dev.id}
                      className="rounded-md border border-white/[0.07] bg-[#15181E] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${
                              dev.is_on
                                ? "border-amber-400/35 bg-amber-400/15 text-amber-300"
                                : "border-white/[0.08] bg-zinc-800/50 text-zinc-500"
                            }`}
                          >
                            {dev.type === "light" ? (
                              <Lightbulb className="h-3.5 w-3.5" />
                            ) : dev.type === "fan" ? (
                              <Fan className="h-3.5 w-3.5" />
                            ) : (
                              <Wind className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-zinc-200">
                              {dev.type.toUpperCase()}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
                              {dev.current_kw.toFixed(2)} kW
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() =>
                            toggleDevice(dev.id, { is_on: !dev.is_on, source: "3d_inspector" })
                          }
                          className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
                            dev.is_on
                              ? "border-teal-400/40 bg-teal-400/15 text-teal-300 hover:bg-teal-400/25"
                              : "border-white/[0.1] bg-zinc-800/70 text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          {dev.is_on ? "ON" : "OFF"}
                        </button>
                      </div>

                      {dev.type === "ac" && (
                        <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-xs">
                          <span className="text-zinc-400">Cooling Setpoint</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                toggleDevice(dev.id, {
                                  target_temp: Math.max(16, (dev.target_temp ?? 22) - 0.5),
                                  source: "3d_inspector",
                                })
                              }
                              className="rounded border border-white/[0.1] p-0.5 text-zinc-300 hover:bg-white/[0.08]"
                              aria-label="Decrease AC target temperature"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-12 text-center font-mono text-amber-300 tabular-nums">
                              {(dev.target_temp ?? 22).toFixed(1)}°C
                            </span>
                            <button
                              onClick={() =>
                                toggleDevice(dev.id, {
                                  target_temp: Math.min(28, (dev.target_temp ?? 22) + 0.5),
                                  source: "3d_inspector",
                                })
                              }
                              className="rounded border border-white/[0.1] p-0.5 text-zinc-300 hover:bg-white/[0.08]"
                              aria-label="Increase AC target temperature"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Jump to Any Zone */}
              <div className="border-t border-white/[0.07] pt-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  <Compass className="h-3 w-3" />
                  Quick Zone Switch
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {rooms.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        setSelectedRoomId(r.id);
                        if (activeFloor !== "all") setActiveFloor(r.floor);
                        setCameraPreset("focus");
                        setResetSignal((n) => n + 1);
                      }}
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                        r.id === selectedRoom.id
                          ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                          : r.fire_detected
                            ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
                            : "border-white/[0.08] bg-[#15181E] text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {r.id}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 text-xs text-zinc-400">Loading building zones...</div>
          )}
        </aside>
      )}
    </div>
  );
};
