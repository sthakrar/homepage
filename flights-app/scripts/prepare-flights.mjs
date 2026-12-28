// prepare-flights.mjs - turns OpenFlights' two raw files into the one compact
// file the page loads, public/flights.json.
//
// Run with:  npm run data
//
// 1. Downloads airports.dat and routes.dat (retrying: GitHub sometimes
//    answers with an error page).
// 2. Keeps the airports that appear in a route. Routes that name an airport
//    missing from airports.dat are left out.
// 3. Merges routes into connections: Paris-New York and New York-Paris, on
//    any number of airlines, is one connection.
// 4. Writes airports from most to least connected.
import { writeFileSync } from "node:fs";
import { csvParseRows, descending } from "d3";
import { REGIONS, regionOf } from "./regions.mjs";

const SOURCE = "https://raw.githubusercontent.com/jpatokal/openflights/master/data/";
const OUT = new URL("../public/flights.json", import.meta.url);
const NONE = "\\N"; // how the files write "no value"

async function download(file, minBytes) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(SOURCE + file).catch(() => null);
    const text = res?.ok ? await res.text() : "";
    if (text.length >= minBytes) return text;
    console.log(`${file}: attempt ${attempt} failed (${res?.status ?? "no answer"})`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Could not download ${file}`);
}

// The files escape quotes with a backslash, where CSV doubles them
const parse = (text) => csvParseRows(text.replace(/\\"/g, '""').replace(/\\'/g, "'"));

const [airportRows, routeRows] = (
  await Promise.all([download("airports.dat", 1_000_000), download("routes.dat", 2_000_000)])
).map(parse);

// Routes name each airport by code and by id. Trust the id, else the code.
const byId = new Map(airportRows.map((a) => [a[0], a]));
const byIata = new Map(airportRows.filter((a) => a[4] !== NONE).map((a) => [a[4], a]));
const byIcao = new Map(airportRows.map((a) => [a[5], a]));
const find = (id, code) => byId.get(id) ?? byIata.get(code) ?? byIcao.get(code);

const neighbours = new Map(); // airport row -> Set of airport rows
const connect = (a, b) => {
  if (!neighbours.has(a)) neighbours.set(a, new Set());
  neighbours.get(a).add(b);
};
let unknown = 0;
for (const [, , fromCode, fromId, toCode, toId] of routeRows) {
  const from = find(fromId, fromCode);
  const to = find(toId, toCode);
  if (!from || !to) { unknown++; continue; }
  if (from === to) continue;
  connect(from, to);
  connect(to, from);
}

const airports = [...neighbours.keys()].sort(
  (a, b) => descending(neighbours.get(a).size, neighbours.get(b).size) || Number(a[0]) - Number(b[0])
);
const indexOf = new Map(airports.map((a, i) => [a, i]));

const countries = [...new Set(airports.map((a) => a[3]))].sort();
const regions = Object.keys(REGIONS);
const homeless = countries.filter((c) => !regionOf.has(c));
if (homeless.length) throw new Error(`Add to regions.mjs: ${homeless.join(", ")}`);

// Links as one flat list: from, to, from, to... with from < to
const links = airports.flatMap((a, i) =>
  [...neighbours.get(a)].map((b) => indexOf.get(b)).filter((j) => j > i).sort((x, y) => x - y).flatMap((j) => [i, j])
);

const round = (v) => Number(Number(v).toFixed(2));
writeFileSync(OUT, JSON.stringify({
  regions,
  countries: countries.map((c) => [c, regions.indexOf(regionOf.get(c))]),
  // code, name, city, country (position in countries), latitude, longitude
  airports: airports.map((a) => [
    a[4] === NONE ? a[5] : a[4], a[1], a[2], countries.indexOf(a[3]), round(a[6]), round(a[7]),
  ]),
  links,
}));
console.log(`${routeRows.length} routes (${unknown} left out: unknown airport)`);
console.log(`${airports.length} airports, ${links.length / 2} connections, ${countries.length} countries`);
