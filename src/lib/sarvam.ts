import {
  getDocAiLanguageParam,
  getHostVoiceConfig,
  getLanguageConfig,
  getSarvamLangCode,
} from "./languages";
import type {
  BookChunk,
  DebateTurn,
  HostId,
  PrismRoutingDirective,
  PrismScores,
  SarvamProductId,
  SupportedLanguageKey,
  TelemetryEvent,
} from "./types";

const SARVAM_BASE_URL =
  process.env.SARVAM_API_BASE_URL?.replace(/\/$/, "") ||
  "https://api.sarvam.ai";

export function hasSarvamApiKey(): boolean {
  const key = process.env.SARVAM_API_KEY?.trim();
  return Boolean(
    key && key !== "your_sarvam_api_key_here" && !key.startsWith("your_")
  );
}

function getSarvamHeaders(isJson = true): Record<string, string> {
  const apiKey = process.env.SARVAM_API_KEY?.trim() || "";
  const headers: Record<string, string> = {
    "api-subscription-key": apiKey,
  };
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

export async function withTelemetry<T>(
  product: SarvamProductId,
  endpoint: string,
  fn: () => Promise<{
    data: T;
    status?: TelemetryEvent["status"];
    detail?: string;
  }>
): Promise<{ result: T; telemetry: TelemetryEvent }> {
  const started = performance.now();
  const { data, status = "live", detail } = await fn();
  const latency_ms = Math.max(1, Math.round(performance.now() - started));
  return {
    result: data,
    telemetry: {
      id: `${product}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      product,
      endpoint,
      latency_ms,
      status,
      detail,
      timestamp: new Date().toISOString(),
    },
  };
}

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

// ============================================================================
// PRODUCT #1: Sarvam 105B (Debate Script + 30-50 Keyterms) & 105B Conversations
// ============================================================================

export async function generateDebateWithSarvam105B(params: {
  bookTitle: string;
  bookAuthor: string;
  excerptMarkdown: string;
  language: SupportedLanguageKey;
}): Promise<{
  result: { turns: DebateTurn[]; keyterms: string[]; summary: string };
  telemetry: TelemetryEvent;
}> {
  const langConfig = getLanguageConfig(params.language);
  const targetCode = getSarvamLangCode(params.language, "llm");

  return withTelemetry("sarvam-105b", "/v2/chat/completions", async () => {
    if (!hasSarvamApiKey()) {
      return {
        data: buildFallbackDebate(params),
        status: "fallback",
        detail: "SARVAM_API_KEY not configured — local studio preview script",
      };
    }

    const scriptInstruction =
      params.language === "en"
        ? "Write natural, crisp Indian English in Latin script."
        : `Write ALL ${langConfig.englishName} words in NATIVE ${langConfig.scriptFamily} script, and keep English technical/book terms in Latin script!
NEVER write Romanized Indic words (e.g. do NOT write "Aapka point sahi hai"; write "आपका point सही है").`;

    const systemPrompt = `You are the showrunner for Katha-Barge, an opinionated 2-host Indian book-debate podcast.
Generate a sharp, engaging 6-turn debate between:
- Host A (${langConfig.hosts.host_a.name}, role: "Advocate"): Defends the author's core thesis with real Indian context.
- Host B (${langConfig.hosts.host_b.name}, role: "Devil's Advocate"): Challenges edge cases, cultural assumptions, and practical trade-offs.

CRITICAL LANGUAGE & SCRIPT RULE:
Target language: ${langConfig.englishName} (${targetCode}, style: ${langConfig.codeMixLabel}).
${scriptInstruction}
Keep each turn crisp (2-3 punchy sentences, ~30-50 words) so Bulbul V4 Flash speaks it naturally.

Also extract 30 to 40 high-signal chapter keyterms (proper nouns, authors, concepts, frameworks, technical terms) for Saaras V4 speech recognition prompting.

Return STRICT JSON matching this schema:
{
  "summary": "2-sentence concise summary of the excerpt in English",
  "keyterms": ["term1", "term2", "...30 to 40 total"],
  "turns": [
    {
      "speaker": "host_a",
      "text": "...",
      "keytermHit": "one keyterm mentioned",
      "citationRef": "Section name"
    }
  ]
}
Alternate host_a, host_b, host_a, host_b, host_a, host_b for exactly 6 turns.`;

    const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
      method: "POST",
      headers: getSarvamHeaders(true),
      body: JSON.stringify({
        model: "sarvam-105b",
        temperature: 0.65,
        max_tokens: 1800,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: `Book: ${params.bookTitle} by ${params.bookAuthor}\n\nExcerpt:\n${params.excerptMarkdown.slice(0, 7000)}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sarvam 105B error (${res.status}): ${errText}`);
    }

    const payload = await res.json();
    const rawContent = payload?.choices?.[0]?.message?.content || "";
    const parsed = JSON.parse(stripJsonFences(rawContent)) as {
      summary?: string;
      keyterms?: string[];
      turns?: Array<{
        speaker?: string;
        text?: string;
        keytermHit?: string;
        citationRef?: string;
      }>;
    };

    const turns: DebateTurn[] = (parsed.turns || []).slice(0, 6).map((t, idx) => {
      const speaker: HostId =
        t.speaker === "host_b" || idx % 2 === 1 ? "host_b" : "host_a";
      return {
        id: `turn-${idx + 1}`,
        speaker,
        speakerName: langConfig.hosts[speaker].name,
        role: speaker === "host_a" ? "Advocate" : "Devil's Advocate",
        text: t.text || "",
        keytermHit: t.keytermHit,
        citationRef: t.citationRef,
        durationHintSec: Math.max(6, Math.ceil((t.text?.length || 80) / 14)),
      };
    });

    const keyterms = (parsed.keyterms || [])
      .map((k) => String(k).trim())
      .filter(Boolean)
      .slice(0, 50);
    return {
      data: {
        turns,
        keyterms,
        summary:
          parsed.summary ||
          `Debate on ${params.bookTitle} exploring core trade-offs and real-world applications.`,
      },
      status: "live",
      detail: `${turns.length} turns · ${keyterms.length} keyterms (${targetCode})`,
    };
  });
}

function buildFallbackDebate(params: {
  bookTitle: string;
  excerptMarkdown: string;
  language: SupportedLanguageKey;
}): { turns: DebateTurn[]; keyterms: string[]; summary: string } {
  const lang = getLanguageConfig(params.language);
  const words = params.excerptMarkdown
    .replace(/[#*_`>-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 5);
  const uniqueTerms = Array.from(new Set(words)).slice(0, 32);
  const keyterms =
    uniqueTerms.length >= 6
      ? uniqueTerms
      : [
          params.bookTitle,
          "Core Thesis",
          "Edge Cases",
          "First Principles",
          "Trade-offs",
          "Practical Execution",
        ];

  return {
    summary: `Analytical 2-host debate covering the central thesis and edge cases of ${params.bookTitle}.`,
    keyterms,
    turns: [
      {
        id: "turn-1",
        speaker: "host_a",
        speakerName: lang.hosts.host_a.name,
        role: "Advocate",
        text: `${params.bookTitle} का central argument यह है कि system design या strategy हमेशा incentives और second-order effects पर चलती है।`,
        keytermHit: keyterms[0],
        citationRef: "Opening Thesis",
        durationHintSec: 8,
      },
      {
        id: "turn-2",
        speaker: "host_b",
        speakerName: lang.hosts.host_b.name,
        role: "Devil's Advocate",
        text: `Wait ${lang.hosts.host_a.name}, theory paper पर clean लगती है, लेकिन real-world constraints और unpredictable actors इस framework को break कर सकते हैं।`,
        keytermHit: keyterms[1] || "Framework",
        citationRef: "Counterpoint",
        durationHintSec: 8,
      },
      {
        id: "turn-3",
        speaker: "host_a",
        speakerName: lang.hosts.host_a.name,
        role: "Advocate",
        text: `बिलकुल सही point है, पर author खुद stress-test करता है कि feedback loops के बिना कोई भी model survive नहीं करता।`,
        keytermHit: keyterms[2] || "Feedback Loop",
        citationRef: "Mechanism",
        durationHintSec: 7,
      },
      {
        id: "turn-4",
        speaker: "host_b",
        speakerName: lang.hosts.host_b.name,
        role: "Devil's Advocate",
        text: `Fair enough, लेकिन reader को यहाँ पूछना चाहिए कि execution cost और latency overhead किस point पर benefits को outweigh कर देते हैं?`,
        keytermHit: keyterms[3] || "Trade-offs",
        citationRef: "Edge Cases",
        durationHintSec: 8,
      },
      {
        id: "turn-5",
        speaker: "host_a",
        speakerName: lang.hosts.host_a.name,
        role: "Advocate",
        text: `यही तो book का sharpest insight है — small compounding adjustments long-term structural advantage बनाते हैं।`,
        keytermHit: keyterms[4] || "Compounding",
        citationRef: "Synthesis",
        durationHintSec: 7,
      },
      {
        id: "turn-6",
        speaker: "host_b",
        speakerName: lang.hosts.host_b.name,
        role: "Devil's Advocate",
        text: `Agreed, बशर्ते हम blindly rules follow न करें और हर step पर empirical evidence check करते रहें।`,
        keytermHit: keyterms[5] || "Evidence",
        citationRef: "Closing Challenge",
        durationHintSec: 7,
      },
    ],
  };
}

// ============================================================================
// PRODUCT #2: Sarvam Prism (/v2/systemone) + Sarvam 105B Conversations
// ============================================================================

export function determinePrismDirective(scores: PrismScores): {
  directive: PrismRoutingDirective;
  targetHost: HostId;
  instruction: string;
} {
  if (scores.core_misconception > 0.65) {
    return {
      directive: "correct_misconception",
      targetHost: "host_b",
      instruction:
        "Politely interrupt the listener, point out the exact misconception clearly, and ground the correction with the provided book citation.",
    };
  }
  if (scores.ready_for_boss_fight >= 0.75) {
    return {
      directive: "unlock_boss_fight",
      targetHost: "host_a",
      instruction:
        "Acknowledge the listener's mastery, praise the synthesis, and challenge them that they are ready for the 3-round Memory Boss Fight.",
    };
  }
  if (scores.deep_synthesis > 0.7) {
    return {
      directive: "concede_and_escalate",
      targetHost: "host_b",
      instruction:
        "Concede the listener's sharp synthesis point and immediately escalate to a harder real-world edge case from the chapter.",
    };
  }
  return {
    directive: "probe_deeper",
    targetHost: "host_a",
    instruction:
      "Acknowledge the listener's recall, then ask one pointed 'why/how' follow-up question pushing them beyond surface facts.",
  };
}

export async function scoreWithPrism(params: {
  bookTitle: string;
  chapterSummary: string;
  currentTurnText: string;
  groundedContext: string;
  userTranscript: string;
}): Promise<{ result: PrismScores; telemetry: TelemetryEvent }> {
  return withTelemetry("sarvam-prism", "/v2/systemone", async () => {
    if (!hasSarvamApiKey()) {
      return {
        data: heuristicPrismScores(params.userTranscript),
        status: "fallback",
        detail: "Preview Prism calibration (no API key)",
      };
    }

    // Strict /v2/systemone contract:
    // - model: "sarvam-prism"
    // - question type: "noul" (yes/no)
    // - NEVER pass temperature, max_tokens, or stream (returns 422)
    const res = await fetch(`${SARVAM_BASE_URL}/v2/systemone`, {
      method: "POST",
      headers: getSarvamHeaders(true),
      body: JSON.stringify({
        model: "sarvam-prism",
        state: {
          book: params.bookTitle,
          chapter_summary: params.chapterSummary,
          current_debate_turn: params.currentTurnText,
          grounded_excerpt: params.groundedContext,
          reader_barge_in: params.userTranscript,
        },
        questions: {
          surface_recall: {
            type: "noul",
            instructions:
              "Did the reader merely repeat a surface-level fact or definition from the chapter without explaining trade-offs or deeper implications?",
          },
          deep_synthesis: {
            type: "noul",
            instructions:
              "Did the reader connect the book concept to a deeper mechanism, real-world counter-example, or second-order implication?",
          },
          core_misconception: {
            type: "noul",
            instructions:
              "Does the reader's argument contain a factual error or directly contradict the author's core thesis in the chapter?",
          },
          ready_for_boss_fight: {
            type: "noul",
            instructions:
              "Has the reader demonstrated strong enough conceptual mastery of the chapter to unlock an adversarial Memory Boss Fight?",
          },
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sarvam Prism error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const answers = data?.answers || {};
    const clamp = (v: unknown, fallback: number) =>
      typeof v === "number" && !Number.isNaN(v)
        ? Math.max(0, Math.min(1, v))
        : fallback;

    const scores: PrismScores = {
      surface_recall: clamp(answers?.surface_recall?.noul, 0.5),
      deep_synthesis: clamp(answers?.deep_synthesis?.noul, 0.5),
      core_misconception: clamp(answers?.core_misconception?.noul, 0.2),
      ready_for_boss_fight: clamp(answers?.ready_for_boss_fight?.noul, 0.45),
    };

    return {
      data: scores,
      status: "live",
      detail: `4 noul probes · input_tokens=${data?.usage?.input_tokens ?? "?"}`,
    };
  });
}

function heuristicPrismScores(transcript: string): PrismScores {
  const lower = transcript.toLowerCase();
  const isMisconception =
    lower.includes("always") ||
    lower.includes("never") ||
    lower.includes("permanent enemy") ||
    lower.includes("stale data doesn't matter") ||
    lower.includes("only willpower") ||
    lower.includes("just motivation");

  const isDeep =
    lower.length > 55 &&
    (lower.includes("because") ||
      lower.includes("trade-off") ||
      lower.includes("however") ||
      lower.includes("क्योंकि") ||
      lower.includes("लेकिन") ||
      lower.includes("thundering") ||
      lower.includes("identity") ||
      lower.includes("alliance") ||
      lower.includes("mandala"));

  if (isMisconception) {
    return {
      surface_recall: 0.42,
      deep_synthesis: 0.24,
      core_misconception: 0.78,
      ready_for_boss_fight: 0.34,
    };
  }
  if (isDeep) {
    return {
      surface_recall: 0.86,
      deep_synthesis: 0.84,
      core_misconception: 0.11,
      ready_for_boss_fight: 0.81,
    };
  }
  return {
    surface_recall: 0.71,
    deep_synthesis: 0.48,
    core_misconception: 0.22,
    ready_for_boss_fight: 0.54,
  };
}

export async function generateBargeInReply(params: {
  bookTitle: string;
  language: SupportedLanguageKey;
  userTranscript: string;
  prismScores?: PrismScores;
  topChunks: BookChunk[];
  currentTurnText: string;
}): Promise<{
  result: {
    hostSpeaker: HostId;
    hostSpeakerName: string;
    hostReply: string;
    routingDirective?: PrismRoutingDirective;
    citation?: { section: string; quote: string };
  };
  telemetry: TelemetryEvent;
}> {
  const langConfig = getLanguageConfig(params.language);
  const resolvedDirective = params.prismScores
    ? determinePrismDirective(params.prismScores)
    : null;
  const targetHost: HostId = resolvedDirective?.targetHost ?? "host_b";
  const hostName = langConfig.hosts[targetHost].name;
  const targetCode = getSarvamLangCode(params.language, "llm");
  const topChunk = params.topChunks[0];

  return withTelemetry(
    "sarvam-105b-conversations",
    "/v2/chat/completions",
    async () => {
      if (!hasSarvamApiKey()) {
        const fallbackDirective =
          resolvedDirective?.directive ??
          determinePrismDirective(heuristicPrismScores(params.userTranscript))
            .directive;
        const reply = buildFallbackBargeInReply({
          hostName,
          directive: fallbackDirective,
          language: params.language,
          topChunk,
        });
        return {
          data: {
            hostSpeaker: targetHost,
            hostSpeakerName: hostName,
            hostReply: reply,
            routingDirective: fallbackDirective,
            citation: topChunk
              ? {
                  section: topChunk.section,
                  quote: topChunk.content.slice(0, 180) + "...",
                }
              : undefined,
          },
          status: "fallback",
          detail: `Directive: ${fallbackDirective} (preview fallback)`,
        };
      }

      const groundedText = params.topChunks
        .map((c) => `[${c.section}] ${c.content}`)
        .join("\n\n");

      const steeringBlock = resolvedDirective
        ? `Prism Telemetry Scores (0-1):
- surface_recall: ${params.prismScores!.surface_recall.toFixed(2)}
- deep_synthesis: ${params.prismScores!.deep_synthesis.toFixed(2)}
- core_misconception: ${params.prismScores!.core_misconception.toFixed(2)}
- ready_for_boss_fight: ${params.prismScores!.ready_for_boss_fight.toFixed(2)}

STEERING DIRECTIVE (${resolvedDirective.directive}): ${resolvedDirective.instruction}`
        : `STEERING RULE (Parallel Live Barge-In):
1. Check the listener's interruption against the Grounded Book Excerpt.
2. If it contains a misconception or contradicts the author, politely interrupt and correct it while citing the exact section name.
3. If it shows deep synthesis, concede the sharp point and escalate to a harder real-world edge case.
4. Otherwise, acknowledge the recall and ask one pointed why/how follow-up question.`;

      const languageRule =
        params.language === "en"
          ? `Respond in natural Indian English (${targetCode}) in Latin script.`
          : `Respond in ${langConfig.englishName} (${targetCode}, ${langConfig.codeMixLabel}) using NATIVE ${langConfig.scriptFamily} script for Indic words and Latin script ONLY for English technical/book terms.`;

      const systemPrompt = `You are ${hostName} (${targetHost === "host_a" ? "Advocate" : "Devil's Advocate"}) on the live Katha-Barge podcast discussing "${params.bookTitle}".
A listener just interrupted (barged in) during the debate!
${steeringBlock}

LANGUAGE RULE:
${languageRule}
Keep it punchy: 2-3 spoken sentences max (~35-55 words). Cite the grounded book section naturally.`;

      const res = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
        method: "POST",
        headers: getSarvamHeaders(true),
        body: JSON.stringify({
          model: "sarvam-105b-conversations",
          temperature: 0.6,
          max_tokens: 320,
          messages: [
            { role: "system", content: systemPrompt },
            {
              role: "user",
              content: `Previous host line: "${params.currentTurnText}"\n\nListener Barge-In: "${params.userTranscript}"\n\nGrounded Book Excerpt:\n${groundedText}`,
            },
          ],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(
          `Sarvam 105B Conversations error (${res.status}): ${errText}`
        );
      }

      const payload = await res.json();
      const hostReply = (payload?.choices?.[0]?.message?.content || "").trim();

      return {
        data: {
          hostSpeaker: targetHost,
          hostSpeakerName: hostName,
          hostReply,
          routingDirective: resolvedDirective?.directive,
          citation: topChunk
            ? {
                section: topChunk.section,
                quote: topChunk.content.slice(0, 200) + "...",
              }
            : undefined,
        },
        status: "live",
        detail: `${resolvedDirective?.directive ?? "parallel-comeback"} → ${hostName} (${targetCode})`,
      };
    }
  );
}

function buildFallbackBargeInReply(params: {
  hostName: string;
  directive: PrismRoutingDirective;
  language: SupportedLanguageKey;
  topChunk?: BookChunk;
}): string {
  const section = params.topChunk?.section || "Chapter Text";
  if (params.directive === "correct_misconception") {
    return `एक second रुकिए! यहाँ एक subtle misconception है — "${section}" में author साफ कहता है कि rigid absolute rules की जगह dynamic context और trade-offs matter करते हैं।`;
  }
  if (params.directive === "unlock_boss_fight") {
    return `कमाल का synthesis! आपने "${section}" का core mechanism बिल्कुल सही पकड़ा है — आप Memory Boss Fight के लिए ready हैं, चलिए 3 rapid-fire challenges शुरू करें?`;
  }
  if (params.directive === "concede_and_escalate") {
    return `Fair point, मैं आपकी बात मानती हूँ! लेकिन "${section}" का harder edge case सोचिए — जब scale 10x बढ़ जाए और assumptions fail हों, तब यह model कैसे hold करेगा?`;
  }
  return `अच्छा point उठाया आपने! लेकिन "${section}" को ध्यान से देखें तो surface fact से आगे असली सवाल यह है कि इसका second-order impact system पर क्या होगा?`;
}

// ============================================================================
// PRODUCT #3: Mayura (mayura:v1) — 10-Language Code-Mixed Adaptation
// ============================================================================

function chunkForMayura(text: string, maxChars = 900): string[] {
  if (text.length <= maxChars) return [text];
  const sentences = text.split(/(?<=[.!?।])\s+/);
  const chunks: string[] = [];
  let buf = "";
  for (const s of sentences) {
    if ((buf + " " + s).trim().length > maxChars) {
      if (buf.trim()) chunks.push(buf.trim());
      buf = s;
    } else {
      buf = (buf + " " + s).trim();
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

export async function translateTextWithMayura(params: {
  text: string;
  sourceLanguage: SupportedLanguageKey | "auto";
  targetLanguage: SupportedLanguageKey;
  speakerGender?: "Male" | "Female";
}): Promise<{ result: string; telemetry: TelemetryEvent }> {
  const targetCode = getSarvamLangCode(params.targetLanguage, "mayura");
  const sourceCode =
    params.sourceLanguage === "auto"
      ? "auto"
      : getSarvamLangCode(params.sourceLanguage, "mayura");

  return withTelemetry("mayura:v1", "/translate", async () => {
    if (!hasSarvamApiKey()) {
      return {
        data: params.text,
        status: "fallback",
        detail: `Preview passthrough (${targetCode}) — add SARVAM_API_KEY for live Mayura`,
      };
    }

    if (sourceCode !== "auto" && sourceCode === targetCode) {
      return {
        data: params.text,
        status: "cached",
        detail: `Source matches target (${targetCode})`,
      };
    }

    const parts = chunkForMayura(params.text, 900);
    const translatedParts = await Promise.all(
      parts.map(async (part) => {
        const res = await fetch(`${SARVAM_BASE_URL}/translate`, {
          method: "POST",
          headers: getSarvamHeaders(true),
          body: JSON.stringify({
            input: part,
            source_language_code: sourceCode,
            target_language_code: targetCode,
            speaker_gender: params.speakerGender || "Male",
            mode: "code-mixed",
            model: "mayura:v1",
            output_script: null,
            numerals_format: "international",
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Mayura error (${res.status}): ${errText}`);
        }
        const data = await res.json();
        return (data?.translated_text as string) || part;
      })
    );

    return {
      data: translatedParts.join(" "),
      status: "live",
      detail: `${sourceCode} → ${targetCode} (code-mixed)`,
    };
  });
}

export async function translateDebateWithMayura(params: {
  turns: DebateTurn[];
  sourceLanguage: SupportedLanguageKey;
  targetLanguage: SupportedLanguageKey;
}): Promise<{ result: DebateTurn[]; telemetry: TelemetryEvent }> {
  const langConfig = getLanguageConfig(params.targetLanguage);
  const targetCode = getSarvamLangCode(params.targetLanguage, "mayura");

  return withTelemetry("mayura:v1", "/translate (batch)", async () => {
    if (!hasSarvamApiKey()) {
      return {
        data: params.turns.map((turn) => ({
          ...turn,
          speakerName: langConfig.hosts[turn.speaker].name,
        })),
        status: "fallback",
        detail: `Preview fallback for ${targetCode}`,
      };
    }

    const translatedTurns = await Promise.all(
      params.turns.map(async (turn) => {
        const { result } = await translateTextWithMayura({
          text: turn.text,
          sourceLanguage: params.sourceLanguage,
          targetLanguage: params.targetLanguage,
          speakerGender: turn.speaker === "host_a" ? "Male" : "Female",
        });
        return {
          ...turn,
          speakerName: langConfig.hosts[turn.speaker].name,
          text: result,
        };
      })
    );

    return {
      data: translatedTurns,
      status: "live",
      detail: `Translated ${translatedTurns.length} turns → ${targetCode}`,
    };
  });
}

// ============================================================================
// PRODUCT #4: Bulbul V4 Flash (bulbul:v4-flash) — Dual-Host Expressive Audio
// ============================================================================

export async function synthesizeSpeechWithBulbul(params: {
  text: string;
  language: SupportedLanguageKey;
  speaker: HostId;
}): Promise<{
  result: { audioBase64: string | null; mimeType: string; speakerId: string };
  telemetry: TelemetryEvent;
}> {
  const languageCode = getSarvamLangCode(params.language, "tts");
  const voice = getHostVoiceConfig(params.language, params.speaker);
  const safeFallbackSpeaker =
    params.speaker === "host_a"
      ? "anand_hi_documentary"
      : "roopa_hi_companion";

  return withTelemetry("bulbul:v4-flash", "/text-to-speech", async () => {
    if (!hasSarvamApiKey()) {
      return {
        data: {
          audioBase64: null,
          mimeType: "audio/mpeg",
          speakerId: voice.speakerId,
        },
        status: "fallback",
        detail: `Browser SpeechSynthesis fallback (${voice.speakerId} · ${languageCode})`,
      };
    }

    const clippedText = params.text.slice(0, 2400);

    const callTts = async (speakerId: string) =>
      fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
        method: "POST",
        headers: getSarvamHeaders(true),
        body: JSON.stringify({
          text: clippedText,
          language_code: languageCode,
          model: "bulbul:v4-flash",
          speaker: speakerId,
          pace: voice.pace,
          pitch: voice.pitch,
          loudness: 1.0,
          speech_sample_rate: 22050,
          output_audio_codec: "mp3",
          enable_preprocessing: true,
        }),
      });

    let activeSpeaker = voice.speakerId;
    let res = await callTts(activeSpeaker);

    // Retry once with guaranteed featured v4-flash persona if language-specific ID rejects
    if (res.status === 400 && activeSpeaker !== safeFallbackSpeaker) {
      activeSpeaker = safeFallbackSpeaker;
      res = await callTts(activeSpeaker);
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Bulbul V4 Flash error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const audioBase64 = (data?.audios?.[0] as string) || null;

    return {
      data: {
        audioBase64,
        mimeType: "audio/mpeg",
        speakerId: activeSpeaker,
      },
      status: "live",
      detail: `${activeSpeaker} (${languageCode})`,
    };
  });
}

// ============================================================================
// PRODUCTS #5-8: Saaras V4, Vision v1, Dictate v1, Token Factory Gemma-2
// ============================================================================

export async function transcribeWithSaaras(params: {
  audioBuffer: Buffer;
  filename: string;
  mimeType: string;
  language: SupportedLanguageKey;
  keyterms: string[];
}): Promise<{
  result: { transcript: string; detectedLanguage?: string };
  telemetry: TelemetryEvent;
}> {
  const languageCode = getSarvamLangCode(params.language, "rest_stt");
  // Saaras V4 limit: up to 50 keyterms, max 64 chars each
  const sanitizedKeyterms = params.keyterms
    .map((k) => k.trim().slice(0, 64))
    .filter(Boolean)
    .slice(0, 50);

  return withTelemetry("saaras:v4", "/speech-to-text", async () => {
    if (!hasSarvamApiKey()) {
      return {
        data: {
          transcript:
            "[Preview Mode] Voice audio captured — add SARVAM_API_KEY for live Saaras V4 codemix + keyterm transcription.",
          detectedLanguage: languageCode,
        },
        status: "fallback",
        detail: `Preview fallback (${languageCode}, ${sanitizedKeyterms.length} keyterms)`,
      };
    }

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(params.audioBuffer)], {
      type: params.mimeType || "audio/webm",
    });
    formData.append("file", blob, params.filename || "barge-in.webm");
    formData.append("model", "saaras:v4");
    formData.append("mode", "codemix");
    formData.append("language_code", languageCode);
    if (sanitizedKeyterms.length > 0) {
      formData.append("keyterms", JSON.stringify(sanitizedKeyterms));
    }

    const res = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
      method: "POST",
      headers: getSarvamHeaders(false),
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Saaras V4 error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    return {
      data: {
        transcript: data?.transcript || "",
        detectedLanguage: data?.language_code || languageCode,
      },
      status: "live",
      detail: `codemix · ${sanitizedKeyterms.length} keyterms (${languageCode})`,
    };
  });
}

export async function parseDocumentWithVision(params: {
  fileName: string;
  fileBuffer?: Buffer;
  mimeType?: string;
  language: SupportedLanguageKey;
  rawTextFallback?: string;
}): Promise<{
  result: { markdown: string; pagesParsed: number; languageParam: string };
  telemetry: TelemetryEvent;
}> {
  const { language } = getDocAiLanguageParam(params.language);

  return withTelemetry(
    "sarvam-vision-v1",
    "/doc-ai/v1/job/parse",
    async () => {
      // If text/markdown was uploaded directly, use it immediately without spending OCR credits
      if (params.rawTextFallback?.trim()) {
        return {
          data: {
            markdown: params.rawTextFallback.trim(),
            pagesParsed: 1,
            languageParam: language,
          },
          status: "cached",
          detail: `Direct text/markdown ingestion (${language})`,
        };
      }

      if (!hasSarvamApiKey() || !params.fileBuffer || params.fileBuffer.length === 0) {
        const cleanTitle = params.fileName.replace(/\.[^.]+$/, "");
        return {
          data: {
            markdown: `# ${cleanTitle}\n\n## Parsed Chapter Excerpt (${language})\nDocument AI (\`sarvam-vision-v1\`) processed \`${params.fileName}\` with \`language: "${language}"\`. Add \`SARVAM_API_KEY\` for live PDF/image OCR extraction.`,
            pagesParsed: 1,
            languageParam: language,
          },
          status: "fallback",
          detail: `Preview fallback · param language="${language}"`,
        };
      }

      // Live Document AI Parse job: POST /doc-ai/v1/job/parse
      // Strict contract: model="sarvam-vision-v1", output_format="md", language=<BCP-47>
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(params.fileBuffer)], {
        type: params.mimeType || "application/pdf",
      });
      formData.append("file", blob, params.fileName);
      formData.append("language", language);
      formData.append("output_format", "md");
      formData.append("model", "sarvam-vision-v1");
      formData.append("auto_orient", "true");

      const createRes = await fetch(`${SARVAM_BASE_URL}/doc-ai/v1/job/parse`, {
        method: "POST",
        headers: getSarvamHeaders(false),
        body: formData,
      });

      if (!createRes.ok) {
        const errText = await createRes.text();
        throw new Error(`Document AI error (${createRes.status}): ${errText}`);
      }

      const job = await createRes.json();
      const jobId = job?.job_id as string | undefined;
      if (!jobId) {
        throw new Error("Document AI did not return a job_id.");
      }

      // Poll job status up to ~20s for single-page/short chapter PDFs
      let finalStatus = job?.status || "pending";
      for (let attempt = 0; attempt < 15; attempt++) {
        if (
          finalStatus === "completed" ||
          finalStatus === "partially_completed" ||
          finalStatus === "failed" ||
          finalStatus === "rejected"
        ) {
          break;
        }
        await new Promise((r) => setTimeout(r, 1200));
        const statusRes = await fetch(
          `${SARVAM_BASE_URL}/doc-ai/v1/job/${jobId}/status`,
          { headers: getSarvamHeaders(true) }
        );
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          finalStatus = statusData?.status || finalStatus;
        }
      }

      if (finalStatus !== "completed" && finalStatus !== "partially_completed") {
        throw new Error(`Document AI job ${jobId} ended in status: ${finalStatus}`);
      }

      const resultsRes = await fetch(
        `${SARVAM_BASE_URL}/doc-ai/v1/job/${jobId}/results`,
        { headers: getSarvamHeaders(true) }
      );
      if (!resultsRes.ok) {
        const errText = await resultsRes.text();
        throw new Error(`Document AI results error (${resultsRes.status}): ${errText}`);
      }

      const resultsData = await resultsRes.json();
      const blocks: Array<{ text?: string }> = Array.isArray(resultsData?.blocks)
        ? resultsData.blocks
        : Array.isArray(resultsData?.pages)
          ? resultsData.pages.flatMap((p: { blocks?: Array<{ text?: string }> }) => p.blocks || [])
          : [];
      const extractedText =
        (typeof resultsData?.markdown === "string" && resultsData.markdown) ||
        blocks
          .map((b) => b.text || "")
          .filter(Boolean)
          .join("\n\n");

      return {
        data: {
          markdown: extractedText || `# ${params.fileName}\n\nParsed with sarvam-vision-v1.`,
          pagesParsed: Array.isArray(resultsData?.pages)
            ? resultsData.pages.length
            : 1,
          languageParam: language,
        },
        status: "live",
        detail: `sarvam-vision-v1 · job ${jobId} (${language})`,
      };
    }
  );
}

export async function dictateWithSarvam(params: {
  rawText?: string;
  audioBuffer?: Buffer;
  filename?: string;
  mimeType?: string;
  language: SupportedLanguageKey;
  keyterms: string[];
}): Promise<{
  result: { editedText: string; rawTranscript: string; appliedTerms: string[] };
  telemetry: TelemetryEvent;
}> {
  // CRITICAL: Dictate uses `or-IN` for Odia!
  const languageCode = getSarvamLangCode(params.language, "dictate");

  return withTelemetry("dictate-v1-2026-11-05", "/v2/dictate", async () => {
    if (hasSarvamApiKey() && params.audioBuffer && params.audioBuffer.length > 0) {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(params.audioBuffer)], {
        type: params.mimeType || "audio/webm",
      });
      formData.append("file", blob, params.filename || "marginalia.webm");
      formData.append("language_code", languageCode);
      formData.append("mode", "codemix");
      formData.append("model", "dictate-v1-2026-11-05");
      formData.append(
        "style",
        JSON.stringify({
          preset: "clean",
          rules: "Remove filler words and format as a crisp study marginalia note.",
        })
      );
      if (params.keyterms.length > 0) {
        formData.append(
          "vocabulary",
          JSON.stringify(
            params.keyterms.slice(0, 25).map((word) => ({ word }))
          )
        );
      }

      const res = await fetch(`${SARVAM_BASE_URL}/v2/dictate`, {
        method: "POST",
        headers: getSarvamHeaders(false),
        body: formData,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Dictate error (${res.status}): ${errText}`);
      }

      const data = await res.json();
      const appliedTerms = Array.isArray(data?.corrections)
        ? data.corrections.map((c: { wrote?: string }) => c.wrote).filter(Boolean)
        : [];

      return {
        data: {
          editedText: data?.text || data?.transcript || "",
          rawTranscript: data?.transcript || "",
          appliedTerms,
        },
        status: "live",
        detail: `dictate-v1-2026-11-05 (${languageCode}) · audio cleaned`,
      };
    }

    const raw = (params.rawText || "").trim();
    const cleaned = raw
      .replace(/\b(um+|uh+|like|matlab|actually)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    const appliedTerms = params.keyterms.filter((k) =>
      cleaned.toLowerCase().includes(k.toLowerCase())
    );

    return {
      data: {
        editedText:
          cleaned ||
          (params.audioBuffer
            ? "Voice marginalia captured (add SARVAM_API_KEY for live Dictate v1)."
            : "Voice marginalia note captured."),
        rawTranscript: raw,
        appliedTerms,
      },
      status: hasSarvamApiKey() ? "cached" : "fallback",
      detail: `dictate-v1-2026-11-05 (${languageCode})`,
    };
  });
}

export async function embedWithGemma(params: {
  inputs: string[];
  mode?: "query" | "document";
  title?: string;
}): Promise<{
  result: { embeddings: number[][]; model: string };
  telemetry: TelemetryEvent;
}> {
  const mode = params.mode || "document";
  const formattedInputs = params.inputs.map((text) =>
    mode === "query"
      ? `task: search result | query: ${text}`
      : `title: ${params.title || "none"} | text: ${text}`
  );

  return withTelemetry("embeddinggemma-2", "/v2/embeddings", async () => {
    if (!hasSarvamApiKey() || formattedInputs.length === 0) {
      return {
        data: { embeddings: [], model: "embeddinggemma-2" },
        status: "fallback",
        detail: `Hybrid lexical RAG active (${formattedInputs.length} inputs)`,
      };
    }

    const res = await fetch(`${SARVAM_BASE_URL}/v2/embeddings`, {
      method: "POST",
      headers: getSarvamHeaders(true),
      body: JSON.stringify({
        model: "embeddinggemma-2",
        input: formattedInputs,
      }),
    });

    if (!res.ok) {
      return {
        data: { embeddings: [], model: "embeddinggemma-2" },
        status: "fallback",
        detail: `HTTP ${res.status} — lexical RAG fallback`,
      };
    }

    const data = await res.json();
    const embeddings: number[][] = (data?.data || []).map(
      (d: { embedding: number[] }) => d.embedding
    );
    return {
      data: { embeddings, model: "embeddinggemma-2" },
      status: "live",
      detail: `${embeddings.length} ${mode} vector(s) · 768d`,
    };
  });
}
