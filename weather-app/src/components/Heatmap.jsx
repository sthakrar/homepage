// Heatmap.jsx - one row per city (north to south), one column per week.
// While `cells` is null it draws the same grid in pulsing grey, so nothing
// moves when the data arrives.
//
// The 1,040 squares are drawn once by <Cells>, which is memoised. Hovering
// only changes the outline, the labels and the tooltip on top of them.
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { scaleBand, utcFormat, utcMonths } from "d3";
import { useDimensions } from "../hooks/useDimensions.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { CITIES, FIRST_SOUTH } from "../data/cities.js";
import { colorOf } from "../data/colors.js";
import { WEEKS, weekLabel } from "../data/openMeteo.js";
import { degrees, difference } from "../data/units.js";
import { Tooltip } from "./Tooltip.jsx";

const EQUATOR_GAP = 20;   // extra space between the hemispheres
const clamp = (v, hi) => Math.max(0, Math.min(hi, v));

export function ResponsiveHeatmap(props) {
  const ref = useRef(null);
  const { width } = useDimensions(ref);
  return <div ref={ref}>{width > 0 && <Heatmap width={width} {...props} />}</div>;
}

const Cells = memo(function Cells({ cells, x, y }) {
  return (
    <g className={cells ? "cells" : "cells is-loading"}>
      {CITIES.map((c, row) =>
        Array.from({ length: WEEKS }, (_, week) => {
          const value = cells?.[row][week];
          return (
            <rect
              key={`${row}-${week}`}
              x={x(week)}
              y={y(row)}
              width={x.bandwidth()}
              height={y.bandwidth}
              fill={value == null ? undefined : colorOf(value)}
              className={value == null ? "empty" : undefined}
              // The pulse travels left to right
              style={cells ? undefined : { animationDelay: `${week * 25}ms` }}
            />
          );
        })
      )}
    </g>
  );
});

