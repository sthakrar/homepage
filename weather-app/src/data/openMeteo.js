// openMeteo.js - getting the data and getting it into shape.
//   fetchYear   asks the Open-Meteo archive for one year, all cities at once
//   toWeekly    turns the daily answer into heatmap cells
import { mean, rollups, utcFormat } from "d3";
import { CITIES } from "./cities.js";

// The archive starts in 1940; 2025 is the last complete year
export const FIRST_YEAR = 1940;
export const LAST_YEAR = 2025;
export const WEEKS = 52;

const DAY_MS = 24 * 60 * 60 * 1000;

// The Archive API serves historical data (not the forecast).
// Comma-separated coordinates = all 20 cities in ONE request.
const urlFor = (year) =>
  "https://archive-api.open-meteo.com/v1/archive" +
  `?latitude=${CITIES.map((c) => c.lat).join(",")}` +
  `&longitude=${CITIES.map((c) => c.lon).join(",")}` +
  `&start_date=${year}-01-01&end_date=${year}-12-31` +
  "&daily=temperature_2m_mean&timezone=auto";

// One year of daily means: [{ city, days: [{ date, week, temp }] }], in the
// order of CITIES. Throws an Error with a readable message if anything fails.
//   signal  aborts the request
export async function fetchYear(year, signal) {
  let response;
  try {
    response = await fetch(urlFor(year), { signal });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new Error("Open-Meteo could not be reached. Check your connection.");
  }
  // fetch only rejects on network failures: check the status ourselves
  if (response.status === 429) {
    throw new Error("Open-Meteo's free limit has been reached for now. Wait a minute, then try again.");
  }
  if (!response.ok) throw new Error(`Open-Meteo answered with an error (HTTP ${response.status}).`);

  let json;
  try {
    json = await response.json();
  } catch (e) {
    if (signal.aborted) throw e;
    throw new Error("Open-Meteo's answer could not be read.");
  }
  if (!Array.isArray(json) || json.length !== CITIES.length || !json.every((c) => c.daily?.temperature_2m_mean)) {
    throw new Error("Open-Meteo's answer was not in the expected format.");
  }

  // Tag each day with its 7-day bucket (0 = first week). Math.min folds the
  // last day or two into week 51, so there are exactly 52 columns.
  const start = Date.UTC(year, 0, 1);
  return json.map((c, i) => ({
    city: CITIES[i].name,
    days: c.daily.time.map((t, j) => {
      const date = new Date(t);   // "2025-01-01" is read as UTC midnight
      return {
        date,
        week: Math.min(WEEKS - 1, Math.floor((date - start) / (7 * DAY_MS))),
        temp: c.daily.temperature_2m_mean[j],   // null when missing
      };
    }),
  }));
}

// Average the days per city and week: [{ city, week, value }], 20 x 52 cells
export function toWeekly(cities) {
  const daily = cities.flatMap(({ city, days }) => days.map((d) => ({ city, ...d })));
  return rollups(
    daily,
    (v) => mean(v, (d) => d.temp),   // mean skips missing days
    (d) => d.city,
    (d) => d.week
  ).flatMap(([city, weeks]) => weeks.map(([week, value]) => ({ city, week, value })));
}

// "1-7 Jan", "29 Jan-4 Feb"
const day = utcFormat("%-d");
const dayMonth = utcFormat("%-d %b");
export function weekLabel(year, week) {
  const from = new Date(Date.UTC(year, 0, 1 + week * 7));
  const to = week === WEEKS - 1 ? new Date(Date.UTC(year, 11, 31)) : new Date(+from + 6 * DAY_MS);
  const sameMonth = from.getUTCMonth() === to.getUTCMonth();
  return `${sameMonth ? day(from) : dayMonth(from)}-${dayMonth(to)}`;
}
