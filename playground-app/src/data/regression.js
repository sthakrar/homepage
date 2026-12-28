// regression.js - the statistics. The first two functions are the helpers
// from the course; fit() puts them together for the page.
import * as d3 from "d3";

// Slope and intercept of the linear regression line (y = slope * x + intercept)
export const linearRegression = (data) => {
  const xMean = d3.mean(data, (d) => d.x);
  const yMean = d3.mean(data, (d) => d.y);
  const slope =
    d3.sum(data, (d) => (d.x - xMean) * (d.y - yMean)) /
    d3.sum(data, (d) => (d.x - xMean) ** 2);
  const intercept = yMean - slope * xMean;
  return { slope, intercept };
};

// Coefficient of determination R²
export const computeR2 = (data, slope, intercept) => {
  const yMean = d3.mean(data, (d) => d.y);
  const ssTotal = d3.sum(data, (d) => (d.y - yMean) ** 2);
  const ssResidual = d3.sum(
    data,
    (d) => (d.y - (slope * d.x + intercept)) ** 2
  );
  return 1 - ssResidual / ssTotal;
};

// { slope, intercept, r2, r }, or null when no line can be drawn because
// every dot has the same x. r2 and r are null when every dot has the same
// y: there is no variation to explain.
export function fit(data) {
  const [x0, x1] = d3.extent(data, (d) => d.x);
  const [y0, y1] = d3.extent(data, (d) => d.y);
  if (x0 === x1) return null;
  const { slope, intercept } = linearRegression(data);
  if (y0 === y1) return { slope, intercept, r2: null, r: null };
  // Rounding can push a perfect fit a hair past 1, or a flat one below 0
  const r2 = Math.min(1, Math.max(0, computeR2(data, slope, intercept)));
  return { slope, intercept, r2, r: Math.sign(slope) * Math.sqrt(r2) };
}
