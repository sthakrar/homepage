// units.js - showing temperatures in °F or °C. The data and the colour
// scale always stay in °C, as fetched; only what the reader sees is
// converted, so switching units never needs a new request.
export const UNITS = {
  F: { label: "°F", convert: (c) => (c * 9) / 5 + 32, back: (f) => ((f - 32) * 5) / 9, perDegree: 9 / 5, legend: [0, 32, 60, 90] },
  C: { label: "°C", convert: (c) => c, back: (c) => c, perDegree: 1, legend: [-20, 0, 15, 30] },
};
export const DEFAULT_UNIT = "F";

// Fixed decimals, without "-0.0"
const fixed = (v, digits) => {
  const s = v.toFixed(digits);
  return Number(s) === 0 ? (0).toFixed(digits) : s;
};

// A temperature in °C, written in the chosen unit: "73.8 °F"
export const degrees = (celsius, unit, digits = 1) =>
  `${fixed(UNITS[unit].convert(celsius), digits)} ${UNITS[unit].label}`;

// A difference between two temperatures: "+19.4 °F". Only the size of a
// degree matters here, not the 32 that separates the two zeros.
export const difference = (celsius, unit) => {
  const s = fixed(celsius * UNITS[unit].perDegree, 1);
  return `${Number(s) > 0 ? "+" : ""}${s} ${UNITS[unit].label}`;
};
