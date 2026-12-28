// App.jsx - the page. App holds the data and what the reader has chosen:
//   dataset   which dataset the dots started from
//   dots      the dots as they are now, after dragging and removing
//   misses    whether the squares are shown
//   selected  the dot last pressed, for the Remove button
// The regression is worked out from the dots on every render.
import { useCallback, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import ProjectsMenu from "../../shared/ProjectsMenu.jsx";
import { DATASETS } from "./data/datasets.js";
import { fit as fitLine } from "./data/regression.js";
import { MIN_DOTS, drop, isChanged, move, present, remove, reset, startDots, switchTo } from "./data/dots.js";
import { useTapAway } from "./hooks/useTapAway.js";
import { ResponsivePlayground } from "./components/Playground.jsx";
import { Counter, Meter } from "./components/animated.jsx";

// Which page this is, for the Projects menu
const PAGE = "playground";

export default function App() {
  const [dataset, setDataset] = useState(DATASETS[0]);
  const [dots, setDots] = useState(() => startDots(DATASETS[0].points));
  const [misses, setMisses] = useState(false);
  const [selected, setSelected] = useState(null);
  const still = Boolean(useReducedMotion());

  const now = useMemo(() => present(dots), [dots]);
  const fit = useMemo(() => fitLine(now), [now]);
  const original = useMemo(() => fitLine(dataset.points), [dataset]);
  const changed = isChanged(dots, dataset.points);
  const canRemove = now.length > MIN_DOTS;

  const pick = (next) => {
    setDataset(next);
    setDots((d) => switchTo(d, next.points));
    setSelected(null);
  };
  const removeDot = (id) => {
    setDots((d) => remove(d, id));
    if (canRemove) setSelected(null);
  };
  const onGone = useCallback((id) => setDots((d) => drop(d, id)), []);

  const cardRef = useRef(null);
  const unselect = useCallback(() => setSelected(null), []);
  useTapAway(cardRef, selected !== null, unselect);

  return (
    <>
      <header className="site-header">
        <a className="brand" href="../" aria-label="Sanchit Thakrar, home">ST</a>
        <ProjectsMenu current={PAGE} />
      </header>

      <main className="page">
        <p className="eyebrow">D3 project · Animation</p>
        <h1>Animation - The R² Playground</h1>
        <p className="lede">
          How much of the variation in y can a straight line explain? R² answers
          with a number from 0 to 1. Move the data and watch it respond.
        </p>

        <section className="card" ref={cardRef} aria-labelledby="dataset-title">
          <div className="segmented" role="group" aria-label="Dataset">
            {DATASETS.map((d) => (
              <button key={d.key} type="button" aria-pressed={d === dataset} onClick={() => pick(d)}>
                {d.label}
              </button>
            ))}
          </div>

          <header className="card-titles">
            <h2 id="dataset-title">{dataset.label}</h2>
            <p className="card-sub">{dataset.lesson}</p>
          </header>

          <div className="card-body">
            <ResponsivePlayground
              dots={dots}
              fit={fit}
              before={changed ? original : null}
              showMisses={misses}
              selected={selected}
              still={still}
              onSelect={setSelected}
              onMove={(id, x, y) => setDots((d) => move(d, id, x, y))}
              onRemove={removeDot}
              onGone={onGone}
            />

            <aside className="panel">
              <div>
                <span className="stat-label">R²</span>
                <p className="stat-big"><Counter value={fit?.r2 ?? null} still={still} /></p>
                <Meter value={fit?.r2 ?? null} before={changed ? original.r2 : null} still={still} />
                <p className="stat-note">
                  {changed ? `Was ${original.r2.toFixed(3)} before your changes` : "0 = no fit, 1 = perfect fit"}
                </p>
              </div>
              <dl className="stats">
                <div>
                  <dt className="stat-label">Correlation</dt>
                  <dd><Counter value={fit?.r ?? null} still={still} /></dd>
                </div>
                <div>
                  <dt className="stat-label">Line</dt>
                  <dd>{equation(fit)}</dd>
                </div>
              </dl>

              <label className="switch">
                <input type="checkbox" role="switch" checked={misses} onChange={(e) => setMisses(e.target.checked)} />
                <span className="switch-track" aria-hidden="true" />
                Show the misses
              </label>
              <p className="panel-note">
                {misses
                  ? "Each square is one dot's miss, squared. R² compares their total area with how spread out the dots are."
                  : "Drag a dot to move it, double-click to remove it."}
              </p>

              <div className="actions">
                <button type="button" disabled={!changed} onClick={() => { setDots((d) => reset(d, dataset.points)); setSelected(null); }}>
                  Reset
                </button>
                {selected !== null && (
                  <button type="button" disabled={!canRemove} onClick={() => removeDot(selected)}>
                    {canRemove ? "Remove dot" : `${MIN_DOTS} dots minimum`}
                  </button>
                )}
              </div>
            </aside>
          </div>

          <ul className="key" aria-label="Key">
            <li><i className="key-fit" />Regression line</li>
            <li><i className="key-connect" />Dots in order of x</li>
            {changed && <li><i className="key-before" />Before your changes</li>}
            {misses && <li><i className="key-miss" />Miss, squared</li>}
          </ul>
        </section>

        <footer className="page-footer">
          <p>
            Four of the datasets and the regression formulas come from a data
            visualization course. The motion uses springs from{" "}
            <a href="https://motion.dev/" target="_blank" rel="noopener">Motion</a>
            , and is switched off if your device asks for reduced motion.
          </p>
        </footer>
      </main>
    </>
  );
}

// "y = 0.87x + 1.50"
function equation(fit) {
  if (!fit) return "–";
  const fixed = (v) => {
    const s = Math.abs(v).toFixed(2);
    return { s, negative: v < 0 && Number(s) !== 0 };
  };
  const a = fixed(fit.slope);
  const b = fixed(fit.intercept);
  return `y = ${a.negative ? "-" : ""}${a.s}x ${b.negative ? "-" : "+"} ${b.s}`;
}
