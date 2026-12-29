import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { compareReadings } from "@/lib/sarvam";
import { readJsonBodySafe } from "@/lib/security";
import { normalizeLanguageKey } from "@/lib/languages";
import { evidenceSpans, chunkMarkdownText } from "@/lib/vector";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const fail = (error:string,status=400)=>NextResponse.json({error},{status});
  if (!(await checkRateLimit(req,"compare",8,60000)).allowed) return fail("Try again in a minute.",429);
  const parsed = await readJsonBodySafe<Record<string,unknown>>(req);
  if (!parsed.ok) return fail("Invalid comparison.");
  const {books,question,language} = parsed.data;
  if (typeof question !== "string" || !question.trim() || question.length>400 ||
    !Array.isArray(books) || books.length!==2 || books.some(book=>typeof book?.title!=="string" ||
      typeof book?.excerpt!=="string" || !book.excerpt.trim()) || books[0].excerpt===books[1].excerpt)
    return fail("Choose two different sources and ask a question.");
  const sources = books.map(book=>{
    const excerpt = book.excerpt.slice(0,12000);
    const spans = evidenceSpans(excerpt,chunkMarkdownText(excerpt),question).slice(0,14);
    return {title:book.title.slice(0,160),spans};
  });
  if (sources.some(source=>!source.spans.length)) return fail("Choose a longer passage with complete sentences.");
  const live = await compareReadings(sources.map(s=>({title:s.title,passages:s.spans.map(p=>p.quote)})),
    question,normalizeLanguageKey(String(language))).catch(()=>null);
  const turns = live ? live.map((turn,i)=>({
    text:turn.text,citation:sources[i%2].spans[turn.index]
  })) : sources.map(source=>({text:source.spans[0].quote,citation:source.spans[0]}));
  return NextResponse.json({live:!!live,turns});
}
