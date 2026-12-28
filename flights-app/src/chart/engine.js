// engine.js - draws the network on canvas. Plain JavaScript, no React: it
// owns everything that changes many times a second.
//
// Two canvases are stacked:
//   base  every connection, airport and label
//   top   only what is highlighted (hover, route or region)
// Hovering dims the base with CSS and redraws just the top one, so moving
// the mouse never redraws the 19,000 connections.
//
// One requestAnimationFrame loop does all the work and stops when there is
// nothing left to do. Anything that changes calls wake().
//
// Two coordinate systems:
//   px, py   where each airport is before zooming, in chart pixels
//   screen   px, py after the zoom transform
import {
  easeCubicInOut, extent, geoNaturalEarth1, geoPath, quadtree, randomLcg, select, shuffler,
  zoom as d3zoom, zoomIdentity,
} from "d3";
import { REGION_COLORS, SURFACE, rgba } from "../data/graph.js";
import { EXTENT } from "../hooks/useSimulation.js";
import { land } from "../data/land.js";

const MARGIN = 14;
const GLIDE_MS = 1400;       // network <-> map
const HOVER_REACH = 22;      // how near the pointer has to be, in pixels
const MAX_ZOOM = 14;
const MAX_ROUTE_ZOOM = 5;   // when moving the view to a route
const CHUNK = 48;            // connections per stroke() call
const SLOW_FRAME = 24;       // ms between frames that counts as not smooth
const MIN_DETAIL = 0.15;     // never draw less than this share of connections
const NEUTRAL = "#b8cfe6";   // connections between two regions
const LABEL_FONT = '500 11px "Inter", system-ui, sans-serif';

