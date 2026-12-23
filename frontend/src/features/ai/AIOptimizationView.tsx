import React, { useEffect, useState } from "react";
import { Brain, CheckCircle2, Cpu, RefreshCw, Sparkles, Zap } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../services/api";
import { useBuilding } from "../../store/BuildingContext";
import type { AIOptimizationResponse } from "../../types/bms";
import { KpiTile, Panel, PanelHeader, SkeletonBlock } from "../../components/ui/Primitives";

export const AIOptimizationView: React.FC = () => {
  const { simulation, pushToast } = useBuilding();
  const [data, setData] = useState<AIOptimizationResponse | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const loadAI = async () => {
    try {
      const res = await api.getAIRecommendations();
      setData(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAI();
  }, [simulation?.tick_count, simulation?.scenario]);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      await api.retrainAIModel();
      await loadAI();
      pushToast("ML Models Retrained", "RandomForestRegressor & IsolationForest updated from Supabase", "success");
    } catch (err) {
      pushToast("Retrain Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setRetraining(false);
    }
  };

  const handleApply = async (recId: string) => {
    setApplyingId(recId);
    try {
      const res = await api.applyAIRecommendation(recId);
      pushToast(
        "Optimization Executed",
        `Updated ${res.affected_devices.length} virtual device(s)`,
        "success"
      );
      await loadAI();
    } catch (err) {
      pushToast("Apply Failed", err instanceof Error ? err.message : "Error", "error");
    } finally {
      setApplyingId(null);
    }
  };

  if (!data) return <SkeletonBlock className="h-96" />;

  const meta = data.model_metadata;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
            AI & Rule-Based Energy Optimization
          </h1>
          <p className="text-xs text-zinc-400">
            Transparent hybrid architecture: deterministic BMS rules separated from scikit-learn ML regression & anomaly detection.
          </p>
        </div>
        <button
          disabled={retraining}
          onClick={handleRetrain}
          className="inline-flex items-center gap-2 rounded border border-violet-400/40 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-300 hover:bg-violet-400/20"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${retraining ? "animate-spin" : ""}`} />
          {retraining ? "Retraining..." : "Retrain ML Models"}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Potential Load Reduction"
          value={data.summary.potential_kw_reduction.toFixed(2)}
          unit="kW"
          sublabel={`~$${data.summary.potential_daily_usd.toFixed(2)}/day estimated savings`}
          icon={<Zap className="h-4 w-4" />}
          accent="emerald"
        />
        <KpiTile
          label="Rule-Engine Findings"
          value={data.summary.rule_based_count}
          sublabel="Deterministic occupancy/setpoint heuristics"
          icon={<Cpu className="h-4 w-4" />}
          accent="cyan"
        />
        <KpiTile
          label="ML Anomaly Findings"
          value={data.summary.ml_based_count}
          sublabel="IsolationForest + residual threshold"
          icon={<Brain className="h-4 w-4" />}
          accent="amber"
        />
        <KpiTile
          label="ML Validation R²"
          value={meta.validation_r2.toFixed(3)}
          sublabel={`MAE ${meta.validation_mae_kw.toFixed(3)} kW (${meta.training_samples} rows)`}
          icon={<Sparkles className="h-4 w-4" />}
          accent="cyan"
        />
      </div>

      {/* Model Transparency Card + 6h ML Forecast */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <Brain className="h-4 w-4" />
            ML Pipeline Transparency
          </div>
          <div className="space-y-2 text-xs">
            <div className="rounded border border-white/[0.08] bg-[#15181E] p-2.5">
              <div className="text-[10px] uppercase text-zinc-500">Load Predictor</div>
              <div className="mt-0.5 font-mono text-zinc-200">{meta.regressor_algorithm}</div>
            </div>
            <div className="rounded border border-white/[0.08] bg-[#15181E] p-2.5">
              <div className="text-[10px] uppercase text-zinc-500">Anomaly Detector</div>
              <div className="mt-0.5 font-mono text-zinc-200">{meta.anomaly_algorithm}</div>
            </div>
            <div className="rounded border border-white/[0.08] bg-[#15181E] p-2.5">
              <div className="text-[10px] uppercase text-zinc-500">Input Features</div>
              <div className="mt-0.5 font-mono text-[11px] text-amber-300">{meta.features.join(", ")}</div>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-400">{meta.note}</p>
          </div>
        </Panel>

        <Panel className="lg:col-span-2">
          <PanelHeader
            title="6-Hour ML Load Forecast: Baseline vs Optimized Policy"
            subtitle="Predicted using trained RandomForestRegressor across all 12 rooms"
          />
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.load_forecast_6h} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="hour_label" tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <YAxis tick={{ fill: "#A1A1AA", fontSize: 11 }} stroke="#27272A" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#101216",
                    borderColor: "rgba(255,255,255,0.14)",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="predicted_baseline_kw" name="Baseline Forecast (kW)" stroke="#F59E0B" strokeWidth={2} />
                <Line type="monotone" dataKey="predicted_optimized_kw" name="Optimized Forecast (kW)" stroke="#2DD4BF" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Recommendations Action List */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Optimization Recommendations"
          subtitle="Click an action button to execute virtual device control immediately"
        />
        <div className="divide-y divide-white/[0.07]">
          {data.recommendations.map((rec) => (
            <div key={rec.id} className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      rec.source_type === "ML_MODEL"
                        ? "border-violet-400/40 bg-violet-400/15 text-violet-300"
                        : "border-amber-400/40 bg-amber-400/15 text-amber-300"
                    }`}
                  >
                    {rec.source_type === "ML_MODEL" ? "ML PREDICTION" : "RULE HEURISTIC"}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      rec.priority === "high"
                        ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                        : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                    }`}
                  >
                    {rec.priority}
                  </span>
                  <span className="text-xs font-semibold text-zinc-100">{rec.title}</span>
                </div>
                <p className="mt-1 text-xs text-zinc-400">{rec.description}</p>
                <div className="mt-1.5 flex flex-wrap gap-4 font-mono text-[11px] text-zinc-400">
                  <span>Confidence: {(rec.confidence * 100).toFixed(0)}%</span>
                  {rec.estimated_kw_savings > 0 && (
                    <span className="text-teal-400">
                      Savings: {rec.estimated_kw_savings.toFixed(2)} kW (${rec.estimated_daily_usd.toFixed(2)}/day)
                    </span>
                  )}
                </div>
              </div>

              {rec.action_label && (
                <button
                  disabled={rec.applied || applyingId === rec.id}
                  onClick={() => handleApply(rec.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    rec.applied
                      ? "border-teal-500/35 bg-teal-500/10 text-teal-300"
                      : "border-amber-400/40 bg-amber-400/15 text-amber-300 hover:bg-amber-400/25"
                  }`}
                >
                  {rec.applied && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {rec.applied ? "Applied" : applyingId === rec.id ? "Applying..." : rec.action_label}
                </button>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* Per-Room ML Residual Diagnostics */}
      <Panel className="overflow-hidden">
        <PanelHeader
          title="Per-Room ML Load Diagnostics"
          subtitle="Live kW vs RandomForest expected kW & IsolationForest anomaly status"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] bg-[#101216] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <th className="px-4 py-2.5">Room</th>
                <th className="px-4 py-2.5">Actual kW</th>
                <th className="px-4 py-2.5">ML Expected kW</th>
                <th className="px-4 py-2.5">Residual</th>
                <th className="px-4 py-2.5">Intensity</th>
                <th className="px-4 py-2.5">Anomaly Flag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07]">
              {data.room_diagnostics.map((row) => (
                <tr key={row.room_id} className="hover:bg-zinc-800/30">
                  <td className="px-4 py-2.5">
                    <span className="font-mono font-semibold text-amber-300">{row.room_id}</span>
                    <span className="ml-2 text-zinc-300">{row.room_name}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-zinc-100">{row.actual_kw.toFixed(2)} kW</td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300">{row.ml_expected_kw.toFixed(2)} kW</td>
                  <td
                    className={`px-4 py-2.5 font-mono ${
                      row.residual_kw > 0.75 ? "text-amber-300" : row.residual_kw < -0.5 ? "text-teal-300" : "text-zinc-400"
                    }`}
                  >
                    {row.residual_kw >= 0 ? "+" : ""}
                    {row.residual_kw.toFixed(2)} kW
                  </td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300">{row.intensity_w_per_sqm} W/m²</td>
                  <td className="px-4 py-2.5">
                    {row.anomaly_detected ? (
                      <span className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-300">
                        ANOMALY
                      </span>
                    ) : (
                      <span className="rounded border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 font-mono text-[10px] text-teal-300">
                        NORMAL
                      </span>
                    )}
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
