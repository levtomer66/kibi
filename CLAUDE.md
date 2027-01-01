# סע לקיבינימט (ToKibinimat)

Short name: Kibi. Repository: `levtomer66/kibi`. The package and the Vercel project are still called `to-kibinimat`.

Ad-free Hebrew public transport app for Israel. Next.js (App Router), TypeScript,
MapLibre. Read `PLAN.md` first: it has the phases, decisions and open assumptions.

## Commands

    npm install
    npm run dev
    npm run typecheck
    npm test                            # unit tests, on the real responses in tests/fixtures
    npm run build
    npm run walkthrough                 # builds, then drives Google Chrome against the mock

The walkthrough starts its own servers: the app on port 3111 and the mock on 4011.
Change them with `APP_PORT` and `MOCK_PORT`. Screenshots are in `test-results/`.
With `CI=1` it uses Playwright's own Chromium and the existing build.

Run the app by hand against the mock instead of the real services:

    node tests/mock-server.mjs          # port 4001, or set MOCK_PORT
    TRANSITOUS_URL=http://localhost:4001 OPENBUS_URL=http://localhost:4001 \
      NEXT_PUBLIC_MAP_STYLE=http://localhost:4001/style npm run dev -- -p 3100

## Rules

- Keep it free to run. No paid services, API keys, database, ads or analytics without asking.
- Transitous allows open-source, non-commercial apps only. Keep the repository public, the
  `User-Agent` with `CONTACT`, and the visible credits for Transitous and OpenStreetMap.
  Talk to them before passing about 720 trip searches a day. https://transitous.org/api/
- Search trips only when the rider presses the button. Never while typing or on a timer.
- Call data services only from `app/api`, with caching. Validate every query parameter.
- Keep each data source behind its own file: `lib/transitous.ts`, `lib/openbus.ts`.
- Say what a time is: real time, estimate or timetable. Never invent data when a source fails.
- Do not commit `.env.local`.

- A push to `main` goes live at once, also when the checks on GitHub fail. Run them here first, and ask the owner before every push.

## Interface

- Hebrew, right to left. Use logical CSS properties (`inset-inline`, `padding-inline`).
- Phone first, 390 px wide. Touch targets at least 44 px.
- Short, plain Hebrew. An error says what is missing and what to do.
- Times are shown in Asia/Jerusalem.
- The design is a timeline: `Ruler` (next half hour at a stop), `Cube` (minutes to wait), the stop's departures with space for the wait, and `TripBar` (all trips on one scale). The arithmetic is in `lib/timeline.ts`. A full shape is real time, an outlined one is the timetable.
- Kibi the bus (`components/Kibi.tsx`) appears as the button at the top, on empty and failed screens and in the icon. It smiles in light mode and is grumpy in dark mode, and tapping it switches the mode (`lib/theme.ts`). Colours depend on `data-theme` of `<html>`, not on `prefers-color-scheme`. The text next to it must still say what is missing and what to do.
- Text at 200% must stay readable at 390 px: look at it, because words broken into letters pass the overflow test.
- Motion and feedback come from `components/ux`. Do not write a second version in a screen. It all stops when the phone asks for reduced motion.
- A time on another day always says so (`lib/days.ts`). When nothing leaves in the next hour and a half, `Quiet` says it in words with the day and time of the next one. Before Shabbat that is often a day away, and "17:29" alone looks like tonight. Never say that nothing runs on Shabbat: some lines do.
- Places with the rider's own names are in `places` of `kibi:v1`, next to `home` and `work`. `PlaceForm` adds and changes them, at home, in the edit screen and under the destination.
- What can be put back is removed at once, with "ביטול" in a toast (`lib/undo.ts`). Undo puts back only that item, never a copy of the whole list. What cannot be put back asks first.
- Change screens with `setView` in `app/page.tsx`: it remembers the scroll position for going back.

## Gotchas

- MapLibre's worker is copied to `public/maplibre-worker.mjs` by `postinstall`. If the map stays blank, run `npm install` again.
- MapLibre 6 draws Hebrew by itself. Do not add an RTL plugin.
- MOTIS `map/stops` takes `min` as the lower right corner and `max` as the upper left.
- Open Bus positions arrive 7 to 14 minutes late, and the delay changes. `lib/openbus.ts` looks back from the last loaded `siri_snapshots` minute, not from now. Always show their age, and never call them "now".
- Open Bus holds rows dated years ahead (up to 2037). Always send `recorded_at_time_to`.
- Open Bus also reports trains and light rail. Trains have the line name `"NaN"`.
- On trains, Transitous puts the train number in `headsign` and the whole route in `displayName`. Use `tripTo.name`.
- Estimated times (`lib/arrivals.ts`, `lib/estimate.ts` for buses on the road, `lib/ahead.ts` for how long the buses ahead took there, `lib/history.ts` for buses that have not left) are always a range and are called "הערכה", never real time. `docs/estimates.md` says how good they are: measure again before changing the numbers.
- MOTIS trip ids begin with the first departure in Israel time, `20261231_17:20_`. A stop search can return the stop across the street, so use `at.id`.
- Transitous `stoptimes` with `n` alone covers under 20 minutes at a busy stop. Send `window` too: it returns whichever is more.
- Transitous answers 429 to a burst of about 8 searches. Send test requests one at a time.
- `tests/fixtures/` holds trimmed real responses. Keep the mock's shapes the same as theirs.
- The ministry writes destinations as `city_station`; `tidy()` cleans them.
- One line can leave a stop for two destinations. `lineKey()` in `lib/client.ts` keeps them apart.
- `public/sw.js` lets the app open offline, in production builds only. It must never keep `/api` answers: old times mislead.
- "Time to leave": Vercel's queue holds only the phone's push address and a time. The text stays on the phone, in the cache `kibi-reminder`, and `public/sw.js` shows it. Cancelling removes the push address, so the waiting message has nowhere to go.
- `PUSH_KEY` is a secret on Vercel. Replacing it breaks reminders that are already set. Without it reminders are off.
- Only the hosts in `lib/push.ts` may be called with an address from a phone. Keep it that way.
- "Get off soon" (`lib/alight.ts`) works only while the app is on the screen. An iPhone web app cannot vibrate, so it also makes a sound, which must be prepared in the tap that turns it on.
- The ride log (`kibi:rides:v1`) keeps the names of stops only, never the rider's address. It is never sent anywhere.
- A shared trip travels after the `#` of the link, so that places never reach a server log.
- The map is last in the page, so that the keyboard reaches the panel first. `z-index` draws it behind.
- Vercel Hobby functions stop after 300 seconds and cron jobs run at most once a day.
