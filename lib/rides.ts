import { estimateFare } from "./fares";
import type { Trip } from "./types";

// The rider's own list of rides. It stays on the phone: nothing here is ever sent anywhere.

/** `price` is the estimate at the time of saving, so a later price update does not change the past. Null when it was not known. */
export type Ride = { id: string; start: string; from: string; to: string; lines: { mode: string; line: string }[]; price: number | null };
export type Month = { key: string; rides: Ride[]; total: number; unpriced: number };

const TZ = "Asia/Jerusalem";
/** The month in Israel, as 2026-12. */
export const monthOf = (iso: string | number) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7);

/** Null for a trip that is all on foot. Only the names of stops are kept, not the rider's address. */
export function rideOf(trip: Trip): Ride | null {
  const legs = trip.legs.filter((l) => l.mode !== "WALK");
  if (!legs.length) return null;
  const from = legs[0].from.name, to = legs.at(-1)!.to.name, lines = legs.map((l) => ({ mode: l.mode, line: l.line }));
  return { id: [legs[0].start, from, to, ...lines.map((l) => `${l.mode} ${l.line}`)].join("|"), start: legs[0].start, from, to, lines, price: estimateFare(trip.legs)?.total ?? null };
}

/** Newest month first, and newest ride first in it. */
export function byMonth(rides: Ride[]): Month[] {
  const months = new Map<string, Ride[]>();
  for (const r of [...rides].sort((a, b) => Date.parse(b.start) - Date.parse(a.start))) {
    const key = monthOf(r.start);
    months.set(key, [...(months.get(key) ?? []), r]);
  }
  return [...months].map(([key, list]) => ({
    key, rides: list,
    total: Math.round(list.reduce((sum, r) => sum + (r.price ?? 0) * 100, 0)) / 100,
    unpriced: list.filter((r) => r.price === null).length,
  }));
}

/** Reads what was saved on the phone. Anything that is not a ride is left out. */
export function parseRides(raw: string | null): Ride[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((r): r is Ride => !!r && typeof r.id === "string" && !Number.isNaN(Date.parse(r.start))
      && typeof r.from === "string" && typeof r.to === "string" && Array.isArray(r.lines) && (r.price === null || Number.isFinite(r.price))) : [];
  } catch { return []; }
}

/** A table for Excel or Google Sheets. `name` gives the Hebrew name of a kind of transport. */
export function toCsv(rides: Ride[], name: (mode: string) => string): string {
  // A cell that begins with one of these could run as a formula.
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
  const rows = [...rides].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).map((r) => {
    const at = new Date(r.start);
    return [at.toLocaleDateString("en-CA", { timeZone: TZ }), at.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }),
      r.from, r.to, r.lines.map((l) => `${name(l.mode)} ${l.line}`.trim()).join(", ")].map(cell).join(",") + `,${r.price ?? ""}`;
  });
  // The mark at the start tells Excel that the file is UTF-8. Without it the Hebrew is unreadable.
  return "\ufeff" + [["תאריך", "שעה", "מ", "אל", "קווים", "מחיר משוער בשקלים"].map(cell).join(","), ...rows].join("\r\n") + "\r\n";
}
