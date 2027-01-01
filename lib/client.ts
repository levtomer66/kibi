"use client";
import { useEffect, useState } from "react";
import { withEstimates } from "./merge";
export { withEstimates };
import type { Departure, Place, Stop } from "./types";

export async function api<T>(path: string, params: Record<string, string | number>, signal?: AbortSignal): Promise<T> {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`/api/${path}?${q}`, { signal });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

/** A line that the rider follows at one saved stop. */
export type FavLine = { stopId: string; line: string; headsign: string; mode: string };
/** A place with a name that the rider chose, such as "סבתא". */
export type FavPlace = { id: string; label: string; place: Place };
export type Saved = { home?: Place; work?: Place; places: FavPlace[]; stops: Stop[]; lines: FavLine[]; payApp?: string };
/** Known by number and destination: one line can leave a stop for two places, and can have several route ids. Trains have no number. */
export const lineKey = (l: Pick<Departure, "line" | "headsign" | "mode">) => `${kind(l.mode)}:${l.line}:${l.headsign}`;
const none: Saved = { places: [], stops: [], lines: [] };
const KEY = "kibi:v1";

export const samePlace = (a: Place, b: Place) => a.name === b.name && a.lat === b.lat && a.lon === b.lon;
export const newPlace = (label: string, place: Place): FavPlace => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, label, place });

export type Save = (change: Partial<Saved> | ((old: Saved) => Partial<Saved>)) => void;

/** Favourites live only on this phone. */
export function useSaved() {
  const [saved, setSaved] = useState<Saved>(none);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setSaved({ ...none, ...JSON.parse(raw) }); } catch {}
  }, []);
  /** Pass a function when the change depends on what is saved by then, such as an undo. */
  const save = (change: Partial<Saved> | ((old: Saved) => Partial<Saved>)) => setSaved((old) => {
    const next = { ...old, ...(typeof change === "function" ? change(old) : change) };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    return next;
  });
  return [saved, save] as const;
}

/** Our estimates for these stops. They come after the timetable, and a failure only means that there are none. */
export function useEstimates(stopIds: string) {
  const [found, setFound] = useState<Record<string, Departure[]>>({});
  useEffect(() => {
    setFound({});
    if (!stopIds) return;
    const c = new AbortController();
    const load = () => {
      if (document.hidden) return;
      for (const id of stopIds.split("\n")) api<Departure[]>("estimates", { stop: id }, c.signal).catch(() => [])
        .then((e) => { if (!c.signal.aborted) setFound((old) => ({ ...old, [id]: e })); });
    };
    load();
    const t = setInterval(load, 30000);
    document.addEventListener("visibilitychange", load);
    return () => { c.abort(); clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [stopIds]);
  return found;
}

/** False when the phone knows that it has no connection. */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const check = () => setOnline(navigator.onLine);
    check();
    window.addEventListener("online", check); window.addEventListener("offline", check);
    return () => { window.removeEventListener("online", check); window.removeEventListener("offline", check); };
  }, []);
  return online;
}

export const shekels = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)}\u00a0₪`;
export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" });
export const minutesUntil = (iso: string) => Math.round((Date.parse(iso) - Date.now()) / 60000);
export const duration = (m: number) => (m < 60 ? `${m} דק׳` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} שע׳`);
export function ago(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 90 ? `לפני ${s} שניות` : `לפני ${Math.round(s / 60)} דקות`;
}

/** Typical age in minutes of the positions on the map. They arrive late, so the page has to say so. */
export function typicalAge(times: string[]): number | null {
  if (!times.length) return null;
  const ages = times.map((t) => (Date.now() - Date.parse(t)) / 60000).sort((a, b) => a - b);
  return Math.max(0, Math.round(ages[ages.length >> 1]));
}

/** Real time, or only planned. Every time on the screen says which. */
export const source = (d: Departure) => (passed(d) ? "כנראה כבר עבר" : d.estimate ? `הערכה, בלוח ${clock(d.scheduled)}` : d.realTime ? "זמן אמת" : "לפי הלוח");
export const passed = (d: Departure) => !!d.estimate && "passed" in d.estimate;
/** Minutes to wait in words. An estimate is a range, because one number would promise too much. */
export function wait(d: Departure): string {
  const m = minutesUntil(d.time), last = d.estimate && "latest" in d.estimate ? minutesUntil(d.estimate.latest) : m;
  if (last <= Math.max(1, m)) return m <= 0 ? "עכשיו" : `${d.estimate ? "כ־" : ""}${duration(m)}`;
  if (m <= 0 && !tooWide(0, last)) return `עד ${duration(last)}`;
  if (m <= 0) return "בקרוב";
  return tooWide(m, last) ? `מעל ${duration(m)}` : `${m}–${last} דק׳`;
}
/** A range like "9 to 64 minutes" says no more than "over 9". */
const tooWide = (from: number, to: number) => to >= 60 || to - from > 20;
/** "מחר" or the weekday for a time on another day. Not for the next hours of a night out. Before Shabbat the next bus is often a day away. */
export function otherDay(iso: string): string {
  const date = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }), t = Date.parse(iso), now = Date.now();
  if (date(t) === date(now) || t - now < 3 * 3600000) return "";
  return Date.parse(date(t)) - Date.parse(date(now)) === 864e5 ? "מחר" : new Date(t).toLocaleDateString("he-IL", { weekday: "short", timeZone: "Asia/Jerusalem" });
}
/** The same for a small square: a number or a range, and whether it counts minutes. */
export function waitShort(d: Departure): { text: string; minutes: boolean } {
  const m = Math.max(0, minutesUntil(d.time)), last = d.estimate && "latest" in d.estimate ? minutesUntil(d.estimate.latest) : m;
  if (last <= Math.max(1, m)) return m === 0 ? { text: "עכשיו", minutes: false } : m < 60 ? { text: `${m}`, minutes: true } : { text: clock(d.time), minutes: false };
  return { text: tooWide(m, last) ? `${m}+` : `${m}–${last}`, minutes: true };
}

export type Kind = "walk" | "bus" | "rail" | "tram" | "other";
export function kind(mode: string): Kind {
  if (mode === "WALK") return "walk";
  if (mode === "BUS" || mode === "COACH") return "bus";
  if (mode === "TRAM" || mode === "SUBWAY") return "tram";
  if (/RAIL|SUBURBAN|LONG_DISTANCE/.test(mode)) return "rail";
  return "other";
}
export const kindName: Record<Kind, string> = { walk: "הליכה", bus: "אוטובוס", rail: "רכבת", tram: "רכבת קלה", other: "קו" };
export const kindColor: Record<Kind, string> = { walk: "#5b6b7e", bus: "#0a7a4b", rail: "#1d5fc4", tram: "#c4302b", other: "#7a4fb5" };
