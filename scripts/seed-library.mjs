import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";

dns.setDefaultResultOrder("ipv4first");

const OUTPUT_PATH = path.resolve("src/data/library-catalog.json");

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; KathaBarge/1.0)",
  Accept: "application/json, application/xml, text/xml;q=0.9, */*;q=0.8",
};

async function fetchWithTimeout(url, timeoutMs = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function cleanText(s = "") {
  return String(s).replace(/\s+/g, " ").trim();
}

function extractKeyterms(title, author, extra = []) {
  const stop = new Set([
    "the", "and", "for", "with", "from", "into", "that", "this", "book",
    "volume", "edition", "stories", "tales", "history", "introduction",
    "guide", "theory", "modern", "complete", "classic", "indian", "about",
  ]);
  const words = `${title} ${author} ${extra.join(" ")}`
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !stop.has(w.toLowerCase()));
  const base = [title, author, ...extra.slice(0, 8), ...words].filter(Boolean);
  return Array.from(new Set(base)).slice(0, 18);
}

function pickGutenbergTextUrl(formats = {}) {
  return (
    formats["text/plain; charset=utf-8"] ||
    formats["text/plain; charset=us-ascii"] ||
    formats["text/plain"] ||
    undefined
  );
}

function classifyGutendexCategory(subjects = [], title = "", fallbackCategory) {
  const hay = `${title} ${subjects.join(" ")}`.toLowerCase();
  if (/india|hindu|sanskrit|bengal|tagore|vedic|buddh|gita|ramayana|mahabharata|panchatantra/.test(hay)) {
    return { category: "Indian Classics & Folk Tales", region: "indian" };
  }
  if (/myth|folk|fairy|fable|arabian|aesop|grimm|legend/.test(hay)) {
    return { category: "Global Folk & Mythology", region: "global" };
  }
  if (/politic|war|republic|constitution|state|society|liberty|machiavelli|revolution|empire/.test(hay)) {
    return { category: "Politics, History & Society", region: "global" };
  }
  if (/philosophy|ethics|stoic|meditation|science|biology|physics|origin|darwin|plato|aristotle|relativity|astronomy/.test(hay)) {
    return { category: "Science, Philosophy & Non-Fiction", region: "global" };
  }
  if (/fiction|novel|sherlock|gatsby|frankenstein|pride|crime|adventure|drama/.test(hay)) {
    return { category: "Fiction & Literary Novels", region: "global" };
  }
  return { category: fallbackCategory, region: "global" };
}

function normalizeGutendex(item, fallbackCategory, forcedRegion) {
  const title = cleanText(item.title);
  const author = cleanText(item.authors?.[0]?.name || "Classic Author");
  const coverUrl = item.formats?.["image/jpeg"] || null;
  const textUrl = pickGutenbergTextUrl(item.formats);
  const subjects = Array.isArray(item.subjects) ? item.subjects.slice(0, 5) : [];
  const classified = classifyGutendexCategory(subjects, title, fallbackCategory);
  return {
    id: `gutendex-${item.id}`,
    title,
    author,
    coverUrl,
    category: forcedRegion ? fallbackCategory : classified.category,
    subtags: subjects.slice(0, 3).map((s) => s.split("--")[0].trim()).filter(Boolean),
    region: forcedRegion || classified.region,
    language: item.languages?.[0] || "en",
    source: "gutendex",
    accessType: textUrl ? "full_text" : "discussion_mode",
    textUrl,
    description:
      subjects.length > 0
        ? `Public-domain full text covering ${subjects.slice(0, 2).join(", ")}.`
        : `Classic public-domain work by ${author} ready for full-text debate.`,
    keyterms: extractKeyterms(title, author, subjects),
    trendingScore: item.download_count || 100,
  };
}

async function fetchGutendex(params, fallbackCategory, forcedRegion = null, limit = 24) {
  try {
    const url = `https://gutendex.com/books?${params}`;
    const res = await fetchWithTimeout(url, 12000);
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    return results
      .filter((b) => b?.title && pickGutenbergTextUrl(b?.formats))
      .slice(0, limit)
      .map((b) => normalizeGutendex(b, fallbackCategory, forcedRegion));
  } catch (err) {
    console.warn(`Gutendex warn (${params}):`, err.message);
    return [];
  }
}

