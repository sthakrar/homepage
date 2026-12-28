// useFlights.js - loads flights.json: "loading", "ready" with the graph, or
// "error" with a way to try again.
import { useCallback, useEffect, useState } from "react";
import { buildGraph } from "../data/graph.js";

export function useFlights() {
  const [state, setState] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const cancel = new AbortController();
    setState({ status: "loading" });
    fetch(`${import.meta.env.BASE_URL}flights.json`, { signal: cancel.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`flights.json: ${res.status}`);
        return res.json();
      })
      .then((raw) => setState({ status: "ready", graph: buildGraph(raw) }))
      .catch(() => {
        if (!cancel.signal.aborted) setState({ status: "error" });
      });
    return () => cancel.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
