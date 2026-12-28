// useTemperatures.js - fetches one year of temperatures and keeps track of
// how that is going.
//
//   const { status, cities, error, retry } = useTemperatures(2025);
//   status  "loading", "ready" or "error"
//
// - Race condition: picking another year aborts the old request, so a slow
//   answer can never overwrite a newer one.
// - Cache: a year already fetched is kept (also across reloads, until the
//   tab closes), since past weather doesn't change.
// - Short pause before fetching, so stepping quickly through the years only
//   asks for the one you stop on. The free API limits requests.
import { useCallback, useEffect, useState } from "react";
import { fetchYear } from "../data/openMeteo.js";

const PAUSE_MS = 300;
const TIMEOUT_MS = 20000;
const keyOf = (year) => `weather-${year}`;
const cache = new Map();

function readCache(year) {
  if (cache.has(year)) return cache.get(year);
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(year)));
    if (!saved) return null;
    // Dates are stored as text: turn them back into dates
    const cities = saved.map((c) => ({
      ...c,
      days: c.days.map((d) => ({ ...d, date: new Date(d.date) })),
    }));
    cache.set(year, cities);
    return cities;
  } catch {
    return null;   // storage blocked or unreadable: just fetch
  }
}

function writeCache(year, cities) {
  cache.set(year, cities);
  try {
    sessionStorage.setItem(keyOf(year), JSON.stringify(cities));
  } catch {
    // Storage full or blocked: the copy in memory is enough
  }
}

export function useTemperatures(year) {
  const [result, setResult] = useState(null);   // { year, cities } or { year, error }
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (readCache(year)) return;
    const controller = new AbortController();
    let ignore = false;
    let timedOut = false;
    let timeout;

    const load = async () => {
      timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, TIMEOUT_MS);
      try {
        const cities = await fetchYear(year, controller.signal);
        if (ignore) return;
        writeCache(year, cities);
        setResult({ year, cities });
      } catch (e) {
        if (ignore) return;
        setResult({ year, error: timedOut ? "Open-Meteo took too long to answer." : e.message });
      } finally {
        clearTimeout(timeout);
      }
    };
    const pause = setTimeout(load, PAUSE_MS);

    return () => {
      ignore = true;
      clearTimeout(pause);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [year, attempt]);

  const retry = useCallback(() => {
    setResult(null);
    setAttempt((n) => n + 1);
  }, []);

  // Everything else is derived, so it can't disagree with the chosen year
  const cities = readCache(year);
  const error = !cities && result?.year === year ? result.error : undefined;
  return { status: cities ? "ready" : error ? "error" : "loading", cities, error, retry };
}
