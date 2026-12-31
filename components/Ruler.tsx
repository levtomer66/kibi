import { clock, kind, kindName, minutesUntil } from "@/lib/client";
import { inRows, RULER as SPAN } from "@/lib/timeline";
import type { Departure } from "@/lib/types";

const MOST = 3;
/** Minute 0 is a little inside the edge, so that half a badge fits. */
const place = (m: number) => `${7 + (m / SPAN) * 86}%`;

/** The next half hour at a stop, drawn to scale. A full badge is real time, an outlined one is the timetable. */
export default function Ruler({ departures }: { departures: Departure[] }) {
  const soon = departures.filter((d) => !d.cancelled).map((d) => ({ d, m: Math.max(0, minutesUntil(d.time)), real: minutesUntil(d.time) }))
    .filter((x) => x.real >= -1 && x.m <= SPAN).sort((a, b) => a.m - b.m);
  if (!soon.length) return <span className="note">אין יציאות בחצי השעה הקרובה.</span>;
  const name = (d: Departure) => d.line || kindName[kind(d.mode)];
  // Badges grow with the rider's text size, so they need more of the scale then.
  const text = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  const rows = inRows(soon.map(({ d, m }) => ({ at: m, width: (2.6 + name(d).length * 0.95) * text })), MOST);
  const used = Math.max(...rows) + 1, hidden = rows.filter((r) => r < 0).length;
  return <>
    <span className="sr">{soon.map(({ d, m }) => `${kindName[kind(d.mode)]}${d.line && ` ${d.line}`} ${m ? `בעוד ${m} דקות` : "עכשיו"}, ${d.realTime ? "זמן אמת" : `לפי הלוח ${clock(d.time)}`}`).join(". ")}</span>
    <span className="ruler" aria-hidden style={{ "--rows": used } as React.CSSProperties}>
      {soon.map(({ d, m }, i) => rows[i] >= 0 && <b key={d.id} className={`${kind(d.mode)} ${d.realTime ? "now" : ""}`} style={{ insetInlineStart: place(m), "--row": rows[i] } as React.CSSProperties}>{name(d)}</b>)}
      {[0, 10, 20, 30].map((m) => <i key={m} style={{ insetInlineStart: place(m) }}>{m === 0 ? "עכשיו" : m === 10 ? "10 דק׳" : m}</i>)}
    </span>
    <small className="key">{soon.some((x) => x.d.realTime) ? "מלא: זמן אמת. מסגרת: לפי הלוח." : "לפי הלוח."}{hidden > 0 && ` ועוד ${hidden}.`}</small>
  </>;
}
