import catalogData from "@/data/library-catalog.json";
import type { BookRegion, LibraryBook, LibraryCategory } from "@/types/book";

const SELF_HELP_PATTERN =
  /subtle art|mark manson|48 laws|rich dad|atomic habits|deep work|ikigai|psychology of money|man's search for meaning|thinking, fast/i;

function sanitizeBookCategory(book: LibraryBook): LibraryBook {
  // Guardrail: non-Indian or modern self-help titles never leak into Indian Classics & Folk Tales
  if (
    book.category === "Indian Classics & Folk Tales" &&
    (book.region !== "indian" || SELF_HELP_PATTERN.test(book.title))
  ) {
    return {
      ...book,
      category: "Self-Care, Mindset & Productivity",
      region: "global",
    };
  }
  if (SELF_HELP_PATTERN.test(book.title) && book.category !== "Trending & Popular Now") {
    return { ...book, category: "Self-Care, Mindset & Productivity" };
  }
  return book;
}

const RAW_CATALOG = (catalogData as LibraryBook[]).map(sanitizeBookCategory);

// Pre-sort once at module load instead of cloning & sorting on every /browse request
export const LIBRARY_CATALOG: LibraryBook[] = [...RAW_CATALOG].sort(
  (a, b) => (b.trendingScore ?? 0) - (a.trendingScore ?? 0)
);

export function getCatalogBooks(params?: {
  category?: string;
  region?: string;
}): LibraryBook[] {
  let items = LIBRARY_CATALOG;
  if (params?.region && params.region !== "all") {
    const reg = params.region as BookRegion;
    items = items.filter((b) => b.region === reg);
  }
  if (params?.category && params.category !== "all") {
    const cat = params.category as LibraryCategory;
    items = items.filter((b) => b.category === cat);
  }
  return items;
}

export { splitBookIntoChapters, stripGutenbergBoilerplate } from "./chapters";
