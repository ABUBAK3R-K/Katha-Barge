import { randomUUID } from "node:crypto";
import { redisCommand, redisConfigured } from "./redis";
import { hashShort } from "./security";
import type { NextRequest } from "next/server";

interface Bucket {
  timestamps: number[];
  expiresAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __kathaRateBuckets?: Map<string, Bucket>;
};

const buckets =
  globalForRateLimit.__kathaRateBuckets ?? new Map<string, Bucket>();
globalForRateLimit.__kathaRateBuckets = buckets;

export function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    const last = vercelIp.split(",").pop()?.trim();
    if (last) return last;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    // Use rightmost proxy-appended IP rather than client-spoofable leftmost value
    const last = fwd.split(",").pop()?.trim();
    if (last) return last;
  }
  return "local";
}

function pruneExpiredBuckets(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.expiresAt <= now) {
      buckets.delete(key);
    }
  }
  while (buckets.size > 2000) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

/**
 * Lightweight sliding-window rate limiter to protect Sarvam hackathon/production credits.
 */
const windowScript = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local span = tonumber(ARGV[2])
redis.call("ZREMRANGEBYSCORE", key, "-inf", now-span)
if redis.call("ZCARD", key) >= tonumber(ARGV[3]) then
  local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
  return math.max(1, math.ceil((oldest[2]+span-now)/1000))
end
redis.call("ZADD", key, now, ARGV[4])
redis.call("PEXPIRE", key, span)
return 0`;

export async function checkRateLimit(
  req: NextRequest,
  bucketName: string,
  maxRequests: number,
  windowMs = 60_000
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const ip = getClientIp(req);
  const key = `${bucketName}:${ip}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  if (redisConfigured && bucketName !== "club-read") {
    try {
      const retry = await redisCommand(["EVAL", windowScript, 1,
        "katha:limits:" + hashShort(key), now, windowMs, maxRequests, randomUUID()], 1800);
      if (typeof retry === "number") return { allowed: retry === 0, retryAfterSec: retry };
    } catch {
      // Still enforce the per-instance limit during a temporary store outage.
    }
  }
  const existing = buckets.get(key);
  const recent = existing
    ? existing.timestamps.filter((t) => t > cutoff)
    : [];

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.delete(key);
    buckets.set(key, { timestamps: recent, expiresAt: now + windowMs });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  buckets.delete(key);
  buckets.set(key, { timestamps: recent, expiresAt: now + windowMs });

  if (buckets.size > 2000) {
    pruneExpiredBuckets(now);
  }

  return { allowed: true, retryAfterSec: 0 };
}
