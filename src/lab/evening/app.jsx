import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { programmeFilters } from '../../web/programme-filters.js';
import { useGuide } from '../use-guide.js';
import { channelName, clock, day, eveningSchedule, programmeKey, rating } from './schedule.js';
import './app.css';

const categories = { all: 'Alle Sendungen', movies: 'Filme', series: 'Serien', sport: 'Sport' };
const initialFilters = { filter: 'all', imdbOnly: false, showPayTv: false, query: '' };
const emptyChannels = [];

function initialAppearance() {
  try { return localStorage.getItem('teve-evening-appearance') === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}

function useSwipe(direction, onSwipe, { edgeOnly = false } = {}) {
  const start = useRef(null);
  const handled = useRef(false);
  return {
    onPointerDown(event) {
      handled.current = false;
      start.current = null;
      if (event.pointerType !== 'touch' || !event.isPrimary || (edgeOnly && event.clientX > 40)) return;
      if (event.target.closest('input, select, textarea')) return;
      start.current = { x: event.clientX, y: event.clientY };
    },
    onPointerCancel() { start.current = null; },
    onPointerUp(event) {
      if (!start.current || event.pointerType !== 'touch') return;
      const x = event.clientX - start.current.x;
      const y = event.clientY - start.current.y;
      start.current = null;
      if (x * direction < 64 || Math.abs(x) < Math.abs(y) * 1.5) return;
      handled.current = true;
      onSwipe();
    },
    onClickCapture(event) {
      if (handled.current && event.detail > 0) {
        handled.current = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
  };
}

function Artwork({ programme, eager }) {
  const urls = programme.images ?? [];
  return <ArtworkSources key={urls.join(' ')} urls={urls} eager={eager} />;
}

function ArtworkSources({ urls, eager }) {
  const [index, setIndex] = useState(0);
  return urls[index] ? <img src={urls[index]} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async"
    referrerPolicy="no-referrer" onError={() => setIndex(value => value + 1)} /> : null;
}

function Featured({ item, onOpen }) {
  const { channel, programme } = item;
  return <button type="button" className="feature" onClick={() => onOpen(item)}>
    <span className="feature-art"><Artwork programme={programme} eager /></span>
    <span className="feature-copy">
      <span className="feature-meta">{clock.format(programme.start)} Uhr <span aria-hidden="true">·</span> {channelName(channel)}</span>
      <strong>{programme.title}</strong>
      {programme.genre && <span className="feature-genre">{programme.genre}</span>}
    </span>
  </button>;
}

const ProgrammeRow = memo(function ProgrammeRow({ item, onOpen }) {
  const { channel, programme } = item;
  return <li>
    <button className="programme" type="button" onClick={() => onOpen(item)}>
      <span className="programme-time">{clock.format(programme.start)}</span>
      <span className="programme-copy">
        <strong>{programme.title}</strong>
        <span className="programme-channel">{channelName(channel)}{programme.genre ? ' · ' + programme.genre : ''}</span>
      </span>
    </button>
  </li>;
});

function Drawer({ id, title, side, onClose, children }) {
  const ref = useRef(null);
  function close() {
    ref.current.close();
    onClose();
  }
  function dismiss(event) {
    event.preventDefault();
    close();
  }
  const swipe = useSwipe(side === 'left' ? -1 : 1, close);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return <dialog id={id} ref={ref} className={`drawer drawer-${side}`} aria-labelledby={id + '-title'}
    onCancel={dismiss} onSubmit={dismiss} onClick={event => {
      if (event.target === event.currentTarget) close();
    }} {...swipe}>
    <div className="drawer-inner">
      <header className="drawer-header">
        <h2 id={id + '-title'}>{title}</h2>
        <form method="dialog"><button className="close" type="submit" autoFocus aria-label="Schließen">×</button></form>
      </header>
      {children}
    </div>
  </dialog>;
}

function ProgrammeDetails({ item, onClose }) {
  const { channel, programme } = item;
  return <Drawer id="programme-details" side="right" title={programme.title} onClose={onClose}>
    <p className="detail-meta">
      {channelName(channel)} · {day.format(programme.start)} · {clock.format(programme.start)}–{clock.format(programme.end)} Uhr
    </p>
    <div className="detail-art"><Artwork programme={programme} /></div>
    {programme.genre && <p>{programme.genre}</p>}
    {Number.isFinite(programme.rating) && <p>IMDb {rating.format(programme.rating)}</p>}
    {programme.description && <p>{programme.description}</p>}
  </Drawer>;
}

function Menu({ onClose, filters, setFilters, offset, setOffset, appearance, setAppearance, refresh, loading }) {
  function change(key, value) { setFilters(previous => ({ ...previous, [key]: value })); }
  return <Drawer id="evening-menu" side="left" title="Abendprogramm" onClose={onClose}>
    <form className="menu-fields" method="dialog">
      <label>Abend <select value={offset} onChange={event => setOffset(Number(event.target.value))}>
        <option value="0">Dieser Abend</option><option value="1">Nächster Abend</option>
      </select></label>
      <label>Suche <input type="search" value={filters.query} placeholder="Sendung oder Sender"
        onChange={event => change('query', event.target.value)} /></label>
      <label>Kategorie <select value={filters.filter} onChange={event => change('filter', event.target.value)}>
        {programmeFilters.map(value => <option key={value} value={value}>{categories[value]}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" checked={filters.imdbOnly}
        onChange={event => change('imdbOnly', event.target.checked)} /> Nur mit IMDb</label>
      <label className="check"><input type="checkbox" checked={filters.showPayTv}
        onChange={event => change('showPayTv', event.target.checked)} /> Pay-TV anzeigen</label>
      <label>Darstellung <select value={appearance} onChange={event => setAppearance(event.target.value)}>
        <option value="dark">Dunkel</option><option value="light">Hell</option>
      </select></label>
      <button type="submit" className="apply">Programm anzeigen</button>
    </form>
    <nav className="alternate-views" aria-label="Weitere Ansichten">
      <a href="/">Standard-Zeitleiste</a>
      <a href="/lab/react/">React-Ansicht</a>
      <button type="button" onClick={refresh} disabled={loading}>Programm neu laden</button>
    </nav>
    <p className="credits">Programmdaten <a href="https://github.com/Kaimandura/epg-de">epg-de</a>. Information courtesy of <a href="https://www.imdb.com/">IMDb</a>. Used with permission.</p>
  </Drawer>;
}

function App() {
  const [menu, setMenu] = useState(false);
  const [selection, setSelection] = useState(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [filters, setFilters] = useState(initialFilters);
  const [appearance, setAppearance] = useState(initialAppearance);
  const { guide, error, loading, refresh } = useGuide();
  const channels = guide?.channels ?? emptyChannels;
  const { start, sections, featured, dayOffset } = useMemo(() => eveningSchedule(channels, filters, now, offset),
    [channels, filters, now, offset]);
  const swipe = useSwipe(1, () => { if (!selection) setMenu(true); }, { edgeOnly: true });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.appearance = appearance;
    document.querySelector('meta[name="theme-color"]').content = appearance === 'dark' ? '#131318' : '#f7f3eb';
    try { localStorage.setItem('teve-evening-appearance', appearance); } catch { /* The choice remains active. */ }
  }, [appearance]);

  const hasProgrammes = featured || sections.some(section => section.items.length);
  const header = dayOffset < 0 ? 'Letzter Abend' : dayOffset > 0 ? 'Morgen Abend' : 'Heute Abend';
  return <>
    <div className="evening" {...swipe}>
      <header className="site-header">
        <button className="logo" type="button" aria-label="TeVe – Menü öffnen" aria-haspopup="dialog" onClick={() => setMenu(true)}>
          <img src="/teve.svg" alt="" width="31" height="31" /><span>TeVe</span>
        </button>
      </header>
      <main id="abendprogramm">
        <header className="evening-heading">
          <h1>{header}</h1>
          <time dateTime={new Date(start).toISOString()}>{day.format(start)}</time>
        </header>
        {loading && <p role="status">Abendprogramm wird geladen …</p>}
        {error && <p role="alert">{error}</p>}
        {guide?.stale && <p role="status">Zuletzt verfügbares Abendprogramm</p>}
        {featured && <Featured item={featured} onOpen={setSelection} />}
        {sections.map(({ label, items }) => items.length ? (
          <section className="programme-section" key={label} aria-label={label + ' Uhr'}>
            <h2>{label}<span> Uhr</span></h2>
            <ul>{items.map(item => <ProgrammeRow key={programmeKey(item)} item={item} onOpen={setSelection} />)}</ul>
          </section>
        ) : null)}
        {guide && !hasProgrammes && <p>Für diesen Abend sind mit der aktuellen Auswahl keine Sendungen verfügbar.</p>}
      </main>
    </div>
    {menu && <Menu onClose={() => setMenu(false)} {...{
      filters, setFilters, offset, setOffset, appearance, setAppearance, refresh, loading,
    }} />}
    {selection && <ProgrammeDetails item={selection} onClose={() => setSelection(null)} />}
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
