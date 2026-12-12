import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useGuide } from '../use-guide.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { day, formatTime, itemKey, score } from './programmes.js';
import { Ausgabe, Deck, Fahrstuhl, Fragen, Orbit, ProgrammeImage, Puls, Stadtplan, Stimmung, Tiefe, Tuner } from './views.jsx';
import './app.css';

const designs = [
  ['orbit', 'Orbit', Orbit],
  ['stimmung', 'Stimmung', Stimmung],
  ['pulswand', 'Puls', Puls],
  ['fahrstuhl', 'Fahrstuhl', Fahrstuhl],
  ['deck', 'Zapp-Stapel', Deck],
  ['frage', 'Fragen', Fragen],
  ['drehregler', 'Tuner', Tuner],
  ['ausgabe', 'Ausgabe', Ausgabe],
  ['tiefe', 'Tiefe', Tiefe],
  ['stadtplan', 'Stadtplan', Stadtplan],
];
const themes = [
  ['original', 'Original des Entwurfs'],
  ['papier', 'Papier'],
  ['kalk', 'Kalk'],
  ['fuchsia', 'Fuchsia'],
  ['eis', 'Eis'],
  ['nacht', 'Nacht'],
];
const storage = { design: 'teve-design', theme: 'teve-theme', saved: 'teve-design-saved', programme: 'TeVe-preferences-v1' };
const filterNames = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport' };

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* The controls still work in this tab. */ }
}

function readJSON(key, fallback) {
  try { return JSON.parse(read(key)) ?? fallback; } catch { return fallback; }
}

function valid(items, value) {
  return items.some(([id]) => id === value) ? value : null;
}

function readDesign() {
  return valid(designs, new URL(location.href).searchParams.get('design')) ?? valid(designs, read(storage.design)) ?? designs[0][0];
}

function initialFilters() {
  const preferences = readJSON(storage.programme, null) ?? readJSON('fernsehblick-preferences-v1', {});
  return {
    filter: programmeFilters.includes(preferences.filter) ? preferences.filter : 'all',
    imdbOnly: preferences.imdbOnly === true,
    showPayTv: preferences.showPayTv === true,
  };
}

function Details({ item, onClose, isSaved, toggleSave }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);
  const { channel, programme } = item;
  return <dialog ref={dialog} className="programme-dialog" aria-labelledby="detail-title" onClose={onClose}>
    <div className="dialog-content">
      <span className="muted">{channel.name} · {day.format(programme.start)} · {formatTime(programme.start)}–{formatTime(programme.end)} Uhr</span>
      <h2 id="detail-title">{programme.title}</h2>
      <ProgrammeImage programme={programme} />
      {Number.isFinite(programme.rating) && <p>IMDb {score.format(programme.rating)}</p>}
      {programme.description && <p>{programme.description}</p>}
      <div className="controls">
        <button type="button" className="primary" aria-pressed={isSaved} onClick={() => toggleSave(item)}>
          {isSaved ? 'Aus Merkliste entfernen' : 'Sendung merken'}
        </button>
        <form method="dialog"><button autoFocus>Schließen</button></form>
      </div>
    </div>
  </dialog>;
}

function App() {
  const [design, setDesign] = useState(readDesign);
  const [theme, setTheme] = useState(() => valid(themes, new URL(location.href).searchParams.get('theme'))
    ?? valid(themes, read(storage.theme)) ?? 'original');
  const [filters, setFilters] = useState(initialFilters);
  const [saved, setSaved] = useState(() => {
    const items = readJSON(storage.saved, []);
    return Array.isArray(items) ? items.filter(item => item?.channel?.id && Number.isFinite(item.programme?.start) && Number.isFinite(item.programme?.end)) : [];
  });
  const [now, setNow] = useState(Date.now);
  const [selection, setSelection] = useState(null);
  const { guide, error, loading, refresh } = useGuide();
  const [, label, View] = designs.find(([id]) => id === design);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.design = design;
    root.dataset.theme = theme;
    document.title = `TeVe · ${label}`;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--background').trim();
  }, [design, label, theme]);

  useEffect(() => {
    write(storage.saved, JSON.stringify(saved));
  }, [saved]);

  const rows = useMemo(() => guide ? getProgrammeRows(guide.channels, filters, now, true) : [], [guide, filters, now]);
  function chooseDesign(value) {
    const url = new URL(location.href);
    url.searchParams.set('design', value);
    history.replaceState(null, '', url);
    write(storage.design, value);
    setDesign(value);
  }

  function chooseTheme(value) {
    const url = new URL(location.href);
    url.searchParams.delete('theme');
    history.replaceState(null, '', url);
    write(storage.theme, value);
    setTheme(value);
  }

  function toggleSave(item) {
    const key = itemKey(item);
    setSaved(previous => previous.some(entry => itemKey(entry) === key)
      ? previous.filter(entry => itemKey(entry) !== key)
      : [...previous, item]);
  }

  return <>
    <a className="skip" href="#content">Zum Entwurf</a>
    <header className="design-nav">
      <div className="nav-inner">
        <a className="wordmark" href="/" aria-label="TeVe, zum TV-Programm"><img src="/teve.svg" alt="" width="34" height="34" /> TeVe</a>
        <a className="return" href="/">TV-Programm</a>
        <label>Entwurf <select value={design} onChange={event => chooseDesign(event.target.value)}>
          {designs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Theme <select value={theme} onChange={event => chooseTheme(event.target.value)}>
          {themes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
    </header>
    <main id="content" className="design-page" tabIndex="-1">
      <div className="view-heading">
        <h1>{label}</h1>
        <details className="global-filter">
          <summary>Filter</summary>
          <div className="controls">
            <label>Kategorie <select value={filters.filter} onChange={event => setFilters({ ...filters, filter: event.target.value })}>
              {programmeFilters.map(value => <option key={value} value={value}>{filterNames[value]}</option>)}
            </select></label>
            <label><input type="checkbox" checked={filters.imdbOnly} onChange={event => setFilters({ ...filters, imdbOnly: event.target.checked })} /> Nur mit IMDb</label>
            <label><input type="checkbox" checked={filters.showPayTv} onChange={event => setFilters({ ...filters, showPayTv: event.target.checked })} /> Pay-TV anzeigen</label>
          </div>
        </details>
      </div>
      {loading && <p role="status">TV-Programm wird geladen …</p>}
      {error && <div className="controls" role="alert"><p>{error}</p><button type="button" onClick={refresh}>Erneut laden</button></div>}
      {guide?.stale && <p role="status">Der zuletzt verfügbare Programmstand wird angezeigt.</p>}
      {!loading && guide && <View key={design} rows={rows} now={now} onOpen={setSelection} saved={saved} toggleSave={toggleSave} />}
      {guide && <footer className="design-credits">
        Programmdaten <a href="https://github.com/Kaimandura/epg-de">epg-de</a>
        {' · Information courtesy of '}<a href="https://www.imdb.com/">IMDb</a>. Used with permission.
      </footer>}
      {selection && <Details item={selection} onClose={() => setSelection(null)} toggleSave={toggleSave}
        isSaved={saved.some(item => itemKey(item) === itemKey(selection))} />}
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
