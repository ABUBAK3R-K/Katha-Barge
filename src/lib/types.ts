export type SupportedLanguageKey =
  | "hi"
  | "bn"
  | "gu"
  | "kn"
  | "ml"
  | "mr"
  | "or"
  | "pa"
  | "ta"
  | "te"
  | "en";

export type SarvamApiType =
  | "rest_stt"
  | "tts"
  | "mayura"
  | "doc_ai"
  | "dictate"
  | "realtime_stt"
  | "document_translation"
  | "dubbing"
  | "llm"
  | "saaras:v4"
  | "bulbul:v4-flash"
  | "mayura:v1"
  | "sarvam-vision-v1"
  | "dictate-v1-2026-11-05";

export type HostId = "host_a" | "host_b";

export type LanguageStyleMode = "pure_regional" | "codemix";

export interface PurityReport {
  rawLatinRatio: number;
  finalLatinRatio: number;
  purified: boolean;
  styleMode: LanguageStyleMode;
}

export interface DebateTurn {
  id: string;
  speaker: HostId;
  speakerName: string;
  role: "Advocate" | "Devil's Advocate";
  text: string;
  keytermHit?: string;
  citationRef?: string;
  durationHintSec?: number;
  purityReport?: PurityReport;
}

export interface DebateScript {
  bookId: string;
  language: SupportedLanguageKey;
  styleMode?: LanguageStyleMode;
  turns: DebateTurn[];
  keyterms: string[];
  summary: string;
  puritySummary?: {
    avgRawLatinRatio: number;
    avgFinalLatinRatio: number;
    turnsPurified: number;
  };
  generatedBy: "cache" | "sarvam-105b" | "mayura:v1" | "fallback";
}

export interface PrismScores {
  surface_recall: number;
  deep_synthesis: number;
  core_misconception: number;
  ready_for_boss_fight: number;
}

export type PrismRoutingDirective =
  | "correct_misconception"
  | "concede_and_escalate"
  | "probe_deeper"
  | "unlock_boss_fight";

export type SarvamProductId =
  | "sarvam-105b"
  | "sarvam-105b-conversations"
  | "sarvam-prism"
  | "mayura:v1"
  | "bulbul:v4-flash"
  | "saaras:v4"
  | "sarvam-vision-v1"
  | "dictate-v1-2026-11-05"
  | "embeddinggemma-2";

export interface TelemetryEvent {
  id: string;
  product: SarvamProductId;
  endpoint: string;
  latency_ms: number;
  status: "live" | "cached" | "fallback" | "stub";
  detail?: string;
  timestamp: string;
}

export interface BookChunk {
  id: string;
  section: string;
  content: string;
  embedding?: number[];
}

export interface SampleBargeIn {
  label: string;
  prompt: string;
  expectedMode: string;
}

export interface BookPreset {
  id: string;
  title: string;
  author: string;
  category: string;
  subtitle: string;
  badge: string;
  excerptMarkdown: string;
  summary: string;
  keyterms: string[];
  chunks: BookChunk[];
  sampleBargeIns: SampleBargeIn[];
  baseScript: DebateTurn[];
  preview?: boolean;
  cachedTranslations?: Partial<Record<SupportedLanguageKey, DebateTurn[]>>;
}

export interface MarginaliaNote {
  id: string;
  bookId: string;
  chapterIndex: number;
  language: SupportedLanguageKey;
  text: string;
  rawTranscript?: string;
  turnIndex?: number;
  createdAt: string;
  source: "dictate" | "typed";
}

export interface BargeInResponse {
  userTranscript: string;
  prismScores: PrismScores | null;
  prismLatencyMs: number | null;
  routingDirective: PrismRoutingDirective | null;
  responseMode: "live" | "preview" | "unsupported";
  hostSpeaker: HostId;
  hostSpeakerName: string;
  hostReply: string;
  citation?: {
    section: string;
    quote: string;
    start: number;
    end: number;
  };
  audioBase64?: string;
  audioMimeType?: string;
  telemetry: TelemetryEvent[];
}
