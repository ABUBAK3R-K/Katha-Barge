import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { debateCache } from "@/lib/cache";
import { getLanguageConfig, normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  generateDebateWithSarvam105B,
  translateDebateWithMayura,
  withTelemetry,
} from "@/lib/sarvam";
import { hashShort, readJsonBodySafe } from "@/lib/security";
import type {
  DebateScript,
  LanguageStyleMode,
  TelemetryEvent,
} from "@/lib/types";

export const maxDuration = 60;

function summarizePurity(turns: DebateScript["turns"]) {
  const reports = turns
    .map((t) => t.purityReport)
    .filter((r): r is NonNullable<typeof r> => Boolean(r));
  if (reports.length === 0) return undefined;
  const avgRaw =
    reports.reduce((acc, r) => acc + r.rawLatinRatio, 0) / reports.length;
  const avgFinal =
    reports.reduce((acc, r) => acc + r.finalLatinRatio, 0) / reports.length;
  return {
    avgRawLatinRatio: Number(avgRaw.toFixed(4)),
    avgFinalLatinRatio: Number(avgFinal.toFixed(4)),
    turnsPurified: reports.filter((r) => r.purified).length,
  };
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "debate-generate", 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const parsedBody = await readJsonBodySafe<{
      bookId?: string;
      language?: string;
      styleMode?: string;
      title?: string;
      author?: string;
      excerptMarkdown?: string;
    }>(req);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }
    const body = parsedBody.data;
    const bookId = String(body.bookId || "arthashastra");
    const targetLang = normalizeLanguageKey(body.language);
    const styleMode: LanguageStyleMode =
      body.styleMode === "codemix" ? "codemix" : "pure_regional";

    const preset = getPresetById(bookId);
    const excerptMarkdown = String(
      body.excerptMarkdown || preset?.excerptMarkdown || ""
    ).slice(0, 12000);
    const cacheKey = preset
      ? `${bookId}:${targetLang}:${styleMode}`
      : `${bookId}:${hashShort(excerptMarkdown)}:${targetLang}:${styleMode}`;
    const telemetryEvents: TelemetryEvent[] = [];

    if (debateCache.has(cacheKey)) {
      const cached = debateCache.get(cacheKey)!;
      const { telemetry } = await withTelemetry(
        "mayura:v1",
        "/cache/debate",
        async () => ({
          data: true,
          status: "cached",
          detail: `Cache hit for ${cacheKey} — 0 credits used`,
        })
      );
      telemetryEvents.push(telemetry);
      return NextResponse.json({ script: cached, telemetry: telemetryEvents });
    }

    if (preset && targetLang === "hi" && styleMode === "codemix") {
      const langConfig = getLanguageConfig("hi");
      const script: DebateScript = {
        bookId: preset.id,
        language: "hi",
        styleMode,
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

    if (preset) {
      const {
        result: adaptedTurns,
        purityTelemetry,
        telemetry,
      } = await translateDebateWithMayura({
        turns: preset.baseScript,
        sourceLanguage: targetLang === "hi" ? "auto" : "hi",
        targetLanguage: targetLang,
        styleMode,
      });
      telemetryEvents.push(telemetry, ...purityTelemetry);

      const script: DebateScript = {
        bookId: preset.id,
        language: targetLang,
        styleMode,
        turns: adaptedTurns,
        keyterms: preset.keyterms,
        summary: preset.summary,
        puritySummary: summarizePurity(adaptedTurns),
        generatedBy: telemetry.status === "live" ? "mayura:v1" : "fallback",
      };
      if (telemetry.status === "live") {
        debateCache.set(cacheKey, script);
      }
      return NextResponse.json({ script, telemetry: telemetryEvents });
    }

    if (!excerptMarkdown.trim()) {
      return NextResponse.json(
        { error: "Missing excerptMarkdown or valid preset bookId." },
        { status: 400 }
      );
    }

    const bookTitle = String(body.title || "Uploaded Chapter").slice(0, 200);
    const bookAuthor = String(body.author || "Author").slice(0, 120);

    const { result, telemetry } = await generateDebateWithSarvam105B({
      bookTitle,
      bookAuthor,
      excerptMarkdown,
      language: targetLang,
      styleMode,
      fastMode: true,
    });
    telemetryEvents.push(telemetry, ...result.purityTelemetry);

    const script: DebateScript = {
      bookId,
      language: targetLang,
      styleMode,
      turns: result.turns,
      keyterms: result.keyterms,
      summary: result.summary,
      puritySummary: summarizePurity(result.turns),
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
