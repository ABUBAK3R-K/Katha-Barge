import dns from "node:dns";
import { NextRequest, NextResponse } from "next/server";
import { LIBRARY_CATALOG } from "@/lib/library";
import { checkRateLimit } from "@/lib/rateLimit";
import { readTextWithByteCap } from "@/lib/security";
import type { LibraryBook } from "@/types/book";

dns.setDefaultResultOrder("ipv4first");

function clean(s = "") {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function buildKeyterms(title: string, author: string, extra: string[] = []): string[] {
  const words = `${title} ${author} ${extra.join(" ")}`
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return Array.from(new Set([title, author, ...extra.slice(0, 6), ...words])).slice(0, 20);
}

async function searchGutendex(q: string): Promise<LibraryBook[]> {
  const res = await fetch(
    `https://gutendex.com/books?search=${encodeURIComponent(q)}`,
    { signal: AbortSignal.timeout(3000) }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const list = Array.isArray(data?.results) ? data.results : [];
  return list.slice(0, 8).map((item: {
    id: number;
    title: string;
    authors?: { name?: string }[];
    formats?: Record<string, string>;
    subjects?: string[];
    languages?: string[];
    download_count?: number;
  }) => {
    const title = clean(item.title);
    const author = clean(item.authors?.[0]?.name || "Classic Author");
    const textUrl =
      item.formats?.["text/plain; charset=utf-8"] ||
      item.formats?.["text/plain; charset=us-ascii"] ||
      item.formats?.["text/plain"];
    const subjects = (item.subjects || []).slice(0, 3);
    return {
      id: `gutendex-${item.id}`,
      title,
      author,
      coverUrl: item.formats?.["image/jpeg"] || null,
      category: "Fiction & Literary Novels",
      subtags: subjects.map((s) => s.split("--")[0].trim()).filter(Boolean),
      region: /india|sanskrit|tagore/i.test(`${title} ${subjects.join(" ")}`)
        ? "indian"
        : "global",
      language: item.languages?.[0] || "en",
      source: "gutendex",
      accessType: textUrl ? "full_text" : "discussion_mode",
      textUrl,
      description: subjects.length
        ? `Public-domain full text (${subjects.join(", ")}).`
        : `Public-domain classic by ${author}.`,
      keyterms: buildKeyterms(title, author, subjects),
      trendingScore: item.download_count || 100,
    };
  });
}

async function searchOpenLibrary(q: string): Promise<LibraryBook[]> {
  const res = await fetch(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=key,title,author_name,cover_i,subject,first_publish_year,edition_count`,
    { signal: AbortSignal.timeout(3000) }
  );
  if (!res.ok) return [];
  const data = await res.json();
  const docs = Array.isArray(data?.docs) ? data.docs : [];
  return docs
    .filter((d: { title?: string }) => Boolean(d?.title))
    .slice(0, 10)
    .map((d: {
      key?: string;
      title: string;
      author_name?: string[];
      cover_i?: number;
      subject?: string[];
      first_publish_year?: number;
      edition_count?: number;
    }) => {
      const title = clean(d.title);
      const author = clean(d.author_name?.[0] || "Author");
      const workKey = clean(d.key || "").replace(/^\/works\//, "");
      const subjects = (d.subject || []).slice(0, 3);
      return {
        id: `openlibrary-${workKey || title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title,
        author,
        coverUrl: d.cover_i
          ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg?default=false`
          : null,
        category: "Trending & Popular Now",
        subtags: subjects,
        region: /india|indian|hindu|sanskrit/i.test(`${title} ${subjects.join(" ")}`)
          ? "indian"
          : "global",
        language: "en",
        source: "openlibrary",
        accessType: "discussion_mode",
        textUrl: workKey ? `https://openlibrary.org/works/${workKey}.json` : undefined,
        description: `Open Library edition by ${author}${d.first_publish_year ? ` (${d.first_publish_year})` : ""}.`,
        keyterms: buildKeyterms(title, author, subjects),
        trendingScore: d.edition_count ? d.edition_count * 3 : 120,
      };
    });
}

async function searchDoab(q: string): Promise<LibraryBook[]> {
  const res = await fetch(
    `https://directory.doabooks.org/rest/search?query=${encodeURIComponent(q)}&expand=metadata`,
    {
      headers: { Accept: "application/json", "User-Agent": "KathaBarge/1.0" },
      signal: AbortSignal.timeout(3000),
    }
  );
  if (!res.ok) return [];
  const items = await res.json();
  if (!Array.isArray(items)) return [];
  return items.slice(0, 8).map((item: {
    id?: string;
    uuid?: string;
    name?: string;
    handle?: string;
    metadata?: { key: string; value: string }[];
  }) => {
    const meta = item.metadata || [];
    const getMeta = (k: string) => meta.find((m) => m.key === k)?.value || "";
    const title = clean(item.name || getMeta("dc.title") || "DOAB Monograph");
    const author = clean(getMeta("dc.contributor.author") || "Academic Press");
    const desc = clean(getMeta("dc.description.abstract")) || `Open-access book by ${author}.`;
    const pdfUrl =
      getMeta("dc.identifier.uri") ||
      (item.handle ? `https://hdl.handle.net/${item.handle}` : undefined);
    return {
      id: `doab-${item.uuid || item.id || title.slice(0, 20)}`,
      title,
      author,
      coverUrl: null,
      category: "Science, Philosophy & Non-Fiction",
      subtags: ["DOAB", "Open Access"],
      region: "global",
      language: "en",
      source: "doab",
      accessType: "open_pdf",
      pdfUrl,
      description: desc.slice(0, 240),
      keyterms: buildKeyterms(title, author),
      trendingScore: 150,
    };
  });
}

async function searchArxiv(q: string): Promise<LibraryBook[]> {
  const res = await fetch(
    `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&max_results=8`,
    { signal: AbortSignal.timeout(3000) }
  );
  if (!res.ok) return [];
  const xml = await readTextWithByteCap(res, 1_000_000);
  const entries = xml.split("<entry>").slice(1);
  return entries
    .map((entry, idx) => {
      const getTag = (tag: string) => {
        const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
        return m ? clean(m[1]) : "";
      };
      const rawId = getTag("id");
      const arxivId = rawId.split("/abs/")[1]?.replace(/v\d+$/, "") || `paper-${idx}`;
      const title = getTag("title");
      const summary = getTag("summary");
      const authors = [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) =>
        clean(m[1])
      );
      const author = authors.slice(0, 2).join(", ") || "arXiv Authors";
      return {
        id: `arxiv-${arxivId.replace(/[^\w.-]+/g, "_")}`,
        title,
        author,
        coverUrl: null,
        category: "AI, Machine Learning & Tech" as const,
        subtags: ["arXiv", "Open Paper"],
        region: "global" as const,
        language: "en",
        source: "arxiv" as const,
        accessType: "open_pdf" as const,
        pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
        textUrl: `https://export.arxiv.org/api/query?id_list=${arxivId}`,
        description: summary.slice(0, 240) + (summary.length > 240 ? "..." : ""),
        keyterms: buildKeyterms(title, author, ["arXiv"]),
        trendingScore: 200 - idx * 5,
      };
    })
    .filter((b) => Boolean(b.title));
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimit(req, "library-search", 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many searches. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 200);
  const sourceFilter = searchParams.get("source") || "all";

  if (!q) {
    return NextResponse.json(
      {
        query: "",
        results: LIBRARY_CATALOG.slice(0, 24),
        sourcesQueried: ["local"],
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
        },
      }
    );
  }

  const lowerQ = q.toLowerCase();
  const localMatches = LIBRARY_CATALOG.filter((b) => {
    if (sourceFilter !== "all" && b.source !== sourceFilter) return false;
    return (
      b.title.toLowerCase().includes(lowerQ) ||
      b.author.toLowerCase().includes(lowerQ) ||
      b.subtags.some((t) => t.toLowerCase().includes(lowerQ)) ||
      b.description.toLowerCase().includes(lowerQ)
    );
  }).slice(0, 16);

  const tasks: { name: string; promise: Promise<LibraryBook[]> }[] = [];
  if (sourceFilter === "all" || sourceFilter === "gutendex") {
    tasks.push({ name: "gutendex", promise: searchGutendex(q) });
  }
  if (sourceFilter === "all" || sourceFilter === "openlibrary") {
    tasks.push({ name: "openlibrary", promise: searchOpenLibrary(q) });
  }
  if (sourceFilter === "all" || sourceFilter === "doab") {
    tasks.push({ name: "doab", promise: searchDoab(q) });
  }
  if (sourceFilter === "all" || sourceFilter === "arxiv") {
    tasks.push({ name: "arxiv", promise: searchArxiv(q) });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const upstreamResults: LibraryBook[] = [];
  const sourceStatus: Record<string, string> = { local: `${localMatches.length} hits` };

  settled.forEach((res, idx) => {
    const name = tasks[idx].name;
    if (res.status === "fulfilled") {
      upstreamResults.push(...res.value);
      sourceStatus[name] = `${res.value.length} hits`;
    } else {
      sourceStatus[name] = "timeout/unavailable";
    }
  });

  // Deduplicate keeping local curated matches first
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const merged: LibraryBook[] = [];

  for (const book of [...localMatches, ...upstreamResults]) {
    const tKey = book.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "")
      .slice(0, 44);
    if (seenIds.has(book.id) || (tKey && seenTitles.has(tKey))) continue;
    seenIds.add(book.id);
    if (tKey) seenTitles.add(tKey);
    merged.push(book);
  }

  return NextResponse.json(
    {
      query: q,
      total: merged.length,
      sourceStatus,
      results: merged.slice(0, 40),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      },
    }
  );
}
