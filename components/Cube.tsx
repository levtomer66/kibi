import { kind, wait, waitShort } from "@/lib/client";
import { otherDay } from "@/lib/days";
import type { Departure } from "@/lib/types";

/** The minutes to wait in a square. Full is real time, dashed is an estimate, outlined is the timetable, as on the ruler. */
export default function Cube({ departure: d }: { departure: Departure }) {
  const { text, minutes } = waitShort(d), day = minutes ? "" : otherDay(d.time);
  return <span className={`cube ${kind(d.mode)} ${d.realTime ? "now" : d.estimate ? "guess" : ""}`}>
    <span className="sr">{wait(d)}</span>
    <b aria-hidden className={minutes && text.length < 3 ? "" : "long"}>{text}</b>{minutes && <small aria-hidden>דק׳</small>}{day && <small>{day}</small>}
  </span>;
}
