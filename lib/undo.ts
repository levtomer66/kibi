"use client";
import { restoreAt, toast } from "@/components/ux";
import { lineKey, type FavLine, type FavPlace, type Save, type Saved } from "./client";
import type { Stop } from "./types";

const sameStop = (a: Stop, b: Stop) => a.id === b.id;
const sameLine = (a: FavLine, b: FavLine) => a.stopId === b.stopId && lineKey(a) === lineKey(b);

/** Removes a stop with its lines. Undo puts back only these, so other changes made meanwhile stay. */
export function removeStop(saved: Saved, save: Save, s: Stop) {
  const at = saved.stops.findIndex((x) => sameStop(x, s)), lines = saved.lines.filter((l) => l.stopId === s.id);
  if (at < 0) return;
  save((old) => ({ stops: old.stops.filter((x) => !sameStop(x, s)), lines: old.lines.filter((l) => l.stopId !== s.id) }));
  toast(`${s.name} הוסרה`, { action: "ביטול", onAction: () => save((old) => ({
    stops: restoreAt(old.stops, saved.stops[at], at, sameStop), lines: lines.reduce((all, l) => restoreAt(all, l, all.length, sameLine), old.lines),
  })) });
}

export function removePlace(saved: Saved, save: Save, p: FavPlace) {
  const same = (a: FavPlace, b: FavPlace) => a.id === b.id, at = saved.places.findIndex((x) => same(x, p));
  if (at < 0) return;
  save((old) => ({ places: old.places.filter((x) => !same(x, p)) }));
  toast(`״${p.label}״ הוסר מהמקומות`, { action: "ביטול", onAction: () => save((old) => ({ places: restoreAt(old.places, p, at, same) })) });
}

export function removeLine(saved: Saved, save: Save, line: FavLine) {
  const at = saved.lines.findIndex((x) => sameLine(x, line));
  if (at < 0) return;
  save((old) => ({ lines: old.lines.filter((x) => !sameLine(x, line)) }));
  toast(`${line.line ? `קו ${line.line}` : line.headsign} הוסר`, { action: "ביטול", onAction: () => save((old) =>
    // The stop itself may be gone by now. A line without its stop would never be shown.
    (old.stops.some((s) => s.id === line.stopId) ? { lines: restoreAt(old.lines, line, at, sameLine) } : {})) });
}
