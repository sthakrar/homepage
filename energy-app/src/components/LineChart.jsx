// LineChart.jsx - the rise of low-carbon energy: each low-carbon source's
// share of a country's energy over time, plus their total as a bold line.
// Lines are labelled at their right end instead of with a legend. Hovering
// snaps to the nearest year and highlights the line closest to the pointer.
//
// Wrapper pattern:
//   ResponsiveLineChart  measures its box with useDimensions
//   LineChart            draws at a fixed width and height
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { scaleLinear, line, curveMonotoneX, least, max } from "d3";
import { useDimensions } from "../hooks/useDimensions.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { SOURCES, GROUPS, groupShare, shareOf, pct } from "../data/sources.js";
import { yearTicks, nearestRow, yearForKey } from "./chartParts.jsx";
import { Tooltip } from "./Tooltip.jsx";

// The lines: the low-carbon total, then the four biggest low-carbon sources
export const LINES = [
  { key: "low", label: "All low-carbon", color: GROUPS.low.color, total: true },
  ...["hydro", "nuclear", "wind", "solar"].map((k) => SOURCES.find((s) => s.key === k)),
];

const valueOf = (row, l) => shareOf(row, l.key);

// How close (px) the pointer must be to a line to highlight it
const REACH = 40;

export const ResponsiveLineChart = memo(function ResponsiveLineChart(props) {
  const ref = useRef(null);
  const { width, height } = useDimensions(ref);
  return (
    <div ref={ref} className="chart-fill">
      {width > 0 && height > 0 && <LineChart width={width} height={height} {...props} />}
    </div>
  );
});

//   rows    one country's rows, oldest first
//   year    the dashboard's selected year (drawn as a marker)
//   onYear  called with a year when the chart is clicked
//   active    hovered source or group, shared by the whole dashboard
//   onActive  called with a line's key, or null, on hover
export function LineChart({ width, height, rows, year, onYear, active, onActive }) {
  const [hover, setHover] = useState(null);   // the hovered year
  const frameRef = useRef(null);
  const first = rows[0].year;
  const last = rows.at(-1).year;
  const compact = width < 480;
  const margin = { top: 14, right: compact ? 84 : 112, bottom: 28, left: 40 };
  const boundsW = width - margin.left - margin.right;
  const boundsH = height - margin.top - margin.bottom;

  // Everything that does not depend on hover, so hovering never redoes it
  const { x, y, paths } = useMemo(() => {
    const top = max(rows, (d) => groupShare(d, "low"));
    const x = scaleLinear().domain([first, last]).range([0, boundsW]);
    const y = scaleLinear().domain([0, Math.max(0.1, top)]).range([boundsH, 0]).nice(5);
    const path = (l) =>
      line()
        .x((d) => x(d.year))
        .y((d) => y(valueOf(d, l)))
        .curve(curveMonotoneX)(rows);
    return { x, y, paths: Object.fromEntries(LINES.map((l) => [l.key, path(l)])) };
  }, [rows, first, last, boundsW, boundsH]);

  // Dim the other lines, but only if the hovered source has a line here
  const activeLine = LINES.find((l) => l.key === active);
  const dim = (l) => (activeLine && l !== activeLine ? " dim" : "");

  // End labels, nudged apart so they never overlap (at least 13px)
  const lastRow = rows.at(-1);
  const labels = LINES.map((l) => ({ line: l, y: y(valueOf(lastRow, l)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 13);
  }

  const hoverRow = hover && rows.find((d) => d.year === hover);

  // Snap to the nearest year, then find the closest line at that year.
  // The card may be scaled down in the pile, so convert to chart pixels.
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = boundsW / box.width;
    const row = nearestRow(x, rows, (e.clientX - box.left) * scale);
    const py = (e.clientY - box.top) * scale;
    const distance = (l) => Math.abs(y(valueOf(row, l)) - py);
    const nearest = least(LINES, distance);
    setHover(row.year);
    onActive(distance(nearest) <= REACH ? nearest.key : null);
  };

  const clear = useCallback(() => {
    setHover(null);
    onActive(null);
  }, [onActive]);
  useTapAway(frameRef, hover !== null, clear);

  // Keyboard: arrows move the hovered year, Enter or Space selects it
  const onKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (hover) onYear(hover);
      return;
    }
    const to = yearForKey(e.key, hover ?? year, first, last);
    if (to === null) return;
    e.preventDefault();
    setHover(to);
  };

  return (
    <div className="chart-frame" ref={frameRef}>
      <svg width={width} height={height} className="chart">
        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {y.ticks(5).map((t) => (
            <g key={t} transform={`translate(0, ${y(t)})`} className="grid">
              <line x2={boundsW} />
              <text x={-8} dy="0.32em" textAnchor="end" className="tick">{pct(t)}</text>
            </g>
          ))}
          {yearTicks(x, boundsW).map((t) => (
            <text key={t} x={x(t)} y={boundsH + 18} textAnchor="middle" className="tick">{t}</text>
          ))}
          <line className="baseline" x2={boundsW} y1={boundsH} y2={boundsH} />

          {year >= first && year <= last && (
            <g transform={`translate(${x(year)}, 0)`} className="year-marker">
              <line y1={-4} y2={boundsH} />
            </g>
          )}

          {/* Thin source lines first, the bold total on top */}
          {[...LINES].reverse().map((l) => (
            <path
              key={l.key}
              d={paths[l.key]}
              className={`line${l.total ? " line-total" : ""}${dim(l)}`}
              stroke={l.color}
            />
          ))}

          {/* End labels */}
          {labels.map(({ line: l, y: labelY }) => (
            <g
              key={l.key}
              className={`end${dim(l)}`}
              onPointerEnter={() => onActive(l.key)}
              onPointerLeave={() => onActive(null)}
            >
              <circle cx={boundsW} cy={y(valueOf(lastRow, l))} r={l.total ? 4 : 3} fill={l.color} />
              <text
                x={boundsW + 8}
                y={labelY}
                dy="0.32em"
                className={l.total ? "end-label end-label-total" : "end-label"}
                fill={l.color}
              >
                {`${l.total ? (compact ? "Total" : "Low-carbon") : l.label} ${pct(valueOf(lastRow, l))}`}
              </text>
            </g>
          ))}

          {hoverRow &&
            LINES.map((l) => (
              <circle
                key={l.key}
                className={`dot${dim(l)}`}
                cx={x(hover)}
                cy={y(valueOf(hoverRow, l))}
                r={3.5}
                fill="#fff"
                stroke={l.color}
                strokeWidth={2}
              />
            ))}

          <rect
            width={boundsW}
            height={boundsH}
            className="hit"
            tabIndex={0}
            role="slider"
            aria-label="Year"
            aria-valuemin={first}
            aria-valuemax={last}
            aria-valuenow={hover ?? year}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={(e) => e.pointerType !== "touch" && clear()}
            onFocus={(e) => e.target.matches(":focus-visible") && setHover(year)}
            onBlur={clear}
            onKeyDown={onKeyDown}
            onClick={() => hover && onYear(hover)}
          />
        </g>
      </svg>

      <Tooltip
        width={width}
        height={height}
        interactionData={hoverRow && {
          xPos: margin.left + x(hover),
          yPos: 0,
          title: hover,
          color: activeLine?.color,
          rows: LINES.map((l) => ({
            key: l.key,
            label: l.label,
            color: l.color,
            on: l === activeLine,
            value: pct(valueOf(hoverRow, l), 1),
          })),
          footer: "Share of all energy used · click to select",
        }}
      />
    </div>
  );
}
