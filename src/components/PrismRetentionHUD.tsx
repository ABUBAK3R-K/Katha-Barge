"use client";

import { Activity, AlertTriangle, CheckCircle2, Zap } from "lucide-react";
import type { PrismRoutingDirective, PrismScores } from "@/lib/types";

interface PrismRetentionHUDProps {
  scores: PrismScores;
  latencyMs: number | null;
  directive: PrismRoutingDirective | null;
  flashKey: number;
}

const DIRECTIVE_LABELS: Record<
  PrismRoutingDirective,
  { title: string; tone: string }
> = {
  correct_misconception: {
    title: "Host B Interrupting · Citing Book",
    tone: "bg-amber-500/15 text-amber-800 border-amber-400/50",
  },
  concede_and_escalate: {
    title: "Host B Conceding · Escalating Edge Case",
    tone: "bg-emerald-500/15 text-emerald-800 border-emerald-400/50",
  },
  unlock_boss_fight: {
    title: "Mastery Verified · Boss Fight Ready",
    tone: "bg-emerald-600 text-white border-emerald-600",
  },
  probe_deeper: {
    title: "Host A Probing Beyond Recall",
    tone: "bg-[#F3EFE7] text-[#141413] border-[#D8D0C1]",
  },
};

export function PrismRetentionHUD({
  scores,
  latencyMs,
  directive,
  flashKey,
}: PrismRetentionHUDProps) {
  const misconceptionAlert = scores.core_misconception > 0.65;
  const synthesisHigh = scores.deep_synthesis > 0.7;

  const metrics = [
    {
      key: "surface_recall",
      label: "Surface Recall",
      value: scores.surface_recall,
      barClass: "bg-[#625F58]",
      hint: "Fact repetition",
    },
    {
      key: "deep_synthesis",
      label: "Deep Synthesis",
      value: scores.deep_synthesis,
      barClass: synthesisHigh ? "bg-[#10B981]" : "bg-[#E85D04]",
      hint: "Mechanisms & trade-offs",
    },
    {
      key: "core_misconception",
      label: "Core Misconception",
      value: scores.core_misconception,
      barClass: misconceptionAlert ? "bg-amber-500 animate-pulse" : "bg-amber-400/80",
      hint: misconceptionAlert ? "Alert > 65%!" : "Contradiction radar",
    },
    {
      key: "ready_for_boss_fight",
      label: "Boss Fight Ready",
      value: scores.ready_for_boss_fight,
      barClass:
        scores.ready_for_boss_fight >= 0.75 ? "bg-[#10B981]" : "bg-[#141413]",
      hint: "Unlocks at 75%",
    },
  ];

  return (
    <section
      key={flashKey}
      className={`rounded-2xl border bg-white/90 p-4 shadow-[0_1px_2px_rgba(20,20,19,0.04)] transition-all ${
        flashKey > 0 ? "animate-prism-flash" : ""
      } ${
        misconceptionAlert
          ? "border-amber-400 bg-amber-50/35"
          : "border-[#E4DDD0]"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#141413]">
            <Activity className="h-3.5 w-3.5 text-[#10B981]" />
            Prism Retention HUD
          </span>
          <p className="text-[10px] text-[#625F58]">
            sarvam-prism · /v2/systemone
          </p>
        </div>

        <span className="font-mono-telemetry inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
          <Zap className="h-3 w-3" />
          {latencyMs !== null ? `${latencyMs} ms` : "~44 ms"}
        </span>
      </div>

      <div className="space-y-3">
        {metrics.map((metric) => {
          const pct = Math.round(metric.value * 100);
          return (
            <div key={metric.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[#141413]">
                  {metric.label}
                </span>
                <span className="font-mono-telemetry font-semibold text-[#141413]">
                  {pct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${metric.barClass}`}
                  style={{ width: `${Math.max(3, pct)}%` }}
                />
              </div>
              <p className="mt-0.5 text-[10px] text-[#625F58]">{metric.hint}</p>
            </div>
          );
        })}
      </div>

      {directive && (
        <div
          className={`mt-3.5 flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold ${DIRECTIVE_LABELS[directive].tone}`}
        >
          {misconceptionAlert ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{DIRECTIVE_LABELS[directive].title}</span>
        </div>
      )}
    </section>
  );
}
