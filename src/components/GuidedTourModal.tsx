"use client";

import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileUp,
  Gauge,
  Globe2,
  Mic,
  NotebookPen,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type TourTargetView = "library" | "studio";

interface TourStep {
  id: string;
  targetView: TourTargetView;
  moduleTag: string;
  title: string;
  summary: string;
  howToUse: string[];
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    targetView: "library",
    moduleTag: "Navigation · Library / Studio Sabha",
    title: "1. Welcome to the Katha-Barge Sabha",
    summary:
      "The top bar lets you switch seamlessly between the Heritage Library (236+ books) and the Broadcast Studio (live 2-host debate)—while your audio keeps playing uninterrupted in the Royal Indigo bottom dock.",
    howToUse: [
      "Start from the Heritage Hero or quick-filter shelves like Indian Classics and AI & ML.",
      "Click Listen & Debate on any cover to summon the 2-host studio.",
      "Use the Tour button anytime to revisit shortcuts and Sarvam AI capabilities.",
    ],
    icon: Compass,
  },
  {
    id: "search",
    targetView: "library",
    moduleTag: "Library · 5-Source Federated Search & Filters",
    title: "2. Search Books, Folk Tales & AI Papers",
    summary:
      "Type any book title, author, or topic in the Search bar and click 'Search 5 Sources'. Katha-Barge queries your local 236-book catalog plus Gutendex, Open Library, arXiv, and DOAB in parallel.",
    howToUse: [
      "Filter by Region (All / Indian / Global) or tap any of the 8 genre pills (e.g., Indian Classics, AI & ML, Self-Care).",
      "Badges on every cover tell you how the book loads: study guide, text available, PDF listing or discussion. Studio shows which excerpt was loaded.",
    ],
    icon: Search,
  },
  {
    id: "upload",
    targetView: "library",
    moduleTag: "Document AI · sarvam-vision-v1",
    title: "3. Click Any Book or Upload Your Own PDF / Scan",
    summary:
      "Tap 'Listen & Debate' on any book card to extract chapters and launch a 2-host debate automatically—or drop your own PDF, photo of a regional textbook page, or Markdown notes.",
    howToUse: [
      "Full-text public domain books split into selectable chapters automatically.",
      "Readable scans use Sarvam Document AI. Open a matching passage to inspect the extracted text.",
    ],
    icon: FileUp,
  },
  {
    id: "languages",
    targetView: "studio",
    moduleTag: "Studio · 10 Indian Languages + EN-IN",
    title: "4. 1-Click Language Flip & Native Script Mode",
    summary:
      "Right above the debate transcript, tap any pill (Hindi, Kannada, Tamil, Telugu, Bengali, Marathi, Odia, Gujarati, Malayalam, Punjabi, or Indian English) to translate and speak the debate natively.",
    howToUse: [
      "Native script mode aims for everyday regional speech. Names and technical terms may retain their original spelling.",
      "Prefer Hinglish/Kanglish/Tanglish? Toggle 'Native / Code-Mix' anytime on the bottom dock.",
    ],
    icon: Globe2,
  },
  {
    id: "barge-in",
    targetView: "studio",
    moduleTag: "Studio · Live Voice Barge-In (saaras:v4)",
    title: "5. Interrupt the Hosts Mid-Debate (Voice or Text)",
    summary:
      "Don't just listen passively! Tap 'Voice Barge In' (or press B) to cut off the hosts immediately and speak your counter-argument—or type in the box below if you don't have a mic.",
    howToUse: [
      "Notice the 'Saaras V4 Keyterms Active' chips under the transcript—up to 50 book terms are injected so regional jargon is transcribed accurately.",
      "After the host replies with a grounded citation, playback resumes automatically from the next turn.",
    ],
    shortcut: "Press B to start/stop voice barge-in",
    icon: Mic,
  },
  {
    id: "prism-marginalia",
    targetView: "studio",
    moduleTag: "Right Rail · Prism HUD, Boss Fight & Dictate",
    title: "6. Live Comprehension Radar, Boss Fight & Marginalia",
    summary:
      "Open Explain It Back for a recall question. Relevant live replies can also show Prism estimates.",
    howToUse: [
      "Reach 75% readiness (or click 'Practice Boss Challenge') to face 3 rapid-fire adversarial questions.",
      "Use Voice Marginalia (or press N) to record spoken thoughts—Sarvam Dictate removes filler words and lets you export clean Markdown (.MD) notes.",
    ],
    shortcut: "Press N to focus study notes",
    icon: NotebookPen,
  },
  {
    id: "dock",
    targetView: "studio",
    moduleTag: "Bottom Dock · Persistent Spotify-Style Player",
    title: "7. Persistent Audio Dock, 8-Step Speed & Telemetry HUD",
    summary:
      "This bottom bar stays pinned across the entire website so your debate never stops while you browse other books. Control turns, ±10s seek, volume, and pitch-preserved speed from 0.25x to 2x.",
    howToUse: [
      "Click the Speed pill (1x) for an interactive stepped slider (0.25x to 2x) + quick presets.",
      "Click the HUD button on the far right to open the live Sarvam Telemetry & Native Purity drawer anytime.",
    ],
    shortcut: "Space: Play/Pause · ←/→: ±10s · [/]: Speed · M: Mute",
    icon: Gauge,
  },
];

