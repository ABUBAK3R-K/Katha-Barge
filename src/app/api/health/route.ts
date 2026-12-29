import { NextResponse } from "next/server";
import { LIBRARY_CATALOG } from "@/lib/library";
import { hasSarvamApiKey } from "@/lib/sarvam";

import { redisConfigured, redisRequired, redisCommand } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const redis = redisConfigured
    ? await redisCommand(["PING"], 2000).then(pong => pong === "PONG" ? "ready" : "unavailable").catch(() => "unavailable")
    : redisRequired ? "missing" : "local";
  return NextResponse.json({
    ok: true,
    redis,
    ready: hasSarvamApiKey() && redis === "ready",
    sarvamConfigured: hasSarvamApiKey(),
    catalogSize: LIBRARY_CATALOG.length,
    timestamp: new Date().toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}
