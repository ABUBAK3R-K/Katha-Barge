import { NextResponse } from "next/server";
import { LIBRARY_CATALOG } from "@/lib/library";
import { hasSarvamApiKey } from "@/lib/sarvam";

export async function GET() {
  return NextResponse.json({
    ok: true,
    sarvamConfigured: hasSarvamApiKey(),
    catalogSize: LIBRARY_CATALOG.length,
    timestamp: new Date().toISOString(),
  });
}