function normalizeOpenLibraryDoc(doc, category, region = "global", extraScore = 150) {
  const title = cleanText(doc.title);
  const author = cleanText(
    Array.isArray(doc.author_name)
      ? doc.author_name[0]
      : doc.author_name || "Featured Author"
  );
  const coverId = doc.cover_i || doc.cover_id;
  const coverUrl = coverId
    ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`
    : null;
  const subjects = Array.isArray(doc.subject) ? doc.subject.slice(0, 4) : [];
  const workKey = cleanText(doc.key || "").replace(/^\/works\//, "");
  return {
    id: `openlibrary-${workKey || title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title,
    author,
    coverUrl,
    category,
    subtags: subjects.slice(0, 3),
    region,
    language: "en",
    source: "openlibrary",
    accessType: "discussion_mode",
    textUrl: workKey ? `https://openlibrary.org/works/${workKey}.json` : undefined,
    description:
      cleanText(doc.first_sentence?.[0]) ||
      `Open Library work by ${author}${doc.first_publish_year ? ` (${doc.first_publish_year})` : ""}.`,
    keyterms: extractKeyterms(title, author, subjects),
    trendingScore: doc.edition_count ? Math.min(999, doc.edition_count * 4) : extraScore,
  };
}

async function fetchOpenLibraryQuery(query, category, region = "global", limit = 6) {
  try {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}&fields=key,title,author_name,cover_i,subject,first_publish_year,edition_count,first_sentence`;
    const res = await fetchWithTimeout(url, 12000);
    const data = await res.json();
    const docs = Array.isArray(data?.docs) ? data.docs : [];
    return docs
      .filter((d) => d?.title && d?.cover_i)
      .slice(0, limit)
      .map((d) => normalizeOpenLibraryDoc(d, category, region));
  } catch (err) {
    console.warn(`OpenLibrary warn (${query}):`, err.message);
    return [];
  }
}

async function fetchOpenLibraryTrending(limit = 22) {
  try {
    const url = `https://openlibrary.org/trending/weekly.json?limit=${limit}`;
    const res = await fetchWithTimeout(url, 15000);
    const data = await res.json();
    const works = Array.isArray(data?.works) ? data.works : [];
    return works
      .filter((w) => w?.title && (w?.cover_i || w?.cover_id))
      .slice(0, limit)
      .map((w, idx) =>
        normalizeOpenLibraryDoc(
          { ...w, author_name: w.author_name || ["Trending Author"] },
          "Trending & Popular Now",
          "global",
          950 - idx * 10
        )
      );
  } catch (err) {
    console.warn("OpenLibrary trending warn:", err.message);
    return [];
  }
}

async function fetchArxiv(query, category, limit = 18) {
  try {
    const url = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&start=0&max_results=${limit}&sortBy=relevance&sortOrder=descending`;
    const res = await fetchWithTimeout(url, 15000);
    const xml = await res.text();
    const entries = xml.split("<entry>").slice(1);
    return entries.map((entry, idx) => {
      const getTag = (tag) => {
        const m = entry.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
        return m ? cleanText(m[1]) : "";
      };
      const rawId = getTag("id");
      const arxivId = rawId.split("/abs/")[1]?.replace(/v\d+$/, "") || `paper-${idx}`;
      const title = getTag("title");
      const summary = getTag("summary");
      const authors = [...entry.matchAll(/<author>\s*<name>([^<]+)<\/name>/g)].map((m) =>
        cleanText(m[1])
      );
      const author = authors.slice(0, 2).join(", ") || "arXiv Researchers";
      return {
        id: `arxiv-${arxivId.replace(/[^\w.-]+/g, "_")}`,
        title,
        author,
        coverUrl: null,
        category,
        subtags: ["arXiv", "Open Paper", "Research"],
        region: "global",
        language: "en",
        source: "arxiv",
        accessType: "open_pdf",
        pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
        textUrl: `https://export.arxiv.org/api/query?id_list=${arxivId}`,
        description: summary.slice(0, 260) + (summary.length > 260 ? "..." : ""),
        keyterms: extractKeyterms(title, author, ["Transformer", "Neural Network", "Benchmark"]),
        trendingScore: 420 - idx * 10,
      };
    }).filter((x) => x.title);
  } catch (err) {
    console.warn("arXiv warn:", err.message);
    return [];
  }
}

async function fetchOpenAccessRepo(query, category, region = "global", limit = 10) {
  const endpoints = [
    `https://directory.doabooks.org/rest/search?query=${encodeURIComponent(query)}&expand=metadata`,
    `https://library.oapen.org/rest/search?query=${encodeURIComponent(query)}&expand=metadata`,
  ];
  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, 10000);
      const items = await res.json();
      if (!Array.isArray(items) || items.length === 0) continue;
      const books = [];
      for (const item of items.slice(0, limit * 2)) {
        const meta = Array.isArray(item.metadata) ? item.metadata : [];
        const getMeta = (k) => meta.find((m) => m.key === k)?.value || "";
        const title = cleanText(item.name || getMeta("dc.title"));
        if (!title) continue;
        const author = cleanText(getMeta("dc.contributor.author") || "Academic Press");
        const desc = cleanText(getMeta("dc.description.abstract")) || `Open-access academic book by ${author}.`;
        const uri = getMeta("dc.identifier.uri") || (item.handle ? `https://hdl.handle.net/${item.handle}` : undefined);
        books.push({
          id: `doab-${item.uuid || item.id || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}`,
          title,
          author,
          coverUrl: null,
          category,
          subtags: ["Open Access", "DOAB", "Academic"],
          region,
          language: "en",
          source: "doab",
          accessType: "open_pdf",
          pdfUrl: uri,
          description: desc.slice(0, 260) + (desc.length > 260 ? "..." : ""),
          keyterms: extractKeyterms(title, author, ["Open Access", "Research"]),
          trendingScore: 220,
        });
        if (books.length >= limit) break;
      }
      if (books.length > 0) return books;
    } catch {
      // try next open-access endpoint
    }
  }
  return [];
}

