# Katha-Barge

> **Sarvam Year-End Hackathon · Track: Resolution 01 — Read More Books**  
> Turn any book chapter or scanned page into an **interruptible 2-host audio debate across 10 Indian languages + English (`en-IN`)**, with **~44 ms Sarvam Prism comprehension scoring** and **Voice Marginalia**.

---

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
|  - Slot Cache (presetId, language, turnIndex) — 1,000-credit guard|
|  - Parallel Barge-In Orchestration + Latency Telemetry Wrapper    |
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
| **Sarvam 105B Conversations** | `sarvam-105b-conversations` | Steered live host comeback grounded in book citations during barge-in (runs in parallel with Prism) | `src/lib/sarvam.ts`, `src/app/api/barge-in/route.ts` |
| **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | Scores reader barge-ins across 4 `noul` probes (`surface_recall`, `deep_synthesis`, `core_misconception`, `ready_for_boss_fight`) | `src/lib/sarvam.ts`, `src/app/api/barge-in/route.ts` |
| **Mayura** | `mayura:v1` (`/translate`) | Translates/adapts debate transcripts across 10 Indian languages + `en-IN` in `code-mixed` mode | `src/lib/sarvam.ts`, `src/app/api/debate/generate/route.ts` |
| **Bulbul V4 Flash** | `bulbul:v4-flash` (`/text-to-speech`) | Dual-host expressive audio synthesis with distinct persona speaker IDs & gapless turn prefetch | `src/lib/sarvam.ts`, `src/app/api/tts/route.ts`, `src/app/api/barge-in/route.ts` |
| **Saaras V4** | `saaras:v4` (`/speech-to-text`) | Code-mixed voice barge-in transcription with up to 50 chapter `keyterms` | `src/lib/sarvam.ts`, `src/app/api/barge-in/stt/route.ts`, `src/app/api/stt/route.ts`, `src/app/api/barge-in/route.ts` |
| **Document AI** | `sarvam-vision-v1` (`/doc-ai/v1/job/parse`) | PDF & scanned textbook OCR using `language` parameter and `output_format: "md"` | `src/lib/sarvam.ts`, `src/app/api/ingest/route.ts` |
| **Dictate** | `dictate-v1-2026-11-05` (`/v2/dictate`) | Cleans spoken Voice Marginalia notes into study cards (`or-IN` for Odia) | `src/lib/sarvam.ts`, `src/app/api/marginalia/route.ts` |
| **Token Factory Embeddings** | `embeddinggemma-2` (`/v2/embeddings`) | In-memory cosine similarity RAG with task prefixes for exact book citations | `src/lib/sarvam.ts`, `src/lib/vector.ts`, `src/app/api/embed/route.ts`, `src/app/api/embeddings/route.ts` |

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
- `M` — Focus Voice Marginalia input
