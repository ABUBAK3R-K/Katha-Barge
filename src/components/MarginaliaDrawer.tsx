"use client";

import { Download, Loader2, Mic, MicOff, NotebookPen, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { pickSupportedRecorderMimeType } from "@/lib/audioCapture";
import { triggerBlobDownload } from "@/lib/audioExport";
import type { MarginaliaNote } from "@/lib/types";

interface MarginaliaDrawerProps {
  onCard: (note: MarginaliaNote) => void;
  notes: MarginaliaNote[];
  bookTitle: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onAddNote: (rawText: string) => Promise<void>;
  onAddVoiceNote: (audioBlob: Blob) => Promise<void>;
}

export function MarginaliaDrawer({
  notes,
  onCard,
  bookTitle,
  inputRef,
  onAddNote,
  onAddVoiceNote,
}: MarginaliaDrawerProps) {
  const [draft, setDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const rec = recorderRef.current;
      if (rec) {
        rec.ondataavailable = null;
        rec.onstop = null;
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {}
        }
        recorderRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isSaving) return;
    setIsSaving(true);
    setMicError(null);
    try {
      await onAddNote(cleaned);
      setDraft("");
    } catch {
      setMicError("Could not save note — please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleVoiceNote = async () => {
    setMicError(null);
    if (isRecording) {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      } else {
        setIsRecording(false);
      }
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicError("Mic unavailable — type note below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const preferredMime = pickSupportedRecorderMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (!mountedRef.current) return;
        setIsRecording(false);
        const rawMime = recorder.mimeType || preferredMime || "audio/webm";
        const baseMime = rawMime.split(";")[0].trim() || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: baseMime });
        if (blob.size > 0) {
          setIsSaving(true);
          try {
            await onAddVoiceNote(blob);
          } catch {
            if (mountedRef.current) {
              setMicError("Voice note could not be processed — please try again.");
            }
          } finally {
            if (mountedRef.current) setIsSaving(false);
          }
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
    } catch {
      if (mountedRef.current) {
        setIsRecording(false);
        setMicError("Mic denied — type note below.");
      }
    }
  };

  const handleExportMarkdown = () => {
    const md = [
      `# Katha-Barge Study Marginalia — ${bookTitle}`,
      "",
      ...notes.map(
        (n, idx) =>
          `${idx + 1}. **Turn ${(n.turnIndex ?? 0) + 1}** (${n.language.toUpperCase()}): ${n.text}`
      ),
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const filename = `${bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-marginalia.md`;
    triggerBlobDownload(blob, filename);
  };

  return (
    <section className="flex flex-1 flex-col rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9]/95 p-4 shadow-[0_1px_2px_rgba(22,33,62,0.04)]">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#16213E]">
            <NotebookPen className="h-3.5 w-3.5 text-[#99351F]" />
            Voice Marginalia
          </span>
          <p className="font-mono-telemetry text-[10px] text-[#62564B]">
            dictate-v1-2026-11-05
          </p>
        </div>

        {notes.length > 0 && (
          <button
            type="button"
            onClick={handleExportMarkdown}
            title="Export study notes as Markdown"
            className="flex items-center gap-1 rounded-full border border-[#E5D8C5] bg-[#FBF6EE] px-2.5 py-1 text-[10px] font-semibold text-[#16213E] hover:border-[#D98A1F]"
          >
            <Download className="h-3 w-3" />
            .MD
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mb-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void handleToggleVoiceNote()}
          disabled={isSaving}
          title={isRecording ? "Stop & clean with Dictate" : "Record voice note"}
          aria-label={isRecording ? "Stop voice marginalia" : "Record voice marginalia"}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
            isRecording
              ? "bg-red-600 text-white animate-pulse"
              : "border border-[#E5D8C5] bg-[#FBF6EE] text-[#99351F] hover:border-[#C84B31]"
          }`}
        >
          {isRecording ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-3.5 w-3.5" />
          )}
        </button>

        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="New chapter note" placeholder="Pin thought or tap mic…"
          className="min-w-0 flex-1 rounded-xl border border-[#E5D8C5] bg-[#FBF6EE] px-2.5 py-1.5 text-xs text-[#2B2623] placeholder:text-[#6B5E53] focus-visible:border-[#D98A1F] focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#D98A1F]/30 focus-visible:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isSaving}
          aria-label="Add marginalia note"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16213E] text-[#FBF6EE] transition hover:bg-[#C84B31] disabled:opacity-45"
        >
          {isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
        </button>
      </form>

      {micError && (
        <p className="mb-2 text-[10px] font-medium text-[#9E471B]">{micError}</p>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {notes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E5D8C5] bg-[#FBF6EE]/70 p-3 text-center text-[11px] text-[#62564B]">
            No marginalia yet. Tap the mic or press{" "}
            <kbd className="font-mono-telemetry rounded border border-[#E5D8C5] px-1">N</kbd> to
            pin a cleaned takeaway.
          </p>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className="rounded-xl border border-[#E5D8C5] bg-[#FBF6EE]/80 p-2.5 text-xs"
            >
              <div className="mb-1 flex items-center justify-between text-[10px] text-[#62564B]">
                <span className="font-mono-telemetry font-semibold text-[#99351F]">
                  Turn {(note.turnIndex ?? 0) + 1} · {note.language.toUpperCase()}
                </span>
                <span>{note.source}</span>
              </div>
              <p className="leading-relaxed text-[#2B2623]">{note.text}</p>
              <button type="button" onClick={() => onCard(note)} className="mt-2 min-h-8 font-bold text-[#15594F] underline">Make memory card</button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
