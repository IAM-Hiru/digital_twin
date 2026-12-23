import React, { useEffect, useMemo, useState } from "react";
import { Fan, History, Lightbulb, Power, RefreshCw, Snowflake, Wind } from "lucide-react";
import { useBuilding } from "../../store/BuildingContext";
import { api } from "../../services/api";
import type { DeviceActivityLog, DeviceType } from "../../types/bms";
import { Panel, PanelHeader, StatusBadge } from "../../components/ui/Primitives";

export const DevicesView: React.FC = () => {
  const { devices, toggleDevice } = useBuilding();
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [floorFilter, setFloorFilter] = useState<string>("all");
  const [logs, setLogs] = useState<DeviceActivityLog[]>([]);

  const loadLogs = async () => {
    try {
      const res = await api.getDeviceLogs(30);
      setLogs(res.logs);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadLogs();
  }, [devices]);

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (typeFilter !== "all" && d.type !== typeFilter) return false;
      if (floorFilter !== "all" && d.floor !== Number(floorFilter)) return false;
      return true;
    });
  }, [devices, typeFilter, floorFilter]);

  const getIcon = (type: DeviceType) => {
    switch (type) {
      case "light":
        return <Lightbulb className="h-4 w-4" />;
      case "ac":
        return <Snowflake className="h-4 w-4" />;
      case "fan":
        return <Fan className="h-4 w-4" />;
      case "hvac":
        return <Wind className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Virtual Device Control Matrix
          </h1>
          <p className="text-xs text-zinc-400">
            Direct actuation of simulated smart lights, VRF air conditioners, EC fans, and AHU HVAC dampers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["all", "light", "ac", "fan", "hvac"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`rounded border px-2.5 py-1.5 font-mono text-xs uppercase transition-colors ${
                typeFilter === t
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                  : "border-white/[0.1] bg-[#15181E] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t}
            </button>
          ))}

          <select
            aria-label="Filter devices by floor"
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All Floors</option>
            <option value="1">Floor 1</option>
            <option value="2">Floor 2</option>
            <option value="3">Floor 3</option>
          </select>
        </div>
      </div>

      {/* Device Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filteredDevices.map((dev) => (
          <Panel key={dev.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border ${
                    dev.is_on
                      ? "border-amber-400/35 bg-amber-400/10 text-amber-300"
                      : "border-white/[0.1] bg-zinc-800/40 text-zinc-500"
                  }`}
                >
                  {getIcon(dev.type)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-zinc-100">{dev.name}</div>
                  <div className="font-mono text-[11px] text-zinc-400">
                    {dev.room_id} · F{dev.floor}
                  </div>
                </div>
              </div>
              <StatusBadge status={dev.status} />
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Live Draw</div>
                <div className="font-mono text-sm font-semibold text-zinc-200 tabular-nums">
                  {dev.current_kw.toFixed(2)} <span className="text-xs text-zinc-400">/ {dev.rated_kw} kW</span>
                </div>
              </div>

              <button
                onClick={() => toggleDevice(dev.id, { is_on: !dev.is_on, source: "device_matrix" })}
                className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                  dev.is_on
                    ? "border-teal-500/45 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
                    : "border-white/[0.12] bg-zinc-800/60 text-zinc-300 hover:border-amber-400/40"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {dev.is_on ? "ON" : "OFF"}
              </button>
            </div>

            {dev.type === "ac" ? (
              <div className="mt-2.5 flex items-center justify-between text-xs">
                <span className="text-zinc-400">Target Temp</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      toggleDevice(dev.id, {
                        target_temp: Math.max(16, (dev.target_temp ?? 22) - 0.5),
                        source: "device_matrix",
                      })
                    }
                    className="rounded border border-white/[0.12] px-1.5 py-0.5 font-mono text-zinc-300 hover:bg-zinc-800"
                  >
                    -
                  </button>
                  <span className="font-mono text-amber-300">{(dev.target_temp ?? 22).toFixed(1)}°C</span>
                  <button
                    onClick={() =>
                      toggleDevice(dev.id, {
                        target_temp: Math.min(28, (dev.target_temp ?? 22) + 0.5),
                        source: "device_matrix",
                      })
                    }
                    className="rounded border border-white/[0.12] px-1.5 py-0.5 font-mono text-zinc-300 hover:bg-zinc-800"
                  >
                    +
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="text-zinc-400">Output</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={dev.level}
                  onChange={(e) =>
                    toggleDevice(dev.id, { level: Number(e.target.value), source: "device_matrix" })
                  }
                  className="h-1.5 flex-1 accent-amber-400"
                />
                <span className="w-9 text-right font-mono text-zinc-300">{dev.level}%</span>
              </div>
            )}
          </Panel>
        ))}
      </div>

      {/* Activity History Table */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Device Activity & Control Audit Log"
          subtitle="Persisted control transitions in Supabase"
          right={
            <button
              onClick={loadLogs}
              className="inline-flex items-center gap-1.5 rounded border border-white/[0.1] px-2.5 py-1 text-xs text-zinc-300 hover:text-zinc-100"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#101216] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Device</th>
                <th className="px-4 py-2.5">Room</th>
                <th className="px-4 py-2.5">Transition</th>
                <th className="px-4 py-2.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-zinc-800/30">
                  <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-400">
                    {log.timestamp.replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-zinc-200">{log.device_name}</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300">{log.room_id}</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300">
                    {log.previous_state} → <span className="text-teal-300">{log.new_state}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-400">{log.source}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-zinc-400">
                    <History className="mx-auto mb-1 h-4 w-4" />
                    No device activity recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};
