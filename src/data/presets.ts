import type { BookPreset } from "@/lib/types";
import { chunkMarkdownText } from "@/lib/vector";

const ARTHASHASTRA_MARKDOWN = `# Arthashastra: Book VI & VII — The Mandala Theory (Rajamandala)

## Core Geometry of Interstate Strategy
Kautilya's Rajamandala (Circle of States) models geopolitics not on permanent ideology or moral sentiment, but on spatial geography and shifting incentives. The central ruler, the Vijigishu (the aspiring conqueror), sits at the center of concentric rings of neighbors.

## Immediate Neighbors vs. Ring-Two Allies
Any state sharing a direct border with the Vijigishu is structurally an Ari (natural rival) because border resources, trade routes, and security perimeters create zero-sum friction. Conversely, the state on the far side of the Ari — sharing a border with your rival, not with you — is structurally a Mitra (natural ally). This creates the famous alternating ring pattern: Vijigishu → Ari → Mitra → Ari-Mitra → Mitra-Mitra.

## The Six-Fold Policy (Shadgunya)
Unlike simplistic warfare manuals, Kautilya argues against reckless conquest. A ruler chooses dynamically from six policies depending on relative power:
1. Sandhi (Peace/Treaty): Used when weaker than the rival to buy time and build capacity.
2. Vigraha (Hostility): Used when clearly stronger and conditions favor decisive leverage.
3. Asana (Neutrality/Waiting): Holding position while rivals exhaust each other.
4. Yana (Marching/Preparedness): Mobilizing to project deterrence without premature battle.
5. Samshraya (Seeking Shelter): Aligning with a stronger power during asymmetric threat.
6. Dvaidhibhava (Dual Policy): Making peace with one neighbor to wage focused pressure on another.

## Dynamic Equilibrium, Not Eternal Hatred
Crucially, Kautilya emphasizes that Ari and Mitra are structural defaults, never permanent labels. When the balance of power shifts or a middle king (Madhyama) or neutral giant (Udasina) enters the equation, yesterday's enemy becomes today's indispensable treaty partner through Sandhi.`;

const ATOMIC_HABITS_MARKDOWN = `# Atomic Habits: Chapter 2 — How Your Habits Shape Your Identity

## The Three Layers of Behavior Change
James Clear argues that lasting transformation fails when people start from the outside in. Behavior change has three concentric layers:
1. Outcomes: What you get (losing 10 kg, shipping an app, clearing UPSC).
2. Processes: What you do (gym routine, coding 90 minutes daily, mock tests).
3. Identity: What you believe (your worldview, self-image, and internalized standards).

## Outcome-Based vs. Identity-Based Habits
Outcome-based habits focus on external targets ("I want to finish 20 books this year"). Once motivation dips or the goal is achieved, behavior collapses back to baseline. Identity-based habits invert the loop: start with who you wish to become ("I am a reader who interrogates ideas every morning"). Every small action is a vote for that new identity.

## The Two-Step Identity Feedback Loop
Identity is not fixed dogma; it emerges from repeated evidence.
Step 1: Decide the type of person you want to be.
Step 2: Prove it to yourself with small, undeniable wins.
You do not need a unanimous vote to win an election — you just need a majority. One skipped day does not ruin an identity, just as one 10-minute session starts casting votes for it.

## The Trap of Rigid Identity Labels
However, Clear warns against turning identity into pride or fragility. Calling yourself "an entrepreneur" or "a genius coder" without daily process votes creates imposter fragility, where any setback feels like an existential threat rather than feedback.`;

const SYSTEM_DESIGN_MARKDOWN = `# System Design Notes: Caching Trade-offs & Failure Modes

## Why Caching Is Never Free
Caching reduces p99 read latency and shields primary databases from repetitive hot-key traffic, but it introduces distributed state consistency problems. Every cache layer is a deliberate trade-off between latency, stale reads, and write amplification.

## Write-Through vs. Write-Back (Write-Behind)
- Write-Through: Writes go synchronously to both the cache and the backing database before acknowledging the client. Reads are always fresh, and durability is high, at the cost of higher write latency.
- Write-Back: Writes update the cache immediately and return success to the client, flushing asynchronously to the database in batches. This delivers ultra-low write latency and absorbs bursty traffic, but risks permanent data loss if the cache node crashes before flushing.
- Cache-Aside (Lazy Loading): The application checks Redis first; on a miss, it queries Postgres and populates the cache with a TTL. Simple and resilient to cache failure, though cold starts suffer initial cache misses.

## Thundering Herd & Cache Stampede
When a viral hot key expires simultaneously under high concurrency, thousands of requests miss the cache at once and slam the origin database — a Thundering Herd (Cache Stampede). Production systems mitigate this using:
1. Request Coalescing / Singleflight: Only one worker recomputes the key while concurrent callers await the same promise.
2. Probabilistic Early Expiration (XFetch): Refreshing hot keys slightly before TTL expiry.
3. Jittered TTLs: Adding random variance to expiration windows so bulk keys do not expire together.

## Eviction & Stale-While-Revalidate
Without bounded memory policies like LRU (Least Recently Used) or W-TinyLFU, caches OOM-crash. Pairing short TTLs with stale-while-revalidate lets readers get instant responses while background workers refresh silently.`;

