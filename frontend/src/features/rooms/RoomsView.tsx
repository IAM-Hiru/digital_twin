import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Box, Search, SlidersHorizontal, X } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useBuilding } from "../../store/BuildingContext";
import { api } from "../../services/api";
import type { Room, VirtualDevice } from "../../types/bms";
import { EmptyState, Panel, PanelHeader, StatusBadge } from "../../components/ui/Primitives";

type SortKey = "id" | "floor" | "temperature" | "humidity" | "occupancy" | "energy_kw";

export const RoomsView: React.FC = () => {
  const { rooms, devices, selectedRoomId, setSelectedRoomId, openRoomInTwin, toggleDevice, pushToast } =
    useBuilding();

  const [search, setSearch] = useState("");
  const [floorFilter, setFloorFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("id");
  const [sortAsc, setSortAsc] = useState(true);
  const [detailRoom, setDetailRoom] = useState<Room | null>(null);
  const [roomHistory, setRoomHistory] = useState<Array<Record<string, unknown>>>([]);
  const [editTargetTemp, setEditTargetTemp] = useState<number>(22.0);
  const [editCapacity, setEditCapacity] = useState<number>(20);
  const [savingConfig, setSavingConfig] = useState(false);

  const filteredRooms = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = rooms.filter((r) => {
      if (floorFilter !== "all" && r.floor !== Number(floorFilter)) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q && !r.id.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q) && !r.zone.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" && typeof bv === "string") {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
  }, [rooms, search, floorFilter, statusFilter, sortKey, sortAsc]);

  const activeDetail = useMemo(
    () => (detailRoom ? rooms.find((r) => r.id === detailRoom.id) || detailRoom : null),
    [detailRoom, rooms]
  );

  const openDetailModal = async (room: Room) => {
    setDetailRoom(room);
    setSelectedRoomId(room.id);
    setEditTargetTemp(room.target_temp);
    setEditCapacity(room.capacity);
    try {
      const res = await api.getRoomDetail(room.id);
      setRoomHistory(res.history);
    } catch {
      setRoomHistory([]);
    }
  };

  useEffect(() => {
    if (selectedRoomId && !detailRoom) {
      // Keep selection synced without auto-opening modal on tab switch unless clicked
    }
  }, [selectedRoomId, detailRoom]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const handleSaveConfig = async () => {
    if (!activeDetail) return;
    setSavingConfig(true);
    try {
      await api.updateRoomConfig(activeDetail.id, {
        target_temp: editTargetTemp,
        capacity: editCapacity,
      });
      pushToast("Room Configuration Saved", `${activeDetail.id} parameters persisted to Supabase`, "success");
    } catch (err) {
      pushToast("Update Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const roomDevices: VirtualDevice[] = useMemo(
    () => (activeDetail ? devices.filter((d) => d.room_id === activeDetail.id) : []),
    [devices, activeDetail]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Room & Zone Management</h1>
          <p className="text-xs text-zinc-400">
            Search, filter, and inspect live room telemetry. Click any row to open detailed zone controls.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <Panel className="p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Room ID, name, or zone..."
              className="w-full rounded border border-white/[0.1] bg-[#15181E] py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by floor"
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All Floors</option>
            <option value="1">Floor 1</option>
            <option value="2">Floor 2</option>
            <option value="3">Floor 3</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All Statuses</option>
            <option value="optimal">Optimal</option>
            <option value="elevated">Elevated</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </Panel>

      {/* Rooms Table */}
      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#101216] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {[
                  ["id", "Room ID"],
                  ["floor", "Floor"],
                  ["temperature", "Temp"],
                  ["humidity", "Humidity"],
                  ["occupancy", "Occupancy"],
                  ["energy_kw", "Power"],
                ].map(([key, label]) => (
                  <th key={key} className="px-4 py-3">
                    <button
                      onClick={() => handleSort(key as SortKey)}
                      className="inline-flex items-center gap-1 hover:text-zinc-200"
                    >
                      {label}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                ))}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {filteredRooms.map((room) => (
                <tr
                  key={room.id}
                  onClick={() => openDetailModal(room)}
                  className="cursor-pointer transition-colors hover:bg-zinc-800/35"
                >
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-amber-300">{room.id}</div>
                    <div className="text-zinc-200">{room.name}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">
                    F{room.floor} · <span className="text-zinc-500 uppercase">{room.zone}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-200 tabular-nums">
                    {room.temperature.toFixed(1)}°C
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300 tabular-nums">
                    {room.humidity.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300 tabular-nums">
                    {room.occupancy} / {room.capacity}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-zinc-100 tabular-nums">
                    {room.energy_kw.toFixed(2)} kW
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={room.status} />
                  </td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => openRoomInTwin(room.id)}
                      className="inline-flex items-center gap-1 rounded border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] text-amber-300 hover:bg-amber-400/20"
                    >
                      <Box className="h-3 w-3" />
                      3D View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredRooms.length === 0 && (
            <div className="p-6">
              <EmptyState
                title="No matching rooms"
                description="Adjust your search query or floor/status filters."
                icon={<SlidersHorizontal className="h-6 w-6" />}
              />
            </div>
          )}
        </div>
      </Panel>

      {/* Room Detailed Monitoring Modal / Drawer */}
      {activeDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-white/[0.1] bg-[#121417] shadow-2xl">
            <PanelHeader
              title={`${activeDetail.id} — ${activeDetail.name}`}
              subtitle={`Floor ${activeDetail.floor} · ${activeDetail.area_sqm} m² · Zone: ${activeDetail.zone}`}
              right={
                <button
                  onClick={() => setDetailRoom(null)}
                  className="rounded border border-white/[0.12] p-1 text-zinc-400 hover:text-zinc-100"
                  aria-label="Close room detail"
                >
                  <X className="h-4 w-4" />
                </button>
              }
            />
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Live Metrics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded border border-white/[0.08] bg-[#15181E] p-3">
                  <div className="text-[11px] text-zinc-400">Temp</div>
                  <div className="mt-1 font-mono text-base font-semibold text-zinc-100">
                    {activeDetail.temperature.toFixed(1)}°C
                  </div>
                </div>
                <div className="rounded border border-white/[0.08] bg-[#15181E] p-3">
                  <div className="text-[11px] text-zinc-400">Humidity</div>
                  <div className="mt-1 font-mono text-base font-semibold text-zinc-100">
                    {activeDetail.humidity.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded border border-white/[0.08] bg-[#15181E] p-3">
                  <div className="text-[11px] text-zinc-400">CO2</div>
                  <div className="mt-1 font-mono text-base font-semibold text-zinc-100">
                    {activeDetail.co2_ppm.toFixed(0)} ppm
                  </div>
                </div>
                <div className="rounded border border-white/[0.08] bg-[#15181E] p-3">
                  <div className="text-[11px] text-zinc-400">Energy</div>
                  <div className="mt-1 font-mono text-base font-semibold text-amber-300">
                    {activeDetail.energy_kw.toFixed(2)} kW
                  </div>
                </div>
              </div>

              {/* Historical Room Trend */}
              <div className="rounded border border-white/[0.08] bg-[#15181E] p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Recent Room Energy & Thermal History (Supabase)
                </div>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={roomHistory.map((h) => ({
                        time: String(h.timestamp || "").slice(11, 16),
                        kw: Number(h.energy_kw || 0),
                        temp: Number(h.temperature || 0),
                      }))}
                    >
                      <XAxis dataKey="time" tick={{ fill: "#71717A", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#71717A", fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#101216",
                          borderColor: "rgba(255,255,255,0.14)",
                          fontSize: "11px",
                        }}
                      />
                      <Line type="monotone" dataKey="kw" name="Energy (kW)" stroke="#E6A23C" dot={false} strokeWidth={2} />
                      <Line type="monotone" dataKey="temp" name="Temp (°C)" stroke="#F59E0B" dot={false} strokeWidth={1.5} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Attached Virtual Devices */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Zone Virtual Devices
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {roomDevices.map((dev) => (
                    <div
                      key={dev.id}
                      className="flex items-center justify-between rounded border border-white/[0.08] bg-[#15181E] px-3 py-2.5"
                    >
                      <div>
                        <div className="text-xs font-medium text-zinc-200">{dev.type.toUpperCase()}</div>
                        <div className="font-mono text-[11px] text-zinc-400">{dev.current_kw.toFixed(2)} kW</div>
                      </div>
                      <button
                        onClick={() => toggleDevice(dev.id, { is_on: !dev.is_on, source: "room_drawer" })}
                        className={`rounded border px-2.5 py-1 font-mono text-xs font-semibold ${
                          dev.is_on
                            ? "border-teal-500/40 bg-teal-500/15 text-teal-300"
                            : "border-white/[0.1] bg-zinc-800/60 text-zinc-400"
                        }`}
                      >
                        {dev.is_on ? "ON" : "OFF"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Zone Configuration */}
              <div className="rounded border border-white/[0.08] bg-[#15181E] p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Room Configuration
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-zinc-300">
                    Target Temp (°C)
                    <input
                      type="number"
                      step={0.5}
                      min={16}
                      max={30}
                      value={editTargetTemp}
                      onChange={(e) => setEditTargetTemp(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </label>
                  <label className="text-xs text-zinc-300">
                    Max Occupancy Capacity
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => openRoomInTwin(activeDetail.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    <Box className="h-3.5 w-3.5" />
                    Inspect in 3D Twin
                  </button>
                  <button
                    disabled={savingConfig}
                    onClick={handleSaveConfig}
                    className="rounded border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/25"
                  >
                    {savingConfig ? "Saving..." : "Save Configuration"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
