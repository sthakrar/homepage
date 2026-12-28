// graph.js - turns flights.json into the { nodes, links } shape d3-force
// needs, plus the lookups the page uses. Runs once, after loading.
//
//   nodes       one per airport, most connected first
//   links       one per connection, { source, target } (positions in nodes)
//   neighbours  neighbours[i] = positions of the airports i connects to
import { color } from "d3";

export const SURFACE = "#0c2239";

// Checked for colour-blind separation, every pair, on SURFACE
export const REGION_COLORS = {
  Africa: "#7a9a1c",
  Asia: "#f9aa2a",
  Europe: "#4f8df0",
  "North America": "#6ff0c8",
  "South America": "#e8409f",
  Oceania: "#c9a6f5",
};
export const rgba = (hex, alpha) => color(hex).copy({ opacity: alpha }).formatRgb();

export function buildGraph({ regions, countries, airports, links: flat }) {
  const nodes = airports.map(([code, name, city, c, lat, lon], index) => ({
    index, code, name, city, lat, lon,
    country: countries[c][0],
    region: regions[countries[c][1]],
  }));
  const neighbours = nodes.map(() => []);
  const links = [];
  for (let i = 0; i < flat.length; i += 2) {
    const source = flat[i];
    const target = flat[i + 1];
    links.push({ source, target });
    neighbours[source].push(target);
    neighbours[target].push(source);
  }
  return { nodes, links, neighbours, regions };
}
