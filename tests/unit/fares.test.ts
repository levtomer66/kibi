import assert from "node:assert/strict";
import { test } from "node:test";
import { band, estimateFare, kilometres, PRICES, type FareLeg } from "@/lib/fares";
import { plan } from "@/lib/transitous";
import { fixture } from "./fixture";

// Real stops, looked up in Transitous on 2026-12-31.
const S = {
  tlvSavidor: [32.082916, 34.795635], tlvLevinsky: [32.05693, 34.779057], tlvHagana: [32.054783, 34.78392],
  tlvCenterRail: [32.083714, 34.79825], tlvHaganaRail: [32.053978, 34.78484], tlvAllenby: [32.062790, 34.775130],
  malha: [31.752743, 35.186905], jlmCentral: [31.788654, 35.203667], pisgatZeev: [31.823881, 35.237534],
  jlmRail: [31.788061, 35.202545], givatMordechai: [31.767092, 35.193226],
  rehovot: [31.893398, 34.808193], rishon: [31.96639, 34.784035],
  yavne: [31.890228, 34.731686], yavneWestRail: [31.891676, 34.731525],
  ashdod: [31.790236, 34.639343], ashdodRail: [31.77406, 34.666058], ashdodRailBus: [31.77472, 34.66614],
  petahTikva: [32.094692, 34.88654], batYam: [32.00229, 34.74682],
  kastina: [31.726871, 34.75497], beitKama: [31.441212, 34.763313],
  beerSheva: [31.241665, 34.79648], beerShevaRail: [31.242886, 34.798546], eilat: [29.557507, 34.95336], eilatNegev: [29.55774, 34.953606],
  yotvata: [29.893787, 35.06324], ramon: [29.712933, 35.00105],
  hofHacarmelRail: [32.7936, 34.957405], hofHacarmel: [32.793064, 34.957645], lebHamifratz: [32.79335, 35.039017], hutzotHamifratz: [32.806297, 35.05706],
  acreRail: [32.928337, 35.082985], acre: [32.9282, 35.082695],
} satisfies Record<string, [number, number]>;
type Name = keyof typeof S;
const point = (n: Name) => ({ lat: S[n][0], lon: S[n][1] });

const T0 = Date.parse("2026-12-31T08:00:00Z");
/** A ride that leaves `min` minutes after the start of the trip. */
const ride = (from: Name, to: Name, min = 0, mode = "BUS", t0 = T0): FareLeg => ({
  mode, from: point(from), to: point(to), cancelled: false, start: new Date(t0 + min * 6e4).toISOString(), end: new Date(t0 + (min + 15) * 6e4).toISOString(),
});
const train = (from: Name, to: Name, min = 0) => ride(from, to, min, "REGIONAL_RAIL");
const prices = (...legs: FareLeg[]) => estimateFare(legs)?.rides.map((r) => r.price);

/** A place `km` north of Savidor. One degree of latitude is 111.195 km on this globe. */
const north = (km: number) => ({ lat: S.tlvSavidor[0] + km / 111.19508, lon: S.tlvSavidor[1] });
const along = (km: number, min = 0, mode = "BUS"): FareLeg => ({ ...ride("tlvSavidor", "tlvSavidor", min, mode), to: north(km) });

test("every band includes its upper edge", () => {
  const at = (km: number) => [band(km).ride, band(km).rideNoVat, band(km).train];
  assert.deepEqual(at(0), [8, 6.77, 11.5]);
  assert.deepEqual([at(15), at(15.001)], [[8, 6.77, 11.5], [14.5, 12.28, 21]]);
  assert.deepEqual([at(40), at(40.001)], [[14.5, 12.28, 21], [19, 16.1, 27]]);
  assert.deepEqual([at(75), at(75.001)], [[19, 16.1, 27], [19, 16.1, 30.5]]);
  assert.deepEqual([at(120), at(120.001)], [[19, 16.1, 30.5], [30.5, 25.84, 52.5]]);
  assert.deepEqual([at(225), at(225.001)], [[30.5, 25.84, 52.5], [87.32, 74, null]]);
});

test("the distance is the straight line between the stops", () => {
  assert.ok(Math.abs(kilometres(point("hofHacarmelRail"), point("acreRail")) - 19) < 0.1);   // 19.0 km in docs/fares.md
  assert.deepEqual([prices(along(14.99)), prices(along(15.01))], [[8], [14.5]]);
  assert.deepEqual([prices(along(39.99)), prices(along(40.01))], [[14.5], [19]]);
});

