"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { Place } from "@/lib/types";

/** `fallback` is the place that counts when none is chosen, such as the rider's location. */
type Props = { label: string; value: Place | null; fallback?: string; placeholder: string; near: { lat: number; lon: number }; autoFocus?: boolean; onPick: (p: Place | null) => void };

export default function SearchField({ label, value, fallback, placeholder, near, autoFocus, onPick }: Props) {
  const [text, setText] = useState<string | null>(null);   // null = not being edited
  const [found, setFound] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const query = text?.trim() ?? "";

  useEffect(() => {
    setFound(null); setFailed(false);
    if (query.length < 2) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        setFound(await api<Place[]>("geocode", { q: query, lat: near.lat.toFixed(1), lon: near.lon.toFixed(1) }, stop.signal));
      } catch { if (!stop.signal.aborted) setFailed(true); }
    }, 350);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (p: Place | null) => { onPick(p); setText(null); input.current?.blur(); };
  return (
    <div className="field">
      <label><span>{label}</span>
        <input ref={input} type="search" enterKeyHint="search" autoComplete="off" autoFocus={autoFocus} placeholder={placeholder}
          value={text ?? value?.name ?? fallback ?? ""} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => { if (!query) setText(null); }}
          onKeyDown={(e) => { if (e.key === "Enter" && found?.[0]) pick(found[0]); if (e.key === "Escape") setText(null); }} />
      </label>
      {(value || query) && <button className="clear" aria-label={`ניקוי ${label}`} onClick={() => pick(null)}>✕</button>}
      {query.length >= 2 && (
        <ul className="found">
          {failed && <li className="note">החיפוש לא זמין כרגע. כדאי לנסות שוב.</li>}
          {!failed && !found && <li className="note">מחפשים…</li>}
          {found?.length === 0 && <li className="note">לא מצאנו מקום כזה. אפשר לנסות רחוב ועיר.</li>}
          {found?.map((p, i) => <li key={i}><button onClick={() => pick(p)}><strong>{p.name}</strong>{p.detail && <small>{p.detail}</small>}</button></li>)}
        </ul>
      )}
    </div>
  );
}
