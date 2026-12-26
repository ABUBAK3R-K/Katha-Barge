"use client";

import { BookMarked, Play, Radio, Sparkles, Volume2 } from "lucide-react";
import { useState } from "react";
import { getLanguageConfig } from "@/lib/languages";
import type {
  BargeInResponse,
  DebateTurn,
  SupportedLanguageKey,
} from "@/lib/types";

interface DebateStageProps {
  bookTitle: string;
  bookSubtitle: string;
  language: SupportedLanguageKey;
  turns: DebateTurn[];
  keyterms: string[];
  activeTurnIndex: number;
  isPlaying: boolean;
  isInterrupting: boolean;
  isSwitchingLang: boolean;
  liveHeardTranscript: string | null;
  lastBargeIn: BargeInResponse | null;
  onSelectTurn: (index: number) => void;
  onResumeDebate: () => void;
}

function WaveformBars({ active, accent }: { active: boolean; accent: string }) {
  const heights = [38, 72, 95, 56, 84, 62, 42];
  return (
    <div className="flex h-6 items-center gap-0.5" aria-hidden="true">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-1 rounded-full transition-all ${accent} ${
            active ? "animate-wave-bar" : "opacity-30"
          }`}
          style={{
            height: active ? `${h}%` : "26%",
            animationDelay: `${i * 0.09}s`,
          }}
        />
      ))}
    </div>
  );
}

export function DebateStage({
  bookTitle,
  bookSubtitle,
  language,
  turns,
  keyterms,
  activeTurnIndex,
  isPlaying,
  isInterrupting,
  isSwitchingLang,
  liveHeardTranscript,
  lastBargeIn,
  onSelectTurn,
  onResumeDebate,
}: DebateStageProps) {
  const [showAllKeyterms, setShowAllKeyterms] = useState(false);
  const langConfig = getLanguageConfig(language);
  const visibleKeyterms = showAllKeyterms ? keyterms : keyterms.slice(0, 12);
  const currentTurn = turns[activeTurnIndex];
  const activeSpeaker = isInterrupting
    ? null
    : lastBargeIn && isPlaying === false
      ? null
      : currentTurn?.speaker;

  const hostAActive =
    (isPlaying && activeSpeaker === "host_a") ||
    (!isPlaying && lastBargeIn?.hostSpeaker === "host_a");
  const hostBActive =
    (isPlaying && activeSpeaker === "host_b") ||
    (!isPlaying && lastBargeIn?.hostSpeaker === "host_b");

  return (
    <div className="flex flex-col gap-3.5">
      {/* Studio Header + Dual Host Cards */}
      <div className="rounded-2xl border border-[#E4DDD0] bg-white/90 p-4 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E85D04]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E85D04]">
                <Radio className="h-3 w-3" />
                {langConfig.codeMixLabel} · {langConfig.restCode}
              </span>
              {isInterrupting && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white animate-pulse">
                  ON AIR — INTERRUPTING
                </span>
              )}
            </div>
            <h2 className="font-editorial mt-1.5 text-xl font-bold tracking-tight text-[#141413]">
              {bookTitle}
            </h2>
            <p className="text-xs text-[#625F58]">{bookSubtitle}</p>
          </div>
        </div>

        {/* Host A vs Host B Speaker Cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Host A */}
          <div
            className={`flex items-center justify-between rounded-xl border p-3 transition-all ${
              hostAActive
                ? "border-[#E85D04] bg-[#FFF8F3] shadow-sm"
                : "border-[#E4DDD0] bg-[#FAF8F5]/75"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  hostAActive
                    ? "bg-[#E85D04] text-white"
                    : "bg-[#141413] text-[#FAF8F5]"
                }`}
              >
                {langConfig.hosts.host_a.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#141413]">
                    {langConfig.hosts.host_a.name}
                  </span>
                  <span className="rounded bg-[#E85D04]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#E85D04]">
                    Advocate
                  </span>
                </div>
                <p className="font-mono-telemetry text-[10px] text-[#625F58]">
                  {langConfig.hosts.host_a.speakerId}
                </p>
              </div>
            </div>
            <WaveformBars active={hostAActive} accent="bg-[#E85D04]" />
          </div>

          {/* Host B */}
          <div
            className={`flex items-center justify-between rounded-xl border p-3 transition-all ${
              hostBActive
                ? "border-[#141413] bg-[#F3EFE7] shadow-sm"
                : "border-[#E4DDD0] bg-[#FAF8F5]/75"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  hostBActive
                    ? "bg-[#141413] text-white"
                    : "bg-[#625F58] text-[#FAF8F5]"
                }`}
              >
                {langConfig.hosts.host_b.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#141413]">
                    {langConfig.hosts.host_b.name}
                  </span>
                  <span className="rounded bg-[#141413]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#141413]">
                    Devil&apos;s Advocate
                  </span>
                </div>
                <p className="font-mono-telemetry text-[10px] text-[#625F58]">
                  {langConfig.hosts.host_b.speakerId}
                </p>
              </div>
            </div>
            <WaveformBars active={hostBActive} accent="bg-[#141413]" />
          </div>
        </div>
      </div>

      {/* Live Saaras V4 STT Preview (shown immediately after transcription) */}
      {liveHeardTranscript && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E85D04]/40 bg-[#FFF8F3] px-3.5 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-mono-telemetry mr-2 text-[10px] font-bold uppercase tracking-wider text-[#E85D04]">
              Saaras V4 Heard:
            </span>
            <span className="italic text-[#141413]">
              &ldquo;{liveHeardTranscript}&rdquo;
            </span>
          </div>
          <span className="font-mono-telemetry shrink-0 text-[10px] text-[#625F58]">
            Prism + 105B running…
          </span>
        </div>
      )}

      {/* Live Host Barge-In Comeback + Grounded Citation Card */}
      {lastBargeIn && (
        <div className="rounded-2xl border border-[#10B981]/45 bg-[#ECFDF5]/65 p-3.5 shadow-sm">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#047857]">
              <Volume2 className="h-3.5 w-3.5" />
              Live Barge-In Reply · {lastBargeIn.hostSpeakerName}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-telemetry rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#047857] border border-[#10B981]/30">
                Prism: {lastBargeIn.prismLatencyMs} ms ·{" "}
                {lastBargeIn.routingDirective}
              </span>
              {!isPlaying && (
                <button
                  type="button"
                  onClick={onResumeDebate}
                  className="inline-flex items-center gap-1 rounded-full bg-[#141413] px-2.5 py-0.5 text-[10px] font-semibold text-white transition hover:bg-[#E85D04]"
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  Resume Debate
                </button>
              )}
            </div>
          </div>

          <p className="mb-1.5 text-xs italic text-[#625F58]">
            You: &ldquo;{lastBargeIn.userTranscript}&rdquo;
          </p>
          <p className="text-sm font-medium leading-relaxed text-[#141413]">
            {lastBargeIn.hostReply}
          </p>

          {lastBargeIn.citation && (
            <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#E4DDD0] bg-white/90 p-2.5 text-xs">
              <BookMarked className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E85D04]" />
              <div>
                <span className="font-semibold text-[#141413]">
                  Citation · {lastBargeIn.citation.section}:
                </span>{" "}
                <span className="text-[#625F58]">
                  {lastBargeIn.citation.quote}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Synchronized Live Transcript */}
      <div className="rounded-2xl border border-[#E4DDD0] bg-white/90 p-4 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#625F58]">
            Synchronized Native-Script Transcript
          </span>
          <span className="font-mono-telemetry text-[11px] text-[#625F58]">
            {isSwitchingLang
              ? "Adapting via Mayura v1…"
              : `Turn ${Math.min(activeTurnIndex + 1, turns.length)} / ${turns.length}`}
          </span>
        </div>

        <div className="max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
          {turns.map((turn, idx) => {
            const isCurrent = idx === activeTurnIndex;
            const isHostA = turn.speaker === "host_a";
            return (
              <button
                key={turn.id}
                type="button"
                onClick={() => onSelectTurn(idx)}
                className={`w-full rounded-xl border p-3 text-left transition-all ${
                  isCurrent
                    ? isHostA
                      ? "border-[#E85D04] bg-[#FFF8F3] shadow-sm"
                      : "border-[#141413] bg-[#F3EFE7] shadow-sm"
                    : "border-transparent bg-[#FAF8F5]/70 hover:border-[#E4DDD0] hover:bg-white"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold ${
                        isHostA ? "text-[#E85D04]" : "text-[#141413]"
                      }`}
                    >
                      {turn.speakerName}
                    </span>
                    <span className="text-[10px] font-medium text-[#625F58]">
                      ({turn.role})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {turn.keytermHit && (
                      <span className="font-mono-telemetry rounded bg-white px-1.5 py-0.5 text-[10px] text-[#625F58] border border-[#E4DDD0]">
                        #{turn.keytermHit}
                      </span>
                    )}
                    {isCurrent && isPlaying && (
                      <span className="h-2 w-2 rounded-full bg-[#E85D04] animate-ping" />
                    )}
                  </div>
                </div>
                <p className="text-[14px] leading-relaxed text-[#141413]">
                  {turn.text}
                </p>
              </button>
            );
          })}
        </div>

        {/* Extracted Keyterms Chip Bar (Saaras V4 Keyterm Prompting) */}
        <div className="mt-3.5 border-t border-[#E4DDD0] pt-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#625F58]">
              <Sparkles className="h-3 w-3 text-[#E85D04]" />
              Saaras V4 Keyterms Active ({keyterms.length})
            </span>
            <div className="flex items-center gap-2">
              {keyterms.length > 12 && (
                <button
                  type="button"
                  onClick={() => setShowAllKeyterms((v) => !v)}
                  className="font-mono-telemetry text-[10px] font-semibold text-[#E85D04] hover:underline"
                >
                  {showAllKeyterms
                    ? "Show fewer"
                    : `+${keyterms.length - 12} more`}
                </button>
              )}
              <span className="font-mono-telemetry text-[10px] text-[#625F58]">
                105B Extracted
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pb-1">
            {visibleKeyterms.map((term) => (
              <span
                key={term}
                className="font-mono-telemetry shrink-0 rounded-full border border-[#E4DDD0] bg-[#FAF8F5] px-2.5 py-0.5 text-[10px] text-[#141413]"
              >
                {term}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
