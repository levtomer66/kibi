import assert from "node:assert/strict";
import { test } from "node:test";
import { expected, passes, sameLine } from "@/lib/history";
import type { Past, StopTime } from "@/lib/types";

const at = (time: string) => `2026-12-31T${time}:00Z`, ms = (time: string) => Date.parse(at(time)), clock = (t: number) => new Date(t).toISOString().slice(11, 16);
const stop = { id: "s", lat: 32, lon: 34.8 };
const ride = (start: string, time: string, more: Partial<StopTime> = {}): StopTime => ({ id: start, tripId: `20261231_${start}_x`, line: "5", lineRef: "9", headsign: "", agency: "", mode: "BUS",
  time: at(time), scheduled: at(time), realTime: false, cancelled: false, at: stop, ...more });
const was = (start: string, time: string, lat = 32, vehicle = "a"): Past => ({ lat, lon: 34.8, lineRef: "9", vehicle, recordedAt: at(time), scheduledStart: start });
const keyOf = (p: Past) => `20261231_${p.scheduledStart}_${p.lineRef}`;

test("a pass is the moment a bus was nearest to the stop", () => {
  const a = ride("12:00", "10:10"), found = passes([a], [was("12:00", "10:20", 32.01), was("12:00", "10:17", 32.0002), was("12:00", "10:16", 32.001)], keyOf);
  assert.deepEqual(found.get(sameLine(a)), [{ at: ms("10:17"), late: 7 }]);
});

test("a bus that was not near, that is far off its time or that two vehicles report is left out", () => {
  const rides = [ride("12:00", "10:10"), ride("12:10", "10:20"), ride("12:20", "10:30")];
  const found = passes(rides, [was("12:00", "10:12", 32.01), was("12:10", "11:10"), was("12:20", "10:31"), was("12:20", "10:33", 32, "b")], keyOf);
  assert.equal(found.size, 0);
});

test("the next bus is expected between half the least delay and two minutes over the largest", () => {
  const before = [{ at: ms("10:00"), late: 6 }, { at: ms("09:45"), late: 10 }];
  const e = expected(before, ms("10:30"), ms("10:15"))!;
  assert.deepEqual([clock(e.time), clock(e.latest), clock(e.from)], ["10:33", "10:42", "10:00"]);
  // Early buses do not promise an earlier bus.
  assert.equal(clock(expected([{ at: ms("10:00"), late: -4 }], ms("10:30"), ms("10:15"))!.time), "10:30");
});

test("old passes do not count, only the last four do, and long after its time nothing is said", () => {
  const p = (time: string, late: number) => ({ at: ms(time), late });
  assert.equal(expected([p("08:00", 5)], ms("10:30"), ms("10:15")), null);
  assert.equal(expected(undefined, ms("10:30"), ms("10:15")), null);
  assert.equal(clock(expected([p("10:01", 2), p("10:02", 2), p("10:03", 2), p("10:04", 2), p("10:00", 30)], ms("10:30"), ms("10:15"))!.latest), "10:34");
  assert.equal(clock(expected([p("10:00", 9)], ms("10:13"), ms("10:15"))!.time), "10:17");
  assert.equal(expected([p("10:00", 9)], ms("10:10"), ms("10:15")), null);
});
