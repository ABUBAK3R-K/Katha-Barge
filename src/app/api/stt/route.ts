import { NextRequest, NextResponse } from "next/server";
import { normalizeLanguageKey } from "@/lib/languages";
import { transcribeWithSaaras } from "@/lib/sarvam";

/**
 * Day 2 Route: Saaras V4 Speech-to-Text (`saaras:v4`)
 * Uses `mode: "codemix"`, chapter `keyterms` (up to 50), and `od-IN` for Odia REST STT.
 */
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const audioFile = form.get("audio") as File | null;
    const language = normalizeLanguageKey(String(form.get("language") || "hi"));

    let keyterms: string[] = [];
    try {
      const raw = form.get("keyterms");
      if (typeof raw === "string" && raw.trim()) {
        keyterms = JSON.parse(raw);
      }
    } catch {
      keyterms = [];
    }

    if (!audioFile || audioFile.size === 0) {
      return NextResponse.json(
        { error: "Audio file is required under form field 'audio'." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await audioFile.arrayBuffer());
    const { result, telemetry } = await transcribeWithSaaras({
      audioBuffer: buffer,
      filename: audioFile.name || "recording.webm",
      mimeType: audioFile.type || "audio/webm",
      language,
      keyterms,
    });

    return NextResponse.json({
      transcript: result.transcript,
      detectedLanguage: result.detectedLanguage,
      telemetry,
    });
  } catch (error) {
    console.error("[/api/stt] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Saaras V4 STT failed",
      },
      { status: 500 }
    );
  }
}
