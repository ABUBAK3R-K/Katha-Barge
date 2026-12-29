import { NextRequest, NextResponse } from "next/server";
import { normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import { dictateWithSarvam } from "@/lib/sarvam";
import {
  isAcceptedAudioMime,
  parseKeytermsSafe,
  readJsonBodySafe,
  sanitizeFilename,
} from "@/lib/security";

export const maxDuration = 30;
const MAX_AUDIO_BYTES = 3_500_000;

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "marginalia", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let rawText = "";
    let audioBuffer: Buffer | undefined;
    let filename = "marginalia.webm";
    let mimeType = "audio/webm";
    let language = normalizeLanguageKey("hi");
    let keyterms: string[] = [];

    if (contentType.includes("multipart/form-data")) {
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
      language = normalizeLanguageKey(String(form.get("language") || "hi"));
      rawText = String(form.get("text") || "").trim().slice(0, 1500);
      keyterms = parseKeytermsSafe(form.get("keyterms"));

      if (audioFile && audioFile.size > 0) {
        if (!isAcceptedAudioMime(audioFile.type)) {
          return NextResponse.json(
            { error: "Unsupported audio format." },
            { status: 415 }
          );
        }
        if (audioFile.size > MAX_AUDIO_BYTES) {
          return NextResponse.json(
            { error: "Voice note exceeds 3.5 MB limit." },
            { status: 413 }
          );
        }
        audioBuffer = Buffer.from(await audioFile.arrayBuffer());
        filename = sanitizeFilename(audioFile.name, "marginalia.webm");
        mimeType = audioFile.type || "audio/webm";
      }
    } else {
      const parsedBody = await readJsonBodySafe<{
        text?: string;
        language?: string;
        keyterms?: unknown;
      }>(req);
      if (!parsedBody.ok) {
        return NextResponse.json({ error: parsedBody.error }, { status: 400 });
      }
      const body = parsedBody.data;
      rawText = String(body.text || "").trim().slice(0, 1500);
      language = normalizeLanguageKey(body.language);
      keyterms = parseKeytermsSafe(body.keyterms);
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

    if (!result.editedText.trim()) {
      return NextResponse.json({ error: "No speech recognized. Please type your note." }, { status: 422 });
    }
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