test("a second short ride is free for 90 minutes from the first boarding", () => {
  assert.deepEqual(prices(along(5), along(5, 89)), [8, 0]);
  assert.deepEqual(prices(along(5), along(5, 90)), [8, 8]);
  assert.deepEqual(prices(along(5), along(5, 60), along(5, 100)), [8, 0, 8]);   // a free ride does not start a new window
  assert.deepEqual(prices(along(5), along(5, 95), along(5, 180)), [8, 8, 0]);   // a paid one does
  assert.deepEqual(prices(along(5), along(5, 20, "TRAM"), along(5, 40, "FUNICULAR")), [8, 0, 0]);
});

test("a ride over 15 km is paid, and gives no free transfer", () => {
  assert.deepEqual(prices(along(20), along(5, 30)), [14.5, 8]);
  assert.deepEqual(prices(along(5), along(20, 30)), [8, 14.5]);
  assert.deepEqual(prices(along(5), along(20, 20), along(5, 60)), [8, 14.5, 0]);   // still inside the window of the first
});

test("a train is paid separately and ends the free transfers", () => {
  assert.deepEqual(prices(along(5), along(5, 20, "REGIONAL_RAIL"), along(5, 50)), [8, 11.5, 8]);
  assert.deepEqual(prices(along(5, 0, "REGIONAL_RAIL"), along(5, 30), along(5, 50)), [11.5, 8, 0]);
});

test("a change of trains at a station is one train ride", () => {
  const walk = ride("tlvHaganaRail", "tlvHaganaRail", 60, "WALK");
  assert.deepEqual(prices(train("jlmRail", "tlvHaganaRail"), walk, train("tlvHaganaRail", "beerShevaRail", 70)), [27]);
  assert.deepEqual(prices(train("jlmRail", "tlvHaganaRail"), ride("tlvHagana", "tlvSavidor", 45), train("tlvCenterRail", "beerShevaRail", 80)), [27, 8, 30.5]);
});

test("rides with an end in Eilat have no VAT", () => {
  assert.deepEqual(prices(ride("eilat", "eilatNegev")), [6.77]);
  assert.deepEqual(prices(ride("eilat", "yotvata")), [12.28]);
  assert.deepEqual(prices(ride("yotvata", "eilat")), [12.28]);
  assert.deepEqual(prices(ride("eilat", "ramon")), [12.28]);
});

test("there is no price where the edge of the Eilat area is not known", () => {
  assert.equal(estimateFare([ride("ramon", "yotvata")]), null);
  assert.equal(estimateFare([ride("beerSheva", "yotvata")]), null);
});

test("there is no price instead of a guess", () => {
  assert.equal(estimateFare([]), null);
  assert.equal(estimateFare([along(1, 0, "WALK")]), null);
  assert.equal(estimateFare([along(5), { ...along(5, 20), cancelled: true }]), null);
  for (const mode of ["OTHER", "ODM", "RIDE_SHARING", "FERRY", "AIRPLANE", "CAR", ""]) assert.equal(estimateFare([along(5), along(5, 20, mode)]), null, mode);
  assert.equal(estimateFare([along(226, 0, "REGIONAL_RAIL")]), null);   // the order has no train price over 225 km
  assert.equal(estimateFare([{ ...along(5), start: "soon" }]), null);
});

test("prices are marked from 25 January 2027 in Israel, and stay the same", () => {
  const on = (iso: string) => estimateFare([{ ...along(5), start: iso }]);
  assert.equal(on("2027-01-24T21:59:00Z")?.mayHaveChanged, false);   // 23:59 in Israel
  assert.equal(on("2027-01-24T22:00:00Z")?.mayHaveChanged, true);
  assert.equal(on("2027-01-24T22:00:00Z")?.total, 8);
  assert.equal(on("2025-04-24T09:00:00Z"), null);   // before these prices
  assert.equal(PRICES.checked, "2026-12-31");
});

