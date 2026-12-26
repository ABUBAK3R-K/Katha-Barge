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
    <div className="rounded-2xl border border-[#E4DDD0] bg-white/90 px-3 py-2 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#625F58]">
          10 Indian Languages + EN-IN · Mayura v1 &amp; Bulbul V4 Flash
        </span>
        <span className="font-mono-telemetry text-[10px] text-[#625F58]">
          {isSwitching ? "Translating…" : "1-Click Flip"}
        </span>
      </div>
      <div
        className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E4DDD0] bg-[#F3EFE7] p-1"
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
              className={`group relative flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-all ${
                isActive
                  ? "bg-[#141413] text-[#FAF8F5] shadow-sm"
                  : "text-[#625F58] hover:bg-[#FAF8F5] hover:text-[#141413]"
              } ${isSwitching ? "cursor-wait opacity-70" : "cursor-pointer"}`}
            >
              <span className="font-mono-telemetry text-[11px] font-semibold tracking-tight">
                {lang.shortCode}
              </span>
              <span
                className={`hidden text-[11px] sm:inline ${
                  isActive ? "text-[#FAF8F5]/85" : "text-[#625F58]/85"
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
