import { estimates } from "@/lib/arrivals";
import { bad, fail, ok } from "@/lib/http";

export const maxDuration = 45;

/** Apart from the departures, because positions take seconds to load and the timetable should not wait for them. */
export async function GET(req: Request) {
  const stop = new URL(req.url).searchParams.get("stop");
  if (!stop || stop.length > 200) return bad("stop is missing");
  try { return ok(await estimates(stop), 30); } catch (e) { return fail(e); }
}
