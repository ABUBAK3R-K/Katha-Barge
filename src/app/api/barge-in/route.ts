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
  parseKeytermsSafe,
  readJsonBodySafe,
} from "@/lib/security";
import type {
  BargeInResponse,
  BookChunk,
  LanguageStyleMode,
  SupportedLanguageKey,
  TelemetryEvent,
} from "@/lib/types";
import { chunkMarkdownText, retrieveTopChunks } from "@/lib/vector";

export const maxDuration = 60;

const MAX_AUDIO_BYTES = 3_500_000;
const MAX_TRANSCRIPT_CHARS = 1000;

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, "barge-in", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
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

      const audioFile = form.get("audio") as File | null;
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
        if (audioFile.size > MAX_AUDIO_BYTES) {
          return NextResponse.json(
            { error: "Audio clip exceeds 3.5 MB limit." },
            { status: 413 }
          );
        }
        const buf = Buffer.from(await audioFile.arrayBuffer());
        const sttRes = await transcribeWithSaaras({
          audioBuffer: buf,
          filename: audioFile.name || "barge-in.webm",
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
    const baseChunks: BookChunk[] = excerptMarkdown
      ? chunkMarkdownText(excerptMarkdown)
      : preset?.chunks ?? [];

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
    const groundedContext = initialTopChunks
      .map((c) => `[${c.section}] ${c.content}`)
      .join("\n\n");

    const needsChunkEmbeds =
      hasSarvamApiKey() &&
      baseChunks.length > 0 &&
      !validCachedVecs &&
      !baseChunks[0]?.embedding;

    // Immediately after transcription, run in parallel:
    // 1) sarvam-prism (/v2/systemone) comprehension probabilities
    // 2) sarvam-105b-conversations punchy host comeback grounded in book chunks
    // 3) embeddinggemma-2 vector grounding / cache warming
    const [prismRes, replyRes, chunkEmbedRes, queryEmbedRes] = await Promise.all([
      scoreWithPrism({
        bookTitle: resolvedTitle,
        chapterSummary: resolvedSummary,
        currentTurnText,
        groundedContext,
        userTranscript,
      }),
      generateBargeInReply({
        bookTitle: resolvedTitle,
        language,
        styleMode,
        userTranscript,
        topChunks: initialTopChunks,
        currentTurnText,
      }),
      needsChunkEmbeds
        ? embedWithGemma({
            inputs: baseChunks.slice(0, 24).map((c) => c.content),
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

    telemetry.push(prismRes.telemetry);
    telemetry.push(replyRes.telemetry);
    if (replyRes.result.purityTelemetry) {
      telemetry.push(replyRes.result.purityTelemetry);
    }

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

    const prismRouting = determinePrismDirective(prismRes.result);
    const citationChunk = finalTopChunks[0];

    let audioBase64: string | undefined;
    let audioMimeType: string | undefined;

    if (synthesizeAudio && replyRes.result.hostReply) {
      const ttsRes = await synthesizeSpeechWithBulbul({
        text: replyRes.result.hostReply,
        language,
        speaker: replyRes.result.hostSpeaker,
      });
      telemetry.push(ttsRes.telemetry);
      if (ttsRes.result.audioBase64) {
        audioBase64 = ttsRes.result.audioBase64;
        audioMimeType = ttsRes.result.mimeType;
      }
    }

    const responseBody: BargeInResponse = {
      userTranscript,
      prismScores: prismRes.result,
      prismLatencyMs: prismRes.telemetry.latency_ms,
      routingDirective: prismRouting.directive,
      hostSpeaker: replyRes.result.hostSpeaker,
      hostSpeakerName: replyRes.result.hostSpeakerName,
      hostReply: replyRes.result.hostReply,
      citation: citationChunk
        ? {
            section: citationChunk.section,
            quote: citationChunk.content.slice(0, 200) + "...",
          }
        : replyRes.result.citation,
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
