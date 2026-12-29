"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpenCheck } from "lucide-react";
import { recallPrompt } from "@/lib/recall";
import type { BookPreset, SupportedLanguageKey } from "@/lib/types";

type Feedback = { observed: string; next: string };

export function ExplainItBack({ book, language, due, onReview, onStart }: {
  book: BookPreset;
  language: SupportedLanguageKey;
  due?: number;
  onReview: (question: string, reference: string) => void;
  onStart: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  const excerpt = book.excerptMarkdown.slice(0, 12000);
  const prompt = recallPrompt(book.id, excerpt, language);

  async function check() {
    if (busy || !answer.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await fetch("/api/recall", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: book.id, excerpt, answer, language }),
        signal: controller.signal,
      });
      setFeedback(response.ok ? (await response.json()).feedback : null);
    } catch {
      setFeedback(null);
    } finally {
      if (!controller.signal.aborted) {
        setRevealed(true);
        setBusy(false);
        onReview(prompt.question, prompt.reference + "\n\n" + prompt.passage);
      }
    }
  }

  return (
    <section className="rounded-2xl border border-[#1B6B63]/35 bg-[#f3faf6] p-4 text-sm text-[#16213E]">
      <button type="button" className="flex min-h-10 w-full items-center gap-2 text-left font-bold"
        aria-expanded={open} onClick={() => { if (!open) onStart(); setOpen(!open); }}>
        <BookOpenCheck aria-hidden size={20} className="text-[#1B6B63]" />
        Explain It Back
        <span className="ml-auto text-xs text-[#15594F]">{open ? "Close" : "Start recall →"}</span>
      </button>
      <p className="text-xs text-[#425651]" role="status">
        {due ? due <= Date.now() ? "Review due today" : "Review on " + new Date(due).toLocaleDateString()
          : "Try one question from memory. Answer in your own language."}
      </p>
      {open && <div className="mt-3 space-y-3">
        <p className="font-semibold">{prompt.question}</p>
        {!revealed && <details>
          <summary className="cursor-pointer text-xs font-semibold text-[#15594F]">Read the passage first</summary>
          <p className="mt-2 whitespace-pre-line break-words">{prompt.passage}</p>
        </details>}
        <textarea aria-label="Your explanation" ref={input} maxLength={1000} value={answer}
          readOnly={busy || revealed} onChange={e => setAnswer(e.target.value)}
          placeholder="Explain it to a friend…" rows={3}
          className="block w-full rounded-xl border border-[#748B86] bg-white p-3" />
        {!revealed ? <button type="button" disabled={busy || !answer.trim()} onClick={check}
          className="min-h-10 rounded-full bg-[#15594F] px-5 font-semibold text-white disabled:opacity-60">
          {busy ? "Checking…" : "Check explanation"}
        </button> : <div role="status" className="space-y-2">
          {feedback ? <>
            <p><strong>AI feedback · </strong>{feedback.observed}</p>
            <p><strong>Try next · </strong>{feedback.next}</p>
          </> : <p>Self-check · Live feedback unavailable. Compare your answer below.</p>}
          <p className="font-semibold text-[#15594F]">Memory card ready for tomorrow’s review.</p>
          <p><strong>Reference · </strong>{prompt.reference}</p>
          <blockquote className="border-l-2 border-[#1B6B63] pl-3 text-xs leading-relaxed">
            <strong>{prompt.section}</strong>
            <p className="whitespace-pre-line break-words">{prompt.passage}</p>
          </blockquote>
          <button type="button" className="min-h-10 font-bold text-[#15594F] underline"
            onClick={() => { setRevealed(false); setAnswer(""); input.current?.focus(); }}>Try again</button>
        </div>}
      </div>}
    </section>
  );
}
