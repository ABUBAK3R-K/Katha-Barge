import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { chunkEmbeddingCache } from "@/lib/cache";
import { normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  determinePrismDirective,
  embedWithGemma,
  generateBargeInReply,
  hasSarvamApiKey,
  scoreWithPrism,
  synthesizeSpeechWithBulbul,
  transcribeWithSaaras,
} from "@/lib/sarvam";
import {
  hashShort,
  isAcceptedAudioMime,
  parseKeytermsSafe,
  readJsonBodySafe,
  sanitizeFilename,
} from "@/lib/security";
import type {
  BargeInResponse,
  BookChunk,
  LanguageStyleMode,
  SupportedLanguageKey,
  TelemetryEvent,
} from "@/lib/types";
import { chunkMarkdownText, retrieveTopChunks, evidenceSpans, localEvidence } from "@/lib/vector";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 3_500_000;
const MAX_TRANSCRIPT_CHARS = 1000;

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "barge-in", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    const telemetry: TelemetryEvent[] = [];

    let userTranscript = "";
    let bookId = "arthashastra";
    let bookTitle = "";
    let chapterSummary = "";
    let currentTurnText = "";
    let excerptMarkdown = "";
    let keyterms: string[] = [];
    let language: SupportedLanguageKey = "hi";
    let styleMode: LanguageStyleMode = "pure_regional";
    let synthesizeAudio = true;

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
      bookId = String(form.get("bookId") || "arthashastra");
      bookTitle = String(form.get("bookTitle") || "");
      chapterSummary = String(form.get("chapterSummary") || "");
      currentTurnText = String(form.get("currentTurnText") || "");
      excerptMarkdown = String(form.get("excerptMarkdown") || "").slice(0, 12000);
      language = normalizeLanguageKey(String(form.get("language") || "hi"));
      styleMode =
        String(form.get("styleMode") || "pure_regional") === "codemix"
          ? "codemix"
          : "pure_regional";
      synthesizeAudio =
        String(form.get("synthesizeAudio") ?? "true") !== "false";

      keyterms = parseKeytermsSafe(form.get("keyterms"));
      const preset = getPresetById(bookId);
      if (keyterms.length === 0 && preset) {
        keyterms = preset.keyterms;
      }

      const textFallback = String(form.get("transcript") || "")
        .trim()
        .slice(0, MAX_TRANSCRIPT_CHARS);
      if (audioFile && audioFile.size > 0) {
        if (!isAcceptedAudioMime(audioFile.type)) {
          return NextResponse.json(
            { error: "Unsupported audio format." },
            { status: 415 }
          );
        }
        if (audioFile.size > MAX_AUDIO_BYTES) {
          return NextResponse.json(
            { error: "Audio clip exceeds 3.5 MB limit." },
            { status: 413 }
          );
        }
        const buf = Buffer.from(await audioFile.arrayBuffer());
        const sttRes = await transcribeWithSaaras({
          audioBuffer: buf,
          filename: sanitizeFilename(audioFile.name, "barge-in.webm"),
          mimeType: audioFile.type || "audio/webm",
          language,
          keyterms,
        });
        telemetry.push(sttRes.telemetry);
        userTranscript = (sttRes.result.transcript || textFallback).slice(
          0,
          MAX_TRANSCRIPT_CHARS
        );
      } else {
        userTranscript = textFallback;
      }
    } else {
      const parsedBody = await readJsonBodySafe<{
        transcript?: string;
        bookId?: string;
        bookTitle?: string;
        chapterSummary?: string;
        currentTurnText?: string;
        excerptMarkdown?: string;
        keyterms?: unknown;
        language?: string;
        styleMode?: string;
        synthesizeAudio?: boolean;
      }>(req);

      if (!parsedBody.ok) {
        return NextResponse.json({ error: parsedBody.error }, { status: 400 });
      }
      const body = parsedBody.data;
      userTranscript = String(body.transcript || "")
        .trim()
        .slice(0, MAX_TRANSCRIPT_CHARS);
      bookId = String(body.bookId || "arthashastra");
      bookTitle = String(body.bookTitle || "");
      chapterSummary = String(body.chapterSummary || "");
      currentTurnText = String(body.currentTurnText || "");
      excerptMarkdown = String(body.excerptMarkdown || "").slice(0, 12000);
      keyterms = parseKeytermsSafe(body.keyterms);
      language = normalizeLanguageKey(body.language);
      styleMode =
        body.styleMode === "codemix" ? "codemix" : "pure_regional";
      synthesizeAudio = body.synthesizeAudio !== false;
    }

    if (!userTranscript) {
      return NextResponse.json(
        {
          error:
            "Please provide a spoken audio clip or typed counter-argument.",
        },
        { status: 400 }
      );
    }

    const preset = getPresetById(bookId);
    const resolvedTitle = bookTitle || preset?.title || "Book Chapter";
    const resolvedSummary = chapterSummary || preset?.summary || "";
    const source = excerptMarkdown || preset?.excerptMarkdown || "";
    const baseChunks: BookChunk[] = chunkMarkdownText(source).slice(0, 24);

    const chunkKey = `${bookId}:${hashShort(
      baseChunks.map((c) => c.content).join("|")
    )}`;
    const cachedVecs = chunkEmbeddingCache.get(chunkKey);
    const validCachedVecs =
      cachedVecs && cachedVecs.length === baseChunks.length
        ? cachedVecs
        : undefined;

    const chunksWithCachedEmbeddings = validCachedVecs
      ? baseChunks.map((c, idx) => ({ ...c, embedding: validCachedVecs[idx] }))
      : baseChunks;
    const initialTopChunks = retrieveTopChunks(
      userTranscript,
      chunksWithCachedEmbeddings,
      undefined,
      2
    );
    const needsChunkEmbeds =
      hasSarvamApiKey() &&
      baseChunks.length > 0 &&
      !validCachedVecs &&
      !baseChunks[0]?.embedding;

    const [chunkEmbedRes, queryEmbedRes] = await Promise.all([
      needsChunkEmbeds
        ? embedWithGemma({
            inputs: baseChunks.map((c) => c.content),
            mode: "document",
            title: resolvedTitle,
          })
        : Promise.resolve(null),
      hasSarvamApiKey() && baseChunks.length > 0
        ? embedWithGemma({
            inputs: [userTranscript],
            mode: "query",
          })
        : Promise.resolve(null),
    ]);



    let finalTopChunks = initialTopChunks;
    if (chunkEmbedRes) {
      telemetry.push(chunkEmbedRes.telemetry);
      if (chunkEmbedRes.result.embeddings.length === baseChunks.length) {
        chunkEmbeddingCache.set(chunkKey, chunkEmbedRes.result.embeddings);
      }
    }
    if (queryEmbedRes && queryEmbedRes.telemetry.status === "live") {
      telemetry.push(queryEmbedRes.telemetry);
      const latestVecs = chunkEmbeddingCache.get(chunkKey);
      const embeddedChunks =
        latestVecs && latestVecs.length === baseChunks.length
          ? baseChunks.map((c, idx) => ({ ...c, embedding: latestVecs[idx] }))
          : chunksWithCachedEmbeddings;
      finalTopChunks = retrieveTopChunks(
        userTranscript,
        embeddedChunks,
        queryEmbedRes.result.embeddings[0],
        2
      );
    }

    const local = localEvidence(source, initialTopChunks, userTranscript);
    const spans = local ? [local] : evidenceSpans(source, finalTopChunks, userTranscript);
    const passages = spans.map(span => span.quote);
    const prismRes = passages.length ? await scoreWithPrism({
      bookTitle: resolvedTitle, chapterSummary: resolvedSummary,
      currentTurnText, groundedContext: passages.join("\n"), userTranscript,
    }) : null;
    if (prismRes) telemetry.push(prismRes.telemetry);
    const unrelated = prismRes?.telemetry.status === "live" && !prismRes.result;
    const replyRes = !unrelated && passages.length && hasSarvamApiKey()
      ? await generateBargeInReply({
          bookTitle: resolvedTitle, language, styleMode, userTranscript, passages,
          prismScores: prismRes?.result ?? undefined, currentTurnText,
        }).catch(() => null)
      : null;
    if (replyRes) {
      telemetry.push(replyRes.telemetry);
      if (replyRes.result.purityTelemetry) telemetry.push(replyRes.result.purityTelemetry);
    }
    const live = replyRes?.telemetry.status === "live" ? replyRes.result : null;
    const citation = live ? spans[live.evidenceIndex ?? -1] : replyRes || unrelated ? undefined : local;
    const scores = live && citation ? prismRes?.result ?? null : null;
    const hostReply = live?.hostReply ?? (citation
      ? "Live reply unavailable. Compare your idea with this matching passage."
      : "No supporting passage found. Try a specific term from the excerpt.");
    const hostSpeaker = live?.hostSpeaker ?? "host_b";

    let audioBase64: string | undefined;
    let audioMimeType: string | undefined;

    if (synthesizeAudio && live) {
      try {
        const ttsRes = await synthesizeSpeechWithBulbul({
          text: hostReply,
          language,
          speaker: hostSpeaker,
        });
        telemetry.push(ttsRes.telemetry);
        if (ttsRes.result.audioBase64) {
          audioBase64 = ttsRes.result.audioBase64;
          audioMimeType = ttsRes.result.mimeType;
        }
      } catch (ttsErr) {
        telemetry.push({
          id: `tts-fallback-${Date.now()}`,
          product: "bulbul:v4-flash",
          endpoint: "/text-to-speech",
          latency_ms: 0,
          status: "fallback",
          detail:
            ttsErr instanceof Error
              ? `TTS skipped (${ttsErr.message.slice(0, 80)})`
              : "TTS unavailable — browser voice fallback",
          timestamp: new Date().toISOString(),
        });
      }
    }

    const responseBody: BargeInResponse = {
      userTranscript,
      prismScores: scores,
      prismLatencyMs: scores && prismRes ? prismRes.telemetry.latency_ms : null,
      routingDirective: scores ? determinePrismDirective(scores).directive : null,
      responseMode: live ? "live" : citation ? "preview" : "unsupported",
      hostSpeaker,
      hostSpeakerName: live?.hostSpeakerName ?? "Source check",
      hostReply, citation,
      audioBase64,
      audioMimeType,
      telemetry,
    };

    return NextResponse.json(responseBody);
  } catch (error) {
    console.error("[/api/barge-in] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process barge-in",
      },
      { status: 500 }
    );
  }
}
