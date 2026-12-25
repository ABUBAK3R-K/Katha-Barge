import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ttsCache } from "@/lib/cache";
import { normalizeLanguageKey } from "@/lib/languages";
import { synthesizeSpeechWithBulbul, withTelemetry } from "@/lib/sarvam";
import type { HostId } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = String(body?.text || "").trim();
    const speaker: HostId = body?.speaker === "host_b" ? "host_b" : "host_a";
    const language = normalizeLanguageKey(body?.language);

    if (!text) {
      return NextResponse.json(
        { error: "Text is required for TTS synthesis." },
        { status: 400 }
      );
    }

    const cacheKey = createHash("sha256")
      .update(`${language}:${speaker}:${text}`)
      .digest("hex");

    if (ttsCache.has(cacheKey)) {
      const cached = ttsCache.get(cacheKey)!;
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
      text,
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
