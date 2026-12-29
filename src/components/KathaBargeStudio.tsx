"use client";

import {
  Compass,
  FileUp,
  Globe2,
  Library,
  Radio,
  Sparkles,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activity, dayKey, memoryCard, putCard, recordDay, schedule, type Card } from "@/lib/practice";
import type { DeskPage } from "./ReadingDesk";
import { ExplainItBack } from "./ExplainItBack";
import { useReadingHistory, type ReadingPosition } from "@/lib/useReadingHistory";
import { BargeInControls } from "@/components/BargeInControls";
import { DebateStage } from "@/components/DebateStage";
import {
  GuidedTourModal,
  type TourTargetView,
} from "@/components/GuidedTourModal";
import { LotusBookCrest } from "@/components/HeritageOrnaments";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LibraryExplorer } from "@/components/LibraryExplorer";
import { MarginaliaDrawer } from "@/components/MarginaliaDrawer";
import { PresetSelector } from "@/components/PresetSelector";
import { PrismRetentionHUD } from "@/components/PrismRetentionHUD";
import {
  PLAYBACK_SPEEDS,
  SpotifyBottomDock,
} from "@/components/SpotifyBottomDock";
import {
  pickSupportedRecorderMimeType,
  prepareAudioBlobForSarvam,
} from "@/lib/audioCapture";
import {
  exportDebateAudioWav,
  exportDebateTranscriptMd,
} from "@/lib/audioExport";
import { BOOK_PRESETS } from "@/data/presets";
import {
  SUPPORTED_LANGUAGES,
  getLanguageConfig,
} from "@/lib/languages";
import type {
  BargeInResponse,
  BookPreset,
  DebateTurn,
  LanguageStyleMode,
  MarginaliaNote,
  PrismRoutingDirective,
  PrismScores,
  SupportedLanguageKey,
  TelemetryEvent,
} from "@/lib/types";
import type {
  BookAccessType,
  BookChapter,
  BookRegion,
  LibraryBook,
} from "@/types/book";

const ReadingDesk = dynamic(() => import("./ReadingDesk").then(m=>m.ReadingDesk), {ssr:false});

const BossFightModal = dynamic(
  () => import("@/components/BossFightModal").then((m) => m.BossFightModal),
  { ssr: false }
);

const TelemetryHudDrawer = dynamic(
  () =>
    import("@/components/TelemetryHudDrawer").then((m) => m.TelemetryHudDrawer),
  { ssr: false }
);

const SPEED_STORAGE_KEY = "katha-barge:playback-speed";
const TOUR_SEEN_KEY = "katha-barge:tour-completed";
const MAX_CLIENT_TTS_CACHE = 30;

async function fetchJsonSafe<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, init);
  const rawText = await res.text();
  let data: (T & { error?: string }) | null = null;
  if (rawText.trim()) {
    try {
      data = JSON.parse(rawText) as T & { error?: string };
    } catch {
      data = null;
    }
  }
  if (!res.ok || !data) {
    throw new Error(
      data?.error || `Request failed (HTTP ${res.status})`
    );
  }
  return data;
}

function applyAudioSettings(
  audio: HTMLAudioElement,
  speed: number,
  volume: number,
  muted: boolean
) {
  audio.playbackRate = speed;
  audio.preservesPitch = true;
  (
    audio as HTMLAudioElement & { webkitPreservesPitch?: boolean }
  ).webkitPreservesPitch = true;
  audio.volume = volume;
  audio.muted = muted;
}

