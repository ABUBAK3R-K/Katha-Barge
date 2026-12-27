# Katha-Barge — Production Deployment & Cost-Safety Guide

## 1. Recommended Architecture (Vercel + Mumbai `bom1`)
- **Primary Region:** `bom1` (Mumbai, India) configured in `vercel.json` to minimize RTT to `https://api.sarvam.ai` and Indian library readers.
- **Function Timeouts (`maxDuration`):**
  - `60s`: `/api/ingest`, `/api/library/load-book`, `/api/debate/generate`, `/api/barge-in`
  - `30s`: `/api/tts`, `/api/barge-in/stt`, `/api/stt`, `/api/marginalia`
- **Edge CDN Caching:**
  - `GET /api/library/browse` -> `public, s-maxage=86400, stale-while-revalidate=604800`
  - `GET /api/library/search` -> `public, s-maxage=300, stale-while-revalidate=3600`
  - Static 236-book catalog (`src/data/library-catalog.json`) stays server-only and is never shipped in the browser JS bundle.

---

## 2. Environment Variables (Vercel Project Settings)
Configure these under **Project Settings -> Environment Variables** (Production & Preview):

| Variable | Required | Scope | Notes |
|---|---|---|---|
| `SARVAM_API_KEY` | **Yes** | Server-only | Never prefix with `NEXT_PUBLIC_`. |
| `SARVAM_API_BASE_URL` | Optional | Server-only | Defaults to `https://api.sarvam.ai`. |

---

## 3. Built-In Cost & Security Guardrails (Zero Cost Surprises)
1. **Bounded LRU + TTL Caches (`src/lib/cache.ts`):**
   - `debateCache` (max 100 scripts, 6h TTL), `ttsCache` (max 60 MP3 turns, 2h TTL), `chunkEmbeddingCache` (max 40 vector sets, 6h TTL).
   - Client-side `clientTtsCacheRef` capped at 30 entries + in-flight request deduplication (`pendingTtsRef`) + next-turn prefetch gated until current turn `audio.play()` starts.
2. **Sliding-Window Per-IP Rate Limiting (`src/lib/rateLimit.ts`):**
   - `/api/ingest`: `8 req/min`
   - `/api/library/load-book`: `12 req/min`
   - `/api/debate/generate`: `25 req/min`
   - `/api/barge-in`, `/api/barge-in/stt`, `/api/marginalia`, `/api/embeddings`: `30 req/min`
   - `/api/tts`: `60 req/min`
3. **Payload & Upload Caps:**
   - PDF / image uploads capped at **4 MB** (below Vercel's 4.5 MB body cap).
   - Voice clips capped at **3.5 MB**; TTS input clipped at **2,400 chars**; barge-in transcript capped at **1,000 chars**; embedding batches capped at **24 chunks**.
4. **SSRF Protection (`src/lib/security.ts`):**
   - `load-book` validates external `textUrl` / `pdfUrl` against an explicit domain allowlist (`gutendex.com`, `gutenberg.org`, `en.wikisource.org`, `openlibrary.org`, `export.arxiv.org`, `arxiv.org`, `directory.doabooks.org`, `library.oapen.org`, `d2l.ai`) and rejects loopback/private/link-local IP ranges.
5. **Upstream Spend Caps:**
   - Before sharing a public demo URL, set a daily/monthly credit spend alert & hard quota in the **Sarvam AI / Indus Portal** billing settings.
   - For multi-region horizontal scale beyond hackathon traffic, swap `LruTtlCache` and `rateLimit.ts` to **Upstash Redis** (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) so cache hits and rate limits share across all serverless instances.

---

## 4. Deploy Steps
1. Push `main` to GitHub (`git push origin main`).
2. Import the repository in **Vercel** (`Framework Preset: Next.js`).
3. Add `SARVAM_API_KEY` in Environment Variables and deploy.
4. Verify live readiness at `GET https://<your-app>.vercel.app/api/health` (expects `{"ok":true,"sarvamConfigured":true,"catalogSize":236}`).
