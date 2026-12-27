"use client";

import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import type { SupportedLanguageKey } from "@/lib/types";

interface LanguageSwitcherProps {
  activeLanguage: SupportedLanguageKey;
  isSwitching: boolean;
  onSelect: (lang: SupportedLanguageKey) => void;
}

export function LanguageSwitcher({
  activeLanguage,
  isSwitching,
  onSelect,
}: LanguageSwitcherProps) {
  return (
    <div className="rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9]/95 px-3 py-2.5 shadow-[0_1px_2px_rgba(22,33,62,0.04)]">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#62564B]">
          10 Indian Languages + EN-IN · Mayura v1 &amp; Bulbul V4 Flash
        </span>
        <span className="font-mono-telemetry text-[10px] font-medium text-[#1B6B63]">
          {isSwitching ? "Translating…" : "1-Click Flip"}
        </span>
      </div>
      <div
        className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5D8C5] bg-[#F3E9D8]/70 p-1"
        role="tablist"
        aria-label="Select broadcast language"
      >
        {SUPPORTED_LANGUAGES.map((lang) => {
          const isActive = lang.key === activeLanguage;
          return (
            <button
              key={lang.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={isSwitching}
              onClick={() => onSelect(lang.key)}
              title={`${lang.englishName} (${lang.nativeName}) · ${lang.codeMixLabel} · REST: ${lang.restCode}${lang.key === "or" ? ` / Dictate: ${lang.realtimeCode}` : ""}`}
              className={`group relative flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                isActive
                  ? "bg-[#16213E] text-[#FBF6EE] shadow-sm ring-1 ring-[#D98A1F]/40"
                  : "text-[#62564B] hover:bg-[#FFFDF9] hover:text-[#16213E]"
              } ${isSwitching ? "cursor-wait opacity-70" : "cursor-pointer"}`}
            >
              <span className="font-mono-telemetry text-[11px] font-semibold tracking-tight">
                {lang.shortCode}
              </span>
              <span
                className={`hidden text-[11px] sm:inline ${
                  isActive ? "text-[#F3E9D8]" : "text-[#62564B]/85"
                }`}
              >
                {lang.nativeName}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
