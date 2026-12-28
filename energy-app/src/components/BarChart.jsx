// BarChart.jsx - every country's energy use in one year, largest first.
// Each bar is split into fossil fuels (left) and low-carbon (right).
// Clicking a bar picks that country for the whole dashboard.
//
// The highlight on hover is pure CSS (.bar-rows in index.css); React state
// is only used for the tooltip. Each row has a full-width hit area with no
// gaps between rows, so moving down the chart never flickers.
//
// Wrapper pattern:
//   ResponsiveBarChart  measures its box with useDimensions
//   BarChart            draws at a fixed width and height
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { scaleBand, scaleLinear, max } from "d3";
import { useDimensions } from "../hooks/useDimensions.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { SOURCES, GROUPS, groupShare, seriesFor, twh, pct } from "../data/sources.js";
import { Tooltip } from "./Tooltip.jsx";

const sumOf = (row, group) =>
  SOURCES.filter((s) => s.group === group).reduce((t, s) => t + row[s.key], 0);

export const ResponsiveBarChart = memo(function ResponsiveBarChart(props) {
  const ref = useRef(null);
  const { width, height } = useDimensions(ref);
  return (
    <div ref={ref} className="chart-fill">
      {width > 0 && height > 0 && <BarChart width={width} height={height} {...props} />}
    </div>
  );
});

//   rows       one row per country for the selected year
//   world      the World's row for the same year
//   country    the selected country ("World" = none highlighted)
//   onCountry  called with a country name when a bar is clicked
export function BarChart({ width, height, rows, world, country, onCountry }) {
  const [hover, setHover] = useState(null);   // the hovered country
  const frameRef = useRef(null);
  const clear = useCallback(() => setHover(null), []);
  useTapAway(frameRef, hover !== null, clear);

  const compact = width < 520;
  const margin = { top: 4, right: compact ? 40 : 56, bottom: 4, left: compact ? 92 : 128 };
  const boundsW = width - margin.left - margin.right;
  const boundsH = height - margin.top - margin.bottom;

  const sorted = useMemo(
    () => [...rows].sort((a, b) => b.primary_energy - a.primary_energy),
    [rows]
  );

  const y = scaleBand()
    .domain(sorted.map((d) => d.country))
    .range([0, boundsH])
    .padding(0.22);
  const x = scaleLinear()
    .domain([0, max(sorted, (d) => d.primary_energy)])
    .range([0, boundsW]);

  const highlight = country !== "World";
  const fontSize = Math.max(9, Math.min(12, y.step() * 0.72));
  const short = (name) =>
    compact ? name.replace("United Arab Emirates", "UAE").replace("United States", "USA").replace("United Kingdom", "UK") : name;

  // Tooltip: the numbers the bar and its label don't give
  const tip = hover && sorted.find((d) => d.country === hover);
  let interactionData = null;
  if (tip) {
    const first = seriesFor(tip.country)[0];
    interactionData = {
      // Clear of the value label, hanging below the row where bars are shorter
      xPos: margin.left + x(tip.primary_energy) + margin.right - 12,
      yPos: margin.top + y(tip.country) + y.step(),
      placement: "below",
      title: `${tip.country}, ${tip.year}`,
      color: GROUPS[groupShare(tip, "fossil") >= 0.5 ? "fossil" : "low"].color,
      rows: [
        ...Object.entries(GROUPS).map(([key, g]) => ({
          key, label: g.label, color: g.color, value: pct(groupShare(tip, key), 1),
        })),
        { key: "world", label: "Share of world energy", value: pct(tip.primary_energy / world.primary_energy, 1) },
        ...(first.year < tip.year
          ? [{
              key: "since",
              label: `Energy use vs ${first.year}`,
              value: `${(tip.primary_energy / first.primary_energy).toFixed(1)}×`,
            }]
          : []),
      ],
      footer: tip.country === country ? "Click to go back to the World" : "Click to explore",
    };
  }

  return (
    <div className="chart-frame" ref={frameRef}>
      <svg width={width} height={height} className="chart bars">
        <g transform={`translate(${margin.left}, ${margin.top})`} className="bar-rows">
          {sorted.map((d) => {
            const fossil = sumOf(d, "fossil");
            const low = sumOf(d, "low");
            const isOn = d.country === country;
            const pick = () => onCountry(isOn ? "World" : d.country);
            return (
              <g
                key={d.country}
                transform={`translate(0, ${y(d.country)})`}
                className={`bar-row${highlight && !isOn ? " dim" : ""}${isOn ? " on" : ""}`}
                onClick={pick}
                onPointerEnter={() => setHover(d.country)}
                onPointerDown={() => setHover(d.country)}
                onPointerLeave={(e) => e.pointerType !== "touch" && clear()}
                onFocus={(e) => e.target.matches(":focus-visible") && setHover(d.country)}
                onBlur={() => setHover((h) => (h === d.country ? null : h))}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  pick();
                }}
                tabIndex={0}
                role="button"
                aria-pressed={isOn}
                aria-label={`${d.country}: ${twh(d.primary_energy)} TWh`}
              >
                {/* Full-width hit area so thin bars are easy to click */}
                <rect x={-margin.left} width={width} y={-y.paddingInner() * y.step() / 2} height={y.step()} className="row-hit" />
                <text x={-8} y={y.bandwidth() / 2} dy="0.32em" textAnchor="end" className="bar-name" fontSize={fontSize}>
                  {short(d.country)}
                </text>
                <rect width={x(fossil)} height={y.bandwidth()} fill={GROUPS.fossil.color} rx={1.5} />
                <rect x={x(fossil)} width={x(low)} height={y.bandwidth()} fill={GROUPS.low.color} rx={1.5} />
                <text x={x(d.primary_energy) + 6} y={y.bandwidth() / 2} dy="0.32em" className="bar-value" fontSize={fontSize - 1}>
                  {twh(d.primary_energy)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
      <Tooltip width={width} height={height} interactionData={interactionData} />
    </div>
  );
}
