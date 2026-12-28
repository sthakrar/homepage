// dots.js - which dot becomes which when the data changes. This is what
// lets the eye follow a dot, and what keeps the connecting line in one
// piece even though the datasets have different numbers of dots.
//
// The page holds a list of dots in the order the line visits them:
//   id       never changes while the dot is on screen
//   home     its place in the original dataset (for Reset)
//   x, y     where it should be
//   from     id of the dot it splits off from when it arrives
//   leaving  true while it shrinks into a neighbour, before it is dropped
export const MIN_DOTS = 3;

let nextId = 0;
const create = (p, home, from) => ({ id: nextId++, home, x: p.x, y: p.y, from });

export const startDots = (points) => points.map((p, i) => create(p, i));
export const present = (dots) => dots.filter((d) => !d.leaving);

// Send every leaving dot to the nearest staying dot along the line, so the
// line has no visible corner left when it is dropped
function settle(dots) {
  return dots.map((d, i) => {
    if (!d.leaving) return d;
    const before = dots.slice(0, i).findLast((o) => !o.leaving);
    const target = before ?? dots.slice(i).find((o) => !o.leaving);
    return { ...d, x: target.x, y: target.y };
  });
}

// New dots start on top of the neighbour before them (or after, for the first)
function withOrigins(dots) {
  return dots.map((d, i) => {
    if (d.from !== null) return d;
    const known = (o) => o.from !== null && !o.leaving;
    const near = dots.slice(0, i).findLast(known) ?? dots.slice(i).find(known);
    return { ...d, from: near?.id };
  });
}

// Spread n items evenly over m places: 0 -> 0 ... n-1 -> m-1
const spread = (i, n, m) => (n < 2 ? 0 : Math.round((i * (m - 1)) / (n - 1)));

// Move to another dataset, matching dots by their order from left to right.
// Surplus dots leave, missing ones arrive, both spread along the line.
export function switchTo(dots, points) {
  const old = present(dots);
  const n = old.length;
  const m = points.length;
  const placeOf = new Map();   // dot id -> index in points
  if (n <= m) old.forEach((d, i) => placeOf.set(d.id, spread(i, n, m)));
  else points.forEach((_, j) => placeOf.set(old[spread(j, m, n)].id, j));

  const next = [];
  let j = 0;
  for (const d of dots) {
    const place = placeOf.get(d.id);
    if (place === undefined) {
      next.push({ ...d, leaving: true });
      continue;
    }
    for (; j < place; j++) next.push(create(points[j], j, null));
    next.push({ ...d, x: points[j].x, y: points[j].y, home: j });
    j++;
  }
  for (; j < m; j++) next.push(create(points[j], j, null));
  return settle(withOrigins(next));
}

// Back to the original data: every dot returns to its own place
export function reset(dots, points) {
  const byHome = new Map(present(dots).map((d) => [d.home, d]));
  const next = points.map((p, i) => {
    const d = byHome.get(i);
    return d ? { ...d, x: p.x, y: p.y } : create(p, i, null);
  });
  return withOrigins(next);
}

// Sorting keeps the line running left to right (equal x keep their order)
export const move = (dots, id, x, y) =>
  settle(dots.map((d) => (d.id === id ? { ...d, x, y } : d))).sort((a, b) => a.x - b.x);

export const remove = (dots, id) =>
  present(dots).length <= MIN_DOTS
    ? dots
    : settle(dots.map((d) => (d.id === id ? { ...d, leaving: true } : d)));

export const drop = (dots, id) => dots.filter((d) => d.id !== id);

export const isChanged = (dots, points) => {
  const now = present(dots);
  return now.length !== points.length || now.some((d) => d.x !== points[d.home].x || d.y !== points[d.home].y);
};
