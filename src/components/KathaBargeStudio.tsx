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
import { useCallback, useEffect, useRef, useState } from "react";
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

const BossFightModal = dynamic(
  () => import("@/components/BossFightModal").then((m) => m.BossFightModal),
  { ssr: false }
);

const TelemetryHudDrawer = dynamic(
  () =>
    import("@/components/TelemetryHudDrawer").then((m) => m.TelemetryHudDrawer),
  { ssr: false }
);

const INITIAL_PRISM: PrismScores = {
  surface_recall: 0.32,
  deep_synthesis: 0.18,
  core_misconception: 0.08,
  ready_for_boss_fight: 0.2,
};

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

  const [prismScores, setPrismScores] = useState<PrismScores>(INITIAL_PRISM);
  const [prismLatencyMs, setPrismLatencyMs] = useState<number | null>(null);
  const [prismDirective, setPrismDirective] =
    useState<PrismRoutingDirective | null>(null);
  const [prismFlashKey, setPrismFlashKey] = useState(0);

  const [lastBargeIn, setLastBargeIn] = useState<BargeInResponse | null>(null);
  const [liveHeardTranscript, setLiveHeardTranscript] = useState<string | null>(
    null
  );
  const [notes, setNotes] = useState<MarginaliaNote[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryEvent[]>([]);
  const [telemetryDrawerOpen, setTelemetryDrawerOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [bossFightOpen, setBossFightOpen] = useState(false);

  const openDashboardWithFirstVisitTour = useCallback(
    (targetView: "library" | "studio") => {
      setActiveView(targetView);
      try {
        if (!window.localStorage.getItem(TOUR_SEEN_KEY)) {
          setTourOpen(true);
        }
      } catch {}
    },
    []
  );

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_SEEN_KEY, "1");
    } catch {}
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const marginaliaInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const isPlayingRef = useRef(false);
  const playbackGenerationRef = useRef(0);
  const wasPlayingBeforeBargeInRef = useRef(false);
  const playbackRateRef = useRef(1.0);
  const volumeRef = useRef(0.9);
  const isMutedRef = useRef(false);

  const langAbortRef = useRef<AbortController | null>(null);
  const bookAbortRef = useRef<AbortController | null>(null);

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

  const stopAllPlayback = useCallback(() => {
    playbackGenerationRef.current += 1;
    setIsPlaying(false);
    isPlayingRef.current = false;
    disposeCurrentAudio();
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
      const slotKey = `${bookId}:${lang}:${turnIndex}:${turn.text.slice(0, 32)}`;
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
        setActiveTurnIndex(0);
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

          audio.onended = () => {
            if (!isPlayingRef.current || playbackGenerationRef.current !== gen) {
              return;
            }
            if (index + 1 < currentTurns.length) {
              void playTurnAt(index + 1, currentTurns, lang, resolvedBookId);
            } else {
              stopAllPlayback();
            }
          };

          audio.onerror = () => {
            if (playbackGenerationRef.current !== gen) return;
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
      const cacheKey = `${activeBook.id}:${activeLang}:${styleMode}`;
      const cached = clientScriptCacheRef.current.get(cacheKey);
      if (cached) {
        setTurns(cached.turns);
        return cached.turns;
      }
      try {
        setIsSwitchingLang(true);
        const data = await fetchJsonSafe<{
          script?: { turns: DebateTurn[]; keyterms: string[]; summary: string };
          telemetry?: TelemetryEvent[];
        }>("/api/debate/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId: activeBook.id,
            title: activeBook.title,
            author: activeBook.author,
            excerptMarkdown: activeBook.excerptMarkdown,
            language: activeLang,
            styleMode,
          }),
        });
        if (data.telemetry) appendTelemetry(data.telemetry);
        if (data.script?.turns) {
          setTurns(data.script.turns);
          clientScriptCacheRef.current.set(cacheKey, {
            turns: data.script.turns,
            keyterms: data.script.keyterms,
            summary: data.script.summary,
          });
          return data.script.turns;
        }
      } catch {
        // continue with base turns if adaptation fails
      } finally {
        setIsSwitchingLang(false);
      }
    }
    return turns;
  }, [activeBook, activeLang, appendTelemetry, styleMode, turns]);

  const handleTogglePlay = useCallback(async () => {
    if (isPlaying) {
      stopAllPlayback();
    } else {
      setIsLoadingAudio(true);
      const latestTurns = await ensurePureScriptBeforePlay();
      setIsPlaying(true);
      isPlayingRef.current = true;
      void playTurnAt(activeTurnIndex, latestTurns, activeLang, activeBook.id);
    }
  }, [
    activeBook.id,
    activeLang,
    activeTurnIndex,
    ensurePureScriptBeforePlay,
    isPlaying,
    playTurnAt,
    stopAllPlayback,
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
      targetBook: BookPreset = activeBook
    ): Promise<DebateTurn[]> => {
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
        const scriptCacheKey = `${targetBook.id}:${newLang}:${newStyle}`;
        const cachedScript = clientScriptCacheRef.current.get(scriptCacheKey);
        if (cachedScript) {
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
          if (wasPlaying && cachedScript.turns.length > 0) {
            const targetIdx = Math.min(
              activeTurnIndex,
              cachedScript.turns.length - 1
            );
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

        if (controller.signal.aborted) return targetBook.baseScript;

        if (data.script) {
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
          const targetIdx = Math.min(
            activeTurnIndex,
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
          return targetBook.baseScript;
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
      return targetBook.baseScript;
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

  const handleSelectPreset = useCallback(
    async (preset: BookPreset): Promise<DebateTurn[]> => {
      stopAllPlayback();
      setActiveBook(preset);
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
      setActiveLibraryBook(null);
      setLastBargeIn(null);
      setActiveTurnIndex(0);
      setPrismScores(INITIAL_PRISM);
      setPrismDirective(null);
      setPrismLatencyMs(null);
      setActiveView("studio");

      if (activeLang === "hi" && styleMode === "codemix") {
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

      return await regenerateForLanguageAndStyle(activeLang, styleMode, preset);
    },
    [activeLang, regenerateForLanguageAndStyle, stopAllPlayback, styleMode]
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
    void handleSelectPreset(flagship).then((freshTurns) => {
      if (freshTurns.length > 0) {
        setIsPlaying(true);
        isPlayingRef.current = true;
        setActiveTurnIndex(0);
        void playTurnAt(0, freshTurns, activeLang, flagship.id);
      }
    });
  }, [activeBook.id, activeLang, handleSelectPreset, handleTogglePlay, playTurnAt]);

  const handleLoadLibraryBook = useCallback(
    async (book: LibraryBook, chapterIdx = 0) => {
      bookAbortRef.current?.abort();
      const controller = new AbortController();
      bookAbortRef.current = controller;

      stopAllPlayback();
      setLoadingBookId(book.id);
      setStatusNotice(null);

      // Optimistically switch into Studio view with book header while debate loads
      setActiveLibraryBook(book);
      setActiveBookMeta({
        coverUrl: book.coverUrl,
        region: book.region,
        accessType: book.accessType,
      });
      setIsSwitchingLang(true);
      setActiveView("studio");

      try {
        const data = await fetchJsonSafe<{
          preset?: BookPreset;
          book?: LibraryBook;
          chapters?: BookChapter[];
          activeChapterIndex?: number;
          script?: { turns: DebateTurn[]; keyterms: string[]; summary: string };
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
        }
        setActiveLibraryBook(data.book || book);
        setActiveBookMeta({
          coverUrl: book.coverUrl,
          region: book.region,
          accessType: data.book?.accessType || book.accessType,
        });
        setChapters(data.chapters || []);
        setActiveChapterIndex(data.activeChapterIndex ?? 0);
        if (data.script) {
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
        }
        setActiveTurnIndex(0);
        setLastBargeIn(null);
        setPrismScores(INITIAL_PRISM);
        setPrismDirective(null);
        setPrismLatencyMs(null);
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
    [activeLang, appendTelemetry, stopAllPlayback, styleMode]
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
      audioBlob?: Blob;
    }): Promise<BargeInResponse | null> => {
      const shouldResumeAfterReply =
        wasPlayingBeforeBargeInRef.current || isPlayingRef.current;
      wasPlayingBeforeBargeInRef.current = false;
      stopAllPlayback();
      setIsBargingIn(true);
      setLiveHeardTranscript(null);
      setStatusNotice(null);

      try {
        const currentTurnText = turns[activeTurnIndex]?.text || "";
        let resolvedTranscript = (payload.text || "").trim();

        if (payload.audioBlob) {
          const prepared = await prepareAudioBlobForSarvam(
            payload.audioBlob,
            payload.audioBlob.type
          );
          const sttForm = new FormData();
          sttForm.append("audio", prepared.blob, prepared.filename);
          sttForm.append("bookId", activeBook.id);
          sttForm.append("language", activeLang);
          sttForm.append("keyterms", JSON.stringify(keyterms.slice(0, 50)));

          const sttData = await fetchJsonSafe<{
            transcript?: string;
            telemetry?: TelemetryEvent;
          }>("/api/barge-in/stt", {
            method: "POST",
            body: sttForm,
          });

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
            bookId: activeBook.id,
            bookTitle: activeBook.title,
            chapterSummary,
            currentTurnText,
            excerptMarkdown: activeBook.excerptMarkdown,
            keyterms,
            language: activeLang,
            styleMode,
          }),
        });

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
          replyAudio.onended = () => {
            if (shouldResumeAfterReply) {
              resumeDebateFromTurn(nextDebateIndex);
            }
          };
          void replyAudio.play().catch(() => {});
        } else if (
          typeof window !== "undefined" &&
          "speechSynthesis" in window &&
          data.hostReply
        ) {
          const u = new SpeechSynthesisUtterance(data.hostReply);
          u.lang = getLanguageConfig(activeLang).restCode;
          u.onend = () => {
            if (shouldResumeAfterReply) {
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
      keyterms,
      resumeDebateFromTurn,
      stopAllPlayback,
      styleMode,
      turns,
    ]
  );

  const handleStartVoiceBargeIn = useCallback(async () => {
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
  }, [processBargeInPayload, stopAllPlayback]);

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
      stopAllPlayback();
      setIsIngesting(true);
      setStatusNotice(null);

      try {
        const form = new FormData();
        form.append("file", file);
        form.append("language", activeLang);
        form.append("styleMode", styleMode);

        const data = await fetchJsonSafe<{
          preset?: BookPreset;
          script?: { turns: DebateTurn[]; keyterms: string[]; summary: string };
          telemetry?: TelemetryEvent[];
        }>("/api/ingest", { method: "POST", body: form });

        if (data.preset) {
          setLibrary((prev) => [data.preset!, ...prev]);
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
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
          setActiveTurnIndex(0);
        }
        if (data.telemetry) appendTelemetry(data.telemetry);
        setActiveView("studio");
      } catch (err) {
        setStatusNotice(
          err instanceof Error ? err.message : "Could not parse uploaded file."
        );
      } finally {
        setIsIngesting(false);
      }
    },
    [activeLang, appendTelemetry, stopAllPlayback, styleMode]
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
        language: activeLang,
        text: data.editedText || rawText,
        rawTranscript: rawText,
        turnIndex: activeTurnIndex,
        createdAt: new Date().toISOString(),
        source: "typed",
      };
      setNotes((prev) => [note, ...prev]);
    },
    [activeBook.id, activeLang, activeTurnIndex, appendTelemetry, keyterms]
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
        language: activeLang,
        text: data.editedText || "Voice marginalia captured.",
        rawTranscript: data.rawTranscript,
        turnIndex: activeTurnIndex,
        createdAt: new Date().toISOString(),
        source: "dictate",
      };
      setNotes((prev) => [note, ...prev]);
    },
    [activeBook.id, activeLang, activeTurnIndex, appendTelemetry, keyterms]
  );

  const handleDownloadDebateAudio = useCallback(async () => {
    if (isDownloadingAudio) return;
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
      setStatusNotice(
        err instanceof Error
          ? err.message
          : "Could not bundle full debate audio."
      );
    } finally {
      setIsDownloadingAudio(false);
      setDownloadProgress(null);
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
    isInterrupting,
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
                <span className="hidden items-center gap-1 rounded-full border border-[#D98A1F]/35 bg-[#F3E9D8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C84B31] sm:inline-flex">
                  <Sparkles className="h-2.5 w-2.5" />
                  Sabha Edition
                </span>
              </div>
              <p className="hidden text-[11px] text-[#62564B] md:block">
                10 Indian Languages · 90%+ Pure Regional · Sarvam AI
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
              className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#62564B] transition hover:text-[#C84B31] sm:flex"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Upload Book</span>
            </button>
            <button
              type="button"
              onClick={() => openDashboardWithFirstVisitTour("studio")}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "studio"
                  ? "bg-[#C84B31] text-[#FBF6EE] shadow-xs"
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
              onClick={() => setTourOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E5D8C5] bg-[#FFFDF9] px-3 text-xs font-semibold text-[#16213E] transition hover:border-[#C84B31] hover:text-[#C84B31] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
            >
              <Compass className="h-3.5 w-3.5 text-[#C84B31]" />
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
      <main className="mx-auto w-full max-w-[1520px] flex-1 px-4 py-5 pb-40 sm:pb-36 md:pb-32">
        {activeView === "library" ? (
          <div className="animate-fade-up">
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
                bossFightProgress={prismScores.ready_for_boss_fight * 100}
                onSelectPreset={(preset) => void handleSelectPreset(preset)}
                onUploadFile={handleUploadFile}
                onTriggerBossFight={() => setBossFightOpen(true)}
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
                isBargingIn={isBargingIn}
                isInterrupting={isInterrupting}
                sampleBargeIns={activeBook.sampleBargeIns}
                onSubmitTextBargeIn={async (text) => {
                  await processBargeInPayload({ text });
                }}
                onStartVoiceBargeIn={() => void handleStartVoiceBargeIn()}
                onStopVoiceBargeIn={handleStopVoiceBargeIn}
              />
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
                notes={notes}
                bookTitle={activeBook.title}
                inputRef={marginaliaInputRef}
                onAddNote={handleAddMarginalia}
                onAddVoiceNote={handleAddVoiceMarginalia}
              />
            </div>
          </div>
        )}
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

      <BossFightModal
        open={bossFightOpen}
        preset={activeBook}
        onClose={() => setBossFightOpen(false)}
        onSubmitAnswer={(ans) => processBargeInPayload({ text: ans })}
      />

      <GuidedTourModal
        open={tourOpen}
        onClose={handleCloseTour}
        onNavigateView={(v) => setActiveView(v)}
      />
    </div>
  );
}
