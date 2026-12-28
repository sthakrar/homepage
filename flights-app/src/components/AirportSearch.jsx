// AirportSearch.jsx - a search box with suggestions (an ARIA combobox).
// Arrow keys move through the list, Enter picks, Escape closes it.
//
//   label      "From" or "To"
//   index      from buildIndex() in data/search.js
//   airport    the chosen airport, or null
//   onChange   called with an airport, or null when the text is edited
import { useId, useMemo, useState } from "react";
import { searchAirports } from "../data/search.js";

const written = (a) => (a ? `${a.city} (${a.code})` : "");

export function AirportSearch({ label, index, airport, onChange }) {
  const id = useId();
  const [text, setText] = useState(null); // null = show the chosen airport
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const found = useMemo(() => (text === null ? [] : searchAirports(index, text)), [index, text]);
  const showing = open && Boolean(text?.trim());

  const choose = (a) => {
    onChange(a);
    setText(null);
    setOpen(false);
  };
  const onKeyDown = (e) => {
    if (!showing) return;
    if (e.key === "Escape") setOpen(false);
    if (!found.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      choose(found[active]);
    }
  };

  return (
    <div className="search">
      <label className="stat-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck="false"
        placeholder="City, airport or code"
        aria-expanded={showing}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showing && found.length ? `${id}-${active}` : undefined}
        value={text ?? written(airport)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
          if (airport) onChange(null);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {showing && (
        <ul id={`${id}-list`} role="listbox" aria-label={`${label}: suggestions`}>
          {found.map((a, i) => (
            <li
              key={a.index}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Before the input loses focus, which would close the list
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(a)}
              // Not onPointerEnter: that also fires when the list opens under a
              // resting mouse, and Enter would pick the wrong airport
              onPointerMove={() => i !== active && setActive(i)}
            >
              <span>{a.city}, {a.country}</span>
              <small>{a.name} ({a.code})</small>
            </li>
          ))}
          {!found.length && <li className="search-none" role="option" aria-selected="false" aria-disabled="true">No airport found</li>}
        </ul>
      )}
    </div>
  );
}
