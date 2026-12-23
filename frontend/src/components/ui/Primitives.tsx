import React from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import type { AlertSeverity, RoomStatus, ToastMessage } from "../../types/bms";

export const Panel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "" }) => (
  <div
    className={`rounded-lg border border-white/[0.08] bg-[#121417] shadow-panel transition-colors ${className}`}
  >
    {children}
  </div>
);

export const PanelHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
    <div>
      <h2 className="font-display text-xs font-semibold uppercase tracking-[0.09em] text-zinc-200">
        {title}
      </h2>
      {subtitle && <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>}
    </div>
    {right && <div className="flex items-center gap-2">{right}</div>}
  </div>
);

export const StatusBadge: React.FC<{
  status:
    | RoomStatus
    | AlertSeverity
    | "nominal"
    | "degraded"
    | "online"
    | "standby"
    | "fault"
    | "occupied"
    | "empty";
  label?: string;
}> = ({ status, label }) => {
  const styles: Record<string, string> = {
    optimal: "border-teal-400/30 bg-teal-400/10 text-teal-300",
    nominal: "border-teal-400/30 bg-teal-400/10 text-teal-300",
    online: "border-teal-400/30 bg-teal-400/10 text-teal-300",
    occupied: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    info: "border-zinc-400/25 bg-zinc-400/10 text-zinc-300",
    elevated: "border-amber-400/35 bg-amber-400/10 text-amber-300",
    warning: "border-amber-400/35 bg-amber-400/10 text-amber-300",
    degraded: "border-amber-400/35 bg-amber-400/10 text-amber-300",
    critical: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    fault: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    standby: "border-zinc-600/40 bg-zinc-800/60 text-zinc-400",
    empty: "border-zinc-600/40 bg-zinc-800/60 text-zinc-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${
        styles[status] || styles.info
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "critical" || status === "fault"
            ? "bg-rose-400 animate-pulse"
            : status === "warning" || status === "elevated" || status === "degraded" || status === "occupied"
              ? "bg-amber-400"
              : status === "standby" || status === "empty"
                ? "bg-zinc-500"
                : "bg-teal-400"
        }`}
      />
      {label ?? status}
    </span>
  );
};

export const KpiTile: React.FC<{
  label: string;
  value: string | number;
  unit?: string;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: "cyan" | "emerald" | "amber" | "rose";
}> = ({ label, value, unit, sublabel, icon, accent = "cyan" }) => {
  const accentRing: Record<string, string> = {
    cyan: "text-amber-300 border-amber-400/25 bg-amber-400/[0.07]",
    emerald: "text-teal-300 border-teal-400/25 bg-teal-400/[0.07]",
    amber: "text-amber-300 border-amber-400/25 bg-amber-400/[0.07]",
    rose: "text-rose-400 border-rose-500/30 bg-rose-500/[0.08]",
  };
  return (
    <Panel className="group p-4 hover:border-white/[0.14]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-400">{label}</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
              {value}
            </span>
            {unit && <span className="font-mono text-xs text-zinc-400">{unit}</span>}
          </div>
          {sublabel && <p className="mt-1.5 text-xs text-zinc-400">{sublabel}</p>}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-transform duration-200 group-hover:scale-105 ${accentRing[accent]}`}
        >
          {icon}
        </div>
      </div>
    </Panel>
  );
};

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = "h-24 w-full" }) => (
  <div className={`animate-pulse rounded-lg border border-white/[0.06] bg-[#16191E] ${className}`} />
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
}> = ({ title, description, icon }) => (
  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/[0.12] bg-[#0E1013] px-6 py-10 text-center">
    {icon && <div className="mb-3 text-zinc-500">{icon}</div>}
    <p className="text-sm font-medium text-zinc-200">{title}</p>
    <p className="mt-1 max-w-md text-xs text-zinc-400">{description}</p>
  </div>
);

export const ToastStack: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-float backdrop-blur-md ${
            t.tone === "error"
              ? "border-rose-500/40 bg-[#1B1115]/95 text-rose-100"
              : t.tone === "warning"
                ? "border-amber-400/40 bg-[#1A160E]/95 text-amber-100"
                : t.tone === "success"
                  ? "border-teal-400/35 bg-[#0E1918]/95 text-teal-100"
                  : "border-white/[0.14] bg-[#14171B]/95 text-zinc-100"
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {t.tone === "error" ? (
              <XCircle className="h-4 w-4 text-rose-400" />
            ) : t.tone === "warning" ? (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            ) : t.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-teal-400" />
            ) : (
              <Info className="h-4 w-4 text-amber-300" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold">{t.title}</p>
            {t.detail && <p className="mt-0.5 text-[11px] text-zinc-300/85">{t.detail}</p>}
          </div>
          <button
            onClick={() => onDismiss(t.id)}
            className="text-zinc-400 hover:text-zinc-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
