"use client";
import { useEffect, useState } from "react";

type Check = { name: string; ok: boolean; warn?: boolean; detail: string; ms: number };

export default function Status() {
  const [data, setData] = useState<{ contactSet: boolean; checks: Check[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const run = () => {
    setData(null); setFailed(false);
    fetch("/api/health").then((r) => (r.ok ? r.json() : Promise.reject())).then(setData).catch(() => setFailed(true));
  };
  useEffect(run, []);
  return (
    <div className="status">
      <a href="/">חזרה למפה</a>
      <h1>בדיקת מערכת</h1>
      <p>כל שורה בודקת מקור מידע אמיתי.</p>
      {!data && !failed && <p>בודקים…</p>}
      {failed && <p className="off">הבדיקה עצמה נכשלה. פרטים ביומן השרת.</p>}
      <ul>{data?.checks.map((c) => <li key={c.name}><strong className={!c.ok ? "off" : c.warn ? "warn" : "live"}>{!c.ok ? "תקלה" : c.warn ? "לבדיקה" : "תקין"}</strong><div>{c.name}<small>{c.detail} · {(c.ms / 1000).toFixed(1)} שנ׳</small></div></li>)}</ul>
      {data && !data.contactSet && <p className="off">חסר משתנה הסביבה CONTACT. Transitous דורשים פרטי קשר.</p>}
      <button className="primary" onClick={run} disabled={!data && !failed}>בדיקה חוזרת</button>
    </div>
  );
}
