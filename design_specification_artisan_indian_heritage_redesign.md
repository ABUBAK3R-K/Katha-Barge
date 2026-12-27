# Design Specification: Katha-Barge — Royal Indian Artisan Heritage Edition

> **Note to Engineering:** Completely replace the previous generic startup UI with this design system. Keep all working backend APIs, Sarvam integrations, 90%+ regional language logic, and bottom-bar playback state intact—this is a full visual, layout, and motion overhaul.

---

## 1. Aesthetic Philosophy: "Udaipur Haveli Meets Awwwards Editorial"
Katha-Barge must feel like a **flagship Indian cultural & literary institution**—warm, tactile, proud of its roots, and engineered with Dribbble/Awwwards-level modern craft.

* **Visual Inspiration:** Udaipur sandstone havelis, Jaipur block-print textiles (Sanganeri/Bagru), vintage Indian cloth-bound books, brass-inlaid wooden bookshelves, and the vibrant yet refined palette of Rajasthani miniature art.
* **Anti-Patterns (Strictly Forbidden):**
  * No generic white SaaS cards with thin gray borders.
  * No generic purple/teal AI-startup gradients on fallback book covers.
  * No misaligned cards of varying heights.
  * No heavy, laggy animations—everything must run at a silky 60fps using GPU-accelerated GSAP transforms.

---

## 2. Color Palette (The Royal Indian Spectrum)
Use CSS custom properties in `globals.css`:

| Token | Hex | Cultural Reference & Usage |
|---|---|---|
| `--bg-khadi` | `#FBF6EE` | Handmade Khadi paper — primary page background |
| `--bg-sandstone` | `#F3E9D8` | Udaipur sandstone — secondary surfaces, subtle card bases, shelf bands |
| `--ink-indigo` | `#16213E` | Royal Indigo / Deep Kajal — primary headings, dark hero accents, bottom audio dock |
| `--ink-charcoal` | `#2B2623` | Warm lampblack ink — body copy |
| `--accent-sindoor` | `#C84B31` | Jaipur Terracotta / Sindoor — primary CTAs, Barge-In button, active highlights |
| `--accent-marigold` | `#D98A1F` | Marigold & Turmeric Gold — badges, star accents, borders, hover glows |
| `--accent-peacock` | `#1B6B63` | Peacock Teal / Mehendi — Full-Text badges, 90%+ Pure Regional indicator |
| `--accent-brass` | `#B8860B` | Burnished Brass — hairline ornamental dividers, Jharokha arch strokes |

---

## 3. Typography & Multilingual Presence
* **Display / Hero Headings:** `Cormorant Garamond` or `Playfair Display` (weight 600–700, tight tracking) — regal, literary, timeless.
* **UI & Body:** `Plus Jakarta Sans` — crisp, modern readability.
* **Indic Script Parity:** Load `Noto Sans Devanagari`, `Noto Sans Kannada`, `Noto Sans Tamil`, `Noto Sans Bengali`, and `Noto Sans Telugu` so all 10 Indian scripts render with crisp editorial weight.
* **Telemetry & Numbers:** `JetBrains Mono` for latency (`ms`), speed (`1.25x`), and Prism percentages.

---

## 4. Signature Indian Artisan UI Elements (Lightweight Pure SVG)
1. **Jharokha Arch Framing:** Use subtle, crisp SVG Rajasthani pointed-arch (`Jharokha`) frames on the Hero featured book showcase and section headers.
2. **Subtle Jali / Mandala Watermarks:** Place ultra-low-opacity (`opacity-[0.04]` to `0.06`) geometric Rajasthani *Jali* lattice or lotus-mandala SVG patterns behind the Hero and dark Indigo bands—never overpowering text.
3. **Artisan Block-Print Dividers:** Replace plain `<hr>` lines with delicate brass-colored geometric diamond/lotus hairlines between major library shelves.
4. **Artisan Cloth-Bound Fallback Covers:** When a book lacks an image cover, **never** render a plain CSS gradient. Render a **vintage Indian cloth-bound book cover** component featuring:
   * Rich heritage cloth colors (Deep Maroon, Peacock Teal, Royal Indigo, Ochre, Forest Mehendi).
   * An inner double-line burnished gold border frame (`inset-2 border border-[#D98A1F]/40`).
   * A tiny centered lotus/ornament SVG at the top, classic serif title, and subtle vertical book-spine crease shadow on the left edge.

