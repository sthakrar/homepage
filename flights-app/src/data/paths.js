// paths.js - the fewest flights between two airports.
//
// A breadth-first search: everything one flight away, then two, and so on
// until the destination turns up. Several routes often tie, so among those
// with the fewest flights it returns the shortest in kilometres.
import { geoDistance } from "d3";

const EARTH_KM = 6371;
export const kmBetween = (a, b) => geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_KM;

// Returns null if there is no route, otherwise
//   { stops: [positions, both ends included], flights, ties, km }
export function fewestFlights({ nodes, neighbours }, from, to) {
  const flights = new Int32Array(nodes.length).fill(-1);  // from the start
  const ways = new Float64Array(nodes.length);            // routes that tie
  const km = new Float64Array(nodes.length).fill(Infinity);
  const previous = new Int32Array(nodes.length).fill(-1);
  flights[from] = 0;
  ways[from] = 1;
  km[from] = 0;

  // The queue grows while it is read, which visits airports in order of
  // flights. An airport's own numbers are final once it is reached here.
  const queue = [from];
  for (const at of queue) {
    if (at === to) break;
    for (const next of neighbours[at]) {
      if (flights[next] === -1) {
        flights[next] = flights[at] + 1;
        queue.push(next);
      }
      if (flights[next] !== flights[at] + 1) continue;
      ways[next] += ways[at];
      const total = km[at] + kmBetween(nodes[at], nodes[next]);
      if (total < km[next]) {
        km[next] = total;
        previous[next] = at;
      }
    }
  }
  if (flights[to] === -1) return null;

  const stops = [];
  for (let at = to; at !== -1; at = previous[at]) stops.unshift(at);
  return { stops, flights: flights[to], ties: ways[to], km: km[to] };
}
