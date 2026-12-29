import dns from "node:dns";
import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { debateCache } from "@/lib/cache";
import { splitBookIntoChapters } from "@/lib/chapters";
import { getLanguageConfig, normalizeLanguageKey } from "@/lib/languages";
import { LIBRARY_CATALOG } from "@/lib/library";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  embedWithGemma,
  generateDebateWithSarvam105B,
  hasSarvamApiKey,
  parseDocumentWithVision,
  translateDebateWithMayura,
  withTelemetry,
} from "@/lib/sarvam";
import {
  hashShort,
  isAllowedExternalBookUrl,
  parseKeytermsSafe,
  readBufferWithByteCap,
  readJsonBodySafe,
  readTextWithByteCap,
  safeFetchExternalUrl,
} from "@/lib/security";
import type {
  BookPreset,
  DebateScript,
  LanguageStyleMode,
  TelemetryEvent,
} from "@/lib/types";
import { chunkMarkdownText } from "@/lib/vector";
import type { BookChapter, LibraryBook } from "@/types/book";

dns.setDefaultResultOrder("ipv4first");

export const maxDuration = 60;

const MAX_REMOTE_TEXT_BYTES = 2_000_000;
const MAX_REMOTE_PDF_BYTES = 4_000_000;

async function fetchTextBounded(url: string, timeoutMs = 10000): Promise<string> {
  const res = await safeFetchExternalUrl(url, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return readTextWithByteCap(res, MAX_REMOTE_TEXT_BYTES);
}

async function fetchWikisourceText(url: string): Promise<string> {
  try {
    const raw = await fetchTextBounded(url, 8000);
    const data = JSON.parse(raw) as {
      query?: { pages?: Record<string, { extract?: string }> };
    };
    const pages = data?.query?.pages || {};
    const firstPage = Object.values(pages)[0];
    return firstPage?.extract || "";
  } catch {
    return "";
  }
}

async function fetchOpenLibraryDetails(
  url: string,
  book: LibraryBook
): Promise<string> {
  try {
    const raw = await fetchTextBounded(url, 6000);
    const work = JSON.parse(raw) as {
      description?: string | { value?: string };
      subjects?: string[];
      excerpts?: Array<{ excerpt?: string }>;
    };
    const desc =
      typeof work?.description === "string"
        ? work.description
        : work?.description?.value || book.description;
    const subjects = Array.isArray(work?.subjects)
      ? work.subjects.slice(0, 12).join(", ")
      : (book.subtags || []).join(", ");
    const excerpts = Array.isArray(work?.excerpts)
      ? work.excerpts
          .map((e) => e.excerpt)
          .filter(Boolean)
          .join("\n\n")
      : "";
    return `# ${book.title}\nBy ${book.author}\n\n## Overview & Themes\n${desc}\n\n## Core Subjects\n${subjects}\n\n${excerpts ? `## Book Excerpt\n${excerpts}` : ""}`.trim();
  } catch {
    return `# ${book.title}\nBy ${book.author}\n\n## Book-Club Deep Discussion Context\n${book.description}\n\n## Key Concepts\n${(book.keyterms || []).join(", ")}`;
  }
}

async function fetchArxivAbstract(
  url: string,
  book: LibraryBook
): Promise<string> {
  try {
    const xml = await fetchTextBounded(url, 6000);
    const m = xml.match(/<summary[^>]*>([\s\S]*?)<\/summary>/);
    const summary = m ? m[1].replace(/\s+/g, " ").trim() : book.description;
    return `# ${book.title}\nAuthors: ${book.author}\n\n## Abstract & Core Thesis\n${summary}\n\n## Key Concepts\n${(book.subtags || []).join(", ")}`;
  } catch {
    return `# ${book.title}\nAuthors: ${book.author}\n\n## Abstract & Core Thesis\n${book.description}`;
  }
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "load-book", 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many book loads. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const parsedBody = await readJsonBodySafe<{
      book?: Partial<LibraryBook>;
      chapterIndex?: unknown;
      language?: string;
      styleMode?: string;
      ingestPdf?: boolean;
    }>(req);

    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const rawBook = parsedBody.data.book;
    if (!rawBook || typeof rawBook.title !== "string" || !rawBook.title.trim()) {
      return NextResponse.json(
        { error: "A valid book payload with title is required." },
        { status: 400 }
      );
    }

    const resolvedId = String(rawBook.id || `book-${hashShort(rawBook.title)}`);
    const catalogMatch = LIBRARY_CATALOG.find((item) => item.id === resolvedId);

    const sanitizedChapters: BookChapter[] | undefined = Array.isArray(
      rawBook.chapters
    )
      ? rawBook.chapters
          .filter(
            (c): c is BookChapter =>
              Boolean(c) &&
              typeof c === "object" &&
              typeof (c as { content?: unknown }).content === "string" &&
              (c as { content: string }).content.trim().length > 0
          )
          .slice(0, 30)
          .map((c, idx) => ({
            id: typeof c.id === "string" ? c.id.slice(0, 48) : `ch-${idx + 1}`,
            title:
              typeof c.title === "string" && c.title.trim()
                ? c.title.trim().slice(0, 120)
                : `Chapter ${idx + 1}`,
            content: c.content.slice(0, 20_000),
          }))
      : undefined;

    const book: LibraryBook = catalogMatch
      ? {
          ...catalogMatch,
          chapters:
            sanitizedChapters && sanitizedChapters.length > 0
              ? sanitizedChapters
              : undefined,
        }
      : {
          id: resolvedId,
          title: rawBook.title.trim().slice(0, 200),
          author: String(rawBook.author || "Featured Author").slice(0, 120),
          coverUrl:
            typeof rawBook.coverUrl === "string" ? rawBook.coverUrl : null,
          category: rawBook.category || "Trending & Popular Now",
          subtags: Array.isArray(rawBook.subtags)
            ? rawBook.subtags.map(String).slice(0, 8)
            : [],
          region: rawBook.region === "indian" ? "indian" : "global",
          language: String(rawBook.language || "en"),
          source: rawBook.source || "openlibrary",
          accessType: rawBook.accessType || "discussion_mode",
          textUrl:
            typeof rawBook.textUrl === "string" &&
            isAllowedExternalBookUrl(rawBook.textUrl)
              ? rawBook.textUrl
              : undefined,
          pdfUrl:
            typeof rawBook.pdfUrl === "string" &&
            isAllowedExternalBookUrl(rawBook.pdfUrl)
              ? rawBook.pdfUrl
              : undefined,
          description: String(
            rawBook.description ||
              `Explore ${rawBook.title} in Katha-Barge Studio.`
          ).slice(0, 2000),
          chapters:
            sanitizedChapters && sanitizedChapters.length > 0
              ? sanitizedChapters
              : undefined,
          keyterms: parseKeytermsSafe(rawBook.keyterms),
          presetId:
            typeof rawBook.presetId === "string" ? rawBook.presetId : undefined,
        };

    const rawIdx = Number(parsedBody.data.chapterIndex ?? 0);
    const chapterIndex = Number.isFinite(rawIdx) ? Math.max(0, Math.floor(rawIdx)) : 0;
    const language = normalizeLanguageKey(parsedBody.data.language);
    const styleMode: LanguageStyleMode =
      parsedBody.data.styleMode === "codemix" ? "codemix" : "pure_regional";
    const ingestPdf = Boolean(parsedBody.data.ingestPdf);

    const telemetry: TelemetryEvent[] = [];

    // Case 1: Curated flagship preset
    const preset = getPresetById(book.presetId || book.id);
    if (preset) {
      const presetCacheKey = `${preset.id}:${language}:${styleMode}`;
      let script = debateCache.get(presetCacheKey);

      if (!script) {
        if (language === "hi" && styleMode === "codemix") {
          const langConfig = getLanguageConfig("hi");
          script = {
            bookId: preset.id,
            language: "hi",
            styleMode,
            turns: preset.baseScript.map((t) => ({
              ...t,
              speakerName: langConfig.hosts[t.speaker].name,
            })),
            keyterms: preset.keyterms,
            summary: preset.summary,
            generatedBy: "cache",
          };
          debateCache.set(presetCacheKey, script);
        } else {
          const adapted = await translateDebateWithMayura({
            turns: preset.baseScript,
            sourceLanguage: language === "hi" ? "auto" : "hi",
            targetLanguage: language,
            styleMode,
          });
          telemetry.push(adapted.telemetry, ...adapted.purityTelemetry);
          script = {
            bookId: preset.id,
            language,
            styleMode,
            turns: adapted.result,
            keyterms: preset.keyterms,
            summary: preset.summary,
            generatedBy:
              adapted.telemetry.status === "live" ? "mayura:v1" : "fallback",
          };
          if (adapted.telemetry.status === "live") {
            debateCache.set(presetCacheKey, script);
          }
        }
      } else {
        const { telemetry: cacheTel } = await withTelemetry(
          "mayura:v1",
          "/cache/load-book",
          async () => ({
            data: true,
            status: "cached",
            detail: `Cached preset script (${presetCacheKey})`,
          })
        );
        telemetry.push(cacheTel);
      }

      return NextResponse.json({
        preset,
        book,
        chapters: [
          {
            id: "ch-1",
            title: preset.subtitle,
            content: preset.excerptMarkdown,
          },
        ],
        activeChapterIndex: 0,
        script,
        telemetry,
      });
    }

    // Case 2: Fetch chapters from validated allowlisted source
    let chapters: BookChapter[] = book.chapters || [];
    let resolvedAccessType = book.accessType;

    if (chapters.length === 0) {
      if (book.source === "gutendex" && book.textUrl) {
        try {
          const fetchTel = await withTelemetry(
            "sarvam-105b",
            "/library/gutendex",
            async () => {
              const raw = await fetchTextBounded(book.textUrl!, 10000);
              return {
                data: raw,
                status: "cached",
                detail: `Fetched full text (${Math.round(raw.length / 1024)} KB)`,
              };
            }
          );
          telemetry.push(fetchTel.telemetry);
          chapters = splitBookIntoChapters(fetchTel.result, book.title);
          resolvedAccessType =
            chapters.length > 0 ? "full_text" : "discussion_mode";
        } catch {
          chapters = [];
          resolvedAccessType = "discussion_mode";
        }
      } else if (book.source === "wikisource" && book.textUrl) {
        const wikiText = await fetchWikisourceText(book.textUrl);
        chapters =
          wikiText.trim().length > 200
            ? splitBookIntoChapters(wikiText, book.title)
            : [];
        resolvedAccessType =
          chapters.length > 0 ? "full_text" : "discussion_mode";
      } else if (
        (book.source === "arxiv" || book.source === "doab") &&
        book.pdfUrl &&
        ingestPdf &&
        hasSarvamApiKey()
      ) {
        try {
          const pdfRes = await safeFetchExternalUrl(book.pdfUrl, {
            signal: AbortSignal.timeout(10000),
          });
          if (!pdfRes.ok) throw new Error(`PDF HTTP ${pdfRes.status}`);
          const buf = await readBufferWithByteCap(pdfRes, MAX_REMOTE_PDF_BYTES);
          const vision = await parseDocumentWithVision({
            fileName: `${book.id}.pdf`,
            fileBuffer: buf,
            mimeType: "application/pdf",
            language,
          });
          telemetry.push(vision.telemetry);
          chapters = splitBookIntoChapters(vision.result.markdown, book.title);
          resolvedAccessType = "open_pdf";
        } catch {
          resolvedAccessType = "discussion_mode";
          const fallbackMd =
            book.source === "arxiv" && book.textUrl
              ? await fetchArxivAbstract(book.textUrl, book)
              : `# ${book.title}\nBy ${book.author}\n\n${book.description}`;
          chapters = [
            {
              id: "ch-1",
              title: "Abstract & Core Arguments",
              content: fallbackMd,
            },
          ];
        }
      } else if (book.source === "arxiv" && book.textUrl) {
        const md = await fetchArxivAbstract(book.textUrl, book);
        chapters = [
          { id: "ch-1", title: "Abstract & Core Thesis", content: md },
        ];
        resolvedAccessType = "discussion_mode";
      } else if (book.source === "openlibrary" && book.textUrl) {
        const md = await fetchOpenLibraryDetails(book.textUrl, book);
        chapters = [
          { id: "ch-1", title: "Book-Club Discussion", content: md },
        ];
        resolvedAccessType = "discussion_mode";
      }
    }

    if (chapters.length === 0) {
      chapters = [
        {
          id: "ch-1",
          title: "Book-Club Overview",
          content: `# ${book.title}\nBy ${book.author}\n\n${book.description}\n\nKey concepts: ${book.keyterms.join(", ")}`,
        },
      ];
      resolvedAccessType = "discussion_mode";
    }

    const safeIdx = Math.min(chapterIndex, chapters.length - 1);
    const activeChapter = chapters[safeIdx];
    const chapterMarkdown = (activeChapter.content || book.description).slice(
      0,
      9000
    );

    const chunks = chunkMarkdownText(chapterMarkdown, 220);
    const cacheKey = `${book.id}:ch${safeIdx}:${hashShort(chapterMarkdown)}:${resolvedAccessType}:${language}:${styleMode}`;
    const cachedScript = debateCache.get(cacheKey);

    if (cachedScript) {
      const { telemetry: cacheTel } = await withTelemetry(
        "sarvam-105b-conversations",
        "/cache/load-book",
        async () => ({
          data: true,
          status: "cached",
          detail: `Cached book script (${cacheKey})`,
        })
      );
      telemetry.push(cacheTel);

      const loadedPreset: BookPreset = {
        id: book.id,
        title: book.title,
        author: book.author,
        category: book.category,
        subtitle: `${activeChapter.title} · ${book.source.toUpperCase()}`,
        badge:
          resolvedAccessType === "full_text"
            ? "Chapter excerpt"
            : resolvedAccessType === "open_pdf"
              ? "Open PDF / Paper"
              : "Book Club Discussion",
        excerptMarkdown: chapterMarkdown,
        summary: cachedScript.summary,
        keyterms: cachedScript.keyterms,
        chunks,
        sampleBargeIns: [
          {
            label: "Challenge Thesis",
            prompt: `Where does ${book.title} break down in real-world practice?`,
            expectedMode: "deep_synthesis",
          },
          {
            label: "Test Misconception",
            prompt: `${book.title} argues you should always ignore constraints and rely purely on theory.`,
            expectedMode: "core_misconception > 65%",
          },
        ],
        baseScript: cachedScript.turns,
      };

      return NextResponse.json({
        preset: loadedPreset,
        book: { ...book, accessType: resolvedAccessType },
        chapters: chapters.map((c) => ({
          id: c.id,
          title: c.title,
          content: c.content.slice(0, 4000),
        })),
        activeChapterIndex: safeIdx,
        script: cachedScript,
        telemetry,
      });
    }

    const [embedRes, debateRes] = await Promise.all([
      chunks.length > 0
        ? embedWithGemma({
            inputs: chunks.map((c) => c.content),
            mode: "document",
            title: book.title,
          })
        : Promise.resolve(null),
      generateDebateWithSarvam105B({
        bookTitle: `${book.title} (${activeChapter.title})`,
        bookAuthor: book.author,
        excerptMarkdown: chapterMarkdown,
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

    const mergedKeyterms = Array.from(
      new Set([...(book.keyterms || []), ...debateRes.result.keyterms])
    ).slice(0, 50);

    const loadedPreset: BookPreset = {
      id: book.id,
      title: book.title,
      author: book.author,
      category: book.category,
      subtitle: `${activeChapter.title} · ${book.source.toUpperCase()}`,
      badge:
        resolvedAccessType === "full_text"
          ? "Chapter excerpt"
          : resolvedAccessType === "open_pdf"
            ? "Open PDF / Paper"
            : "Book Club Discussion",
      excerptMarkdown: chapterMarkdown,
      summary: debateRes.result.summary,
      keyterms: mergedKeyterms,
      chunks: embeddedChunks,
      sampleBargeIns: [
        {
          label: "Challenge Thesis",
          prompt: `Where does ${book.title} break down in real-world practice?`,
          expectedMode: "deep_synthesis",
        },
        {
          label: "Test Misconception",
          prompt: `${book.title} argues you should always ignore constraints and rely purely on theory.`,
          expectedMode: "core_misconception > 65%",
        },
      ],
      baseScript: debateRes.result.turns,
    };

    const script: DebateScript = {
      bookId: book.id,
      language,
      styleMode,
      turns: debateRes.result.turns,
      keyterms: mergedKeyterms,
      summary: debateRes.result.summary,
      generatedBy:
        debateRes.telemetry.status === "live" ? "sarvam-105b" : "fallback",
    };

    if (debateRes.telemetry.status === "live") {
      debateCache.set(cacheKey, script);
    }

    return NextResponse.json({
      preset: loadedPreset,
      book: { ...book, accessType: resolvedAccessType },
      chapters: chapters.map((c) => ({
        id: c.id,
        title: c.title,
        content: c.content.slice(0, 4000),
      })),
      activeChapterIndex: safeIdx,
      script,
      telemetry,
    });
  } catch (error) {
    console.error("[/api/library/load-book] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to load book",
      },
      { status: 500 }
    );
  }
}
