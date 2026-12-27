import type { DebateScript } from "./types";

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export class LruTtlCache<V> {
  private map = new Map<string, CacheEntry<V>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries: number, ttlMs: number) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

const globalForCache = globalThis as unknown as {
  __kathaDebateLru?: LruTtlCache<DebateScript>;
  __kathaTtsLru?: LruTtlCache<{
    audioBase64: string;
    mimeType: string;
    speakerId: string;
  }>;
  __kathaChunkEmbedLru?: LruTtlCache<number[][]>;
};

export const debateCache =
  globalForCache.__kathaDebateLru ?? new LruTtlCache<DebateScript>(100, SIX_HOURS_MS);
globalForCache.__kathaDebateLru = debateCache;

export const ttsCache =
  globalForCache.__kathaTtsLru ??
  new LruTtlCache<{
    audioBase64: string;
    mimeType: string;
    speakerId: string;
  }>(60, TWO_HOURS_MS);
globalForCache.__kathaTtsLru = ttsCache;

export const chunkEmbeddingCache =
  globalForCache.__kathaChunkEmbedLru ??
  new LruTtlCache<number[][]>(40, SIX_HOURS_MS);
globalForCache.__kathaChunkEmbedLru = chunkEmbeddingCache;
