import React, { useEffect, useState } from "react";
import { DollarSign, Gauge, Sun, Zap } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { useBuilding } from "../../store/BuildingContext";
import { KpiTile, Panel, PanelHeader, SkeletonBlock } from "../../components/ui/Primitives";

const PIE_COLORS = ["#E6A23C", "#2DD4BF", "#2DD4BF", "#F59E0B"];

export const EnergyAnalyticsView: React.FC = () => {
  const { simulation } = useBuilding();
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("daily");
  const [floor, setFloor] = useState<number | undefined>(undefined);
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getEnergyAnalytics>> | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getEnergyAnalytics(range, floor)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [range, floor, simulation?.tick_count]);

  if (!data) {
    return (
      <div className="space-y-4">
        <SkeletonBlock className="h-28" />
        <SkeletonBlock className="h-80" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Energy & Load Analytics</h1>
          <p className="text-xs text-zinc-400">
            Daily, weekly, and monthly consumption profiles, EUI efficiency metrics, and subsystem demand.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["daily", "weekly", "monthly"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded border px-3 py-1.5 font-mono text-xs uppercase ${
                range === r
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                  : "border-white/[0.1] bg-[#15181E] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {r}
            </button>
          ))}

          <select
            aria-label="Filter energy analytics by floor"
            value={floor ?? "all"}
            onChange={(e) => setFloor(e.target.value === "all" ? undefined : Number(e.target.value))}
            className="rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All Floors</option>
            <option value="1">Floor 1</option>
            <option value="2">Floor 2</option>
            <option value="3">Floor 3</option>
          </select>
        </div>
      </div>

      {/* Efficiency KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Live Building Load"
          value={data.efficiency.live_total_kw.toFixed(2)}
          unit="kW"
          sublabel={`${data.efficiency.daily_total_kwh.toFixed(1)} kWh cumulative`}
          icon={<Zap className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="Energy Intensity (EUI)"
          value={data.efficiency.eui_kwh_per_sqm_day.toFixed(3)}
          unit="kWh/m²"
          sublabel="Normalized daily footprint intensity"
          icon={<Gauge className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiTile
          label="Rooftop Solar Offset"
          value={data.efficiency.solar_offset_pct.toFixed(1)}
          unit="%"
          sublabel={`${data.efficiency.solar_generation_kw.toFixed(2)} kW PV output`}
          icon={<Sun className="h-4 w-4" />}
          accent="amber"
        />
        <KpiTile
          label="Est. Daily Utility Cost"
          value={`$${data.efficiency.estimated_daily_cost_usd.toFixed(2)}`}
          sublabel="Based on configured tariff"
          icon={<DollarSign className="h-4 w-4" />}
          accent="cyan"
        />
      </div>

      {/* Consumption Series + Device Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <PanelHeader
            title={`${range.toUpperCase()} Consumption History`}
            subtitle="Aggregated from Supabase telemetry_history"
          />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.series} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="kwh" name="Energy (kWh)" stroke="#E6A23C" fill="#E6A23C" fillOpacity={0.18} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Subsystem Power Share" subtitle="Live kW by virtual device category" />
          <div className="h-52 p-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.device_usage}
                  dataKey="live_kw"
                  nameKey="type"
                  innerRadius={45}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {data.device_usage.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 border-t border-white/[0.07] px-4 py-3">
            {data.device_usage.map((d, idx) => (
              <div key={d.type} className="flex items-center justify-between font-mono text-xs">
                <span className="flex items-center gap-2 text-zinc-300">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {d.type}
                </span>
                <span className="text-zinc-200">{d.live_kw.toFixed(2)} kW</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Room-wise Energy & Peak Periods */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <PanelHeader title="Room-Wise Daily Energy Ranking" subtitle="Daily kWh and live draw by zone" />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.room_usage} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="room_id" tick={{ fill: "#A1A1AA", fontSize: 10 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="daily_kwh" name="Daily (kWh)" fill="#2DD4BF" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Peak Demand Periods" subtitle="Highest average hourly load windows" />
          <div className="divide-y divide-white/[0.07]">
            {data.peak_periods.map((pk, idx) => (
              <div key={pk.hour} className="flex items-center justify-between px-4 py-3 text-xs">
                <span className="font-mono text-zinc-300">
                  #{idx + 1} · {pk.hour} UTC
                </span>
                <span className="font-mono font-semibold text-amber-300">{pk.avg_kw.toFixed(2)} kW / zone</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
};
