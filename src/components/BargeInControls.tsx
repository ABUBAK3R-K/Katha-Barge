"use client";

import { Loader2, Mic, MicOff, Send } from "lucide-react";
import { useRef, useState } from "react";
import type { SampleBargeIn } from "@/lib/types";

interface BargeInControlsProps {
  isBargingIn: boolean;
  isInterrupting: boolean;
  sampleBargeIns: SampleBargeIn[];
  onSubmitTextBargeIn: (text: string) => Promise<void>;
  onStartVoiceBargeIn: () => void;
  onStopVoiceBargeIn: () => void;
}

export function BargeInControls({
  isBargingIn,
  isInterrupting,
  sampleBargeIns,
  onSubmitTextBargeIn,
  onStartVoiceBargeIn,
  onStopVoiceBargeIn,
}: BargeInControlsProps) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isBargingIn) return;
    setDraft("");
    await onSubmitTextBargeIn(cleaned);
  };

  return (
    <div className="rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9]/95 p-4 shadow-[0_2px_6px_rgba(22,33,62,0.05)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#16213E]">
            Interrupt &amp; Challenge the Hosts
          </span>
          <p className="text-[11px] text-[#62564B]">
            Speak or type in a supported language. Voice and text are sent to Sarvam for live replies.
          </p>
        </div>

        <button
          type="button"
          onClick={isInterrupting ? onStopVoiceBargeIn : onStartVoiceBargeIn}
          disabled={isBargingIn}
          className={`flex h-9 items-center gap-2 rounded-full px-4 text-xs font-bold shadow-xs transition-all ${
            isInterrupting
              ? "bg-red-600 text-white ring-4 ring-red-500/25 animate-pulse"
              : "bg-[#A73B26] text-[#FBF6EE] hover:bg-[#b53e25]"
          } disabled:opacity-70`}
        >
          {isBargingIn ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isInterrupting ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-3.5 w-3.5" />
          )}
          <span>
            {isBargingIn
              ? "Prism Scoring…"
              : isInterrupting
                ? "Stop & Send Audio"
                : "Voice Barge In (B)"}
          </span>
        </button>
      </div>

      {/* Instant Text-Input Fallback (works on muted/headless laptops) */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Challenge the hosts" maxLength={1000}
          placeholder="No mic? Type your counter-argument (Kannada, Hindi, Tamil, English…) and press Enter"
          className="flex-1 rounded-xl border border-[#E5D8C5] bg-[#FBF6EE] px-3.5 py-2 text-xs text-[#2B2623] placeholder:text-[#6B5E53] focus:border-[#D98A1F] focus:bg-white focus-visible:ring-2 focus-visible:ring-[#D98A1F]/40 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isBargingIn}
          className="flex h-9 items-center gap-1.5 rounded-xl bg-[#16213E] px-3.5 text-xs font-semibold text-[#FBF6EE] transition hover:bg-[#A73B26] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          Argue
        </button>
      </form>

      {/* 1-Click Judge Test Chips */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#62564B]">
            Quick Test:
          </span>
          {sampleBargeIns.map((sample) => (
            <button
              key={sample.label}
              type="button"
              disabled={isBargingIn}
              onClick={() => void onSubmitTextBargeIn(sample.prompt)}
              title={sample.prompt}
              className="rounded-full border border-[#E5D8C5] bg-[#FBF6EE] px-2.5 py-0.5 text-[11px] font-medium text-[#2B2623] transition hover:border-[#C84B31] hover:text-[#C84B31] disabled:opacity-50"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <span className="font-mono-telemetry hidden text-[10px] text-[#62564B] sm:inline">
          Space: Play · ←/→: ±10s · [/]: Speed · B: Barge · M: Mute
        </span>
      </div>
    </div>
  );
}
