import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { chunkEmbeddingCache } from "@/lib/cache";
import { normalizeLanguageKey } from "@/lib/languages";
import {
  determinePrismDirective,
  embedWithGemma,
  generateBargeInReply,
  hasSarvamApiKey,
  scoreWithPrism,
  synthesizeSpeechWithBulbul,
  transcribeWithSaaras,
} from "@/lib/sarvam";
import type {
  BargeInResponse,
  BookChunk,
  SupportedLanguageKey,
  TelemetryEvent,
} from "@/lib/types";
import { chunkMarkdownText, retrieveTopChunks } from "@/lib/vector";

export async function POST(req: NextRequest) {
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
    let synthesizeAudio = true;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const audioFile = form.get("audio") as File | null;
      bookId = String(form.get("bookId") || "arthashastra");
      bookTitle = String(form.get("bookTitle") || "");
      chapterSummary = String(form.get("chapterSummary") || "");
      currentTurnText = String(form.get("currentTurnText") || "");
      excerptMarkdown = String(form.get("excerptMarkdown") || "");
      language = normalizeLanguageKey(String(form.get("language") || "hi"));
      synthesizeAudio =
        String(form.get("synthesizeAudio") ?? "true") !== "false";

      try {
        const rawKeyterms = form.get("keyterms");
        if (typeof rawKeyterms === "string" && rawKeyterms.trim()) {
          keyterms = JSON.parse(rawKeyterms);
        }
      } catch {
        keyterms = [];
      }

      const preset = getPresetById(bookId);
      if (keyterms.length === 0 && preset) {
        keyterms = preset.keyterms;
      }

      const textFallback = String(form.get("transcript") || "").trim();
      if (audioFile && audioFile.size > 0) {
        const buf = Buffer.from(await audioFile.arrayBuffer());
        const sttRes = await transcribeWithSaaras({
          audioBuffer: buf,
          filename: audioFile.name || "barge-in.webm",
          mimeType: audioFile.type || "audio/webm",
          language,
          keyterms,
        });
        telemetry.push(sttRes.telemetry);
        userTranscript = sttRes.result.transcript || textFallback;
      } else {
        userTranscript = textFallback;
      }
    } else {
      const body = await req.json();
      userTranscript = String(body?.transcript || "").trim();
      bookId = String(body?.bookId || "arthashastra");
      bookTitle = String(body?.bookTitle || "");
      chapterSummary = String(body?.chapterSummary || "");
      currentTurnText = String(body?.currentTurnText || "");
      excerptMarkdown = String(body?.excerptMarkdown || "");
      keyterms = Array.isArray(body?.keyterms) ? body.keyterms : [];
      language = normalizeLanguageKey(body?.language);
      synthesizeAudio = body?.synthesizeAudio !== false;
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
    const baseChunks: BookChunk[] =
      preset?.chunks ??
      (excerptMarkdown ? chunkMarkdownText(excerptMarkdown) : []);

    // Fast hybrid chunk retrieval using cached embeddings if already warmed
    const cachedVecs = chunkEmbeddingCache.get(bookId);
    const chunksWithCachedEmbeddings = cachedVecs
      ? baseChunks.map((c, idx) => ({ ...c, embedding: cachedVecs[idx] }))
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
      !cachedVecs &&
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
        userTranscript,
        topChunks: initialTopChunks,
        currentTurnText,
      }),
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

    telemetry.push(prismRes.telemetry);
    telemetry.push(replyRes.telemetry);

    let finalTopChunks = initialTopChunks;
    if (chunkEmbedRes) {
      telemetry.push(chunkEmbedRes.telemetry);
      if (chunkEmbedRes.result.embeddings.length === baseChunks.length) {
        chunkEmbeddingCache.set(bookId, chunkEmbedRes.result.embeddings);
      }
    }
    if (queryEmbedRes && queryEmbedRes.telemetry.status === "live") {
      telemetry.push(queryEmbedRes.telemetry);
      const latestVecs = chunkEmbeddingCache.get(bookId);
      const embeddedChunks = latestVecs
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

    // Synthesize host comeback with Bulbul V4 Flash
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
