"use client";

import { useRef } from "react";
import type { BargeInResponse } from "@/lib/types";

export function SourcePassage({ source, label, citation }: {
  source: string;
  label: string;
  citation?: BargeInResponse["citation"];
}) {
  const mark = useRef<HTMLElement>(null);
  const match = citation && source.slice(citation.start, citation.end) === citation.quote ? citation : null;
  return (
    <div className="mt-3 rounded-xl border border-[#E5D8C5] bg-[#FFFDF9] p-3 text-xs text-[#2B2623]">
      {match && <blockquote className="mb-2 leading-relaxed">
        <strong>{label} · {match.section}</strong>
        <p className="mt-1 break-words">{match.quote}</p>
      </blockquote>}
      <details onToggle={event => {
        if (event.currentTarget.open) mark.current?.scrollIntoView({ block: "center" });
      }}>
        <summary className="cursor-pointer py-1 font-bold text-[#15594F]">
          {match ? "Show in source" : "Read source · " + label}
        </summary>
        <div tabIndex={0} role="region" aria-label="Source passage"
          className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words pr-2 text-sm leading-relaxed">
          {match ? <>{source.slice(0, match.start)}<mark ref={mark} className="bg-[#ffe098] text-[#16213E]">{match.quote}</mark>{source.slice(match.end)}</> : source}
        </div>
      </details>
    </div>
  );
}
