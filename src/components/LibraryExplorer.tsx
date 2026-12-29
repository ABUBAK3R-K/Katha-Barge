"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  Globe,
  Loader2,
  MapPin,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ArtisanBookCover } from "@/components/ArtisanBookCover";
import { BookCard } from "@/components/BookCard";
import {
  ArtisanDivider,
  JharokhaArchAccent,
} from "@/components/HeritageOrnaments";
import {
  LIBRARY_CATEGORIES,
  type BookRegion,
  type LibraryBook,
} from "@/types/book";

gsap.registerPlugin(ScrollTrigger);

interface LibraryExplorerProps {
  activeBookId: string;
  loadingBookId: string | null;
  isIngesting: boolean;
  externalCategoryRequest?: { category: string; nonce: number } | null;
  onSelectBook: (book: LibraryBook) => Promise<void>;
  onUploadFile: (file: File) => Promise<void>;
  onQuickListenFlagship: () => void;
}

interface ShelfData {
  category: string;
  total: number;
  books: LibraryBook[];
}

const SCRIPT_TICKER_ITEMS = [
  "कथा • ಕಥೆ • கதை • গল্প • కథ • കഥ • କଥା • ਕਥਾ • કથા",
  "हिन्दी • ಕನ್ನಡ • தமிழ் • বাংলা • తెలుగు • മലയാളം • ଓଡ଼ିଆ • ਪੰਜਾਬੀ • ગુજરાતી",
];

