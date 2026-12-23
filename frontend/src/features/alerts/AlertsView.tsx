import React, { useEffect, useState } from "react";
import { AlertTriangle, Box, Check, CheckCheck, ShieldAlert } from "lucide-react";
import { api } from "../../services/api";
import { useBuilding } from "../../store/BuildingContext";
import type { AlertItem } from "../../types/bms";
import { EmptyState, Panel, PanelHeader, StatusBadge } from "../../components/ui/Primitives";

export const AlertsView: React.FC = () => {
  const { simulation, acknowledgeAlert, openRoomInTwin, pushToast } = useBuilding();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [ackFilter, setAckFilter] = useState<string>("all");

  const loadAlerts = async () => {
    try {
      const sev = severityFilter === "all" ? undefined : severityFilter;
      const ack = ackFilter === "all" ? undefined : ackFilter === "ack";
      const res = await api.getAlerts(sev, ack);
      setAlerts(res.alerts);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [severityFilter, ackFilter, simulation?.tick_count, simulation?.scenario]);

  const handleAckAll = async () => {
    try {
      const res = await api.acknowledgeAllAlerts();
      pushToast("Alerts Acknowledged", `${res.acknowledged_count} alert(s) marked acknowledged`, "success");
      loadAlerts();
    } catch (err) {
      pushToast("Action Failed", err instanceof Error ? err.message : "Error", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            Alerts & Incident Management
          </h1>
          <p className="text-xs text-zinc-400">
            Dynamic alerts triggered by simulated thermal, CO2, power draw, and fire/smoke thresholds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter alerts by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>

          <select
            aria-label="Filter alerts by acknowledgement"
            value={ackFilter}
            onChange={(e) => setAckFilter(e.target.value)}
            className="rounded border border-white/[0.1] bg-[#15181E] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="all">All States</option>
            <option value="unack">Unacknowledged</option>
            <option value="ack">Acknowledged</option>
          </select>

          <button
            onClick={handleAckAll}
            className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Acknowledge All
          </button>
        </div>
      </div>

      <Panel className="overflow-hidden">
        <PanelHeader
          title="Active & Historical Incident Log"
          subtitle={`${alerts.length} alert record(s) matching filter`}
        />
        <div className="divide-y divide-white/[0.07]">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className={`flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center ${
                alert.severity === "critical" && !alert.acknowledged ? "bg-rose-500/[0.04]" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={alert.severity} />
                  <span className="font-mono text-xs text-zinc-400">{alert.id}</span>
                  <span className="font-mono text-xs font-semibold text-amber-300">
                    {alert.room_id} (F{alert.floor})
                  </span>
                  <span className="text-xs font-semibold text-zinc-100">{alert.title}</span>
                </div>
                <p className="mt-1 text-xs text-zinc-300">{alert.description}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
                  <span>{alert.timestamp.replace("T", " ").slice(0, 19)} UTC</span>
                  <span>
                    Reading: <strong className="text-zinc-200">{alert.metric_value}</strong> / Limit:{" "}
                    {alert.threshold_value}
                  </span>
                  <span className="text-amber-300/80">SIMULATED</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => openRoomInTwin(alert.room_id)}
                  className="inline-flex items-center gap-1 rounded border border-white/[0.12] bg-[#15181E] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 hover:border-amber-400/40 hover:text-amber-300"
                >
                  <Box className="h-3 w-3" />
                  Locate 3D
                </button>
                {!alert.acknowledged ? (
                  <button
                    onClick={async () => {
                      await acknowledgeAlert(alert.id);
                      loadAlerts();
                    }}
                    className="inline-flex items-center gap-1 rounded border border-teal-500/40 bg-teal-500/15 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-teal-300 hover:bg-teal-500/25"
                  >
                    <Check className="h-3 w-3" />
                    Acknowledge
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded border border-white/[0.1] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400">
                    <ShieldAlert className="h-3 w-3 text-teal-400" />
                    Acknowledged
                  </span>
                )}
              </div>
            </div>
          ))}

          {alerts.length === 0 && (
            <div className="p-6">
              <EmptyState
                title="No Alerts Found"
                description="Try switching filters or triggering a Demo Scenario (Fire Drill / CO2 Surge) in the top bar."
                icon={<AlertTriangle className="h-6 w-6" />}
              />
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
};