async function fetchWikisource(entries, category, region = "indian") {
  const results = [];
  for (const q of entries) {
    let pageTitle = q.title;
    try {
      const url = `https://en.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q.query)}&srlimit=1&format=json`;
      const res = await fetchWithTimeout(url, 8000);
      const data = await res.json();
      const top = data?.query?.search?.[0];
      if (top?.title) pageTitle = top.title;
    } catch {}
    results.push({
      id: `wikisource-${q.slug}`,
      title: q.title,
      author: q.author,
      coverUrl: null,
      category,
      subtags: q.subtags,
      region,
      language: "en",
      source: "wikisource",
      accessType: "full_text",
      textUrl: `https://en.wikisource.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(pageTitle)}&format=json`,
      description: q.description,
      keyterms: extractKeyterms(q.title, q.author, q.subtags),
      trendingScore: q.trendingScore || 500,
    });
  }
  return results;
}

const CURATED_FLAGSHIP = [
  {
    id: "arthashastra",
    presetId: "arthashastra",
    title: "Arthashastra: The Mandala Theory",
    author: "Kautilya (Chanakya)",
    coverUrl: "https://covers.openlibrary.org/b/id/14999026-M.jpg",
    category: "Indian Classics & Folk Tales",
    subtags: ["Strategy", "Governance", "Rajamandala"],
    region: "indian",
    language: "hi",
    source: "curated",
    accessType: "full_text",
    description:
      "Kautilya's Rajamandala and six-fold Shadgunya statecraft model explaining concentric geographic alliances, treaties (Sandhi), and dynamic equilibrium.",
    keyterms: [
      "Rajamandala", "Kautilya", "Chanakya", "Arthashastra", "Vijigishu",
      "Ari", "Mitra", "Shadgunya", "Sandhi", "Vigraha", "Asana", "Yana",
      "Samshraya", "Dvaidhibhava", "Madhyama", "Udasina",
    ],
    trendingScore: 1000,
  },
  {
    id: "atomic-habits",
    presetId: "atomic-habits",
    title: "Atomic Habits: Identity-Based Habits",
    author: "James Clear",
    coverUrl: "https://covers.openlibrary.org/b/id/12539702-M.jpg",
    category: "Self-Care, Mindset & Productivity",
    subtags: ["Habits", "Identity", "Compounding"],
    region: "global",
    language: "hi",
    source: "curated",
    accessType: "full_text",
    description:
      "How tiny daily actions act as repeated votes for a new identity, outperforming fragile outcome-based resolutions.",
    keyterms: [
      "Identity-Based Habits", "Outcome-Based Habits", "James Clear",
      "Three Layers", "Processes", "Self-Image", "Feedback Loop", "Majority Vote",
    ],
    trendingScore: 990,
  },
  {
    id: "system-design-caching",
    presetId: "system-design-caching",
    title: "System Design: Caching Trade-offs",
    author: "Distributed Systems Notes",
    coverUrl: null,
    category: "AI, Machine Learning & Tech",
    subtags: ["Caching", "Redis", "Thundering Herd"],
    region: "global",
    language: "hi",
    source: "curated",
    accessType: "full_text",
    description:
      "Deep dive into Write-Through vs. Write-Back caching, Singleflight stampede mitigation, Jittered TTLs, and W-TinyLFU eviction.",
    keyterms: [
      "Write-Through", "Write-Back", "Cache-Aside", "Thundering Herd",
      "Singleflight", "Jittered TTL", "W-TinyLFU", "Redis",
    ],
    trendingScore: 970,
  },
];

