// Controls.jsx - the year picker, the °F / °C switch and the colour legend.
import { useId } from "react";
import { FIRST_YEAR, LAST_YEAR } from "../data/openMeteo.js";
import { MIN, MAX, colorOf } from "../data/colors.js";
import { UNITS } from "../data/units.js";

const YEARS = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => LAST_YEAR - i);

export function YearPicker({ value, onChange }) {
  const id = useId();
  return (
    <div className="control">
      <label className="control-label" htmlFor={id}>Year</label>
      <div className="year-picker">
        <button type="button" aria-label="Previous year" disabled={value === FIRST_YEAR} onClick={() => onChange(value - 1)}>←</button>
        <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))}>
          {YEARS.map((y) => <option key={y}>{y}</option>)}
        </select>
        <button type="button" aria-label="Next year" disabled={value === LAST_YEAR} onClick={() => onChange(value + 1)}>→</button>
      </div>
    </div>
  );
}

export function UnitToggle({ value, onChange }) {
  return (
    <div className="control">
      <span className="control-label">Units</span>
      <div className="segmented" role="group" aria-label="Units">
        {Object.entries(UNITS).map(([key, u]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
            {u.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Where a temperature in °C sits on the legend bar
const at = (t) => `${((t - MIN) / (MAX - MIN)) * 100}%`;
const GRADIENT = `linear-gradient(to right, ${Array.from({ length: 22 }, (_, i) => {
  const t = MIN + ((MAX - MIN) * i) / 21;
  return `${colorOf(t)} ${at(t)}`;
}).join(", ")})`;

export function Legend({ unit }) {
  const { label, legend, back } = UNITS[unit];
  return (
    <div className="legend">
      <span className="control-label">Weekly average, {label}</span>
      <div className="legend-bar" style={{ background: GRADIENT }} />
      <div className="legend-ticks">
        {legend.map((t) => <span key={t} style={{ left: at(back(t)) }}>{t}°</span>)}
      </div>
    </div>
  );
}
