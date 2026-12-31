import { bad, box, fail, ok } from "@/lib/http";
import { liveVehicles } from "@/lib/openbus";

export const maxDuration = 45;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lineRef = q.get("line");
  try {
    if (lineRef) return /^\d{1,9}$/.test(lineRef) ? ok(await liveVehicles({ lineRef }), 30) : bad("line is not valid");
    const b = box(q, 0.12);
    return b ? ok(await liveVehicles({ box: b }), 30) : bad("map area is missing or too large");
  } catch (e) { return fail(e); }
}
