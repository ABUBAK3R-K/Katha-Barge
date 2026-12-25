"use client";

import { Download, Loader2, Mic, MicOff, NotebookPen, Plus } from "lucide-react";
import { useRef, useState } from "react";
import type { MarginaliaNote } from "@/lib/types";

interface MarginaliaDrawerProps {
  notes: MarginaliaNote[];
  bookTitle: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onAddNote: (rawText: string) => Promise<void>;
  onAddVoiceNote: (audioBlob: Blob) => Promise<void>;
}

export function MarginaliaDrawer({
  notes,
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
  const chunksRef = useRef<BlobPart[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isSaving) return;
    setIsSaving(true);
    try {
      setDraft("");
      await onAddNote(cleaned);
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
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 0) {
          setIsSaving(true);
          try {
            await onAddVoiceNote(blob);
          } finally {
            setIsSaving(false);
          }
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      setMicError("Mic denied — type note below.");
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
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-marginalia.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="flex flex-1 flex-col rounded-2xl border border-[#E4DDD0] bg-white/90 p-4 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#141413]">
            <NotebookPen className="h-3.5 w-3.5 text-[#E85D04]" />
            Voice Marginalia
          </span>
          <p className="font-mono-telemetry text-[10px] text-[#625F58]">
            dictate-v1-2026-11-05
          </p>
        </div>

        {notes.length > 0 && (
          <button
            type="button"
            onClick={handleExportMarkdown}
            title="Export study notes as Markdown"
            className="flex items-center gap-1 rounded-full border border-[#E4DDD0] bg-[#FAF8F5] px-2.5 py-1 text-[10px] font-semibold text-[#141413] hover:border-[#141413]"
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
              : "border border-[#E4DDD0] bg-[#FAF8F5] text-[#E85D04] hover:border-[#E85D04]"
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
          placeholder="Pin thought or tap mic…"
          className="min-w-0 flex-1 rounded-xl border border-[#E4DDD0] bg-[#FAF8F5] px-2.5 py-1.5 text-xs text-[#141413] placeholder:text-[#8A857C] focus:border-[#E85D04] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || isSaving}
          aria-label="Add marginalia note"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#141413] text-[#FAF8F5] transition hover:bg-[#E85D04] disabled:opacity-45"
        >
          {isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
        </button>
      </form>

      {micError && (
        <p className="mb-2 text-[10px] font-medium text-amber-700">{micError}</p>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {notes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E4DDD0] bg-[#FAF8F5]/70 p-3 text-center text-[11px] text-[#625F58]">
            No marginalia yet. Tap the mic or press{" "}
            <kbd className="font-mono-telemetry rounded border px-1">M</kbd> to
            pin a cleaned takeaway.
          </p>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className="rounded-xl border border-[#E4DDD0] bg-[#FAF8F5]/80 p-2.5 text-xs"
            >
              <div className="mb-1 flex items-center justify-between text-[10px] text-[#625F58]">
                <span className="font-mono-telemetry font-semibold text-[#E85D04]">
                  Turn {(note.turnIndex ?? 0) + 1} · {note.language.toUpperCase()}
                </span>
                <span>{note.source}</span>
              </div>
              <p className="leading-relaxed text-[#141413]">{note.text}</p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