---

## 5. Layout Architecture & Strict Grid Alignment

### A. Flagship Editorial Landing Hero (Above the Fold)
* Full-bleed warm Khadi/Sandstone canvas transitioning into a rich **Royal Indigo (`#16213E`)** architectural showcase card.
* **Left Column:**
  * Artisan eyebrow pill: `✦ INDIA'S LIVING VOICE LIBRARY • 10 LANGUAGES`
  * Bold serif headline: *"Where Every Book Speaks in Your Mother Tongue."*
  * Animated **10-Script Heritage Ticker** softly cycling *"कथा • ಕಥೆ • கதை • গল্প • కథ • കഥ • କଥା • ਕਥਾ • કથા • कथा"* in brass gold.
  * Prominent **Command Search Bar** (*"Search 100,000+ books, folk tales, novels, AI/ML papers..."*) + 2 primary CTAs: **Explore the Library** and **Upload Your Book (Document AI)**.
* **Right Column:**
  * A **Jharokha-framed Interactive Showcase** displaying 3 fanned/layered flagship books (e.g., *Arthashastra*, *Panchatantra*, *Attention Is All You Need*) with a live floating **"Listen & Barge In"** preview pill.

### B. Strict Book Card Geometry (Zero Misalignment Guarantee)
Every single book card in every carousel and grid MUST share the **exact same outer width and height**:
* **Card Container:** `w-[200px] sm:w-[220px] shrink-0 h-[370px] flex flex-col rounded-xl overflow-hidden bg-[#FFFDF9] border border-[#E5D8C5] transition-all duration-300`
* **Cover Frame:** Fixed height `h-[235px] w-full shrink-0 relative overflow-hidden bg-[#F3E9D8]` with `object-cover w-full h-full` (or the Artisan Cloth-Bound Cover component filling `100%`).
* **Hover State:** Smooth upward lift (`-translate-y-1.5`), warm brass border glow, and a crisp **Play / Debate** circular Sindoor button fading in over the cover.
* **Metadata Block:** `flex-1 flex flex-col p-3.5`
  * **Title:** `font-serif font-semibold text-[15px] leading-snug text-[#16213E] line-clamp-2 min-h-[2.6rem]` (strictly 2 lines reserved so 1-line and 2-line titles never shift card heights).
  * **Author:** `text-xs text-[#6B5E53] line-clamp-1 mt-1`
  * **Footer Row:** `mt-auto pt-2.5 border-t border-[#EFE5D5] flex items-center justify-between text-[10px] uppercase tracking-wider` (Source badge on left, Region pill on right).

### C. Restyled Persistent Bottom Audio Dock (Royal Indigo & Brass)
* Keep the exact working Spotify-style controls (Play/Pause, ±10s, Prev/Next Turn, **Barge In**, 8-step Speed Slider `0.25x–2x`, `90%+ Pure` toggle, Volume, Telemetry HUD).
* Restyle the bar in **Deep Royal Indigo (`#121B30/95` with `backdrop-blur-xl`)**, a 1px top border in **Burnished Brass (`#D98A1F/40`)**, Sindoor `#C84B31` for the Barge-In pill, and warm Khadi text.

---

## 6. Motion & Animation System (GSAP + ScrollTrigger)
Install `gsap` and use `gsap.context()` inside `useEffect` (with clean revert on unmount) for:
1. **Hero Entrance Timeline:** Staggered fade-up (`y: 28 -> 0`, `opacity: 0 -> 1`, `power3.out`, 0.08s stagger) for headline, search bar, and Jharokha book fan.
2. **Scroll-Triggered Shelf Reveals:** Each library shelf smoothly reveals as the user scrolls (`ScrollTrigger`, `start: "top 88%"`, `once: true` so scrolling back up never flickers).
3. **Micro-Interactions:** Tactile spring hover on book cards, subtle continuous float on the hero Jharokha accent, and smooth drawer/popover transitions.
4. **Performance Guard:** Respect `prefers-reduced-motion`, animate only `transform` and `opacity`, and never block initial paint.