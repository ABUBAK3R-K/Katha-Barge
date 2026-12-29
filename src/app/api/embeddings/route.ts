import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { embedWithGemma } from "@/lib/sarvam";
import { readJsonBodySafe } from "@/lib/security";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(req, "embeddings", 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const parsedBody = await readJsonBodySafe<{ inputs?: unknown }>(req);
    if (!parsedBody.ok) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }

    const inputs = Array.isArray(parsedBody.data.inputs)
      ? parsedBody.data.inputs
          .map((x: unknown) => String(x).slice(0, 2000))
          .filter(Boolean)
          .slice(0, 24)
      : [];

    if (inputs.length === 0) {
      return NextResponse.json(
        { error: "Provide at least 1 input string (max 24)." },
        { status: 400 }
      );
    }

    const { result, telemetry } = await embedWithGemma({ inputs });
    return NextResponse.json({
      model: result.model,
      dimensions: result.embeddings[0]?.length ?? 0,
      embeddings: result.embeddings,
      telemetry,
    });
  } catch (error) {
    console.error("[/api/embeddings] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Embeddings request failed",
      },
      { status: 500 }
    );
  }
}
