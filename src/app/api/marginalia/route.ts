import { NextRequest, NextResponse } from "next/server";
import { normalizeLanguageKey } from "@/lib/languages";
import { dictateWithSarvam } from "@/lib/sarvam";

/**
 * Day 3 Route: Sarvam Dictate (`dictate-v1-2026-11-05` via `POST /v2/dictate`)
 * Accepts either multipart audio (`audio` file) or JSON text fallback (`text`).
 * Note: Uses `or-IN` for Odia via `getSarvamLangCode(lang, "dictate")`.
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let rawText = "";
    let audioBuffer: Buffer | undefined;
    let filename = "marginalia.webm";
    let mimeType = "audio/webm";
    let language = normalizeLanguageKey("hi");
    let keyterms: string[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const audioFile = form.get("audio") as File | null;
      language = normalizeLanguageKey(String(form.get("language") || "hi"));
      rawText = String(form.get("text") || "").trim();

      try {
        const rawTerms = form.get("keyterms");
        if (typeof rawTerms === "string" && rawTerms.trim()) {
          keyterms = JSON.parse(rawTerms);
        }
      } catch {
        keyterms = [];
      }

      if (audioFile && audioFile.size > 0) {
        audioBuffer = Buffer.from(await audioFile.arrayBuffer());
        filename = audioFile.name || "marginalia.webm";
        mimeType = audioFile.type || "audio/webm";
      }
    } else {
      const body = await req.json();
      rawText = String(body?.text || "").trim();
      language = normalizeLanguageKey(body?.language);
      keyterms = Array.isArray(body?.keyterms) ? body.keyterms : [];
    }

    if (!rawText && (!audioBuffer || audioBuffer.length === 0)) {
      return NextResponse.json(
        { error: "Note text or voice recording is required." },
        { status: 400 }
      );
    }

    const { result, telemetry } = await dictateWithSarvam({
      rawText,
      audioBuffer,
      filename,
      mimeType,
      language,
      keyterms,
    });

    return NextResponse.json({
      editedText: result.editedText,
      rawTranscript: result.rawTranscript,
      appliedTerms: result.appliedTerms,
      telemetry,
    });
  } catch (error) {
    console.error("[/api/marginalia] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Dictate marginalia failed",
      },
      { status: 500 }
    );
  }
}
