// useTapAway.js - touch screens have no "mouse leave", so a tapped tooltip
// stays open. This clears it on the next press outside the chart.
//
//   ref     the chart's frame
//   open    is there anything to clear?
//   onAway  called on a press outside the frame (pass a stable function)
//
// It listens in the capture phase so it runs before the pressed element's
// own handler: tapping from one chart to another clears, then highlights.
import { useEffect } from "react";

export function useTapAway(ref, open, onAway) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) onAway();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [ref, open, onAway]);
}
