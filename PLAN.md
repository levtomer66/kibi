# Plan: סע לקיבינימט (ToKibinimat, short: Kibi)

An ad-free, Hebrew-first public transport web app for Israel, for personal and
family use. It runs on Vercel's free plan with free, open data. Version 1 is
written and passes a walkthrough against a mock server. Phase 1 is
done: it also runs against the real services.

Work through the phases in order. Finish a phase, check it against "Done when",
commit, and report briefly before starting the next.

## Decisions already made

| Topic | Decision |
| --- | --- |
| Cost | $0 to run. No paid service without the owner's approval. |
| Hosting | Vercel Hobby (personal, non-commercial use only) |
| App type | Installable web app, and since 1 January 2027 also a native iPhone app in `ios/` |
| Routing, stops, timetables, address search | Transitous (hosted MOTIS API) |
| Live bus positions | Open Bus Stride API (Hasadna) |
| Map | MapLibre with OpenFreeMap. No Google. |
| Ministry SIRI feed | Not now. Needs a key and a fixed server IP. Reconsider after real use. |
| Payment | Open an approved payment app. We cannot charge fares ourselves. |
| User data | Stored on the phone only. No accounts, database or tracking. |

## What exists

- `lib/transitous.ts`: geocode, stops, departures, plan. Tries API v6, then older versions on a 404.
- `lib/openbus.ts`: live vehicles by map area or line, plus line names.
- `app/api/*`: validated, CDN-cached routes. The browser never calls the data services directly, except for map tiles.
- `app/api/health` and `/status`: checks each real data source.
- `app/page.tsx`, `components/*`: map, stop board, planner, trip steps, Pay dialog, favourites.
- `tests/mock-server.mjs`: stand-in for both data services. `tests/walkthrough.spec.ts`: browser walkthrough. `tests/unit/`: unit tests.

## Assumptions to verify

These came from reading source code and published schemas. Checked against live
responses on 2026-12-31, a Thursday around 12:30:

| # | Result |
| --- | --- |
| 1 | True. Transitous answers for Israel, on API v6. None of the departures seen had real-time data. |
| 2 | True. Ids look like `il-Israel-MOT_2533`. |
| 3 | True. 274 of 274 routes at 9 stop areas had the same id and operator in both services. |
| 4 | **Partly false.** The newest position is 7 to 8 minutes old and the median 8 to 9. Open Bus loads each snapshot about 7 minutes late, so no query gets fresher ones. In the afternoon the delay grew to 13 to 14 minutes, so the app now looks back from the last loaded minute. |
| 5 | Mostly true. Usually under 3 seconds, but now and then 15 to 27, even for one row. |
| 6 | True. Street and place names appear in Hebrew. |
| 7 | True on the owner's phone: the Pay button opened the payment app. Other phones and apps are not tested. |

Original list:

1. Transitous answers for Israel. Its feed list has a source named `Israel-MOT` that points to the ministry's GTFS file.
2. Transitous `routeId` contains `Israel-MOT` and ends with the ministry's `route_id`.
3. That `route_id` equals `siri_route__line_ref` in Open Bus. "Tap a line to see its buses" depends on it.
4. Open Bus positions are only a few minutes old. The code looks back 10 minutes.
5. Open Bus answers map-area queries within 20 seconds.
6. OpenFreeMap's `positron` (light) and `dark` styles have Hebrew names in `name:he`. `components/MapView.tsx` gives both the colours of the app.
7. The Android `intent://` links open HopOn (`co.hopon.client`) and Moovit (`com.tranzmate`), and both App Store links are right.

---

## Phase 1: Make it work on real data

1. `npm install`, copy `.env.example` to `.env.local`, ask the owner for the `CONTACT` value, then `npm run dev`.
2. Open `/status`. Fix each failing source, starting with trip planning.
3. Check assumptions 1 to 6 with a few real requests. Save small, trimmed responses in `tests/fixtures/` and make the mock match them.
4. If Open Bus is slow or stale, measure it first. Then try a smaller time window or area, or a query by snapshot. Report the typical age of a position.
5. If assumption 3 is wrong, match lines by operator and line number, and say how reliable that is.
6. Try real trips: Tel Aviv to Jerusalem, a short trip inside one city, a train trip, a light rail trip, and one with no result.

**Done when:** every `/status` row is green, a real stop shows its real departures, tapping a line shows its real buses, and the position age is known.

**If Transitous does not work for Israel:** stop and tell the owner. The alternative is our own MOTIS server fed with the ministry's GTFS and an Israel OpenStreetMap extract. `TRANSITOUS_URL` already allows the switch, but it needs a server outside Vercel.

**Status:** done on 2026-12-31. See the results table above. Phase 3 needs a
decision first: its step 5 ignores positions older than 5 minutes, which today
means all of them. On 31 upcoming departures, 11 matched one bus and 20 none,
mostly because the bus had not started. Matched positions were 11 to 14 minutes old.

## Phase 2: Repository, tests and deployment

1. (Done) Create the Git repository. Ask the owner for the GitHub account and repository name before pushing. It must be public, because Transitous requires open source.
2. (Done) Port the Python walkthrough to Playwright Test in TypeScript, running against the mock.
3. (Done) Add unit tests for `polyline.ts`, `lineRef()`, `destination()`, `box()` and vehicle de-duplication.
4. (Done) Add a GitHub Action: type check, unit tests, build, walkthrough.
5. (Done, with the Vercel CLI) Connect Vercel, set `CONTACT` and `NEXT_PUBLIC_SOURCE_URL`, deploy, and open `/status` on the live site.
6. (Done) Have the owner install it on their phone and test location, the map and the Pay button (assumption 7).

**Done when:** CI is green, the live `/status` is green, and the app opens from the phone's home screen.

