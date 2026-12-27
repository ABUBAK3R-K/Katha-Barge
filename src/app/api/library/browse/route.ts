import { NextRequest, NextResponse } from "next/server";
import { getCatalogBooks } from "@/lib/library";
import { LIBRARY_CATEGORIES } from "@/types/book";

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || "all";
  const region = searchParams.get("region") || "all";
  const rawPage = Number(searchParams.get("page") || 1);
  const rawLimit = Number(searchParams.get("limit") || 18);
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const limit = Number.isFinite(rawLimit)
    ? Math.min(48, Math.max(1, Math.floor(rawLimit)))
    : 18;

  if (category === "all") {
    const allFiltered = getCatalogBooks({ category: "all", region });
    const shelves = LIBRARY_CATEGORIES.map((cat) => {
      const items = allFiltered.filter((b) => b.category === cat);
      return {
        category: cat,
        total: items.length,
        books: items.slice(0, limit),
      };
    }).filter((s) => s.total > 0);

    return NextResponse.json(
      {
        totalBooks: allFiltered.length,
        region,
        shelves,
      },
      { headers: CACHE_HEADERS }
    );
  }

  const items = getCatalogBooks({ category, region });
  const start = (page - 1) * limit;
  const paginated = items.slice(start, start + limit);

  return NextResponse.json(
    {
      category,
      region,
      page,
      limit,
      total: items.length,
      hasMore: start + limit < items.length,
      books: paginated,
    },
    { headers: CACHE_HEADERS }
  );
}
