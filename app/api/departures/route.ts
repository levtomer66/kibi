import { bad, fail, ok } from "@/lib/http";
import { departures } from "@/lib/transitous";

export async function GET(req: Request) {
  const stop = new URL(req.url).searchParams.get("stop");
  if (!stop || stop.length > 200) return bad("stop is missing");
  try { return ok(await departures(stop), 20); } catch (e) { return fail(e); }
}
