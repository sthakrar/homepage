// Tooltip.jsx - the tooltip every chart uses. It is HTML, in a layer the
// same size as the chart and on top of it, so both share one coordinate
// system. The layer ignores the pointer (see .tooltip-layer), so the shapes
// underneath still get their hover events.
//
//   width, height    size of the chart
//   interactionData  what is hovered, or null for no tooltip:
//     xPos, yPos  the anchor, in chart pixels
//     title       heading
//     color       left border, matching the hovered mark
//     rows        [{ key, label, value?, color?, on? }]  on = emphasised
//     footer      optional small print
//     placement   none (default): beside the anchor, on the side with room
//                 "left" or "right": always that side
//                 "below": right of the anchor, hanging down from it
import { useLayoutEffect, useRef } from "react";

const GAP = 12;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function Tooltip({ width, height, interactionData }) {
  const ref = useRef(null);

  // Position after measuring, before the browser paints, so the box can be
  // kept inside the chart whatever its size
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { xPos, yPos, placement } = interactionData;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const below = placement === "below";
    const flip = placement === "left" || (!placement && xPos > width / 2);
    const left = flip ? xPos - GAP - w : xPos + GAP;
    const top = below ? yPos : yPos - h / 2;
    el.style.left = `${clamp(left, 0, Math.max(0, width - w))}px`;
    el.style.top = `${clamp(top, 0, Math.max(0, height - h))}px`;
  });

  if (!interactionData) return null;
  const { title, color, rows, footer } = interactionData;

  return (
    <div className="tooltip-layer" style={{ width, height }}>
      <div ref={ref} className="tooltip" style={{ borderLeftColor: color }} role="status">
        <p className="tooltip-title">{title}</p>
        <ul>
          {rows.map((r) => (
            <li key={r.key} className={r.on ? "on" : undefined}>
              {r.color && <span className="swatch" style={{ background: r.color }} />}
              <span className="tooltip-label">{r.label}</span>
              {r.value !== undefined && <span className="tooltip-value">{r.value}</span>}
            </li>
          ))}
        </ul>
        {footer && <p className="tooltip-footer">{footer}</p>}
      </div>
    </div>
  );
}
