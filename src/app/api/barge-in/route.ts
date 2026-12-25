import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { normalizeLanguageKey } from "@/lib/languages";
import {
  embedWithGemma,
  generateBargeInReply,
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
      synthesizeAudio = String(form.get("synthesizeAudio") ?? "true") !== "false";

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
        { error: "Please provide a spoken audio clip or typed counter-argument." },
        { status: 400 }
      );
    }

    const preset = getPresetById(bookId);
    const resolvedTitle = bookTitle || preset?.title || "Book Chapter";
    const resolvedSummary = chapterSummary || preset?.summary || "";
    const baseChunks: BookChunk[] =
      preset?.chunks ??
      (excerptMarkdown ? chunkMarkdownText(excerptMarkdown) : []);

    // Run EmbeddingGemma 2 retrieval (cached chunk vectors + query vector) in parallel with Sarvam Prism!
    const { chunkEmbeddingCache } = await import("@/lib/cache");
    const { hasSarvamApiKey } = await import("@/lib/sarvam");

    let chunksWithEmbeddings = baseChunks;
    let queryEmbedding: number[] | undefined;

    if (hasSarvamApiKey() && baseChunks.length > 0) {
      let cachedVecs = chunkEmbeddingCache.get(bookId);
      const needsChunkEmbeds = !cachedVecs && !baseChunks[0]?.embedding;

      const [chunkEmbedRes, queryEmbedRes] = await Promise.all([
        needsChunkEmbeds
          ? embedWithGemma({
              inputs: baseChunks.map((c) => c.content),
              mode: "document",
              title: resolvedTitle,
            })
          : Promise.resolve(null),
        embedWithGemma({
          inputs: [userTranscript],
          mode: "query",
        }),
      ]);

      if (chunkEmbedRes) {
        telemetry.push(chunkEmbedRes.telemetry);
        if (chunkEmbedRes.result.embeddings.length === baseChunks.length) {
          cachedVecs = chunkEmbedRes.result.embeddings;
          chunkEmbeddingCache.set(bookId, cachedVecs);
        }
      }
      if (queryEmbedRes.telemetry.status === "live") {
        telemetry.push(queryEmbedRes.telemetry);
        queryEmbedding = queryEmbedRes.result.embeddings[0];
      }
      if (cachedVecs) {
        chunksWithEmbeddings = baseChunks.map((c, idx) => ({
          ...c,
          embedding: cachedVecs![idx],
        }));
      }
    }

    // Retrieve top-2 grounded chunks (cosine similarity + lexical hybrid)
    const topChunks = retrieveTopChunks(
      userTranscript,
      chunksWithEmbeddings,
      queryEmbedding,
      2
    );
    const groundedContext = topChunks
      .map((c) => `[${c.section}] ${c.content}`)
      .join("\n\n");

    const prismRes = await scoreWithPrism({
      bookTitle: resolvedTitle,
      chapterSummary: resolvedSummary,
      currentTurnText,
      groundedContext,
      userTranscript,
    });

    telemetry.push(prismRes.telemetry);

    // Step 3: Steer Sarvam 105B Conversations using Prism probabilities + citation
    const replyRes = await generateBargeInReply({
      bookTitle: resolvedTitle,
      language,
      userTranscript,
      prismScores: prismRes.result,
      topChunks,
      currentTurnText,
    });
    telemetry.push(replyRes.telemetry);

    // Step 4: Synthesize host comeback with Bulbul V4 Flash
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
      routingDirective: replyRes.result.routingDirective,
      hostSpeaker: replyRes.result.hostSpeaker,
      hostSpeakerName: replyRes.result.hostSpeakerName,
      hostReply: replyRes.result.hostReply,
      citation: replyRes.result.citation,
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
          error instanceof Error ? error.message : "Failed to process barge-in",
      },
      { status: 500 }
    );
  }
}
