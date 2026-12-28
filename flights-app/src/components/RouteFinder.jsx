// RouteFinder.jsx - part of the side panel: pick two airports, see the route with
// the fewest flights. App works the route out, because the chart shows it.
//
//   ends       { from, to }: the chosen airports, or null
//   route      from fewestFlights(): null if there is no route
//   examples   [{ label, from, to }] to try
import { kmBetween } from "../data/paths.js";
import { REGION_COLORS } from "../data/graph.js";
import { AirportSearch } from "./AirportSearch.jsx";

const count = new Intl.NumberFormat("en");
const plural = (v, word) => `${count.format(v)} ${word}${v === 1 ? "" : "s"}`;

export function RouteFinder({ graph, index, ends, route, examples, onChange }) {
  const { from, to } = ends;
  const both = from && to;
  return (
    <section className="panel-part" aria-labelledby="finder-title">
      <h2 id="finder-title">Fewest flights</h2>
      <div className="finder">
        <AirportSearch label="From" index={index} airport={from} onChange={(a) => onChange({ from: a, to })} />
        <AirportSearch label="To" index={index} airport={to} onChange={(a) => onChange({ from, to: a })} />
        <div className="actions">
          <button type="button" disabled={!both} onClick={() => onChange({ from: to, to: from })}>Swap</button>
          <button type="button" disabled={!from && !to} onClick={() => onChange({ from: null, to: null })}>Clear</button>
        </div>
      </div>

      <div aria-live="polite">
        {!both && (
          <div className="examples">
            <p className="panel-note">Pick two airports, or try one of these:</p>
            {examples.map((e) => (
              <button key={e.label} type="button" onClick={() => onChange({ from: e.from, to: e.to })}>{e.label}</button>
            ))}
          </div>
        )}
        {both && from === to && <p className="panel-note">That is the same airport twice.</p>}
        {both && from !== to && !route && (
          <p className="panel-note">No route. One of these airports belongs to a small group that doesn't connect to the rest of the network.</p>
        )}
        {route && route.flights > 0 && (
          <>
            <p className="route-count">{plural(route.flights, "flight")}</p>
            <p className="panel-note">
              {count.format(Math.round(kmBetween(from, to)))} km apart in a straight line,{" "}
              {count.format(Math.round(route.km))} km flown.
              {route.ties > 1 && ` ${count.format(route.ties)} routes need this few flights; this is the shortest of them.`}
            </p>
            <ol className="stops">
              {route.stops.map((i) => {
                const a = graph.nodes[i];
                return (
                  <li key={i}>
                    <i style={{ background: REGION_COLORS[a.region] }} />
                    <span>{a.city}, {a.country}</span>
                    <code>{a.code}</code>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}
