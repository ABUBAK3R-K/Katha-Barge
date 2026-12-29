import "server-only";

// Use a matched pair. Vercel Marketplace may inject KV_* instead of UPSTASH_REDIS_*.
const native = process.env.UPSTASH_REDIS_REST_URL || process.env.UPSTASH_REDIS_REST_TOKEN;
const url = (native ? process.env.UPSTASH_REDIS_REST_URL : process.env.KV_REST_API_URL)?.trim();
const token = (native ? process.env.UPSTASH_REDIS_REST_TOKEN : process.env.KV_REST_API_TOKEN)?.trim();

export const redisConfigured = Boolean(url || token);
export const redisRequired = process.env.VERCEL_ENV === "production";

export async function redisCommand(command: (string | number)[], timeout = 4000): Promise<unknown> {
  if (!url?.startsWith("https://") || !token) throw Error("Missing Redis configuration");
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw Error("Redis request failed");
  const data = await response.json();
  if (data.error || !("result" in data)) throw Error("Redis command failed");
  return data.result;
}
