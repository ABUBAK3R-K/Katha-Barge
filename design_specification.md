# Design Specification: Katha-Barge Studio

## 1. Visual Identity & Aesthetic Direction
* **Theme:** **Tactile Neo-Editorial Broadcast Studio** — warm off-white paper canvas (`#FAF8F5`) paired with deep ink charcoal (`#141413`), terracotta/saffron studio accents (`#E85D04`), and electric emerald (`#10B981`) for live Prism telemetry.
* **Why This Works:** Most hackathon apps default to generic dark-mode purple gradients. A warm, bookish Indian editorial + radio-console aesthetic immediately stands out in screenshots, X/LinkedIn clips, and judge reviews.
* **Typography:**
  * Headings: Editorial Serif (`Fraunces` or `Playfair Display`) for book titles and debate headers.
  * UI & Body: Clean Sans (`Plus Jakarta Sans` or `Inter`) with full Devanagari/Indic script fallback (`Noto Sans` family).
  * Telemetry & Latency: Monospace (`JetBrains Mono`) for Prism probabilities and `ms` badges.

---

## 2. Core Layout (Single-Screen Studio, Zero Page Reloads)

```text
+-----------------------------------------------------------------------------+
| [KATHA-BARGE]   [10-Language Pill Bar: HI|BN|GU|KN|ML|MR|OR|PA|TA|TE]  [HUD]|
+-----------------------------------------------------------------------------+
| LEFT RAIL (25%)       | CENTER STAGE (50%)              | RIGHT RAIL (25%)  |
|                       |                                 |                   |
| 1. Quick Presets      |  [Host A]  ~~~WAVEFORM~~~  [B]  | PRISM RETENTION   |
|  - Arthashastra       |                                 | HUD (44ms Live)   |
|  - Atomic Habits      |  Live Synchronized Transcript   | [====--] Recall   |
|  - System Design      |  (Native Script + Code-Mix)     | [======] Synthesis|
|                       |                                 | [=-----] Misconc. |
| 2. Upload PDF/Scan    |  [Extracted Keyterms Chips]     |                   |
|  (Document AI)        |                                 | VOICE MARGINALIA  |
|                       |  +---------------------------+  | (Sarvam Dictate)  |
| 3. Boss Fight Status  |  |  [ PLAY ]  [ BARGE IN ]   |  | - Cleaned Note 1  |
|  (Unlocks at 75%)     |  |  (or type fallback...)    |  | - Cleaned Note 2  |
+-----------------------+---------------------------------+-------------------+
| TELEMETRY STRIP: Prism: 44ms | Bulbul V4: 215ms | Saaras V4: 290ms | 8 APIs |
+-----------------------------------------------------------------------------+
```

---

## 3. Key Interactive Moments (Built for 15-Second Social Clips)
1. **The 1-Click Language Flip:** Clicking any of the 10 Indian language pills smoothly swaps the transcript script and switches the dual-host audio voice immediately.
2. **The Barge-In Cut-Off:** Pressing **Barge In** (or holding `Spacebar`) instantly ducks/pauses the podcast audio, lights up a red **ON AIR — INTERRUPTING** badge, and shows a live mic waveform.
3. **The Prism Flash:** The moment you finish speaking, the Right Rail's **Prism Retention HUD** flashes with a `44 ms` badge and animates the probability bars. If `core_misconception > 65%`, the bar pulses amber and Host B immediately calls you out with a highlighted book citation card.
4. **The Keyterms Chip Bar:** Directly under the player, display a subtle horizontal row of 6–8 extracted chapter terms (e.g., `Saaras V4 Keyterms Active: Mandala Theory · Kautilya · Rajamandala`) so judges visibly see the v4 keyterm prompting feature in action.
5. **The Collapsible Sarvam Telemetry Strip:** Docked at the bottom of the screen, showing real-time latency per Sarvam product called in the current session.

---

## 4. Accessibility & Mobile Responsiveness
* **Keyboard Shortcuts:** `Space` to Play/Pause, `B` (hold) to Barge In, `M` to record Voice Marginalia.
* **Mic Fallback:** Directly below the Barge-In button, provide a sleek 1-line text input (*"No mic? Type your counter-argument..."*) so judges reviewing on muted laptops can still trigger Prism + 105B Conversations + Bulbul V4 Flash effortlessly.