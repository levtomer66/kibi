import { bad, fail, num, ok } from "@/lib/http";
import { geocode } from "@/lib/transitous";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const text = (q.get("q") ?? "").trim().slice(0, 100);
  if (text.length < 2) return bad("q is too short");
  const lat = num(q.get("lat")), lon = num(q.get("lon"));
  try {
    return ok(await geocode(text, lat !== null && lon !== null ? { lat, lon } : undefined), 86400);
  } catch (e) { return fail(e); }
}