//   cells     cells[row][week] = mean temperature, or null while loading
//   year      the year shown
//   unit      "F" or "C", for the tooltip
//   selected  row of the city picked for the detail chart
//   onHover   called with a row, or null, as the pointer moves
//   onSelect  called with a row when it is clicked
export function Heatmap({ width, cells, year, unit, selected, onHover, onSelect }) {
  const [hover, setHover] = useState(null);   // { row, week }
  const frameRef = useRef(null);
  const compact = width < 560;
  const margin = { top: 22, right: 0, bottom: 2, left: compact ? 88 : 116 };
  const step = compact ? 19 : 24;
  const boundsW = width - margin.left;
  const boundsH = CITIES.length * step + EQUATOR_GAP;

  const { x, y } = useMemo(() => {
    const x = scaleBand().domain(Array.from({ length: WEEKS }, (_, i) => i)).range([0, boundsW]).paddingInner(0.1);
    const gap = compact ? 1 : 2;
    const y = (row) => row * step + (row >= FIRST_SOUTH ? EQUATOR_GAP : 0);
    y.bandwidth = step - gap;
    return { x, y };
  }, [boundsW, step, compact]);

  const months = useMemo(
    () => utcMonths(new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year, 11, 31))).map((d) => ({
      // Just the first letter on phones
      label: compact ? utcFormat("%b")(d)[0] : utcFormat("%b")(d),
      // Day of the year as a fraction of the 52 columns
      px: ((d - Date.UTC(year, 0, 1)) / 86400000 / 7) * x.step(),
    })),
    [year, x, compact]
  );

  const move = (next) => {
    setHover(next);
    onHover(next ? next.row : null);
  };
  const clear = useCallback(() => {
    setHover(null);
    onHover(null);
  }, [onHover]);
  useTapAway(frameRef, hover !== null, clear);

  const cellAt = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const py = e.clientY - box.top;
    const north = FIRST_SOUTH * step + EQUATOR_GAP / 2;
    const row = Math.floor((py < north ? py : py - EQUATOR_GAP) / step);
    return {
      row: py < north ? clamp(row, FIRST_SOUTH - 1) : Math.max(FIRST_SOUTH, clamp(row, CITIES.length - 1)),
      week: clamp(Math.floor((e.clientX - box.left) / x.step()), WEEKS - 1),
    };
  };

  // Keyboard: arrows move the cell, Enter or Space picks its city
  const onKeyDown = (e) => {
    const at = hover ?? { row: selected, week: 0 };
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(at.row);
      return;
    }
    const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!by) return;
    e.preventDefault();
    move({ row: clamp(at.row + by[0], CITIES.length - 1), week: clamp(at.week + by[1], WEEKS - 1) });
  };

  const value = hover && cells?.[hover.row][hover.week];
  const active = hover?.row ?? selected;
  const equatorY = y(FIRST_SOUTH) - EQUATOR_GAP / 2 - (step - y.bandwidth) / 2;

  let interactionData = null;
  if (hover && cells) {
    const row = cells[hover.row].filter((v) => v != null);
    const average = row.reduce((a, b) => a + b, 0) / row.length;
    const diff = value == null ? 0 : value - average;
    interactionData = {
      xPos: margin.left + x(hover.week) + x.bandwidth() / 2,
      // On phones, below the square so the finger's row stays visible
      yPos: margin.top + y(hover.row) + (compact ? step + 6 : y.bandwidth / 2),
      placement: compact ? "below" : undefined,
      title: CITIES[hover.row].name,
      color: value == null ? undefined : colorOf(value),
      rows: value == null
        ? [{ key: "none", label: "No data for this week", value: "" }]
        : [
            { key: "temp", label: weekLabel(year, hover.week), value: degrees(value, unit), color: colorOf(value), on: true },
            { key: "diff", label: "Against its yearly average", value: difference(diff, unit) },
          ],
    };
  }

  return (
    <div className="chart-frame" ref={frameRef}>
      <svg width={width} height={margin.top + boundsH + margin.bottom} className="chart heatmap">
        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {months.map((m, i) => (
            <text key={i} x={m.px} y={-9} className="tick">{m.label}</text>
          ))}

          {CITIES.map((c, row) => (
            <text
              key={c.name}
              x={-10}
              y={y(row) + y.bandwidth / 2}
              dy="0.32em"
              textAnchor="end"
              className={`city-name${row === active && cells ? " on" : ""}`}
              onClick={() => cells && onSelect(row)}
            >
              {c.name}
            </text>
          ))}

          <Cells cells={cells} x={x} y={y} />

          {/* The hemispheres part here, and the seasons flip */}
          <g className="equator" transform={`translate(0, ${equatorY})`}>
            <text x={-10} dy="0.32em" textAnchor="end">Equator</text>
            <line x2={boundsW} />
          </g>

          {cells && (
            <>
              {/* The city shown in the detail chart */}
              <rect
                className="row-outline"
                x={-2}
                y={y(active) - 2}
                width={boundsW + 2}
                height={y.bandwidth + 4}
                rx={3}
              />
              {hover && (
                <rect
                  className="cell-outline"
                  x={x(hover.week) - 1}
                  y={y(hover.row) - 1}
                  width={x.bandwidth() + 2}
                  height={y.bandwidth + 2}
                  rx={2}
                />
              )}
              {/* Pointer surface on top: it has no gaps, so no flicker */}
              <rect
                width={boundsW}
                height={boundsH}
                className="hit"
                tabIndex={0}
                role="application"
                aria-label={`Heatmap of weekly temperatures in ${year}. Use the arrow keys to read a week and Enter to pick a city.`}
                onPointerMove={(e) => move(cellAt(e))}
                onPointerDown={(e) => move(cellAt(e))}
                onPointerLeave={(e) => e.pointerType !== "touch" && clear()}
                onFocus={(e) => e.target.matches(":focus-visible") && move({ row: selected, week: 0 })}
                onBlur={clear}
                onKeyDown={onKeyDown}
                onClick={(e) => onSelect(cellAt(e).row)}
              />
            </>
          )}
        </g>
      </svg>
      <Tooltip width={width} height={margin.top + boundsH + margin.bottom} interactionData={interactionData} />
    </div>
  );
}
