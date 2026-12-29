import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import { transcribeWithSaaras } from "@/lib/sarvam";
import {
  isAcceptedAudioMime,
  parseKeytermsSafe,
  sanitizeFilename,
} from "@/lib/security";

export const maxDuration = 30;
const MAX_AUDIO_BYTES = 3_500_000;

/**
 * Day 2 Route: Barge-In Speech-to-Text (`saaras:v4`)
 * Uses `mode: "codemix"`, up to 50 chapter `keyterms`, and `od-IN` for Odia REST STT.
 */
export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "barge-in-stt", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form data." },
        { status: 400 }
      );
    }

    const rawAudio = form.get("audio");
    if (rawAudio && !(rawAudio instanceof File)) {
      return NextResponse.json(
        { error: "Form field 'audio' must be a valid audio file." },
        { status: 400 }
      );
    }
    const audioFile = rawAudio instanceof File ? rawAudio : null;
    const bookId = String(form.get("bookId") || "");
    const language = normalizeLanguageKey(String(form.get("language") || "hi"));

    let keyterms = parseKeytermsSafe(form.get("keyterms"));
    if (keyterms.length === 0 && bookId) {
      const preset = getPresetById(bookId);
      if (preset) keyterms = preset.keyterms.slice(0, 50);
    }

    if (!audioFile || audioFile.size === 0) {
      return NextResponse.json(
        { error: "Audio file is required under form field 'audio'." },
        { status: 400 }
      );
    }
    if (!isAcceptedAudioMime(audioFile.type)) {
      return NextResponse.json(
        { error: "Unsupported audio MIME type." },
        { status: 415 }
      );
    }
    if (audioFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio file exceeds 3.5 MB limit." },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await audioFile.arrayBuffer());
    const { result, telemetry } = await transcribeWithSaaras({
      audioBuffer: buffer,
      filename: sanitizeFilename(audioFile.name, "barge-in.webm"),
      mimeType: audioFile.type || "audio/webm",
      language,
      keyterms,
    });

    return NextResponse.json({
      transcript: result.transcript,
      detectedLanguage: result.detectedLanguage,
      keytermsInjected: Math.min(keyterms.length, 50),
      telemetry,
    });
  } catch (error) {
    console.error("[/api/barge-in/stt] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Saaras V4 STT failed",
      },
      { status: 500 }
    );
  }
}
