import React, { useEffect, useState } from "react";
import { Building2, DoorClosed, DoorOpen, Users } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { useBuilding } from "../../store/BuildingContext";
import { KpiTile, Panel, PanelHeader, SkeletonBlock, StatusBadge } from "../../components/ui/Primitives";

export const OccupancyView: React.FC = () => {
  const { simulation, openRoomInTwin } = useBuilding();
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getOccupancyAnalytics>> | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getOccupancyAnalytics()
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [simulation?.tick_count]);

  if (!data) return <SkeletonBlock className="h-96" />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Occupancy & Spatial Utilization</h1>
        <p className="text-xs text-zinc-400">
          Live simulated headcount distribution, vacant zone identification, and diurnal occupancy trends.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Total Occupants"
          value={data.summary.total_occupants}
          unit={`/ ${data.summary.total_capacity}`}
          sublabel={`${data.summary.utilization_pct.toFixed(1)}% building capacity`}
          icon={<Users className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="Occupied Rooms"
          value={data.summary.occupied_rooms}
          sublabel="Active human presence"
          icon={<DoorOpen className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiTile
          label="Empty Rooms"
          value={data.summary.empty_rooms}
          sublabel="Eligible for setback / shutdown"
          icon={<DoorClosed className="h-4 w-4" />}
          accent="amber"
        />
        <KpiTile
          label="Peak Floor Utilization"
          value={`${Math.max(...data.floor_distribution.map((f) => f.utilization_pct)).toFixed(1)}%`}
          sublabel="Across Floors 1–3"
          icon={<Building2 className="h-4 w-4" />}
          accent="cyan"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Floor Occupancy vs Capacity" subtitle="Current headcount distribution by floor" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.floor_distribution} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="floor" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="occupants" name="Occupants" fill="#E6A23C" radius={[3, 3, 0, 0]} />
                <Bar dataKey="capacity" name="Capacity" fill="#27272A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Historical Occupancy Profile" subtitle="Average building occupants by hour (30-day dataset)" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.hourly_trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="avg_occupants" name="Avg Occupants" stroke="#2DD4BF" fill="#2DD4BF" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="Room Occupancy Status Grid" subtitle="Click a zone to jump to its 3D digital twin" />
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.rooms.map((r) => (
            <button
              key={r.id}
              onClick={() => openRoomInTwin(r.id)}
              className="rounded border border-white/[0.08] bg-[#15181E] p-3 text-left transition-colors hover:border-amber-400/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-amber-300">{r.id}</span>
                <StatusBadge status={r.status} />
              </div>
              <div className="mt-1 truncate text-xs font-medium text-zinc-200">{r.name}</div>
              <div className="mt-2.5 flex items-center justify-between font-mono text-xs text-zinc-400">
                <span>
                  {r.occupancy} / {r.capacity} pax
                </span>
                <span>{r.utilization_pct.toFixed(0)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full ${r.occupancy > 0 ? "bg-amber-400" : "bg-zinc-600"}`}
                  style={{ width: `${Math.min(100, r.utilization_pct)}%` }}
                />
              </div>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
};
