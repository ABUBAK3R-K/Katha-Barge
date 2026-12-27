import type { NextRequest } from "next/server";

interface Bucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __kathaRateBuckets?: Map<string, Bucket>;
};

const buckets =
  globalForRateLimit.__kathaRateBuckets ?? new Map<string, Bucket>();
globalForRateLimit.__kathaRateBuckets = buckets;

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    return fwd.split(",")[0].trim() || "unknown";
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

/**
 * Lightweight sliding-window rate limiter to protect Sarvam hackathon/production credits.
 */
export function checkRateLimit(
  req: NextRequest,
  bucketName: string,
  maxRequests: number,
  windowMs = 60_000
): { allowed: boolean; retryAfterSec: number } {
  const ip = getClientIp(req);
  const key = `${bucketName}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  const existing = buckets.get(key);
  const recent = existing
    ? existing.timestamps.filter((t) => t > cutoff)
    : [];

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });

  // Prevent unbounded IP bucket map growth
  if (buckets.size > 2000) {
    const firstKey = buckets.keys().next().value;
    if (firstKey) buckets.delete(firstKey);
  }

  return { allowed: true, retryAfterSec: 0 };
}
