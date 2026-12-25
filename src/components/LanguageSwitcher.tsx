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
    <div
      className="flex items-center gap-1 overflow-x-auto rounded-full border border-[#E4DDD0] bg-[#F3EFE7] p-1"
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
            className={`group relative flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
              isActive
                ? "bg-[#141413] text-[#FAF8F5] shadow-sm"
                : "text-[#625F58] hover:bg-[#FAF8F5] hover:text-[#141413]"
            } ${isSwitching ? "cursor-wait opacity-70" : "cursor-pointer"}`}
          >
            <span className="font-mono-telemetry text-[11px] font-semibold tracking-tight">
              {lang.shortCode}
            </span>
            <span
              className={`hidden text-[11px] xl:inline ${
                isActive ? "text-[#FAF8F5]/80" : "text-[#625F58]/80"
              }`}
            >
              {lang.nativeName}
            </span>
          </button>
        );
      })}
    </div>
  );
}
