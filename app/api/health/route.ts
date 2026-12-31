import { NextResponse } from "next/server";
import { liveVehicles } from "@/lib/openbus";
import { departures, geocode, plan, stopsIn } from "@/lib/transitous";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const AREA = { south: 32.06, west: 34.76, north: 32.09, east: 34.8 };

// Fewer vehicles than this in central Tel Aviv is normal only at night, on Shabbat and on holidays.
const FEW_VEHICLES = 10;

type Result = string | { warning: string };
async function check(name: string, run: () => Promise<Result>) {
  const started = Date.now();
  try {
    const r = await run(), warn = typeof r !== "string";
    return { name, ok: true, warn, detail: warn ? r.warning : r, ms: Date.now() - started };
  }
  catch (e) { return { name, ok: false, detail: e instanceof Error ? e.message : "error", ms: Date.now() - started }; }
}
const need = (n: number, text: string) => { if (!n) throw new Error("התקבלה תשובה ריקה"); return text; };

export async function GET() {
  const checks = await Promise.all([
    check("חיפוש כתובות", async () => { const r = await geocode("דיזנגוף סנטר"); return need(r.length, `${r.length} תוצאות`); }),
    check("תחנות ולוח זמנים", async () => {
      const s = await stopsIn(AREA); need(s.length, "");
      const d = await departures(s[0].id);
      return `${s.length} תחנות, ${d.length} יציאות מ${s[0].name}`;
    }),
    check("תכנון נסיעה תל אביב – ירושלים", async () => {
      const { trips: t } = await plan("32.0840,34.7980", "31.7885,35.2030", null, false);
      return need(t.length, `${t.length} מסלולים, הראשון ${t[0]?.minutes} דק׳`);
    }),
    check("מיקום אוטובוסים", async () => {
      const v = await liveVehicles({ box: AREA }); need(v.length, "");
      const ages = v.map((x) => (Date.now() - Date.parse(x.recordedAt)) / 60000).sort((a, b) => a - b);
      const detail = `${v.length} כלי רכב, גיל מיקום טיפוסי ${ages[ages.length >> 1].toFixed(1)} דק׳, החדש ביותר ${ages[0].toFixed(1)} דק׳`;
      return v.length < FEW_VEHICLES ? { warning: `${detail}. מעט מהרגיל, אלא אם זה לילה, שבת או חג` } : detail;
    }),
  ]);
  return NextResponse.json({ contactSet: !!process.env.CONTACT, checks }, { headers: { "Cache-Control": "no-store" } });
}
