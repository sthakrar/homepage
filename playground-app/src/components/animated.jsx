// animated.jsx - the moving parts. All animation code lives here, in small
// pieces; Playground.jsx only says where things should be.
//
// Positions are "motion values": numbers that Motion updates on every frame
// without re-rendering React. Each dot owns its x and y (in data units) and
// adds them to `live`, a shared Map. The connecting line and the squares
// read those live positions, so they stay attached to the dots mid-flight.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from "motion/react";

export const SPRING = { type: "spring", stiffness: 110, damping: 15 };
// Follows the pointer closely while a dot is dragged
const QUICK = { type: "spring", stiffness: 420, damping: 32 };
// No overshoot, for numbers that must not pass 1
const CALM = { type: "spring", stiffness: 110, damping: 24 };

// A motion value that springs to `target` whenever it changes. A new target
// mid-way keeps the current speed, so fast clicks feel like one movement.
export function useSpringTo(target, { still, spring = SPRING } = {}) {
  const value = useMotionValue(target);
  useEffect(() => {
    if (still) {
      value.jump(target);
      return;
    }
    const controls = animate(value, target, spring);
    return () => controls.stop();
  }, [value, target, still, spring]);
  return value;
}

// The regression line, as its height at x = 0 and at x = 10
export function useFitLine(fit, { still, dragging }) {
  // With no line to draw, stay where the last one was
  const last = useRef(fit);
  if (fit) last.current = fit;
  const { slope, intercept } = last.current;
  const spring = dragging ? QUICK : SPRING;
  const left = useSpringTo(intercept, { still, spring });
  const right = useSpringTo(intercept + slope * 10, { still, spring });
  return { left, right };
}

export function FitLine({ line, x, y, hidden }) {
  const y1 = useTransform(() => y(line.left.get()));
  const y2 = useTransform(() => y(line.right.get()));
  return <motion.line className={`fit-line${hidden ? " is-hidden" : ""}`} x1={x(0)} x2={x(10)} y1={y1} y2={y2} />;
}

//   order  dot ids, in the order the line visits them
//   tick   changes whenever any dot moves
export function ConnectingLine({ order, live, tick, x, y }) {
  const d = useMotionValue("");
  const draw = () => {
    const points = order.map((id) => live.get(id)).filter(Boolean);
    d.set(points.map((p, i) => `${i ? "L" : "M"}${x(p.x.get())},${y(p.y.get())}`).join(""));
  };
  useMotionValueEvent(tick, "change", draw);
  useLayoutEffect(draw);
  return <motion.path className="connect" d={d} />;
}

//   dot       { id, x, y, from, leaving } from data/dots.js
//   line      the live regression line, from useFitLine
//   misses    0 to 1: how far the squares have grown
//   dragging  the pointer is holding this dot
//   still     no animation (reduced motion)
//   onGone    called when a leaving dot has finished
export function Dot({ dot, live, tick, line, misses, x, y, dragging, still, active, onGone, ...focus }) {
  // Where it starts: on the neighbour it splits off from, or in place
  const [start] = useState(() => {
    const parent = live.get(dot.from);
    return parent ? { x: parent.x.get(), y: parent.y.get(), size: 0 } : { x: dot.x, y: dot.y, size: 1 };
  });
  const px = useMotionValue(start.x);
  const py = useMotionValue(start.y);
  const size = useMotionValue(start.size);

  useLayoutEffect(() => {
    live.set(dot.id, { x: px, y: py });
    tick.set(tick.get() + 1);
    return () => {
      live.delete(dot.id);
      tick.set(tick.get() + 1);
    };
  }, [dot.id, live, tick, px, py]);
  const moved = () => tick.set(tick.get() + 1);
  useMotionValueEvent(px, "change", moved);
  useMotionValueEvent(py, "change", moved);

  // Held by the pointer: be exactly there. Otherwise: spring there.
  useEffect(() => {
    if (dragging || still) {
      px.jump(dot.x);
      py.jump(dot.y);
      return;
    }
    const a = animate(px, dot.x, SPRING);
    const b = animate(py, dot.y, SPRING);
    return () => {
      a.stop();
      b.stop();
    };
  }, [px, py, dot.x, dot.y, dragging, still]);

  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    const target = dot.leaving ? 0 : 1;
    if (still) {
      size.jump(target);
      if (dot.leaving) gone.current(dot.id);
      return;
    }
    let cancelled = false;
    const controls = animate(size, target, CALM);
    if (dot.leaving) controls.then(() => !cancelled && gone.current(dot.id));
    return () => {
      cancelled = true;
      controls.stop();
    };
  }, [dot.id, dot.leaving, size, still]);

  const cx = useTransform(() => x(px.get()));
  const cy = useTransform(() => y(py.get()));
  const r = useTransform(() => 7 * Math.max(0, size.get()));

  // The miss: a square whose side is the gap between the dot and the line.
  // It opens towards the middle of the chart so it stays in view.
  const side = dot.x > 5 ? -1 : 1;
  const square = useTransform(() => {
    const at = px.get();
    const top = y(py.get());
    const onLine = y(line.left.get() + ((line.right.get() - line.left.get()) * at) / 10);
    const h = (onLine - top) * misses.get() * Math.max(0, size.get());
    const w = Math.abs(h) * side;
    return `M${x(at)},${top}v${h}h${w}v${-h}z`;
  });

  return (
    <g className={`dot${active ? " is-active" : ""}${dot.leaving ? " is-leaving" : ""}`} {...(dot.leaving ? {} : focus)}>
      <motion.path className="miss" d={square} />
      <motion.circle className="dot-hit" cx={cx} cy={cy} r={18} />
      <motion.circle className="dot-mark" cx={cx} cy={cy} r={r} />
    </g>
  );
}

// A number that counts to its new value
export function Counter({ value, digits = 3, still }) {
  const live = useSpringTo(value ?? 0, { still, spring: CALM });
  const text = useTransform(() => {
    const s = live.get().toFixed(digits);
    return Number(s) === 0 ? (0).toFixed(digits) : s;   // never "-0.000"
  });
  return value === null ? <span>–</span> : <motion.span>{text}</motion.span>;
}

// The bar under R²: empty at 0, full at 1
export function Meter({ value, before, still }) {
  const live = useSpringTo(value ?? 0, { still, spring: CALM });
  const width = useTransform(() => `${Math.min(1, Math.max(0, live.get())) * 100}%`);
  return (
    <div className="meter" aria-hidden="true">
      <motion.div className="meter-fill" style={{ width }} />
      {before !== null && <i className="meter-before" style={{ left: `${before * 100}%` }} />}
    </div>
  );
}
