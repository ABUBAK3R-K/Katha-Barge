# Product Requirements Document (PRD): Katha-Barge

## 1. Executive Summary
**Katha-Barge** is an interruptible, 2-host multilingual Indian book-debate studio built for the **Sarvam Year-End Hackathon (Track: Resolution 01 — Read More Books)**. 

Passive AI book summaries fail because listening without friction produces zero retention. Katha-Barge transforms any dense non-fiction PDF, scanned regional textbook, or handwritten study note into a sharp, opinionated 2-host audio debate in **10 Indian languages** (with natural code-mixing). At any second, the reader can hit **Barge In** to argue with the hosts by voice. Behind the scenes, **Sarvam Prism** silently evaluates the reader's comprehension in 44 ms and dynamically steers the hosts to challenge misconceptions and unlock a "Memory Boss Fight."

---

## 2. Target Audience & Problem Statement
* **Primary Users:** Indian college students, UPSC/GATE aspirants, self-learners, and busy engineers who want to read more non-fiction/regional books but bounce off dense PDFs or forget passive summaries.
* **Core Problem:** Existing tools (like NotebookLM) are passive, English-centric, fail on Indian scanned/handwritten notes, and never verify whether the listener actually understood the material.
* **Solution:** Active, voice-first, code-mixed Indian debate podcasts with real-time comprehension telemetry and voice-captured marginalia.

---

## 3. Core User Flows

### Flow A: Zero-Friction Judge / First-Time User Flow (Under 5 Seconds)
1. User lands on Katha-Barge Studio.
2. User sees **3 Pre-Loaded Indian Presets** (cached Document AI Markdown to save credits and eliminate upload friction):
   * *Arthashastra / Chanakya Neeti* (Strategy & Governance)
   * *Atomic Habits — Chapter 2* (Identity-Based Habits)
   * *System Design: Caching & Trade-offs* (Scanned Engineering Notes)
3. User selects any of the **10 Indian languages** from the top switcher.
4. User clicks **Play Debate** → Dual-host audio begins immediately with synchronized transcript and animated speaker waveforms.

### Flow B: Custom Book / Scanned Page Ingestion
1. User uploads a PDF, image of a textbook page, or handwritten regional notes.
2. **Document AI (`sarvam-vision-v1`)** parses it into clean Markdown.
3. **Token Factory (`embeddinggemma-2`)** chunks and embeds the text for exact page/section citations.
4. **Sarvam 105B (`sarvam-105b`)** extracts the top 30–50 chapter keyterms (for STT prompting) and generates a 6–8 turn opinionated debate script between **Host A (Advocate)** and **Host B (Devil's Advocate)**.

### Flow C: Live Voice Barge-In & 44 ms Prism Comprehension HUD
1. While the podcast plays, the user holds/clicks **Barge In (Push-to-Talk)** and speaks naturally in Hinglish, Tanglish, Kanglish, or any of the 10 Indian languages.
2. **Saaras V4 (`saaras:v4`)** transcribes the interruption using the chapter's extracted `keyterms` array so technical/book jargon is never misheard.
3. **Sarvam Prism (`sarvam-prism`)** runs in parallel (~44 ms) to output calibrated probabilities for:
   * `surface_recall` (0–100%)
   * `deep_synthesis` (0–100%)
   * `core_misconception` (0–100%)
   * `ready_for_boss_fight` (0–100%)
4. The **Retention HUD** updates live with animated probability bars and latency telemetry.
5. **Sarvam 105B Conversations (`sarvam-105b-conversations`)** retrieves the most relevant book chunk via `embeddinggemma-2` and generates a fast, grounded comeback from the host, which **Bulbul V4 Flash (`bulbul:v4-flash`)** speaks immediately.

### Flow D: Voice Marginalia & Memory Boss Fight
1. **Voice Marginalia:** User clicks *Take Note* and speaks messy thoughts; **Sarvam Dictate (`dictate-v1-2026-11-05`)** cleans stutters and formats them into crisp study notes pinned to the chapter.
2. **Memory Boss Fight:** Once `ready_for_boss_fight` crosses 75% (or user triggers it manually), the hosts fire 3 rapid-fire counter-arguments the user must defend by voice to earn a **Chapter Mastery Badge**.

---

## 4. Functional Requirements & Sarvam Product Mapping

| Feature | Sarvam Product | Model ID | Priority |
|---|---|---|---|
| PDF / Scanned OCR | Document AI | `sarvam-vision-v1` | P0 (Day 3) |
| Debate Script Generation | Sarvam 105B | `sarvam-105b` | P0 (Day 1) |
| Live Barge-In Dialogue | Sarvam 105B Conversations | `sarvam-105b-conversations` | P0 (Day 2) |
| 44 ms Comprehension Radar | Sarvam Prism | `sarvam-prism` | P0 (Day 1) |
| 10-Language Switching | Mayura | `mayura:v1` | P0 (Day 1) |
| Dual-Host Expressive Audio | Bulbul V4 Flash | `bulbul:v4-flash` | P0 (Day 2) |
| Keyterm-Aware Voice Input | Saaras V4 | `saaras:v4` | P0 (Day 2) |
| Voice Marginalia Notes | Dictate | `dictate-v1-2026-11-05` | P1 (Day 3) |
| Book Citation RAG | Token Factory Embeddings | `embeddinggemma-2` | P1 (Day 3) |

---

## 5. Non-Functional Requirements
* **10-Language Parity:** Full UI switching, transcript translation, TTS playback, and STT barge-in across Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, and Telugu.
* **Credit Efficiency:** Hard cap of 1,000 hackathon credits. All 3 presets must cache Document AI output and base scripts locally/in-memory; live API calls fire only on user-triggered language switches, barge-ins, marginalia, and custom uploads.
* **Live Telemetry:** Every API call returns its execution time in milliseconds (`latency_ms`) to populate the collapsible **Under the Hood** strip for judges.
* **Graceful Fallbacks:** Include a text-input fallback for Barge-In in case a judge tests on a device without microphone permissions.