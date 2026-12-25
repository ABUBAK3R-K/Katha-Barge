import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { debateCache } from "@/lib/cache";
import { getLanguageConfig, normalizeLanguageKey } from "@/lib/languages";
import {
  generateDebateWithSarvam105B,
  translateDebateWithMayura,
  withTelemetry,
} from "@/lib/sarvam";
import type { DebateScript, TelemetryEvent } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const bookId = String(body?.bookId || "arthashastra");
    const targetLang = normalizeLanguageKey(body?.language);
    const forceRegenerate = Boolean(body?.forceRegenerate);

    const preset = getPresetById(bookId);
    const cacheKey = `${bookId}:${targetLang}`;
    const telemetryEvents: TelemetryEvent[] = [];

    // 1. Check in-memory cache first (1,000-credit guardrail)
    if (!forceRegenerate && debateCache.has(cacheKey)) {
      const cached = debateCache.get(cacheKey)!;
      const { telemetry } = await withTelemetry(
        "mayura:v1",
        "/cache/debate",
        async () => ({
          data: true,
          status: "cached",
          detail: `Cache hit for ${bookId} (${targetLang}) — 0 credits used`,
        })
      );
      telemetryEvents.push(telemetry);
      return NextResponse.json({ script: cached, telemetry: telemetryEvents });
    }

    // 2. If it's a preset and Hindi (base script), serve preset directly with 0 credits
    if (preset && !forceRegenerate && targetLang === "hi") {
      const langConfig = getLanguageConfig("hi");
      const script: DebateScript = {
        bookId: preset.id,
        language: "hi",
        turns: preset.baseScript.map((t) => ({
          ...t,
          speakerName: langConfig.hosts[t.speaker].name,
        })),
        keyterms: preset.keyterms,
        summary: preset.summary,
        generatedBy: "cache",
      };
      debateCache.set(cacheKey, script);
      const { telemetry } = await withTelemetry(
        "sarvam-105b",
        "/presets/cached",
        async () => ({
          data: true,
          status: "cached",
          detail: `Pre-cached Hinglish script (${preset.id}) — 0 credits used`,
        })
      );
      telemetryEvents.push(telemetry);
      return NextResponse.json({ script, telemetry: telemetryEvents });
    }

    // 3. If it's a preset and another Indian language, adapt the cached Hinglish script via Mayura v1
    if (preset && !forceRegenerate) {
      const { result: adaptedTurns, telemetry } =
        await translateDebateWithMayura({
          turns: preset.baseScript,
          sourceLanguage: "hi",
          targetLanguage: targetLang,
        });
      telemetryEvents.push(telemetry);

      const script: DebateScript = {
        bookId: preset.id,
        language: targetLang,
        turns: adaptedTurns,
        keyterms: preset.keyterms,
        summary: preset.summary,
        generatedBy: telemetry.status === "live" ? "mayura:v1" : "fallback",
      };
      if (telemetry.status === "live") {
        debateCache.set(cacheKey, script);
      }
      return NextResponse.json({ script, telemetry: telemetryEvents });
    }

    // 4. Custom book excerpt or forced regeneration -> call Sarvam 105B
    const bookTitle = String(body?.title || preset?.title || "Uploaded Chapter");
    const bookAuthor = String(body?.author || preset?.author || "Author");
    const excerptMarkdown = String(
      body?.excerptMarkdown || preset?.excerptMarkdown || ""
    );

    if (!excerptMarkdown.trim()) {
      return NextResponse.json(
        { error: "Missing excerptMarkdown or valid preset bookId." },
        { status: 400 }
      );
    }

    const { result, telemetry } = await generateDebateWithSarvam105B({
      bookTitle,
      bookAuthor,
      excerptMarkdown,
      language: targetLang,
    });
    telemetryEvents.push(telemetry);

    const script: DebateScript = {
      bookId,
      language: targetLang,
      turns: result.turns,
      keyterms: result.keyterms,
      summary: result.summary,
      generatedBy: telemetry.status === "live" ? "sarvam-105b" : "fallback",
    };

    if (telemetry.status === "live") {
      debateCache.set(cacheKey, script);
    }

    return NextResponse.json({ script, telemetry: telemetryEvents });
  } catch (error) {
    console.error("[/api/debate/generate] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate debate script",
      },
      { status: 500 }
    );
  }
}
