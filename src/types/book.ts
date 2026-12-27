export type LibraryCategory =
  | "Trending & Popular Now"
  | "Indian Classics & Folk Tales"
  | "Global Folk & Mythology"
  | "AI, Machine Learning & Tech"
  | "Self-Care, Mindset & Productivity"
  | "Politics, History & Society"
  | "Fiction & Literary Novels"
  | "Science, Philosophy & Non-Fiction";

export const LIBRARY_CATEGORIES: LibraryCategory[] = [
  "Trending & Popular Now",
  "Indian Classics & Folk Tales",
  "Global Folk & Mythology",
  "AI, Machine Learning & Tech",
  "Self-Care, Mindset & Productivity",
  "Politics, History & Society",
  "Fiction & Literary Novels",
  "Science, Philosophy & Non-Fiction",
];

export type BookRegion = "indian" | "global";

export type BookSource =
  | "curated"
  | "gutendex"
  | "openlibrary"
  | "doab"
  | "arxiv"
  | "wikisource"
  | "upload";

export type BookAccessType = "full_text" | "open_pdf" | "discussion_mode";

export interface BookChapter {
  id: string;
  title: string;
  content: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  coverUrl?: string | null;
  category: LibraryCategory;
  subtags: string[];
  region: BookRegion;
  language: string;
  source: BookSource;
  accessType: BookAccessType;
  textUrl?: string;
  pdfUrl?: string;
  description: string;
  chapters?: BookChapter[];
  keyterms: string[];
  trendingScore?: number;
  presetId?: string;
}