function CarouselShelf({
  shelf,
  activeBookId,
  loadingBookId,
  onSelectBook,
  onViewAll,
  showDivider,
}: {
  shelf: ShelfData;
  activeBookId: string;
  loadingBookId: string | null;
  onSelectBook: (book: LibraryBook) => void;
  onViewAll: () => void;
  showDivider: boolean;
}) {
  const rowRef = useRef<HTMLDivElement | null>(null);

  const scrollRow = (dir: -1 | 1) => {
    rowRef.current?.scrollBy({ left: dir * 680, behavior: "smooth" });
  };

  return (
    <div className="heritage-shelf">
      {showDivider && <ArtisanDivider className="my-4" />}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h3 className="font-editorial text-2xl font-bold tracking-tight text-[#16213E]">
              {shelf.category}
            </h3>
            <span className="font-mono-telemetry rounded-full border border-[#D98A1F]/40 bg-[#F3E9D8] px-2.5 py-0.5 text-[11px] font-semibold text-[#16213E]">
              {shelf.total}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollRow(-1)}
              aria-label={`Scroll ${shelf.category} left`}
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-[#D98A1F]/40 bg-[#FFFDF9] text-[#16213E] transition hover:border-[#C84B31] hover:text-[#99351F] sm:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRow(1)}
              aria-label={`Scroll ${shelf.category} right`}
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-[#D98A1F]/40 bg-[#FFFDF9] text-[#16213E] transition hover:border-[#C84B31] hover:text-[#99351F] sm:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onViewAll}
              className="ml-1.5 rounded-full border border-[#E5D8C5] bg-[#FFFDF9] px-3 py-1 text-xs font-semibold text-[#99351F] transition hover:border-[#C84B31] hover:bg-[#A73B26] hover:text-white"
            >
              View All →
            </button>
          </div>
        </div>

        <div
          ref={rowRef}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 pt-1"
        >
          {shelf.books.map((book) => (
            <div key={book.id} className="snap-start">
              <BookCard
                book={book}
                isActive={book.id === activeBookId}
                isLoading={loadingBookId === book.id}
                onSelect={() => onSelectBook(book)}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function LibraryExplorer({
  activeBookId,
  loadingBookId,
  isIngesting,
  externalCategoryRequest,
  onSelectBook,
  onUploadFile,
  onQuickListenFlagship,
}: LibraryExplorerProps) {
  const [region, setRegion] = useState<"all" | BookRegion>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [shelves, setShelves] = useState<ShelfData[]>([]);
  const [categoryBooks, setCategoryBooks] = useState<LibraryBook[]>([]);
  const [totalBooks, setTotalBooks] = useState(236);
  const [isLoadingBrowse, setIsLoadingBrowse] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<LibraryBook[] | null>(null);
  const [sourceStatus, setSourceStatus] = useState<Record<string, string> | null>(
    null
  );
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [tickerIndex, setTickerIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sabhaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTickerIndex((i) => (i + 1) % SCRIPT_TICKER_ITEMS.length);
    }, 3800);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!externalCategoryRequest) return;
    setSelectedCategory(externalCategoryRequest.category);
    setSearchResults(null);
    sabhaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [externalCategoryRequest]);

  useEffect(() => {
    const controller = new AbortController();
    const loadBrowse = async () => {
      setIsLoadingBrowse(true);
      setLibraryError(null);
      try {
        const res = await fetch(
          `/api/library/browse?category=${encodeURIComponent(selectedCategory)}&region=${region}&limit=24`,
          { signal: controller.signal }
        );
        const text = await res.text();
        const data = text ? JSON.parse(text) : null;
        if (!res.ok || !data) {
          throw new Error(data?.error || `Browse failed (HTTP ${res.status})`);
        }
        if (selectedCategory === "all") {
          setShelves(data.shelves || []);
          setTotalBooks(data.totalBooks || 0);
        } else {
          setCategoryBooks(data.books || []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLibraryError(
          err instanceof Error ? err.message : "Could not load library shelves."
        );
      } finally {
        if (!controller.signal.aborted) setIsLoadingBrowse(false);
      }
    };
    void loadBrowse();
    return () => {
      controller.abort();
    };
  }, [region, selectedCategory]);

  // GSAP 60fps Entrance & ScrollTrigger Shelf Reveals
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const ctx = gsap.context(() => {
      gsap.from(".hero-stagger", {
        y: 26,
        opacity: 0,
        duration: 0.72,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
      });

      gsap.to(".jharokha-float", {
        y: -6,
        duration: 3.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (
      isLoadingBrowse ||
      selectedCategory !== "all" ||
      searchResults !== null ||
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(".heritage-shelf").forEach((shelf) => {
        gsap.from(shelf, {
          y: 24,
          opacity: 0,
          duration: 0.55,
          ease: "power2.out",
          clearProps: "opacity,transform",
          scrollTrigger: {
            trigger: shelf,
            start: "top 88%",
            once: true,
          },
        });
      });
    }, rootRef);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [isLoadingBrowse, searchResults, selectedCategory, shelves]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      setSourceStatus(null);
      setLibraryError(null);
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setIsSearching(true);
    setLibraryError(null);
    try {
      const res = await fetch(
        `/api/library/search?q=${encodeURIComponent(q)}&source=all`,
        { signal: controller.signal }
      );
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (!res.ok || !data) {
        throw new Error(data?.error || `Search failed (HTTP ${res.status})`);
      }
      setSearchResults(data.results || []);
      setSourceStatus(data.sourceStatus || null);
      sabhaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setLibraryError(
        err instanceof Error ? err.message : "Federated search failed."
      );
    } finally {
      if (!controller.signal.aborted) setIsSearching(false);
    }
  };

  const allFlat = shelves.flatMap((s) => s.books);
  const flagshipArthashastra =
    allFlat.find((b) => b.id === "arthashastra") || {
      id: "arthashastra",
      title: "Arthashastra: The Mandala Theory",
      author: "Kautilya (Chanakya)",
      coverUrl: "https://covers.openlibrary.org/b/id/14999026-M.jpg",
      category: "Indian Classics & Folk Tales" as const,
      subtags: ["Strategy"],
      region: "indian" as const,
      language: "hi",
      source: "curated" as const,
      accessType: "full_text" as const,
      description: "",
      keyterms: [],
    };
  const flagshipPanchatantra =
    allFlat.find((b) => b.id === "wikisource-panchatantra") || {
      id: "wikisource-panchatantra",
      title: "The Panchatantra",
      author: "Vishnu Sharma",
      coverUrl: null,
      category: "Indian Classics & Folk Tales" as const,
      subtags: ["Folk Tales"],
      region: "indian" as const,
      language: "en",
      source: "wikisource" as const,
      accessType: "full_text" as const,
      description: "",
      keyterms: [],
    };
  const flagshipAttention =
    allFlat.find((b) => b.id === "arxiv-1706.03762") || {
      id: "arxiv-1706.03762",
      title: "Attention Is All You Need",
      author: "Vaswani et al.",
      coverUrl: null,
      category: "AI, Machine Learning & Tech" as const,
      subtags: ["Transformers"],
      region: "global" as const,
      language: "en",
      source: "arxiv" as const,
      accessType: "open_pdf" as const,
      description: "",
      keyterms: [],
    };

  return (
    <div ref={rootRef} className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.pdf,.png,.jpg,.jpeg"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.currentTarget.value = "";
          if (file) void onUploadFile(file);
        }}
      />

      {/* FLAGSHIP CULTURAL-INSTITUTION LANDING HERO */}
      <section className="relative overflow-hidden rounded-3xl border border-[#D98A1F]/40 bg-gradient-to-br from-[#FBF6EE] via-[#F6ECDC] to-[#F3E9D8] p-6 shadow-sm sm:p-9 lg:p-11">
        {/* Low-opacity Rajasthani Jali background */}
        <div
          className="bg-jali-lattice pointer-events-none absolute inset-0 opacity-30"
          aria-hidden="true"
        />

        <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          {/* LEFT: Editorial Typography + 10-Script Ticker + Search Bar + Dual CTAs */}
          <div className="space-y-5 lg:col-span-7">
            <div className="hero-stagger inline-flex items-center gap-2 rounded-full border border-[#D98A1F]/50 bg-[#FFFDF9]/90 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#16213E] shadow-2xs">
              <span className="text-[#99351F]">✦</span>
              <span>India&apos;s Living Voice Library · {totalBooks}+ Volumes</span>
            </div>

            <h2 className="hero-stagger font-editorial text-4xl font-bold leading-[1.06] tracking-tight text-[#16213E] sm:text-5xl lg:text-[54px]">
              Where Every Book Speaks in{" "}
              <span className="text-[#99351F]">Your Mother Tongue.</span>
            </h2>

            {/* 10-Indian-Script Heritage Ticker */}
            <p className="hero-stagger text-sm font-medium tracking-wide text-[#855E04] sm:text-base">
              {SCRIPT_TICKER_ITEMS[tickerIndex]}
            </p>

            <p className="hero-stagger max-w-2xl text-sm leading-relaxed text-[#2B2623] sm:text-base">
              Listen to 2-host debates in everyday Hindi, Kannada,
              Tamil, Telugu, Bengali, Marathi, Odia, Gujarati, Malayalam,
              Punjabi, or Indian English. Interrupt by voice, check the passage, then explain it back.
            </p>

            {/* Federated Search Bar inside Hero */}
            <form
              onSubmit={(e) => void handleSearch(e)}
              className="hero-stagger flex flex-col gap-2 rounded-2xl border border-[#D98A1F]/45 bg-[#FFFDF9] p-2 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B5E53]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search books, Indian folk tales, novels, AI/ML papers..."
                  aria-label="Search books across 5 open sources"
                  className="w-full rounded-xl bg-transparent py-2.5 pr-8 pl-9 text-sm text-[#16213E] placeholder:text-[#6B5E53] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults(null);
                      setSourceStatus(null);
                    }}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-[#6B5E53] hover:bg-[#F3E9D8]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#16213E] px-5 text-xs font-bold text-[#FBF6EE] transition hover:bg-[#A73B26] disabled:opacity-60"
              >
                {isSearching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Search 5 Sources
              </button>
            </form>

            <p className="text-xs leading-relaxed text-[#51483D]">Uploads go to Sarvam for live processing. Excerpts and notes stay in this browser until you clear reading history.</p>
            {/* Dual Heritage CTAs */}
            <div className="hero-stagger flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  sabhaRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  })
                }
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#A73B26] px-6 text-xs font-bold uppercase tracking-wider text-[#FBF6EE] shadow-md transition hover:-translate-y-0.5 hover:bg-[#b03f27]"
              >
                <Sparkles className="h-4 w-4 text-[#F6D399]" />
                Browse the Sabha
              </button>

              <button
                type="button"
                disabled={isIngesting}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[#16213E]/30 bg-[#FFFDF9] px-5 text-xs font-bold text-[#16213E] transition hover:border-[#D98A1F] hover:bg-[#F3E9D8] disabled:opacity-60"
              >
                {isIngesting ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#99351F]" />
                ) : (
                  <FileUp className="h-4 w-4 text-[#99351F]" />
                )}
                {isIngesting ? "Parsing Document AI…" : "Upload PDF / Scan"}
              </button>
            </div>
          </div>

          {/* RIGHT: Rajasthani Jharokha-Arched Royal Indigo Showcase Card */}
          <div className="hero-stagger lg:col-span-5">
            <div className="jharokha-float relative overflow-hidden rounded-3xl border border-[#D98A1F]/55 bg-[#16213E] p-5 text-[#FBF6EE] shadow-2xl sm:p-6">
              <div
                className="bg-jali-lattice pointer-events-none absolute inset-0 opacity-20"
                aria-hidden="true"
              />
              {/* Pointed Jharokha Arch Crown */}
              <JharokhaArchAccent className="relative z-10 mb-2 h-6 w-full" />

              <div className="relative z-10 mb-4 flex items-center justify-between text-[11px]">
                <span className="font-mono-telemetry uppercase tracking-[0.16em] text-[#D98A1F]">
                  Sabha Showcase
                </span>
                <span className="rounded-full border border-[#1B6B63] bg-[#1B6B63]/30 px-2.5 py-0.5 font-mono-telemetry text-[10px] font-semibold text-[#A7F3D0]">
                  Native script
                </span>
              </div>

              {/* 3 Layered Flagship Books inside the Jharokha */}
              <div className="relative z-10 flex items-center justify-center py-3">
                <div className="flex items-end justify-center">
                  <div className="-mr-6 -rotate-6 transform opacity-90 transition hover:z-20 hover:scale-105">
                    <ArtisanBookCover
                      title={flagshipPanchatantra.title}
                      author={flagshipPanchatantra.author}
                      coverUrl={flagshipPanchatantra.coverUrl}
                      category={flagshipPanchatantra.category}
                      region="indian"
                      size="hero"
                      className="border border-[#D98A1F]/50 shadow-xl"
                    />
                  </div>

                  <div className="relative z-10 shadow-2xl transition hover:scale-105">
                    <ArtisanBookCover
                      title={flagshipArthashastra.title}
                      author={flagshipArthashastra.author}
                      coverUrl={flagshipArthashastra.coverUrl}
                      category={flagshipArthashastra.category}
                      region="indian"
                      size="hero"
                      className="border-2 border-[#D98A1F] shadow-2xl"
                    />
                  </div>

                  <div className="-ml-6 rotate-6 transform opacity-90 transition hover:z-20 hover:scale-105">
                    <ArtisanBookCover
                      title={flagshipAttention.title}
                      author={flagshipAttention.author}
                      coverUrl={flagshipAttention.coverUrl}
                      category={flagshipAttention.category}
                      region="global"
                      size="hero"
                      className="border border-[#D98A1F]/50 shadow-xl"
                    />
                  </div>
                </div>
              </div>

              <div className="relative z-10 mt-4 flex flex-col items-center gap-2 text-center">
                <p className="font-editorial text-lg font-semibold text-[#FBF6EE]">
                  Arthashastra · Panchatantra · Attention Is All You Need
                </p>
                <button
                  type="button"
                  onClick={onQuickListenFlagship}
                  className="mt-1 inline-flex h-11 items-center gap-2 rounded-full bg-[#A73B26] px-6 text-xs font-bold uppercase tracking-wider text-[#FBF6EE] shadow-lg ring-1 ring-[#D98A1F]/50 transition hover:scale-[1.03] hover:bg-[#98331F]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Listen &amp; Barge In Now
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FILTER BAND + SHELF ANCHOR */}
      <div
        ref={sabhaRef}
        className="scroll-mt-20 rounded-2xl border border-[#E5D8C5] bg-[#FFFDF9] p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setSearchResults(null);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === "all" && !searchResults
                  ? "bg-[#16213E] text-[#FBF6EE]"
                  : "border border-[#E5D8C5] bg-[#FBF6EE] text-[#2B2623] hover:border-[#D98A1F]"
              }`}
            >
              All Shelves ({totalBooks})
            </button>
            {LIBRARY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setSearchResults(null);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat && !searchResults
                    ? "bg-[#A73B26] text-[#FBF6EE]"
                    : "border border-[#E5D8C5] bg-[#FBF6EE] text-[#2B2623] hover:border-[#D98A1F]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex shrink-0 rounded-xl border border-[#E5D8C5] bg-[#F3E9D8] p-0.5 text-xs font-semibold">
            {(
              [
                { id: "all", label: "All", icon: Globe },
                { id: "indian", label: "Indian", icon: MapPin },
                { id: "global", label: "Global", icon: Globe },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRegion(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-[11px] transition ${
                  region === opt.id
                    ? "bg-[#16213E] text-[#FBF6EE] shadow-xs"
                    : "text-[#6B5E53] hover:text-[#16213E]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inline Library Error Banner */}
      {libraryError && (
        <div
          role="alert"
          className="rounded-xl border border-[#C84B31]/40 bg-[#A73B26]/10 px-4 py-2.5 text-xs font-medium text-[#8C2B18]"
        >
          {libraryError}
        </div>
      )}

      {/* RESULTS / SHELVES */}
      {searchResults !== null ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-editorial text-2xl font-bold text-[#16213E]">
              Live Federated Results ({searchResults.length}) for &ldquo;{searchQuery}&rdquo;
            </h3>
            {sourceStatus && (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(sourceStatus).map(([src, status]) => (
                  <span
                    key={src}
                    className="font-mono-telemetry rounded-full border border-[#E5D8C5] bg-[#FFFDF9] px-2.5 py-0.5 text-[10px] text-[#6B5E53]"
                  >
                    {src}: {status}
                  </span>
                ))}
              </div>
            )}
          </div>

          {searchResults.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D98A1F]/45 bg-[#FFFDF9] p-8 text-center text-sm text-[#6B5E53]">
              No matches found. Try another author, title, or AI/ML topic.
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(205px,1fr))] justify-items-center gap-5">
              {searchResults.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  isActive={book.id === activeBookId}
                  isLoading={loadingBookId === book.id}
                  onSelect={() => void onSelectBook(book)}
                />
              ))}
            </div>
          )}
        </section>
      ) : isLoadingBrowse ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-[375px] w-[220px] shrink-0 animate-pulse rounded-xl border border-[#E5D8C5] bg-[#F3E9D8]/60"
            />
          ))}
        </div>
      ) : selectedCategory === "all" ? (
        <div className="space-y-4">
          {shelves.map((shelf, idx) => (
            <CarouselShelf
              key={shelf.category}
              shelf={shelf}
              activeBookId={activeBookId}
              loadingBookId={loadingBookId}
              onSelectBook={(book) => void onSelectBook(book)}
              onViewAll={() => setSelectedCategory(shelf.category)}
              showDivider={idx > 0}
            />
          ))}
        </div>
      ) : (
        <section className="space-y-4">
          <h3 className="font-editorial text-2xl font-bold text-[#16213E]">
            {selectedCategory} ({categoryBooks.length})
          </h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(205px,1fr))] justify-items-center gap-5">
            {categoryBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                isActive={book.id === activeBookId}
                isLoading={loadingBookId === book.id}
                onSelect={() => void onSelectBook(book)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
