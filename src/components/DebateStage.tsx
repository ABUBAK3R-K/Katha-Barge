"use client";

import {
  Download,
  FileAudio,
  FileText,
  FileUp,
  Loader2,
  Play,
  Radio,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SourcePassage } from "./SourcePassage";
import { getLanguageConfig } from "@/lib/languages";
import type {
  BargeInResponse,
  DebateTurn,
  LanguageStyleMode,
  SupportedLanguageKey,
} from "@/lib/types";
import type { BookAccessType, BookChapter } from "@/types/book";

interface DebateStageProps {
  source: string;
  sourceLabel: string;
  preview: boolean;
  bookTitle: string;
  bookSubtitle: string;
  accessType?: BookAccessType;
  chapters?: BookChapter[];
  activeChapterIndex?: number;
  language: SupportedLanguageKey;
  styleMode: LanguageStyleMode;
  turns: DebateTurn[];
  keyterms: string[];
  activeTurnIndex: number;
  isPlaying: boolean;
  isInterrupting: boolean;
  isSwitchingLang: boolean;
  isDownloadingAudio?: boolean;
  downloadProgress?: { current: number; total: number } | null;
  liveHeardTranscript: string | null;
  lastBargeIn: BargeInResponse | null;
  onSelectTurn: (index: number) => void;
  onSelectChapter?: (index: number) => void;
  onResumeDebate: () => void;
  onRequestUpload?: () => void;
  onDownloadAudio?: () => void;
  onDownloadTranscript?: () => void;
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
  source, sourceLabel, preview,
  bookTitle,
  bookSubtitle,
  accessType = "full_text",
  chapters = [],
  activeChapterIndex = 0,
  language,
  styleMode,
  turns,
  keyterms,
  activeTurnIndex,
  isPlaying,
  isInterrupting,
  isSwitchingLang,
  isDownloadingAudio = false,
  downloadProgress = null,
  liveHeardTranscript,
  lastBargeIn,
  onSelectTurn,
  onSelectChapter,
  onResumeDebate,
  onRequestUpload,
  onDownloadAudio,
  onDownloadTranscript,
}: DebateStageProps) {
  const [showAllKeyterms, setShowAllKeyterms] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const activeTurnRef = useRef<HTMLButtonElement | null>(null);
  const langConfig = getLanguageConfig(language);
  const visibleKeyterms = showAllKeyterms ? keyterms : keyterms.slice(0, 12);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(e.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setDownloadMenuOpen(false);
        downloadMenuRef.current?.querySelector("button")?.focus();
      }
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [downloadMenuOpen]);

  useEffect(() => {
    activeTurnRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [activeTurnIndex]);

  const avgNativePct = (() => {
    const reports = turns.map((t) => t.purityReport).filter(Boolean);
    if (reports.length === 0) return null;
    const avgLatin =
      reports.reduce((acc, r) => acc + (r?.finalLatinRatio ?? 0), 0) /
      reports.length;
    return Math.round((1 - avgLatin) * 100);
  })();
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
      <div className="rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9]/95 p-4 shadow-[0_1px_2px_rgba(22,33,62,0.04)]">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#C84B31]/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#99351F]">
                <Radio className="h-3 w-3" />
                {styleMode === "pure_regional" && language !== "en"
                  ? `${langConfig.pureLabel} · ${langConfig.restCode}`
                  : `${langConfig.codeMixLabel} · ${langConfig.restCode}`}
              </span>
              {avgNativePct !== null && language !== "en" && styleMode === "pure_regional" && (
                <span className="font-mono-telemetry rounded-full border border-[#1B6B63]/35 bg-[#1B6B63]/10 px-2 py-0.5 text-[10px] font-semibold text-[#1B6B63]">
                  {avgNativePct}% Native Script
                </span>
              )}
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  accessType === "full_text"
                    ? "border-[#1B6B63]/35 bg-[#1B6B63]/10 text-[#1B6B63]"
                    : accessType === "open_pdf"
                      ? "border-[#16213E]/30 bg-[#16213E]/10 text-[#16213E]"
                      : "border-[#D98A1F]/40 bg-[#D98A1F]/15 text-[#9E471B]"
                }`}
              >
                {sourceLabel}
              </span>
              {isInterrupting && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#C84B31] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white animate-pulse">
                  ON AIR — INTERRUPTING
                </span>
              )}
            </div>
            <h2 className="font-editorial mt-1.5 text-xl font-bold tracking-tight text-[#16213E]">
              {bookTitle}
            </h2>
            <p className="text-xs text-[#62564B]">{bookSubtitle}</p>
            {preview && <p role="status" className="mt-1 text-xs font-bold text-[#86421C]">Preview · Original script or excerpt. Live generation unavailable.</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chapters.length > 1 && onSelectChapter && (
              <select
                value={activeChapterIndex}
                onChange={(e) => onSelectChapter(Number(e.target.value))}
                aria-label="Select book chapter"
                className="rounded-xl border border-[#E5D8C5] bg-[#FBF6EE] px-2.5 py-1.5 text-xs font-medium text-[#16213E] focus:border-[#D98A1F] focus-visible:ring-2 focus-visible:ring-[#D98A1F]/40 focus:outline-none"
              >
                {chapters.map((ch, idx) => (
                  <option key={ch.id} value={idx}>
                    {ch.title}
                  </option>
                ))}
              </select>
            )}
            {accessType === "discussion_mode" && onRequestUpload && (
              <button
                type="button"
                onClick={onRequestUpload}
                className="inline-flex items-center gap-1 rounded-xl border border-[#C84B31]/40 bg-[#FBF6EE] px-2.5 py-1.5 text-[11px] font-semibold text-[#99351F] transition hover:bg-[#C84B31] hover:text-white"
              >
                <FileUp className="h-3 w-3" />
                Upload PDF for Citations
              </button>
            )}
            {(onDownloadAudio || onDownloadTranscript) && (
              <div className="relative" ref={downloadMenuRef}>
                <button
                  type="button"
                  onClick={() => setDownloadMenuOpen((o) => !o)}
                  disabled={isDownloadingAudio}
                  title="Download full debate audio (.wav) or transcript (.md)"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D8C5] bg-[#FBF6EE] px-2.5 py-1.5 text-[11px] font-semibold text-[#16213E] transition hover:border-[#D98A1F] hover:bg-[#F3E9D8] disabled:opacity-65"
                >
                  {isDownloadingAudio ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin text-[#99351F]" />
                      <span className="font-mono-telemetry">
                        {downloadProgress
                          ? `${downloadProgress.current}/${downloadProgress.total}`
                          : "Preparing…"}
                      </span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3 w-3 text-[#99351F]" />
                      <span>Download</span>
                    </>
                  )}
                </button>

                {downloadMenuOpen && (
                  <div
                    className="absolute right-0 top-9 z-30 w-48 rounded-xl border border-[#D98A1F]/40 bg-[#FFFDF9] p-1.5 shadow-xl"
                    role="menu"
                    aria-label="Download debate menu"
                  >
                    {onDownloadAudio && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setDownloadMenuOpen(false);
                          onDownloadAudio();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#16213E] hover:bg-[#F3E9D8]"
                      >
                        <FileAudio className="h-3.5 w-3.5 text-[#99351F]" />
                        <span>Full Audio (.wav)</span>
                      </button>
                    )}
                    {onDownloadTranscript && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setDownloadMenuOpen(false);
                          onDownloadTranscript();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#16213E] hover:bg-[#F3E9D8]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#1B6B63]" />
                        <span>Transcript (.md)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Host A vs Host B Speaker Cards */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Host A */}
          <div
            className={`flex items-center justify-between rounded-xl border p-3 transition-all ${
              hostAActive
                ? "border-[#C84B31] bg-[#FDF2EC] shadow-sm"
                : "border-[#E5D8C5] bg-[#FBF6EE]/75"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  hostAActive
                    ? "bg-[#C84B31] text-white"
                    : "bg-[#16213E] text-[#FBF6EE]"
                }`}
              >
                {langConfig.hosts.host_a.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#16213E]">
                    {langConfig.hosts.host_a.name}
                  </span>
                  <span className="rounded bg-[#C84B31]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#99351F]">
                    Advocate
                  </span>
                </div>
                <p className="font-mono-telemetry text-[10px] text-[#62564B]">
                  {langConfig.hosts.host_a.speakerId}
                </p>
              </div>
            </div>
            <WaveformBars active={hostAActive} accent="bg-[#C84B31]" />
          </div>

          {/* Host B */}
          <div
            className={`flex items-center justify-between rounded-xl border p-3 transition-all ${
              hostBActive
                ? "border-[#16213E] bg-[#F3E9D8] shadow-sm"
                : "border-[#E5D8C5] bg-[#FBF6EE]/75"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  hostBActive
                    ? "bg-[#16213E] text-[#FBF6EE]"
                    : "bg-[#62564B] text-[#FBF6EE]"
                }`}
              >
                {langConfig.hosts.host_b.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#16213E]">
                    {langConfig.hosts.host_b.name}
                  </span>
                  <span className="rounded bg-[#16213E]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#16213E]">
                    Devil&apos;s Advocate
                  </span>
                </div>
                <p className="font-mono-telemetry text-[10px] text-[#62564B]">
                  {langConfig.hosts.host_b.speakerId}
                </p>
              </div>
            </div>
            <WaveformBars active={hostBActive} accent="bg-[#16213E]" />
          </div>
        </div>
      </div>

      {/* Live Saaras V4 STT Preview (shown immediately after transcription) */}
      {liveHeardTranscript && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C84B31]/40 bg-[#FDF2EC] px-3.5 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-mono-telemetry mr-2 text-[10px] font-bold uppercase tracking-wider text-[#99351F]">
              Saaras V4 Heard:
            </span>
            <span className="italic text-[#2B2623]">
              &ldquo;{liveHeardTranscript}&rdquo;
            </span>
          </div>
          <span className="font-mono-telemetry shrink-0 text-[10px] text-[#62564B]">
            Prism + 105B running…
          </span>
        </div>
      )}

      {!lastBargeIn && <SourcePassage source={source} label={sourceLabel} />}

      {/* Live Host Barge-In Comeback + Grounded Citation Card */}
      {lastBargeIn && (
        <div className="rounded-2xl border border-[#1B6B63]/40 bg-[#1B6B63]/8 p-3.5 shadow-sm">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#1B6B63]">
              <Volume2 className="h-3.5 w-3.5" />
              {lastBargeIn.responseMode === "live" ? "Live reply" : "Reading preview"} · {lastBargeIn.hostSpeakerName}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono-telemetry rounded-full border border-[#1B6B63]/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#1B6B63]">
                {lastBargeIn.prismLatencyMs !== null ? "Prism · " + lastBargeIn.prismLatencyMs + " ms" : "Ungraded"}
              </span>
              {!isPlaying && (
                <button
                  type="button"
                  onClick={onResumeDebate}
                  className="inline-flex items-center gap-1 rounded-full bg-[#16213E] px-2.5 py-0.5 text-[10px] font-semibold text-[#FBF6EE] transition hover:bg-[#C84B31]"
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  Resume Debate
                </button>
              )}
            </div>
          </div>

          <p className="mb-1.5 text-xs italic text-[#62564B]">
            You: &ldquo;{lastBargeIn.userTranscript}&rdquo;
          </p>
          <p className="text-sm font-medium leading-relaxed text-[#2B2623]">
            {lastBargeIn.hostReply}
          </p>

          <SourcePassage key={lastBargeIn.userTranscript} source={source} label={sourceLabel} citation={lastBargeIn.citation} />
        </div>
      )}

      {/* Synchronized Live Transcript */}
      <div className="rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9]/95 p-4 shadow-[0_1px_2px_rgba(22,33,62,0.04)]">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#62564B]">
            Synchronized Native-Script Transcript
          </span>
          <span className="font-mono-telemetry text-[11px] text-[#62564B]">
            {isSwitchingLang
              ? "Adapting via Mayura v1…"
              : `Turn ${Math.min(activeTurnIndex + 1, turns.length)} / ${turns.length}`}
          </span>
        </div>

        <div
          className={`max-h-[340px] space-y-2.5 overflow-y-auto pr-1 transition-opacity lg:max-h-[420px] ${
            isSwitchingLang ? "opacity-55" : "opacity-100"
          }`}
        >
          {turns.map((turn, idx) => {
            const isCurrent = idx === activeTurnIndex;
            const isHostA = turn.speaker === "host_a";
            return (
              <button
                key={turn.id}
                ref={isCurrent ? activeTurnRef : null}
                type="button"
                onClick={() => onSelectTurn(idx)}
                className={`w-full rounded-xl border p-3 text-left transition-all ${
                  isCurrent
                    ? isHostA
                      ? "border-[#C84B31] bg-[#FDF2EC] shadow-sm"
                      : "border-[#16213E] bg-[#F3E9D8] shadow-sm"
                    : "border-transparent bg-[#FBF6EE]/70 hover:border-[#E5D8C5] hover:bg-white"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold ${
                        isHostA ? "text-[#99351F]" : "text-[#16213E]"
                      }`}
                    >
                      {turn.speakerName}
                    </span>
                    <span className="text-[10px] font-medium text-[#62564B]">
                      ({turn.role})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {turn.keytermHit && (
                      <span className="font-mono-telemetry rounded border border-[#E5D8C5] bg-white px-1.5 py-0.5 text-[10px] text-[#62564B]">
                        #{turn.keytermHit}
                      </span>
                    )}
                    {isCurrent && isPlaying && (
                      <span className="h-2 w-2 rounded-full bg-[#C84B31] animate-ping" />
                    )}
                  </div>
                </div>
                <p className="text-[14px] leading-relaxed text-[#2B2623]">
                  {turn.text}
                </p>
              </button>
            );
          })}
        </div>

        {/* Extracted Keyterms Chip Bar (Saaras V4 Keyterm Prompting) */}
        <div className="mt-3.5 border-t border-[#E5D8C5] pt-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#62564B]">
              <Sparkles className="h-3 w-3 text-[#D98A1F]" />
              Saaras V4 Keyterms Active ({keyterms.length})
            </span>
            <div className="flex items-center gap-2">
              {keyterms.length > 12 && (
                <button
                  type="button"
                  onClick={() => setShowAllKeyterms((v) => !v)}
                  className="font-mono-telemetry text-[10px] font-semibold text-[#99351F] hover:underline"
                >
                  {showAllKeyterms
                    ? "Show fewer"
                    : `+${keyterms.length - 12} more`}
                </button>
              )}
              <span className="font-mono-telemetry text-[10px] text-[#62564B]">
                105B Extracted
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pb-1">
            {visibleKeyterms.map((term) => (
              <span
                key={term}
                className="font-mono-telemetry shrink-0 rounded-full border border-[#E5D8C5] bg-[#FBF6EE] px-2.5 py-0.5 text-[10px] text-[#2B2623]"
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