export const BOOK_PRESETS: BookPreset[] = [
  {
    id: "arthashastra",
    title: "Arthashastra: The Mandala Theory",
    author: "Kautilya (Chanakya)",
    category: "Strategy & Governance",
    subtitle: "Book VI–VII · Rajamandala & Shadgunya",
    badge: "Classic Indic Strategy",
    excerptMarkdown: ARTHASHASTRA_MARKDOWN,
    summary:
      "Kautilya's Rajamandala models geopolitics through concentric geographic incentives—where immediate neighbors are natural rivals (Ari) and neighbors' neighbors are natural allies (Mitra)—governed dynamically by the six-fold Shadgunya policy rather than permanent enmity.",
    keyterms: [
      "Rajamandala",
      "Kautilya",
      "Chanakya",
      "Arthashastra",
      "Vijigishu",
      "Ari",
      "Mitra",
      "Ari-Mitra",
      "Mitra-Mitra",
      "Shadgunya",
      "Sandhi",
      "Vigraha",
      "Asana",
      "Yana",
      "Samshraya",
      "Dvaidhibhava",
      "Madhyama",
      "Udasina",
      "Mandala Theory",
      "Power Equilibrium",
      "Border Friction",
      "Interstate Strategy",
      "Concentric Rings",
      "Capacity Building",
      "Deterrence",
      "Dual Policy",
      "Treaty Partner",
      "Ring-Two Ally",
      "Asymmetric Threat",
      "Dynamic Equilibrium",
      "Zero-Sum",
      "Statecraft",
    ],
    chunks: chunkMarkdownText(ARTHASHASTRA_MARKDOWN),
    sampleBargeIns: [
      {
        label: "Test Misconception",
        prompt:
          "Kautilya says your immediate neighbor is always a permanent enemy and you should never sign Sandhi with them.",
        expectedMode: "core_misconception > 65%",
      },
      {
        label: "Test Deep Synthesis",
        prompt:
          "Rajamandala basically models incentive geometry like game theory — Sandhi buys time during weakness while Dvaidhibhava splits multi-front risk.",
        expectedMode: "deep_synthesis > 70%",
      },
      {
        label: "Test Surface Recall",
        prompt:
          "Vijigishu is at the center, the neighbor is Ari, and the next state is Mitra.",
        expectedMode: "surface_recall",
      },
    ],
    baseScript: [
      {
        id: "turn-1",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "कौटिल्य का Rajamandala framework आज के geopolitics को भी explain करता है — आपका immediate neighbor resource friction की वजह से natural Ari होता है, और उसका neighbor आपका natural Mitra बनता है।",
        keytermHit: "Rajamandala",
        citationRef: "Immediate Neighbors vs. Ring-Two Allies",
        durationHintSec: 9,
      },
      {
        id: "turn-2",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "Wait Aarav, क्या यह geography determinism थोड़ा rigid नहीं है? Modern trade blocs और nuclear deterrence के दौर में सिर्फ border देखकर किसी को Ari मान लेना risky simplification लग सकता है।",
        keytermHit: "Ari",
        citationRef: "Core Geometry of Interstate Strategy",
        durationHintSec: 9,
      },
      {
        id: "turn-3",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "यही तो beauty है! Arthashastra कोई war-mongering manual नहीं है — Kautilya खुद Shadgunya देता है, जहाँ weak position में Sandhi करके time खरीदना सबसे smart move माना गया है।",
        keytermHit: "Shadgunya",
        citationRef: "The Six-Fold Policy (Shadgunya)",
        durationHintSec: 9,
      },
      {
        id: "turn-4",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "Point valid है, लेकिन Dvaidhibhava यानी dual policy में एक तरफ Sandhi और दूसरी तरफ Vigraha करना trust deficit पैदा करता है — क्या allies इसे opportunism नहीं समझेंगे?",
        keytermHit: "Dvaidhibhava",
        citationRef: "The Six-Fold Policy (Shadgunya)",
        durationHintSec: 9,
      },
      {
        id: "turn-5",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "Kautilya के हिसाब से statecraft sentiment पर नहीं, power equilibrium पर टिकती है — Madhyama और Udasina powers के shift होते ही कल का Ari आज का strategic partner बन सकता है।",
        keytermHit: "Madhyama",
        citationRef: "Dynamic Equilibrium, Not Eternal Hatred",
        durationHintSec: 9,
      },
      {
        id: "turn-6",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "Fair enough! लेकिन reader को यह ध्यान रखना होगा कि Sandhi सिर्फ survival tactic नहीं, बल्कि capacity building का window है — वरना Asana और Samshraya भी fail हो जाते हैं।",
        keytermHit: "Sandhi",
        citationRef: "Dynamic Equilibrium, Not Eternal Hatred",
        durationHintSec: 8,
      },
    ],
  },
  {
    id: "atomic-habits",
    title: "Atomic Habits: Identity-Based Habits",
    author: "James Clear",
    category: "Behavioral Psychology",
    subtitle: "Chapter 2 · Identity vs. Outcomes",
    badge: "Self-Mastery",
    excerptMarkdown: ATOMIC_HABITS_MARKDOWN,
    summary:
      "James Clear contrasts fragile outcome-based goals with durable identity-based habits, showing how repeated small actions act as 'votes' that rewrite self-belief through a two-step feedback loop.",
    keyterms: [
      "Identity-Based Habits",
      "Outcome-Based Habits",
      "James Clear",
      "Atomic Habits",
      "Three Layers",
      "Outcomes",
      "Processes",
      "Identity",
      "Self-Image",
      "Feedback Loop",
      "Small Wins",
      "Majority Vote",
      "Baseline",
      "Behavior Change",
      "Consistency",
      "Worldview",
      "Imposter Fragility",
      "Compounding",
      "Internalized Standards",
      "Repeated Evidence",
      "Daily Process",
      "Habit Loop",
      "Self-Belief",
      "Concentric Layers",
      "Unanimous Vote",
      "External Targets",
      "Motivation Dip",
      "Rigid Labels",
      "Existential Threat",
      "10-Minute Session",
      "UPSC",
      "Deep Reading",
    ],
    chunks: chunkMarkdownText(ATOMIC_HABITS_MARKDOWN),
    sampleBargeIns: [
      {
        label: "Test Misconception",
        prompt:
          "Clear says you just need strong motivation and big outcome goals first, and identity automatically changes later.",
        expectedMode: "core_misconception > 65%",
      },
      {
        label: "Test Deep Synthesis",
        prompt:
          "Every 10-minute reading session acts like a Bayesian evidence vote for identity, though rigid ego labels create fragility if daily process stops.",
        expectedMode: "deep_synthesis > 70%",
      },
      {
        label: "Test Surface Recall",
        prompt:
          "There are three layers: outcomes, processes, and identity.",
        expectedMode: "surface_recall",
      },
    ],
    baseScript: [
      {
        id: "turn-1",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "Chapter 2 का सबसे sharp insight यह है कि resolutions इसलिए fail होते हैं क्योंकि हम Outcomes से start करते हैं — '20 books पढ़नी हैं' बोलने की जगह Identity-Based Habits से start करना चाहिए।",
        keytermHit: "Identity-Based Habits",
        citationRef: "Outcome-Based vs. Identity-Based Habits",
        durationHintSec: 9,
      },
      {
        id: "turn-2",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "लेकिन Aarav, सिर्फ खुद को 'I am a reader' बोलना क्या toxic positivity या fake affirmation नहीं बन जाता अगर schedule में actual time ही न हो?",
        keytermHit: "Self-Image",
        citationRef: "The Trap of Rigid Identity Labels",
        durationHintSec: 8,
      },
      {
        id: "turn-3",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "यही तो Clear clarify करता है — identity सिर्फ words से नहीं, daily evidence से बनती है! हर small win आपके new self-image के लिए एक Majority Vote cast करती है।",
        keytermHit: "Majority Vote",
        citationRef: "The Two-Step Identity Feedback Loop",
        durationHintSec: 9,
      },
      {
        id: "turn-4",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "अच्छा point है, पर जब कोई खुद को 'genius coder' या 'topper' label कर लेता है, तो एक failure भी Imposter Fragility trigger कर सकता है — तब identity helpful कम, limiting ज्यादा बन जाती है।",
        keytermHit: "Imposter Fragility",
        citationRef: "The Trap of Rigid Identity Labels",
        durationHintSec: 9,
      },
      {
        id: "turn-5",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "Agreed, इसलिए identity को outcome से नहीं, Processes से anchor करना जरूरी है — 'मैं रोज 15 minutes deep reading करता हूँ' एक flexible और resilient feedback loop बनाता है।",
        keytermHit: "Processes",
        citationRef: "The Three Layers of Behavior Change",
        durationHintSec: 9,
      },
      {
        id: "turn-6",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "बिलकुल! और एक day miss होने से पूरा election नहीं हारते — बस अगली morning फिर से एक छोटा vote cast करना ही compounding को alive रखता है।",
        keytermHit: "Compounding",
        citationRef: "The Two-Step Identity Feedback Loop",
        durationHintSec: 8,
      },
    ],
  },
  {
    id: "system-design-caching",
    title: "System Design: Caching Trade-offs",
    author: "Distributed Systems Notes",
    category: "Engineering & Architecture",
    subtitle: "Write-Through vs. Write-Back & Stampedes",
    badge: "Scanned Tech Notes",
    excerptMarkdown: SYSTEM_DESIGN_MARKDOWN,
    summary:
      "Caching cuts p99 read latency at the cost of distributed consistency complexity, forcing careful choices between Write-Through, Write-Back, Cache-Aside, Singleflight stampede protection, and W-TinyLFU eviction.",
    keyterms: [
      "Write-Through",
      "Write-Back",
      "Write-Behind",
      "Cache-Aside",
      "Lazy Loading",
      "Thundering Herd",
      "Cache Stampede",
      "Singleflight",
      "Request Coalescing",
      "TTL",
      "Jittered TTL",
      "XFetch",
      "Probabilistic Early Expiration",
      "p99 Latency",
      "W-TinyLFU",
      "LRU",
      "Stale-While-Revalidate",
      "Write Amplification",
      "Redis",
      "Postgres",
      "Distributed Consistency",
      "Hot Key",
      "Cold Start",
      "Cache Miss",
      "Origin Database",
      "Durability",
      "OOM Crash",
      "Eviction Policy",
      "Working Set",
      "Scan-Heavy Query",
      "Synchronous Write",
      "Async Flush",
    ],
    chunks: chunkMarkdownText(SYSTEM_DESIGN_MARKDOWN),
    sampleBargeIns: [
      {
        label: "Test Misconception",
        prompt:
          "Write-Back caching guarantees zero data loss even if the Redis node crashes before flushing to Postgres.",
        expectedMode: "core_misconception > 65%",
      },
      {
        label: "Test Deep Synthesis",
        prompt:
          "Combining Singleflight with Jittered TTLs and Stale-While-Revalidate prevents Cache Stampede from melting Postgres on hot-key expiry.",
        expectedMode: "deep_synthesis > 70%",
      },
      {
        label: "Test Surface Recall",
        prompt:
          "Write-Through writes to both cache and database synchronously before acknowledging.",
        expectedMode: "surface_recall",
      },
    ],
    baseScript: [
      {
        id: "turn-1",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "Caching हर high-scale system की backbone है — Redis के साथ Cache-Aside या Write-Through लगाकर हम p99 Latency को seconds से milliseconds में ला सकते हैं।",
        keytermHit: "p99 Latency",
        citationRef: "Why Caching Is Never Free",
        durationHintSec: 8,
      },
      {
        id: "turn-2",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "रुकिए Aarav, caching free lunch नहीं है! अगर hot key का TTL एक साथ expire हो गया, तो लाखों requests सीधा origin database को hit करेंगी — इसे ही Thundering Herd कहते हैं।",
        keytermHit: "Thundering Herd",
        citationRef: "Thundering Herd & Cache Stampede",
        durationHintSec: 9,
      },
      {
        id: "turn-3",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "Valid concern है, पर production systems इसे Singleflight request coalescing और Jittered TTL से cleanly solve करते हैं — एक ही worker DB query करता है और बाकी callers same promise await करते हैं।",
        keytermHit: "Singleflight",
        citationRef: "Thundering Herd & Cache Stampede",
        durationHintSec: 9,
      },
      {
        id: "turn-4",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "और Write-Back caching का क्या? Developers ultra-low write latency देखकर Write-Back चुन लेते हैं, लेकिन flush होने से पहले cache node crash हुआ तो permanent data loss हो जाएगा!",
        keytermHit: "Write-Back",
        citationRef: "Write-Through vs. Write-Back (Write-Behind)",
        durationHintSec: 9,
      },
      {
        id: "turn-5",
        speaker: "host_a",
        speakerName: "Aarav",
        role: "Advocate",
        text: "बिल्कुल, इसीलिए financial ledgers में Write-Through और analytics counters में Write-Back use होता है — साथ में Stale-While-Revalidate देने से readers को zero jitter मिलता है।",
        keytermHit: "Write-Through",
        citationRef: "Eviction & Stale-While-Revalidate",
        durationHintSec: 9,
      },
      {
        id: "turn-6",
        speaker: "host_b",
        speakerName: "Meera",
        role: "Devil's Advocate",
        text: "Agreed, और bounded memory के लिए LRU की जगह W-TinyLFU जैसी eviction policy नहीं रखी, तो एक scan-heavy query पूरा hot working set evict कर देगी।",
        keytermHit: "W-TinyLFU",
        citationRef: "Eviction & Stale-While-Revalidate",
        durationHintSec: 8,
      },
    ],
  },
];

export function getPresetById(bookId: string): BookPreset | undefined {
  return BOOK_PRESETS.find((b) => b.id === bookId);
}
