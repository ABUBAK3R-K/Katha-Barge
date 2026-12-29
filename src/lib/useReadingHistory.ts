"use client";

import { emptyPractice, type Practice } from "./practice";
import { useEffect, useState } from "react";
import type { BookPreset, DebateTurn, LanguageStyleMode, MarginaliaNote, SupportedLanguageKey } from "./types";
import type { BookAccessType, BookChapter, LibraryBook } from "@/types/book";

export interface ReadingPosition {
  book: BookPreset;
  catalog: LibraryBook | null;
  chapters: BookChapter[];
  chapter: number;
  turn: number;
  turns: DebateTurn[];
  language: SupportedLanguageKey;
  style: LanguageStyleMode;
  access: BookAccessType;
  preview: boolean;
}

const KEY = "katha-barge:reading:v1";
type Reviews = Record<string, number>;

export function useReadingHistory(position: ReadingPosition, active: boolean) {
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<ReadingPosition[]>([]);
  const [notes, setNotes] = useState<MarginaliaNote[]>([]);
  const [reviews, setReviews] = useState<Reviews>({});
  const [practice, setPractice] = useState<Practice>(emptyPractice);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.practice?.cards) && Array.isArray(data.practice?.days)) {
          setPractice(data.practice);
        }
        if (Array.isArray(data.saved)) setSaved(data.saved.filter((item: ReadingPosition) =>
          item?.book?.id && typeof item.book.excerptMarkdown === "string" &&
          Array.isArray(item.chapters) && item.turns?.[item.turn]?.text
        ));
        if (Array.isArray(data.notes)) setNotes(data.notes.filter((n: MarginaliaNote) => n?.bookId && typeof n.text === "string"));
        if (data.reviews && typeof data.reviews === "object") setReviews(data.reviews);
      }
    } catch { setFailed(true); }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !active || paused || !position.turns[position.turn]) return;
    // Keep a bounded local reading copy. Never persist voice, vectors or whole library volumes.
    const copy: ReadingPosition = {
      ...position,
      book: { ...position.book, chunks: [], excerptMarkdown: position.book.excerptMarkdown.slice(0, 12000), baseScript: [] },
      catalog: position.catalog && { ...position.catalog, chapters: undefined },
      chapters: position.chapters.map(({ id, title }) => ({ id, title, content: "" })),
    };
    setSaved(prev => [copy, ...prev.filter(entry => entry.book.id !== copy.book.id)].slice(0, 5));
  }, [active, position, ready, paused]);

  useEffect(() => {
    if (!ready || paused) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ saved, notes, reviews, practice }, (key, value) =>
        key === "rawTranscript" ? undefined : value));
      setFailed(false);
    } catch { setFailed(true); }
  }, [ready, saved, notes, reviews, practice, paused]);

  function clear() {
    setPaused(true);
    setNotes([]);
    setReviews({});
    setPractice(emptyPractice);
    setSaved([]);
    try { localStorage.removeItem(KEY); setFailed(false); } catch { setFailed(true); }
  }

  return { practice, setPractice, saved, notes, setNotes, reviews, setReviews, failed, paused, clear, resume: () => setPaused(false) };
}
