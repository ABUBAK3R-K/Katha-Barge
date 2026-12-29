"use client";

import {
  Activity,
  ChevronDown,
  ChevronUp,
  Download,
  FileAudio,
  FileText,
  Gauge,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BookCover } from "@/components/BookCover";
import { getLanguageConfig } from "@/lib/languages";
import type {
  HostId,
  LanguageStyleMode,
  SupportedLanguageKey,
} from "@/lib/types";

export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const QUICK_SPEED_PRESETS = [0.5, 1, 1.25, 1.5, 2] as const;

interface SpotifyBottomDockProps {
  bookTitle: string;
  bookAuthor: string;
  bookCoverUrl?: string | null;
  bookCategory?: string;
  bookRegion?: "indian" | "global";
  chapterLabel: string;
  activeTurnIndex: number;
  totalTurns: number;
  activeSpeaker: HostId;
  activeSpeakerName: string;
  language: SupportedLanguageKey;
  styleMode: LanguageStyleMode;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  isBargingIn: boolean;
  isInterrupting: boolean;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  durationHintSec: number;
  playbackRate: number;
  volume: number;
  isMuted: boolean;
  prismLatencyMs: number | null;
  telemetryOpen: boolean;
  telemetryCount: number;
  isDownloadingAudio?: boolean;
  downloadProgress?: { current: number; total: number } | null;
  onDownloadAudio: () => void;
  onDownloadTranscript: () => void;
  onTogglePlay: () => void;
  onPrevTurn: () => void;
  onNextTurn: () => void;
  onSeekDelta: (seconds: number) => void;
  onSeekTo: (seconds: number) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  onToggleStyleMode: () => void;
  onStartVoiceBargeIn: () => void;
  onStopVoiceBargeIn: () => void;
  onToggleTelemetry: () => void;
  onOpenStudio: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function SpotifyBottomDock({
  bookTitle,
  bookAuthor,
  bookCoverUrl,
  bookCategory,
  bookRegion,
  chapterLabel,
  activeTurnIndex,
  totalTurns,
  activeSpeaker,
  activeSpeakerName,
  language,
  styleMode,
  isPlaying,
  isLoadingAudio,
  isBargingIn,
  isInterrupting,
  audioRef,
  durationHintSec,
  playbackRate,
  volume,
  isMuted,
  prismLatencyMs,
  telemetryOpen,
  telemetryCount,
  isDownloadingAudio = false,
  downloadProgress = null,
  onDownloadAudio,
  onDownloadTranscript,
  onTogglePlay,
  onPrevTurn,
  onNextTurn,
  onSeekDelta,
  onSeekTo,
  onChangeSpeed,
  onChangeVolume,
  onToggleMute,
  onToggleStyleMode,
  onStartVoiceBargeIn,
  onStopVoiceBargeIn,
  onToggleTelemetry,
  onOpenStudio,
}: SpotifyBottomDockProps) {
  const [speedPopoverOpen, setSpeedPopoverOpen] = useState(false);
  const [downloadPopoverOpen, setDownloadPopoverOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationHintSec);
  const speedPopoverRef = useRef<HTMLDivElement | null>(null);
  const downloadPopoverRef = useRef<HTMLDivElement | null>(null);
  const langConfig = getLanguageConfig(language);

  // Sync playback progress locally inside the dock so parent Studio & Library never re-render
  useEffect(() => {
    setCurrentTime(0);
    setDuration(durationHintSec);
  }, [activeTurnIndex, bookTitle, durationHintSec]);

  useEffect(() => {
    if (!isPlaying) return;
    const syncProgress = () => {
      const el = audioRef.current;
      if (!el) return;
      setCurrentTime(el.currentTime || 0);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    syncProgress();
    const timer = window.setInterval(syncProgress, 200);
    return () => window.clearInterval(timer);
  }, [audioRef, isPlaying, activeTurnIndex]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        speedPopoverRef.current &&
        !speedPopoverRef.current.contains(e.target as Node)
      ) {
        setSpeedPopoverOpen(false);
      }
      if (
        downloadPopoverRef.current &&
        !downloadPopoverRef.current.contains(e.target as Node)
      ) {
        setDownloadPopoverOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (speedPopoverOpen) {
        e.preventDefault();
        setSpeedPopoverOpen(false);
        speedPopoverRef.current?.querySelector("button")?.focus();
      }
      if (downloadPopoverOpen) {
        e.preventDefault();
        setDownloadPopoverOpen(false);
        downloadPopoverRef.current?.querySelector("button")?.focus();
      }
    };
    if (speedPopoverOpen || downloadPopoverOpen) {
      window.addEventListener("mousedown", handleOutside);
      window.addEventListener("keydown", handleKey);
    }
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [downloadPopoverOpen, speedPopoverOpen]);

  const effectiveDuration = Math.max(duration, 0.1);
  const progressPct = Math.min(100, (currentTime / effectiveDuration) * 100);

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[#D98A1F]/40 bg-[#121B30]/95 text-[#FBF6EE] shadow-[0_-10px_35px_rgba(18,27,48,0.45)] backdrop-blur-xl"
      role="region"
      aria-label="Persistent audio broadcast player"
    >
      <div className="mx-auto flex max-w-[1520px] flex-col gap-2 px-3 py-2 md:grid md:grid-cols-12 md:items-center md:gap-3 md:px-5 md:py-2.5">
        {/* LEFT SECTION: Now Playing */}
        <div className="flex min-w-0 items-center justify-between gap-2 md:col-span-4 lg:col-span-3">
          <button
            type="button"
            onClick={onOpenStudio}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            title="Focus Broadcast Studio"
          >
            <BookCover
              title={bookTitle}
              author={bookAuthor}
              coverUrl={bookCoverUrl}
              category={bookCategory}
              region={bookRegion}
              size="xs"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-editorial text-sm font-semibold text-[#FBF6EE]">
                {bookTitle}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#D8CEBE]">
                <span className="max-w-[150px] truncate">
                  Turn {Math.min(activeTurnIndex + 1, Math.max(1, totalTurns))}/{Math.max(1, totalTurns)} · {chapterLabel}
                </span>
              </div>
            </div>
          </button>

          {/* Active Host + Language Pills */}
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                activeSpeaker === "host_a"
                  ? "border-[#D98A1F]/55 bg-[#A73B26]/25 text-[#F6B885]"
                  : "border-[#D98A1F]/30 bg-white/10 text-[#FBF6EE]"
              }`}
            >
              <span className="flex h-2.5 items-end gap-[2px]" aria-hidden="true">
                {[55, 100, 70].map((h, idx) => (
                  <span
                    key={idx}
                    className={`w-[2px] rounded-full bg-current ${
                      isPlaying ? "animate-wave-bar" : "opacity-45"
                    }`}
                    style={{
                      height: isPlaying ? `${h}%` : "35%",
                      animationDelay: `${idx * 0.12}s`,
                    }}
                  />
                ))}
              </span>
              <span className="hidden sm:inline">{activeSpeakerName}</span>
            </span>

            <span className="hidden rounded-full border border-[#D98A1F]/30 bg-[#1B2A4A]/70 px-2 py-0.5 font-mono-telemetry text-[10px] font-semibold text-[#FBF6EE] xl:inline-flex">
              {langConfig.shortCode} · {langConfig.nativeName}
            </span>
          </div>
        </div>

        {/* CENTER SECTION: Transport + Barge In + Scrubber */}
        <div className="flex flex-col items-center gap-1 md:col-span-4 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onPrevTurn}
              title="Previous turn"
              aria-label="Previous turn"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#D8CEBE] transition hover:bg-white/10 hover:text-[#FBF6EE] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              <SkipBack className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onSeekDelta(-10)}
              title="Rewind 10 seconds (Left Arrow)"
              aria-label="Rewind 10 seconds"
              className="flex h-9 items-center gap-0.5 rounded-full px-2 font-mono-telemetry text-[11px] text-[#D8CEBE] transition hover:bg-white/10 hover:text-[#FBF6EE] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">10s</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={isLoadingAudio}
              title="Play / Pause (Space)"
              aria-label={isPlaying ? "Pause debate" : "Play debate"}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FBF6EE] text-[#16213E] shadow-md ring-1 ring-[#D98A1F]/40 transition hover:scale-105 hover:bg-white disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              {isLoadingAudio ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4.5 w-4.5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4.5 w-4.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSeekDelta(10)}
              title="Forward 10 seconds (Right Arrow)"
              aria-label="Forward 10 seconds"
              className="flex h-9 items-center gap-0.5 rounded-full px-2 font-mono-telemetry text-[11px] text-[#D8CEBE] transition hover:bg-white/10 hover:text-[#FBF6EE] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">10s</span>
            </button>

            <button
              type="button"
              onClick={onNextTurn}
              title="Next turn"
              aria-label="Next turn"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#D8CEBE] transition hover:bg-white/10 hover:text-[#FBF6EE] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              <SkipForward className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={isInterrupting ? onStopVoiceBargeIn : onStartVoiceBargeIn}
              disabled={isBargingIn}
              title="Barge In by voice (Shortcut: B)"
              className={`ml-1 flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold shadow-sm transition-all focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none ${
                isInterrupting
                  ? "bg-red-600 text-white ring-2 ring-red-400 animate-pulse"
                  : "bg-[#A73B26] text-[#FBF6EE] hover:bg-[#b53e25]"
              } disabled:opacity-65`}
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
                  ? "Scoring…"
                  : isInterrupting
                    ? "Stop & Send"
                    : "Barge In"}
              </span>
            </button>
          </div>

          {/* Interactive Seek / Progress Bar */}
          <div className="flex w-full max-w-xl items-center gap-2">
            <span className="w-9 text-right font-mono-telemetry text-[10px] text-[#C9BDA8]">
              {formatTime(currentTime)}
            </span>
            <div className="relative flex flex-1 items-center">
              <div className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D98A1F] to-[#C84B31] transition-[width] duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={effectiveDuration}
                step={0.1}
                value={Math.min(currentTime, effectiveDuration)}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setCurrentTime(next);
                  onSeekTo(next);
                }}
                aria-label="Audio playback progress"
                className="relative z-10 h-5 w-full cursor-pointer appearance-none bg-transparent accent-[#D98A1F]"
              />
            </div>
            <span className="w-9 font-mono-telemetry text-[10px] text-[#C9BDA8]">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* RIGHT SECTION: 8-Step Speed Popover, Purity, Volume, Telemetry Drawer */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 md:col-span-4 md:justify-end">
          {/* Language Purity Toggle */}
          <button
            type="button"
            onClick={onToggleStyleMode}
            title={
              styleMode === "pure_regional"
                ? "Native script mode active — click for Code-Mix"
                : "Code-Mix mode active — click for Native script"
            }
            className={`flex h-8 items-center gap-1 rounded-full border px-2.5 text-[10px] font-semibold transition focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none ${
              styleMode === "pure_regional"
                ? "border-[#1B6B63] bg-[#1B6B63] text-[#FBF6EE] shadow-xs"
                : "border-[#D98A1F]/30 bg-white/10 text-[#F3E9D8] hover:border-[#D98A1F]/60"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>
              {styleMode === "pure_regional" ? "Native" : "Code-Mix"}
            </span>
          </button>

          {/* 8-Step Speed Badge + Upward Popover */}
          <div className="relative" ref={speedPopoverRef}>
            <button
              type="button"
              onClick={() => setSpeedPopoverOpen((o) => !o)}
              title="Playback speed (0.25x - 2x, shortcuts: [ / ])"
              className={`flex h-8 items-center gap-1 rounded-full border px-2.5 font-mono-telemetry text-[11px] font-bold transition focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none ${
                speedPopoverOpen || playbackRate !== 1
                  ? "border-[#D98A1F] bg-[#D98A1F]/20 text-[#F6C87A]"
                  : "border-[#D98A1F]/30 bg-white/10 text-[#FBF6EE] hover:border-[#D98A1F]/60"
              }`}
            >
              <Gauge className="h-3 w-3" />
              <span>{playbackRate}x</span>
            </button>

            {speedPopoverOpen && (
              <div
                className="fixed bottom-48 left-1/2 z-50 w-72 -translate-x-1/2 rounded-2xl border border-[#D98A1F]/40 bg-[#16213E] p-3.5 text-[#FBF6EE] shadow-2xl sm:absolute sm:bottom-11 sm:left-auto sm:right-0 sm:translate-x-0"
                role="dialog"
                aria-label="Playback speed controls"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D8CEBE]">
                    Playback Speed (Pitch Preserved)
                  </span>
                  <span className="font-mono-telemetry rounded-md bg-[#D98A1F]/20 px-2 py-0.5 text-xs font-bold text-[#F6C87A]">
                    {playbackRate}x
                  </span>
                </div>

                <div className="mb-2">
                  <input
                    type="range"
                    min={0.25}
                    max={2}
                    step={0.25}
                    value={playbackRate}
                    onChange={(e) => onChangeSpeed(Number(e.target.value))}
                    aria-label="Speed slider"
                    className="w-full cursor-pointer accent-[#D98A1F]"
                  />
                  <div className="mt-1 flex justify-between px-0.5 font-mono-telemetry text-[9px] text-[#C9BDA8]">
                    {PLAYBACK_SPEEDS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onChangeSpeed(spd)}
                        className={`transition hover:text-white ${
                          spd === playbackRate
                            ? "font-bold text-[#F6C87A]"
                            : ""
                        }`}
                      >
                        {spd}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-[#D98A1F]/25 pt-2.5">
                  {QUICK_SPEED_PRESETS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onChangeSpeed(spd)}
                      className={`flex-1 rounded-lg py-1 font-mono-telemetry text-[11px] font-semibold transition ${
                        playbackRate === spd
                          ? "bg-[#A73B26] text-white"
                          : "bg-white/10 text-[#F3E9D8] hover:bg-white/20"
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Volume + Mute */}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={onToggleMute}
              title="Mute / Unmute (Shortcut: M)"
              aria-label={isMuted ? "Unmute" : "Mute"}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#D8CEBE] transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-[#F2846E]" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              aria-label="Volume"
              className="h-2 w-14 cursor-pointer accent-[#D98A1F] lg:w-16"
            />
          </div>

          {/* Small Download Debate Popover */}
          <div className="relative" ref={downloadPopoverRef}>
            <button
              type="button"
              onClick={() => setDownloadPopoverOpen((o) => !o)}
              disabled={isDownloadingAudio}
              title="Download full debate audio (.wav) or transcript (.md)"
              aria-label="Download debate"
              className={`flex h-8 items-center gap-1 rounded-full border px-2 font-mono-telemetry text-[10px] font-semibold transition focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none ${
                downloadPopoverOpen || isDownloadingAudio
                  ? "border-[#D98A1F] bg-[#D98A1F]/20 text-[#F6C87A]"
                  : "border-[#D98A1F]/30 bg-white/10 text-[#FBF6EE] hover:border-[#D98A1F]/60"
              }`}
            >
              {isDownloadingAudio ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D98A1F]" />
                  {downloadProgress && (
                    <span>
                      {downloadProgress.current}/{downloadProgress.total}
                    </span>
                  )}
                </>
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </button>

            {downloadPopoverOpen && (
              <div
                className="fixed bottom-48 right-3 z-50 w-56 rounded-2xl border border-[#D98A1F]/40 bg-[#16213E] p-2 text-[#FBF6EE] shadow-2xl sm:absolute sm:bottom-11 sm:right-0"
                role="menu"
                aria-label="Download debate options"
              >
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#C9BDA8]">
                  Export Full Debate
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDownloadPopoverOpen(false);
                    onDownloadAudio();
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#FBF6EE] transition hover:bg-white/10"
                >
                  <FileAudio className="h-4 w-4 shrink-0 text-[#D98A1F]" />
                  <div>
                    <div>Full Audio (.wav)</div>
                    <div className="text-[10px] font-normal text-[#C9BDA8]">
                      All {totalTurns} turns stitched
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDownloadPopoverOpen(false);
                    onDownloadTranscript();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#FBF6EE] transition hover:bg-white/10"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#1B6B63]" />
                  <div>
                    <div>Transcript (.md)</div>
                    <div className="text-[10px] font-normal text-[#C9BDA8]">
                      Formatted speaker script
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Telemetry & Prism HUD Drawer Toggle */}
          <button
            type="button"
            onClick={onToggleTelemetry}
            title="Toggle Sarvam Telemetry & Prism HUD Drawer"
            className={`flex h-8 items-center gap-1.5 rounded-full border px-2.5 font-mono-telemetry text-[10px] font-semibold transition focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none ${
              telemetryOpen
                ? "border-[#D98A1F] bg-[#1B6B63] text-[#FBF6EE]"
                : "border-[#D98A1F]/35 bg-white/10 text-[#FBF6EE] hover:border-[#D98A1F]"
            }`}
          >
            <Activity className="h-3 w-3 text-[#D98A1F]" />
            <span>{prismLatencyMs !== null ? `${prismLatencyMs}ms` : "HUD"}</span>
            {telemetryCount > 0 && (
              <span className="rounded bg-[#D98A1F]/25 px-1 text-[9px] text-[#F6C87A]">
                {telemetryCount}
              </span>
            )}
            {telemetryOpen ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronUp className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