**Status:** done on 2026-12-31. The app is live at https://kibi.hatom.im, and the
owner installed it and tested location, the map and the Pay button. Vercel is
connected to GitHub: a push to `main` goes live by itself. Ask before every push.

## Phase 3: Better arrival times

Today the stop board mostly shows timetable times. Estimate real ones:

1. (Done: `tripDetails()`) For each upcoming departure, load its trip (stops, times, shape) from the MOTIS `trip` endpoint. Cache it.
2. (Done: `lib/match.ts`) Match it to a bus by line reference and by `siri_ride__scheduled_start_time` against the trip's first departure.
3. Project the bus position onto the shape. Interpolate the scheduled time at that point. The difference from `recorded_at_time` is the delay.
4. Estimated arrival = scheduled time at the stop + delay. Drop buses that already passed the stop.
5. Ignore positions older than 5 minutes, positions far from the shape, and unclear matches. Show the timetable time instead.
6. Label the three cases differently: real time, estimate, timetable. Never show an estimate as real time.
7. Log estimates against observed passing times for a few days and report the typical error.

Keep the calculation in a pure function with unit tests: early, late, passed, not started, and a loop route.

**Done when:** matched buses show an estimate with its label, the rest show the timetable, and the typical error is measured.

**Then decide with the owner** whether it is good enough or whether to apply for the ministry feed.

**Changed on 2026-12-31:** the owner asked for estimates after all. They are shown as a range
and measured in `docs/estimates.md`. The ministry's feed is still the better source.

**Decided earlier on 2026-12-31:** ask the ministry first. Do not show estimates from
Open Bus positions, which are 8 to 14 minutes old. What the ministry's documents say:

- One registration by form to ptsupport@mot.gov.il covers SIRI SM 2.8 and the special notices.
- SIRI SM gives predicted arrival times per stop, as JSON. Snapshots at most every 15 seconds.
- Only registered addresses may call it. Vercel's free plan has no fixed address, and on
  Pro it costs $100 a month, so a small server of our own may be needed. Ask the owner first.
- The form asks for a company name and number. Whether a private person can apply is not known.

## Phase 4: Everyday comfort

1. (Done) Favourite lines, shown at a favourite stop.
2. (Done) Reorder and remove favourites; edit home and work.
3. (Done) Sort trips by fastest, fewest transfers or least walking.
4. (Done) "Earlier" and "later" trips, using the MOTIS page cursors.
5. (Done) Share a trip as a link.
6. (Done) Offline: open the app and favourites without a connection, and say clearly that times are missing.
7. (Done) Dark mode, including a dark map style.
8. (Done) Accessibility: screen reader labels, keyboard use, large text, contrast.

**Status:** built on 2026-12-31, before the rest of Phase 3, which waits for a
decision on late bus positions. Tested in a browser with the mock and on real
data. The owner confirmed on 2026-12-31 that it works on real phones. The automatic
accessibility check does not replace trying a screen reader.

**Done when:** each item works on a real iPhone and a real Android phone.

## Phase 5: Fares and ride log

1. Read the ministry's fare files at `https://gtfs.mot.gov.il/gtfsfiles/` and its GTFS documentation. Confirm the current fare rules before writing code.
2. ~~Show an estimated price per trip, marked as an estimate.~~ Done: `lib/fares.ts`, regular fare only, without discount profiles. Trains use the straight line, like the ministry's planner. In the Arava north of Eilat most rides show no price, because the exact edge of the area without VAT is not in the app.
3. (Done: `lib/rides.ts`) Ride log with a monthly total, kept on the phone, with export and delete. A ride is added by hand from the trip screen. Free transfers between separate trips are not counted, and the app says so.
4. Test whether HopOn or Moovit can open directly on the scan screen. Use only documented links. (The owner confirmed that the Pay button works. It opens the app, not its scan screen, because no documented link to that screen is known here.)

**Done when:** estimates match the official price for at least 10 varied trips. Done for prices: all 19 examples in `docs/fares.md` match, in `tests/unit/fares.test.ts`. For the trips with a change the stop of the change is our assumption.

**Before 25 January 2027:** check the ministry's price table again and update `PRICES` in `lib/fares.ts` and in `ios/Kibi/Logic/Fares.swift`. Trips from that day on already say that the price may have changed.

## Phase 6: Alerts, only if wanted

1. Service disruptions. Transitous returns none for Israel (checked 2026-12-31: its ministry source is the timetable only). The ministry's special notices have them, in GTFS Realtime, with the same registration as SIRI SM.
2. "Get off soon" while the app is open. A web app cannot reliably follow location with the screen locked, so say so in the interface.
   (Done: `lib/alight.ts`, `components/GetOff.tsx`. Warns 500 m before a bus or light rail stop and 3 km before a train station, or earlier at high speed. The owner confirmed that it works.)
3. "Time to leave" notifications need a scheduler and web push. Check what is free before proposing it.
   Checked 2026-12-31: Vercel Queues delays a message by up to 7 days, and the free plan includes 1,000,000 operations a month. The message can carry the push address, so no database is needed. An iPhone gets it only when the app is on the home screen.
   (Built: `lib/push.ts`, `lib/reminder.ts`, `components/Remind.tsx`, `app/api/remind`, `app/api/queues/remind`. One reminder at a time, up to 6.9 days ahead, by the timetable. The owner confirmed that it works.)

**Decided on 2026-12-31:** the owner wants all three. Order: 2, 3, then 1 when the ministry answers.

---

## Not in scope

Charging fares, scraping other apps, ads, analytics, user accounts, a native Android app.

## Ask the owner before

- pushing to GitHub, deploying, or making anything public
- adding a paid service, an account or a database
- contacting Transitous, Hasadna or the ministry
- sending real public traffic to the free services
