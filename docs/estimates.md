# How good the estimated times are

Measured on 31 December 2026 from positions that Open Bus had stored: 165 bus rides, one stop
in each of Tel Aviv, Jerusalem, Haifa, Beer Sheva, Petah Tikva and Rishon LeZion, around 7:45,
12:00 and 16:00. For each ride we took a position that was 8 or 12 minutes old, as the app gets
them, and compared the estimate with the time the bus really passed (known to about half a minute).

## What we learned

- Buses leave their first stop on time and then fall behind. The rest of the way takes about 1.5
  times as long as planned: 1.2 in Haifa, 2.5 in Jerusalem. One correction does not fit all.
- When a bus is 2 minutes away, its planned time is usually over, so a timetable list no longer has it.
- "Planned time plus the delay so far" is rarely later than the bus, so it is a safe earliest time.
- The clocks are right: positions are dated within about half a minute of their snapshot.

## The buses ahead

For a bus on the road we look how long the last four buses of its line really took from the place of the
bus to the stop (`lib/ahead.ts`), and add how this bus did until now: 0.67 of the first and 0.28 of the
second. The range goes from 0.8 to 1.25 times the result.

Measured on 1,067 rides of two lines in each of twelve places, on 30 and 31 December 2026, as a
rider would see them every 4 minutes with positions that were 9 minutes old. The numbers were chosen on
31 December (on half of the places, checked on the other half). 30 December, a Wednesday, was used for checking only.

| | Before | With the buses ahead | Before, 30 December | With them, 30 December |
| --- | --- | --- | --- | --- |
| Typical distance from the middle of the range | 2.8 minutes | 2.2 | 2.6 | 2.2 |
| The same in the worst fifth, more than | 5.7 minutes | 4.7 | 5.2 | 4.5 |
| In the range, give or take a minute | 67% | 71% | 67% | 70% |
| Width of the range | 8.5 minutes | 6.8 | 7.6 | 6.2 |

With positions 13 minutes old: 3.4 minutes before and 2.6 now.

- The speed that a bus reports hardly helps: 0.01 minutes. By the time we see it, it is 9 minutes old, and
  half of the buses stand still at any moment. Distance divided by speed was off by 9 to 20 minutes.
- The speed of the last 10 minutes helps less than the pace since the first stop.
- When the range is almost over (its middle within 3 minutes), 28% of the buses had already passed (34% before). Only newer positions can fix that.
- Without a bus ahead (about 15% of the answers) the range below is used.

## Without a bus ahead

From "planned time plus the delay so far" to the same way at the bus's own pace until now and a quarter more.

| Bus really comes in | Over a minute before the range | In the range, give or take a minute | Over a minute after | Typical width |
| --- | --- | --- | --- | --- |
| 2 minutes | 3% | 87% | 10% | 4 minutes |
| 5 minutes | 3% | 80% | 17% | 7 minutes |
| 10 minutes | 1% | 76% | 23% | 10 minutes |
| 15 minutes | 2% | 73% | 25% | 14 minutes |

At the Jerusalem stop buses often came after the range: 65% of the time at 10 minutes.

## Checked on other stops

The range was chosen on the rides above. The same day we tried it on 75 rides at six other stops
(Tel Aviv, Jerusalem, Holon, Ashdod, Netanya, Haifa), around 8:30 and 14:30. None came more than a
minute before the range. In the range, give or take a minute: 87%, 73%, 75% and 78% at 2, 5, 10 and
15 minutes. More than 5 minutes after it: 0%, 1%, 5% and 8%.

## Buses that have not left yet

There is no position to go by, so we use how late the last four buses of the line, in the last 90
minutes, reached the same stop: from half of the smallest delay to two minutes more than the
largest (`lib/history.ts`). The range was chosen at the first six stops and then checked at the six
others: 1,652 passing times on the same day, around 6:30 to 9:30, 11:00 to 14:00 and 15:00 to 18:00. Only
passes that were at least 12 minutes old were used, as in the app.

| Before the planned time | Over a minute before the range | In the range, give or take a minute | Over a minute after | Typical width | On time by the timetable |
| --- | --- | --- | --- | --- | --- |
| 20 minutes | 2% (7%) | 69% (68%) | 29% (25%) | 13 minutes | 1% (5%) |
| 10 minutes | 1% (4%) | 79% (79%) | 20% (17%) | 12 minutes | 3% (4%) |
| 5 minutes | 2% (5%) | 81% (80%) | 17% (16%) | 9 minutes | 3% (5%) |
| 0 minutes | 2% (4%) | 87% (80%) | 11% (16%) | 8 minutes | 4% (6%) |

First the six stops used for checking, in brackets the six used for choosing. "On time" is within a
minute of the planned time: without this estimate that is what the rider would see.

The finished code, run again on two moments of that day at six stops, gave 75 of these estimates whose bus
we saw: 58 in the range, 15 after it and 2 before it, give or take a minute.

Up to 3 minutes after the planned time, 10 to 14% of the buses had already passed without us knowing.
Later it is too many (29% at 6 minutes), so the app stops there. At its first stop a bus leaves on time
and keeps the timetable.

## Limits

- One day, a Thursday, and one stop in each place.
- Some buses that were still on the way had a range that was already over. The app then says nothing about them.
- A bus on the road needs a position within about 5 km.
- A bus that has not left needs a bus of the same line that passed the stop in the last 90 minutes.
