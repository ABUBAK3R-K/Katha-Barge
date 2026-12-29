"use client";

import { Loader2, Play } from "lucide-react";
import { ArtisanBookCover } from "@/components/ArtisanBookCover";
import type { LibraryBook } from "@/types/book";

interface BookCardProps {
  book: LibraryBook;
  isActive: boolean;
  isLoading: boolean;
  onSelect: () => void;
}

const ACCESS_BADGE: Record<
  LibraryBook["accessType"],
  { label: string; cls: string }
> = {
  full_text: {
    label: "Text available",
    cls: "bg-[#1B6B63]/90 text-[#FBF6EE] border-[#D98A1F]/30",
  },
  open_pdf: {
    label: "PDF listed",
    cls: "bg-[#16213E]/90 text-[#FBF6EE] border-[#D98A1F]/30",
  },
  discussion_mode: {
    label: "Book Club",
    cls: "bg-[#F3E9D8]/95 text-[#16213E] border-[#B8860B]/45",
  },
};

export function BookCard({
  book,
  isActive,
  isLoading,
  onSelect,
}: BookCardProps) {
  const badge = book.presetId ? { ...ACCESS_BADGE.full_text, label: "Study guide" } : ACCESS_BADGE[book.accessType] || ACCESS_BADGE.discussion_mode;

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={isLoading}
      className={`group flex h-[375px] w-[200px] shrink-0 flex-col overflow-hidden rounded-xl border bg-[#FFFDF9] text-left shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-[#D98A1F]/70 hover:shadow-xl focus-visible:ring-2 focus-visible:ring-[#C84B31] focus-visible:outline-none sm:w-[220px] ${
        isActive
          ? "border-[#C84B31] ring-2 ring-[#C84B31]/25"
          : "border-[#E5D8C5]"
      }`}
    >
      {/* Fixed 235px Cover Container */}
      <div className="relative h-[235px] w-full shrink-0 overflow-hidden bg-[#F3E9D8]">
        <ArtisanBookCover
          title={book.title}
          author={book.author}
          coverUrl={book.coverUrl}
          category={book.category}
          region={book.region}
          size="card"
        />

        {/* Access Mode Pill */}
        <span
          className={`absolute top-2.5 left-2.5 rounded-full border px-2.5 py-0.5 font-mono-telemetry text-[9px] font-bold uppercase tracking-wider shadow-xs backdrop-blur-xs ${badge.cls}`}
        >
          {badge.label}
        </span>

        {/* Hover / Focus Play & Debate Circular Sindoor Button */}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-[#16213E]/40 transition-opacity duration-200 ${
            isLoading
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          }`}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#C84B31] text-[#FBF6EE] shadow-lg ring-2 ring-[#D98A1F]/60 transition-transform duration-200 group-hover:scale-105">
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            )}
          </span>
        </div>
      </div>

      {/* Strictly Sized Metadata Block (Pixel-Aligned Top & Bottom) */}
      <div className="flex flex-1 flex-col p-3.5">
        <h4 className="line-clamp-2 min-h-[2.6rem] font-editorial text-[16px] font-bold leading-snug text-[#16213E]">
          {book.title}
        </h4>
        <p className="mt-1 line-clamp-1 text-xs font-medium text-[#6B5E53]">
          {book.author}
        </p>

        <div className="mt-auto flex items-center justify-between border-t border-[#EFE5D5] pt-2.5 font-mono-telemetry text-[10px] uppercase tracking-wider">
          <span className="truncate font-semibold text-[#6B5E53]">
            {book.source}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
              book.region === "indian"
                ? "bg-[#C84B31]/12 text-[#99351F]"
                : "bg-[#F3E9D8] text-[#16213E]"
            }`}
          >
            {book.region === "indian" ? "Indian" : "Global"}
          </span>
        </div>
      </div>
    </button>
  );
}
