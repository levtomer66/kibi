import assert from "node:assert/strict";
import { test } from "node:test";
import { dayName, onShabbat, otherDay, quietUntil } from "@/lib/days";

const FRIDAY = Date.parse("2027-01-01T16:40:00Z");   // 18:40 in Israel

test("a day is named from where the rider is now", () => {
  const names = ["2027-01-01T20:00:00Z", "2027-01-02T15:29:00Z", "2027-01-03T05:00:00Z"].map((t) => dayName(t, FRIDAY));
  assert.deepEqual(names, ["היום", "מחר, שבת", "יום ראשון 3.1"]);
  assert.equal(dayName("2027-01-01T22:30:00Z", FRIDAY), "מחר, שבת", "half past midnight in Israel");
});

test("the short name is empty today and in the next hours of a night", () => {
  assert.deepEqual(["2027-01-01T20:00:00Z", "2027-01-02T15:29:00Z", "2026-12-31T15:00:00Z"].map((t) => otherDay(t, FRIDAY)), ["", "מחר", "אתמול"]);
  assert.equal(otherDay("2027-01-01T22:45:00Z", Date.parse("2027-01-01T21:30:00Z")), "");
  assert.match(otherDay("2027-01-10T10:00:00Z", FRIDAY), /10\.1/);
});

test("nothing runs now only when the first time is far away", () => {
  const at = (h: number) => new Date(FRIDAY + h * 3600000).toISOString();
  assert.equal(quietUntil([at(23), at(22.8)], FRIDAY), at(22.8));
  assert.equal(quietUntil([at(1), at(23)], FRIDAY), null);
  assert.equal(quietUntil([at(-3), at(23)], FRIDAY), at(23), "trips before the time asked for do not count");
  assert.equal(quietUntil([], FRIDAY), null);
});

test("Shabbat is from Friday afternoon to Saturday evening, in Israel", () => {
  assert.deepEqual(["2027-01-01T10:00:00Z", "2027-01-01T16:40:00Z", "2027-01-02T10:00:00Z", "2027-01-02T20:00:00Z", "2027-01-04T10:00:00Z"].map((t) => onShabbat(Date.parse(t))), [false, true, true, false, false]);
});
