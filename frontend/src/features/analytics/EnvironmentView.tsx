import React, { useEffect, useState } from "react";
import { AlertTriangle, Droplets, Thermometer, Wind } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { useBuilding } from "../../store/BuildingContext";
import { KpiTile, Panel, PanelHeader, SkeletonBlock, StatusBadge } from "../../components/ui/Primitives";

export const EnvironmentView: React.FC = () => {
  const { simulation, openRoomInTwin } = useBuilding();
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getEnvironmentAnalytics>> | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getEnvironmentAnalytics()
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [simulation?.tick_count]);

  if (!data) return <SkeletonBlock className="h-96" />;

  const avgTemp = data.rooms.reduce((s, r) => s + r.temperature, 0) / Math.max(1, data.rooms.length);
  const avgHum = data.rooms.reduce((s, r) => s + r.humidity, 0) / Math.max(1, data.rooms.length);
  const avgCo2 = data.rooms.reduce((s, r) => s + r.co2_ppm, 0) / Math.max(1, data.rooms.length);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
          Indoor Environment & Air Quality (IEQ)
        </h1>
        <p className="text-xs text-zinc-400">
          Simulated thermal, humidity, CO2, and AQI monitoring against configurable safety thresholds.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Mean Indoor Temp"
          value={avgTemp.toFixed(1)}
          unit="°C"
          sublabel={`Limit: ${data.thresholds.max_temp_c}°C · Out ${data.outdoor.temperature_c}°C`}
          icon={<Thermometer className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="Mean Relative Humidity"
          value={avgHum.toFixed(1)}
          unit="%"
          sublabel={`Limit: ${data.thresholds.max_humidity_pct}%`}
          icon={<Droplets className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="Mean Indoor CO2"
          value={avgCo2.toFixed(0)}
          unit="ppm"
          sublabel={`Limit: ${data.thresholds.max_co2_ppm} ppm`}
          icon={<Wind className="h-4 w-4" />}
          accent={avgCo2 > data.thresholds.max_co2_ppm ? "amber" : "emerald"}
        />
        <KpiTile
          label="Threshold Exceedances"
          value={data.exceedance_rooms_count}
          unit="zones"
          sublabel="Zones violating configured limits"
          icon={<AlertTriangle className="h-4 w-4" />}
          accent={data.exceedance_rooms_count > 0 ? "rose" : "emerald"}
        />
      </div>

      <Panel>
        <PanelHeader
          title="Building Thermal & CO2 Trajectory"
          subtitle="Averaged simulated sensor readings across all 12 rooms"
        />
        <div className="h-64 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
              <YAxis yAxisId="left" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
              <YAxis yAxisId="right" orientation="right" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#101216",
                  borderColor: "rgba(255,255,255,0.14)",
                  fontSize: "12px",
                }}
              />
              <Line yAxisId="left" type="monotone" dataKey="avg_temp" name="Avg Temp (°C)" stroke="#E6A23C" strokeWidth={2} dot={false} />
              <Line yAxisId="left" type="monotone" dataKey="avg_humidity" name="Humidity (%)" stroke="#2DD4BF" strokeWidth={2} dot={false} />
              <Line yAxisId="right" type="monotone" dataKey="avg_co2" name="CO2 (ppm)" stroke="#F59E0B" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <PanelHeader
          title="Zone-Level Environmental Matrix"
          subtitle={`Configured thresholds: Temp ≤ ${data.thresholds.max_temp_c}°C · RH ≤ ${data.thresholds.max_humidity_pct}% · CO2 ≤ ${data.thresholds.max_co2_ppm} ppm · AQI ≤ ${data.thresholds.max_aqi}`}
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#101216] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <th className="px-4 py-2.5">Zone</th>
                <th className="px-4 py-2.5">Temp</th>
                <th className="px-4 py-2.5">Humidity</th>
                <th className="px-4 py-2.5">CO2</th>
                <th className="px-4 py-2.5">AQI</th>
                <th className="px-4 py-2.5">Flags</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {data.rooms.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-800/30">
                  <td className="px-4 py-2.5">
                    <button
                      onClick={() => openRoomInTwin(r.id)}
                      className="font-mono font-semibold text-amber-300 hover:underline"
                    >
                      {r.id}
                    </button>
                    <div className="text-zinc-300">{r.name}</div>
                  </td>
                  <td className={`px-4 py-2.5 font-mono tabular-nums ${r.temperature >= data.thresholds.max_temp_c ? "text-rose-300 font-semibold" : "text-zinc-200"}`}>
                    {r.temperature.toFixed(1)}°C
                  </td>
                  <td className={`px-4 py-2.5 font-mono tabular-nums ${r.humidity >= data.thresholds.max_humidity_pct ? "text-amber-300 font-semibold" : "text-zinc-200"}`}>
                    {r.humidity.toFixed(1)}%
                  </td>
                  <td className={`px-4 py-2.5 font-mono tabular-nums ${r.co2_ppm >= data.thresholds.max_co2_ppm ? "text-amber-300 font-semibold" : "text-zinc-200"}`}>
                    {r.co2_ppm.toFixed(0)} ppm
                  </td>
                  <td className={`px-4 py-2.5 font-mono tabular-nums ${r.aqi >= data.thresholds.max_aqi ? "text-rose-300 font-semibold" : "text-zinc-200"}`}>
                    {r.aqi.toFixed(0)}
                  </td>
                  <td className="px-4 py-2.5">
                    {r.threshold_flags.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {r.threshold_flags.map((f) => (
                          <span key={f} className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                            {f}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-zinc-500">NOMINAL</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};
