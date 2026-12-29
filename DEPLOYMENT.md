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

## 3. Cost controls and limits
1. **Bounded LRU + TTL Caches (`src/lib/cache.ts`):**
   - `debateCache` (max 100 scripts, 6h TTL), `ttsCache` (max 60 audio turns, 2h TTL), `chunkEmbeddingCache` (max 40 vector sets, 6h TTL).
   - Client-side `clientTtsCacheRef` capped at 30 entries + in-flight request deduplication (`pendingTtsRef`) + next-turn prefetch gated until current turn `audio.play()` starts.
2. **Sliding-Window Per-IP Rate Limiting (`src/lib/rateLimit.ts`):**
   - `/api/ingest`: `8 req/min`
   - `/api/library/load-book` and `/api/recall` each allow `12 req/min`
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

## 4. Shared reading clubs

The default room store lives inside one server process. It supports local multi-browser testing. Server restarts and separate serverless instances can lose or split these rooms. For public multi-instance use, set both server-only variables below to the same Upstash Redis database on each instance.

- `UPSTASH_REDIS_REST_URL` points at the HTTPS REST endpoint.
- `UPSTASH_REDIS_REST_TOKEN` is the server credential for Redis commands including EVAL and list operations.

Rooms use a random invitation as the access credential. The initial prompt and latest 99 updates expire seven days after the last write. No user accounts or identity verification are provided. Partial configuration or a failed shared store returns a service error. Do not publish room codes or log request bodies. After deployment, create a room in one browser and join in a second browser. Verify that replies appear on both after refreshing. The automated suite isolates club tests in process memory.

## 5. Deploy Steps
1. Push `main` to GitHub (`git push origin main`).
2. Import the repository in **Vercel** (`Framework Preset: Next.js`).
3. Add `SARVAM_API_KEY` in Environment Variables and deploy.
4. Check server configuration at `GET https://<your-app>.vercel.app/api/health` (expects `{"ok":true,"sarvamConfigured":true,"catalogSize":236}`).
5. Run the [walkthrough](./SUBMISSION.md) on the deployed site. Confirm the live reply, the matching source line and feedback after a retry. The health response only indicates key presence. Test the HTTPS microphone flow on a real phone.
6. Run `npm run build` and `npm test` after changes. The offline test uses fixtures for library chapters and audio controls. The optional `npm run test:live` uses real credits and a synthetic one-page document. The demo remains dependent on upstream availability and per-instance cache state.
