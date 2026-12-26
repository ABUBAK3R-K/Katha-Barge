# System Architecture: Katha-Barge

## 1. High-Level Architecture
Katha-Barge uses a **single-repo Next.js (App Router) + TypeScript** architecture deployed on Vercel. All Sarvam API calls are executed server-side via Next.js Route Handlers (`/api/*`) to protect `SARVAM_API_KEY`, enforce credit-saving caching, and return unified latency telemetry.

```text
+-------------------------------------------------------------------+
|                     Next.js Frontend (Studio UI)                  |
|  - 10-Language Switcher   - Dual-Host Audio Player & Waveforms    |
|  - Push-to-Talk Barge-In  - Live Prism Retention HUD              |
|  - Voice Marginalia Pad   - Collapsible Sarvam Telemetry Strip    |
+---------------------------------+---------------------------------+
                                  | REST / JSON / Audio Blobs
+---------------------------------v---------------------------------+
|                 Next.js API Layer (/src/app/api/*)                |
|  - Central Language Router (od-IN vs or-IN mapper)                |
|  - In-Memory / JSON Preset Cache (1,000-credit guardrail)         |
|  - Latency Instrumentation Wrapper (withTelemetry)                |
+--+----------+----------+----------+----------+----------+---------+
   |          |          |          |          |          |
   v          v          v          v          v          v
Document AI  105B &     Prism      Bulbul V4  Saaras V4  Mayura /
(vision-v1)  105B-Conv  (/v2/sys1) (flash)    (codemix)  Dictate /
                                                         Token Factory
```

---

## 2. The 10-Language Router (`src/lib/languages.ts`)
Sarvam's APIs have a critical language-code discrepancy for **Odia** (`od-IN` vs `or-IN`) and parameter naming (`language` vs `language_code`). All backend routes MUST resolve codes through one central mapper:

| Language | Display Name | REST STT (`Saaras`), TTS (`Bulbul`), `Mayura`, Doc AI | `Dictate`, Realtime STT, Dubbing |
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

---

## 3. Critical API Specifications & Gotchas

### A. Sarvam Prism (`/v2/systemone` — `sarvam-prism`)
* **Purpose:** 44 ms calibrated probability scoring of user barge-ins.
* **Schema Design:** Send the book excerpt summary + recent debate turn + user's barge-in transcript, and query 4 fixed `yes_no` / `score` dimensions:
  1. `surface_recall` (`yes_no`): Did the user merely repeat a surface fact?
  2. `deep_synthesis` (`yes_no`): Did the user connect the concept to a broader implication or counter-example?
  3. `core_misconception` (`yes_no`): Does the user's statement contradict the author's actual argument?
  4. `ready_for_boss_fight` (`yes_no`): Has the user demonstrated enough grasp to face the final challenge?
* **Routing Logic:**
  * If `P(core_misconception) > 0.65`: Instruct `sarvam-105b-conversations` to politely interrupt and correct the user with an exact citation.
  * If `P(deep_synthesis) > 0.70`: Instruct Host B to concede the point and escalate to a harder edge case.

### B. Bulbul V4 Flash (`bulbul:v4-flash`)
* **Dual-Host Persona Assignment:** Assign two distinct contrasting voices (e.g., Host A: warm, authoritative; Host B: energetic, skeptical) so the debate sounds unmistakably like two people.
* **Code-Mix Prompting Rule:** Prompt `sarvam-105b` to write Indic words in **native script** and English technical terms in **Latin script** (e.g., `यह framework काफी strong है, लेकिन author ने edge cases ignore किए हैं`). Never feed full Romanized Indic text to `bulbul:v4-flash`.

### C. Saaras V4 (`saaras:v4`)
* **Mode:** `mode: "codemix"`.
* **Keyterm Prompting:** Pass up to 50 chapter-specific terms extracted during ingestion (e.g., `["Arthashastra", "Chanakya", "Mandala Theory", "Kautilya"]`) into the `keyterms` parameter.

### D. Document AI (`sarvam-vision-v1`)
* **Model ID:** Must be `sarvam-vision-v1` (not `sarvam-vision`).
* **Parameter Name:** Uses `language` (not `language_code`).

### E. Token Factory (`embeddinggemma-2`)
* **Endpoint:** `/v2/embeddings`.
* **Usage:** Split book Markdown into ~300-word overlapping chunks, embed once per book, and run cosine similarity in-memory (zero external vector DB needed) to inject the top-2 grounded chunks into every `sarvam-105b-conversations` barge-in response.

---

## 4. API Route Map (`/src/app/api/`)
* `POST /api/ingest` — Accepts PDF/image upload → calls `sarvam-vision-v1` → chunks & embeds via `embeddinggemma-2` → extracts keyterms via `sarvam-105b`.
* `POST /api/debate/generate` — Takes book content + target language → generates 6-turn dual-host native-script code-mixed script via `sarvam-105b` (or translates cached script via `mayura:v1`).
* `POST /api/tts` — Takes `{ text, speaker, language }` → calls `bulbul:v4-flash` → returns base64/audio stream + `latency_ms`.
* `POST /api/barge-in` — Accepts audio blob (or text fallback) + chapter context + keyterms:
  1. Calls `saaras:v4` (if audio) with `keyterms`.
  2. Runs `sarvam-prism` + `embeddinggemma-2` retrieval in parallel (`Promise.all`).
  3. Calls `sarvam-105b-conversations` with Prism steering directives + retrieved book citation.
  4. Calls `bulbul:v4-flash` for the host's immediate spoken reply.
  5. Returns `{ transcript, prismScores, hostReply, citation, audioBase64, telemetry }`.
* `POST /api/marginalia` — Accepts voice note blob → calls `dictate-v1-2026-11-05` with chapter keyterms → returns clean formatted study note.

---

## 5. Folder Structure
```text
katha-barge/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── ingest/route.ts
│   │   │   ├── debate/generate/route.ts
│   │   │   ├── tts/route.ts
│   │   │   ├── barge-in/route.ts
│   │   │   └── marginalia/route.ts
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── LanguageSwitcher.tsx
│   │   ├── PresetSelector.tsx
│   │   ├── DebateStage.tsx
│   │   ├── PrismRetentionHUD.tsx
│   │   ├── BargeInControls.tsx
│   │   ├── MarginaliaDrawer.tsx
│   │   └── TelemetryStrip.tsx
│   ├── data/
│   │   └── presets.ts          # 3 cached Indian book presets
│   └── lib/
│       ├── languages.ts        # 10-language + od-IN/or-IN mapper
│       ├── sarvam.ts           # Typed Sarvam API wrappers + telemetry
│       └── vector.ts           # Lightweight cosine similarity RAG
├── .env.example
└── README.md
```