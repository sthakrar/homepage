// App.jsx - the page. App holds what the reader has chosen:
//   year      which year to fetch and show
//   unit      °F or °C, for everything that shows a temperature
//   selected  the city picked for the detail chart
//   hovered   the city under the pointer, which previews in its place
// The temperatures themselves come from the useTemperatures hook.
import { useMemo, useState } from "react";
import { greatest, group, least } from "d3";
import ProjectsMenu from "../../shared/ProjectsMenu.jsx";
import { CITIES } from "./data/cities.js";
import { LAST_YEAR, toWeekly, weekLabel } from "./data/openMeteo.js";
import { DEFAULT_UNIT, UNITS, degrees } from "./data/units.js";
import { useTemperatures } from "./hooks/useTemperatures.js";
import { ResponsiveHeatmap } from "./components/Heatmap.jsx";
import { ResponsiveCityLine } from "./components/CityLine.jsx";
import { Legend, UnitToggle, YearPicker } from "./components/Controls.jsx";

// Which page this is, for the Projects menu
const PAGE = "weather";

export default function App() {
  const [year, setYear] = useState(LAST_YEAR);
  const [unit, setUnit] = useState(DEFAULT_UNIT);
  const [selected, setSelected] = useState(CITIES.length - 1);   // Cape Town
  const [hovered, setHovered] = useState(null);
  const { status, cities, error, retry } = useTemperatures(year);

  // Weekly means, as a list and as cells[row][week] for the heatmap
  const weekly = useMemo(() => cities && toWeekly(cities), [cities]);
  const cells = useMemo(() => {
    if (!weekly) return null;
    const byCity = group(weekly, (d) => d.city);
    return CITIES.map((c) => byCity.get(c.name).map((d) => d.value));
  }, [weekly]);

  const row = hovered ?? selected;
  const pickYear = (y) => {
    setHovered(null);
    setYear(y);
  };

  return (
    <>
      <header className="site-header">
        <a className="brand" href="../" aria-label="Sanchit Thakrar, home">ST</a>
        <ProjectsMenu current={PAGE} />
      </header>

      <main className="page">
        <p className="eyebrow">D3 project · Live data</p>
        <h1>Data Fetching - A Year of Temperature in 20 Cities</h1>
        <p className="lede">
          Each row is a city, from the far north to the far south, and each
          square is one week. Read down the page and summer moves from the
          middle of the year to its two ends.
        </p>

        <section className="card" aria-labelledby="heatmap-title" aria-busy={status === "loading"}>
          <header className="card-head">
            <div className="card-titles">
              <h2 id="heatmap-title">Weekly temperature, {year}</h2>
              <p className="card-sub summary" role="status">
                {status === "loading" && "Fetching daily temperatures from Open-Meteo…"}
                {status === "error" && "The temperatures could not be loaded."}
                {status === "ready" && <Extremes weekly={weekly} year={year} unit={unit} />}
              </p>
            </div>
            <div className="card-controls">
              <Legend unit={unit} />
              <UnitToggle value={unit} onChange={setUnit} />
              <YearPicker value={year} onChange={pickYear} />
            </div>
          </header>

          {status === "error" ? (
            <div className="error" role="alert">
              <p>{error}</p>
              <button type="button" onClick={retry}>Try again</button>
            </div>
          ) : (
            <ResponsiveHeatmap
              cells={cells}
              year={year}
              unit={unit}
              selected={selected}
              onHover={setHovered}
              onSelect={setSelected}
            />
          )}
        </section>

        {status === "ready" && (
          <section className="card" aria-labelledby="city-title">
            <header className="card-head">
              <div className="card-titles">
                <h2 id="city-title">{CITIES[row].name}, day by day</h2>
                <p className="card-sub">Daily average temperature, {UNITS[unit].label}. Hover a row above to preview a city, click to keep it.</p>
              </div>
              <label className="control">
                <span className="control-label">City</span>
                <select value={selected} onChange={(e) => setSelected(Number(e.target.value))}>
                  {CITIES.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}
                </select>
              </label>
            </header>
            <ResponsiveCityLine cities={cities} row={row} unit={unit} />
          </section>
        )}

        <footer className="page-footer">
          <p>
            Weather data by{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>{" "}
            (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>),
            fetched when you open the page. Values are modelled for the area
            around each city, so they can differ from a weather station.
          </p>
        </footer>
      </main>
    </>
  );
}

// The year's hottest and coldest squares, in a sentence
function Extremes({ weekly, year, unit }) {
  const known = weekly.filter((d) => d.value != null);
  const hot = greatest(known, (d) => d.value);
  const cold = least(known, (d) => d.value);
  return (
    <>
      Hottest: {hot.city}, {degrees(hot.value, unit, 0)} ({weekLabel(year, hot.week)})
      <br />
      Coldest: {cold.city}, {degrees(cold.value, unit, 0)} ({weekLabel(year, cold.week)})
    </>
  );
}
