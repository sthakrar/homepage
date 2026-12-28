// useSimulation.js - the d3-force simulation, built once per graph and kept
// for as long as the page is open, whatever re-renders.
//
// It is stopped straight away: d3 would run it on its own timer, but here
// the chart asks for one step per screen frame (chart/engine.js), so a step
// is never worked out without being drawn.
//
// The simulation moves the nodes by writing x and y on them. Those positions
// never go into React state, so a step doesn't re-render anything.
import { useMemo } from "react";
import { forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3";

// Half the size of the settled network, in the simulation's own units
export const EXTENT = { x: 1010, y: 760 };

export function createSimulation({ nodes, links }) {
  return forceSimulation(nodes)
    // Copies, because forceLink replaces source and target with the nodes
    .force("link", forceLink(links.map((l) => ({ ...l }))).distance(30))
    .force("charge", forceManyBody().strength(-30).distanceMax(700))
    // Like forceCenter, but a pull on every node, so the few groups with no
    // connection to the rest don't drift away. Weaker sideways: a wide chart.
    .force("x", forceX().strength(0.03))
    .force("y", forceY().strength(0.07))
    .stop();
}

export const useSimulation = (graph) => useMemo(() => createSimulation(graph), [graph]);
