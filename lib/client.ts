"use client";
import { useEffect, useState } from "react";
import type { Place, Stop } from "./types";

export async function api<T>(path: string, params: Record<string, string | number>, signal?: AbortSignal): Promise<T> {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`/api/${path}?${q}`, { signal });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

export type Saved = { home?: Place; work?: Place; stops: Stop[]; payApp?: string };
const KEY = "baderech:v1";

/** Favourites live only on this phone. */
export function useSaved() {
  const [saved, setSaved] = useState<Saved>({ stops: [] });
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setSaved({ stops: [], ...JSON.parse(raw) }); } catch {}
  }, []);
  const save = (change: Partial<Saved>) => setSaved((old) => {
    const next = { ...old, ...change };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    return next;
  });
  return [saved, save] as const;
}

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
