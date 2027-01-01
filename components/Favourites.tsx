"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Badge from "@/components/Badge";
import Cube from "@/components/Cube";
import PlaceForm from "@/components/PlaceForm";
import Ruler from "@/components/Ruler";
import SearchField from "@/components/SearchField";
import { api, clock, lineKey, minutesUntil, newPlace, passed, source, useEstimates, withEstimates, type FavLine, type Save, type Saved } from "@/lib/client";
import { collapseThen, reflow } from "@/components/ux";
import { removeLine, removePlace, removeStop } from "@/lib/undo";
import type { Departure, Place, Stop } from "@/lib/types";

function Line({ line, board }: { line: FavLine; board: Departure[] | "failed" | undefined }) {
  const next = Array.isArray(board) ? board.filter((d) => lineKey(d) === lineKey(line) && !passed(d) && minutesUntil(d.time) >= -1).slice(0, 2) : [];
  const text = board === undefined ? "טוענים…" : board === "failed" ? "אין זמנים כרגע" : next.length ? "" : "אין יציאה קרובה";
  return (
    <span className="favline"><Badge mode={line.mode} line={line.line} /><span className="to">{line.headsign}</span>
      <span className="time">{text}{next.length > 0 && <span className="cubes">{next.map((d) => d.cancelled ? <span key={d.id}>{clock(d.time)} <span className="off">בוטל</span></span> : <Cube key={d.id} departure={d} />)}</span>}{next.length > 0 && <small className={next[0].realTime ? "live" : ""}>{next[0].estimate ? "הערכה" : source(next[0])}</small>}</span>
    </span>
  );
}

/** Lines shown in full for one stop, so that the search button stays on the screen. */
const MOST = 3;
/** Squares for a stop without chosen lines: as many as fit in one row. */
const NEXT = 4;

/** The rider's stops, with the next times. The first one stands above the search button (`children`), the others below it. */
export function FavouriteStops({ saved, onOpen, children }: { saved: Saved; onOpen: (s: Stop) => void; children: React.ReactNode }) {
  const [boards, setBoards] = useState<Record<string, Departure[] | "failed">>({});
  const ids = saved.stops.filter((s, i) => i === 0 || saved.lines.some((l) => l.stopId === s.id)).map((s) => s.id).join("\n");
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
  const estimates = useEstimates(ids);
  const card = (s: Stop) => {
    const lines = saved.lines.filter((l) => l.stopId === s.id), found = boards[s.id], board = Array.isArray(found) ? withEstimates(found, estimates[s.id]) : found;
    // With chosen lines only those, otherwise everything that leaves from the stop.
    const shown = Array.isArray(board) ? board.filter((d) => !lines.length || lines.some((l) => lineKey(l) === lineKey(d))) : [];
    return <li key={s.id} className="card"><button onClick={() => onOpen(s)}>
      <span className="stopname"><strong>{s.name}</strong>{s.code && <small>תחנה {s.code}</small>}</span>
      {ids.split("\n").includes(s.id) && (Array.isArray(board) ? <Ruler departures={shown} /> : board === "failed" ? !lines.length && <span className="note">אין זמנים כרגע</span> : <span className="ruler ux-skel" aria-hidden />)}
      {!lines.length && <span className="next">{shown.filter((d) => !d.cancelled && !passed(d) && minutesUntil(d.time) >= -1).slice(0, NEXT).map((d) => <span key={d.id}><Badge mode={d.mode} line={d.line} /><Cube departure={d} /></span>)}</span>}
      {lines.slice(0, MOST).map((l) => <Line key={lineKey(l)} line={l} board={board} />)}
      {lines.length > MOST && <small>ועוד {lines.length - MOST === 1 ? "קו אחד" : `${lines.length - MOST} קווים`}</small>}
    </button></li>;
  };
  return <>
    {saved.stops.length > 0 && <ul className="favs">{card(saved.stops[0])}</ul>}
    {children}
    {saved.stops.length > 1 && <ul className="favs">{saved.stops.slice(1).map(card)}</ul>}
  </>;
}

export function EditFavourites({ saved, save, near, adding }: { saved: Saved; save: Save; near: { lat: number; lon: number }; adding: boolean }) {
  /** The place whose form is open: its id, or "new". */
  const [form, setForm] = useState<string | null>(adding ? "new" : null);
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
  const close = () => { setForm(null); document.querySelector<HTMLElement>(".sheet h1")?.focus({ preventScroll: true }); };
  return <>
    <SearchField label="הבית" value={saved.home ?? null} placeholder="כתובת, מקום או תחנה" near={near} onPick={place("home")} />
    <SearchField label="העבודה" value={saved.work ?? null} placeholder="כתובת, מקום או תחנה" near={near} onPick={place("work")} />
    <h2>המקומות שלי</h2>
    <ul className="rows myplaces">{saved.places.map((p) => <li key={p.id}>{form === p.id
      ? <PlaceForm label={p.label} place={p.place} near={near} onCancel={close} onSave={(label, place) => { save((old) => ({ places: old.places.map((x) => (x.id === p.id ? { ...x, label, place } : x)) })); close(); }} />
      : <div className="editrow"><span className="to"><strong>{p.label}</strong><small>{p.place.name}</small></span>
        <button className="plain" aria-label={`שינוי: ${p.label}`} onClick={() => setForm(p.id)}>שינוי</button>
        <button className="plain off" aria-label={`הסרה: ${p.label}`} onClick={(e) => fold(e.currentTarget, "li", () => removePlace(saved, save, p))}>הסרה</button></div>}</li>)}</ul>
    {form === "new" ? <PlaceForm near={near} onCancel={close} onSave={(label, place) => { save((old) => ({ places: [...old.places, newPlace(label, place)] })); close(); }} />
      : <button className="plain" onClick={() => setForm("new")}>+ הוספת מקום</button>}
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
