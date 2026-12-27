"use client";

import { Award, Flame, Loader2, Send, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { BargeInResponse, BookPreset } from "@/lib/types";

interface BossFightModalProps {
  open: boolean;
  preset: BookPreset;
  onClose: () => void;
  onSubmitAnswer: (answer: string) => Promise<BargeInResponse | null>;
}

export function BossFightModal({
  open,
  preset,
  onClose,
  onSubmitAnswer,
}: BossFightModalProps) {
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [results, setResults] = useState<BargeInResponse[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  const challenges = [
    `Round 1/3: What is the single biggest failure mode if someone applies "${preset.title}" blindly without respecting edge cases?`,
    `Round 2/3: Defend the author's counter-intuitive mechanism using one of the chapter keyterms (${preset.keyterms.slice(0, 3).join(", ")}).`,
    `Round 3/3: Give one real-world Indian scenario where this framework changes the decision you would make.`,
  ];

  const finished = results.length >= 3;
  const avgMastery =
    results.length > 0
      ? Math.round(
          (results.reduce(
            (acc, r) => acc + r.prismScores.ready_for_boss_fight,
            0
          ) /
            results.length) *
            100
        )
      : 0;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await onSubmitAnswer(answer.trim());
      if (res) {
        setResults((prev) => [...prev, res]);
        setAnswer("");
        if (round < 2) setRound((r) => r + 1);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#16213E]/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boss-fight-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#D98A1F]/40 bg-[#FBF6EE] p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-[#C84B31]" />
            <h3
              id="boss-fight-title"
              className="font-editorial text-lg font-bold text-[#16213E]"
            >
              Memory Boss Fight — {preset.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Memory Boss Fight modal"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#62564B] hover:bg-[#E5D8C5] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {finished ? (
          <div className="rounded-xl border border-[#1B6B63]/40 bg-[#FFFDF9] p-4 text-center">
            <Award className="mx-auto mb-2 h-9 w-9 text-[#1B6B63]" />
            <h4 className="font-editorial text-lg font-bold text-[#16213E]">
              Chapter Mastery Score: {avgMastery}%
            </h4>
            <p className="mt-1 text-xs text-[#62564B]">
              Sarvam Prism evaluated all 3 rapid-fire defenses in real time.
            </p>
            <button
              type="button"
              onClick={() => {
                setResults([]);
                setRound(0);
                onClose();
              }}
              className="mt-4 rounded-full bg-[#16213E] px-5 py-2 text-xs font-semibold text-[#FBF6EE] hover:bg-[#C84B31]"
            >
              Return to Studio
            </button>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-[#E5D8C5] bg-[#FFFDF9] p-3.5">
              <p className="font-mono-telemetry mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#C84B31]">
                Host Challenge {round + 1} of 3
              </p>
              <p className="text-sm font-medium leading-relaxed text-[#2B2623]">
                {challenges[round]}
              </p>
            </div>

            {results.length > 0 && (
              <div className="mt-3 rounded-xl border border-[#1B6B63]/30 bg-[#1B6B63]/8 p-3 text-xs">
                <span className="font-semibold text-[#1B6B63]">
                  Last Round Host Reply:
                </span>{" "}
                <span className="text-[#2B2623]">
                  {results[results.length - 1].hostReply}
                </span>
              </div>
            )}

            <form onSubmit={handleSend} className="mt-3 flex gap-2">
              <input
                type="text"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type your defense for Sarvam Prism…"
                className="flex-1 rounded-xl border border-[#E5D8C5] bg-[#FFFDF9] px-3.5 py-2 text-xs text-[#2B2623] focus:border-[#D98A1F] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!answer.trim() || isSubmitting}
                className="flex items-center gap-1.5 rounded-xl bg-[#C84B31] px-4 py-2 text-xs font-bold text-[#FBF6EE] hover:bg-[#b53e25] disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Defend
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
