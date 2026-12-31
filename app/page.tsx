"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Pay from "@/components/Pay";
import SearchField from "@/components/SearchField";
import { ago, api, clock, duration, kind, kindName, minutesUntil, typicalAge, useSaved } from "@/lib/client";
import type { Box } from "@/lib/http";
import type { Departure, Place, Stop, Trip, Vehicle } from "@/lib/types";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });
type View = "home" | "stop" | "plan" | "trip";
type When = "now" | "depart" | "arrive";
const HERE = "המיקום שלי";

function Badge({ mode, line }: { mode: string; line: string }) {
  const k = kind(mode);
  return <span className={`badge ${k}`} dir="auto">{k === "walk" ? "הליכה" : line || kindName[k]}</span>;
}

/** datetime-local has no time zone, so the phone's own is used. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function Page() {
  const [saved, save] = useSaved();
  const [view, setView] = useState<View>("home");
  const [me, setMe] = useState<{ lat: number; lon: number } | null>(null);
  const [noLocation, setNoLocation] = useState(false);
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom: number } | null>(null);
  const [area, setArea] = useState<{ box: Box; zoom: number; center: { lat: number; lon: number } } | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bus, setBus] = useState<Vehicle | null>(null);
  const [notice, setNotice] = useState<{ stops?: boolean; live?: boolean }>({});
  const [stop, setStop] = useState<Stop | null>(null);
  const [board, setBoard] = useState<Departure[] | null>(null);
  const [boardFailed, setBoardFailed] = useState(false);
  const [line, setLine] = useState<{ ref: string; name: string } | null>(null);
  const [from, setFrom] = useState<Place | null>(null);
  const [to, setTo] = useState<Place | null>(null);
  const [when, setWhen] = useState<When>("now");
  const [at, setAt] = useState("");
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [planning, setPlanning] = useState<"idle" | "busy" | "failed">("idle");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [paying, setPaying] = useState(false);
  const [, tick] = useState(0);
  const planRun = useRef(0);

  const locate = useCallback((move: boolean) => {
    if (!navigator.geolocation) { setNoLocation(true); return; }
    navigator.geolocation.getCurrentPosition((p) => {
      const here = { lat: p.coords.latitude, lon: p.coords.longitude };
      setMe(here); setNoLocation(false);
      if (move) setFocus({ ...here, zoom: 15.5 });
    }, () => setNoLocation(true), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
  }, []);
  useEffect(() => { locate(true); }, [locate]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(t); }, []);

  const onMove = useCallback((box: Box, zoom: number, center: { lat: number; lon: number }) => setArea({ box, zoom, center }), []);
  // Below this zoom the area holds too many stops and buses to be readable.
  const near = !!area && area.zoom >= 13.5 && area.box.north - area.box.south < 0.1 && area.box.east - area.box.west < 0.1;
  // Rounded so that small map moves do not cause a new request.
  const boxKey = near ? [Math.floor(area!.box.south * 100), Math.floor(area!.box.west * 100), Math.ceil(area!.box.north * 100), Math.ceil(area!.box.east * 100)].join() : "";
  const boxParams = (key: string) => { const [s, w, n, e] = key.split(",").map((x) => Number(x) / 100); return { south: s, west: w, north: n, east: e }; };

  useEffect(() => {
    if (!boxKey) { setStops([]); return; }
    const c = new AbortController();
    api<Stop[]>("stops", boxParams(boxKey), c.signal).then((s) => { setStops(s); setNotice((n) => ({ ...n, stops: false })); })
      .catch(() => { if (!c.signal.aborted) setNotice((n) => ({ ...n, stops: true })); });
    return () => c.abort();
  }, [boxKey]);

  // Live buses: one line if the rider chose one, otherwise everything in view.
  const liveKey = line ? `line:${line.ref}` : view === "trip" ? "" : boxKey;
  useEffect(() => {
    setVehicles([]); setBus(null);
    if (!liveKey) return;
    const c = new AbortController();
    const load = async () => {
      if (document.hidden) return;
      try {
        const params: Record<string, string | number> = liveKey.startsWith("line:") ? { line: liveKey.slice(5) } : boxParams(liveKey);
        const v = await api<Vehicle[]>("vehicles", params, c.signal);
        setVehicles(v); setBus((b) => (b ? v.find((x) => x.id === b.id) ?? null : null)); setNotice((n) => ({ ...n, live: false }));
      } catch { if (!c.signal.aborted) setNotice((n) => ({ ...n, live: true })); }
    };
    load();
    const t = setInterval(load, 30000);
    document.addEventListener("visibilitychange", load);
    return () => { c.abort(); clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, [liveKey]);

  const stopId = view === "stop" ? stop?.id : undefined;
  useEffect(() => {
    if (!stopId) return;
    setBoard(null); setBoardFailed(false);
    const c = new AbortController();
    const load = async () => {
      if (document.hidden) return;
      try { setBoard(await api<Departure[]>("departures", { stop: stopId }, c.signal)); setBoardFailed(false); }
      catch { if (!c.signal.aborted) setBoardFailed(true); }
    };
    load();
    const t = setInterval(load, 30000);
    return () => { c.abort(); clearInterval(t); };
  }, [stopId]);

  const openStop = useCallback((s: Stop) => {
    setStop(s); setLine(null); setBus(null); setTrip(null); setView("stop"); setFocus({ lat: s.lat, lon: s.lon, zoom: 16 });
  }, []);
  const goHome = () => { setView("home"); setStop(null); setLine(null); setTrip(null); setTrips(null); setPlanning("idle"); planRun.current++; };
  const planTo = (p: Place | null) => { setLine(null); setStop(null); setTo(p); setTrips(null); setPlanning("idle"); setView("plan"); };
  const edit = (change: () => void) => { change(); setTrips(null); setPlanning("idle"); planRun.current++; };

  const start = from ?? (me ? { ...me, name: HERE } : null);
  async function search() {
    if (!start || !to) return;
    const run = ++planRun.current;
    setPlanning("busy"); setTrips(null);
    const p = (x: { lat: number; lon: number }) => `${x.lat.toFixed(5)},${x.lon.toFixed(5)}`;
    const params: Record<string, string> = { from: p(start), to: p(to) };
    if (when !== "now" && at) { params.time = new Date(at).toISOString(); if (when === "arrive") params.arriveBy = "1"; }
    try {
      const found = await api<Trip[]>("plan", params);
      if (run === planRun.current) { setTrips(found); setPlanning("idle"); }
    } catch { if (run === planRun.current) setPlanning("failed"); }
  }

  const age = typicalAge(vehicles.map((v) => v.recordedAt));
  const isSaved = !!stop && saved.stops.some((s) => s.id === stop.id);
  const searchNear = me ?? area?.center ?? { lat: 32.07, lon: 34.78 };
  const pinned = (key: "home" | "work", label: string) => (
    <button className="chip" onClick={() => planTo(saved[key] ?? null)} disabled={!saved[key]}>
      <strong>{label}</strong><small>{saved[key]?.name ?? "עוד לא נשמר"}</small>
    </button>
  );

  return (
    <main>
      <MapView focus={focus} me={me} stops={view === "trip" ? [] : stops} stop={stop} vehicles={vehicles} trip={view === "trip" ? trip : null} fitLine={view === "stop" && line ? line.ref : null}
        onMove={onMove} onStop={openStop} onVehicle={setBus} />

      <div className="tools">
        <button onClick={() => { if (me) setFocus({ ...me, zoom: 15.5 }); locate(!me); }} aria-label="למיקום שלי">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="6" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
        </button>
        <button className="pay" onClick={() => setPaying(true)}>תשלום</button>
      </div>
      <div className="credit" dir="ltr"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a> · <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a></div>
      <div className="notices" role="status">
        {notice.live && <p>מיקומי האוטובוסים לא זמינים כרגע</p>}
        {!notice.live && age !== null && age >= 2 && <p>האוטובוסים מוצגים במיקום מלפני כ־{age} דק׳</p>}
        {notice.stops && <p>לא הצלחנו לטעון תחנות</p>}
        {area && !near && view === "home" && <p>מתקרבים במפה כדי לראות תחנות ואוטובוסים</p>}
      </div>

      <section className={`sheet ${view}`}>
        {bus && (
          <div className="buscard">
            <Badge mode={bus.mode} line={bus.line} />
            <div><strong>{bus.destination ? `לכיוון ${bus.destination}` : kindName[kind(bus.mode)]}</strong>
              <small>{[bus.agency, `המיקום עודכן ${ago(bus.recordedAt)}`].filter(Boolean).join(" · ")}</small></div>
            <button className="plain" aria-label="סגירת פרטי האוטובוס" onClick={() => setBus(null)}>✕</button>
          </div>
        )}

        {view === "home" && <>
          <button className="where" onClick={() => planTo(null)}>לאן נוסעים?</button>
          <div className="chips">{pinned("home", "הבית")}{pinned("work", "העבודה")}</div>
          {saved.stops.length > 0 && <><h2>התחנות שלי</h2>
            <ul className="rows">{saved.stops.map((s) => <li key={s.id}><button onClick={() => openStop(s)}><strong>{s.name}</strong>{s.code && <small>תחנה {s.code}</small>}</button></li>)}</ul></>}
          {saved.stops.length === 0 && <p className="hint">נגיעה בתחנה במפה מציגה את האוטובוסים הקרובים. אפשר לשמור תחנות שחוזרים אליהן.</p>}
          <footer>
            מסלולים: <a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Transitous</a> · מיקומים: <a href="https://open-bus.hasadna.org.il/" target="_blank" rel="noreferrer">דאטאבוס, הסדנא לידע ציבורי</a> · מפה: <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>, <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">OpenMapTiles</a> · נתוני משרד התחבורה · <a href="/status">בדיקת מערכת</a>
            {process.env.NEXT_PUBLIC_SOURCE_URL && <> · <a href={process.env.NEXT_PUBLIC_SOURCE_URL} target="_blank" rel="noreferrer">קוד המקור</a></>}
          </footer>
        </>}

        {view === "stop" && stop && <>
          <header><button className="plain" onClick={goHome}>חזרה</button>
            <div><h1>{stop.name}</h1>{stop.code && <small>תחנה {stop.code}</small>}</div>
            <button className="plain" aria-pressed={isSaved} onClick={() => save({ stops: isSaved ? saved.stops.filter((s) => s.id !== stop.id) : [...saved.stops, stop] })}>{isSaved ? "★ שמורה" : "☆ שמירה"}</button>
          </header>
          {line && <button className="filter" onClick={() => setLine(null)}>במפה: רק {line.name ? `קו ${line.name}` : "הרכבת שבחרתם"} ({vehicles.length}) ✕</button>}
          {boardFailed && <p className="note">{board ? "לא הצלחנו לעדכן. מוצגים הזמנים האחרונים שהתקבלו." : "זמני התחנה לא זמינים כרגע. מנסים שוב כל חצי דקה."}</p>}
          {!board && !boardFailed && <p className="note">טוענים זמנים…</p>}
          {board?.length === 0 && <p className="note">אין יציאות קרובות מהתחנה הזאת.</p>}
          <ul className="rows board">{board?.filter((d) => minutesUntil(d.time) >= -1).map((d) => {
            const m = minutesUntil(d.time);
            return <li key={d.id}><button disabled={!d.lineRef} className={line?.ref === d.lineRef && line ? "on" : ""} onClick={() => d.lineRef && setLine({ ref: d.lineRef, name: d.line })}>
              <Badge mode={d.mode} line={d.line} />
              <span className="to"><strong>{d.headsign}</strong><small>{d.agency}</small></span>
              <span className="time">{d.cancelled ? <strong className="off">בוטל</strong> : <><strong>{m <= 0 ? "עכשיו" : m < 60 ? `${m} דק׳` : clock(d.time)}</strong>
                <small className={d.realTime ? "live" : ""}>{d.realTime ? "זמן אמת" : `לפי הלוח ${clock(d.time)}`}</small></>}</span>
            </button></li>;
          })}</ul>
          {!!board?.length && <p className="hint">נגיעה בקו מציגה איפה היו האוטובוסים שלו לפני כמה דקות.</p>}
        </>}

        {view === "plan" && <>
          <header><button className="plain" onClick={goHome}>חזרה</button><div><h1>תכנון נסיעה</h1></div><span /></header>
          <SearchField label="מאיפה" value={from} placeholder={me ? HERE : "כתובת, מקום או תחנה"} near={searchNear} onPick={(p) => edit(() => setFrom(p))} />
          <SearchField label="לאן" value={to} placeholder="כתובת, מקום או תחנה" near={searchNear} autoFocus={!to} onPick={(p) => edit(() => setTo(p))} />
          {to && <div className="pins">
            <button className="plain" onClick={() => save({ home: to })}>{saved.home?.name === to.name ? "✓ נשמר כבית" : "שמירה כבית"}</button>
            <button className="plain" onClick={() => save({ work: to })}>{saved.work?.name === to.name ? "✓ נשמר כעבודה" : "שמירה כעבודה"}</button>
          </div>}
          <div className="when" role="group" aria-label="זמן הנסיעה">
            {([["now", "עכשיו"], ["depart", "יציאה ב…"], ["arrive", "הגעה עד…"]] as const).map(([k, t]) =>
              <button key={k} aria-pressed={when === k} onClick={() => edit(() => { setWhen(k); if (k !== "now" && !at) setAt(localInput(new Date(Date.now() + 36e5))); })}>{t}</button>)}
          </div>
          {when !== "now" && <input className="at" type="datetime-local" aria-label="תאריך ושעה" value={at} onChange={(e) => edit(() => setAt(e.target.value))} />}
          {!start && noLocation && <p className="note">אין גישה למיקום, אז צריך לבחור נקודת מוצא.</p>}
          {!trips && <button className="primary" disabled={!start || !to || planning === "busy"} onClick={search}>{planning === "busy" ? "מחפשים מסלולים…" : "הצגת מסלולים"}</button>}
          {planning === "failed" && <p className="note">תכנון הנסיעה לא זמין כרגע. כדאי לנסות שוב בעוד רגע.</p>}
          {trips?.length === 0 && <p className="note">לא מצאנו מסלול. אפשר לנסות שעה אחרת או נקודה קרובה.</p>}
          <ul className="rows trips">{trips?.map((t) => <li key={t.id}><button onClick={() => { setTrip(t); setLine(null); setView("trip"); }}>
            <span className="line1"><strong>{duration(t.minutes)}</strong><span>{clock(t.start)} – {clock(t.end)}</span></span>
            <span className="legs">{t.legs.map((l, i) => l.mode === "WALK" ? <span key={i} className="walkbit">{l.minutes} דק׳ הליכה</span> : <Badge key={i} mode={l.mode} line={l.line} />)}</span>
            <small>{t.legs.every((l) => l.mode === "WALK") ? "כל הדרך ברגל" : t.transfers === 0 ? "בלי החלפות" : t.transfers === 1 ? "החלפה אחת" : `${t.transfers} החלפות`}</small>
          </button></li>)}</ul>
        </>}

        {view === "trip" && trip && <>
          <header><button className="plain" onClick={() => { setTrip(null); setLine(null); setView("plan"); }}>חזרה</button>
            <div><h1>{duration(trip.minutes)}</h1><small>{clock(trip.start)} – {clock(trip.end)}</small></div><span /></header>
          <ol className="steps">{trip.legs.map((l, i) => {
            const last = i === trip.legs.length - 1;
            return <li key={i} className={kind(l.mode)}>
              <time>{clock(l.start)}</time>
              <div>{l.mode === "WALK"
                ? <><strong>{last ? "הולכים ליעד" : `הולכים אל ${l.to.name}`}</strong><small>{l.minutes} דק׳{l.meters ? ` · ${Math.round(l.meters / 10) * 10} מ׳` : ""}</small></>
                : <><span className="ride"><Badge mode={l.mode} line={l.line} /><strong>{l.headsign && `לכיוון ${l.headsign}`}</strong></span>
                  <small>עולים ב{l.from.name}{l.from.code && ` (${l.from.code})`}</small>
                  <small>יורדים ב{l.to.name} ב־{clock(l.end)}, {l.stops === 1 ? "אחרי תחנה אחת" : `אחרי ${l.stops} תחנות`}</small>
                  {l.cancelled && <small className="off">הנסיעה בוטלה</small>}
                  {l.lineRef && kind(l.mode) === "bus" && <button className="plain" onClick={() => setLine(line?.ref === l.lineRef ? null : { ref: l.lineRef!, name: l.line })}>{line?.ref === l.lineRef ? `הסתרת האוטובוסים (${vehicles.length})` : "איפה האוטובוס?"}</button>}</>}
              </div></li>;
          })}
          <li className="end"><time>{clock(trip.end)}</time><div><strong>הגעתם{to ? ` אל ${to.name}` : ""}</strong></div></li></ol>
        </>}
      </section>
      {paying && <Pay saved={saved} save={save} close={() => setPaying(false)} />}
    </main>
  );
}
