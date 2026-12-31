"use client";
import { useCallback, useEffect, useState } from "react";

/** One reminder at a time. The worker reads the same copy when the signal arrives (public/sw.js). */
export type Reminder = { tripId: string; at: number; leave: number; body: string };
const BOX = "kibi-reminder", KEY = "/reminder";
export const MAX_DAYS = 6.9;

async function kept(): Promise<Reminder | null> {
  try { return (await (await (await caches.open(BOX)).match(KEY))?.json()) ?? null; } catch { return null; }
}
export type Problem = "iphone" | "browser" | "blocked" | "failed";

/** Removing the push address is what cancels: a signal that is still waiting on the server has nowhere to go. */
async function clear() {
  const reg = await navigator.serviceWorker?.getRegistration();
  await (await reg?.pushManager?.getSubscription())?.unsubscribe();
  await caches.delete(BOX);
}

async function set(r: Reminder): Promise<Problem | null> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
    return /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? "iphone" : "browser";
  // First, because a phone shows this question only right after a tap.
  if ((await Notification.requestPermission()) !== "granted") return "blocked";
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return "browser";
    const res = await fetch("/api/remind");
    if (!res.ok) return "failed";
    const { key } = await res.json();
    await clear();
    const address = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).endpoint;
    await (await caches.open(BOX)).put(KEY, Response.json(r));
    const sent = await fetch("/api/remind", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address, at: r.at }) });
    if (sent.ok) return null;
  } catch (e) { console.error("reminder", e); }
  await clear().catch(() => {});
  return "failed";
}

export function useReminder() {
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const [busy, setBusy] = useState(false);
  const look = useCallback(async () => { const r = await kept(); setReminder(r && r.leave > Date.now() ? r : null); }, []);
  useEffect(() => {
    void look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [look]);
  const change = useCallback(async (r: Reminder | null): Promise<Problem | null> => {
    setBusy(true);
    try {
      if (r) return await set(r);
      try { await clear(); return null; } catch { return "failed"; }
    } finally { await look(); setBusy(false); }
  }, [look]);
  return { reminder, busy, change };
}
