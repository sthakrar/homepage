// Playground.jsx - the scatterplot: axes, dots, connecting line, regression
// line and misses. It works out where everything should be and handles the
// pointer and keyboard; animated.jsx does the moving.
import { useId, useRef, useState } from "react";
import { scaleLinear } from "d3";
import { useMotionValue } from "motion/react";
import { useDimensions } from "../hooks/useDimensions.js";
import { ConnectingLine, Dot, FitLine, useFitLine, useSpringTo } from "./animated.jsx";
import { Tooltip } from "./Tooltip.jsx";

const REACH = 24;        // how close (px) the pointer must be to a dot
const DRAG_START = 3;    // px of movement before a press becomes a drag
const clamp = (v) => Math.min(10, Math.max(0, v));
const round = (v) => Math.round(v * 100) / 100;

export function ResponsivePlayground(props) {
  const ref = useRef(null);
  const { width } = useDimensions(ref);
  return <div ref={ref}>{width > 0 && <Playground width={width} {...props} />}</div>;
}

//   dots        every dot, in line order (see data/dots.js)
//   fit         the regression of the present dots, or null
//   before      the original regression once the data was changed, or null
//   showMisses  draw the squares
//   selected    id of the dot last pressed or focused, or null
//   still       no animation (reduced motion)
export function Playground({ width, dots, fit, before, showMisses, selected, still, onSelect, onMove, onRemove, onGone }) {
  const [hover, setHover] = useState(null);     // id under the pointer
  const [dragging, setDragging] = useState(null);
  const press = useRef(null);   // { id, dx, dy, startX, startY, moved }
  const frameRef = useRef(null);
  const svgRef = useRef(null);
  const clipId = useId();

  const compact = width < 480;
  const margin = { top: 12, right: 12, bottom: 34, left: 34 };
  const height = Math.round(Math.min(520, Math.max(300, width * 0.78)));
  const x = scaleLinear([0, 10], [margin.left, width - margin.right]);
  const y = scaleLinear([0, 10], [height - margin.bottom, margin.top]);
  const ticks = x.ticks(compact ? 5 : 10);

  // Shared by the moving parts
  const [live] = useState(() => new Map());
  const tick = useMotionValue(0);
  const line = useFitLine(fit, { still, dragging: dragging !== null });
  const misses = useSpringTo(showMisses ? 1 : 0, { still });

  const present = dots.filter((d) => !d.leaving);
  // Keep the page order steady while dragging, so keyboard focus isn't lost
  const byId = [...dots].sort((a, b) => a.id - b.id);

  const pointerAt = (e) => {
    const box = svgRef.current.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  // The nearest dot within reach: fair to dots that overlap
  const dotAt = ([mx, my]) => {
    let best = null;
    let bestDistance = REACH;
    for (const d of present) {
      const distance = Math.hypot(x(d.x) - mx, y(d.y) - my);
      if (distance < bestDistance) [best, bestDistance] = [d, distance];
    }
    return best;
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const at = pointerAt(e);
    const d = dotAt(at);
    onSelect(d ? d.id : null);
    setHover(d ? d.id : null);
    if (!d) return;
    svgRef.current.setPointerCapture(e.pointerId);
    press.current = { id: d.id, dx: x(d.x) - at[0], dy: y(d.y) - at[1], startX: at[0], startY: at[1], moved: false };
  };
  const onPointerMove = (e) => {
    const at = pointerAt(e);
    const p = press.current;
    if (!p) {
      if (e.pointerType !== "touch") setHover(dotAt(at)?.id ?? null);
      return;
    }
    if (!p.moved && Math.hypot(at[0] - p.startX, at[1] - p.startY) < DRAG_START) return;
    p.moved = true;
    setDragging(p.id);
    onMove(p.id, round(clamp(x.invert(at[0] + p.dx))), round(clamp(y.invert(at[1] + p.dy))));
  };
  const onPointerUp = (e) => {
    press.current = null;
    setDragging(null);
    if (e.pointerType === "touch") setHover(null);
  };
  const removeDot = (id) => {
    onRemove(id);
    setHover(null);
  };
  const onDoubleClick = (e) => {
    const d = dotAt(pointerAt(e));
    if (d) removeDot(d.id);
  };

  // Keyboard: arrows move a dot (Shift for bigger steps), Delete removes it
  const onKeyDown = (e, d) => {
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      frameRef.current.focus();   // the dot is about to disappear
      removeDot(d.id);
      return;
    }
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault();
    const step = e.shiftKey ? 1 : 0.1;
    onMove(d.id, round(clamp(d.x + by[0] * step)), round(clamp(d.y + by[1] * step)));
  };

  const shown = present.find((d) => d.id === (dragging ?? hover));
  let interactionData = null;
  if (shown) {
    const predicted = fit && fit.slope * shown.x + fit.intercept;
    const miss = fit && shown.y - predicted;
    interactionData = {
      xPos: x(shown.x) + (x(shown.x) > width / 2 ? -6 : 6),
      yPos: y(shown.y),
      title: `x ${shown.x.toFixed(1)}, y ${shown.y.toFixed(1)}`,
      color: "var(--accent)",
      rows: fit
        ? [
            { key: "line", label: "The line says", value: predicted.toFixed(1) },
            { key: "miss", label: "Missed by", value: Math.abs(miss).toFixed(1), color: "var(--miss)", on: true },
          ]
        : [],
    };
  }

  return (
    <div className="chart-frame" ref={frameRef} tabIndex={-1}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className={`chart playground${dragging !== null ? " is-dragging" : hover !== null ? " is-over" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => !press.current && setHover(null)}
        onDoubleClick={onDoubleClick}
      >
        <clipPath id={clipId}>
          <rect x={x(0)} y={y(10)} width={x(10) - x(0)} height={y(0) - y(10)} />
        </clipPath>

        {ticks.map((t) => (
          <g key={t} className="grid">
            <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(10)} />
            <line x1={x(0)} x2={x(10)} y1={y(t)} y2={y(t)} />
            <text x={x(t)} y={y(0) + 18} textAnchor="middle" className="tick">{t}</text>
            <text x={x(0) - 9} y={y(t)} dy="0.32em" textAnchor="end" className="tick">{t}</text>
          </g>
        ))}
        <text x={x(10)} y={y(0) + 31} textAnchor="end" className="tick axis-name">x</text>
        <text x={x(0) - 9} y={y(10) + 14} textAnchor="end" className="tick axis-name">y</text>

        <g clipPath={`url(#${clipId})`}>
          <ConnectingLine order={dots.map((d) => d.id)} live={live} tick={tick} x={x} y={y} />
          {before && (
            <line className="before-line" x1={x(0)} x2={x(10)} y1={y(before.intercept)} y2={y(before.intercept + before.slope * 10)} />
          )}
          <FitLine line={line} x={x} y={y} hidden={!fit} />
        </g>

        {byId.map((d) => (
          <Dot
            key={d.id}
            dot={d}
            live={live}
            tick={tick}
            line={line}
            misses={misses}
            x={x}
            y={y}
            dragging={dragging === d.id}
            active={selected === d.id || hover === d.id}
            still={still}
            onGone={onGone}
            tabIndex={0}
            role="button"
            aria-label={`Dot at x ${d.x.toFixed(1)}, y ${d.y.toFixed(1)}. Arrow keys move it, Delete removes it.`}
            onKeyDown={(e) => onKeyDown(e, d)}
            onFocus={(e) => {
              if (!e.target.matches(":focus-visible")) return;
              onSelect(d.id);
              setHover(d.id);
            }}
            onBlur={() => setHover((h) => (h === d.id && !press.current ? null : h))}
          />
        ))}
      </svg>
      <Tooltip width={width} height={height} interactionData={interactionData} />
    </div>
  );
}
