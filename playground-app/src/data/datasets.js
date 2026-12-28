// datasets.js - small datasets, each with a different relationship between
// x and y. The first four come from the course; the U-shape is added.
const linear = [
  { x: 2, y: 4 }, { x: 3, y: 5 }, { x: 1, y: 2 },
  { x: 5, y: 5 }, { x: 7, y: 8 }, { x: 9, y: 9 },
  { x: 6, y: 8 }, { x: 5, y: 4 }, { x: 7, y: 5 },
  { x: 8, y: 9 }, { x: 6, y: 9 }, { x: 3, y: 6 },
  { x: 2, y: 1 },
];

const curve = [
  { x: 1, y: 0.9 }, { x: 1.5, y: 2.1 }, { x: 2.5, y: 3 },
  { x: 3.5, y: 3.5 }, { x: 5, y: 4.2 }, { x: 6, y: 4.5 },
  { x: 7, y: 4.8 }, { x: 8, y: 5 }, { x: 9, y: 5.1 },
  { x: 10, y: 5.1 },
];

const badRepartition = [
  { x: 2.8, y: 4.2 }, { x: 3.1, y: 5.0 }, { x: 3.3, y: 2.7 },
  { x: 3.0, y: 5.5 }, { x: 3.2, y: 3.9 }, { x: 2.7, y: 4.8 },
  { x: 3.0, y: 4.1 }, { x: 2.9, y: 5.2 }, { x: 3.1, y: 4.5 },
  { x: 8.3, y: 6.7 }, // outlier
];

const outlier = [
  { x: 0, y: 0 }, { x: 1, y: 0.5 }, { x: 2, y: 1 },
  { x: 3, y: 1.5 }, { x: 4, y: 2 }, { x: 5, y: 2.5 },
  { x: 6, y: 3 }, { x: 7, y: 3.5 }, { x: 8, y: 4 },
  { x: 9, y: 9 }, // outlier
];

// A parabola centred on x = 5: 9 at both ends, 1 in the middle
const uShape = Array.from({ length: 11 }, (_, x) => ({ x, y: 1 + 0.32 * (x - 5) ** 2 }));

// Left to right, the order the connecting line visits them
const sorted = (points) => [...points].sort((a, b) => a.x - b.x || a.y - b.y);

export const DATASETS = [
  {
    key: "linear",
    label: "Linear",
    points: sorted(linear),
    lesson: "A steady trend with some scatter. Pull a dot away from the line and watch R² fall.",
  },
  {
    key: "curve",
    label: "Curve",
    points: sorted(curve),
    lesson: "A high R², but the wrong shape: the dots bend and the line can't.",
  },
  {
    key: "bad",
    label: "Bad repartition",
    points: sorted(badRepartition),
    lesson: "One far dot holds up the whole line. Remove it and see which way the line turns.",
  },
  {
    key: "outlier",
    label: "Outlier",
    points: sorted(outlier),
    lesson: "Nine dots in a perfect row and one that isn't. Drag it down to join them, or remove it.",
  },
  {
    key: "u",
    label: "U-shape",
    points: uShape,
    lesson: "A perfect pattern with an R² of zero: R² only says how well a straight line fits.",
  },
];
