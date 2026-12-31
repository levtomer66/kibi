"use client";
import { useEffect } from "react";

/** Lets the app open without a connection. Only the app itself is kept, never times or positions. */
export default function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((e) => console.error("offline support", e));
    // The first visit loaded these files before the worker existed, so tell it which ones to keep.
    const keep = async () => {
      const files = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.startsWith(`${location.origin}/_next/static/`));
      (await navigator.serviceWorker.ready).active?.postMessage({ keep: files });
    };
    const soon = setTimeout(keep, 4000);
    return () => clearTimeout(soon);
  }, []);
  return null;
}
