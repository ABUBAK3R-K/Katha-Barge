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

const common = new Set("the and are you your with have from how who what why where they when that this for but can could should would does because only always never about there their were will into than then not any है हैं में क्या और लिए".split(" "));

function lexicalScore(query: string, text: string): number {
  const tokens = (s: string) => new Set(
    (s.normalize().toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
      .filter(w => w.length > 2 && !common.has(w))
  );
  const q = tokens(query);
  const t = tokens(text);
  const hits = [...q].filter(word => t.has(word)).length;
  return hits / Math.sqrt(Math.max(1, q.size * t.size));
}

// Only return literal spans from the reader's source, never model-generated quotes.
export function evidenceSpans(source: string, chunks: BookChunk[], query: string) {
  return chunks.flatMap(chunk => {
    const offset = source.indexOf(chunk.content);
    if (offset < 0) return [];
    return [...chunk.content.matchAll(/[^\n.!?।]+(?:[.!?।]+|$|(?=\n))/gu)].flatMap(match => {
      const quote = match[0].trim();
      if (quote.length < 12 || quote.length > 900) return [];
      const start = offset + match.index! + match[0].indexOf(quote);
      return [{ section: chunk.section, quote, start, end: start + quote.length }];
    });
  }).sort((a,b) => lexicalScore(query,b.quote) - lexicalScore(query,a.quote)).slice(0, 24);
}

export function localEvidence(source: string, chunks: BookChunk[], query: string) {
  return evidenceSpans(source, chunks, query).find(span => lexicalScore(query, span.quote) >= 0.12);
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
  return scored.filter(item => item.score >= 0.035).slice(0, topK).map(item => item.chunk);
}

export function chunkMarkdownText(
  markdown: string,
  maxWords = 240
): BookChunk[] {
  const chunks: BookChunk[] = [];
  let section = "Chapter Excerpt";
  for (const part of markdown.split(/(?=^#{1,3}\s+)/m)) {
    const heading = part.match(/^#{1,3}[ \t]+(.+)/);
    if (heading) section = heading[1].trim();
    const body = part.slice(heading?.[0].length ?? 0);
    const words = [...body.matchAll(/\S+/g)];
    for (let i = 0; i < words.length; i += maxWords) {
      const content = body.slice(words[i].index, words[i + maxWords]?.index).trim();
      chunks.push({ id: "chunk-" + (chunks.length + 1), section, content });
    }
  }
  return chunks;
}
