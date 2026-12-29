"use client";

import { Activity, AlertTriangle, CheckCircle2, Zap } from "lucide-react";
import type { PrismRoutingDirective, PrismScores } from "@/lib/types";

interface PrismRetentionHUDProps {
  scores: PrismScores | null;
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
    tone: "bg-[#D98A1F]/15 text-[#9E471B] border-[#D98A1F]/50",
  },
  concede_and_escalate: {
    title: "Host B Conceding · Escalating Edge Case",
    tone: "bg-[#1B6B63]/15 text-[#1B6B63] border-[#1B6B63]/40",
  },
  unlock_boss_fight: {
    title: "Challenge available · Boss Fight Ready",
    tone: "bg-[#1B6B63] text-[#FBF6EE] border-[#1B6B63]",
  },
  probe_deeper: {
    title: "Host A Probing Beyond Recall",
    tone: "bg-[#F3E9D8] text-[#16213E] border-[#E5D8C5]",
  },
};

export function PrismRetentionHUD({
  scores,
  latencyMs,
  directive,
  flashKey,
}: PrismRetentionHUDProps) {
  if (!scores) return (
    <section className="rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9] p-4 text-xs text-[#62564B]">
      <h3 className="mb-1 font-bold text-[#16213E]">Your understanding</h3>
      No grade yet. Live Prism estimates appear only for supported, relevant responses.
    </section>
  );
  const misconceptionAlert = scores.core_misconception > 0.65;
  const synthesisHigh = scores.deep_synthesis > 0.7;

  const metrics = [
    {
      key: "surface_recall",
      label: "Surface Recall",
      value: scores.surface_recall,
      barClass: "bg-[#62564B]",
      hint: "Fact repetition",
    },
    {
      key: "deep_synthesis",
      label: "Deep Synthesis",
      value: scores.deep_synthesis,
      barClass: synthesisHigh ? "bg-[#1B6B63]" : "bg-[#C84B31]",
      hint: "Mechanisms & trade-offs",
    },
    {
      key: "core_misconception",
      label: "Core Misconception",
      value: scores.core_misconception,
      barClass: misconceptionAlert ? "bg-[#D98A1F] animate-pulse" : "bg-[#D98A1F]/80",
      hint: misconceptionAlert ? "Alert > 65%!" : "Contradiction radar",
    },
    {
      key: "ready_for_boss_fight",
      label: "Boss Fight Ready",
      value: scores.ready_for_boss_fight,
      barClass:
        scores.ready_for_boss_fight >= 0.75 ? "bg-[#1B6B63]" : "bg-[#16213E]",
      hint: "Unlocks at 75%",
    },
  ];

  return (
    <section
      className={`rounded-2xl border bg-[#FFFDF9]/95 p-4 shadow-[0_1px_2px_rgba(22,33,62,0.04)] transition-all ${
        flashKey > 0 ? "ring-2 ring-[#1B6B63]/35" : ""
      } ${
        misconceptionAlert
          ? "border-[#D98A1F] bg-[#FDF6E9]"
          : "border-[#E5D8C5]"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#16213E]">
            <Activity className="h-3.5 w-3.5 text-[#1B6B63]" />
            Prism · AI estimates
          </span>
          <p className="text-[10px] text-[#62564B]">
            sarvam-prism · /v2/systemone
          </p>
        </div>

        <span className="font-mono-telemetry inline-flex items-center gap-1 rounded-full border border-[#1B6B63]/30 bg-[#1B6B63]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1B6B63]">
          <Zap className="h-3 w-3" />
          {latencyMs !== null ? `${latencyMs} ms` : "—"}
        </span>
      </div>

      <div className="space-y-3">
        {metrics.map((metric) => {
          const pct = Math.round(metric.value * 100);
          return (
            <div key={metric.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[#16213E]">
                  {metric.label}
                </span>
                <span className="font-mono-telemetry font-semibold text-[#16213E]">
                  {pct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE5D5]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${metric.barClass}`}
                  style={{ width: `${Math.max(3, pct)}%` }}
                />
              </div>
              <p className="mt-0.5 text-[10px] text-[#62564B]">{metric.hint}</p>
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
