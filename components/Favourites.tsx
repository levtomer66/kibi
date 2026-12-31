"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Badge from "@/components/Badge";
import SearchField from "@/components/SearchField";
import { api, clock, lineKey, minutesUntil, type FavLine, type Save, type Saved } from "@/lib/client";
import { collapseThen, reflow } from "@/components/ux";
import { removeLine, removeStop } from "@/lib/undo";
import type { Departure, Place, Stop } from "@/lib/types";

const when = (d: Departure) => {
  const m = minutesUntil(d.time);
  if (d.cancelled) return `${clock(d.time)} בוטל`;
  return m <= 0 ? "עכשיו" : m < 60 ? `${m} דק׳` : clock(d.time);
};

function Line({ line, board }: { line: FavLine; board: Departure[] | "failed" | undefined }) {
  const next = Array.isArray(board) ? board.filter((d) => lineKey(d) === lineKey(line) && minutesUntil(d.time) >= -1).slice(0, 2) : [];
  const text = board === undefined ? "טוענים…" : board === "failed" ? "אין זמנים כרגע" : next.length ? next.map(when).join(", ") : "אין יציאה קרובה";
  return (
    <span className="favline"><Badge mode={line.mode} line={line.line} /><span className="to">{line.headsign}</span>
      <span className="time">{text}{next.length > 0 && <small className={next[0].realTime ? "live" : ""}>{next[0].realTime ? "זמן אמת" : "לפי הלוח"}</small>}</span>
    </span>
  );
}

/** The rider's stops, each with the next times of the lines they chose there. */
export function FavouriteStops({ saved, onOpen }: { saved: Saved; onOpen: (s: Stop) => void }) {
  const [boards, setBoards] = useState<Record<string, Departure[] | "failed">>({});
  const ids = saved.stops.filter((s) => saved.lines.some((l) => l.stopId === s.id)).map((s) => s.id).join("\n");
  useEffect(() => {
    if (!ids) return;
    const c = new AbortController();
    const load = () => {
      if (document.hidden) return;
      for (const id of ids.split("\n")) api<Departure[]>("departures", { stop: id }, c.signal)
        .then((b) => setBoards((old) => ({ ...old, [id]: b })))
        .catch(() => { if (!c.signal.aborted) setBoards((old) => ({ ...old, [id]: "failed" })); });
    };
    load();
    const t = setInterval(load, 30000);
    document.addEventListener("visibilitychange", load); window.addEventListener("online", load);
    return () => { c.abort(); clearInterval(t); document.removeEventListener("visibilitychange", load); window.removeEventListener("online", load); };
  }, [ids]);
  return (
    <ul className="rows favs">{saved.stops.map((s) => <li key={s.id}><button onClick={() => onOpen(s)}>
      <strong>{s.name}</strong>{s.code && <small>תחנה {s.code}</small>}
      {saved.lines.filter((l) => l.stopId === s.id).map((l) => <Line key={lineKey(l)} line={l} board={boards[s.id]} />)}
    </button></li>)}</ul>
  );
}

export function EditFavourites({ saved, save, near }: { saved: Saved; save: Save; near: { lat: number; lon: number } }) {
  const [said, setSaid] = useState("");
  const list = useRef<HTMLUListElement>(null);
  /** Folds the row away first. The button goes with it, so the focus moves to the title. */
  const fold = (button: HTMLElement, row: string, done: () => void) => {
    document.querySelector<HTMLElement>(".sheet h1")?.focus({ preventScroll: true });
    void collapseThen(button.closest(row), done);
  };
  const move = (i: number, by: -1 | 1) => {
    const stops = [...saved.stops], [s] = stops.splice(i, 1), to = i + by;
    stops.splice(to, 0, s);
    reflow(list.current, () => flushSync(() => save({ stops }))); setSaid(`${s.name}, מקום ${to + 1} מתוך ${stops.length}`);
    // Moving a row takes the focus off its button. At the end of the list that button is off, so use the other one.
    const edge = by < 0 ? to === 0 : to === stops.length - 1, name = (by < 0) !== edge ? "up" : "down";
    requestAnimationFrame(() => document.getElementById(`${name}-${s.id}`)?.focus());
  };
  const place = (key: "home" | "work") => (p: Place | null) => save({ [key]: p ?? undefined });
  return <>
    <SearchField label="הבית" value={saved.home ?? null} placeholder="כתובת, מקום או תחנה" near={near} onPick={place("home")} />
    <SearchField label="העבודה" value={saved.work ?? null} placeholder="כתובת, מקום או תחנה" near={near} onPick={place("work")} />
    <h2>התחנות שלי</h2>
    {saved.stops.length === 0 && <p className="hint">עוד לא שמרתם תחנות. פותחים תחנה ולוחצים על ״שמירה״.</p>}
    <ul className="rows editing" ref={list}>{saved.stops.map((s, i) => <li key={s.id}>
      <div className="editrow"><span className="to"><strong>{s.name}</strong>{s.code && <small>תחנה {s.code}</small>}</span>
        <button className="plain" id={`up-${s.id}`} disabled={i === 0} aria-label={`העברת ${s.name} למעלה`} onClick={() => move(i, -1)}>▲</button>
        <button className="plain" id={`down-${s.id}`} disabled={i === saved.stops.length - 1} aria-label={`העברת ${s.name} למטה`} onClick={() => move(i, 1)}>▼</button>
        <button className="plain off" aria-label={`הסרה: ${s.name}`} onClick={(e) => fold(e.currentTarget, "li", () => removeStop(saved, save, s))}>הסרה</button></div>
      {saved.lines.filter((l) => l.stopId === s.id).map((l) => <div className="editrow" key={lineKey(l)}><Badge mode={l.mode} line={l.line} /><span className="to">{l.headsign}</span>
        <button className="plain off" aria-label={`הסרה: ${l.line && `קו ${l.line} `}לכיוון ${l.headsign}, מהתחנה ${s.name}`} onClick={(e) => fold(e.currentTarget, ".editrow", () => removeLine(saved, save, l))}>הסרה</button></div>)}
    </li>)}</ul>
    <p className="sr" role="status">{said}</p>
  </>;
}
