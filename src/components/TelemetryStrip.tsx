"use client";

import { ChevronDown, ChevronUp, Cpu } from "lucide-react";
import { useState } from "react";
import type { TelemetryEvent } from "@/lib/types";

interface TelemetryStripProps {
  events: TelemetryEvent[];
}

const STATUS_STYLE: Record<TelemetryEvent["status"], string> = {
  live: "bg-[#10B981]/15 text-[#047857] border-[#10B981]/30",
  cached: "bg-[#F3EFE7] text-[#625F58] border-[#D8D0C1]",
  fallback: "bg-amber-500/15 text-amber-800 border-amber-400/40",
  stub: "bg-slate-200/70 text-slate-700 border-slate-300",
};

const PRODUCT_LABELS: Record<string, string> = {
  "sarvam-105b": "105B",
  "sarvam-105b-conversations": "105B-Conv",
  "sarvam-prism": "Prism",
  "bulbul:v4-flash": "Bulbul V4 Flash",
  "saaras:v4": "Saaras V4",
  "mayura:v1": "Mayura",
  "sarvam-vision-v1": "Vision V1",
  "dictate-v1-2026-11-05": "Dictate",
  "embeddinggemma-2": "Gemma-2",
};

export function TelemetryStrip({ events }: TelemetryStripProps) {
  const [expanded, setExpanded] = useState(false);

  // Latest event per Sarvam product for summary pills
  const latestByProduct = new Map<string, TelemetryEvent>();
  for (const ev of events) {
    latestByProduct.set(ev.product, ev);
  }
  const summaryList = Array.from(latestByProduct.values()).slice(-6);

  return (
    <footer className="border-t border-[#E4DDD0] bg-[#F3EFE7]/95 backdrop-blur-sm">
      <div className="mx-auto max-w-[1480px] px-4 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#141413]">
              <Cpu className="h-3.5 w-3.5 text-[#10B981]" />
              Sarvam Telemetry Strip
            </span>

            {summaryList.length === 0 ? (
              <span className="font-mono-telemetry text-[11px] text-[#625F58]">
                Ready · Click Play or Barge In to capture live latencies
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {summaryList.map((ev) => (
                  <span
                    key={ev.id}
                    title={`${ev.product} (${ev.endpoint}) — ${ev.detail || ev.status}`}
                    className={`font-mono-telemetry inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[ev.status]}`}
                  >
                    <span className="font-semibold">
                      {PRODUCT_LABELS[ev.product] ?? ev.product}
                    </span>
                    <span>{ev.latency_ms}ms</span>
                    <span className="opacity-75">({ev.status})</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="font-mono-telemetry flex items-center gap-1 rounded-full border border-[#D8D0C1] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#141413] hover:border-[#141413]"
          >
            {events.length} calls
            {expanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronUp className="h-3 w-3" />
            )}
          </button>
        </div>

        {expanded && events.length > 0 && (
          <div className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-[#E4DDD0] bg-white p-2">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#E4DDD0] text-[#625F58]">
                  <th className="px-2 py-1 font-semibold">Model / Product</th>
                  <th className="px-2 py-1 font-semibold">Endpoint</th>
                  <th className="px-2 py-1 font-semibold">Latency</th>
                  <th className="px-2 py-1 font-semibold">Mode</th>
                  <th className="px-2 py-1 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="font-mono-telemetry">
                {[...events].reverse().map((ev) => (
                  <tr
                    key={ev.id}
                    className="border-b border-[#F3EFE7] last:border-none"
                  >
                    <td className="px-2 py-1 font-semibold text-[#141413]">
                      {ev.product}
                    </td>
                    <td className="px-2 py-1 text-[#625F58]">{ev.endpoint}</td>
                    <td className="px-2 py-1 text-[#047857] font-semibold">
                      {ev.latency_ms} ms
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[10px] ${STATUS_STYLE[ev.status]}`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-[#625F58]">
                      {ev.detail || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </footer>
  );
}
