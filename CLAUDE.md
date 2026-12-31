# Baderech

Ad-free Hebrew public transport app for Israel. Next.js (App Router), TypeScript,
MapLibre. Read `PLAN.md` first: it has the phases, decisions and open assumptions.

## Commands

    npm install
    npm run dev
    npm run typecheck
    npm run build

Run against the mock instead of the real services:

    node tests/mock-server.mjs          # port 4001
    TRANSITOUS_URL=http://localhost:4001 OPENBUS_URL=http://localhost:4001 \
      NEXT_PUBLIC_MAP_STYLE=http://localhost:4001/style npm run dev -- -p 3100
    python3 tests/walkthrough.py        # needs Python Playwright; screenshots in /tmp/shots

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

## Interface

- Hebrew, right to left. Use logical CSS properties (`inset-inline`, `padding-inline`).
- Phone first, 390 px wide. Touch targets at least 44 px.
- Short, plain Hebrew. An error says what is missing and what to do.
- Times are shown in Asia/Jerusalem.

## Gotchas

- MapLibre's worker is copied to `public/maplibre-worker.mjs` by `postinstall`. If the map stays blank, run `npm install` again.
- MapLibre 6 draws Hebrew by itself. Do not add an RTL plugin.
- MOTIS `map/stops` takes `min` as the lower right corner and `max` as the upper left.
- The ministry writes destinations as `city_station`; `tidy()` cleans them.
- Vercel Hobby functions stop after 300 seconds and cron jobs run at most once a day.
