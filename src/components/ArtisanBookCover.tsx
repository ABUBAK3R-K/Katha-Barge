"use client";

import { useEffect, useState } from "react";

interface ArtisanBookCoverProps {
  title: string;
  author: string;
  coverUrl?: string | null;
  category?: string;
  region?: "indian" | "global";
  size?: "xs" | "sm" | "card" | "hero";
  className?: string;
}

/**
 * Vintage Indian Cloth-Bound Book Palette (strictly heritage, zero generic startup gradients)
 */
const CLOTH_PALETTES = [
  { bg: "bg-[#6B1D2B]", accent: "text-[#F6D399]" }, // Deep Maroon
  { bg: "bg-[#1B2A4A]", accent: "text-[#F4D08A]" }, // Royal Indigo
  { bg: "bg-[#14534D]", accent: "text-[#F3D8A2]" }, // Peacock Teal
  { bg: "bg-[#9E471B]", accent: "text-[#FBE6C2]" }, // Burnt Ochre
  { bg: "bg-[#244B36]", accent: "text-[#F2D9A6]" }, // Mehendi Forest
];

function hashTitle(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

const SIZE_CLASSES = {
  xs: "h-12 w-9 rounded-md",
  sm: "h-16 w-12 rounded-lg",
  card: "h-[235px] w-full",
  hero: "h-[210px] w-[144px] sm:h-[230px] sm:w-[158px] rounded-xl",
};

export function ArtisanBookCover({
  title,
  author,
  coverUrl,
  category,
  region,
  size = "card",
  className = "",
}: ArtisanBookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [coverUrl]);

  const cloth = CLOTH_PALETTES[hashTitle(title) % CLOTH_PALETTES.length];
  const sizeClass = SIZE_CLASSES[size];
  const isMini = size === "xs" || size === "sm";

  if (coverUrl && !imgFailed) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden bg-[#F3E9D8] ${sizeClass} ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={title}
          loading="lazy"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 1) {
              setImgFailed(true);
            }
          }}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
        {/* Subtle left book-spine shadow for tactile depth */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/25 to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 flex-col justify-between overflow-hidden ${cloth.bg} text-[#FBF6EE] ${sizeClass} ${className}`}
    >
      {/* Left-edge cloth-bound spine crease shadow */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/45 via-black/15 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 left-2.5 w-px bg-white/10" />

      {/* Inner double-line burnished brass border */}
      {!isMini && (
        <>
          <div className="pointer-events-none absolute inset-2 border border-[#D98A1F]/45" />
          <div className="pointer-events-none absolute inset-[11px] border border-[#D98A1F]/20" />
        </>
      )}

      {isMini ? (
        <div className="relative z-10 flex h-full items-center justify-center p-1.5 pl-2.5 text-center">
          <span className="line-clamp-3 font-editorial text-[8px] font-bold leading-tight text-[#FBF6EE]">
            {title}
          </span>
        </div>
      ) : (
        <div className="relative z-10 flex h-full flex-col justify-between p-4 pl-5 text-center">
          {/* Top Lotus/Mandala Brass Crest */}
          <div className="flex flex-col items-center gap-1 pt-0.5">
            <svg
              width="22"
              height="14"
              viewBox="0 0 22 14"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M11 1C9.5 4 9.5 7 11 9.5C12.5 7 12.5 4 11 1Z"
                stroke="#D98A1F"
                strokeWidth="1.2"
              />
              <path
                d="M11 9.5C8 8 5.5 6 4.5 3.5C7 4 9.5 6 11 9.5Z"
                stroke="#D98A1F"
                strokeWidth="1.1"
              />
              <path
                d="M11 9.5C14 8 16.5 6 17.5 3.5C15 4 12.5 6 11 9.5Z"
                stroke="#D98A1F"
                strokeWidth="1.1"
              />
              <path d="M5 12H17" stroke="#D98A1F" strokeOpacity="0.6" strokeWidth="1" />
            </svg>
            <span className="font-mono-telemetry text-[8px] uppercase tracking-[0.2em] text-[#FBE6C2]">
              {region === "indian"
                ? "BHARAT ARCHIVE"
                : category?.split(" ")[0] || "FOLIO"}
            </span>
          </div>

          {/* Centered Editorial Title */}
          <div className="my-auto px-1">
            <h4 className="line-clamp-4 font-editorial text-lg font-bold leading-snug tracking-tight text-[#FBF6EE]">
              {title}
            </h4>
          </div>

          {/* Bottom Author Attribution */}
          <div className="border-t border-[#D98A1F]/30 pt-2">
            <p className={`line-clamp-1 text-[11px] font-medium ${cloth.accent}`}>
              {author}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
