# Katha-Barge

> **Sarvam Year-End Hackathon · Track: Resolution 01 — Read More Books**  
Katha-Barge helps readers question a passage in their own language, check the source and practice explaining it from memory.

## Try the reading loop

1. Open **Studio** and select the Arthashastra study guide. Listen to a turn or read the transcript.
2. Type or speak “A weaker king could use a peace treaty to buy time and build capacity against a rival.”
3. Choose **Show in source** to inspect the highlighted sentence. The quote is an exact span of the displayed material. Its relevance is an AI judgment. The bundled guides are summaries.
4. Open **Explain It Back**, answer from memory and retry after reviewing the reference. Return to **Continue reading** after refreshing. Review dates are set one day after an attempt.
5. Try an unrelated question to see how the reader handles missing evidence.

The catalog distinguishes study guides, text sources, PDF listings and discussions. Some listings supply metadata or abstracts only. Studio identifies what was actually loaded. A chapter debate uses up to 6,000 source characters. Source inspection uses up to 12,000. A long document may need splitting. Uploads are limited to 4 MB. Use one clear page for OCR.

## Reading Desk

The desk opens from Library and Studio. Keyboard users can close it with Escape.

- **Daily recall** collects cards from Explain It Back, note conversions, manual entries and Boss Fights. Reveal the answer, self-assess and review again in ten minutes or tomorrow. Successful intervals double to a maximum of 30 days. The queue shows the oldest due card first.
- **Reading goals** track distinct local calendar days. Choose a target of 1–7 days per Monday–Sunday week. Mark a reading day in Studio, pin a note or complete a recall exercise. A streak can continue from yesterday until the end of today.
- **Memory Boss Fight** offers three chapter-based rounds. A missed round opens a guided follow-up. Retry an answer or rate it to create a review card. The final count is your self-assessment. Live AI coaching is separate.
- **Knowledge graph** links concepts to books and chapter cards. Choose a concept to inspect its connections, follow a related concept or edit a card’s label. Shared labels use exact matches after trimming, Unicode normalization and lowercasing.
- **Cross-book debate** compares two different study guides or recent excerpts. Enter a question, inspect each host’s source, listen and link both readings in the graph. Without live generation the desk shows a pair of source excerpts.
- **Reading clubs** share one curated guide, an opening question, posts and completion updates by invitation code. The client checks for updates every six seconds while the club is visible. Leave to remove the invitation from the browser tab. This does not erase posts in the room.

## Data and availability

Live requests send the relevant text, recordings or uploads to Sarvam through server routes. Your browser stores up to five recent reading snapshots (including excerpts of uploads), review dates, preferences and notes. Use **Clear reading history** to remove snapshots, dates and notes and pause saving for the session. Personal learning records remain local. Cards and reading days are included in Clear reading history. Club rooms are shared separately. Anyone with the invitation can read and post, and display names are unverified. Do not post private material. For shared deployments configure the optional Redis store in [DEPLOYMENT.md](./DEPLOYMENT.md). Raw recordings are excluded from reading history.

Without a key, try the bundled scripts, local passage matching, typed notes, text uploads and recall self-checks. Live AI scores, voice recognition and scans require service access. Scores describe individual responses, not measured long-term retention.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm run build` and `npm test`. The browser suite uses installed Chrome and an isolated localhost server. Set BROWSER_CHANNEL=msedge for Edge. After building, `npm run test:live` exercises the configured Sarvam services with public example text and consumes credits.

## Architecture

```text
+-------------------------------------------------------------------+
|                     Next.js 15 Studio UI                          |
|  - 10-Language + EN Switcher  - Dual-Host Audio Player & Waveforms|
|  - Push-to-Talk Barge-In      - Live Prism Retention HUD          |
|  - Voice Marginalia Pad       - Collapsible Sarvam Telemetry Strip|
+---------------------------------+---------------------------------+
                                  | REST / JSON / Audio Blobs
