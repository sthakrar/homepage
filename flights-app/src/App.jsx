// App.jsx - the page. App holds what the reader has chosen:
//   view     "network" or "map"
//   region   the region highlighted from the key, or null
//   ends     the two airports in the fewest-flights finder
// Nothing that changes while the chart moves is kept here.
import { useMemo, useState } from "react";
import ProjectsMenu from "../../shared/ProjectsMenu.jsx";
import { useFlights } from "./hooks/useFlights.js";
import { useReducedMotion } from "./hooks/useReducedMotion.js";
import { buildIndex } from "./data/search.js";
import { fewestFlights } from "./data/paths.js";
import { REGION_COLORS } from "./data/graph.js";
import { NetworkCanvas } from "./components/NetworkCanvas.jsx";
import { RouteFinder } from "./components/RouteFinder.jsx";

// Which page this is, for the Projects menu
const PAGE = "flights";

const VIEWS = [
  { key: "network", label: "Network", note: "Airports with flights between them pull together. The layout is never told where they are." },
  { key: "map", label: "Map", note: "The same airports and connections, each in its real place." },
];

// Airport codes to try in the finder
const EXAMPLES = [
  { label: "London to Sydney", from: "LHR", to: "SYD" },
  { label: "The longest trip in the data", from: "THU", to: "YPO" },
];

export default function App() {
  const flights = useFlights();
  return (
    <>
      <header className="site-header">
        <a className="brand" href="../" aria-label="Sanchit Thakrar, home">ST</a>
        <ProjectsMenu current={PAGE} />
      </header>

      <main className="page">
        <p className="eyebrow">D3 project · Performance</p>
        <h1>Performance - The Shape of Air Travel</h1>
        <p className="lede">
          Which places are close when distance is measured in flights? Here are
          3,265 airports, arranged only by their connections.
        </p>

        <section className="card" aria-label="The flight network">
          {flights.status === "ready" ? (
            <Explorer graph={flights.graph} />
          ) : (
            <div className="load-state" role="status">
              {flights.status === "loading" ? "Loading 18,972 connections…" : (
                <>
                  The flight data didn't load.
                  <button type="button" onClick={flights.retry}>Try again</button>
                </>
              )}
            </div>
          )}
        </section>

        <footer className="page-footer">
          <p>
            Airports and routes from{" "}
            <a href="https://openflights.org/data.php" target="_blank" rel="noopener">OpenFlights</a>
            , under the{" "}
            <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database License</a>
            . The route file was last updated in 2017 and its routes are older, so
            this is a picture of the past, not a way to plan a trip. Each
            connection counts once, whichever way it is flown and by however
            many airlines.
          </p>
          <p>
            Regions follow the UN's, with the Americas split in two. All of Russia
            counts as Europe. Coastlines from Natural Earth.
          </p>
        </footer>
      </main>
    </>
  );
}

function Explorer({ graph }) {
  const still = useReducedMotion();
  const [view, setView] = useState(VIEWS[0]);
  const [region, setRegion] = useState(null);
  const [ends, setEnds] = useState({ from: null, to: null });

  const index = useMemo(() => buildIndex(graph.nodes), [graph]);
  const examples = useMemo(() => {
    const byCode = (code) => graph.nodes.find((a) => a.code === code);
    return EXAMPLES.map((e) => ({ label: e.label, from: byCode(e.from), to: byCode(e.to) }));
  }, [graph]);
  const route = useMemo(
    () => (ends.from && ends.to ? fewestFlights(graph, ends.from.index, ends.to.index) : null),
    [graph, ends]
  );
  // A route and a region highlight would hide each other: one at a time
  const changeEnds = (next) => {
    setEnds(next);
    if (next.from && next.to) setRegion(null);
  };
  const pickRegion = (r) => {
    setRegion(r === region ? null : r);
    setEnds({ from: null, to: null });
  };

  return (
    <>
      <div className="card-bar">
        <div className="segmented" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v.key} type="button" aria-pressed={v === view} onClick={() => setView(v)}>{v.label}</button>
          ))}
        </div>
        <p>{view.note}</p>
      </div>
      <div className="card-body">
        <div>
          <NetworkCanvas graph={graph} view={view.key} route={route?.stops ?? null} region={region} still={still} />
          <p className="hint">
            Bigger dots have more connections. Hover or tap an airport to see
            where it flies. Scroll or pinch to zoom, drag to move.
          </p>
        </div>
        <aside className="panel">
          <section className="panel-part" aria-labelledby="regions-title">
            <h2 id="regions-title">Regions</h2>
            <div className="key" role="group" aria-label="Regions: highlight one">
              {graph.regions.map((r) => (
                <button key={r} type="button" aria-pressed={r === region} onClick={() => pickRegion(r)}>
                  <i style={{ background: REGION_COLORS[r] }} />{r}
                </button>
              ))}
            </div>
          </section>
          <RouteFinder graph={graph} index={index} ends={ends} route={route} examples={examples} onChange={changeEnds} />
        </aside>
      </div>
    </>
  );
}