export function createEngine({ graph, simulation, base, top, frame, still, onHover, onZoom }) {
  const { nodes, links, neighbours } = graph;
  const n = nodes.length;
  const ctx = base.getContext("2d");
  const over = top.getContext("2d");
  const colors = nodes.map((d) => REGION_COLORS[d.region]);
  const radii = nodes.map((_, i) => 1.1 + Math.sqrt(neighbours[i].length) * 0.36);

  let width = 0;
  let height = 0;
  let ratio = 1;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const mapX = new Float32Array(n);
  const mapY = new Float32Array(n);
  let sphere = null;         // the map's outline and land, as Path2D
  let landPath = null;
  let centerX = 0;

  let transform = zoomIdentity;
  let glide = 0;             // 0 = network, 1 = map
  let glideTo = 0;
  let glideFrom = null;      // { time, glide, transform } while gliding
  let highlight = { route: null, region: null };
  let pointer = null;        // last pointer position over the chart
  let hovered = null;
  let tree = null;           // quadtree over px, py; null when out of date
  let detail = 1;            // share of connections drawn while moving
  let lastFrame = 0;
  let wasMoving = false;
  let tickTime = 0;

  let request = 0;
  let dirtyBase = true;
  let dirtyTop = true;
  let dirtyPointer = false;

  const chunks = chunkLinks();

  // --- Setting up ---------------------------------------------------------

  // Connections grouped by colour, then cut into small chunks, one stroke()
  // each. One stroke per connection is slow. One stroke for everything is
  // slow too, and overlaps inside a single stroke don't build up, so busy
  // areas would look flat. The order is shuffled, so drawing only the first
  // part of the list still gives an even picture.
  function chunkLinks() {
    const shuffle = shuffler(randomLcg(7));
    const groups = new Map();
    for (const l of shuffle([...links])) {
      const a = nodes[l.source];
      const b = nodes[l.target];
      const stroke = a.region === b.region ? REGION_COLORS[a.region] : NEUTRAL;
      if (!groups.has(stroke)) groups.set(stroke, []);
      groups.get(stroke).push(l.source, l.target);
    }
    const out = [];
    for (const [stroke, ends] of groups) {
      for (let i = 0; i < ends.length; i += CHUNK * 2) {
        out.push({ stroke, ends: Uint16Array.from(ends.slice(i, i + CHUNK * 2)) });
      }
    }
    return shuffle(out);
  }

  function resize(w, h) {
    if (!w || !h || (w === width && h === height)) return;
    // Keep the same part of the network in view
    if (width) transform = zoomIdentity.translate((transform.x * w) / width, (transform.y * h) / height).scale(transform.k);
    width = w;
    height = h;
    ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const c of [base, top]) {
      c.width = Math.round(w * ratio);
      c.height = Math.round(h * ratio);
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
    }
    const projection = geoNaturalEarth1().fitExtent([[2, MARGIN], [w - 2, h - MARGIN]], { type: "Sphere" });
    const path = geoPath(projection);
    sphere = new Path2D(path({ type: "Sphere" }));
    landPath = new Path2D(path(land));
    centerX = projection([0, 0])[0];
    nodes.forEach((d, i) => { [mapX[i], mapY[i]] = projection([d.lon, d.lat]); });
    zoom.translateExtent([[0, 0], [w, h]]).extent([[0, 0], [w, h]]);
    frame.__zoom = transform; // tell d3.zoom without firing its events
    place();
    wake();
  }

  // --- Positions ----------------------------------------------------------

  function place() {
    const k = Math.min((width / 2 - MARGIN) / EXTENT.x, (height / 2 - MARGIN) / EXTENT.y);
    for (let i = 0; i < n; i++) {
      const x = width / 2 + nodes[i].x * k;
      const y = height / 2 + nodes[i].y * k;
      px[i] = x + (mapX[i] - x) * glide;
      py[i] = y + (mapY[i] - y) * glide;
    }
    tree = null;
    dirtyBase = dirtyTop = true;
    dirtyPointer = true;
  }

  const sx = (i) => px[i] * transform.k + transform.x;
  const sy = (i) => py[i] * transform.k + transform.y;
  // Dots grow more slowly than the zoom, so zooming in pulls them apart
  const dotScale = () => Math.pow(transform.k, 0.45) * Math.min(1.5, Math.max(0.75, width / 900));

  // On the map, Los Angeles-Sydney should cross the Pacific, not run back
  // across the whole world. Such connections are drawn as two lines, one
  // leaving each side of the map.
  const crosses = (a, b) => Math.abs(nodes[a].lon - nodes[b].lon) > 180;
  // Where airport i would be one world further along: x is proportional to
  // longitude in this projection
  function wrappedX(i, turn) {
    const lon = nodes[i].lon || 1e-6;
    const x = centerX + ((mapX[i] - centerX) * (lon + 360 * turn)) / lon;
    return x * transform.k + transform.x;
  }

  function line(c, a, b) {
    c.moveTo(sx(a), sy(a));
    c.lineTo(sx(b), sy(b));
  }
  function wrappedLine(c, a, b) {
    const [west, east] = nodes[a].lon < nodes[b].lon ? [a, b] : [b, a];
    c.moveTo(sx(west), sy(west));
    c.lineTo(wrappedX(east, -1), sy(east));
    c.moveTo(sx(east), sy(east));
    c.lineTo(wrappedX(west, 1), sy(west));
  }
  // Strokes connections given as [from, to, from, to...], fading between the
  // straight and the wrapped version of the Pacific ones during a glide
  function strokeLinks(c, ends, style, lineWidth) {
    const wrapped = [];
    c.strokeStyle = style;
    c.lineWidth = lineWidth;
    c.beginPath();
    for (let i = 0; i < ends.length; i += 2) {
      if (glide > 0 && crosses(ends[i], ends[i + 1])) wrapped.push(ends[i], ends[i + 1]);
      else line(c, ends[i], ends[i + 1]);
    }
    c.stroke();
    strokeWrapped(c, wrapped);
  }
  function strokeWrapped(c, ends) {
    if (!ends.length) return;
    if (glide < 1) {
      c.globalAlpha = 1 - glide;
      c.beginPath();
      for (let i = 0; i < ends.length; i += 2) line(c, ends[i], ends[i + 1]);
      c.stroke();
    }
    c.save();
    c.globalAlpha = glide;
    zoomed(c, () => c.clip(sphere));
    c.beginPath();
    for (let i = 0; i < ends.length; i += 2) wrappedLine(c, ends[i], ends[i + 1]);
    c.stroke();
    c.restore();
    c.globalAlpha = 1;
  }

  // Runs draw() with the zoom applied, for paths in unzoomed pixels
  function zoomed(c, draw) {
    c.setTransform(ratio * transform.k, 0, 0, ratio * transform.k, ratio * transform.x, ratio * transform.y);
    draw();
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // --- Drawing ------------------------------------------------------------

  const onScreen = (x, y, pad) => x > -pad && y > -pad && x < width + pad && y < height + pad;

  function drawBase(share) {
    const c = ctx;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.fillStyle = SURFACE;
    c.fillRect(0, 0, width, height);

    if (glide > 0) {
      c.globalAlpha = glide;
      zoomed(c, () => {
        c.fillStyle = "#1c3a57";
        c.fill(landPath);
        c.strokeStyle = "#34567a";
        c.lineWidth = 1 / transform.k;
        c.stroke(sphere);
      });
      c.globalAlpha = 1;
    }

    // Fewer lines, each a little stronger, keep about the same look
    const alpha = Math.min(0.5, (0.075 * Math.pow(transform.k, 0.5)) / Math.pow(share, 0.6));
    const count = Math.ceil(chunks.length * share);
    const wrapped = [];
    c.lineWidth = 0.8;
    for (let i = 0; i < count; i++) {
      const { stroke, ends } = chunks[i];
      c.strokeStyle = rgbaCached(stroke, alpha);
      c.beginPath();
      for (let j = 0; j < ends.length; j += 2) {
        const a = ends[j];
        const b = ends[j + 1];
        if (glide > 0 && crosses(a, b)) { wrapped.push(a, b); continue; }
        const x1 = sx(a), y1 = sy(a), x2 = sx(b), y2 = sy(b);
        // Skip lines that are completely off one side when zoomed in
        if ((x1 < 0 && x2 < 0) || (y1 < 0 && y2 < 0) || (x1 > width && x2 > width) || (y1 > height && y2 > height)) continue;
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
      }
      c.stroke();
    }
    c.strokeStyle = rgbaCached(NEUTRAL, alpha);
    strokeWrapped(c, wrapped);

    // Smallest first, so hubs end up on top
    const scale = dotScale();
    for (let i = n - 1; i >= 0; i--) {
      const x = sx(i), y = sy(i), r = radii[i] * scale;
      if (!onScreen(x, y, r)) continue;
      c.fillStyle = colors[i];
      c.beginPath();
      c.arc(x, y, r, 0, 2 * Math.PI);
      c.fill();
    }
    drawHubLabels(c, scale);
  }

  const styles = new Map();
  function rgbaCached(hex, alpha) {
    const key = `${hex}${alpha.toFixed(3)}`;
    if (!styles.has(key)) styles.set(key, rgba(hex, alpha));
    return styles.get(key);
  }

  function label(c, i, scale, taken, strong) {
    const text = nodes[i].city;
    const w = c.measureText(text).width;
    const r = radii[i] * scale;
    const y = sy(i);
    // Right of the dot, or left of it near the right edge
    let x = sx(i) + r + 4;
    if (x + w > width - 4) x = sx(i) - r - 4 - w;
    const box = [x - 3, y - 8, x + w + 3, y + 8];
    if (x < 2 || box[1] < 0 || box[3] > height) return false;
    if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) return false;
    taken.push(box);
    c.lineWidth = 3.5;
    c.lineJoin = "round";
    c.strokeStyle = rgbaCached(SURFACE, strong ? 1 : 0.85);
    c.strokeText(text, x, y);
    c.fillStyle = "#ffffff";
    c.fillText(text, x, y);
    return true;
  }

  // The best connected airports in view, as many as fit without touching
  function drawHubLabels(c, scale) {
    c.font = LABEL_FONT;
    c.textBaseline = "middle";
    const most = Math.round((width < 500 ? 6 : width < 1000 ? 14 : 20) * Math.pow(transform.k, 0.6));
    const reach = Math.min(n, Math.round(40 * transform.k * transform.k));
    const taken = [];
    const named = new Set();
    for (let i = 0; i < reach && taken.length < most; i++) {
      if (named.has(nodes[i].city) || !onScreen(sx(i), sy(i), 0)) continue;
      if (label(c, i, scale, taken, false)) named.add(nodes[i].city);
    }
  }

  function dot(c, i, scale, ring) {
    c.beginPath();
    c.arc(sx(i), sy(i), Math.max(radii[i] * scale, ring ? 3.5 : 2), 0, 2 * Math.PI);
    c.fillStyle = colors[i];
    c.fill();
    if (ring) {
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.75;
      c.stroke();
    }
  }

  // A route keeps its place while you hover; otherwise hovering wins
  function drawTop() {
    const c = over;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    const { route, region } = highlight;
    const scale = dotScale();
    c.font = LABEL_FONT;
    c.textBaseline = "middle";
    base.style.opacity = route || region || hovered !== null ? 0.28 : 1;

    if (route) {
      const ends = route.slice(1).flatMap((stop, i) => [route[i], stop]);
      strokeLinks(c, ends, "#ffffff", 2.25);
      route.forEach((i) => dot(c, i, scale, true));
      const taken = [];
      [...new Set([route[0], route.at(-1), ...route])].forEach((i) => label(c, i, scale, taken, true));
      if (hovered !== null) dot(c, hovered, scale, true);
      return;
    }
    if (hovered !== null) {
      const near = neighbours[hovered];
      const alpha = Math.max(0.3, 0.85 - near.length / 300);
      strokeLinks(c, near.flatMap((i) => [hovered, i]), rgbaCached(colors[hovered], alpha), 1);
      near.forEach((i) => dot(c, i, scale, false));
      dot(c, hovered, scale, true);
      return;
    }
    if (region) {
      const color = REGION_COLORS[region];
      for (const { stroke, ends } of chunks) {
        if (stroke === color) strokeLinks(c, ends, rgbaCached(color, 0.16), 0.8);
      }
      const taken = [];
      const members = nodes.filter((d) => d.region === region);
      members.toReversed().forEach((d) => dot(c, d.index, scale, false));
      members.slice(0, 40).forEach((d) => { if (taken.length < 8) label(c, d.index, scale, taken, true); });
    }
  }

  // --- Hovering -----------------------------------------------------------

  // A quadtree finds the nearest airport without measuring all 3,265. It is
  // only rebuilt when the airports have moved.
  function findHovered() {
    if (!pointer) return null;
    tree ??= quadtree(nodes, (d) => px[d.index], (d) => py[d.index]);
    const [x, y] = transform.invert(pointer);
    return tree.find(x, y, HOVER_REACH / transform.k)?.index ?? null;
  }

  function updateHover() {
    const next = findHovered();
    if (next !== hovered) dirtyTop = true;
    hovered = next;
    onHover(next === null ? null : { index: next, x: sx(next), y: sy(next) });
  }

  // --- The loop -----------------------------------------------------------

  const canTick = () => glide === 0 && glideTo === 0 && settling();
  const settling = () => simulation.alpha() >= simulation.alphaMin();

  function step(now) {
    request = 0;
    const elapsed = now - lastFrame;
    lastFrame = now;

    // Network view only: the map doesn't need the simulation
    const ticking = canTick();
    if (ticking) {
      const started = performance.now();
      simulation.tick();
      place();
      tickTime = performance.now() - started;
    }
    if (glideFrom) {
      const p = Math.min(1, (now - glideFrom.time) / GLIDE_MS);
      const e = easeCubicInOut(p);
      const { transform: t } = glideFrom;
      glide = glideFrom.glide + (glideTo - glideFrom.glide) * e;
      setTransform(zoomIdentity.translate(t.x * (1 - e), t.y * (1 - e)).scale(t.k + (1 - t.k) * e));
      if (p === 1) {
        glide = glideTo;
        glideFrom = null;
      }
      place();
      if (p === 1) showRoute();
    }

    const moving = ticking || glideFrom !== null || gesture;
    // If frames come too slowly while things move, draw fewer connections;
    // the full set comes back as soon as everything is still. The time the
    // simulation took is left out: fewer lines wouldn't help with that.
    if (moving && wasMoving && dirtyBase) {
      const drawing = elapsed - (ticking ? tickTime : 0);
      if (drawing > SLOW_FRAME) detail = Math.max(MIN_DETAIL, detail * 0.8);
      else if (drawing < SLOW_FRAME * 0.75) detail = Math.min(1, detail * 1.04);
    }
    if (wasMoving && !moving && detail < 1) dirtyBase = true;
    wasMoving = moving;

    if (dirtyPointer) updateHover();
    if (dirtyBase) drawBase(moving ? detail : 1);
    if (dirtyTop) drawTop();
    dirtyBase = dirtyTop = dirtyPointer = false;

    // canTick() again: a glide back to the network may have just ended with
    // the simulation still unfinished
    if (moving || canTick()) wake();
  }

  function wake() {
    if (!request) {
      if (!wasMoving) lastFrame = performance.now();
      request = requestAnimationFrame(step);
    }
  }

  // --- Zooming ------------------------------------------------------------

  let gesture = false;
  let gestureEnd = 0;
  const zoom = d3zoom()
    .scaleExtent([1, MAX_ZOOM])
    // One finger scrolls the page as usual; two fingers move the chart
    .filter((e) => (e.type.startsWith("touch") ? e.touches.length > 1 : !e.button))
    .on("start", (e) => {
      clearTimeout(gestureEnd);
      gesture = true;
      if (e.sourceEvent?.type === "mousedown") frame.classList.add("is-dragging");
    })
    .on("zoom", (e) => {
      if (glideFrom) return;
      transform = e.transform;
      dirtyBase = dirtyTop = dirtyPointer = true;
      onZoom(transform.k > 1);
      wake();
    })
    .on("end", () => {
      frame.classList.remove("is-dragging");
      // A wheel is a string of tiny gestures: wait for the last one
      gestureEnd = setTimeout(() => { gesture = false; wake(); }, 120);
    });
  select(frame).call(zoom).on("dblclick.zoom", null);

  function setTransform(t) {
    transform = t;
    frame.__zoom = t;
    onZoom(t.k > 1);
  }

  const zoomTo = (change) => {
    if (still) change(select(frame));
    else change(select(frame).transition().duration(350));
  };

  // Moves the view so the whole route shows, with room for its labels
  function showRoute() {
    const { route } = highlight;
    if (!route || glideFrom || !width) return;
    const [x0, x1] = extent(route, (i) => px[i]);
    const [y0, y1] = extent(route, (i) => py[i]);
    const k = Math.max(1, Math.min(MAX_ROUTE_ZOOM, (width * 0.6) / (x1 - x0 || 1), (height * 0.6) / (y1 - y0 || 1)));
    const target = zoomIdentity.translate(width / 2 - (k * (x0 + x1)) / 2, height / 2 - (k * (y0 + y1)) / 2).scale(k);
    zoomTo((s) => zoom.transform(s, zoom.constrain()(target, [[0, 0], [width, height]], [[0, 0], [width, height]])));
  }

  // While the simulation runs with "reduce motion" on, nothing is drawn: it
  // is worked out in short bursts and the settled network appears directly
  let burst = 0;
  function settleUnseen(done) {
    if (!settling()) { place(); wake(); done(); return; }
    simulation.tick(12);
    burst = setTimeout(() => settleUnseen(done), 0);
  }

  return {
    resize,
    start(done) {
      if (still) settleUnseen(done);
      else { done(); wake(); }
    },
    setView(view) {
      const target = view === "map" ? 1 : 0;
      if (target === glideTo) return;
      glideTo = target;
      if (still) {
        glide = target;
        setTransform(zoomIdentity);
        place();
        showRoute();
      } else {
        select(frame).interrupt();
        glideFrom = { time: performance.now(), glide, transform };
      }
      wake();
    },
    setHighlight(next) {
      const newRoute = next.route !== highlight.route;
      highlight = next;
      dirtyTop = true;
      if (newRoute) showRoute();
      wake();
    },
    // At most once per frame, however often the mouse reports
    setPointer(position) {
      pointer = position;
      dirtyPointer = true;
      wake();
    },
    zoomBy: (factor) => zoomTo((s) => zoom.scaleBy(s, factor)),
    zoomReset: () => zoomTo((s) => zoom.transform(s, zoomIdentity)),
    destroy() {
      cancelAnimationFrame(request);
      clearTimeout(burst);
      clearTimeout(gestureEnd);
      select(frame).interrupt().on(".zoom", null);
    },
    // For checking from the console and in tests
    inspect: () => ({
      glide, k: transform.k, detail, alpha: simulation.alpha(), idle: request === 0, hovered,
      at: (i) => [sx(i), sy(i)],
    }),
  };
}