test("a lower day price is mentioned and does not lower the total", () => {
  const three = [along(20), along(20, 60), along(20, 120)];
  assert.deepEqual([estimateFare(three)?.total, estimateFare(three)?.cheaperDay], [43.5, 29]);
  assert.equal(estimateFare([along(20), along(20, 60)])?.cheaperDay, undefined);   // 29 is not lower than 29
  // The last ride leaves after 04:00, when a new day pass is needed.
  const night = three.map((l) => ({ ...l, start: new Date(Date.parse(l.start) - 7.5 * 36e5).toISOString() }));
  assert.equal(estimateFare(night)?.total, 43.5);
  assert.equal(estimateFare(night)?.cheaperDay, undefined);
});

// Rows of "Example prices" in docs/fares.md, from the ministry's trip planner. It names the lines and the towns.
// Where a trip has a change, the document does not say at which stop: those marked * are likely stops that we chose.
const official: [number, string, FareLeg[], number, number?][] = [
  [1, "Savidor to Levinsky, bus 60", [ride("tlvSavidor", "tlvLevinsky")], 8],
  [2, "Malha to Pisgat Ze'ev, 31, 541, L1 *", [ride("malha", "givatMordechai"), ride("givatMordechai", "jlmCentral", 20), ride("jlmCentral", "pisgatZeev", 45, "TRAM")], 8],
  [3, "Rehovot to Rishon LeZion, 164", [ride("rehovot", "rishon")], 8],
  [4, "Yavne to Ashdod, 45", [ride("yavne", "ashdod")], 8],
  [5, "Yavne to Ashdod, train and bus 1", [train("yavneWestRail", "ashdodRail"), ride("ashdodRailBus", "ashdod", 25)], 19.5],
  [6, "Petah Tikva to Bat Yam, R1", [ride("petahTikva", "batYam", 0, "TRAM")], 14.5],
  [7, "Petah Tikva to Bat Yam, R1 and 83 *", [ride("petahTikva", "tlvAllenby", 0, "TRAM"), ride("tlvAllenby", "batYam", 45)], 8],
  [8, "Ashdod to Tel Aviv, 281", [ride("ashdod", "tlvLevinsky")], 14.5],
  [9, "Ashdod to Tel Aviv, 320 and 50 *", [ride("ashdod", "tlvLevinsky"), ride("tlvLevinsky", "tlvSavidor", 60)], 22.5],
  [10, "Ashdod to Tel Aviv, 29 and train", [ride("ashdod", "ashdodRailBus"), train("ashdodRail", "tlvHaganaRail", 25)], 29],
  [11, "Tel Aviv to Jerusalem, train", [train("tlvCenterRail", "jlmRail")], 27],
  [12, "Tel Aviv to Jerusalem, 490 and 615 *", [ride("tlvSavidor", "givatMordechai"), ride("givatMordechai", "jlmCentral", 50)], 27],
  [13, "Tel Aviv to Be'er Sheva, 370", [ride("tlvSavidor", "beerSheva")], 19],
  [14, "Tel Aviv to Be'er Sheva, train", [train("tlvCenterRail", "beerShevaRail")], 30.5],
  [15, "Tel Aviv to Be'er Sheva, 300, 594, 343 *", [ride("tlvLevinsky", "kastina"), ride("kastina", "beitKama", 60), ride("beitKama", "beerSheva", 110)], 43.5, 29],
  [16, "Tel Aviv to Eilat, 390", [ride("tlvSavidor", "eilat")], 74],
  [17, "Tel Aviv to Eilat, 370 and 397", [ride("tlvSavidor", "beerSheva"), ride("beerSheva", "eilat", 100)], 44.84],
  [18, "Hof HaCarmel to Acre, train", [train("hofHacarmelRail", "acreRail")], 21],
  [19, "Hof HaCarmel to Acre, 49, 4, 272 *", [ride("hofHacarmel", "hutzotHamifratz"), ride("hutzotHamifratz", "lebHamifratz", 35), ride("lebHamifratz", "acre", 50)], 22.5],
];
for (const [n, name, legs, total, cheaperDay] of official) test(`official example ${n}: ${name}`, () => {
  const fare = estimateFare(legs);
  assert.equal(fare?.total, total, JSON.stringify(fare?.rides));
  assert.equal(fare?.cheaperDay, cheaperDay);
});

test("saved real trips get the official prices of their lines", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json(fixture("plan")));
  const { trips } = await plan("32.084,34.798", "31.7885,35.203", null, false);
  // docs/fares.md: bus 490 is 19, bus 39א is 8, and the train is 27.
  assert.deepEqual(trips.map((x) => estimateFare(x.legs)?.rides.map((r) => r.price)), [[19, 8], [27]]);
});
