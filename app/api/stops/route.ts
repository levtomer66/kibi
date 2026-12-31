import { bad, box, fail, ok } from "@/lib/http";
import { stopsIn } from "@/lib/transitous";

export async function GET(req: Request) {
  const b = box(new URL(req.url).searchParams, 0.12);
  if (!b) return bad("map area is missing or too large");
  try { return ok(await stopsIn(b), 86400); } catch (e) { return fail(e); }
}
