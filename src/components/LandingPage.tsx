"use client";

import {
  Activity,
  ArrowRight,
  BookOpen,
  Compass,
  FileUp,
  Globe2,
  Headphones,
  Mic,
  NotebookPen,
  Play,
  Radio,
  Sparkles,
  Zap,
} from "lucide-react";
import { BookCover } from "@/components/BookCover";
import { BOOK_PRESETS } from "@/data/presets";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import type { BookPreset, SupportedLanguageKey } from "@/lib/types";

interface LandingPageProps {
  onEnterLibrary: () => void;
  onEnterStudio: () => void;
  onStartTour: () => void;
  onPlaySampleDebate: (preset?: BookPreset) => void;
  onSelectLanguageQuick: (lang: SupportedLanguageKey) => void;
}

const WORKFLOW_STEPS = [
  {
    icon: BookOpen,
    title: "Discover 236+ Books or Upload Scans",
    badge: "sarvam-vision-v1 + 5 Sources",
    description:
      "Browse Indian epics, folk tales, trending non-fiction, and open AI/ML papers from Gutendex, Open Library, arXiv, DOAB, and Wikisource—or drop your own PDF or textbook photo.",
  },
  {
    icon: Globe2,
    title: "90%+ Pure Regional Dual-Host Audio",
    badge: "sarvam-105b + mayura:v1 + bulbul:v4-flash",
    description:
      "Switch across 10 Indian languages and Indian English with 1 click. Hosts speak natural everyday regional language (or toggle Code-Mix) with native-accented Expressive TTS.",
  },
  {
    icon: Mic,
    title: "Interrupt Anytime via Voice Barge-In",
    badge: "saaras:v4 + sarvam-prism (44 ms)",
    description:
      "Press B or tap Barge In mid-sentence to argue with the hosts. Saaras V4 transcribes with chapter keyterms while Sarvam Prism evaluates recall, synthesis, and misconceptions.",
  },
  {
    icon: NotebookPen,
    title: "Voice Marginalia & Memory Boss Fight",
    badge: "dictate-v1 + embeddinggemma-2",
    description:
      "Capture spoken study notes cleaned automatically by Sarvam Dictate, get exact book-section citations, and unlock the 3-round adversarial Boss Fight at 75% mastery.",
  },
];

const QUICK_BOOK_CARDS = [
  {
    preset: BOOK_PRESETS[0],
    cover: "https://covers.openlibrary.org/b/id/14999026-M.jpg",
    region: "indian" as const,
  },
  {
    preset: BOOK_PRESETS[1],
    cover: "https://covers.openlibrary.org/b/id/12539702-M.jpg",
    region: "global" as const,
  },
  {
    preset: BOOK_PRESETS[2],
    cover: null,
    region: "global" as const,
  },
];

