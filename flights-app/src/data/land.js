// land.js - the outline of the world's land (Natural Earth, public domain),
// unpacked from the compact TopoJSON format
import { feature } from "topojson-client";
import topology from "world-atlas/land-110m.json";

export const land = feature(topology, topology.objects.land);
