# סע לקיבינימט (ToKibinimat)

Kibi for short.

Ad-free public transport app for Israel: nearby stops, timetables, live bus
positions and trip planning. Hebrew, installable on a phone.

## Run it

    npm install
    cp .env.example .env.local     # set CONTACT
    npm run dev

Open http://localhost:3000, then http://localhost:3000/status to check that
every data source answers.

## Deploy to Vercel

1. Put this folder in a GitHub repository.
2. In Vercel: Add New > Project > import the repository.
3. Add the environment variable `CONTACT` (your email or website), then deploy.
4. Open `/status` on the deployed site. From then on, every push to `main` goes live by itself.
5. On your phone: open the site, then Share > Add to Home Screen.

## Where the data comes from

| Data | Source | Code |
| --- | --- | --- |
| Trips, stops, timetables, address search | Transitous (MOTIS, ministry GTFS) | `lib/transitous.ts` |
| Live bus positions | Open Bus Stride, Hasadna | `lib/openbus.ts` |
| Map | OpenFreeMap / OpenStreetMap | `components/MapView.tsx` |

To use the Ministry of Transport live feed later, replace `lib/openbus.ts`.
To run your own trip planner, start a MOTIS server and set `TRANSITOUS_URL`.

## Rules to respect

Transitous is free for open-source, non-commercial apps. Keep the repository
public, keep the credits in the footer, and set `CONTACT`. Talk to them before
passing roughly 720 trip searches a day. Policy: https://transitous.org/api/

## Known limits

- Times come from the timetable unless Transitous has a live update. The app
  does not predict arrivals from bus positions yet.
- Without a connection the app opens with the saved favourites, but without times or a map.
- Bus positions are about 8 to 14 minutes old when they reach the app. The map says so.
- Fares cannot be charged here: only ministry-approved apps can. The payment
  button opens one of them.

License: MIT
