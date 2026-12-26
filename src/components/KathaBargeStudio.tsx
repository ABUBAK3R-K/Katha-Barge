"use client";

import { Headphones, Radio, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BargeInControls } from "@/components/BargeInControls";
import { BossFightModal } from "@/components/BossFightModal";
import { DebateStage } from "@/components/DebateStage";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MarginaliaDrawer } from "@/components/MarginaliaDrawer";
import { PresetSelector } from "@/components/PresetSelector";
import { PrismRetentionHUD } from "@/components/PrismRetentionHUD";
import { TelemetryStrip } from "@/components/TelemetryStrip";
import { BOOK_PRESETS } from "@/data/presets";
import { getLanguageConfig } from "@/lib/languages";
import type {
  BargeInResponse,
  BookPreset,
  DebateTurn,
  MarginaliaNote,
  PrismRoutingDirective,
  PrismScores,
  SupportedLanguageKey,
  TelemetryEvent,
} from "@/lib/types";

const INITIAL_PRISM: PrismScores = {
  surface_recall: 0.32,
  deep_synthesis: 0.18,
  core_misconception: 0.08,
  ready_for_boss_fight: 0.2,
};

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("application/json")) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function KathaBargeStudio() {
  const [library, setLibrary] = useState<BookPreset[]>(BOOK_PRESETS);
  const [activeBook, setActiveBook] = useState<BookPreset>(BOOK_PRESETS[0]);
  const [activeLang, setActiveLang] = useState<SupportedLanguageKey>("hi");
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
  const [playbackRate, setPlaybackRate] = useState(1.0);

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
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [bossFightOpen, setBossFightOpen] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const marginaliaInputRef = useRef<HTMLInputElement | null>(null);
  const isPlayingRef = useRef(false);
  const playbackGenerationRef = useRef(0);
  const wasPlayingBeforeBargeInRef = useRef(false);
  const clientTtsCacheRef = useRef<
    Map<string, { audioBase64: string; mimeType: string; speakerId: string }>
  >(new Map());
  const clientScriptCacheRef = useRef<
    Map<
      string,
      { turns: DebateTurn[]; keyterms: string[]; summary: string }
    >
  >(new Map());

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const appendTelemetry = useCallback((events: TelemetryEvent[]) => {
    if (!events || events.length === 0) return;
    setTelemetry((prev) => [...prev.slice(-40), ...events]);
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

      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: turn.text,
          speaker: turn.speaker,
          language: lang,
          presetId: bookId,
          turnIndex,
        }),
      });
      const data = await res.json();
      if (data?.audioBase64) {
        clientTtsCacheRef.current.set(slotKey, {
          audioBase64: data.audioBase64,
          mimeType: data.mimeType || "audio/mpeg",
          speakerId: data.speakerId || "",
        });
      }
      return {
        audioBase64: data?.audioBase64 ?? null,
        mimeType: data?.mimeType || "audio/mpeg",
        speakerId: data?.speakerId,
        telemetry: data?.telemetry,
      };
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

        // Prefetch the next turn silently while current turn plays for gapless host handoff
        if (index + 1 < currentTurns.length) {
          void fetchTurnAudio(
            resolvedBookId,
            index + 1,
            currentTurns[index + 1],
            lang
          ).catch(() => {});
        }

        if (data.audioBase64) {
          const audio = new Audio(
            `data:${data.mimeType || "audio/mpeg"};base64,${data.audioBase64}`
          );
          audio.playbackRate = playbackRate;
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
          } catch (playErr) {
            // Expected when user pauses, switches book/turn, or barges in while play() is pending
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
          // Graceful local UI preview fallback when SARVAM_API_KEY is not set
          const langCode = getLanguageConfig(lang).restCode;
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            const utterance = new SpeechSynthesisUtterance(turn.text);
            utterance.lang = langCode;
            utterance.rate = playbackRate;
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
              ((turn.durationHintSec ?? 7) * 1000) / playbackRate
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
        console.warn("Playback error:", err);
        setStatusNotice("Audio playback paused — click Play to resume.");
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
      playbackRate,
      stopAllPlayback,
    ]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      stopAllPlayback();
    } else {
      setIsPlaying(true);
      isPlayingRef.current = true;
      void playTurnAt(activeTurnIndex, turns, activeLang, activeBook.id);
    }
  }, [
    activeBook.id,
    activeLang,
    activeTurnIndex,
    isPlaying,
    playTurnAt,
    stopAllPlayback,
    turns,
  ]);

  const handleSelectLanguage = useCallback(
    async (newLang: SupportedLanguageKey) => {
      if (newLang === activeLang) return;
      const wasPlaying = isPlayingRef.current;
      stopAllPlayback();
      setActiveLang(newLang);
      setIsSwitchingLang(true);
      setStatusNotice(null);

      try {
        const scriptCacheKey = `${activeBook.id}:${newLang}`;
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
              activeBook.id
            );
          }
          return;
        }

        const res = await fetch("/api/debate/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId: activeBook.id,
            title: activeBook.title,
            author: activeBook.author,
            excerptMarkdown: activeBook.excerptMarkdown,
            language: newLang,
          }),
        });
        const data = await res.json();
        if (data?.script) {
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
          if (
            data.script.generatedBy === "mayura:v1" ||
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
              activeBook.id
            );
          }
        }
        if (data?.telemetry) {
          appendTelemetry(data.telemetry);
        }
      } catch (err) {
        console.error("Language switch error:", err);
        setStatusNotice("Could not switch language via Mayura — check network.");
      } finally {
        setIsSwitchingLang(false);
      }
    },
    [
      activeBook,
      activeLang,
      activeTurnIndex,
      appendTelemetry,
      playTurnAt,
      stopAllPlayback,
    ]
  );

  const handleSelectPreset = useCallback(
    async (preset: BookPreset) => {
      stopAllPlayback();
      setActiveBook(preset);
      setLastBargeIn(null);
      setActiveTurnIndex(0);
      setPrismScores(INITIAL_PRISM);
      setPrismDirective(null);
      setPrismLatencyMs(null);

      if (activeLang === "hi") {
        const langConfig = getLanguageConfig("hi");
        setTurns(
          preset.baseScript.map((t) => ({
            ...t,
            speakerName: langConfig.hosts[t.speaker].name,
          }))
        );
        setKeyterms(preset.keyterms);
        setChapterSummary(preset.summary);
        return;
      }

      setIsSwitchingLang(true);
      try {
        const res = await fetch("/api/debate/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId: preset.id,
            title: preset.title,
            author: preset.author,
            excerptMarkdown: preset.excerptMarkdown,
            language: activeLang,
          }),
        });
        const data = await res.json();
        if (data?.script) {
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
        }
        if (data?.telemetry) appendTelemetry(data.telemetry);
      } finally {
        setIsSwitchingLang(false);
      }
    },
    [activeLang, appendTelemetry, stopAllPlayback]
  );

  const resumeDebateFromTurn = useCallback(
    (startIndex: number) => {
      const nextIdx =
        startIndex < turns.length ? startIndex : 0;
      setIsPlaying(true);
      isPlayingRef.current = true;
      void playTurnAt(nextIdx, turns, activeLang, activeBook.id);
    },
    [activeBook.id, activeLang, playTurnAt, turns]
  );

  const processBargeInPayload = useCallback(
    async (payload: { text?: string; audioBlob?: Blob }): Promise<BargeInResponse | null> => {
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

        // Step 1: If voice audio was recorded, call /api/barge-in/stt (saaras:v4)
        // with mode="codemix" and 30-50 chapter keyterms, then surface transcript immediately.
        if (payload.audioBlob) {
          const sttForm = new FormData();
          sttForm.append("audio", payload.audioBlob, "barge-in.webm");
          sttForm.append("bookId", activeBook.id);
          sttForm.append("language", activeLang);
          sttForm.append("keyterms", JSON.stringify(keyterms.slice(0, 50)));

          const sttRes = await fetch("/api/barge-in/stt", {
            method: "POST",
            body: sttForm,
          });
          const sttData = await parseJsonSafe<{
            transcript?: string;
            telemetry?: TelemetryEvent;
            error?: string;
          }>(sttRes);

          if (!sttRes.ok || !sttData) {
            throw new Error(
              sttData?.error || `Saaras V4 STT failed (HTTP ${sttRes.status})`
            );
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

        // Step 2: Run sarvam-prism + sarvam-105b-conversations in parallel + bulbul:v4-flash
        const res = await fetch("/api/barge-in", {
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
          }),
        });

        const data = await parseJsonSafe<BargeInResponse & { error?: string }>(res);
        if (!res.ok || !data) {
          throw new Error(
            data?.error || `Barge-in request failed (HTTP ${res.status})`
          );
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
          replyAudio.playbackRate = playbackRate;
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
        console.error("Barge-in error:", err);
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
      playbackRate,
      resumeDebateFromTurn,
      stopAllPlayback,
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
        "Microphone unavailable in this browser — use the text input below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(mediaChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        setIsInterrupting(false);
        if (blob.size > 0) {
          void processBargeInPayload({ audioBlob: blob });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsInterrupting(true);
    } catch {
      setIsInterrupting(false);
      setStatusNotice(
        "Mic permission denied — use the instant text fallback below!"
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

        const res = await fetch("/api/ingest", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Ingestion failed");

        if (data?.preset) {
          setLibrary((prev) => [data.preset, ...prev]);
          setActiveBook(data.preset);
        }
        if (data?.script) {
          setTurns(data.script.turns);
          setKeyterms(data.script.keyterms);
          setChapterSummary(data.script.summary);
          setActiveTurnIndex(0);
        }
        if (data?.telemetry) appendTelemetry(data.telemetry);
      } catch (err) {
        setStatusNotice(
          err instanceof Error ? err.message : "Could not parse uploaded file."
        );
      } finally {
        setIsIngesting(false);
      }
    },
    [activeLang, appendTelemetry, stopAllPlayback]
  );

  const handleAddMarginalia = useCallback(
    async (rawText: string) => {
      const res = await fetch("/api/marginalia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: rawText,
          language: activeLang,
          keyterms,
        }),
      });
      const data = await res.json();
      if (data?.telemetry) appendTelemetry([data.telemetry]);

      const note: MarginaliaNote = {
        id: `note-${Date.now()}`,
        bookId: activeBook.id,
        language: activeLang,
        text: data?.editedText || rawText,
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
      const form = new FormData();
      form.append("audio", audioBlob, "marginalia.webm");
      form.append("language", activeLang);
      form.append("keyterms", JSON.stringify(keyterms));

      const res = await fetch("/api/marginalia", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (data?.telemetry) appendTelemetry([data.telemetry]);

      const note: MarginaliaNote = {
        id: `note-${Date.now()}`,
        bookId: activeBook.id,
        language: activeLang,
        text: data?.editedText || "Voice marginalia captured.",
        rawTranscript: data?.rawTranscript,
        turnIndex: activeTurnIndex,
        createdAt: new Date().toISOString(),
        source: "dictate",
      };
      setNotes((prev) => [note, ...prev]);
    },
    [activeBook.id, activeLang, activeTurnIndex, appendTelemetry, keyterms]
  );

  // Studio keyboard shortcuts: Space = Play/Pause, B = Barge In, M = Focus Marginalia
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (isTyping) return;

      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        if (isInterrupting) {
          handleStopVoiceBargeIn();
        } else {
          void handleStartVoiceBargeIn();
        }
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        marginaliaInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleStartVoiceBargeIn,
    handleStopVoiceBargeIn,
    handleTogglePlay,
    isInterrupting,
  ]);

  const activeLangConfig = getLanguageConfig(activeLang);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5] text-[#141413]">
      {/* TOP BAR: Logo + Active Language Badge */}
      <header className="sticky top-0 z-30 border-b border-[#E4DDD0] bg-[#FAF8F5]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex shrink-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#141413] text-[#FAF8F5] shadow-xs">
              <Headphones className="h-4.5 w-4.5 text-[#E85D04]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-editorial text-lg font-bold tracking-tight text-[#141413]">
                  Katha-Barge
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E85D04]/30 bg-[#E85D04]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E85D04]">
                  <Radio className="h-2.5 w-2.5" />
                  Studio
                </span>
              </div>
              <p className="hidden text-[11px] text-[#625F58] sm:block">
                10-Language Book Debate · Sarvam Year-End Hackathon
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono-telemetry flex items-center gap-1.5 rounded-full border border-[#E4DDD0] bg-white px-3 py-1 text-[11px] text-[#141413]">
              <Sparkles className="h-3 w-3 text-[#10B981]" />
              <span>{activeLangConfig.nativeName}</span>
              <span className="text-[#625F58]">· {activeLangConfig.restCode}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Optional Non-Blocking Status Banner */}
      {statusNotice && (
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          {statusNotice}
        </div>
      )}

      {/* MAIN 3-COLUMN STUDIO WORKSPACE */}
      <main className="mx-auto grid w-full max-w-[1480px] flex-1 grid-cols-1 gap-4 px-4 py-4 lg:grid-cols-12">
        {/* LEFT RAIL (25% = 3 cols) */}
        <div className="lg:col-span-3">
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

        {/* CENTER STAGE (50% = 6 cols) */}
        <div className="flex flex-col gap-3.5 lg:col-span-6">
          <LanguageSwitcher
            activeLanguage={activeLang}
            isSwitching={isSwitchingLang}
            onSelect={(lang) => void handleSelectLanguage(lang)}
          />

          <DebateStage
            bookTitle={activeBook.title}
            bookSubtitle={activeBook.subtitle}
            language={activeLang}
            turns={turns}
            keyterms={keyterms}
            activeTurnIndex={activeTurnIndex}
            isPlaying={isPlaying}
            isInterrupting={isInterrupting}
            isSwitchingLang={isSwitchingLang}
            liveHeardTranscript={liveHeardTranscript}
            lastBargeIn={lastBargeIn}
            onSelectTurn={(idx) => {
              setActiveTurnIndex(idx);
              if (isPlaying) {
                void playTurnAt(idx, turns, activeLang);
              }
            }}
            onResumeDebate={() => {
              const nextIdx =
                activeTurnIndex + 1 < turns.length ? activeTurnIndex + 1 : 0;
              resumeDebateFromTurn(nextIdx);
            }}
          />

          <BargeInControls
            isPlaying={isPlaying}
            isLoadingAudio={isLoadingAudio}
            isBargingIn={isBargingIn}
            isInterrupting={isInterrupting}
            playbackRate={playbackRate}
            sampleBargeIns={activeBook.sampleBargeIns}
            onTogglePlay={handleTogglePlay}
            onPrevTurn={() => {
              const prevIdx = Math.max(0, activeTurnIndex - 1);
              setActiveTurnIndex(prevIdx);
              if (isPlaying) void playTurnAt(prevIdx, turns, activeLang);
            }}
            onNextTurn={() => {
              const nextIdx = Math.min(turns.length - 1, activeTurnIndex + 1);
              setActiveTurnIndex(nextIdx);
              if (isPlaying) void playTurnAt(nextIdx, turns, activeLang);
            }}
            onCycleSpeed={() => {
              const speeds = [1.0, 1.15, 0.9];
              const next =
                speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
              setPlaybackRate(next);
              if (audioRef.current) audioRef.current.playbackRate = next;
            }}
            onSubmitTextBargeIn={async (text) => {
              await processBargeInPayload({ text });
            }}
            onStartVoiceBargeIn={() => void handleStartVoiceBargeIn()}
            onStopVoiceBargeIn={handleStopVoiceBargeIn}
          />
        </div>

        {/* RIGHT RAIL (25% = 3 cols) */}
        <div className="flex flex-col gap-4 lg:col-span-3">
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
      </main>

      {/* BOTTOM BAR: Collapsible Sarvam Telemetry Strip */}
      <TelemetryStrip events={telemetry} />

      <BossFightModal
        open={bossFightOpen}
        preset={activeBook}
        onClose={() => setBossFightOpen(false)}
        onSubmitAnswer={(ans) => processBargeInPayload({ text: ans })}
      />
    </div>
  );
}
