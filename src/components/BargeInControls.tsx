"use client";

import {
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useRef, useState } from "react";
import type { SampleBargeIn } from "@/lib/types";

interface BargeInControlsProps {
  isPlaying: boolean;
  isLoadingAudio: boolean;
  isBargingIn: boolean;
  isInterrupting: boolean;
  playbackRate: number;
  sampleBargeIns: SampleBargeIn[];
  onTogglePlay: () => void;
  onPrevTurn: () => void;
  onNextTurn: () => void;
  onCycleSpeed: () => void;
  onSubmitTextBargeIn: (text: string) => Promise<void>;
  onStartVoiceBargeIn: () => void;
  onStopVoiceBargeIn: () => void;
}

export function BargeInControls({
  isPlaying,
  isLoadingAudio,
  isBargingIn,
  isInterrupting,
  playbackRate,
  sampleBargeIns,
  onTogglePlay,
  onPrevTurn,
  onNextTurn,
  onCycleSpeed,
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
    <div className="rounded-2xl border border-[#E4DDD0] bg-white/95 p-4 shadow-[0_2px_6px_rgba(20,20,19,0.05)]">
      {/* Primary Transport + Prominent Barge In Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevTurn}
            title="Previous turn"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4DDD0] bg-[#FAF8F5] text-[#141413] transition hover:border-[#141413]"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={isLoadingAudio}
            className="flex h-11 items-center gap-2 rounded-full bg-[#141413] px-5 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:bg-[#2a2a28] disabled:opacity-70"
          >
            {isLoadingAudio ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            <span>{isPlaying ? "Pause" : "Play Debate"}</span>
          </button>

          <button
            type="button"
            onClick={onNextTurn}
            title="Next turn"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4DDD0] bg-[#FAF8F5] text-[#141413] transition hover:border-[#141413]"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onCycleSpeed}
            title="Toggle playback speed"
            className="font-mono-telemetry rounded-full border border-[#E4DDD0] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#625F58] hover:text-[#141413]"
          >
            {playbackRate}x
          </button>
        </div>

        {/* Prominent Barge In Button */}
        <button
          type="button"
          onClick={
            isInterrupting
              ? onStopVoiceBargeIn
              : () => {
                  onStartVoiceBargeIn();
                }
          }
          disabled={isBargingIn}
          className={`flex h-11 items-center gap-2 rounded-full px-5 text-sm font-bold shadow-sm transition-all ${
            isInterrupting
              ? "bg-red-600 text-white ring-4 ring-red-500/25 animate-pulse"
              : "bg-[#E85D04] text-white hover:bg-[#d15203]"
          } disabled:opacity-70`}
        >
          {isBargingIn ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isInterrupting ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
          <span>
            {isBargingIn
              ? "Prism Scoring…"
              : isInterrupting
                ? "Stop & Send Audio"
                : "Barge In (Hold B)"}
          </span>
        </button>
      </div>

      {/* Instant Text-Input Fallback (works on muted/headless laptops) */}
      <form onSubmit={handleSubmit} className="mt-3 flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="No mic? Type your counter-argument (Hinglish, Tamil, English…) and hit Enter"
          className="flex-1 rounded-xl border border-[#E4DDD0] bg-[#FAF8F5] px-3.5 py-2 text-xs text-[#141413] placeholder:text-[#8A857C] focus:border-[#E85D04] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isBargingIn}
          className="flex h-9 items-center gap-1.5 rounded-xl bg-[#141413] px-3.5 text-xs font-semibold text-[#FAF8F5] transition hover:bg-[#E85D04] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          Argue
        </button>
      </form>

      {/* 1-Click Judge Test Chips */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#625F58]">
            Quick Test:
          </span>
          {sampleBargeIns.map((sample) => (
            <button
              key={sample.label}
              type="button"
              disabled={isBargingIn}
              onClick={() => void onSubmitTextBargeIn(sample.prompt)}
              title={sample.prompt}
              className="rounded-full border border-[#E4DDD0] bg-[#FAF8F5] px-2.5 py-0.5 text-[11px] font-medium text-[#141413] transition hover:border-[#E85D04] hover:text-[#E85D04] disabled:opacity-50"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <span className="font-mono-telemetry hidden text-[10px] text-[#625F58] sm:inline">
          Space: Play · B: Barge · M: Note
        </span>
      </div>
    </div>
  );
}
