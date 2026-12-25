import { NextRequest, NextResponse } from "next/server";
import { normalizeLanguageKey } from "@/lib/languages";
import {
  embedWithGemma,
  generateDebateWithSarvam105B,
  parseDocumentWithVision,
} from "@/lib/sarvam";
import type { BookPreset, TelemetryEvent } from "@/lib/types";
import { chunkMarkdownText } from "@/lib/vector";

/**
 * Day 3 Route: Document AI (`sarvam-vision-v1`) + Token Factory (`embeddinggemma-2`) + `sarvam-105b`
 * Supports immediate .txt/.md parsing and typed `sarvam-vision-v1` stub for PDF/image scans.
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const telemetry: TelemetryEvent[] = [];

    let fileName = "custom-chapter.md";
    let fileBuffer: Buffer | undefined;
    let mimeType = "application/pdf";
    let rawText = "";
    let language = normalizeLanguageKey("hi");

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      language = normalizeLanguageKey(String(form.get("language") || "hi"));
      rawText = String(form.get("text") || "");

      if (file) {
        fileName = file.name;
        mimeType = file.type || "application/pdf";
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".txt") || lower.endsWith(".md")) {
          rawText = await file.text();
        } else {
          fileBuffer = Buffer.from(await file.arrayBuffer());
        }
      }
    } else {
      const body = await req.json();
      fileName = String(body?.fileName || "custom-chapter.md");
      rawText = String(body?.text || "");
      language = normalizeLanguageKey(body?.language);
    }

    const visionRes = await parseDocumentWithVision({
      fileName,
      fileBuffer,
      mimeType,
      language,
      rawTextFallback: rawText,
    });
    telemetry.push(visionRes.telemetry);

    const chunks = chunkMarkdownText(visionRes.result.markdown, 240);
    const title = fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
    const embedRes = await embedWithGemma({
      inputs: chunks.map((c) => c.content),
      mode: "document",
      title,
    });
    telemetry.push(embedRes.telemetry);

    const embeddedChunks = chunks.map((c, idx) => ({
      ...c,
      embedding: embedRes.result.embeddings[idx],
    }));

    const debateRes = await generateDebateWithSarvam105B({
      bookTitle: title,
      bookAuthor: "Uploaded Reader Excerpt",
      excerptMarkdown: visionRes.result.markdown,
      language,
    });
    telemetry.push(debateRes.telemetry);

    const customPreset: BookPreset = {
      id: `custom-${Date.now()}`,
      title,
      author: "Uploaded Excerpt",
      category: "Custom Document",
      subtitle: `${visionRes.result.pagesParsed} page(s) · ${visionRes.result.languageParam}`,
      badge: "Document AI",
      excerptMarkdown: visionRes.result.markdown,
      summary: debateRes.result.summary,
      keyterms: debateRes.result.keyterms,
      chunks: embeddedChunks,
      sampleBargeIns: [
        {
          label: "Challenge Thesis",
          prompt: `Is the main claim in ${title} actually practical under real-world constraints?`,
          expectedMode: "deep_synthesis",
        },
      ],
      baseScript: debateRes.result.turns,
    };

    return NextResponse.json({
      preset: customPreset,
      script: {
        bookId: customPreset.id,
        language,
        turns: debateRes.result.turns,
        keyterms: debateRes.result.keyterms,
        summary: debateRes.result.summary,
        generatedBy:
          debateRes.telemetry.status === "live" ? "sarvam-105b" : "fallback",
      },
      telemetry,
    });
  } catch (error) {
    console.error("[/api/ingest] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Document ingestion failed",
      },
      { status: 500 }
    );
  }
}
