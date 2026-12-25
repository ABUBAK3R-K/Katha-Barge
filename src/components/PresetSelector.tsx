"use client";

import { BookOpen, FileUp, Flame, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import type { BookPreset } from "@/lib/types";

interface PresetSelectorProps {
  presets: BookPreset[];
  activeBookId: string;
  bossFightProgress: number; // 0..100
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

  const unlocked = bossFightProgress >= 75;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await onUploadFile(files[0]);
  };

  return (
    <aside className="flex h-full flex-col gap-4 rounded-2xl border border-[#E4DDD0] bg-white/85 p-4 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
      {/* Section 1: Book Presets */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#625F58]">
            <BookOpen className="h-3.5 w-3.5 text-[#E85D04]" />
            Curated Library
          </span>
          <span className="font-mono-telemetry rounded-full bg-[#F3EFE7] px-2 py-0.5 text-[10px] text-[#625F58]">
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
                    ? "border-[#E85D04] bg-[#FFF8F3] shadow-sm"
                    : "border-[#E4DDD0] bg-[#FAF8F5]/70 hover:border-[#C9BFA9] hover:bg-white"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      active
                        ? "bg-[#E85D04]/15 text-[#E85D04]"
                        : "bg-[#EFEAE0] text-[#625F58]"
                    }`}
                  >
                    {preset.badge}
                  </span>
                  {active && (
                    <span className="h-2 w-2 rounded-full bg-[#E85D04]" />
                  )}
                </div>
                <h3 className="font-editorial text-sm font-semibold leading-snug text-[#141413]">
                  {preset.title}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#625F58]">
                  {preset.author} · {preset.category}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Upload PDF / Scan (Document AI Ready) */}
      <div className="border-t border-[#E4DDD0] pt-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#625F58]">
            Upload Page / PDF
          </span>
          <span className="font-mono-telemetry text-[10px] text-[#625F58]">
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
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-3.5 text-center transition-colors ${
            dragOver
              ? "border-[#E85D04] bg-[#FFF8F3]"
              : "border-[#CFC6B5] bg-[#FAF8F5] hover:border-[#E85D04]/70 hover:bg-[#FFFBF7]"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,.png,.jpg,.jpeg"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          {isIngesting ? (
            <>
              <Loader2 className="mb-1.5 h-5 w-5 animate-spin text-[#E85D04]" />
              <p className="text-xs font-medium text-[#141413]">
                Parsing & generating debate…
              </p>
            </>
          ) : (
            <>
              <FileUp className="mb-1.5 h-5 w-5 text-[#E85D04]" />
              <p className="text-xs font-medium text-[#141413]">
                Drop `.md`/`.txt` or scanned page
              </p>
              <p className="mt-0.5 text-[10px] text-[#625F58]">
                Document AI OCR + 105B Script
              </p>
            </>
          )}
        </div>
      </div>

      {/* Section 3: Memory Boss Fight Status */}
      <div className="mt-auto rounded-xl border border-[#E4DDD0] bg-[#FAF8F5] p-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#141413]">
            <Flame
              className={`h-3.5 w-3.5 ${
                unlocked ? "text-[#10B981]" : "text-[#E85D04]"
              }`}
            />
            Memory Boss Fight
          </span>
          <span className="font-mono-telemetry text-xs font-semibold text-[#141413]">
            {Math.round(bossFightProgress)}%
          </span>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E4DDD0]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              unlocked ? "bg-[#10B981]" : "bg-[#E85D04]"
            }`}
            style={{ width: `${Math.min(100, Math.max(4, bossFightProgress))}%` }}
          />
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-[#625F58]">
          {unlocked
            ? "75%+ retention verified! Ready for 3 rapid-fire counter-arguments."
            : "Unlocks automatically at 75% Prism readiness. Barge in to prove synthesis."}
        </p>

        <button
          type="button"
          onClick={onTriggerBossFight}
          className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
            unlocked
              ? "bg-[#10B981] text-white hover:bg-[#059669]"
              : "border border-[#E4DDD0] bg-white text-[#141413] hover:border-[#E85D04] hover:text-[#E85D04]"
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
