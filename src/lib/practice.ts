import type { BookPreset, SupportedLanguageKey } from "./types";
import { recallPrompt } from "./recall";
import { chunkMarkdownText, evidenceSpans } from "./vector";

export type Card = {
  id: string;
  bookId: string;
  title: string;
  chapter: number;
  question: string;
  answer: string;
  tag: string;
  due: number;
  interval: number;
  lastReview?: string;
};

export type Practice = { cards: Card[]; goal: number; days: string[] };
export const emptyPractice: Practice = { cards: [], goal: 4, days: [] };

export function dayKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}

export function dayAfter(count: number, now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()+count).getTime();
}

export function activity(days: string[], now = new Date()) {
  const logged = new Set(days);
  const offset = (n: number) => dayKey(new Date(dayAfter(n, now)));
  const week = Array.from({length: 7}, (_, i) => offset(i - (now.getDay()+6)%7));
  let streak = 0;
  const start = logged.has(offset(0)) ? 0 : -1;
  while (logged.has(offset(start - streak))) streak++;
  return { week, streak, count: week.filter(day => logged.has(day)).length };
}

export function recordDay(state: Practice, today = dayKey()) {
  if (state.days.includes(today)) return state;
  return { ...state, days: [...state.days, today] };
}

export function memoryCard(book: BookPreset, chapter: number, key: string, question: string, answer: string, tag?: string): Card {
  const term = book.keyterms.find(t => t.length > 2 && answer.toLowerCase().includes(t.toLowerCase()));
  return {
    id: JSON.stringify([book.id, chapter, key]), bookId: book.id, title: book.title, chapter,
    question: question.slice(0,500), answer: answer.slice(0,1800),
    tag: (tag?.trim() || term || book.keyterms[0] || book.subtitle || "Reading").slice(0,48),
    due: 0, interval: 0
  };
}

export function putCard(state: Practice, card: Card) {
  return { ...state, cards: [card, ...state.cards.filter(c => c.id !== card.id)] };
}

export function schedule(card: Card, remembered: boolean, now = new Date()) {
  const interval = remembered ? Math.min(30, card.interval ? card.interval * 2 : 1) : 0;
  return { ...card, interval, lastReview: dayKey(now),
    due: interval ? dayAfter(interval,now) : now.getTime() + 600000 };
}

const cues: Record<SupportedLanguageKey, string[]> = {
  en: ["Explain the main point.", "Give a concrete example.", "When might this idea fail?"],
  hi: ["मुख्य विचार समझाएँ।", "एक ठोस उदाहरण दें।", "यह विचार कब विफल हो सकता है?"],
  bn: ["মূল ধারণাটি ব্যাখ্যা করুন।","একটি উদাহরণ দিন।","এটি কখন ব্যর্থ হতে পারে?"],
  gu: ["મુખ્ય વિચાર સમજાવો.","એક ઉદાહરણ આપો.","આ વિચાર ક્યારે નિષ્ફળ જઈ શકે?"],
  kn: ["ಮುಖ್ಯ ವಿಚಾರವನ್ನು ವಿವರಿಸಿ.","ಒಂದು ಉದಾಹರಣೆ ನೀಡಿ.","ಈ ವಿಚಾರ ಯಾವಾಗ ವಿಫಲವಾಗಬಹುದು?"],
  ml: ["പ്രധാന ആശയം വിശദീകരിക്കുക.","ഒരു ഉദാഹരണം നൽകുക.","ഈ ആശയം എപ്പോൾ പരാജയപ്പെടാം?"],
  mr: ["मुख्य विचार स्पष्ट करा.","एक उदाहरण द्या.","हा विचार कधी अपयशी ठरू शकतो?"],
  or: ["ମୁଖ୍ୟ ଭାବ ବୁଝାନ୍ତୁ।","ଏକ ଉଦାହରଣ ଦିଅନ୍ତୁ।","ଏହି ଧାରଣା କେବେ ବିଫଳ ହୋଇପାରେ?"],
  pa: ["ਮੁੱਖ ਵਿਚਾਰ ਸਮਝਾਓ।","ਇੱਕ ਉਦਾਹਰਨ ਦਿਓ।","ਇਹ ਵਿਚਾਰ ਕਦੋਂ ਅਸਫਲ ਹੋ ਸਕਦਾ ਹੈ?"],
  ta: ["முக்கிய கருத்தை விளக்கவும்.","ஓர் எடுத்துக்காட்டு தரவும்.","இந்தக் கருத்து எப்போது தோல்வியடையலாம்?"],
  te: ["ముఖ్యమైన భావాన్ని వివరించండి.","ఒక ఉదాహరణ ఇవ్వండి.","ఈ ఆలోచన ఎప్పుడు విఫలం కావచ్చు?"],
};

export function challenge(book: BookPreset, language: SupportedLanguageKey, round: number, support: boolean) {
  const source = book.excerptMarkdown.slice(0,12000);
  const base = recallPrompt(book.id,source,language);
  if (round === 0 && ["hi","en"].includes(language) && ["arthashastra","atomic-habits","system-design-caching"].includes(book.id)) return base;
  const spans = evidenceSpans(source,chunkMarkdownText(source),"");
  const span = spans[Math.floor(round * spans.length / 3)];
  const passage = span?.quote ?? base.passage;
  const section = span?.section ?? base.section;
  const hint = passage.split(/\s+/u).slice(0,7).join(" ");
  const prompt = cues[language][support ? Math.max(0,round-1) : round];
  return { question: prompt + " “" + hint + (hint.length < passage.length ? "…”" : "”"),
    section, passage, reference: passage };
}
