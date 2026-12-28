// chartParts.jsx - small pieces shared by the time charts (stacked area
// and line chart): year ticks, snapping the pointer to a year, and moving
// the hovered year with the keyboard.
import { bisector } from "d3";

// Decade ticks; every 20 years when the chart is narrow
export function yearTicks(x, boundsW) {
  const [from, to] = x.domain();
  const step = boundsW < 420 ? 20 : 10;
  const ticks = [];
  for (let t = Math.ceil(from / step) * step; t <= to; t += step) ticks.push(t);
  return ticks;
}

// The row whose year is nearest to a pixel position. Rows are sorted by
// year, so a binary search finds it.
const bisectYear = bisector((d) => d.year).center;
export const nearestRow = (x, rows, px) => rows[bisectYear(rows, x.invert(px))];

// The year a key press moves to from `year`, or null for any other key
export function yearForKey(key, year, first, last) {
  const to = {
    ArrowLeft: year - 1,
    ArrowDown: year - 1,
    ArrowRight: year + 1,
    ArrowUp: year + 1,
    PageDown: year - 10,
    PageUp: year + 10,
    Home: first,
    End: last,
  }[key];
  return to === undefined ? null : Math.min(last, Math.max(first, to));
}