+---------------------------------v---------------------------------+
|                 Next.js API Layer (/src/app/api/*)                |
|  - Central Language Router (od-IN vs or-IN + en-IN mapper)        |
|  - Audio cache by text, language and speaker|
|  - Passage retrieval, scoring, reply and speech telemetry    |
+--+----------+----------+----------+----------+----------+---------+
   |          |          |          |          |          |
   v          v          v          v          v          v
Sarvam 105B  Prism      Mayura v1  Bulbul V4  Saaras V4  Vision v1 /
& 105B-Conv  (/v2/sys1) (codemix)  (flash)    (codemix)  Dictate /
                                                         Gemma-2
```

---

## Sarvam Product Stack & File Mapping

| Sarvam Product | Model ID | Role in Katha-Barge | Code Location |
|---|---|---|---|
| **Sarvam 105B** | `sarvam-105b` | Generates 6-turn native-script code-mixed debate + 30–40 chapter keyterms | `src/lib/sarvam.ts`, `src/app/api/debate/generate/route.ts` |
| **Sarvam 105B Conversations** | `sarvam-105b-conversations` | Steered live host comeback grounded in book citations during barge-in after retrieval and scoring | `src/lib/sarvam.ts`, `src/app/api/barge-in/route.ts` |
| **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | Scores reader barge-ins across 4 `noul` probes (`surface_recall`, `deep_synthesis`, `core_misconception`, `ready_for_boss_fight`) | `src/lib/sarvam.ts`, `src/app/api/barge-in/route.ts` |
| **Mayura** | `mayura:v1` (`/translate`) | Translates/adapts debate transcripts across 10 Indian languages + `en-IN` in `code-mixed` mode | `src/lib/sarvam.ts`, `src/app/api/debate/generate/route.ts` |
| **Bulbul V4 Flash** | `bulbul:v4-flash` (`/text-to-speech`) | Dual-host expressive audio synthesis with distinct persona speaker IDs & gapless turn prefetch | `src/lib/sarvam.ts`, `src/app/api/tts/route.ts`, `src/app/api/barge-in/route.ts` |
| **Saaras V4** | `saaras:v4` (`/speech-to-text`) | Code-mixed voice barge-in transcription with up to 50 chapter `keyterms` | `src/lib/sarvam.ts`, `src/app/api/barge-in/stt/route.ts`, `src/app/api/stt/route.ts`, `src/app/api/barge-in/route.ts` |
| **Document AI** | `sarvam-vision-v1` (`/doc-ai/v1/job/parse`) | PDF & scanned textbook OCR using `language` parameter and `output_format: "md"` | `src/lib/sarvam.ts`, `src/app/api/ingest/route.ts` |
| **Dictate** | `dictate-v1-2026-11-05` (`/v2/dictate`) | Cleans spoken Voice Marginalia notes into study cards (`or-IN` for Odia) | `src/lib/sarvam.ts`, `src/app/api/marginalia/route.ts` |
| **Token Factory Embeddings** | `embeddinggemma-2` (`/v2/embeddings`) | In-memory cosine similarity RAG with task prefixes for candidate passages | `src/lib/sarvam.ts`, `src/lib/vector.ts`, `src/app/api/embed/route.ts`, `src/app/api/embeddings/route.ts` |

---

## Supported Indian Languages + English (`src/lib/languages.ts`)

All API calls resolve language codes through `getSarvamLangCode(langKey, apiType)`, handling Sarvam's Odia split (`od-IN` for REST `saaras:v4` / `bulbul:v4-flash` / `mayura:v1` / `sarvam-vision-v1` vs `or-IN` for `dictate-v1-2026-11-05` / Realtime STT / Document Translation):

| Language | Native Script | REST STT / TTS / Mayura / DocAI | Dictate / Realtime / Doc Translation |
|---|---|---|---|
| Hindi | हिन्दी | `hi-IN` | `hi-IN` |
| Bengali | বাংলা | `bn-IN` | `bn-IN` |
| Gujarati | ગુજરાતી | `gu-IN` | `gu-IN` |
| Kannada | ಕನ್ನಡ | `kn-IN` | `kn-IN` |
| Malayalam | മലയാളം | `ml-IN` | `ml-IN` |
| Marathi | मराठी | `mr-IN` | `mr-IN` |
| **Odia** | **ଓଡ଼ିଆ** | **`od-IN`** | **`or-IN`** |
| Punjabi | ਪੰਜਾਬੀ | `pa-IN` | `pa-IN` |
| Tamil | தமிழ் | `ta-IN` | `ta-IN` |
| Telugu | తెలుగు | `te-IN` | `te-IN` |
| English (IN) | English (IN) | `en-IN` | `en-IN` |

---

## Quick Start (3 Steps)

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env.local
   # Add your SARVAM_API_KEY to .env.local
   # (Optional: SARVAM_API_BASE_URL=https://api.sarvam.ai)
   ```
3. **Run the Studio:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) to play the pre-cached *Arthashastra*, *Atomic Habits*, and *System Design* debates, switch across 10 Indian languages + `en-IN`, and test live **Barge In** + **Prism Retention HUD** scoring.

---

## Keyboard Shortcuts
- `Space` — Play / Pause debate
- `B` — Toggle Barge In microphone capture
- `N` — Focus Voice Marginalia input
- `M` — Mute or unmute playback
