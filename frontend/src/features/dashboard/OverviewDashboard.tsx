import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Box,
  Check,
  Cpu,
  Droplets,
  Sparkles,
  Thermometer,
  Users,
  Zap,
} from "lucide-react";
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
import { useBuilding } from "../../store/BuildingContext";
import { api } from "../../services/api";
import type { OptimizationRecommendation } from "../../types/bms";
import { KpiTile, Panel, PanelHeader, SkeletonBlock, StatusBadge } from "../../components/ui/Primitives";

export const OverviewDashboard: React.FC = () => {
  const {
    loading,
    kpis,
    rooms,
    recentAlerts,
    energyTrend,
    simulation,
    setActiveTab,
    openRoomInTwin,
    acknowledgeAlert,
    pushToast,
  } = useBuilding();

  const [topRecs, setTopRecs] = useState<OptimizationRecommendation[]>([]);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    api
      .getAIRecommendations()
      .then((res) => {
        if (mounted) setTopRecs(res.recommendations.slice(0, 4));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [simulation?.tick_count, simulation?.scenario]);

  const handleApply = async (recId: string) => {
    setApplyingId(recId);
    try {
      await api.applyAIRecommendation(recId);
      setTopRecs((prev) => prev.map((r) => (r.id === recId ? { ...r, applied: true } : r)));
      pushToast("Optimization Applied", "Virtual devices updated via AI recommendation", "success");
    } catch (err) {
      pushToast("Apply Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setApplyingId(null);
    }
  };

  if (loading || !kpis) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SkeletonBlock className="h-80 lg:col-span-2" />
          <SkeletonBlock className="h-80" />
        </div>
      </div>
    );
  }

  const floorLoads = [1, 2, 3].map((f) => {
    const fRooms = rooms.filter((r) => r.floor === f);
    return {
      floor: `Floor ${f}`,
      kw: Number(fRooms.reduce((s, r) => s + r.energy_kw, 0).toFixed(2)),
      avgTemp: Number((fRooms.reduce((s, r) => s + r.temperature, 0) / Math.max(1, fRooms.length)).toFixed(1)),
      occ: fRooms.reduce((s, r) => s + r.occupancy, 0),
    };
  });

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Building Operations Overview
          </h1>
          <p className="text-xs text-zinc-400">
            Real-time telemetry across 3 floors · 12 monitored zones · 48 virtual IoT actuators
          </p>
        </div>
        <button
          onClick={() => setActiveTab("twin3d")}
          className="inline-flex items-center gap-2 rounded border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/20"
        >
          <Box className="h-4 w-4" />
          Open Interactive 3D Twin
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 6 Primary KPI Tiles */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiTile
          label="Total Energy"
          value={kpis.total_energy_kw.toFixed(2)}
          unit="kW"
          sublabel={`${kpis.total_daily_kwh.toFixed(0)} kWh today`}
          icon={<Zap className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="Avg Temperature"
          value={kpis.avg_temperature_c.toFixed(1)}
          unit="°C"
          sublabel={`Outdoor ${simulation?.outdoor_temp_c.toFixed(1) ?? "--"}°C`}
          icon={<Thermometer className="h-4 w-4" />}
          accent={kpis.avg_temperature_c > 26.5 ? "amber" : "cyan"}
        />
        <KpiTile
          label="Avg Humidity"
          value={kpis.avg_humidity_pct.toFixed(1)}
          unit="%"
          sublabel={`Avg CO2 ${kpis.avg_co2_ppm.toFixed(0)} ppm`}
          icon={<Droplets className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="Occupied Rooms"
          value={`${kpis.occupied_rooms}/${kpis.total_rooms}`}
          sublabel={`${kpis.total_occupants} active occupants`}
          icon={<Users className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiTile
          label="Virtual Devices"
          value={`${kpis.active_devices}/${kpis.total_devices}`}
          sublabel="Lights, VRF AC, Fans, AHU"
          icon={<Cpu className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="System Health"
          value={`${kpis.health_score}%`}
          sublabel={`${kpis.active_alerts} unack alert(s)`}
          icon={<Activity className="h-4 w-4" />}
          accent={
            kpis.health_status === "critical"
              ? "rose"
              : kpis.health_status === "degraded"
                ? "amber"
                : "emerald"
          }
        />
      </div>

      {/* Main Charts + Floor Load */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <PanelHeader
            title="Live Building Power & Occupancy Trend"
            subtitle="Continuous simulated telemetry stream (kW & headcount)"
            right={<StatusBadge status={kpis.health_status} />}
          />
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={energyTrend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="kwFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E6A23C" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#E6A23C" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    borderRadius: "6px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="energy_kw"
                  name="Power (kW)"
                  stroke="#E6A23C"
                  strokeWidth={2}
                  fill="url(#kwFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Floor-Wise Load Distribution" subtitle="Live kW draw per floor deck" />
          <div className="h-52 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={floorLoads} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="floor" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    borderRadius: "6px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="kw" name="Load (kW)" fill="#2DD4BF" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="border-t border-white/[0.07] px-4 py-3 space-y-1.5">
            {floorLoads.map((fl) => (
              <div key={fl.floor} className="flex items-center justify-between font-mono text-xs">
                <span className="text-zinc-300">{fl.floor}</span>
                <span className="text-zinc-400">
                  {fl.avgTemp}°C · {fl.occ} occ · <strong className="text-amber-300">{fl.kw} kW</strong>
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Bottom Split: Recent Alerts + AI Recommendations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Recent System Alerts"
            subtitle="Dynamic threshold & simulated safety triggers"
            right={
              <button
                onClick={() => setActiveTab("alerts")}
                className="text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                View All →
              </button>
            }
          />
          <div className="divide-y divide-white/[0.07]">
            {recentAlerts.slice(0, 5).map((alert) => (
              <div key={alert.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={alert.severity} />
                    <button
                      onClick={() => openRoomInTwin(alert.room_id)}
                      className="font-mono text-xs font-semibold text-amber-300 hover:underline"
                    >
                      {alert.room_id}
                    </button>
                    <span className="text-xs font-medium text-zinc-200">{alert.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{alert.description}</p>
                </div>
                {!alert.acknowledged ? (
                  <button
                    onClick={() => acknowledgeAlert(alert.id)}
                    className="shrink-0 rounded border border-white/[0.12] bg-zinc-800/50 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-amber-400/40 hover:text-amber-300"
                  >
                    Ack
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-teal-400">
                    <Check className="h-3 w-3" />
                    ACK
                  </span>
                )}
              </div>
            ))}
            {recentAlerts.length === 0 && (
              <div className="p-6 text-center text-xs text-zinc-400">
                No alerts recorded. System operating within nominal thresholds.
              </div>
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="AI & Rule-Based Energy Recommendations"
            subtitle="Actionable savings from Rule Engine & scikit-learn diagnostics"
            right={
              <button
                onClick={() => setActiveTab("ai")}
                className="text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                Full Optimizer →
              </button>
            }
          />
          <div className="divide-y divide-white/[0.07]">
            {topRecs.map((rec) => (
              <div key={rec.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        rec.source_type === "ML_MODEL"
                          ? "border-violet-400/35 bg-violet-400/10 text-violet-300"
                          : "border-amber-400/35 bg-amber-400/10 text-amber-300"
                      }`}
                    >
                      {rec.source_type === "ML_MODEL" ? "ML MODEL" : "RULE ENGINE"}
                    </span>
                    <span className="text-xs font-medium text-zinc-200">{rec.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">{rec.description}</p>
                  {rec.estimated_kw_savings > 0 && (
                    <p className="mt-1 font-mono text-[11px] text-teal-400">
                      Est. savings: {rec.estimated_kw_savings.toFixed(2)} kW (~${rec.estimated_daily_usd.toFixed(2)}/day)
                    </p>
                  )}
                </div>
                {rec.action_label && (
                  <button
                    disabled={rec.applied || applyingId === rec.id}
                    onClick={() => handleApply(rec.id)}
                    className={`shrink-0 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      rec.applied
                        ? "border-teal-500/30 bg-teal-500/10 text-teal-300"
                        : "border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                    }`}
                  >
                    {rec.applied ? "Applied" : applyingId === rec.id ? "..." : rec.action_label}
                  </button>
                )}
              </div>
            ))}
            {topRecs.length === 0 && (
              <div className="flex flex-col items-center justify-center p-6 text-center text-xs text-zinc-400">
                <Sparkles className="mb-2 h-5 w-5 text-teal-400" />
                Building zones are currently running near optimal efficiency.
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
};
