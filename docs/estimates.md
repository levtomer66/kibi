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

## What we show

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

## Limits

- One day, a Thursday, and one stop in each place.
- Some buses that were still on the way had a range that was already over. The app then says nothing about them.
- Only buses that already left, that report a position and that are within about 5 km get an estimate.
