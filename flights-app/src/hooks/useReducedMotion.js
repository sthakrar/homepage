// useReducedMotion.js - true if the device asks for reduced motion
import { useSyncExternalStore } from "react";

const query = window.matchMedia("(prefers-reduced-motion: reduce)");
const subscribe = (onChange) => {
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => query.matches);
