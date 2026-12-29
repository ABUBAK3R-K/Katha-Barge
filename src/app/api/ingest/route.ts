import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  embedWithGemma,
  generateDebateWithSarvam105B,
  parseDocumentWithVision,
} from "@/lib/sarvam";
import { readJsonBodySafe, sanitizeFilename } from "@/lib/security";
import type { BookPreset, LanguageStyleMode, TelemetryEvent } from "@/lib/types";
import { chunkMarkdownText } from "@/lib/vector";

export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 4_000_000;
const MAX_TEXT_CHARS = 20_000;
const ALLOWED_INGEST_EXTS = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".md"];

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "ingest", 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many uploads. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    const telemetry: TelemetryEvent[] = [];

    let fileName = "custom-chapter.md";
    let fileBuffer: Buffer | undefined;
    let mimeType = "application/pdf";
    let rawText = "";
    let language = normalizeLanguageKey("hi");
    let styleMode: LanguageStyleMode = "pure_regional";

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

      const rawFile = form.get("file");
      if (rawFile && !(rawFile instanceof File)) {
        return NextResponse.json(
          { error: "Form field 'file' must be a valid uploaded file." },
          { status: 400 }
        );
      }
      const file = rawFile instanceof File ? rawFile : null;
      language = normalizeLanguageKey(String(form.get("language") || "hi"));
      styleMode =
        String(form.get("styleMode") || "pure_regional") === "codemix"
          ? "codemix"
          : "pure_regional";
      rawText = String(form.get("text") || "").slice(0, MAX_TEXT_CHARS);

      if (file) {
        if (file.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "Uploaded file exceeds 4 MB limit." },
            { status: 413 }
          );
        }
        fileName = sanitizeFilename(file.name, "uploaded-chapter.pdf");
        const lower = fileName.toLowerCase();
        if (!ALLOWED_INGEST_EXTS.some((ext) => lower.endsWith(ext))) {
          return NextResponse.json(
            {
              error:
                "Unsupported file type. Upload a PDF, PNG, JPG, WEBP, MD, or TXT file.",
            },
            { status: 415 }
          );
        }
        mimeType = file.type || "application/pdf";
        if (lower.endsWith(".txt") || lower.endsWith(".md")) {
          rawText = (await file.text()).slice(0, MAX_TEXT_CHARS);
        } else if (file.size > 0) {
          fileBuffer = Buffer.from(await file.arrayBuffer());
          rawText = "";
        }
      }
    } else {
      const parsedBody = await readJsonBodySafe<{
        fileName?: string;
        text?: string;
        language?: string;
        styleMode?: string;
      }>(req);
      if (!parsedBody.ok) {
        return NextResponse.json({ error: parsedBody.error }, { status: 400 });
      }
      const body = parsedBody.data;
      fileName = String(body.fileName || "custom-chapter.md").slice(0, 120);
      rawText = String(body.text || "").slice(0, MAX_TEXT_CHARS);
      language = normalizeLanguageKey(body.language);
      styleMode =
        body.styleMode === "codemix" ? "codemix" : "pure_regional";
    }

    if (!rawText.trim() && (!fileBuffer || fileBuffer.length === 0)) {
      return NextResponse.json(
        { error: "Please upload a PDF, image, or text/markdown chapter." },
        { status: 400 }
      );
    }

    const visionRes = await parseDocumentWithVision({
      fileName,
      fileBuffer,
      mimeType,
      language,
      rawTextFallback: rawText,
    });
    telemetry.push(visionRes.telemetry);

    if (!visionRes.result.markdown.trim()) {
      return NextResponse.json({ error: "No readable text found." }, { status: 422 });
    }
    const chunks = chunkMarkdownText(visionRes.result.markdown, 240).slice(0, 24);
    const title = fileName.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");

    const [embedRes, debateRes] = await Promise.all([
      chunks.length > 0
        ? embedWithGemma({
            inputs: chunks.map((c) => c.content),
            mode: "document",
            title,
          })
        : Promise.resolve(null),
      generateDebateWithSarvam105B({
        bookTitle: title,
        bookAuthor: "Uploaded Reader Excerpt",
        excerptMarkdown: visionRes.result.markdown,
        language,
        styleMode,
        fastMode: true,
      }),
    ]);

    if (embedRes) telemetry.push(embedRes.telemetry);
    telemetry.push(debateRes.telemetry, ...debateRes.result.purityTelemetry);

    const embeddedChunks = chunks.map((c, idx) => ({
      ...c,
      embedding: embedRes?.result.embeddings[idx],
    }));

    const customPreset: BookPreset = {
      id: `custom-${createHash("sha256").update(visionRes.result.markdown).digest("hex").slice(0, 24)}`,
      preview: debateRes.telemetry.status !== "live",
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
        styleMode,
        turns: debateRes.result.turns,
        keyterms: debateRes.result.keyterms,
        summary: debateRes.result.summary,
        generatedBy:
          debateRes.telemetry.status === "live" ? "sarvam-105b" : "fallback",
      },
      telemetry,
    });
  } catch (error) {
    const message = error instanceof Error && error.message.startsWith("OCR ")
      ? error.message : "Could not read the document. Try a clear single page, TXT or Markdown.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
