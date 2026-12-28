// NetworkCanvas.jsx - the React side of the chart: two canvases, the zoom
// buttons and the tooltip. All the drawing is in chart/engine.js.
//
//   graph      { nodes, links, neighbours }
//   view       "network" or "map"
//   route      positions of the airports on the found route, or null
//   region     the highlighted region, or null
//   still      true if the reader asked for reduced motion
import { useCallback, useEffect, useRef, useState } from "react";
import { createEngine } from "../chart/engine.js";
import { REGION_COLORS } from "../data/graph.js";
import { useDimensions } from "../hooks/useDimensions.js";
import { useSimulation } from "../hooks/useSimulation.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { Tooltip } from "./Tooltip.jsx";

export function NetworkCanvas({ graph, view, route, region, still }) {
  const frameRef = useRef(null);
  const baseRef = useRef(null);
  const topRef = useRef(null);
  const engineRef = useRef(null);
  const { width, height } = useDimensions(frameRef);
  const simulation = useSimulation(graph);
  const [hover, setHover] = useState(null); // { index, x, y }
  const [zoomed, setZoomed] = useState(false);
  const [ready, setReady] = useState(!still);

  useEffect(() => {
    const engine = createEngine({
      graph, simulation, still,
      base: baseRef.current, top: topRef.current, frame: frameRef.current,
      onHover: setHover, onZoom: setZoomed,
    });
    engineRef.current = engine;
    const { width: w, height: h } = frameRef.current.getBoundingClientRect();
    engine.resize(Math.floor(w), Math.floor(h));
    engine.start(() => setReady(true));
    window.flightsChart = engine;
    return () => engine.destroy();
  }, [graph, simulation, still]);

  useEffect(() => engineRef.current.resize(width, height), [width, height]);
  useEffect(() => engineRef.current.setView(view), [view, still]);
  useEffect(() => engineRef.current.setHighlight({ route, region }), [route, region, still]);

  const point = (e) => {
    const box = frameRef.current.getBoundingClientRect();
    engineRef.current.setPointer([e.clientX - box.left, e.clientY - box.top]);
  };
  const leave = useCallback(() => engineRef.current.setPointer(null), []);
  useTapAway(frameRef, hover !== null, leave);

  const airport = hover && graph.nodes[hover.index];
  return (
    <div className="network">
      <div
        ref={frameRef}
        className="network-frame"
        role="img"
        aria-label={`${graph.nodes.length.toLocaleString("en")} airports and the flights between them, as a ${view === "map" ? "world map" : "network"}. Use the search boxes to look up a route.`}
        onPointerMove={(e) => e.pointerType === "mouse" && point(e)}
        onPointerLeave={(e) => e.pointerType === "mouse" && leave()}
        onClick={point}
      >
        <canvas ref={baseRef} className={ready ? "network-base" : "network-base is-waiting"} />
        <canvas ref={topRef} />
      </div>
      {!ready && <p className="network-wait">Working out the layout…</p>}
      <div className="zoom-buttons">
        <button type="button" aria-label="Zoom in" onClick={() => engineRef.current.zoomBy(1.8)}>+</button>
        <button type="button" aria-label="Zoom out" disabled={!zoomed} onClick={() => engineRef.current.zoomBy(1 / 1.8)}>−</button>
        {zoomed && <button type="button" className="zoom-reset" onClick={() => engineRef.current.zoomReset()}>Reset</button>}
      </div>
      <Tooltip
        width={width}
        height={height}
        interactionData={airport && {
          xPos: hover.x,
          yPos: hover.y,
          title: airport.city,
          color: REGION_COLORS[airport.region],
          rows: [
            { key: "name", label: `${airport.name} (${airport.code})` },
            { key: "country", label: airport.country },
            { key: "links", label: "Direct connections", value: graph.neighbours[airport.index].length, on: true },
          ],
        }}
      />
    </div>
  );
}