interface GuidedTourModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateView: (view: TourTargetView) => void;
}

export function GuidedTourModal({
  open,
  onClose,
  onNavigateView,
}: GuidedTourModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const step = TOUR_STEPS[stepIndex];
    if (step) {
      onNavigateView(step.targetView);
    }
  }, [onNavigateView, open, stepIndex]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const target = dialogRef.current?.querySelector<HTMLElement>(
        'button[aria-label="Close guided tour"]'
      );
      target?.focus();
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
      prevFocus?.focus?.();
    };
  }, [onClose, open]);

  if (!open) return null;

  const step = TOUR_STEPS[stepIndex];
  const Icon = step.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#16213E]/60 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-title"
    >
      <div
        ref={dialogRef}
        className="animate-modal-pop w-full max-w-xl rounded-3xl border border-[#D98A1F]/40 bg-[#FBF6EE] p-5 shadow-2xl sm:p-6"
      >
        {/* Top Row: Progress & Close */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16213E] px-2.5 py-1 text-[11px] font-semibold text-[#FBF6EE]">
              <Sparkles className="h-3 w-3 text-[#D98A1F]" />
              Guided Tour · {stepIndex + 1} / {TOUR_STEPS.length}
            </span>
            <span className="hidden font-mono-telemetry text-[11px] text-[#62564B] sm:inline">
              {step.moduleTag}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#62564B] transition hover:bg-[#E5D8C5] hover:text-[#16213E] focus-visible:ring-2 focus-visible:ring-[#D98A1F] focus-visible:outline-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Progress Dots */}
        <div className="mb-4 flex gap-1.5">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Jump to step ${idx + 1}: ${s.title}`}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                idx === stepIndex
                  ? "bg-[#C84B31]"
                  : idx < stepIndex
                    ? "bg-[#1B6B63]"
                    : "bg-[#E5D8C5] hover:bg-[#D98A1F]/60"
              }`}
            />
          ))}
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9] p-5">
          <div className="mb-3 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDF2EC] text-[#C84B31]">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="font-mono-telemetry text-[10px] font-semibold uppercase tracking-wider text-[#C84B31] sm:hidden">
                {step.moduleTag}
              </p>
              <h3
                id="guided-tour-title"
                className="font-editorial text-xl font-bold leading-snug text-[#16213E]"
              >
                {step.title}
              </h3>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#62564B]">
            {step.summary}
          </p>

          <ul className="mt-4 space-y-2 border-t border-[#EFE5D5] pt-3.5">
            {step.howToUse.map((tip) => (
              <li
                key={tip}
                className="flex items-start gap-2 text-xs leading-relaxed text-[#2B2623]"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1B6B63]" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          {step.shortcut && (
            <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-[#E5D8C5] bg-[#FBF6EE] px-3 py-2 font-mono-telemetry text-[11px] text-[#16213E]">
              <Activity className="h-3.5 w-3.5 shrink-0 text-[#C84B31]" />
              <span>{step.shortcut}</span>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#62564B] transition hover:bg-[#E5D8C5]/60 hover:text-[#16213E]"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E5D8C5] bg-[#FFFDF9] px-4 text-xs font-semibold text-[#16213E] transition hover:border-[#D98A1F] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#1B6B63] px-5 text-xs font-bold text-[#FBF6EE] shadow-sm transition hover:bg-[#14534D]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Start Listening
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1))
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#C84B31] px-5 text-xs font-bold text-[#FBF6EE] shadow-sm transition hover:bg-[#b53e25]"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
