// Writes what the web app's own code answers for the saved real responses, so that the Swift tests can compare.
// Run after a change in lib/: npx tsx ios/scripts/golden.ts
import { readFileSync, writeFileSync } from "node:fs";
import { otherDay, source, wait, waitShort, withEstimates } from "@/lib/client";
import { estimateFare } from "@/lib/fares";
import { rideOf } from "@/lib/rides";
import { sortTrips } from "@/lib/trips";
import { departures, plan } from "@/lib/transitous";
import type { Departure } from "@/lib/types";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}.json`, import.meta.url), "utf8"));
const answer = (name: string) => { globalThis.fetch = (async () => Response.json(fixture(name))) as typeof fetch; };
const save = (name: string, data: unknown) => writeFileSync(new URL(`../KibiTests/Golden/${name}.json`, import.meta.url), JSON.stringify(data, null, 1) + "\n");

async function main() {
  answer("plan");
  const page = await plan("32.084,34.798", "31.7885,35.203", null, false);
  save("plan", { page, fares: page.trips.map((t) => estimateFare(t.legs)), rides: page.trips.map((t) => { const { id: _, ...r } = rideOf(t)!; return r; }),
    sorted: Object.fromEntries((["time", "fast", "changes", "walk"] as const).map((o) => [o, sortTrips(page.trips, o).map((t) => t.id)])) });

  answer("stoptimes");
  const board = await departures("a"), now = Date.parse("2026-12-31T20:00:00.000Z");   // 22:00 in Israel
  Date.now = () => now;
  const at = (m: number) => new Date(now + m * 60000).toISOString(), d: Departure = { ...board[0], time: at(0), scheduled: at(-3) };
  const cases: Departure[] = [
    ...[-1, 0, 0.4, 0.5, 1, 7, 59, 60, 75, 179, 181, 600, 1500, 4000].map((m) => ({ ...d, time: at(m) })), { ...d, realTime: true, time: at(4) }, { ...d, estimate: { passed: true as const } },
    ...[[0, 1], [0, 4], [-2, 9], [0, 25], [0, 70], [3, 3], [3, 4], [6, 13], [6, 26], [6, 27], [9, 64], [45, 61]].map(([a, b]) => ({ ...d, time: at(a), estimate: { from: at(-9), latest: at(b) } })),
  ];
  const mine = [{ ...board[0], time: at(5), estimate: { from: at(-9), latest: at(9) } }, { ...board[1], tripId: "late", time: at(-1), estimate: { from: at(-9), latest: at(2) } }, { ...board[1], tripId: "gone", estimate: { passed: true as const } }];
  save("times", { now: at(0), board, estimates: mine, merged: withEstimates(board, mine).map((x) => [x.tripId, x.time]),
    cases: cases.map((x) => ({ departure: x, wait: wait(x), text: waitShort(x).text, minutes: waitShort(x).minutes, otherDay: otherDay(x.time), source: source(x) })) });
}
void main();
