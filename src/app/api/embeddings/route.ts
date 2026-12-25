import { NextRequest, NextResponse } from "next/server";
import { embedWithGemma } from "@/lib/sarvam";

/**
 * Day 3 Route: Token Factory Text Embeddings (`embeddinggemma-2` via `/v2/embeddings`)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const inputs = Array.isArray(body?.inputs)
      ? body.inputs.map((x: unknown) => String(x))
      : [];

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
