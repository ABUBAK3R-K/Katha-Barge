import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { normalizeLanguageKey } from "@/lib/languages";
import { checkRateLimit } from "@/lib/rateLimit";
import { recallPrompt } from "@/lib/recall";
import { reviewRecall } from "@/lib/sarvam";
import { readJsonBodySafe } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!(await checkRateLimit(req, "recall", 12, 60000)).allowed) {
    return NextResponse.json({ error: "Review limit reached" }, { status: 429 });
  }
  const parsed = await readJsonBodySafe<Record<string, unknown>>(req);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid review" }, { status: 400 });
  const { bookId, excerpt, answer, language } = parsed.data;
  const preset = getPresetById(String(bookId));
  const source = preset?.excerptMarkdown ?? (typeof excerpt === "string" ? excerpt.slice(0,12000) : "");
  if (!source.trim() || typeof answer !== "string" || !answer.trim() || answer.length > 1000) {
    return NextResponse.json({ error: "Provide a passage and answer" }, { status: 400 });
  }
  const lang = normalizeLanguageKey(String(language));
  const { challenge, passage } = parsed.data;
  const prompt = typeof challenge === "string" && typeof passage === "string" &&
    challenge.trim() && passage.trim() && source.includes(passage)
    ? { question: challenge.slice(0,500), passage: passage.slice(0,1500), reference: passage.slice(0,1500) }
    : recallPrompt(preset?.id ?? "", source, lang);
  const feedback = await reviewRecall(prompt, answer, lang).catch(() => null);
  return NextResponse.json({ feedback });
}
