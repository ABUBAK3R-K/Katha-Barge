import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ttsCache } from "@/lib/cache";
import { normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import { synthesizeSpeechWithBulbul, withTelemetry } from "@/lib/sarvam";
import { readJsonBodySafe } from "@/lib/security";
import type { HostId } from "@/lib/types";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "tts", 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const parsedBody = await readJsonBodySafe<{
      text?: string;
      speaker?: string;
      language?: string;
    }>(req);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const body = parsedBody.data;
    const clippedText = String(body.text || "").trim().slice(0, 2400);
    const speaker: HostId = body.speaker === "host_b" ? "host_b" : "host_a";
    const language = normalizeLanguageKey(body.language);

    if (!clippedText) {
      return NextResponse.json(
        { error: "Text is required for TTS synthesis." },
        { status: 400 }
      );
    }

    const cacheKey = createHash("sha256")
      .update(`${language}:${speaker}:${clippedText}`)
      .digest("hex");

    const cached = ttsCache.get(cacheKey);
    if (cached) {
      const { telemetry } = await withTelemetry(
        "bulbul:v4-flash",
        "/cache/tts",
        async () => ({
          data: true,
          status: "cached",
          detail: `Cached Bulbul audio (${cached.speakerId})`,
        })
      );
      return NextResponse.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        speakerId: cached.speakerId,
        telemetry,
      });
    }

    const { result, telemetry } = await synthesizeSpeechWithBulbul({
      text: clippedText,
      language,
      speaker,
    });

    if (result.audioBase64 && telemetry.status === "live") {
      ttsCache.set(cacheKey, {
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        speakerId: result.speakerId,
      });
    }

    return NextResponse.json({
      audioBase64: result.audioBase64,
      mimeType: result.mimeType,
      speakerId: result.speakerId,
      telemetry,
    });
  } catch (error) {
    console.error("[/api/tts] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to synthesize audio",
      },
      { status: 500 }
    );
  }
}
