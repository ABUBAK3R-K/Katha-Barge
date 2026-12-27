import { createHash } from "crypto";
import type { NextRequest } from "next/server";

const ALLOWED_EXTERNAL_HOSTS = new Set([
  "gutendex.com",
  "www.gutendex.com",
  "www.gutenberg.org",
  "gutenberg.org",
  "en.wikisource.org",
  "openlibrary.org",
  "covers.openlibrary.org",
  "export.arxiv.org",
  "arxiv.org",
  "directory.doabooks.org",
  "library.oapen.org",
  "d2l.ai",
  "incompleteideas.net",
]);

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "::1" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  // IPv4 private / link-local / loopback ranges
  if (/^127\./.test(lower)) return true;
  if (/^10\./.test(lower)) return true;
  if (/^192\.168\./.test(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower)) return true;
  if (/^0\./.test(lower)) return true;
  return false;
}

/**
 * Validates external book/PDF URLs against an explicit allowlist to block SSRF.
 */
export function isAllowedExternalBookUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLoopbackHost(host)) return false;
    if (parsed.protocol === "http:" && host !== "incompleteideas.net") {
      return false;
    }
    return ALLOWED_EXTERNAL_HOSTS.has(host);
  } catch {
    return false;
  }
}

export function parseKeytermsSafe(raw: unknown): string[] {
  let list: unknown[] = [];
  if (typeof raw === "string") {
    if (!raw.trim()) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  } else if (Array.isArray(raw)) {
    list = raw;
  }
  return list
    .filter((item): item is string | number => typeof item === "string" || typeof item === "number")
    .map((item) => String(item).trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 50);
}

export async function readJsonBodySafe<T = Record<string, unknown>>(
  req: NextRequest
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const text = await req.text();
    if (!text.trim()) return { ok: false, error: "Empty JSON request body." };
    const data = JSON.parse(text) as T;
    if (!data || typeof data !== "object") {
      return { ok: false, error: "Request body must be a JSON object." };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: "Invalid JSON request body." };
  }
}

export function hashShort(input: string): string {
  return createHash("sha256").update(input).digest("hex").slice(0, 16);
}
