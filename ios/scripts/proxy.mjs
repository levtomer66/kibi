// Stands between the app and the web app's API in UI tests, and changes some answers, as page.route does in tests/walkthrough.spec.ts.
// The app asks for http://localhost:<PORT>/<scenario>/api/... and the scenario says what to change.
import http from "node:http";
const API = process.env.API_URL, PORT = Number(process.env.PORT);
const at = (m, from = Date.now()) => new Date(from + m * 60000).toISOString();
const shift = (text, m) => text.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, (t) => at(m, Date.parse(t)));
const broken = new Set();

/** The mock has only timetable times. Here one bus has real time and two have our estimate. */
const withLive = (board) => board.map((d) => (d.line === "R1" ? { ...d, realTime: true } : d));
const estimates = ([five]) => [
  { ...five, time: at(6), estimate: { from: at(-9), latest: at(13) } },
  { ...five, id: "late", tripId: "late", line: "62", scheduled: at(-8), time: at(0), estimate: { from: at(-9), latest: at(4) } },
];
const prices = ({ trips: [a, b] }) => {
  const noon = Date.parse("2027-02-01T10:00:00Z"), bus = a.legs[1], walk = b.legs[0];   // after the planned price update
  const legs = [0, 60, 120].map((m) => ({ ...bus, start: at(m, noon), end: at(m + 50, noon) }));
  const trip = (id, minutes, legs) => ({ id, start: at(0, noon), end: at(minutes, noon), minutes, transfers: 2, legs });
  return { trips: [trip("a", 170, legs), trip("b", 171, [walk, { ...legs[0], cancelled: true }])] };
};

http.createServer(async (q, r) => {
  const url = new URL(q.url, "http://x"), [, scenario, ...rest] = url.pathname.split("/"), path = `/${rest.join("/")}`;
  const end = (code, body) => { r.writeHead(code, { "content-type": "application/json" }); r.end(body); };
  // Each test has its own name, so that an outage in one does not reach another.
  if (path === "/break") { url.searchParams.get("v") === "1" ? broken.add(scenario) : broken.delete(scenario); return end(200, "{}"); }
  if (broken.has(scenario)) return end(503, "{}");
  try {
    const get = async (p) => { const a = await fetch(API + p); return { code: a.status, text: await a.text() }; };
    const { code, text } = await get(path + url.search), name = path.split("/")[2], on = (s) => scenario.startsWith(s);
    if (code !== 200) return end(code, text);
    if (name === "plan" && on("later")) return end(200, shift(text, 60));
    if (name === "plan" && on("soon")) return end(200, shift(text, 5));   // a reminder 5 minutes before comes after about two minutes
    if (name === "plan" && on("prices")) return end(200, JSON.stringify(prices(JSON.parse(text))));
    if (name === "departures" && on("live")) return end(200, JSON.stringify(withLive(JSON.parse(text))));
    if (name === "departures" && on("two")) { const [five] = JSON.parse(text); return end(200, JSON.stringify([five, { ...five, id: "other", headsign: "בת ים" }])); }
    if (name === "estimates" && on("live")) return end(200, JSON.stringify(estimates(JSON.parse((await get(`/api/departures${url.search}`)).text))));
    end(200, text);
  } catch (e) { end(502, JSON.stringify({ error: String(e) })); }
}).listen(PORT);
