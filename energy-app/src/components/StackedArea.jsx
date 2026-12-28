// StackedArea.jsx - one country's energy use by source over time, as
// stacked areas. Shows either TWh or each source's share of the total.
//
// Wrapper pattern:
//   ResponsiveStackedArea  measures its box with useDimensions and passes
//                          width and height down
//   StackedArea            draws at a fixed width and height
//
// Hovering shows the values for the nearest year and highlights the source
// under the pointer, here and on the other charts. Clicking picks the year
// for the whole dashboard (the donut and the bar chart follow it).
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { scaleLinear, stack, area, curveMonotoneX, max } from "d3";
import { useDimensions } from "../hooks/useDimensions.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { SOURCES, isActive, itemOf, twh, pct } from "../data/sources.js";
import { yearTicks, nearestRow, yearForKey } from "./chartParts.jsx";
import { Tooltip } from "./Tooltip.jsx";

const MARGIN = { top: 14, right: 14, bottom: 28, left: 46 };

export const ResponsiveStackedArea = memo(function ResponsiveStackedArea(props) {
  const ref = useRef(null);
  const { width, height } = useDimensions(ref);
  return (
    <div ref={ref} className="chart-fill">
      {width > 0 && height > 0 && <StackedArea width={width} height={height} {...props} />}
    </div>
  );
});

//   rows    one country's rows, oldest first
//   mode    "twh" or "share"
//   year    the dashboard's selected year (drawn as a marker)
//   onYear  called with a year when the chart is clicked
//   active    hovered source or group, shared by the whole dashboard
//   onActive  called with a source key, or null, on hover
export function StackedArea({ width, height, rows, mode, year, onYear, active, onActive }) {
  const [hover, setHover] = useState(null);   // the hovered year
  const frameRef = useRef(null);
  const first = rows[0].year;
  const last = rows.at(-1).year;
  const boundsW = width - MARGIN.left - MARGIN.right;
  const boundsH = height - MARGIN.top - MARGIN.bottom;
  const asShare = mode === "share";

  // Everything that does not depend on hover, so hovering never redoes it
  const { x, y, layers, paths } = useMemo(() => {
    const values = rows.map((d) =>
      Object.fromEntries([
        ["year", d.year],
        ...SOURCES.map((s) => [s.key, asShare ? d[s.key] / d.primary_energy : d[s.key]]),
      ])
    );
    const layers = stack().keys(SOURCES.map((s) => s.key))(values);
    const x = scaleLinear().domain([first, last]).range([0, boundsW]);
    const top = asShare ? 1 : max(layers.at(-1), (d) => d[1]);
    const y = scaleLinear().domain([0, top]).range([boundsH, 0]).nice(5);
    const path = area()
      .x((d) => x(d.data.year))
      .y0((d) => y(d[0]))
      .y1((d) => y(d[1]))
      .curve(curveMonotoneX);
    return { x, y, layers, paths: layers.map((l) => path(l)) };
  }, [rows, first, last, asShare, boundsW, boundsH]);

  const fmtY = asShare ? (v) => pct(v) : (v) => twh(v);
  const hoverRow = hover && rows.find((d) => d.year === hover);

  // Snap to the nearest year, then find the layer under the pointer there.
  // The card may be scaled down in the pile, so convert to chart pixels.
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = boundsW / box.width;
    const row = nearestRow(x, rows, (e.clientX - box.left) * scale);
    const value = y.invert((e.clientY - box.top) * scale);
    const i = rows.indexOf(row);
    const layer = layers.find((l) => value >= l[i][0] && value < l[i][1]);
    setHover(row.year);
    onActive(layer ? layer.key : null);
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
        <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
          {/* Gridlines and y labels */}
          {y.ticks(5).map((t) => (
            <g key={t} transform={`translate(0, ${y(t)})`} className="grid">
              <line x2={boundsW} />
              <text x={-8} dy="0.32em" textAnchor="end" className="tick">{fmtY(t)}</text>
            </g>
          ))}

          {layers.map((layer, i) => (
            <path
              key={layer.key}
              d={paths[i]}
              fill={SOURCES[i].color}
              className={active && !isActive(active, SOURCES[i]) ? "layer dim" : "layer"}
            />
          ))}

          {/* x labels */}
          {yearTicks(x, boundsW).map((t) => (
            <text key={t} x={x(t)} y={boundsH + 18} textAnchor="middle" className="tick">{t}</text>
          ))}
          <line className="baseline" x2={boundsW} y1={boundsH} y2={boundsH} />

          {/* Selected year */}
          {year >= first && year <= last && (
            <g transform={`translate(${x(year)}, 0)`} className="year-marker">
              <line y1={-4} y2={boundsH} />
            </g>
          )}

          {/* Hovered year */}
          {hoverRow && (
            <line className="hover-line" x1={x(hover)} x2={x(hover)} y1={0} y2={boundsH} />
          )}

          {/* Pointer surface on top */}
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
          xPos: MARGIN.left + x(hover),
          yPos: 0,
          title: hover,
          color: itemOf(active)?.color,
          rows: [...SOURCES].reverse().map((s) => ({
            key: s.key,
            label: s.label,
            color: s.color,
            on: isActive(active, s),
            value: asShare
              ? pct(hoverRow[s.key] / hoverRow.primary_energy, 1)
              : `${twh(hoverRow[s.key])} TWh`,
          })),
          footer: `Total ${twh(hoverRow.primary_energy)} TWh · click to select`,
        }}
      />
    </div>
  );
}
