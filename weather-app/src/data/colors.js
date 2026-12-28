// colors.js - the temperature scale: blue for cold, red for hot, and a
// neutral grey at 15 °C, a mild day. The range is fixed, so a colour means
// the same temperature in every year.
import { interpolateLab, scaleLinear } from "d3";

export const MIN = -25;
export const MAX = 38;

export const colorOf = scaleLinear()
  .domain([MIN, -5, 7, 15, 22, 29, MAX])
  .range(["#0b2a5b", "#2f74cf", "#a9c8ee", "#f0efec", "#f5bd8b", "#dd6a35", "#861a12"])
  .interpolate(interpolateLab)
  .clamp(true);