const CURATED_INDIAN_WIKISOURCE = [
  { slug: "panchatantra", query: "Panchatantra Ryder", title: "The Panchatantra", author: "Vishnu Sharma", subtags: ["Folk Tales", "Niti", "Fables"], description: "Ancient Indian interconnected animal fables teaching practical wisdom and strategic diplomacy.", trendingScore: 940 },
  { slug: "hitopadesha", query: "Hitopadesha", title: "Hitopadesha (Book of Good Counsels)", author: "Narayana Pandit", subtags: ["Sanskrit Classic", "Fables", "Statecraft"], description: "Classic Indian fables on friendship, conflict, and wise counsel.", trendingScore: 900 },
  { slug: "jataka-tales", query: "Jataka Tales", title: "Jataka Tales", author: "Indian Buddhist Tradition", subtags: ["Folk Tales", "Ethics", "Parables"], description: "Timeless Indian folk stories exploring compassion, wit, and moral trade-offs.", trendingScore: 890 },
  { slug: "vikram-betaal", query: "Vikram and the Vampire", title: "Vikram and Betaal (Baital Pachisi)", author: "Somadeva / Richard Burton", subtags: ["Folklore", "Riddles", "King Vikramaditya"], description: "Twenty-five gripping riddle tales testing ethical judgment.", trendingScore: 880 },
  { slug: "tenali-raman", query: "Tenali Rama", title: "Tales of Tenali Raman", author: "South Indian Folklore", subtags: ["Vijayanagara", "Wit", "Folk Tales"], description: "Sharp-witted court stories celebrating lateral thinking and folk humor.", trendingScore: 870 },
  { slug: "thirukkural", query: "Tirukkural", title: "Thirukkural (Sacred Couplets)", author: "Thiruvalluvar", subtags: ["Tamil Classic", "Ethics", "Governance"], description: "1,330 timeless Tamil couplets on virtue, wealth, and statecraft.", trendingScore: 920 },
  { slug: "bhagavad-gita", query: "The Bhagavad Gita", title: "The Bhagavad Gita", author: "Vyasa", subtags: ["Philosophy", "Dharma", "Karma Yoga"], description: "Philosophical dialogue on duty, equanimity, and decisive action.", trendingScore: 950 },
  { slug: "ramayana-dutt", query: "The Ramayana Romesh Chunder Dutt", title: "The Ramayana (Epic of Ancient India)", author: "Valmiki / R.C. Dutt", subtags: ["Epic", "Dharma", "Classic"], description: "Classical Indian epic exploring duty, leadership, and ethical courage.", trendingScore: 910 },
  { slug: "mahabharata-dutt", query: "The Mahabharata Romesh Chunder Dutt", title: "The Mahabharata (Epic of Kurukshetra)", author: "Vyasa / R.C. Dutt", subtags: ["Epic", "Statecraft", "Dharma"], description: "Monumental Indian epic examining power, justice, and oaths.", trendingScore: 915 },
  { slug: "gitanjali", query: "Gitanjali Tagore", title: "Gitanjali (Song Offerings)", author: "Rabindranath Tagore", subtags: ["Nobel Classic", "Poetry", "Bengal"], description: "Rabindranath Tagore's Nobel Prize-winning spiritual song poems.", trendingScore: 925 },
  { slug: "shakuntala", query: "Shakuntala Kalidasa", title: "Abhijnanashakuntalam (Shakuntala)", author: "Kalidasa", subtags: ["Sanskrit Drama", "Classic", "Love & Memory"], description: "Kalidasa's masterwork drama on memory, fate, and royal duty.", trendingScore: 885 },
  { slug: "annihilation-of-caste", query: "Annihilation of Caste", title: "Annihilation of Caste", author: "Dr. B. R. Ambedkar", subtags: ["Social Reform", "Equality", "Indian History"], description: "Landmark 1936 treatise arguing for constitutional fraternity and reason.", trendingScore: 930 },
];

