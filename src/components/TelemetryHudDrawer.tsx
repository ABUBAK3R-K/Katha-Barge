"use client";

import { Cpu, ShieldCheck, X } from "lucide-react";
import { useEffect } from "react";
import { PrismRetentionHUD } from "@/components/PrismRetentionHUD";
import type {
  PrismRoutingDirective,
  PrismScores,
  TelemetryEvent,
} from "@/lib/types";

interface TelemetryHudDrawerProps {
  open: boolean;
  onClose: () => void;
  scores: PrismScores;
  latencyMs: number | null;
  directive: PrismRoutingDirective | null;
  flashKey: number;
  events: TelemetryEvent[];
}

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

const STATUS_STYLE: Record<TelemetryEvent["status"], string> = {
  live: "bg-[#1B6B63]/15 text-[#1B6B63] border-[#1B6B63]/30",
  cached: "bg-[#F3E9D8] text-[#62564B] border-[#E5D8C5]",
  fallback: "bg-[#D98A1F]/15 text-[#9E471B] border-[#D98A1F]/40",
  stub: "bg-slate-200/70 text-slate-700 border-slate-300",
};

export function TelemetryHudDrawer({
  open,
  onClose,
  scores,
  latencyMs,
  directive,
  flashKey,
  events,
}: TelemetryHudDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  const purityEvents = events.filter((e) => e.endpoint === "/guard/native-purity");

  return (
    <div
      className="fixed inset-x-0 bottom-[148px] z-40 mx-auto max-w-[1440px] px-3 sm:bottom-[112px] sm:px-5 md:bottom-[82px]"
      role="dialog"
      aria-modal="false"
      aria-label="Sarvam Telemetry and Prism HUD Drawer"
    >
      <div className="max-h-[66vh] overflow-y-auto rounded-2xl border border-[#D98A1F]/45 bg-[#FBF6EE]/98 p-4 shadow-2xl backdrop-blur-lg">
        <div className="mb-3 flex items-center justify-between border-b border-[#E5D8C5] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu className="h-4 w-4 text-[#1B6B63]" />
            <h3 className="font-editorial text-base font-bold text-[#16213E]">
              Sarvam Under-the-Hood Telemetry &amp; Prism HUD
            </h3>
            <span className="font-mono-telemetry rounded-full bg-[#F3E9D8] px-2 py-0.5 text-[10px] font-semibold text-[#62564B]">
              {events.length} API events
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close telemetry drawer"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#62564B] hover:bg-[#E5D8C5] hover:text-[#16213E] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <PrismRetentionHUD
              scores={scores}
              latencyMs={latencyMs}
              directive={directive}
              flashKey={flashKey}
            />
          </div>

          <div className="flex flex-col gap-3 lg:col-span-8">
            {purityEvents.length > 0 && (
              <div className="rounded-xl border border-[#1B6B63]/30 bg-[#1B6B63]/8 px-3 py-2">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#1B6B63]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  90%+ Native Purity Guard Log ({purityEvents.length} checks)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {purityEvents.slice(-6).map((ev) => (
                    <span
                      key={ev.id}
                      className="font-mono-telemetry rounded-md border border-[#1B6B63]/25 bg-white px-2 py-0.5 text-[10px] text-[#2B2623]"
                    >
                      {ev.detail}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="max-h-56 overflow-x-auto overflow-y-auto rounded-xl border border-[#E5D8C5] bg-[#FFFDF9] p-2">
              {events.length === 0 ? (
                <p className="py-6 text-center font-mono-telemetry text-xs text-[#62564B]">
                  Play audio, switch languages, or barge in to inspect live Sarvam API latencies.
                </p>
              ) : (
                <table className="min-w-[520px] w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#E5D8C5] text-[#62564B]">
                      <th className="px-2 py-1 font-semibold">Product</th>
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
                        className="border-b border-[#F3E9D8] last:border-none"
                      >
                        <td className="px-2 py-1 font-semibold text-[#16213E]">
                          {PRODUCT_LABELS[ev.product] ?? ev.product}
                        </td>
                        <td className="px-2 py-1 text-[#62564B]">{ev.endpoint}</td>
                        <td className="px-2 py-1 font-semibold text-[#1B6B63]">
                          {ev.latency_ms} ms
                        </td>
                        <td className="px-2 py-1">
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] ${STATUS_STYLE[ev.status]}`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="max-w-[320px] truncate px-2 py-1 text-[#62564B]">
                          {ev.detail || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
