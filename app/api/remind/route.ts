import { NextResponse } from "next/server";
import { send } from "@vercel/queue";
import { bad, fail } from "@/lib/http";
import { publicKey, pushKey, readReminder } from "@/lib/push";

const answer = (data: object, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const k = pushKey();
  return k ? answer({ key: publicKey(k) }) : answer({ error: "reminders are not set up" }, 503);
}

/** Keeps a phone's push address in Vercel's queue until it is time to leave. Nothing else is stored. */
export async function POST(req: Request) {
  if (!pushKey()) return answer({ error: "reminders are not set up" }, 503);
  if (req.headers.get("sec-fetch-site") !== "same-origin") return answer({ error: "only from the app" }, 403);
  const text = await req.text();
  let r: ReturnType<typeof readReminder> = null;
  try { if (text.length < 2000) r = readReminder(JSON.parse(text)); } catch {}
  if (!r) return bad("address or time is not valid");
  try {
    await send("remind", { address: r.address, at: r.at }, { delaySeconds: r.delay, retentionSeconds: r.keep });
    return answer({ ok: true });
  } catch (e) { return fail(e); }
}