export function LandingPage({
  onEnterLibrary,
  onEnterStudio,
  onStartTour,
  onPlaySampleDebate,
  onSelectLanguageQuick,
}: LandingPageProps) {
  return (
    <div className="space-y-12 pb-6">
      {/* SECTION 1: EDITORIAL HERO + INTERACTIVE LIVE PREVIEW CARD */}
      <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-[#E2DDD2] bg-white p-6 shadow-[0_2px_20px_rgba(17,17,16,0.04)] sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Copy Column */}
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E2DDD2] bg-[#F7F5F0] px-3 py-1 text-xs font-medium text-[#5C5852]">
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
              <span>Sarvam AI Stack · 10 Indian Languages + EN-IN</span>
            </div>

            <h2 className="font-editorial text-3xl font-bold tracking-tight text-[#111110] sm:text-5xl sm:leading-[1.08]">
              Books That Argue Back —{" "}
              <span className="text-[#E85D04]">In Your Language.</span>
            </h2>

            <p className="max-w-2xl text-base leading-relaxed text-[#5C5852] sm:text-lg">
              Passive audio summaries fade in hours.{" "}
              <strong className="font-semibold text-[#111110]">
                Katha-Barge
              </strong>{" "}
              turns 236+ books, research papers, or scanned pages into a sharp
              2-host audio debate you can interrupt by voice at any second.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onEnterLibrary}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#E85D04] px-6 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#d15203] focus-visible:ring-2 focus-visible:ring-[#111110] focus-visible:outline-none"
              >
                <BookOpen className="h-4 w-4" />
                Explore 236+ Books
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onPlaySampleDebate(BOOK_PRESETS[0])}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-[#111110] px-6 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#292826] focus-visible:ring-2 focus-visible:ring-[#E85D04] focus-visible:outline-none"
              >
                <Play className="h-4 w-4 fill-current" />
                Play Live Sample
              </button>

              <button
                type="button"
                onClick={onStartTour}
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[#D4CDC0] bg-[#F7F5F0] px-5 text-sm font-semibold text-[#111110] transition hover:border-[#111110] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#E85D04] focus-visible:outline-none"
              >
                <Compass className="h-4 w-4 text-[#E85D04]" />
                Take Interactive Tour
              </button>
            </div>
          </div>

          {/* Right Live Studio Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E2DDD2] bg-[#F7F5F0] p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111110] px-2.5 py-1 text-[11px] font-semibold text-white">
                  <Radio className="h-3 w-3 text-[#E85D04]" />
                  Live Studio Preview
                </span>
                <span className="font-mono-telemetry inline-flex items-center gap-1 rounded-full border border-[#059669]/30 bg-[#059669]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669]">
                  <Zap className="h-3 w-3" />
                  Prism ~44 ms
                </span>
              </div>

              {/* Book Mini-Header */}
              <div className="mb-3.5 flex items-center gap-3 rounded-xl border border-[#E2DDD2] bg-white p-3">
                <BookCover
                  title={BOOK_PRESETS[0].title}
                  author={BOOK_PRESETS[0].author}
                  coverUrl="https://covers.openlibrary.org/b/id/14999026-M.jpg"
                  category={BOOK_PRESETS[0].category}
                  region="indian"
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-editorial text-sm font-bold text-[#111110]">
                    {BOOK_PRESETS[0].title}
                  </p>
                  <p className="truncate text-xs text-[#5C5852]">
                    {BOOK_PRESETS[0].author} · 90%+ Pure Regional
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPlaySampleDebate(BOOK_PRESETS[0])}
                  aria-label="Play Arthashastra sample debate"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E85D04] text-white transition hover:scale-105"
                >
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                </button>
              </div>

              {/* Mini Dialogue Preview */}
              <div className="space-y-2">
                <div className="rounded-xl border border-[#E85D04]/30 bg-white p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#E85D04]">
                      Aarav (Advocate)
                    </span>
                    <div className="flex h-3 items-end gap-0.5" aria-hidden="true">
                      {[45, 90, 65, 100, 50].map((h, i) => (
                        <span
                          key={i}
                          className="w-0.5 rounded-full bg-[#E85D04] animate-wave-bar"
                          style={{ height: `${h}%`, animationDelay: `${i * 0.1}s` }}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-[#111110]">
                    कौटिल्य का मंडल सिद्धांत बताता है कि पड़ोसी राज्यों के रिश्ते स्थायी दुश्मनी नहीं, बदलते हितों पर चलते हैं।
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2DDD2] bg-white/85 p-3">
                  <span className="text-xs font-bold text-[#111110]">
                    Kavya (Devil&apos;s Advocate)
                  </span>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5852]">
                    लेकिन आधुनिक व्यापार और गठबंधनों के दौर में क्या केवल सीमा देखकर किसी को प्रतिद्वंद्वी मानना सही है?
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-[#5C5852]">
                <span className="flex items-center gap-1 font-medium">
                  <Activity className="h-3.5 w-3.5 text-[#059669]" />
                  Real-time misconception &amp; synthesis scoring
                </span>
                <button
                  type="button"
                  onClick={onEnterStudio}
                  className="font-semibold text-[#E85D04] hover:underline"
                >
                  Open Studio →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: METRICS BAR */}
      <section
        aria-label="Platform capabilities"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        {[
          { value: "236+", label: "Curated & Open Books" },
          { value: "5 Sources", label: "Gutendex · OL · arXiv · DOAB · Wiki" },
          { value: "10 + EN", label: "Native Indian Languages" },
          { value: "0.25x–2x", label: "Pitch-Preserved Dock" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-[#E2DDD2] bg-white px-4 py-3.5 text-center shadow-2xs"
          >
            <p className="font-editorial text-2xl font-bold text-[#111110]">
              {stat.value}
            </p>
            <p className="mt-0.5 text-xs text-[#5C5852]">{stat.label}</p>
          </div>
        ))}
      </section>

      {/* SECTION 3: 4-STEP BENTO WORKFLOW */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-editorial text-2xl font-bold text-[#111110]">
              Built for Active Retention, Not Passive Listening
            </h3>
            <p className="mt-1 text-sm text-[#5C5852]">
              Eight Sarvam AI models orchestrated behind a calm editorial reading &amp; broadcast workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartTour}
            className="text-xs font-semibold text-[#E85D04] hover:underline"
          >
            Walk me through every control →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {WORKFLOW_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="group rounded-2xl border border-[#E2DDD2] bg-white p-5 transition hover:border-[#C9C1B2] hover:shadow-sm"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7F5F0] text-[#E85D04] transition group-hover:bg-[#E85D04] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono-telemetry rounded-full bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-medium text-[#5C5852]">
                    {step.badge}
                  </span>
                </div>
                <h4 className="font-editorial text-lg font-bold text-[#111110]">
                  {step.title}
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5C5852]">
                  {step.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 4: 10 INDIAN LANGUAGES + EN-IN QUICK LAUNCH */}
      <section className="rounded-3xl border border-[#E2DDD2] bg-white p-6 sm:p-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-editorial text-2xl font-bold text-[#111110]">
              Listen in 90%+ Pure Regional Language
            </h3>
            <p className="mt-1 text-sm text-[#5C5852]">
              Pick any language below to open the Studio directly in that native script and matched regional host voices.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/10 px-3 py-1 text-xs font-semibold text-[#059669]">
            <Sparkles className="h-3.5 w-3.5" />
            Native Purity Guard Active
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.key}
              type="button"
              onClick={() => onSelectLanguageQuick(lang.key)}
              className="group flex flex-col items-start rounded-xl border border-[#E2DDD2] bg-[#F7F5F0]/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-[#E85D04] hover:bg-white focus-visible:ring-2 focus-visible:ring-[#E85D04] focus-visible:outline-none"
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-mono-telemetry text-xs font-bold text-[#E85D04]">
                  {lang.shortCode}
                </span>
                <span className="font-mono-telemetry text-[10px] text-[#5C5852]">
                  {lang.restCode}
                </span>
              </div>
              <span className="mt-1.5 text-base font-bold text-[#111110]">
                {lang.nativeName}
              </span>
              <span className="text-[11px] text-[#5C5852]">
                {lang.hosts.host_a.name} &amp; {lang.hosts.host_b.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 5: INSTANT START PRESETS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-editorial text-2xl font-bold text-[#111110]">
            Instant 1-Click Studio Debates
          </h3>
          <button
            type="button"
            onClick={onEnterLibrary}
            className="text-xs font-semibold text-[#E85D04] hover:underline"
          >
            Browse all 236+ books →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {QUICK_BOOK_CARDS.map(({ preset, cover, region }) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onPlaySampleDebate(preset)}
              className="group flex items-center gap-4 rounded-2xl border border-[#E2DDD2] bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-[#E85D04] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#E85D04] focus-visible:outline-none"
            >
              <BookCover
                title={preset.title}
                author={preset.author}
                coverUrl={cover}
                category={preset.category}
                region={region}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-semibold text-[#E85D04]">
                  {preset.category}
                </span>
                <h4 className="truncate font-editorial text-base font-bold text-[#111110]">
                  {preset.title}
                </h4>
                <p className="mt-0.5 line-clamp-2 text-xs text-[#5C5852]">
                  {preset.summary}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F7F5F0] text-[#111110] transition group-hover:bg-[#E85D04] group-hover:text-white">
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 6: FOOTER CTA */}
      <section className="flex flex-col items-center justify-between gap-4 rounded-3xl border border-[#E2DDD2] bg-[#111110] p-6 text-[#F7F5F0] sm:flex-row sm:p-8">
        <div>
          <h3 className="font-editorial text-xl font-bold sm:text-2xl">
            Ready to test a live book or scanned textbook?
          </h3>
          <p className="mt-1 text-sm text-[#C9C1B2]">
            Open the Digital Library to search 5 live repositories, or launch the guided walkthrough.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartTour}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-xs font-semibold text-white transition hover:bg-white/10"
          >
            <Compass className="h-4 w-4 text-[#E85D04]" />
            Guided Tour
          </button>
          <button
            type="button"
            onClick={onEnterLibrary}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#E85D04] px-5 text-xs font-bold text-white transition hover:bg-[#f26c17]"
          >
            <Headphones className="h-4 w-4" />
            Launch Dashboard
          </button>
          <button
            type="button"
            onClick={onEnterStudio}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-xs font-bold text-[#111110] transition hover:bg-[#F7F5F0]"
          >
            <FileUp className="h-4 w-4 text-[#E85D04]" />
            Open Studio
          </button>
        </div>
      </section>
    </div>
  );
}
