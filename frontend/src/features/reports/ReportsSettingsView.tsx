import React, { useEffect, useState } from "react";
import { Database, Download, FileSpreadsheet, Printer, Save, Server } from "lucide-react";
import { api, getApiBaseUrl, setApiBaseUrl } from "../../services/api";
import { useBuilding } from "../../store/BuildingContext";
import type { BuildingSettings } from "../../types/bms";
import { Panel, PanelHeader, SkeletonBlock } from "../../components/ui/Primitives";

export const ReportsView: React.FC = () => {
  const [reportType, setReportType] = useState<"daily" | "weekly" | "monthly" | "environment">("daily");
  const [report, setReport] = useState<Awaited<ReturnType<typeof api.getReport>> | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getReport(reportType)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [reportType]);

  const columns = report?.rows?.[0] ? Object.keys(report.rows[0]) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Performance & Compliance Reports
          </h1>
          <p className="text-xs text-zinc-400">
            Generate, inspect, print, or export CSV operational reports from live & historical telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["daily", "weekly", "monthly", "environment"] as const).map((rt) => (
            <button
              key={rt}
              onClick={() => setReportType(rt)}
              className={`rounded border px-3 py-1.5 font-mono text-xs uppercase ${
                reportType === rt
                  ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                  : "border-white/[0.1] bg-[#15181E] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {rt}
            </button>
          ))}
        </div>
      </div>

      {!report ? (
        <SkeletonBlock className="h-80" />
      ) : (
        <Panel className="overflow-hidden">
          <PanelHeader
            title={report.title}
            subtitle={`${report.building_name} · Generated ${report.generated_at.replace("T", " ").slice(0, 19)} UTC · ${report.data_label}`}
            right={
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-300 hover:text-zinc-100"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <a
                  href={api.getReportCsvUrl(reportType)}
                  download
                  className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
              </div>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#101216] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-2.5">
                      {col.replace(/_/g, " ")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07]">
                {report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-zinc-800/30">
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-2.5 font-mono text-zinc-200 tabular-nums">
                        {String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-2 border-t border-white/[0.07] bg-[#101216] px-4 py-2.5 font-mono text-[11px] text-zinc-400">
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-400" />
            {report.rows.length} zone rows included · {report.data_label}
          </div>
        </Panel>
      )}
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const { pushToast, refreshDashboard } = useBuilding();
  const [settings, setSettings] = useState<BuildingSettings | null>(null);
  const [dbInfo, setDbInfo] = useState<{ mode: string; uri: string }>({ mode: "", uri: "" });
  const [mobileApiUrl, setMobileApiUrl] = useState<string>(() => getApiBaseUrl());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        setSettings(res.settings);
        setDbInfo({ mode: res.database_mode, uri: res.database_uri });
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      await refreshDashboard();
      pushToast("Settings Saved", "Building configuration & alert thresholds persisted to Supabase", "success");
    } catch (err) {
      pushToast("Save Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <SkeletonBlock className="h-96" />;

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">System & Threshold Settings</h1>
          <p className="text-xs text-zinc-400">
            Configure building metadata, alert limits, simulation speed, and notification behavior.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/25"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save All Settings"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel className="p-4 space-y-4">
          <PanelHeader title="Building Profile & Simulation" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs text-zinc-300 sm:col-span-2">
              Building Name
              <input
                type="text"
                value={settings.building_name}
                onChange={(e) => setSettings({ ...settings, building_name: e.target.value })}
                className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-3 py-2 text-xs text-zinc-100"
              />
            </label>
            <label className="text-xs text-zinc-300">
              Location / Campus
              <input
                type="text"
                value={settings.location}
                onChange={(e) => setSettings({ ...settings, location: e.target.value })}
                className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-3 py-2 text-xs text-zinc-100"
              />
            </label>
            <label className="text-xs text-zinc-300">
              Electricity Tariff ($/kWh)
              <input
                type="number"
                step="0.01"
                value={settings.electricity_tariff_usd}
                onChange={(e) => setSettings({ ...settings, electricity_tariff_usd: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-3 py-2 font-mono text-xs text-zinc-100"
              />
            </label>
            <label className="text-xs text-zinc-300">
              Simulation Speed Multiplier
              <select
                value={settings.simulation_speed}
                onChange={(e) => setSettings({ ...settings, simulation_speed: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-3 py-2 font-mono text-xs text-zinc-100"
              >
                <option value={0.5}>0.5x</option>
                <option value={1}>1.0x</option>
                <option value={2}>2.0x</option>
                <option value={5}>5.0x</option>
              </select>
            </label>
            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={settings.notifications_enabled}
                  onChange={(e) => setSettings({ ...settings, notifications_enabled: e.target.checked })}
                  className="accent-amber-400"
                />
                Enable Real-Time Toast Alerts
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={settings.auto_mitigation_alerts}
                  onChange={(e) => setSettings({ ...settings, auto_mitigation_alerts: e.target.checked })}
                  className="accent-amber-400"
                />
                Surface AI Auto-Mitigation Hints
              </label>
            </div>
          </div>

          <div className="rounded border border-white/[0.08] bg-[#15181E] p-3 font-mono text-xs">
            <div className="flex items-center gap-2 text-amber-300">
              <Database className="h-3.5 w-3.5" />
              Database Engine: {dbInfo.mode}
            </div>
            <div className="mt-1 text-[11px] text-zinc-400">{dbInfo.uri}</div>
          </div>

          <div className="rounded border border-white/[0.08] bg-[#15181E] p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <Server className="h-3.5 w-3.5 text-amber-300" />
              Mobile / Remote Backend URL
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                value={mobileApiUrl}
                onChange={(e) => setMobileApiUrl(e.target.value)}
                placeholder="https://your-backend.onrender.com (or blank for local proxy)"
                className="flex-1 min-w-[200px] rounded border border-white/[0.1] bg-[#0E1013] px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
              <button
                type="button"
                onClick={() => {
                  setApiBaseUrl(mobileApiUrl);
                  window.location.reload();
                }}
                className="rounded border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-400/25"
              >
                Apply & Reload
              </button>
            </div>
          </div>
        </Panel>

        <Panel className="p-4 space-y-4">
          <PanelHeader title="Sensor Alert Thresholds" subtitle="Applied immediately by simulation engine" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                ["max_temp_c", "High Temp Alert (°C)", 0.5],
                ["min_temp_c", "Low Temp Alert (°C)", 0.5],
                ["max_humidity_pct", "Max Humidity (%)", 1],
                ["max_co2_ppm", "Max CO2 (ppm)", 50],
                ["max_aqi", "Max AQI Threshold", 5],
                ["abnormal_room_kw", "Abnormal Room Load (kW)", 0.5],
                ["fire_temp_c", "Fire Thermal Threshold (°C)", 1],
              ] as const
            ).map(([key, label, step]) => (
              <label key={key} className="text-xs text-zinc-300">
                {label}
                <input
                  type="number"
                  step={step}
                  value={settings.thresholds[key]}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      thresholds: {
                        ...settings.thresholds,
                        [key]: Number(e.target.value),
                      },
                    })
                  }
                  className="mt-1 w-full rounded border border-white/[0.1] bg-[#15181E] px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </label>
            ))}
          </div>
        </Panel>
      </div>
    </form>
  );
};
