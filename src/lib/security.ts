import { createHash } from "crypto";
import path from "node:path";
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
  "hdl.handle.net",
  "d2l.ai",
  "incompleteideas.net",
]);

const MAX_JSON_BODY_BYTES = 512 * 1024; // 512 KB

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const bare = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    bare === "localhost" ||
    bare === "::1" ||
    bare === "::" ||
    bare.endsWith(".local") ||
    bare.endsWith(".internal")
  ) {
    return true;
  }

  // IPv6 ULA (fc00::/7), link-local (fe80::/10), and IPv4-mapped IPv6
  if (/^f[cd][0-9a-f:]*$/i.test(bare)) return true;
  if (/^fe[89ab][0-9a-f:]*$/i.test(bare)) return true;
  const v4 = bare.startsWith("::ffff:") ? bare.slice(7) : bare;

  // IPv4 private / link-local / loopback / unspecified ranges
  if (/^127\./.test(v4)) return true;
  if (/^10\./.test(v4)) return true;
  if (/^192\.168\./.test(v4)) return true;
  if (/^169\.254\./.test(v4)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(v4)) return true;
  if (/^0\./.test(v4)) return true;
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
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (isPrivateOrLoopbackHost(host)) return false;
    if (parsed.protocol === "http:" && host !== "incompleteideas.net") {
      return false;
    }
    return ALLOWED_EXTERNAL_HOSTS.has(host);
  } catch {
    return false;
  }
}

/**
 * Fetches an external book/PDF URL with manual redirect handling so every
 * redirect hop is re-validated against the allowlist (SSRF protection).
 */
export async function safeFetchExternalUrl(
  rawUrl: string,
  init: RequestInit = {},
  maxRedirects = 3
): Promise<Response> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isAllowedExternalBookUrl(currentUrl)) {
      throw new Error("Disallowed external URL or redirect target.");
    }
    const res = await fetch(currentUrl, {
      ...init,
      redirect: "manual",
    });

    if (
      res.status === 301 ||
      res.status === 302 ||
      res.status === 303 ||
      res.status === 307 ||
      res.status === 308
    ) {
      const location = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!location) {
        throw new Error(`Redirect (${res.status}) missing Location header.`);
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return res;
  }
  throw new Error("Too many external redirects.");
}

export async function readTextWithByteCap(
  res: Response,
  maxBytes: number
): Promise<string> {
  const lenHeader = Number(res.headers.get("content-length") || 0);
  if (Number.isFinite(lenHeader) && lenHeader > maxBytes * 4) {
    await res.body?.cancel().catch(() => {});
    throw new Error("Remote text exceeds safe size cap.");
  }

  const reader = res.body?.getReader();
  if (!reader) {
    return (await res.text()).slice(0, maxBytes);
  }

  const decoder = new TextDecoder();
  let total = 0;
  let out = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    out += decoder.decode(value, { stream: true });
    if (total >= maxBytes) {
      await reader.cancel().catch(() => {});
      break;
    }
  }
  out += decoder.decode();
  return out;
}

export async function readBufferWithByteCap(
  res: Response,
  maxBytes: number
): Promise<Buffer> {
  const lenHeader = Number(res.headers.get("content-length") || 0);
  if (Number.isFinite(lenHeader) && lenHeader > maxBytes) {
    await res.body?.cancel().catch(() => {});
    throw new Error("Remote binary exceeds safe size cap.");
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error("Remote binary exceeds safe size cap.");
    }
    return buf;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error("Remote binary exceeds safe size cap.");
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}

export function sanitizeFilename(raw: string | undefined, fallback: string): string {
  const base = path.posix.basename((raw || "").replace(/\\/g, "/")).trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
  return cleaned && cleaned !== "." && cleaned !== ".." ? cleaned : fallback;
}

export function isAcceptedAudioMime(rawMime?: string | null): boolean {
  if (!rawMime || !rawMime.trim()) return true; // allow missing browser MIME when extension/field is audio
  const base = rawMime.split(";")[0].trim().toLowerCase();
  return base.startsWith("audio/") || base === "video/webm" || base === "application/octet-stream";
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
    const contentLen = Number(req.headers.get("content-length") || 0);
    if (Number.isFinite(contentLen) && contentLen > MAX_JSON_BODY_BYTES) {
      return { ok: false, error: "JSON request body exceeds 512 KB limit." };
    }
    const text = await req.text();
    if (text.length > MAX_JSON_BODY_BYTES) {
      return { ok: false, error: "JSON request body exceeds 512 KB limit." };
    }
    if (!text.trim()) return { ok: false, error: "Empty JSON request body." };
    const data = JSON.parse(text) as T;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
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
