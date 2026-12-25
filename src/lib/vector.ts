import type { BookChunk } from "./types";

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function lexicalScore(query: string, text: string): number {
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);

  const qTokens = new Set(tokenize(query));
  if (qTokens.size === 0) return 0;
  const tTokens = tokenize(text);
  let hits = 0;
  for (const token of tTokens) {
    if (qTokens.has(token)) hits++;
  }
  return hits / Math.sqrt(qTokens.size * Math.max(tTokens.length, 1));
}

export function retrieveTopChunks(
  query: string,
  chunks: BookChunk[],
  queryEmbedding?: number[],
  topK = 2
): BookChunk[] {
  if (chunks.length === 0) return [];

  const scored = chunks.map((chunk) => {
    const vectorScore =
      queryEmbedding && chunk.embedding
        ? cosineSimilarity(queryEmbedding, chunk.embedding)
        : 0;
    const lexScore = lexicalScore(query, `${chunk.section} ${chunk.content}`);
    const combined =
      queryEmbedding && chunk.embedding
        ? vectorScore * 0.75 + lexScore * 0.25
        : lexScore;
    return { chunk, score: combined };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((item) => item.chunk);
}

export function chunkMarkdownText(
  markdown: string,
  maxWords = 240
): BookChunk[] {
  const lines = markdown.split(/\r?\n/);
  const sections: { section: string; lines: string[] }[] = [];
  let currentSection = "Chapter Excerpt";
  let buffer: string[] = [];

  for (const line of lines) {
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      if (buffer.join(" ").trim()) {
        sections.push({ section: currentSection, lines: buffer });
        buffer = [];
      }
      currentSection = heading[1].trim();
    } else {
      buffer.push(line);
    }
  }
  if (buffer.join(" ").trim()) {
    sections.push({ section: currentSection, lines: buffer });
  }

  const chunks: BookChunk[] = [];
  let chunkIdx = 1;
  for (const sec of sections) {
    const words = sec.lines.join(" ").trim().split(/\s+/);
    for (let i = 0; i < words.length; i += maxWords) {
      const slice = words.slice(i, i + maxWords).join(" ");
      if (slice.trim()) {
        chunks.push({
          id: `chunk-${chunkIdx++}`,
          section: sec.section,
          content: slice,
        });
      }
    }
  }
  return chunks;
}
