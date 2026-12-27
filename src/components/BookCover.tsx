"use client";

import { ArtisanBookCover } from "@/components/ArtisanBookCover";

interface BookCoverProps {
  title: string;
  author: string;
  coverUrl?: string | null;
  category?: string;
  region?: "indian" | "global";
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

export function BookCover({
  title,
  author,
  coverUrl,
  category,
  region,
  size = "md",
  className = "",
}: BookCoverProps) {
  const mappedSize =
    size === "xs"
      ? "xs"
      : size === "sm"
        ? "sm"
        : size === "lg"
          ? "hero"
          : "card";

  return (
    <ArtisanBookCover
      title={title}
      author={author}
      coverUrl={coverUrl}
      category={category}
      region={region}
      size={mappedSize}
      className={className}
    />
  );
}
