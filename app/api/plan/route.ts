import { bad, fail, inIsrael, ok } from "@/lib/http";
import { plan } from "@/lib/transitous";

function point(v: string | null): string | null {
  const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(v ?? "");
  return m && inIsrael(+m[1], +m[2]) ? `${m[1]},${m[2]}` : null;
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const from = point(q.get("from")), to = point(q.get("to"));
  if (!from || !to) return bad("from and to must be points in Israel");
  const raw = q.get("time");
  if (raw && Number.isNaN(Date.parse(raw))) return bad("time is not valid");
  const cursor = q.get("cursor") ?? undefined;
  if (cursor && !/^(EARLIER|LATER)\|\d{1,12}$/.test(cursor)) return bad("cursor is not valid");
  try {
    return ok(await plan(from, to, raw ? new Date(raw).toISOString() : null, q.get("arriveBy") === "1", cursor), 60);
  } catch (e) { return fail(e); }
}
