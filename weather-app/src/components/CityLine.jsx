// CityLine.jsx - one city's daily temperatures over the year. The y axis
// covers all 20 cities, so switching city compares them fairly.
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { bisector, curveMonotoneX, extent, line, scaleLinear, scaleUtc, utcFormat, utcMonth } from "d3";
import { useDimensions } from "../hooks/useDimensions.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { UNITS, degrees } from "../data/units.js";
import { colorOf } from "../data/colors.js";
import { Tooltip } from "./Tooltip.jsx";

const HEIGHT = 230;
const MARGIN = { top: 12, right: 10, bottom: 26, left: 44 };
const nearestDay = bisector((d) => d.date).center;
const fullDate = utcFormat("%-d %B %Y");

export const ResponsiveCityLine = memo(function ResponsiveCityLine(props) {
  const ref = useRef(null);
  const { width } = useDimensions(ref);
  return (
    <div ref={ref} style={{ minHeight: HEIGHT }}>
      {width > 0 && <CityLine width={width} {...props} />}
    </div>
  );
});

//   cities  every city's days (for the shared y axis)
//   row     which city to draw
//   unit    "F" or "C"
export function CityLine({ width, cities, row, unit }) {
  const [index, setIndex] = useState(null);   // the hovered day
  const frameRef = useRef(null);
  const boundsW = width - MARGIN.left - MARGIN.right;
  const boundsH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { city, days } = cities[row];
  const { convert } = UNITS[unit];

  const clear = useCallback(() => setIndex(null), []);
  useTapAway(frameRef, index !== null, clear);

  const { x, y } = useMemo(() => ({
    x: scaleUtc().domain(extent(cities[0].days, (d) => d.date)).range([0, boundsW]),
    y: scaleLinear()
      .domain(extent(cities.flatMap((c) => c.days), (d) => d.temp).map(convert))   // in the chosen unit, for round axis labels
      .range([boundsH, 0])
      .nice(5),
  }), [cities, convert, boundsW, boundsH]);

  const path = useMemo(
    () =>
      line()
        .defined((d) => d.temp !== null)   // leave a gap for missing days
        .x((d) => x(d.date))
        .y((d) => y(convert(d.temp)))
        .curve(curveMonotoneX)(days),
    [days, convert, x, y]
  );

  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setIndex(nearestDay(days, x.invert(e.clientX - box.left)));
  };
  const onKeyDown = (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -30, PageUp: 30 }[e.key];
    if (!by) return;
    e.preventDefault();
    setIndex((i) => Math.max(0, Math.min(days.length - 1, (i ?? 0) + by)));
  };

  const d = index === null ? null : days[Math.min(index, days.length - 1)];
  const known = d && d.temp !== null;

  return (
    <div className="chart-frame" ref={frameRef}>
      <svg width={width} height={HEIGHT} className="chart">
        <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
          {y.ticks(5).map((t) => (
            <g key={t} transform={`translate(0, ${y(t)})`} className={unit === "C" && t === 0 ? "grid zero" : "grid"}>
              <line x2={boundsW} />
              <text x={-8} dy="0.32em" textAnchor="end" className="tick">{t}°</text>
            </g>
          ))}
          {x.ticks(utcMonth.every(width < 560 ? 3 : 1)).map((t) => (
            <text key={+t} x={x(t)} y={boundsH + 18} className="tick">{utcFormat("%b")(t)}</text>
          ))}

          <path d={path} className="city-line" />

          {d && <line className="hover-line" x1={x(d.date)} x2={x(d.date)} y2={boundsH} />}
          {known && <circle className="hover-dot" cx={x(d.date)} cy={y(convert(d.temp))} r={4.5} />}

          <rect
            width={boundsW}
            height={boundsH}
            className="hit"
            tabIndex={0}
            role="application"
            aria-label={`Daily temperatures in ${city}. Use the left and right arrow keys to read a day.`}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={(e) => e.pointerType !== "touch" && clear()}
            onFocus={(e) => e.target.matches(":focus-visible") && setIndex(0)}
            onBlur={clear}
            onKeyDown={onKeyDown}
          />
        </g>
      </svg>
      <Tooltip
        width={width}
        height={HEIGHT}
        interactionData={d && {
          xPos: MARGIN.left + x(d.date),
          yPos: 0,
          title: fullDate(d.date),
          color: known ? colorOf(d.temp) : undefined,
          rows: [known
            ? { key: "t", label: city, value: degrees(d.temp, unit), color: colorOf(d.temp), on: true }
            : { key: "t", label: "No data for this day", value: "" }],
        }}
      />
    </div>
  );
}