const CURATED_AI_TECH = [
  { id: "arxiv-1706.03762", title: "Attention Is All You Need", author: "Ashish Vaswani, Noam Shazeer et al.", coverUrl: null, category: "AI, Machine Learning & Tech", subtags: ["Transformers", "Self-Attention", "Deep Learning"], region: "global", language: "en", source: "arxiv", accessType: "open_pdf", pdfUrl: "https://arxiv.org/pdf/1706.03762.pdf", textUrl: "https://export.arxiv.org/api/query?id_list=1706.03762", description: "Foundational Transformer architecture replacing recurrence with scaled dot-product multi-head self-attention.", keyterms: ["Transformer", "Self-Attention", "Multi-Head Attention", "Positional Encoding", "Vaswani"], trendingScore: 980 },
  { id: "arxiv-2501.12948", title: "DeepSeek-R1: Incentivizing Reasoning Capability in LLMs via RL", author: "DeepSeek-AI", coverUrl: null, category: "AI, Machine Learning & Tech", subtags: ["LLM Reasoning", "GRPO", "RL"], region: "global", language: "en", source: "arxiv", accessType: "open_pdf", pdfUrl: "https://arxiv.org/pdf/2501.12948.pdf", textUrl: "https://export.arxiv.org/api/query?id_list=2501.12948", description: "Pure reinforcement learning (GRPO) inducing emergent chain-of-thought verification in LLMs.", keyterms: ["DeepSeek-R1", "GRPO", "Chain of Thought", "Reinforcement Learning"], trendingScore: 960 },
  { id: "arxiv-2005.11401", title: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks", author: "Patrick Lewis, Ethan Perez et al.", coverUrl: null, category: "AI, Machine Learning & Tech", subtags: ["RAG", "Dense Retrieval", "NLP"], region: "global", language: "en", source: "arxiv", accessType: "open_pdf", pdfUrl: "https://arxiv.org/pdf/2005.11401.pdf", textUrl: "https://export.arxiv.org/api/query?id_list=2005.11401", description: "Combines parametric sequence-to-sequence memory with non-parametric dense vector index retrieval.", keyterms: ["RAG", "DPR", "Non-Parametric Memory", "Hallucination"], trendingScore: 940 },
  { id: "open-d2l-book", title: "Dive into Deep Learning (D2L.ai)", author: "Aston Zhang, Zachary C. Lipton, Mu Li, Alex Smola", coverUrl: "https://covers.openlibrary.org/b/id/14599340-M.jpg", category: "AI, Machine Learning & Tech", subtags: ["Open Textbook", "PyTorch", "Deep Learning"], region: "global", language: "en", source: "openlibrary", accessType: "open_pdf", pdfUrl: "https://d2l.ai/d2l-en.pdf", description: "Interactive open-access deep learning textbook covering CNNs, attention mechanisms, and Transformers.", keyterms: ["Backpropagation", "Convolutional Networks", "Attention", "Optimization"], trendingScore: 930 },
  { id: "open-sutton-barto-rl", title: "Reinforcement Learning: An Introduction (2nd Ed.)", author: "Richard S. Sutton & Andrew G. Barto", coverUrl: null, category: "AI, Machine Learning & Tech", subtags: ["RL", "MDPs", "Q-Learning"], region: "global", language: "en", source: "openlibrary", accessType: "open_pdf", pdfUrl: "http://incompleteideas.net/book/RLbook2020.pdf", description: "Canonical open textbook on Markov Decision Processes, TD learning, and policy gradients.", keyterms: ["Bellman Equation", "Temporal Difference", "Q-Learning", "Policy Gradient"], trendingScore: 925 },
  { id: "open-goodfellow-dl", title: "Deep Learning (Adaptive Computation & Machine Learning)", author: "Ian Goodfellow, Yoshua Bengio, Aaron Courville", coverUrl: "https://covers.openlibrary.org/b/id/8086288-M.jpg", category: "AI, Machine Learning & Tech", subtags: ["Neural Networks", "Optimization", "MIT Press"], region: "global", language: "en", source: "openlibrary", accessType: "discussion_mode", description: "Foundational textbook on numerical computation, feedforward networks, regularization, and generative models.", keyterms: ["Gradient Descent", "Regularization", "Autoencoders", "GANs"], trendingScore: 920 },
];

const OPEN_LIBRARY_SHELF_TARGETS = [
  // Indian Classics & Folk Tales
  { q: "Malgudi Days R K Narayan", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Wings of Fire Abdul Kalam", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Godan Premchand", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Chanakya Neeti", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Malgudi", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Train to Pakistan Khushwant Singh", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Swami and Friends R K Narayan", cat: "Indian Classics & Folk Tales", reg: "indian" },
  { q: "Kabuliwala Rabindranath Tagore", cat: "Indian Classics & Folk Tales", reg: "indian" },

  // Global Folk & Mythology
  { q: "Norse Mythology Neil Gaiman", cat: "Global Folk & Mythology", reg: "global" },
  { q: "Mythos Stephen Fry", cat: "Global Folk & Mythology", reg: "global" },
  { q: "Circe Madeline Miller", cat: "Global Folk & Mythology", reg: "global" },
  { q: "Song of Achilles", cat: "Global Folk & Mythology", reg: "global" },
  { q: "Japanese Fairy Tales", cat: "Global Folk & Mythology", reg: "global" },

  // Self-Care, Mindset & Productivity
  { q: "The Psychology of Money Morgan Housel", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Deep Work Cal Newport", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Ikigai Hector Garcia", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Thinking Fast and Slow Daniel Kahneman", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Mans Search for Meaning Viktor Frankl", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Meditations Marcus Aurelius", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "The Power of Habit Charles Duhigg", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Mindset Carol Dweck", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Four Thousand Weeks Oliver Burkeman", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Essentialism Greg McKeown", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Grit Angela Duckworth", cat: "Self-Care, Mindset & Productivity", reg: "global" },
  { q: "Can't Hurt Me David Goggins", cat: "Self-Care, Mindset & Productivity", reg: "global" },

  // Politics, History & Society
  { q: "The Discovery of India Jawaharlal Nehru", cat: "Politics, History & Society", reg: "indian" },
  { q: "Why Nations Fail Acemoglu", cat: "Politics, History & Society", reg: "global" },
  { q: "Sapiens Yuval Noah Harari", cat: "Politics, History & Society", reg: "global" },
  { q: "1984 George Orwell", cat: "Politics, History & Society", reg: "global" },
  { q: "Animal Farm George Orwell", cat: "Politics, History & Society", reg: "global" },
  { q: "India After Gandhi Ramachandra Guha", cat: "Politics, History & Society", reg: "indian" },
  { q: "Guns Germs and Steel Jared Diamond", cat: "Politics, History & Society", reg: "global" },
  { q: "The Constitution of India", cat: "Politics, History & Society", reg: "indian" },
  { q: "The Art of War Sun Tzu", cat: "Politics, History & Society", reg: "global" },
  { q: "The Prince Machiavelli", cat: "Politics, History & Society", reg: "global" },

  // Fiction & Literary Novels
  { q: "The White Tiger Aravind Adiga", cat: "Fiction & Literary Novels", reg: "indian" },
  { q: "The God of Small Things Arundhati Roy", cat: "Fiction & Literary Novels", reg: "indian" },
  { q: "Dune Frank Herbert", cat: "Fiction & Literary Novels", reg: "global" },
  { q: "The Alchemist Paulo Coelho", cat: "Fiction & Literary Novels", reg: "global" },
  { q: "The Great Gatsby Fitzgerald", cat: "Fiction & Literary Novels", reg: "global" },
  { q: "To Kill a Mockingbird", cat: "Fiction & Literary Novels", reg: "global" },
  { q: "The Guide R K Narayan", cat: "Fiction & Literary Novels", reg: "indian" },
  { q: "Midnights Children Salman Rushdie", cat: "Fiction & Literary Novels", reg: "indian" },

  // Science, Philosophy & Non-Fiction
  { q: "A Brief History of Time Stephen Hawking", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "Cosmos Carl Sagan", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "Surely Youre Joking Mr Feynman", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "The Selfish Gene Richard Dawkins", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "The Structure of Scientific Revolutions", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "Sophie's World Jostein Gaarder", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "Zero to One Peter Thiel", cat: "Science, Philosophy & Non-Fiction", reg: "global" },
  { q: "Designing Data-Intensive Applications", cat: "AI, Machine Learning & Tech", reg: "global" },
];

async function runBatch(items, fn, concurrency = 4) {
  const out = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const slice = items.slice(i, i + concurrency);
    const res = await Promise.all(slice.map(fn));
    for (const r of res) out.push(...r);
  }
  return out;
}

async function fetchOpenLibrarySubject(subject, category, region = "global", limit = 14) {
  try {
    const url = `https://openlibrary.org/subjects/${encodeURIComponent(subject)}.json?limit=${limit}`;
    const res = await fetchWithTimeout(url, 12000);
    const data = await res.json();
    const works = Array.isArray(data?.works) ? data.works : [];
    return works
      .filter((w) => w?.title && w?.cover_id)
      .slice(0, limit)
      .map((w, idx) =>
        normalizeOpenLibraryDoc(
          {
            key: w.key,
            title: w.title,
            author_name: w.authors?.map((a) => a.name) || ["Author"],
            cover_i: w.cover_id,
            subject: w.subject || [subject],
            first_publish_year: w.first_publish_edition,
            edition_count: w.edition_count,
          },
          category,
          region,
          300 - idx * 5
        )
      );
  } catch (err) {
    console.warn(`OpenLibrary subject warn (${subject}):`, err.message);
    return [];
  }
}

const VERIFIED_GUTENBERG_CLASSICS = [
  // Global Folk & Mythology
  { id: 21, title: "Aesop's Fables", author: "Aesop", cat: "Global Folk & Mythology", reg: "global", tags: ["Fables", "Moral Tales", "Greek"] },
  { id: 128, title: "The Arabian Nights Entertainments", author: "Andrew Lang (Ed.)", cat: "Global Folk & Mythology", reg: "global", tags: ["Folk Tales", "Scheherazade", "Middle East"] },
  { id: 2591, title: "Grimm's Fairy Tales", author: "Jacob & Wilhelm Grimm", cat: "Global Folk & Mythology", reg: "global", tags: ["Folklore", "German", "Fairy Tales"] },
  { id: 4928, title: "Bulfinch's Mythology", author: "Thomas Bulfinch", cat: "Global Folk & Mythology", reg: "global", tags: ["Greek", "Roman", "Mythology"] },
  { id: 4018, title: "Japanese Fairy Tales", author: "Yei Theodora Ozaki", cat: "Global Folk & Mythology", reg: "global", tags: ["Japanese", "Folklore", "Mythology"] },
  { id: 1727, title: "The Odyssey", author: "Homer", cat: "Global Folk & Mythology", reg: "global", tags: ["Greek Epic", "Mythology", "Odysseus"] },
  { id: 6130, title: "The Iliad", author: "Homer", cat: "Global Folk & Mythology", reg: "global", tags: ["Greek Epic", "Trojan War", "Mythology"] },
  { id: 15489, title: "Norse Stories Retold from the Eddas", author: "Hamilton Wright Mabie", cat: "Global Folk & Mythology", reg: "global", tags: ["Norse", "Odin", "Mythology"] },
  { id: 1597, title: "Andersen's Fairy Tales", author: "Hans Christian Andersen", cat: "Global Folk & Mythology", reg: "global", tags: ["Fairy Tales", "Danish", "Folklore"] },
  { id: 236, title: "The Jungle Book", author: "Rudyard Kipling", cat: "Indian Classics & Folk Tales", reg: "indian", tags: ["India", "Mowgli", "Fables"] },
  { id: 2226, title: "Kim", author: "Rudyard Kipling", cat: "Indian Classics & Folk Tales", reg: "indian", tags: ["India", "Classic", "Grand Trunk Road"] },
  { id: 2500, title: "Siddhartha", author: "Hermann Hesse", cat: "Indian Classics & Folk Tales", reg: "indian", tags: ["Buddhism", "India", "Spiritual"] },

  // Fiction & Literary Novels
  { id: 1342, title: "Pride and Prejudice", author: "Jane Austen", cat: "Fiction & Literary Novels", reg: "global", tags: ["Novel", "Satire", "Classic"] },
  { id: 2554, title: "Crime and Punishment", author: "Fyodor Dostoevsky", cat: "Fiction & Literary Novels", reg: "global", tags: ["Russian Literature", "Psychology", "Ethics"] },
  { id: 1661, title: "The Adventures of Sherlock Holmes", author: "Arthur Conan Doyle", cat: "Fiction & Literary Novels", reg: "global", tags: ["Mystery", "Deduction", "Stories"] },
  { id: 64317, title: "The Great Gatsby", author: "F. Scott Fitzgerald", cat: "Fiction & Literary Novels", reg: "global", tags: ["American Novel", "Jazz Age", "Classic"] },
  { id: 84, title: "Frankenstein; Or, The Modern Prometheus", author: "Mary Wollstonecraft Shelley", cat: "Fiction & Literary Novels", reg: "global", tags: ["Sci-Fi Origin", "Ethics", "Gothic"] },
  { id: 345, title: "Dracula", author: "Bram Stoker", cat: "Fiction & Literary Novels", reg: "global", tags: ["Gothic", "Classic", "Epistolary"] },
  { id: 2701, title: "Moby-Dick; or, The Whale", author: "Herman Melville", cat: "Fiction & Literary Novels", reg: "global", tags: ["Epic Novel", "Obsession", "Classic"] },
  { id: 98, title: "A Tale of Two Cities", author: "Charles Dickens", cat: "Fiction & Literary Novels", reg: "global", tags: ["Historical Fiction", "Revolution", "Classic"] },

  // Politics, History & Society
  { id: 1232, title: "The Prince", author: "Niccolò Machiavelli", cat: "Politics, History & Society", reg: "global", tags: ["Statecraft", "Realpolitik", "Power"] },
  { id: 132, title: "The Art of War", author: "Sun Tzu", cat: "Politics, History & Society", reg: "global", tags: ["Strategy", "Military", "Tactics"] },
  { id: 34901, title: "On Liberty", author: "John Stuart Mill", cat: "Politics, History & Society", reg: "global", tags: ["Liberalism", "Free Speech", "Philosophy"] },
  { id: 7370, title: "Second Treatise of Government", author: "John Locke", cat: "Politics, History & Society", reg: "global", tags: ["Social Contract", "Governance", "Rights"] },

  // Self-Care, Mindset & Productivity
  { id: 2680, title: "Meditations", author: "Marcus Aurelius", cat: "Self-Care, Mindset & Productivity", reg: "global", tags: ["Stoicism", "Resilience", "Mindset"] },
  { id: 4507, title: "As a Man Thinketh", author: "James Allen", cat: "Self-Care, Mindset & Productivity", reg: "global", tags: ["Mindset", "Self-Mastery", "Habits"] },
  { id: 205, title: "Walden, and On The Duty of Civil Disobedience", author: "Henry David Thoreau", cat: "Self-Care, Mindset & Productivity", reg: "global", tags: ["Simplicity", "Mindfulness", "Society"] },
  { id: 16643, title: "Essays (Self-Reliance & Compensation)", author: "Ralph Waldo Emerson", cat: "Self-Care, Mindset & Productivity", reg: "global", tags: ["Self-Reliance", "Philosophy", "Mindset"] },

  // Science, Philosophy & Non-Fiction
  { id: 1228, title: "On the Origin of Species", author: "Charles Darwin", cat: "Science, Philosophy & Non-Fiction", reg: "global", tags: ["Evolution", "Biology", "Science"] },
  { id: 1497, title: "The Republic", author: "Plato", cat: "Science, Philosophy & Non-Fiction", reg: "global", tags: ["Justice", "Philosophy", "Socrates"] },
  { id: 8438, title: "The Ethics of Aristotle (Nicomachean Ethics)", author: "Aristotle", cat: "Science, Philosophy & Non-Fiction", reg: "global", tags: ["Virtue Ethics", "Eudaimonia", "Philosophy"] },
  { id: 5001, title: "Relativity: The Special and General Theory", author: "Albert Einstein", cat: "Science, Philosophy & Non-Fiction", reg: "global", tags: ["Physics", "Spacetime", "Relativity"] },
  { id: 21076, title: "The Elements of Euclid", author: "Euclid", cat: "Science, Philosophy & Non-Fiction", reg: "global", tags: ["Geometry", "Mathematics", "Axioms"] },
].map((b) => ({
  id: `gutendex-${b.id}`,
  title: b.title,
  author: b.author,
  coverUrl: `https://www.gutenberg.org/cache/epub/${b.id}/pg${b.id}.cover.medium.jpg`,
  category: b.cat,
  subtags: b.tags,
  region: b.reg,
  language: "en",
  source: "gutendex",
  accessType: "full_text",
  textUrl: `https://www.gutenberg.org/cache/epub/${b.id}/pg${b.id}.txt`,
  description: `Full public-domain text of ${b.title} by ${b.author}, ready for chapter-by-chapter debate and voice barge-in.`,
  keyterms: extractKeyterms(b.title, b.author, b.tags),
  trendingScore: 780,
}));

async function main() {
  console.log("Seeding Katha-Barge Digital Book Library across 5 open sources...");

  // 1. Parallel fast sources: Open Library Trending + Subjects, Wikisource, arXiv, DOAB/OAPEN
  const [
    trendingOl,
    indianWikisource,
    arxivAi,
    doabBooks,
    olMythology,
    olSelfHelp,
    olPolitics,
    olFiction,
    olPhilosophy,
    olScience,
  ] = await Promise.all([
    fetchOpenLibraryTrending(24),
    fetchWikisource(CURATED_INDIAN_WIKISOURCE, "Indian Classics & Folk Tales", "indian"),
    fetchArxiv("cat:cs.CL OR cat:cs.LG OR cat:cs.AI", "AI, Machine Learning & Tech", 18),
    fetchOpenAccessRepo("artificial intelligence OR philosophy OR history", "Science, Philosophy & Non-Fiction", "global", 12),
    fetchOpenLibrarySubject("mythology", "Global Folk & Mythology", "global", 14),
    fetchOpenLibrarySubject("self-help", "Self-Care, Mindset & Productivity", "global", 12),
    fetchOpenLibrarySubject("political_science", "Politics, History & Society", "global", 14),
    fetchOpenLibrarySubject("fiction", "Fiction & Literary Novels", "global", 14),
    fetchOpenLibrarySubject("philosophy", "Science, Philosophy & Non-Fiction", "global", 12),
    fetchOpenLibrarySubject("science", "Science, Philosophy & Non-Fiction", "global", 12),
  ]);

  const olShelfBooks = await runBatch(
    OPEN_LIBRARY_SHELF_TARGETS,
    (item) => fetchOpenLibraryQuery(item.q, item.cat, item.reg, 2),
    6
  );

  // 2. Fast Gutendex popular cached pages (with 12s timeout)
  const gutendexBooks = [];
  for (const page of [1, 2]) {
    const res = await fetchGutendex(`sort=popular&page=${page}`, "Fiction & Literary Novels", null, 24);
    console.log(`  Gutendex [popular page=${page}] -> ${res.length} books`);
    gutendexBooks.push(...res);
  }

  const combined = [
    ...CURATED_FLAGSHIP,
    ...indianWikisource,
    ...CURATED_AI_TECH,
    ...VERIFIED_GUTENBERG_CLASSICS,
    ...trendingOl,
    ...olShelfBooks,
    ...olMythology,
    ...olSelfHelp,
    ...olPolitics,
    ...olFiction,
    ...olPhilosophy,
    ...olScience,
    ...arxivAi,
    ...doabBooks,
    ...gutendexBooks,
  ];

  // Deduplicate by id and normalized title
  const seenIds = new Set();
  const seenTitles = new Set();
  const catalog = [];

  for (const book of combined) {
    if (!book?.id || !book?.title) continue;
    const titleKey = book.title.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 48);
    if (seenIds.has(book.id) || (titleKey && seenTitles.has(titleKey))) continue;
    seenIds.add(book.id);
    if (titleKey) seenTitles.add(titleKey);
    catalog.push(book);
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(catalog, null, 2), "utf8");

  const counts = {};
  for (const b of catalog) {
    counts[b.category] = (counts[b.category] || 0) + 1;
  }
  console.log(`\nSeeded ${catalog.length} unique books -> ${OUTPUT_PATH}`);
  console.table(counts);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
