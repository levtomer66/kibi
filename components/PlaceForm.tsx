"use client";
import { useRef, useState } from "react";
import SearchField from "@/components/SearchField";
import type { Place } from "@/lib/types";

/** Longer names do not fit on a button. */
const LONGEST = 24;
type Props = { label?: string; place?: Place; /** The place is chosen already, so only its name is asked for. */ fixed?: boolean; near: { lat: number; lon: number }; onSave: (label: string, place: Place) => void; onCancel: () => void };

/** Names a place of the rider's own, such as "סבתא". */
export default function PlaceForm({ label = "", place, fixed, near, onSave, onCancel }: Props) {
  const [name, setName] = useState(label), [where, setWhere] = useState(place ?? null), [missing, setMissing] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const done = () => {
    if (!name.trim()) { setMissing("חסר שם, למשל ״סבתא״."); input.current?.focus(); }
    else if (!where) setMissing("חסר מקום. מקלידים כתובת ובוחרים מהרשימה.");
    else onSave(name.trim(), where);
  };
  return <div className="placeform" role="group" aria-label={label ? `שינוי: ${label}` : "מקום חדש"}>
    <div className="field"><label><span>שם</span>
      <input ref={input} type="text" autoFocus autoComplete="off" enterKeyHint={fixed ? "done" : "next"} maxLength={LONGEST} placeholder="סבתא, חדר כושר, הגן…" value={name}
        onChange={(e) => { setName(e.target.value); setMissing(""); }} onKeyDown={(e) => { if (e.key === "Enter" && where) done(); if (e.key === "Escape") onCancel(); }} /></label></div>
    {!fixed && <SearchField label="איפה" value={where} placeholder="כתובת, מקום או תחנה" near={near} onPick={(p) => { setWhere(p); setMissing(""); }} />}
    {missing && <p className="note" role="alert">{missing}</p>}
    <div className="pins"><button className="plain" onClick={done}>שמירת המקום</button><button className="plain" onClick={onCancel}>ביטול</button></div>
  </div>;
}
