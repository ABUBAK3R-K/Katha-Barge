# 5-Day Master Execution Plan (Dec 25 – Dec 29, 2026)

*Hard Deadline: Dec 30, 12:00 AM IST. All daily quotas reset at 12:00 AM IST.*

---

## Day 1 — Today, Dec 25 (5:00 PM – 11:59 PM IST)
**Goal:** Lock early tiebreaker, Commit 1/5, *Started* (+10), first 3–4 Sarvam products (+30–35), and 5 high-signal posts (+20).

* **5:00 – 6:15 PM (Core Scaffold):**
  * Get Indus API key and verify 1,000 credits.
  * Run the Day 1 Master Prompt to generate the Next.js repo `katha-barge`.
  * Wire **Product #1 (`sarvam-105b`)**, **Product #2 (`sarvam-prism`)**, and **Product #3 (`mayura:v1`)** + the 10-language `od-IN`/`or-IN` router + 3 cached Indian presets.
* **6:15 – 6:45 PM (Tiebreaker Lock):**
  * Push **Commit #1** to public GitHub repo.
  * Submit **Send an update** (*Started* — +10 pts) immediately to lock early tiebreaker.
  * Publish **Post #1 (X):** Project announcement + architecture diagram. Log it immediately.
* **7:00 – 9:30 PM (Voice & First Deploy):**
  * Wire **Product #4 (`bulbul:v4-flash`)** dual-host playback with native-script code-mixing.
  * Deploy live to Vercel.
  * Publish **Post #2 (X/Shorts):** 15-sec clip of the 2 hosts debating *Arthashastra* in Hinglish/Kannada.
  * Publish **Post #3 (DEV/Hashnode):** Short technical note on the `od-IN`/`or-IN` 10-language router & native-script code-mixing for Bulbul V4.
* **9:30 – 11:45 PM (Prism HUD & Wrap):**
  * Wire the live **Prism Retention HUD** UI with text barge-in testing. Push Commit #2.
  * Publish **Post #4 (LinkedIn):** Day 1 build recap + live 44 ms Prism latency screenshot.
  * Publish **Post #5 (X):** Sarvam Builder Studio card + Day 1 progress update. Log all 5 posts before 11:50 PM IST.

---

## Day 2 — Dec 26
**Goal:** Complete full voice Barge-In loop, all 10 languages live, *Building* (+30), Live Link (+10), Commit 2/5, 5 posts (+20).

* **Morning:** Wire **Product #5 (`saaras:v4`)** with dynamic chapter `keyterms` prompting + **Product #2b (`sarvam-105b-conversations`)** for low-latency barge-in comebacks.
* **Afternoon:** Test all **10 Indian languages** end-to-end (Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu) — verify Odia `od-IN` works cleanly on `saaras:v4`, `bulbul:v4-flash`, and `mayura:v1`.
* **Evening:** Polish the **DebateStage** + animated waveforms + **Telemetry Strip**. Push Commit #3.
* **Submissions:** Submit **Send an update** (*Building* + Live Vercel Link).
* **5 Posts:** (1) X: Keyterm prompting code snippet, (2) DEV: How 44 ms Prism steers live podcast hosts, (3) X/Reel: Live voice barge-in clip, (4) LinkedIn: Testing all 10 Indian languages live, (5) X: Telemetry strip latency breakdown.

---

## Day 3 — Dec 27
**Goal:** Wire remaining 3 Sarvam products (total 8 products = 55 pts), Commit 3/5, 5 posts (+20).

* **Morning:** Wire **Product #6 (`sarvam-vision-v1` Document AI)** for custom PDF / scanned regional textbook upload (using `language` param).
* **Afternoon:** Wire **Product #7 (`embeddinggemma-2` Token Factory)** for in-memory cosine similarity book citations during barge-ins.
* **Evening:** Wire **Product #8 (`dictate-v1-2026-11-05`)** for the **Voice Marginalia** study-notes drawer (verify Odia uses `or-IN` here). Push Commit #4.
* **5 Posts:** (1) X: Uploading a scanned Indian textbook page to Document AI, (2) DEV: Building zero-DB RAG with Token Factory `embeddinggemma-2`, (3) X/Short: Voice Marginalia demo with Dictate, (4) LinkedIn: 8 Sarvam APIs orchestrated in one studio, (5) X: Memory Boss Fight preview.

---

## Day 4 — Dec 28
**Goal:** Memory Boss Fight, edge-case hardening, **Product Feedback Form (+10)**, Commit 4/5, 5 posts (+20).

* **Morning:** Build the **Memory Boss Fight** modal (3 rapid-fire counter-arguments scored by Prism) + exportable study notes (Markdown download).
* **Afternoon:** Full QA pass: mic permission denied fallback, empty audio handling, rate-limit/error toasts, mobile layout polish, credit usage audit.
* **Evening:** Compile every real API quirk, latency observation, and DX suggestion you encountered (e.g., `od-IN`/`or-IN` split, `sarvam-vision-v1` param naming, Prism schema ergonomics) and submit the **Sarvam Product Feedback Form (+10 pts)**. Push Commit #5.
* **5 Posts:** (1) X: Memory Boss Fight clip, (2) DEV: Lessons from 4 days of shipping on Sarvam's v4 + Prism stack, (3) X/Short: Switching one book debate across 5 Indian languages in 15 seconds, (4) LinkedIn: Engineering deep-dive on latency & credit optimization, (5) X: Pre-launch teaser.

---

## Day 5 — Dec 29 (Final Day — Submit by 10:00 PM IST)
**Goal:** 90-second Demo Video (+10), Clear README (+5), *Shipped* (+50), Commit 5/5 (+20 with streak bonus), Final 5 posts (+20).

* **Morning:** Write a crisp, judge-ready **`README.md`** featuring:
  * Architecture diagram
  * Table of all 8 Sarvam products + exact file paths where each is called
  * List of all 10 supported Indian languages
  * 3-step local setup (`npm install`, `.env`, `npm run dev`)
* **Afternoon:** Record a tight **90-second Demo Video**:
  * `0:00–0:10`: Open immediately with live dual-host Hinglish/Kannada debate + live voice Barge-In (no "Hi everyone" intro).
  * `0:10–0:35`: Show the 44 ms Prism Retention HUD reacting to a misconception + host correcting with a book citation.
  * `0:35–0:55`: Flip languages live across Tamil/Hindi/Bengali + show Voice Marginalia (`Dictate`).
  * `0:55–1:15`: Upload a scanned page (`Document AI`) + highlight the live Sarvam Telemetry Strip.
  * `1:15–1:30`: Show Memory Boss Fight + live URL.
* **Evening (Before 10:00 PM IST):**
  * Push final **Commit #6** (locks 5/5 streak + 15-pt bonus).
  * Submit **Send an update** (*Shipped* + Live Link + Demo Video).
  * Submit official **Discord final submission form**.
  * Publish final **5 Posts** (Launch thread, LinkedIn demo video, DEV retrospective, YouTube Short, Discord showcase) and log all links before 11:30 PM IST.