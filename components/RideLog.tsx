"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Badge from "@/components/Badge";
import { KibiSays } from "@/components/Kibi";
import { clock, kind, kindName, shekels } from "@/lib/client";
import { collapseThen, Odometer, restoreAt, toast } from "@/components/ux";
import { byMonth, parseRides, toCsv, type Ride } from "@/lib/rides";

const KEY = "kibi:rides:v1";
const read = () => { try { return parseRides(localStorage.getItem(KEY)); } catch { return []; } };

/** The rides on this phone. `change` says whether they could be saved. */
export function useRides() {
  const [rides, setRides] = useState<Ride[]>([]);
  useEffect(() => {
    const load = () => setRides(read());
    load();
    window.addEventListener("storage", load);   // changed in another tab
    return () => window.removeEventListener("storage", load);
  }, []);
  const change = useCallback((how: (old: Ride[]) => Ride[]) => {
    const next = how(read());
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; }
    setRides(next);
    return true;
  }, []);
  return [rides, change] as const;
}

const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString("he-IL", { month: "long", year: "numeric", timeZone: "Asia/Jerusalem" });
const dayName = (iso: string) => new Date(iso).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric", timeZone: "Asia/Jerusalem" });

export default function RideLog({ rides, change }: { rides: Ride[]; change: (how: (old: Ride[]) => Ride[]) => boolean }) {
  const [said, setSaid] = useState("");
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (asking) keep.current?.focus(); }, [asking]);
  const title = () => document.querySelector<HTMLElement>(".sheet h1")?.focus({ preventScroll: true });
  const remove = (r: Ride, button: HTMLElement) => {
    const at = rides.findIndex((x) => x.id === r.id);
    title();
    void collapseThen(button.closest("li"), () => {
      if (!change((old) => old.filter((x) => x.id !== r.id))) { toast("לא הצלחנו למחוק"); return; }
      toast("הנסיעה נמחקה", { action: "ביטול", onAction: () => { if (!change((old) => restoreAt(old, r, at, (a, b) => a.id === b.id))) toast("לא הצלחנו לשחזר"); } });
    });
  };

  async function download() {
    const file = new File([toCsv(rides, (m) => kindName[kind(m)])], "kibi-rides.csv", { type: "text/csv" });
    try {
      // An installed app on an iPhone cannot download, but it can share a file.
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      const url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setSaid("הקובץ ירד");
    } catch (e) { if ((e as Error).name !== "AbortError") setSaid("לא הצלחנו לייצא את היומן"); }
  }

  return <>
    {rides.length === 0 && <KibiSays mood="asleep" say="עוד לא נסענו.">היומן ריק. מתכננים נסיעה, פותחים מסלול ולוחצים על ״הוספה ליומן״.</KibiSays>}
    {byMonth(rides).map((m) => <section key={m.key} aria-label={monthName(m.key)}>
      <div className="titlerow month"><h2>{monthName(m.key)}</h2><strong><Odometer value={shekels(m.total).split("\u00a0")[0]} />{"\u00a0₪"}</strong></div>
      <small>{m.rides.length === 1 ? "נסיעה אחת" : `${m.rides.length} נסיעות`}{m.unpriced > 0 && `, ${m.unpriced === m.rides.length ? "בלי מחיר ידוע" : m.unpriced === 1 ? "אחת מהן בלי מחיר ידוע" : `${m.unpriced} מהן בלי מחיר ידוע`}`}</small>
      <ul className="rows">{m.rides.map((r) => <li key={r.id} className="ridelog">
        <div className="to"><strong>{r.from} ← {r.to}</strong><small>{dayName(r.start)}, {clock(r.start)} · {r.price === null ? "אין מחיר" : shekels(r.price)}</small>
          <span className="legs">{r.lines.map((l, i) => <Badge key={i} mode={l.mode} line={l.line} />)}</span></div>
        <button className="plain off" aria-label={`מחיקה: ${r.from} אל ${r.to}, ${dayName(r.start)} ${clock(r.start)}`} onClick={(e) => remove(r, e.currentTarget)}>מחיקה</button>
      </li>)}</ul>
    </section>)}
    {rides.length > 0 && <>
      <p className="hint">המחירים משוערים, בתעריף רגיל. מעבר חינם מחושב רק בתוך מסלול אחד, ולכן הסכום יכול להיות גבוה ממה ששילמתם.</p>
      <button className="secondary" onClick={download}>ייצוא לקובץ</button>
      {asking
        ? <div className="ask" role="group" aria-label="מחיקת כל היומן"><p>למחוק את כל היומן? אי אפשר לשחזר אותו.</p>
          <button ref={keep} className="secondary" onClick={() => { setAsking(false); title(); }}>ביטול</button>
          <button className="secondary off" onClick={() => { setSaid(change(() => []) ? "היומן נמחק" : "לא הצלחנו למחוק"); setAsking(false); title(); }}>מחיקת הכול</button></div>
        : <button className="plain off page" onClick={() => setAsking(true)}>מחיקת כל היומן</button>}
    </>}
    <p className="shared" role="status">{said}</p>
    <p className="hint">היומן שמור רק בטלפון הזה, ונמחק אם מוחקים את נתוני האתר.</p>
  </>;
}
