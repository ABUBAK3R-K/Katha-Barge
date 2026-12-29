"use client";

import { BookOpen, FileUp, Flame, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import type { BookPreset } from "@/lib/types";

interface PresetSelectorProps {
  presets: BookPreset[];
  activeBookId: string;
  bossFightProgress: number | null; // 0..100
  onSelectPreset: (preset: BookPreset) => void;
  onUploadFile: (file: File) => Promise<void>;
  onTriggerBossFight: () => void;
  isIngesting: boolean;
}

export function PresetSelector({
  presets,
  activeBookId,
  bossFightProgress,
  onSelectPreset,
  onUploadFile,
  onTriggerBossFight,
  isIngesting,
}: PresetSelectorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const unlocked = bossFightProgress !== null && bossFightProgress >= 75;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await onUploadFile(files[0]);
  };

  return (
    <aside className="flex h-full flex-col gap-4 rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9]/95 p-4 shadow-[0_1px_2px_rgba(22,33,62,0.04)]">
      {/* Section 1: Book Presets */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#62564B]">
            <BookOpen className="h-3.5 w-3.5 text-[#99351F]" />
            Curated Library
          </span>
          <span className="font-mono-telemetry rounded-full border border-[#D98A1F]/30 bg-[#F3E9D8] px-2 py-0.5 text-[10px] text-[#62564B]">
            0-Credit Cache
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {presets.map((preset) => {
            const active = preset.id === activeBookId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`group w-full rounded-xl border p-3 text-left transition-all ${
                  active
                    ? "border-[#D98A1F] bg-[#FDF2EC] shadow-sm"
                    : "border-[#E5D8C5] bg-[#FBF6EE]/70 hover:border-[#D98A1F]/55 hover:bg-white"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      active
                        ? "bg-[#C84B31]/15 text-[#99351F]"
                        : "bg-[#F3E9D8] text-[#62564B]"
                    }`}
                  >
                    {preset.badge}
                  </span>
                  {active && (
                    <span className="h-2 w-2 rounded-full bg-[#C84B31]" />
                  )}
                </div>
                <h3 className="font-editorial text-sm font-semibold leading-snug text-[#16213E]">
                  {preset.title}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#62564B]">
                  {preset.author} · {preset.category}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Upload PDF / Scan (Document AI Ready) */}
      <div className="border-t border-[#E5D8C5] pt-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#62564B]">
            Upload Page / PDF
          </span>
          <span className="font-mono-telemetry text-[10px] text-[#62564B]">
            sarvam-vision-v1
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-3.5 text-center transition-colors ${
            dragOver
              ? "border-[#C84B31] bg-[#FDF2EC]"
              : "border-[#D98A1F]/45 bg-[#FBF6EE] hover:border-[#C84B31]/70 hover:bg-[#FFFDF9]"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,.png,.jpg,.jpeg"
            className="hidden"
            onChange={(e) => {
              const files = e.target.files;
              void handleFiles(files).finally(() => {
                if (fileInputRef.current) fileInputRef.current.value = "";
              });
            }}
          />
          {isIngesting ? (
            <>
              <Loader2 className="mb-1.5 h-5 w-5 animate-spin text-[#99351F]" />
              <p className="text-xs font-medium text-[#16213E]">
                Parsing & generating debate…
              </p>
            </>
          ) : (
            <>
              <FileUp className="mb-1.5 h-5 w-5 text-[#99351F]" />
              <p className="text-xs font-medium text-[#16213E]">
                Drop .md/.txt or scanned page
              </p>
              <p className="mt-0.5 text-[10px] text-[#62564B]">
                Document AI OCR + 105B Script
              </p>
            </>
          )}
        </div>
      </div>

      {/* Section 3: Memory Boss Fight Status */}
      <div className="mt-auto rounded-xl border border-[#E5D8C5] bg-[#FBF6EE] p-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#16213E]">
            <Flame
              className={`h-3.5 w-3.5 ${
                unlocked ? "text-[#1B6B63]" : "text-[#99351F]"
              }`}
            />
            Memory Boss Fight
          </span>
          <span className="font-mono-telemetry text-xs font-semibold text-[#16213E]">
            {bossFightProgress === null ? "Unscored" : Math.round(bossFightProgress) + "%"}
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5D8C5]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              unlocked ? "bg-[#1B6B63]" : "bg-[#C84B31]"
            }`}
            style={{ width: `${Math.min(100, Math.max(0, bossFightProgress ?? 0))}%` }}
          />
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-[#62564B]">
          {unlocked
            ? "Prism readiness above threshold. Ready for 3 rapid-fire counter-arguments."
            : "Unlocks automatically at 75% Prism readiness. Barge in to prove synthesis."}
        </p>

        <button
          type="button"
          onClick={onTriggerBossFight}
          className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
            unlocked
              ? "bg-[#1B6B63] text-[#FBF6EE] hover:bg-[#14534D]"
              : "border border-[#E5D8C5] bg-white text-[#16213E] hover:border-[#C84B31] hover:text-[#99351F]"
          }`}
        >
          {unlocked ? (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              Enter Boss Fight
            </>
          ) : (
            <>
              <ShieldAlert className="h-3.5 w-3.5" />
              Practice Boss Challenge
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
