// Donut.jsx - one country's energy mix in one year. The main ring has one
// slice per source; a thin outer ring splits the same total into fossil
// fuels and low-carbon. The centre shows the total, or the hovered item.
// The tooltip adds what the centre doesn't say: how that share compares
// with the start of the data and with the world.
//
// Wrapper pattern:
//   ResponsiveDonut  measures its box with useDimensions
//   Donut            draws at a fixed width and height
import { memo, useCallback, useRef, useState } from "react";
import { pie, arc } from "d3";
import { useDimensions } from "../hooks/useDimensions.js";
import { useTapAway } from "../hooks/useTapAway.js";
import { SOURCES, GROUPS, groupShare, isActive, itemOf, shareOf, twh, pct } from "../data/sources.js";
import { Tooltip } from "./Tooltip.jsx";

// Change between two shares, in percentage points: "+2.5 pts"
const points = (from, to) => {
  const v = ((to - from) * 100).toFixed(1);
  return `${Number(v) > 0 ? "+" : ""}${Number(v) === 0 ? "0.0" : v} pts`;
};

export const ResponsiveDonut = memo(function ResponsiveDonut(props) {
  const ref = useRef(null);
  const { width, height } = useDimensions(ref);
  return (
    <div ref={ref} className="chart-fill">
      {width > 0 && height > 0 && <Donut width={width} height={height} {...props} />}
    </div>
  );
});

//   row       the selected country's row for the selected year
//   first, last  the country's first and last rows, to compare with
//   world     the World's row for the same year (null when showing the World)
//   active    key of the hovered source or group (or null)
//   onActive  called with that key, or null, on hover
export function Donut({ width, height, row, first, last, world, active, onActive }) {
  // `active` can come from any chart; `tip` is only set by this one, so the
  // tooltip opens here and nowhere else
  const [tip, setTip] = useState(null);
  const frameRef = useRef(null);

  const clear = useCallback(() => {
    setTip(null);
    onActive(null);
  }, [onActive]);
  useTapAway(frameRef, tip !== null, clear);

  const show = (key) => {
    setTip(key);
    onActive(key);
  };
  // The same handlers for slices and the outer ring. Leaving is handled by
  // the group around them, so crossing the thin gaps never flickers.
  const hoverProps = (key) => ({
    onPointerEnter: () => show(key),
    onPointerDown: () => show(key),
    onFocus: (e) => e.target.matches(":focus-visible") && show(key),
    onBlur: () => tip === key && clear(),
    tabIndex: 0,
    role: "img",
    "aria-label": `${itemOf(key).label}: ${pct(shareOf(row, key), 1)}`,
  });

  const outer = Math.max(40, Math.min(width, height) / 2 - 6);
  const ringGap = 10;
  const radius = outer - ringGap;
  const inner = radius * 0.62;

  const slices = pie()
    .value((s) => row[s.key])
    .sort(null)
    .padAngle(0.006)(SOURCES.filter((s) => row[s.key] > 0));

  const sliceArc = arc().innerRadius(inner).outerRadius(radius).cornerRadius(2);
  const activeArc = arc().innerRadius(inner).outerRadius(radius + 4).cornerRadius(2);

  // Outer ring: fossil vs low-carbon (sources are ordered fossil first)
  const fossil = groupShare(row, "fossil");
  const fossilEnd = 2 * Math.PI * (fossil / (fossil + groupShare(row, "low")));
  const ring = arc().innerRadius(outer - 4).outerRadius(outer);
  const rings = [
    { key: "fossil", start: 0, end: fossilEnd },
    { key: "low", start: fossilEnd, end: 2 * Math.PI },
  ];

  // Wider than the ring you see, so it is easy to hit
  const ringHit = arc().innerRadius(radius).outerRadius(outer + 6);

  const gapFill = arc().innerRadius(inner).outerRadius(outer + 6);

  const hovered = itemOf(active);
  const share = hovered && shareOf(row, active);

  // Tooltip: anchored on the middle of the slice or ring segment
  let interactionData = null;
  const slice = slices.find((s) => s.data.key === tip);
  const segment = rings.find((r) => r.key === tip);
  if (slice || segment) {
    const [cx, cy] = slice
      ? sliceArc.centroid(slice)
      : ring.centroid({ startAngle: segment.start, endAngle: segment.end });
    const then = row.year === first.year ? last : first;
    const [from, to] = then.year < row.year ? [then, row] : [row, then];
    interactionData = {
      xPos: width / 2 + cx,
      yPos: height / 2 + cy,
      placement: cx < 0 ? "left" : "right",   // outwards, clear of the centre
      title: itemOf(tip).label,
      color: itemOf(tip).color,
      rows: [
        { key: "then", label: `Share in ${then.year}`, value: pct(shareOf(then, tip), 1) },
        {
          key: "change",
          label: `Change ${from.year}-${to.year}`,
          value: points(shareOf(from, tip), shareOf(to, tip)),
          on: true,
        },
        ...(world
          ? [{ key: "world", label: `World share in ${row.year}`, value: pct(shareOf(world, tip), 1) }]
          : []),
      ],
    };
  }

  return (
    <div className="chart-frame" ref={frameRef}>
      <svg width={width} height={height} className="chart donut">
        <g transform={`translate(${width / 2}, ${height / 2})`}>
          <g onPointerLeave={(e) => e.pointerType !== "touch" && clear()}>
            {/* Fills the gaps between slices */}
            <path d={gapFill({ startAngle: 0, endAngle: 2 * Math.PI })} className="ring-hit" />
            {rings.map((r) => (
              <path
                key={r.key}
                d={ring({ startAngle: r.start, endAngle: r.end, padAngle: 0.01 })}
                fill={GROUPS[r.key].color}
                className={active && active !== r.key ? "ring dim" : active ? "ring on" : "ring"}
              />
            ))}
            {rings.map((r) => (
              <path
                key={`${r.key}-hit`}
                d={ringHit({ startAngle: r.start, endAngle: r.end })}
                className="ring-hit"
                {...hoverProps(r.key)}
              />
            ))}

            {slices.map((s) => (
              <path
                key={s.data.key}
                d={(s.data.key === active ? activeArc : sliceArc)(s)}
                fill={s.data.color}
                className={active && !isActive(active, s.data) ? "slice dim" : "slice"}
                {...hoverProps(s.data.key)}
              />
            ))}
          </g>

          {hovered ? (
            <>
              <text className="donut-big" dy="0.1em" textAnchor="middle">
                {pct(share, 1)}
              </text>
              <text className="donut-small" dy="1.9em" textAnchor="middle">
                {hovered.label} · {twh(share * row.primary_energy)} TWh
              </text>
            </>
          ) : (
            <>
              <text className="donut-big" dy="0.1em" textAnchor="middle">
                {twh(row.primary_energy)}
              </text>
              <text className="donut-small" dy="1.9em" textAnchor="middle">
                TWh in {row.year}
              </text>
            </>
          )}
        </g>
      </svg>
      <Tooltip width={width} height={height} interactionData={interactionData} />
    </div>
  );
}