export function KathaBargeStudio() {
  const [activeView, setActiveView] = useState<TourTargetView>("library");
  const [tourOpen, setTourOpen] = useState(false);
  const [externalCategoryRequest, setExternalCategoryRequest] = useState<{
    category: string;
    nonce: number;
  } | null>(null);
  const [library, setLibrary] = useState<BookPreset[]>(BOOK_PRESETS);
  const [activeBook, setActiveBook] = useState<BookPreset>(BOOK_PRESETS[0]);
  const [activeBookMeta, setActiveBookMeta] = useState<{
    coverUrl?: string | null;
    region?: BookRegion;
    accessType: BookAccessType;
  }>({
    coverUrl: "https://covers.openlibrary.org/b/id/14999026-M.jpg",
    region: "indian",
    accessType: "full_text",
  });
  const [chapters, setChapters] = useState<BookChapter[]>([
    {
      id: "ch-1",
      title: BOOK_PRESETS[0].subtitle,
      content: BOOK_PRESETS[0].excerptMarkdown,
    },
  ]);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [activeLibraryBook, setActiveLibraryBook] = useState<LibraryBook | null>(
    null
  );
  const [loadingBookId, setLoadingBookId] = useState<string | null>(null);

  const [activeLang, setActiveLang] = useState<SupportedLanguageKey>("hi");
  const [styleMode, setStyleMode] =
    useState<LanguageStyleMode>("pure_regional");
  const [turns, setTurns] = useState<DebateTurn[]>(BOOK_PRESETS[0].baseScript);
  const [keyterms, setKeyterms] = useState<string[]>(BOOK_PRESETS[0].keyterms);
  const [chapterSummary, setChapterSummary] = useState<string>(
    BOOK_PRESETS[0].summary
  );

  const [activeTurnIndex, setActiveTurnIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isSwitchingLang, setIsSwitchingLang] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [isBargingIn, setIsBargingIn] = useState(false);
  const [isInterrupting, setIsInterrupting] = useState(false);
  const [isDownloadingAudio, setIsDownloadingAudio] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(0.9);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [prismScores, setPrismScores] = useState<PrismScores | null>(null);
  const [prismLatencyMs, setPrismLatencyMs] = useState<number | null>(null);
  const [prismDirective, setPrismDirective] =
    useState<PrismRoutingDirective | null>(null);
  const [prismFlashKey, setPrismFlashKey] = useState(0);

  const [lastBargeIn, setLastBargeIn] = useState<BargeInResponse | null>(null);
  const [liveHeardTranscript, setLiveHeardTranscript] = useState<string | null>(
    null
  );
  const [preview, setPreview] = useState(false);
  const position = useMemo<ReadingPosition>(() => ({
    book: activeBook, catalog: activeLibraryBook, chapters, chapter: activeChapterIndex,
    turn: activeTurnIndex, turns, language: activeLang, style: styleMode,
    access: activeBookMeta.accessType, preview,
  }), [activeBook, activeLibraryBook, chapters, activeChapterIndex, activeTurnIndex, turns,
    activeLang, styleMode, activeBookMeta.accessType, preview]);
  const history = useReadingHistory(position,
    (activeView === "studio" || isPlaying) && !tourOpen && !isSwitchingLang && !isIngesting && !loadingBookId);
  const { setNotes, setReviews } = history;
  const chapterKey = activeBook.id + ":" + activeChapterIndex;
  const sourceLabel = BOOK_PRESETS.some(p => p.id === activeBook.id) ? "Study guide"
    : activeBook.id.startsWith("custom-") ? "Uploaded excerpt"
    : activeLibraryBook?.source === "arxiv" && activeBookMeta.accessType === "discussion_mode"
      ? "Abstract / overview" : activeBookMeta.accessType === "discussion_mode" ? "Discussion overview"
      : activeBookMeta.accessType === "open_pdf" ? "PDF excerpt" : "Chapter excerpt";
  const [telemetry, setTelemetry] = useState<TelemetryEvent[]>([]);
  const [telemetryDrawerOpen, setTelemetryDrawerOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [desk,setDesk] = useState<{page:DeskPage;card?:Card}>();
  const { setPractice } = history;
  const progress = activity(history.practice.days);
  const [bossFightOpen, setBossFightOpen] = useState(false);

  const tourReturnView = useRef<TourTargetView>("library");
  const openDashboardWithFirstVisitTour = useCallback(
    (targetView: "library" | "studio") => {
      setActiveView(targetView);
      try {
        if (!window.localStorage.getItem(TOUR_SEEN_KEY)) {
          tourReturnView.current = targetView;
          setTourOpen(true);
        }
      } catch {}
    },
    []
  );

  const handleCloseTour = useCallback(() => {
    setActiveView(tourReturnView.current);
    setTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_SEEN_KEY, "1");
    } catch {}
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedAudioSlotRef = useRef<string | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const marginaliaInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const isPlayingRef = useRef(false);
  const playbackGenerationRef = useRef(0);
  const wasPlayingBeforeBargeInRef = useRef(false);
  const playbackRateRef = useRef(1.0);
  const volumeRef = useRef(0.9);
  const isMutedRef = useRef(false);
  const activeLangRef = useRef<SupportedLanguageKey>(activeLang);
  const styleModeRef = useRef<LanguageStyleMode>(styleMode);
  const activeChapterIndexRef = useRef<number>(activeChapterIndex);
  const activeBookIdRef = useRef<string>(activeBook.id);

  const langAbortRef = useRef<AbortController | null>(null);
  const bookAbortRef = useRef<AbortController | null>(null);
  const pureAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const clientTtsCacheRef = useRef<
    Map<string, { audioBase64: string; mimeType: string; speakerId: string }>
  >(new Map());
  const pendingTtsRef = useRef<
    Map<
      string,
      Promise<{
        audioBase64: string | null;
        mimeType: string;
        speakerId?: string;
        telemetry?: TelemetryEvent;
      }>
    >
  >(new Map());
  const clientScriptCacheRef = useRef<
    Map<string, { turns: DebateTurn[]; keyterms: string[]; summary: string }>
  >(new Map());

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(SPEED_STORAGE_KEY));
      if (PLAYBACK_SPEEDS.includes(saved as (typeof PLAYBACK_SPEEDS)[number])) {
        setPlaybackRate(saved);
        playbackRateRef.current = saved;
      }
    } catch {}
  }, []);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    activeLangRef.current = activeLang;
    styleModeRef.current = styleMode;
    activeChapterIndexRef.current = activeChapterIndex;
    activeBookIdRef.current = activeBook.id;
  }, [activeBook.id, activeChapterIndex, activeLang, styleMode]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      applyAudioSettings(
        audioRef.current,
        playbackRate,
        volumeRef.current,
        isMutedRef.current
      );
    }
  }, [playbackRate]);

  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = isMuted;
    }
  }, [volume, isMuted]);

  const appendTelemetry = useCallback((events: TelemetryEvent[]) => {
    if (!events || events.length === 0) return;
    setTelemetry((prev) => [...prev.slice(-60), ...events]);
  }, []);

  const disposeCurrentAudio = useCallback(() => {
    loadedAudioSlotRef.current = null;
    if (audioRef.current) {
      const current = audioRef.current;
      current.onended = null;
      current.onerror = null;
      try {
        current.pause();
      } catch {}
      audioRef.current = null;
    }
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const pausePlayback = useCallback(() => {
    playbackGenerationRef.current += 1;
    setIsPlaying(false);
    isPlayingRef.current = false;
    setIsLoadingAudio(false);
    if (audioRef.current) {
      try {
        audioRef.current.pause();
      } catch {}
    }
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopAllPlayback = useCallback(() => {
    playbackGenerationRef.current += 1;
    setIsPlaying(false);
    isPlayingRef.current = false;
    setIsLoadingAudio(false);
    pureAbortRef.current?.abort();
    exportAbortRef.current?.abort();
    disposeCurrentAudio();
  }, [disposeCurrentAudio]);

  // Clean up mic stream, MediaRecorder, pending network requests, and audio on unmount
  useEffect(() => {
    return () => {
      langAbortRef.current?.abort();
      bookAbortRef.current?.abort();
      pureAbortRef.current?.abort();
      exportAbortRef.current?.abort();
      const rec = mediaRecorderRef.current;
      if (rec) {
        rec.ondataavailable = null;
        rec.onstop = null;
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {}
        }
        mediaRecorderRef.current = null;
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
      disposeCurrentAudio();
    };
  }, [disposeCurrentAudio]);

  const fetchTurnAudio = useCallback(
    async (
      bookId: string,
      turnIndex: number,
      turn: DebateTurn,
      lang: SupportedLanguageKey
    ): Promise<{
      audioBase64: string | null;
      mimeType: string;
      speakerId?: string;
      telemetry?: TelemetryEvent;
    }> => {
      const slotKey = `${bookId}:ch${activeChapterIndexRef.current}:${lang}:${styleModeRef.current}:${turnIndex}:${turn.text.length}:${turn.text.slice(0, 32)}`;
      const cached = clientTtsCacheRef.current.get(slotKey);
      if (cached) {
        return {
          audioBase64: cached.audioBase64,
          mimeType: cached.mimeType,
          speakerId: cached.speakerId,
          telemetry: {
            id: `client-tts-${Date.now()}-${turnIndex}`,
            product: "bulbul:v4-flash",
            endpoint: "/cache/client-tts",
            latency_ms: 1,
            status: "cached",
            detail: `Client cache (${bookId} · ${lang} · turn ${turnIndex + 1})`,
            timestamp: new Date().toISOString(),
          },
        };
      }

      const existingPending = pendingTtsRef.current.get(slotKey);
      if (existingPending) {
        return existingPending;
      }

      const reqPromise = fetchJsonSafe<{
        audioBase64?: string | null;
        mimeType?: string;
        speakerId?: string;
        telemetry?: TelemetryEvent;
      }>("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: turn.text,
          speaker: turn.speaker,
          language: lang,
          presetId: bookId,
          turnIndex,
        }),
      })
        .then((data) => {
          if (data.audioBase64) {
            if (clientTtsCacheRef.current.size >= MAX_CLIENT_TTS_CACHE) {
              const oldest = clientTtsCacheRef.current.keys().next().value;
              if (oldest) clientTtsCacheRef.current.delete(oldest);
            }
            clientTtsCacheRef.current.set(slotKey, {
              audioBase64: data.audioBase64,
              mimeType: data.mimeType || "audio/mpeg",
              speakerId: data.speakerId || "",
            });
          }
          return {
            audioBase64: data.audioBase64 ?? null,
            mimeType: data.mimeType || "audio/mpeg",
            speakerId: data.speakerId,
            telemetry: data.telemetry,
          };
        })
        .finally(() => {
          pendingTtsRef.current.delete(slotKey);
        });

      pendingTtsRef.current.set(slotKey, reqPromise);
      return reqPromise;
    },
    []
  );

  const playTurnAt = useCallback(
    async (
      index: number,
      currentTurns: DebateTurn[],
      lang: SupportedLanguageKey,
      bookIdOverride?: string
    ) => {
      if (index < 0 || index >= currentTurns.length) {
        stopAllPlayback();
        setIsLoadingAudio(false);
        setActiveTurnIndex(Math.max(0, currentTurns.length - 1));
        return;
      }

      const gen = ++playbackGenerationRef.current;
      disposeCurrentAudio();

      const resolvedBookId = bookIdOverride || activeBook.id;
      const turn = currentTurns[index];
      setActiveTurnIndex(index);
      setIsLoadingAudio(true);

      try {
        const data = await fetchTurnAudio(resolvedBookId, index, turn, lang);
        if (data.telemetry) {
          appendTelemetry([data.telemetry]);
        }

        if (!isPlayingRef.current || playbackGenerationRef.current !== gen) {
          return;
        }

        if (data.audioBase64) {
          const audio = new Audio(
            `data:${data.mimeType || "audio/mpeg"};base64,${data.audioBase64}`
          );
          applyAudioSettings(
            audio,
            playbackRateRef.current,
            volumeRef.current,
            isMutedRef.current
          );
          audioRef.current = audio;
          loadedAudioSlotRef.current = `${resolvedBookId}:ch${activeChapterIndexRef.current}:${lang}:${styleModeRef.current}:${index}:${turn.text.length}`;

          audio.onended = () => {
            if (!isPlayingRef.current || audioRef.current !== audio) {
              return;
            }
            if (index + 1 < currentTurns.length) {
              void playTurnAt(index + 1, currentTurns, lang, resolvedBookId);
            } else {
              stopAllPlayback();
            }
          };

          audio.onerror = () => {
            if (audioRef.current !== audio) return;
            stopAllPlayback();
          };

          try {
            await audio.play();
            // Prefetch next turn ONLY after current audio actually begins playing
            if (
              index + 1 < currentTurns.length &&
              isPlayingRef.current &&
              playbackGenerationRef.current === gen
            ) {
              void fetchTurnAudio(
                resolvedBookId,
                index + 1,
                currentTurns[index + 1],
                lang
              ).catch(() => {});
            }
          } catch (playErr) {
            if (
              playErr instanceof DOMException &&
              playErr.name === "AbortError"
            ) {
              return;
            }
            if (playbackGenerationRef.current !== gen || !isPlayingRef.current) {
              return;
            }
            throw playErr;
          }
        } else {
          const langCode = getLanguageConfig(lang).restCode;
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            const utterance = new SpeechSynthesisUtterance(turn.text);
            utterance.lang = langCode;
            utterance.rate = playbackRateRef.current;
            utterance.pitch = turn.speaker === "host_a" ? 0.95 : 1.12;
            utterance.onend = () => {
              if (!isPlayingRef.current || playbackGenerationRef.current !== gen) {
                return;
              }
              if (index + 1 < currentTurns.length) {
                void playTurnAt(index + 1, currentTurns, lang, resolvedBookId);
              } else {
                stopAllPlayback();
              }
            };
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utterance);
          } else {
            const durationMs = Math.round(
              ((turn.durationHintSec ?? 7) * 1000) / playbackRateRef.current
            );
            previewTimerRef.current = setTimeout(() => {
              if (!isPlayingRef.current || playbackGenerationRef.current !== gen) {
                return;
              }
              if (index + 1 < currentTurns.length) {
                void playTurnAt(index + 1, currentTurns, lang, resolvedBookId);
              } else {
                stopAllPlayback();
              }
            }, durationMs);
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setStatusNotice(
          err instanceof Error
            ? err.message
            : "Audio playback paused — click Play to resume."
        );
        stopAllPlayback();
      } finally {
        if (playbackGenerationRef.current === gen) {
          setIsLoadingAudio(false);
        }
      }
    },
    [
      activeBook.id,
      appendTelemetry,
      disposeCurrentAudio,
      fetchTurnAudio,
      stopAllPlayback,
    ]
  );

  const ensurePureScriptBeforePlay = useCallback(async (): Promise<DebateTurn[]> => {
    if (
      activeLang === "hi" &&
      styleMode === "pure_regional" &&
      turns === activeBook.baseScript
    ) {
      const cacheKey = `${activeBook.id}:ch${activeChapterIndex}:${activeLang}:${styleMode}`;
      const cached = clientScriptCacheRef.current.get(cacheKey);
      if (cached) {
        setTurns(cached.turns);
        return cached.turns;
      }
      pureAbortRef.current?.abort();
      const controller = new AbortController();
      pureAbortRef.current = controller;
      try {
        setIsSwitchingLang(true);
        const data = await fetchJsonSafe<{
          script?: { turns: DebateTurn[]; keyterms: string[]; summary: string; generatedBy?: string };
          telemetry?: TelemetryEvent[];
        }>("/api/debate/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            bookId: activeBook.id,
            title: activeBook.title,
            author: activeBook.author,
            excerptMarkdown: activeBook.excerptMarkdown,
            language: activeLang,
            styleMode,
          }),
        });
        if (controller.signal.aborted) return turns;
        if (data.telemetry) appendTelemetry(data.telemetry);
        if (data.script?.turns) {
          setPreview(data.script.generatedBy === "fallback");
          setTurns(data.script.turns);
          if (data.script.generatedBy === "fallback") return data.script.turns;
          clientScriptCacheRef.current.set(cacheKey, {
            turns: data.script.turns,
            keyterms: data.script.keyterms,
            summary: data.script.summary,
          });
          return data.script.turns;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return turns;
        }
        setPreview(true);
      } finally {
        if (!controller.signal.aborted) {
          setIsSwitchingLang(false);
        }
      }
    }
    return turns;
  }, [activeBook, activeChapterIndex, activeLang, appendTelemetry, styleMode, turns]);

  const handleTogglePlay = useCallback(async () => {
    if (isPlaying) {
      pausePlayback();
      return;
    }

    const currentTurnItem = turns[activeTurnIndex];
    const currentSlot = currentTurnItem
      ? `${activeBook.id}:ch${activeChapterIndex}:${activeLang}:${styleMode}:${activeTurnIndex}:${currentTurnItem.text.length}`
      : null;

    if (
      audioRef.current &&
      currentSlot &&
      loadedAudioSlotRef.current === currentSlot &&
      !audioRef.current.ended
    ) {
      const resumeGen = ++playbackGenerationRef.current;
      const el = audioRef.current;
      applyAudioSettings(
        el,
        playbackRateRef.current,
        volumeRef.current,
        isMutedRef.current
      );
      setIsPlaying(true);
      isPlayingRef.current = true;
      try {
        await el.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (playbackGenerationRef.current === resumeGen) {
          void playTurnAt(activeTurnIndex, turns, activeLang, activeBook.id);
        }
      }
      return;
    }

    const startGen = playbackGenerationRef.current;
    setIsLoadingAudio(true);
    const latestTurns = await ensurePureScriptBeforePlay();
    if (
      playbackGenerationRef.current !== startGen ||
      activeBookIdRef.current !== activeBook.id
    ) {
      setIsLoadingAudio(false);
      return;
    }
    setIsPlaying(true);
    isPlayingRef.current = true;
    void playTurnAt(activeTurnIndex, latestTurns, activeLang, activeBook.id);
  }, [
    activeBook.id,
    activeChapterIndex,
    activeLang,
    activeTurnIndex,
    ensurePureScriptBeforePlay,
    isPlaying,
    pausePlayback,
    playTurnAt,
    styleMode,
    turns,
  ]);

  const handleChangeSpeed = useCallback((newSpeed: number) => {
    const clamped = Math.min(2, Math.max(0.25, Math.round(newSpeed * 4) / 4));
    setPlaybackRate(clamped);
    playbackRateRef.current = clamped;
    try {
      window.localStorage.setItem(SPEED_STORAGE_KEY, String(clamped));
    } catch {}
    if (audioRef.current) {
      applyAudioSettings(
        audioRef.current,
        clamped,
        volumeRef.current,
        isMutedRef.current
      );
    }
  }, []);

  const handleSeekTo = useCallback((sec: number) => {
    if (!audioRef.current) return;
    const maxDur = Number.isFinite(audioRef.current.duration)
      ? audioRef.current.duration
      : sec;
    const clamped = Math.max(0, Math.min(sec, maxDur));
    audioRef.current.currentTime = clamped;
  }, []);

  const handleSeekDelta = useCallback(
    (deltaSec: number) => {
      if (audioRef.current) {
        handleSeekTo(audioRef.current.currentTime + deltaSec);
      } else if (deltaSec < 0 && activeTurnIndex > 0) {
        const prevIdx = activeTurnIndex - 1;
        setActiveTurnIndex(prevIdx);
        if (isPlaying) void playTurnAt(prevIdx, turns, activeLang, activeBook.id);
      } else if (deltaSec > 0 && activeTurnIndex + 1 < turns.length) {
        const nextIdx = activeTurnIndex + 1;
        setActiveTurnIndex(nextIdx);
        if (isPlaying) void playTurnAt(nextIdx, turns, activeLang, activeBook.id);
      }
    },
    [
      activeBook.id,
      activeLang,
      activeTurnIndex,
      handleSeekTo,
      isPlaying,
      playTurnAt,
      turns,
    ]
  );

  const regenerateForLanguageAndStyle = useCallback(
    async (
      newLang: SupportedLanguageKey,
      newStyle: LanguageStyleMode,
      targetBook: BookPreset = activeBook,
      overrideTurnIndex?: number
    ): Promise<DebateTurn[] | null> => {
      langAbortRef.current?.abort();
      const controller = new AbortController();
      langAbortRef.current = controller;

      const wasPlaying = isPlayingRef.current;
      stopAllPlayback();
      setActiveLang(newLang);
      setStyleMode(newStyle);
      setIsSwitchingLang(true);
      setStatusNotice(null);

      try {
        const scriptCacheKey = `${targetBook.id}:ch${activeChapterIndexRef.current}:${newLang}:${newStyle}`;
        const cachedScript = clientScriptCacheRef.current.get(scriptCacheKey);
        if (cachedScript) {
          setPreview(false);
          setTurns(cachedScript.turns);
          setKeyterms(cachedScript.keyterms);
          setChapterSummary(cachedScript.summary);
          appendTelemetry([
            {
              id: `client-script-${Date.now()}`,
              product: "mayura:v1",
              endpoint: "/cache/client-script",
              latency_ms: 1,
              status: "cached",
              detail: `Client script cache (${scriptCacheKey})`,
              timestamp: new Date().toISOString(),
            },
          ]);
          const baseIdx =
            overrideTurnIndex !== undefined ? overrideTurnIndex : activeTurnIndex;
          const targetIdx = Math.min(
            baseIdx,
            Math.max(0, cachedScript.turns.length - 1)
          );
          setActiveTurnIndex(targetIdx);
          if (wasPlaying && cachedScript.turns.length > 0) {
            setIsPlaying(true);
            isPlayingRef.current = true;
            void playTurnAt(
              targetIdx,
              cachedScript.turns,
              newLang,
              targetBook.id
            );
          }
          return cachedScript.turns;
        }

        const data = await fetchJsonSafe<{
          script?: {
            turns: DebateTurn[];
            keyterms: string[];
            summary: string;
            generatedBy: string;
          };
          telemetry?: TelemetryEvent[];
        }>("/api/debate/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            bookId: targetBook.id,
            title: targetBook.title,
            author: targetBook.author,
            excerptMarkdown: targetBook.excerptMarkdown,
            language: newLang,
            styleMode: newStyle,
          }),
        });

        if (controller.signal.aborted) return null;

        if (data.script) {
          setPreview(data.script.generatedBy === "fallback");
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
          if (
            data.script.generatedBy === "mayura:v1" ||
            data.script.generatedBy === "sarvam-105b" ||
            data.script.generatedBy === "cache"
          ) {
            clientScriptCacheRef.current.set(scriptCacheKey, {
              turns: data.script.turns,
              keyterms: data.script.keyterms,
              summary: data.script.summary,
            });
          }
          const baseIdx =
            overrideTurnIndex !== undefined ? overrideTurnIndex : activeTurnIndex;
          const targetIdx = Math.min(
            baseIdx,
            Math.max(0, data.script.turns.length - 1)
          );
          setActiveTurnIndex(targetIdx);
          if (wasPlaying && data.script.turns.length > 0) {
            setIsPlaying(true);
            isPlayingRef.current = true;
            void playTurnAt(
              targetIdx,
              data.script.turns,
              newLang,
              targetBook.id
            );
          }
          if (data.telemetry) {
            appendTelemetry(data.telemetry);
          }
          return data.script.turns;
        }
        if (data.telemetry) {
          appendTelemetry(data.telemetry);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return null;
        }
        setStatusNotice(
          err instanceof Error
            ? err.message
            : "Could not adapt language via Mayura — check network."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsSwitchingLang(false);
        }
      }
      return null;
    },
    [activeBook, activeTurnIndex, appendTelemetry, playTurnAt, stopAllPlayback]
  );

  const handleSelectLanguage = useCallback(
    (newLang: SupportedLanguageKey) => {
      if (newLang === activeLang) return;
      void regenerateForLanguageAndStyle(newLang, styleMode);
    },
    [activeLang, regenerateForLanguageAndStyle, styleMode]
  );

  const handleToggleStyleMode = useCallback(() => {
    const nextStyle: LanguageStyleMode =
      styleMode === "pure_regional" ? "codemix" : "pure_regional";
    void regenerateForLanguageAndStyle(activeLang, nextStyle);
  }, [activeLang, regenerateForLanguageAndStyle, styleMode]);

  function showDesk(page:DeskPage,card?:Card) {
    stopAllPlayback();
    setDesk({page,card});
  }

  const resetReading = useCallback(() => {
    bookAbortRef.current?.abort();
    langAbortRef.current?.abort();
    stopAllPlayback();
    setLoadingBookId(null);
    setIsIngesting(false);
    setIsSwitchingLang(false);
    setLastBargeIn(null);
    setPrismScores(null);
    setPrismDirective(null);
    setPrismLatencyMs(null);
    setLiveHeardTranscript(null);
    setBossFightOpen(false);
    setIsBargingIn(false);
    setIsInterrupting(false);
    setStatusNotice(null);
    wasPlayingBeforeBargeInRef.current = false;
    const mic = mediaRecorderRef.current;
    if (mic) {
      mic.onstop = null;
      mic.ondataavailable = null;
      if (mic.state !== "inactive") mic.stop();
    }
    mediaStreamRef.current?.getTracks().forEach(track => track.stop());
    mediaStreamRef.current = null;
  }, [stopAllPlayback]);

  function restore(entry: ReadingPosition) {
    resetReading();
    setActiveBook(entry.book);
    activeBookIdRef.current = entry.book.id;
    setActiveLibraryBook(entry.catalog);
    setActiveBookMeta({ accessType: entry.access, coverUrl: entry.catalog?.coverUrl, region: entry.catalog?.region });
    setChapters(entry.chapters);
    setActiveChapterIndex(entry.chapter);
    activeChapterIndexRef.current = entry.chapter;
    setActiveTurnIndex(entry.turn);
    setTurns(entry.turns);
    setKeyterms(entry.book.keyterms);
    setChapterSummary(entry.book.summary);
    setActiveLang(entry.language);
    setStyleMode(entry.style);
    setPreview(entry.preview);
    setActiveView("studio");
  }

  const handleSelectPreset = useCallback(
    async (preset: BookPreset): Promise<DebateTurn[] | null> => {
      resetReading();
      setPreview(Boolean(preset.preview));
      setTurns(preset.baseScript);
      setKeyterms(preset.keyterms);
      setChapterSummary(preset.summary);
      setActiveBook(preset);
      activeBookIdRef.current = preset.id;
      setActiveBookMeta({
        coverUrl:
          preset.id === "arthashastra"
            ? "https://covers.openlibrary.org/b/id/14999026-M.jpg"
            : preset.id === "atomic-habits"
              ? "https://covers.openlibrary.org/b/id/12539702-M.jpg"
              : null,
        region: preset.id === "arthashastra" ? "indian" : "global",
        accessType: "full_text",
      });
      setChapters([
        { id: "ch-1", title: preset.subtitle, content: preset.excerptMarkdown },
      ]);
      setActiveChapterIndex(0);
      activeChapterIndexRef.current = 0;
      setActiveLibraryBook(null);
      setActiveTurnIndex(0);
      setActiveView("studio");

      if (activeLang === "hi" && styleMode === "codemix" && BOOK_PRESETS.some(book => book.id === preset.id)) {
        const langConfig = getLanguageConfig("hi");
        const mappedTurns = preset.baseScript.map((t) => ({
          ...t,
          speakerName: langConfig.hosts[t.speaker].name,
        }));
        setTurns(mappedTurns);
        setKeyterms(preset.keyterms);
        setChapterSummary(preset.summary);
        return mappedTurns;
      }

      return await regenerateForLanguageAndStyle(activeLang, styleMode, preset, 0);
    },
    [activeLang, regenerateForLanguageAndStyle, resetReading, styleMode]
  );

  const handleQuickListenFlagship = useCallback(() => {
    const flagship = BOOK_PRESETS[0];
    setActiveView("studio");
    if (activeBook.id === flagship.id) {
      if (!isPlayingRef.current) {
        void handleTogglePlay();
      }
      return;
    }
    const callGen = playbackGenerationRef.current + 1;
    void handleSelectPreset(flagship).then((freshTurns) => {
      if (
        !freshTurns ||
        freshTurns.length === 0 ||
        activeBookIdRef.current !== flagship.id ||
        playbackGenerationRef.current > callGen
      ) {
        return;
      }
      setIsPlaying(true);
      isPlayingRef.current = true;
      setActiveTurnIndex(0);
      void playTurnAt(0, freshTurns, activeLangRef.current, flagship.id);
    });
  }, [activeBook.id, handleSelectPreset, handleTogglePlay, playTurnAt]);

  const handleLoadLibraryBook = useCallback(
    async (book: LibraryBook, chapterIdx = 0) => {
      resetReading();
      const controller = new AbortController();
      bookAbortRef.current = controller;

      setLoadingBookId(book.id);
      setStatusNotice(null);
      setIsSwitchingLang(true);

      try {
        const data = await fetchJsonSafe<{
          preset?: BookPreset;
          book?: LibraryBook;
          chapters?: BookChapter[];
          activeChapterIndex?: number;
          script?: { turns: DebateTurn[]; keyterms: string[]; summary: string; generatedBy?: string };
          telemetry?: TelemetryEvent[];
        }>("/api/library/load-book", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            book,
            chapterIndex: chapterIdx,
            language: activeLang,
            styleMode,
          }),
        });

        if (controller.signal.aborted) return;

        if (data.preset) {
          setLibrary((prev) => {
            const exists = prev.some((p) => p.id === data.preset!.id);
            return exists ? prev : [data.preset!, ...prev.slice(0, 8)];
          });
          setActiveBook(data.preset);
          activeBookIdRef.current = data.preset.id;
        }
        setActiveLibraryBook(data.book || book);
        setActiveBookMeta({
          coverUrl: book.coverUrl,
          region: book.region,
          accessType: data.book?.accessType || book.accessType,
        });
        setChapters(data.chapters || []);
        const nextChapIdx = data.activeChapterIndex ?? 0;
        setActiveChapterIndex(nextChapIdx);
        activeChapterIndexRef.current = nextChapIdx;
        if (data.script) {
          setPreview(data.script.generatedBy === "fallback");
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
        }
        setActiveTurnIndex(0);
        setActiveView("studio");
        if (data.telemetry) appendTelemetry(data.telemetry);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setStatusNotice(
          err instanceof Error ? err.message : "Could not load book."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingBookId(null);
          setIsSwitchingLang(false);
        }
      }
    },
    [activeLang, appendTelemetry, resetReading, styleMode]
  );

  const resumeDebateFromTurn = useCallback(
    (startIndex: number) => {
      const nextIdx = startIndex < turns.length ? startIndex : 0;
      setIsPlaying(true);
      isPlayingRef.current = true;
      void playTurnAt(nextIdx, turns, activeLang, activeBook.id);
    },
    [activeBook.id, activeLang, playTurnAt, turns]
  );

  const processBargeInPayload = useCallback(
    async (payload: {
      text?: string;
      question?: string;
      audioBlob?: Blob;
    }): Promise<BargeInResponse | null> => {
      if (isIngesting || loadingBookId || isSwitchingLang) return null;
      const shouldResumeAfterReply = activeTurnIndex + 1 < turns.length &&
        (wasPlayingBeforeBargeInRef.current || isPlayingRef.current);
      wasPlayingBeforeBargeInRef.current = false;
      stopAllPlayback();
      const bargeGen = playbackGenerationRef.current;
      const bargeBookId = activeBook.id;
      setIsBargingIn(true);
      setLiveHeardTranscript(null);
      setStatusNotice(null);

      try {
        const currentTurnText = payload.question || turns[activeTurnIndex]?.text || "";
        let resolvedTranscript = (payload.text || "").trim();

        if (payload.audioBlob) {
          const prepared = await prepareAudioBlobForSarvam(
            payload.audioBlob,
            payload.audioBlob.type
          );
          const sttForm = new FormData();
          sttForm.append("audio", prepared.blob, prepared.filename);
          sttForm.append("bookId", bargeBookId);
          sttForm.append("language", activeLang);
          sttForm.append("keyterms", JSON.stringify(keyterms.slice(0, 50)));

          const sttData = await fetchJsonSafe<{
            transcript?: string;
            telemetry?: TelemetryEvent;
          }>("/api/barge-in/stt", {
            method: "POST",
            body: sttForm,
          });

          if (
            playbackGenerationRef.current !== bargeGen ||
            activeBookIdRef.current !== bargeBookId
          ) {
            return null;
          }

          if (sttData.telemetry) {
            appendTelemetry([sttData.telemetry]);
          }
          resolvedTranscript = (sttData.transcript || "").trim();
          if (!resolvedTranscript) {
            throw new Error(
              "Could not detect speech in recording — try again or use text input."
            );
          }
          setLiveHeardTranscript(resolvedTranscript);
        }

        const data = await fetchJsonSafe<BargeInResponse>("/api/barge-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: resolvedTranscript,
            bookId: bargeBookId,
            bookTitle: activeBook.title,
            chapterSummary,
            currentTurnText,
            excerptMarkdown: activeBook.excerptMarkdown.slice(0,12000),
            keyterms,
            language: activeLang,
            styleMode,
          }),
        });

        if (
          playbackGenerationRef.current !== bargeGen ||
          activeBookIdRef.current !== bargeBookId
        ) {
          return null;
        }

        setLiveHeardTranscript(null);
        setPrismScores(data.prismScores);
        setPrismLatencyMs(data.prismLatencyMs);
        setPrismDirective(data.routingDirective);
        setPrismFlashKey((k) => k + 1);
        setLastBargeIn(data);

        if (data.telemetry) {
          appendTelemetry(data.telemetry);
        }

        const nextDebateIndex =
          activeTurnIndex + 1 < turns.length ? activeTurnIndex + 1 : 0;

        if (data.audioBase64) {
          const replyAudio = new Audio(
            `data:${data.audioMimeType || "audio/mpeg"};base64,${data.audioBase64}`
          );
          applyAudioSettings(
            replyAudio,
            playbackRateRef.current,
            volumeRef.current,
            isMutedRef.current
          );
          audioRef.current = replyAudio;
          loadedAudioSlotRef.current = null;
          replyAudio.onended = () => {
            if (
              shouldResumeAfterReply &&
              playbackGenerationRef.current === bargeGen
            ) {
              resumeDebateFromTurn(nextDebateIndex);
            }
          };
          replyAudio.onerror = () => {
            if (
              shouldResumeAfterReply &&
              playbackGenerationRef.current === bargeGen
            ) {
              resumeDebateFromTurn(nextDebateIndex);
            }
          };
          void replyAudio.play().catch(() => {
            if (
              shouldResumeAfterReply &&
              playbackGenerationRef.current === bargeGen
            ) {
              resumeDebateFromTurn(nextDebateIndex);
            }
          });
        } else if (
          typeof window !== "undefined" &&
          "speechSynthesis" in window &&
          data.responseMode === "live" && data.hostReply
        ) {
          const u = new SpeechSynthesisUtterance(data.hostReply);
          u.lang = getLanguageConfig(activeLang).restCode;
          u.onend = () => {
            if (
              shouldResumeAfterReply &&
              playbackGenerationRef.current === bargeGen
            ) {
              resumeDebateFromTurn(nextDebateIndex);
            }
          };
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        } else if (shouldResumeAfterReply) {
          resumeDebateFromTurn(nextDebateIndex);
        }

        return data;
      } catch (err) {
        if (playbackGenerationRef.current !== bargeGen) return null;
        setLiveHeardTranscript(null);
        setStatusNotice(
          err instanceof Error ? err.message : "Failed to score barge-in."
        );
        return null;
      } finally {
        setIsBargingIn(false);
      }
    },
    [
      activeBook,
      activeLang,
      activeTurnIndex,
      appendTelemetry,
      chapterSummary,
      isIngesting,
      loadingBookId,
      isSwitchingLang,
      keyterms,
      resumeDebateFromTurn,
      stopAllPlayback,
      styleMode,
      turns,
    ]
  );

  const handleStartVoiceBargeIn = useCallback(async () => {
    if (isIngesting || loadingBookId || isSwitchingLang || isBargingIn) return;
    wasPlayingBeforeBargeInRef.current = isPlayingRef.current;
    stopAllPlayback();
    setStatusNotice(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatusNotice(
        "Microphone unavailable in this browser — use the text input in Studio."
      );
      return;
    }

    try {
      const generation = playbackGenerationRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== playbackGenerationRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const preferredMime = pickSupportedRecorderMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        const rawMime = recorder.mimeType || preferredMime || "audio/webm";
        const baseMime = rawMime.split(";")[0].trim() || "audio/webm";
        const blob = new Blob(mediaChunksRef.current, { type: baseMime });
        setIsInterrupting(false);
        if (blob.size > 0) {
          void processBargeInPayload({ audioBlob: blob });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsInterrupting(true);
    } catch {
      setIsInterrupting(false);
      setStatusNotice(
        "Mic permission denied — use the instant text fallback in Studio!"
      );
    }
  }, [processBargeInPayload, stopAllPlayback, isIngesting, loadingBookId, isSwitchingLang, isBargingIn]);

  const handleStopVoiceBargeIn = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      setIsInterrupting(false);
    }
  }, []);

  const handleUploadFile = useCallback(
    async (file: File) => {
      resetReading();
      const controller = new AbortController();
      bookAbortRef.current = controller;
      setIsIngesting(true);
      setStatusNotice(null);

      try {
        const form = new FormData();
        form.append("file", file);
        form.append("language", activeLang);
        form.append("styleMode", styleMode);

        const data = await fetchJsonSafe<{
          preset?: BookPreset;
          script?: { turns: DebateTurn[]; keyterms: string[]; summary: string; generatedBy?: string };
          telemetry?: TelemetryEvent[];
        }>("/api/ingest", { method: "POST", body: form, signal: controller.signal });
        if (controller.signal.aborted) return;

        if (data.preset) {
          setLibrary(prev => [data.preset!, ...prev.filter(p => p.id !== data.preset!.id)]);
          setActiveLibraryBook(null);
          activeBookIdRef.current = data.preset.id;
          activeChapterIndexRef.current = 0;
          setActiveBook(data.preset);
          setActiveBookMeta({
            coverUrl: null,
            region: "indian",
            accessType: "full_text",
          });
          setChapters([
            {
              id: "ch-1",
              title: data.preset.subtitle,
              content: data.preset.excerptMarkdown,
            },
          ]);
          setActiveChapterIndex(0);
        }
        if (data.script) {
          setPreview(data.script.generatedBy === "fallback");
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
          setActiveTurnIndex(0);
        }
        if (data.telemetry) appendTelemetry(data.telemetry);
        setActiveView("studio");
      } catch (err) {
        if (controller.signal.aborted) return;
        setStatusNotice(
          err instanceof Error ? err.message : "Could not parse uploaded file."
        );
      } finally {
        if (!controller.signal.aborted) setIsIngesting(false);
      }
    },
    [activeLang, appendTelemetry, resetReading, styleMode]
  );

  const handleAddMarginalia = useCallback(
    async (rawText: string) => {
      const data = await fetchJsonSafe<{
        editedText?: string;
        telemetry?: TelemetryEvent;
      }>("/api/marginalia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: rawText,
          language: activeLang,
          keyterms,
        }),
      });
      if (data.telemetry) appendTelemetry([data.telemetry]);

      const note: MarginaliaNote = {
        id: `note-${Date.now()}`,
        bookId: activeBook.id,
        chapterIndex: activeChapterIndex,
        language: activeLang,
        text: data.editedText || rawText,
        rawTranscript: rawText,
        turnIndex: activeTurnIndex,
        createdAt: new Date().toISOString(),
        source: "typed",
      };
      setNotes((prev) => [note, ...prev]);
      setPractice(prev=>recordDay(prev));
    },
    [activeBook.id, activeChapterIndex, activeLang, activeTurnIndex, appendTelemetry, keyterms, setNotes, setPractice]
  );

  const handleAddVoiceMarginalia = useCallback(
    async (audioBlob: Blob) => {
      const prepared = await prepareAudioBlobForSarvam(
        audioBlob,
        audioBlob.type
      );
      const form = new FormData();
      form.append("audio", prepared.blob, prepared.filename);
      form.append("language", activeLang);
      form.append("keyterms", JSON.stringify(keyterms));

      const data = await fetchJsonSafe<{
        editedText?: string;
        rawTranscript?: string;
        telemetry?: TelemetryEvent;
      }>("/api/marginalia", {
        method: "POST",
        body: form,
      });
      if (data.telemetry) appendTelemetry([data.telemetry]);

      const note: MarginaliaNote = {
        id: `note-${Date.now()}`,
        bookId: activeBook.id,
        chapterIndex: activeChapterIndex,
        language: activeLang,
        text: data.editedText || data.rawTranscript || "",
        rawTranscript: data.rawTranscript,
        turnIndex: activeTurnIndex,
        createdAt: new Date().toISOString(),
        source: "dictate",
      };
      setNotes((prev) => [note, ...prev]);
      setPractice(prev=>recordDay(prev));
    },
    [activeBook.id, activeChapterIndex, activeLang, activeTurnIndex, appendTelemetry, keyterms, setNotes, setPractice]
  );

  const handleDownloadDebateAudio = useCallback(async () => {
    if (isDownloadingAudio) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsDownloadingAudio(true);
    setDownloadProgress(null);
    setStatusNotice(null);
    try {
      const latestTurns = await ensurePureScriptBeforePlay();
      await exportDebateAudioWav({
        bookId: activeBook.id,
        bookTitle: activeBook.title,
        language: activeLang,
        turns: latestTurns,
        signal: controller.signal,
        fetchTurnAudio: async (bId, idx, turn, lang) => {
          const res = await fetchTurnAudio(bId, idx, turn, lang);
          if (res.telemetry) {
            appendTelemetry([res.telemetry]);
          }
          return res;
        },
        onProgress: (current, total) => setDownloadProgress({ current, total }),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setStatusNotice(
        err instanceof Error
          ? err.message
          : "Could not bundle full debate audio."
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsDownloadingAudio(false);
        setDownloadProgress(null);
      } else {
        setIsDownloadingAudio(false);
        setDownloadProgress(null);
      }
    }
  }, [
    activeBook.id,
    activeBook.title,
    activeLang,
    appendTelemetry,
    ensurePureScriptBeforePlay,
    fetchTurnAudio,
    isDownloadingAudio,
  ]);

  const handleDownloadDebateTranscript = useCallback(async () => {
    setStatusNotice(null);
    const latestTurns = await ensurePureScriptBeforePlay();
    const langCfg = getLanguageConfig(activeLang);
    exportDebateTranscriptMd({
      bookTitle: activeBook.title,
      bookAuthor: activeBook.author,
      bookSubtitle: chapters[activeChapterIndex]?.title || activeBook.subtitle,
      languageLabel:
        styleMode === "pure_regional" && activeLang !== "en"
          ? `${langCfg.pureLabel} (${langCfg.restCode})`
          : `${langCfg.englishName} (${langCfg.restCode})`,
      turns: latestTurns,
    });
  }, [
    activeBook.author,
    activeBook.subtitle,
    activeBook.title,
    activeChapterIndex,
    activeLang,
    chapters,
    ensurePureScriptBeforePlay,
    styleMode,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (tourOpen || bossFightOpen || desk || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const isInteractive =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (isInteractive) return;

      const isButtonOrLink =
        target?.tagName === "BUTTON" ||
        target?.tagName === "A" ||
        target?.getAttribute("role") === "button" ||
        target?.getAttribute("role") === "tab";

      if (e.code === "Space") {
        if (isButtonOrLink) return;
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        if (target?.getAttribute("role") === "tab") return;
        e.preventDefault();
        handleSeekDelta(-10);
      } else if (e.key === "ArrowRight") {
        if (target?.getAttribute("role") === "tab") return;
        e.preventDefault();
        handleSeekDelta(10);
      } else if (e.key === "[") {
        e.preventDefault();
        handleChangeSpeed(playbackRateRef.current - 0.25);
      } else if (e.key === "]") {
        e.preventDefault();
        handleChangeSpeed(playbackRateRef.current + 0.25);
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        if (isInterrupting) {
          handleStopVoiceBargeIn();
        } else {
          void handleStartVoiceBargeIn();
        }
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setIsMuted((prev) => !prev);
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        marginaliaInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleChangeSpeed,
    handleSeekDelta,
    handleStartVoiceBargeIn,
    handleStopVoiceBargeIn,
    handleTogglePlay,
    bossFightOpen,
    desk,
    isInterrupting,
    tourOpen,
  ]);

  const activeLangConfig = getLanguageConfig(activeLang);
  const currentTurn = turns[activeTurnIndex];
  const activeSpeaker = currentTurn?.speaker || "host_a";
  const activeSpeakerName =
    currentTurn?.speakerName || activeLangConfig.hosts[activeSpeaker].name;

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF6EE] bg-khadi-grain text-[#2B2623]">
      <input
        ref={uploadInputRef}
        type="file"
        accept=".txt,.md,.pdf,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.currentTarget.value = "";
          if (f) void handleUploadFile(f);
        }}
      />

      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-30 border-b border-[#D98A1F]/35 bg-[#FBF6EE]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveView("library");
              setExternalCategoryRequest({ category: "all", nonce: Date.now() });
            }}
            className="flex shrink-0 items-center gap-3 rounded-xl text-left transition hover:opacity-85 focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D98A1F]/40 bg-[#16213E] shadow-xs">
              <LotusBookCrest className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-xl font-bold tracking-tight text-[#16213E]">
                  Katha-Barge
                </h1>
                <span className="hidden items-center gap-1 rounded-full border border-[#D98A1F]/35 bg-[#F3E9D8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#99351F] sm:inline-flex">
                  <Sparkles className="h-2.5 w-2.5" />
                  Sabha Edition
                </span>
              </div>
              <p className="hidden text-[11px] text-[#62564B] md:block">
                10 Indian Languages · Native script · Sarvam AI
              </p>
            </div>
          </button>

          <nav
            className="flex flex-wrap items-center gap-1 rounded-full border border-[#E5D8C5] bg-[#F3E9D8]/80 p-1"
            aria-label="Primary navigation"
          >
            <button
              type="button"
              onClick={() => {
                setActiveView("library");
                setExternalCategoryRequest({ category: "all", nonce: Date.now() });
              }}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "library" &&
                (!externalCategoryRequest ||
                  externalCategoryRequest.category === "all")
                  ? "bg-[#16213E] text-[#FBF6EE] shadow-xs"
                  : "text-[#62564B] hover:text-[#16213E]"
              }`}
            >
              <Library className="h-3.5 w-3.5" />
              <span>Library</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView("library");
                setExternalCategoryRequest({
                  category: "Indian Classics & Folk Tales",
                  nonce: Date.now(),
                });
              }}
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition md:flex ${
                activeView === "library" &&
                externalCategoryRequest?.category ===
                  "Indian Classics & Folk Tales"
                  ? "bg-[#16213E] text-[#FBF6EE] shadow-xs"
                  : "text-[#62564B] hover:text-[#16213E]"
              }`}
            >
              <span>Indian Heritage</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView("library");
                setExternalCategoryRequest({
                  category: "AI, Machine Learning & Tech",
                  nonce: Date.now(),
                });
              }}
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition lg:flex ${
                activeView === "library" &&
                externalCategoryRequest?.category ===
                  "AI, Machine Learning & Tech"
                  ? "bg-[#16213E] text-[#FBF6EE] shadow-xs"
                  : "text-[#62564B] hover:text-[#16213E]"
              }`}
            >
              <span>AI &amp; Tech</span>
            </button>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#62564B] transition hover:text-[#99351F] sm:flex"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Upload Book</span>
            </button>
            <button
              type="button"
              onClick={() => openDashboardWithFirstVisitTour("studio")}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "studio"
                  ? "bg-[#A73B26] text-[#FBF6EE] shadow-xs"
                  : "text-[#62564B] hover:text-[#16213E]"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>Studio</span>
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {/* 10-Language Heritage Switcher Pill */}
            <label className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D98A1F]/40 bg-[#FFFDF9] px-2.5 text-xs font-semibold text-[#16213E] shadow-xs">
              <Globe2 className="h-3.5 w-3.5 text-[#1B6B63]" />
              <span className="sr-only">Switch broadcast language</span>
              <select
                value={activeLang}
                disabled={isSwitchingLang}
                onChange={(e) =>
                  handleSelectLanguage(e.target.value as SupportedLanguageKey)
                }
                className="cursor-pointer bg-transparent pr-1 font-semibold text-[#16213E] focus:outline-none"
                aria-label="10-Language Heritage Switcher"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.key} value={lang.key}>
                    {lang.shortCode} · {lang.nativeName} ({lang.englishName})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => { tourReturnView.current = activeView; setTourOpen(true); }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E5D8C5] bg-[#FFFDF9] px-3 text-xs font-semibold text-[#16213E] transition hover:border-[#C84B31] hover:text-[#99351F] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              <Compass className="h-3.5 w-3.5 text-[#99351F]" />
              <span className="hidden sm:inline">Tour</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-Blocking Accessible Status Banner */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-3 border-b border-[#D98A1F]/40 bg-[#F3E9D8] px-4 py-1.5 text-xs font-medium text-[#16213E]"
        >
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label="Dismiss notice"
            className="rounded-full p-0.5 hover:bg-[#D98A1F]/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* MAIN WORKSPACE WITH RESPONSIVE BOTTOM PADDING FOR SPOTIFY DOCK */}
      <main className="mx-auto w-full max-w-[1520px] flex-1 px-4 py-5 pb-52 sm:pb-36 md:pb-32">
        <section aria-label="Reading desk shortcuts" className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#ddceb8] bg-[#fffdf9] p-3 text-xs text-[#16213E]">
          <div className="mr-auto px-1">
            <h2 className="font-editorial text-lg font-bold">Reading desk</h2>
            <p>{progress.streak} day streak · {progress.count}/{history.practice.goal} days this week</p>
          </div>
          {activeView==="studio" && <button className="min-h-10 rounded-xl border border-[#15594f] px-3 font-semibold text-[#15594f]"
            disabled={history.practice.days.includes(dayKey())} onClick={()=>setPractice(prev=>recordDay(prev))}>
            {history.practice.days.includes(dayKey())?"Read today ✓":"Mark today as read"}</button>}
          {(["Daily recall","Knowledge graph","Cross-book debate","Reading clubs"] as const).map((label,i)=>
            <button key={label} disabled={isInterrupting || isBargingIn || isIngesting || isSwitchingLang}
              className={"min-h-10 rounded-xl px-3 font-semibold transition disabled:opacity-60 "+(i===0?"bg-[#15594F] text-white":"bg-[#f4ecdf] hover:bg-[#eadbc7]")}
              onClick={()=>showDesk(label)}>{label}{i===0 && history.practice.cards.some(c=>c.due<=Date.now())?" · "+history.practice.cards.filter(c=>c.due<=Date.now()).length+" due":""}</button>)}
        </section>
        {history.failed && <p role="alert" className="mb-3 text-sm text-[#862916]">Browser storage unavailable. Changes may only last this session.</p>}
        {activeView === "library" ? (
          <div className="animate-fade-up">
            {history.saved.length > 0 && <section className="mb-4 rounded-2xl border border-[#dbcbaa] bg-[#fffdf9] p-4">
              <h2 className="font-editorial text-lg font-bold text-[#16213E]">Continue reading</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {history.saved.map(entry => {
                  const due = history.reviews[entry.book.id + ":" + entry.chapter];
                  return <button type="button" key={entry.book.id} onClick={() => restore(entry)}
                    className="max-w-full rounded-xl border border-[#C6B896] px-4 py-2 text-left text-sm font-bold text-[#16213E] hover:bg-[#FBF6EE]">
                    <span className="block truncate">{entry.book.title}</span>
                    <span className="text-xs font-normal text-[#15594F]">Chapter {entry.chapter + 1} · Turn {entry.turn + 1} · {entry.language.toUpperCase()}
                      {due && (due <= Date.now() ? " · Review due" : " · Review " + new Date(due).toLocaleDateString())}</span>
                  </button>;
                })}
              </div>
            </section>}
            <LibraryExplorer
              activeBookId={activeBook.id}
              loadingBookId={loadingBookId}
              isIngesting={isIngesting}
              externalCategoryRequest={externalCategoryRequest}
              onSelectBook={(book) => handleLoadLibraryBook(book, 0)}
              onUploadFile={handleUploadFile}
              onQuickListenFlagship={handleQuickListenFlagship}
            />
          </div>
        ) : (
          <div className="animate-fade-up grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* LEFT RAIL (Desktop 3 cols; below Center Stage on mobile) */}
            <div className="order-2 lg:order-1 lg:col-span-3">
              <PresetSelector
                presets={library}
                activeBookId={activeBook.id}
                bossFightProgress={prismScores ? prismScores.ready_for_boss_fight * 100 : null}
                onSelectPreset={preset => {
                  const recent = history.saved.find(entry => entry.book.id === preset.id);
                  if (recent) restore(recent);
                  else void handleSelectPreset(preset);
                }}
                onUploadFile={handleUploadFile}
                onTriggerBossFight={() => {stopAllPlayback();setBossFightOpen(true);}}
                isIngesting={isIngesting}
              />
            </div>

            {/* CENTER STAGE (Desktop 6 cols; primary on mobile) */}
            <div className="order-1 flex flex-col gap-3.5 lg:order-2 lg:col-span-6">
              <LanguageSwitcher
                activeLanguage={activeLang}
                isSwitching={isSwitchingLang}
                onSelect={handleSelectLanguage}
              />

              <DebateStage
                key={"stage:" + chapterKey}
                source={activeBook.excerptMarkdown.slice(0,12000)}
                sourceLabel={sourceLabel}
                preview={preview}
                bookTitle={activeBook.title}
                bookSubtitle={activeBook.subtitle}
                accessType={activeBookMeta.accessType}
                chapters={chapters}
                activeChapterIndex={activeChapterIndex}
                language={activeLang}
                styleMode={styleMode}
                turns={turns}
                keyterms={keyterms}
                activeTurnIndex={activeTurnIndex}
                isPlaying={isPlaying}
                isInterrupting={isInterrupting}
                isSwitchingLang={isSwitchingLang}
                isDownloadingAudio={isDownloadingAudio}
                downloadProgress={downloadProgress}
                liveHeardTranscript={liveHeardTranscript}
                lastBargeIn={lastBargeIn}
                onSelectTurn={(idx) => {
                  setActiveTurnIndex(idx);
                  if (isPlaying) {
                    void playTurnAt(idx, turns, activeLang, activeBook.id);
                  }
                }}
                onSelectChapter={(chIdx) => {
                  if (activeLibraryBook) {
                    void handleLoadLibraryBook(activeLibraryBook, chIdx);
                  }
                }}
                onResumeDebate={() => {
                  const nextIdx =
                    activeTurnIndex + 1 < turns.length ? activeTurnIndex + 1 : 0;
                  resumeDebateFromTurn(nextIdx);
                }}
                onRequestUpload={() => uploadInputRef.current?.click()}
                onDownloadAudio={() => void handleDownloadDebateAudio()}
                onDownloadTranscript={() => void handleDownloadDebateTranscript()}
              />

              <BargeInControls
                key={"controls:" + chapterKey}
                isBargingIn={isBargingIn}
                isInterrupting={isInterrupting}
                sampleBargeIns={activeBook.sampleBargeIns}
                onSubmitTextBargeIn={async (text) => {
                  await processBargeInPayload({ text });
                }}
                onStartVoiceBargeIn={() => void handleStartVoiceBargeIn()}
                onStopVoiceBargeIn={handleStopVoiceBargeIn}
              />
              <ExplainItBack key={"recall:" + chapterKey + ":" + activeLang} book={activeBook} language={activeLang}
                due={history.reviews[chapterKey]} onStart={stopAllPlayback}
                onReview={(question,reference) => {
                  const next = schedule(memoryCard(activeBook,activeChapterIndex,"recall",question,reference),true);
                  setPractice(prev=>recordDay(putCard(prev,next)));
                  setReviews(prev => ({ ...prev, [chapterKey]: next.due }));
                }} />
            </div>

            {/* RIGHT RAIL (Desktop 3 cols) */}
            <div className="order-3 flex flex-col gap-4 lg:col-span-3">
              <PrismRetentionHUD
                scores={prismScores}
                latencyMs={prismLatencyMs}
                directive={prismDirective}
                flashKey={prismFlashKey}
              />

              <MarginaliaDrawer
                onCard={note=>showDesk("Daily recall",memoryCard(activeBook,activeChapterIndex,note.id,
                  "What did I take away from turn " + ((note.turnIndex ?? 0)+1) + "?",note.text))}
                key={chapterKey}
                notes={history.notes.filter(note => note.bookId === activeBook.id && note.chapterIndex === activeChapterIndex)}
                bookTitle={activeBook.title + " · Chapter " + (activeChapterIndex + 1)}
                inputRef={marginaliaInputRef}
                onAddNote={handleAddMarginalia}
                onAddVoiceNote={handleAddVoiceMarginalia}
              />
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-[#51483D]">
          {history.paused ? <>
            Saving paused for this session.
            <button className="min-h-9 font-semibold underline" onClick={history.resume}>Resume saving</button>
          </> : <>
            This browser saves your last five excerpts, including uploads, plus progress, memory cards, reading days and notes.
            <button type="button" className="min-h-9 font-semibold underline" onClick={() => {
              if (window.confirm("Delete saved readings, notes, goals, activity and cards from this browser?")) history.clear();
            }}>Clear reading history</button>
          </>}
        </div>
      </main>

      <TelemetryHudDrawer
        open={telemetryDrawerOpen}
        onClose={() => setTelemetryDrawerOpen(false)}
        scores={prismScores}
        latencyMs={prismLatencyMs}
        directive={prismDirective}
        flashKey={prismFlashKey}
        events={telemetry}
      />

      <SpotifyBottomDock
        bookTitle={activeBook.title}
        bookAuthor={activeBook.author}
        bookCoverUrl={activeBookMeta.coverUrl}
        bookCategory={activeBook.category}
        bookRegion={activeBookMeta.region}
        chapterLabel={chapters[activeChapterIndex]?.title || activeBook.subtitle}
        activeTurnIndex={activeTurnIndex}
        totalTurns={turns.length}
        activeSpeaker={activeSpeaker}
        activeSpeakerName={activeSpeakerName}
        language={activeLang}
        styleMode={styleMode}
        isPlaying={isPlaying}
        isLoadingAudio={isLoadingAudio}
        isBargingIn={isBargingIn}
        isInterrupting={isInterrupting}
        audioRef={audioRef}
        durationHintSec={currentTurn?.durationHintSec ?? 8}
        playbackRate={playbackRate}
        volume={volume}
        isMuted={isMuted}
        prismLatencyMs={prismLatencyMs}
        telemetryOpen={telemetryDrawerOpen}
        telemetryCount={telemetry.length}
        isDownloadingAudio={isDownloadingAudio}
        downloadProgress={downloadProgress}
        onDownloadAudio={() => void handleDownloadDebateAudio()}
        onDownloadTranscript={() => void handleDownloadDebateTranscript()}
        onTogglePlay={() => void handleTogglePlay()}
        onPrevTurn={() => {
          const prevIdx = Math.max(0, activeTurnIndex - 1);
          setActiveTurnIndex(prevIdx);
          if (isPlaying) void playTurnAt(prevIdx, turns, activeLang, activeBook.id);
        }}
        onNextTurn={() => {
          const nextIdx = Math.min(turns.length - 1, activeTurnIndex + 1);
          setActiveTurnIndex(nextIdx);
          if (isPlaying) void playTurnAt(nextIdx, turns, activeLang, activeBook.id);
        }}
        onSeekDelta={handleSeekDelta}
        onSeekTo={handleSeekTo}
        onChangeSpeed={handleChangeSpeed}
        onChangeVolume={(v) => {
          setVolume(v);
          if (v > 0 && isMuted) setIsMuted(false);
        }}
        onToggleMute={() => setIsMuted((m) => !m)}
        onToggleStyleMode={handleToggleStyleMode}
        onStartVoiceBargeIn={() => void handleStartVoiceBargeIn()}
        onStopVoiceBargeIn={handleStopVoiceBargeIn}
        onToggleTelemetry={() => setTelemetryDrawerOpen((o) => !o)}
        onOpenStudio={() => setActiveView("studio")}
      />

      {desk && <ReadingDesk initial={desk} history={history} position={position} close={()=>setDesk(undefined)}
        openBook={entry=>{setDesk(undefined);restore(entry);}}
        openGuide={book=>{setDesk(undefined);void handleSelectPreset(book);}} />}
      {bossFightOpen && <BossFightModal preset={activeBook} chapter={activeChapterIndex} language={activeLang}
        onClose={() => setBossFightOpen(false)}
        onRate={(card,known)=>setPractice(prev=>recordDay(putCard(prev,schedule(card,known))))} />}

      <GuidedTourModal
        open={tourOpen}
        onClose={handleCloseTour}
        onNavigateView={setActiveView}
      />
    </div>
  );
}
