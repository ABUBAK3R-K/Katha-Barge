import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPresetById } from "@/data/presets";
import { checkRateLimit } from "@/lib/rateLimit";
import { readJsonBodySafe } from "@/lib/security";
import type { ClubEvent } from "@/lib/club";

import { redisCommand, redisConfigured, redisRequired } from "@/lib/redis";

const lifespan = 7 * 86400;
const rooms = new Map<string,{ expires:number; events:ClubEvent[] }>();

// Atomically reject missing invitations, retain the founding prompt and the latest 99 events.
const script = `
local key = KEYS[1]
if ARGV[1] == "create" then
  redis.call("RPUSH",key,ARGV[2])
elseif redis.call("EXISTS",key) == 0 then
  return {}
elseif ARGV[2] ~= "" then
  if redis.call("LLEN",key) >= 100 then
    local first = redis.call("LINDEX",key,0)
    redis.call("LTRIM",key,-98,-1)
    redis.call("LPUSH",key,first)
  end
  redis.call("RPUSH",key,ARGV[2])
end
if ARGV[2] ~= "" then redis.call("EXPIRE",key,ARGV[3]) end
return redis.call("LRANGE",key,0,-1)`;

async function room(code:string, create:boolean, event?:ClubEvent):Promise<ClubEvent[]> {
  if (redisConfigured || redisRequired) {
    const result = await redisCommand(["EVAL", script, 1, "katha:clubs:" + code,
      create ? "create" : "append", event ? JSON.stringify(event) : "", lifespan]);
    if (!Array.isArray(result)) throw Error("Invalid store response");
    return result.map((row:string) => JSON.parse(row));
  }
  for (const [key,value] of rooms) if (value.expires <= Date.now()) rooms.delete(key);
  if (create) {
    if (rooms.size >= 200) throw Error("Server full");
    rooms.set(code,{expires:0,events:[]});
  }
  const value = rooms.get(code);
  if (!value) return [];
  if (event) {
    if (value.events.length>=100) value.events.splice(1,1);
    value.events.push(event);
    value.expires = Date.now()+lifespan*1000;
  }
  return value.events;
}

export async function POST(req:NextRequest) {
  const fail = (error:string,status=400)=>NextResponse.json({error},{status});
  const parsed = await readJsonBodySafe<Record<string,unknown>>(req);
  if (!parsed.ok) return fail("Invalid request.");
  const { action, name, message, guide } = parsed.data;
  const reading = action==="read";
  const creating = action==="create";
  if (!(await checkRateLimit(req,reading?"club-read":"club-write",reading?120:25,60000)).allowed)
    return fail("Slow down and try again in a minute.",429);
  const code = creating ? randomUUID() : parsed.data.code;
  if (typeof code!=="string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(code))
    return fail("Enter a valid invitation code.");
  let event:ClubEvent|undefined;
  if (!reading) {
    if (typeof name!=="string" || !name.trim() || name.length>36) return fail("Enter a display name.");
    if (creating && (typeof guide!=="string" || !getPresetById(guide))) return fail("Select a study guide.");
    const kind = creating?"created":action==="join"?"joined":action==="post"?"post":action==="finish"?"finished":null;
    if (!kind) return fail("Unknown club action.");
    const text = typeof message === "string" ? message.trim() : "";
    if ((creating || kind==="post") && (!text || text.length>800)) return fail("Write up to 800 characters.");
    event = {id:randomUUID(), name:name.trim(), at:Date.now(), kind,
      message:kind==="post" || creating ? text : "", guide:creating ? String(guide) : ""};
  }
  try {
    const events = await room(code,creating,event);
    if (!events.length) return fail("Club missing or expired. Check the invite and server.",404);
    return NextResponse.json({code,events,temporary:!redisConfigured},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return fail("Club storage unavailable. Please try again.",503);
  }
}
