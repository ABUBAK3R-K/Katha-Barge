import type { DebateScript } from "./types";

const globalForCache = globalThis as unknown as {
  __kathaDebateCache?: Map<string, DebateScript>;
  __kathaTtsCache?: Map<string, { audioBase64: string; mimeType: string; speakerId: string }>;
  __kathaChunkEmbedCache?: Map<string, number[][]>;
};

export const debateCache =
  globalForCache.__kathaDebateCache ?? new Map<string, DebateScript>();
globalForCache.__kathaDebateCache = debateCache;

export const ttsCache =
  globalForCache.__kathaTtsCache ??
  new Map<string, { audioBase64: string; mimeType: string; speakerId: string }>();
globalForCache.__kathaTtsCache = ttsCache;

export const chunkEmbeddingCache =
  globalForCache.__kathaChunkEmbedCache ?? new Map<string, number[][]>();
globalForCache.__kathaChunkEmbedCache = chunkEmbeddingCache;
