import type { SupportedLanguageKey } from "./types";
import { chunkMarkdownText } from "./vector";

const guides: Record<string, [string, string, string, string]> = {
  arthashastra: [
    "When would a treaty with a rival make sense?",
    "प्रतिद्वंद्वी से संधि करना कब समझदारी होगी?",
    "A weaker ruler can buy time with a treaty and use it to build strength.",
    "Sandhi (Peace/Treaty)",
  ],
  "atomic-habits": [
    "How can a small daily action change who you believe you are?",
    "रोज़ का छोटा सा काम आपकी पहचान कैसे बदल सकता है?",
    "Choose who you want to become, then collect evidence through repeated small wins.",
    "Step 1: Decide",
  ],
  "system-design-caching": [
    "Why can a fast write-back cache lose data?",
    "तेज़ राइट-बैक कैश में डेटा कैसे खो सकता है?",
    "The client receives success before the database is updated. A crash during that gap can lose the write.",
    "Write-Back: Writes",
  ],
};

export function recallPrompt(id: string, source: string, language: SupportedLanguageKey) {
  const guide = guides[id];
  const chunks = chunkMarkdownText(source);
  const passage = (guide && chunks.find(c => c.content.includes(guide[3]))) ||
    chunks.find(c => c.content.length > 60) || chunks[0];
  const hi = language === "hi";
  const question = guide ? guide[hi ? 1 : 0] : hi
    ? "इस अंश का मुख्य विचार क्या है? अपने शब्दों में एक उदाहरण दें।"
    : "What is the central idea of this passage? Give an example in your own words.";
  return {
    question,
    reference: guide?.[2] ?? "Explain the main claim accurately and give a concrete example consistent with the passage.",
    passage: passage?.content.slice(0, 1500) ?? source.slice(0, 1500),
    section: passage?.section ?? "Excerpt",
  };
}
