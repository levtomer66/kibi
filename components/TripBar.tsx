import { clock, kind, kindName } from "@/lib/client";
import { percent, type Axis } from "@/lib/timeline";
import type { Trip } from "@/lib/types";

export function AxisTimes({ axis }: { axis: Axis }) {
  return <div className="axis" aria-hidden>{axis.ticks.map((t) => <span key={t} style={{ insetInlineStart: `${percent(axis, t)}%` }}>{clock(new Date(t).toISOString())}</span>)}</div>;
}

/** The trip drawn on the scale that all trips share. Dots are walking, a gap is waiting. */
export default function TripBar({ trip, axis }: { trip: Trip; axis: Axis }) {
  return <span className="track" aria-hidden>
    {axis.ticks.map((t) => <u key={t} style={{ insetInlineStart: `${percent(axis, t)}%` }} />)}
    {trip.legs.map((l, i) => {
      const from = percent(axis, Date.parse(l.start)), width = percent(axis, Date.parse(l.end)) - from, k = kind(l.mode), name = l.line || kindName[k];
      // About 2.9 px for each percent, and 9 px for each letter. A name that is cut in half helps nobody.
      return <span key={i} className={k} style={{ insetInlineStart: `${from}%`, width: `${width}%` }}>{k !== "walk" && width * 2.9 > name.length * 9 + 4 ? name : ""}</span>;
    })}
  </span>;
}
