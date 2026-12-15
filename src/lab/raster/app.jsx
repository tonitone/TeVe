import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getRasterTheme } from '../../web/frontend-variants.js';
import { readPreferences, savePreferences } from '../../web/preferences.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { slotOnDay } from '../../web/programme-time.js';
import { useGuide } from '../use-guide.js';
import './app.css';

const minute = 60_000;
const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: 'numeric', month: 'numeric' });
const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const labels = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport' };
const landscape = matchMedia('(orientation: landscape) and (min-width: 600px)');
const emptyChannels = [];

document.documentElement.dataset.theme = getRasterTheme();

function useLandscape() {
  const [horizontal, setHorizontal] = useState(landscape.matches);
  useEffect(() => {
    const update = event => setHorizontal(event.matches);
    landscape.addEventListener('change', update);
    return () => landscape.removeEventListener('change', update);
  }, []);
  return horizontal;
}

function position(horizontal, start, duration) {
  return horizontal ? { left: start, width: duration } : { top: start, height: duration };
}

const ChannelTrack = memo(function ChannelTrack({ row, horizontal, start, end, scale, now, onOpen }) {
  const { channel, entries } = row;
  return <section className="raster-track" aria-label={channel.name}>
    <h2>{channel.name}</h2>
    <div className="raster-programmes">
      {entries.map(programme => {
        const beginning = Math.max(start, programme.start);
        const ending = Math.min(end, programme.end);
        if (ending <= beginning) return null;
        const live = programme.start <= now && now < programme.end;
        return <button key={programme.start + programme.title} type="button"
          className={'raster-cell' + (live ? ' is-live' : programme.end <= now ? ' is-past' : '')}
          style={position(horizontal, (beginning - start) * scale, (ending - beginning) * scale)}
          onClick={() => onOpen({ channel, programme })}>
          <time dateTime={new Date(programme.start).toISOString()}>{clock.format(programme.start)}{live ? ' · Läuft' : ''}</time>
          <strong>{programme.title}</strong>
        </button>;
      })}
    </div>
  </section>;
});

function Raster({ rows, start, end, now, jump, onOpen }) {
  const scroller = useRef(null);
  const horizontal = useLandscape();
  const scale = (horizontal ? 4.4 : 3.2) / minute;
  const length = (end - start) * scale;
  const current = start <= now && now < end;
  const ticks = useMemo(() => Array.from({ length: Math.ceil((end - start) / (60 * minute)) },
    (_, index) => start + index * 60 * minute), [start, end]);

  useLayoutEffect(() => {
    const offset = Math.max(0, ((jump.time ?? now) - start) * scale - (horizontal ? 180 : 130));
    scroller.current.scrollTo({ left: horizontal ? offset : 0, top: horizontal ? 0 : offset });
    // The clock updates the live indicator without moving the viewport.
  }, [jump, rows.length > 0, start, horizontal, scale]);

  return <main className={'raster-scroll ' + (horizontal ? 'horizontal' : 'vertical')} ref={scroller}
    aria-label="Programmzeitleiste" tabIndex={0}>
    <div className="raster-grid" style={{ '--length': length + 'px', '--tracks': Math.max(1, rows.length) }}>
      <div className="raster-corner" aria-hidden="true" />
      <div className="raster-axis" aria-hidden="true">
        {ticks.map(tick => <time key={tick} style={position(horizontal, (tick - start) * scale)}>{clock.format(tick)}</time>)}
        {current && <time className="raster-now" style={position(horizontal, (now - start) * scale)}>{clock.format(now)}</time>}
      </div>
      {rows.map(row => <ChannelTrack key={row.channel.id} {...{ row, horizontal, start, end, scale, now, onOpen }} />)}
      {current && <div className="raster-now-line" aria-hidden="true" style={{ '--now': (now - start) * scale + 'px' }} />}
    </div>
  </main>;
}

function Details({ selection, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (selection) dialog.current.showModal();
  }, [selection]);

  return <dialog ref={dialog} onClose={onClose} aria-labelledby="raster-title">
    {selection && <>
      <h2 id="raster-title">{selection.programme.title}</h2>
      <p>{selection.channel.name} · {day.format(selection.programme.start)} · {clock.format(selection.programme.start)}–{clock.format(selection.programme.end)} Uhr</p>
      {selection.programme.description && <p>{selection.programme.description}</p>}
      <form method="dialog"><button autoFocus>Schließen</button></form>
    </>}
  </dialog>;
}

function App() {
  const { guide, error, loading, refresh } = useGuide();
  const [now, setNow] = useState(Date.now);
  const [offset, setOffset] = useState(0);
  const [jump, setJump] = useState({});
  const [selection, setSelection] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [settings, setSettings] = useState(() => {
    const saved = readPreferences();
    return {
      filter: programmeFilters.includes(saved.filter) ? saved.filter : 'all',
      imdbOnly: saved.imdbOnly === true,
      showPayTv: saved.showPayTv === true,
    };
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const today = slotOnDay('06:00', now) > now ? -1 : 0;
  const start = slotOnDay('06:00', now, today + offset);
  const dayEnd = slotOnDay('06:00', now, today + offset + 1);
  const tomorrow = slotOnDay('06:00', now, today + 1);
  const channels = guide?.channels ?? emptyChannels;
  const coverageEnd = useMemo(() => {
    let latestEnd = 0;
    for (const channel of channels) {
      if (channel.payTv && !settings.showPayTv) continue;
      for (const programme of channel.entries) latestEnd = Math.max(latestEnd, programme.end);
    }
    return latestEnd;
  }, [channels, settings.showPayTv]);
  const end = Math.min(dayEnd, coverageEnd);
  const rows = useMemo(() => getProgrammeRows(channels, settings, start, true).filter(
    ({ entries }) => end > start && entries.some(p => p.start < end && p.end > start),
  ), [channels, settings, start, end]);

  function changeSetting(name, value) {
    setSettings(previous => ({ ...previous, [name]: value }));
    savePreferences({ [name]: value });
  }

  return <>
    <header className="raster-header">
      <h1>TeVe <span>Raster</span></h1>
      <label>Programmtag <select value={offset} onChange={event => {
        const next = Number(event.target.value);
        setOffset(next);
        setJump({ time: next === 0 ? Date.now() : slotOnDay('06:00', now, today + next) });
      }}>
        <option value={0}>{day.format(slotOnDay('06:00', now, today))}</option>
        <option value={1} disabled={coverageEnd <= tomorrow}>
          {day.format(tomorrow)}{guide && coverageEnd <= tomorrow ? ' – keine Programmdaten' : ''}
        </option>
      </select></label>
      <button onClick={() => { setOffset(0); setJump({ time: Date.now() }); }}>Jetzt</button>
      <button type="button" aria-expanded={filtersOpen} aria-controls="raster-filters"
        onClick={() => setFiltersOpen(open => !open)}>Filter</button>
      <div id="raster-filters" className="raster-filters" hidden={!filtersOpen}>
        <label>Kategorie <select value={settings.filter} onChange={event => changeSetting('filter', event.target.value)}>
          {programmeFilters.map(filter => <option key={filter} value={filter}>{labels[filter]}</option>)}
        </select></label>
        <label><input type="checkbox" checked={settings.imdbOnly} onChange={event => changeSetting('imdbOnly', event.target.checked)} /> Nur mit IMDb</label>
        <label><input type="checkbox" checked={settings.showPayTv} onChange={event => changeSetting('showPayTv', event.target.checked)} /> Pay-TV anzeigen</label>
        <button onClick={refresh} disabled={loading}>Aktualisieren</button>
        <small>Programmdaten <a href="https://github.com/Kaimandura/epg-de">epg-de</a><br />
          Information courtesy of <a href="https://www.imdb.com/">IMDb</a>. Used with permission.</small>
      </div>
    </header>
    {loading && <p className="raster-status" role="status">Programm wird geladen …</p>}
    {error && <p className="raster-status" role="alert">{error} <button onClick={refresh}>Erneut versuchen</button></p>}
    {guide?.stale && <p className="raster-status" role="status">Zuletzt verfügbares Programm</p>}
    {guide && end > start && end < dayEnd && <p className="raster-status" role="status">
      Programmdaten reichen bis {day.format(end)}, {clock.format(end)} Uhr.
    </p>}
    {guide && end <= start && <p className="raster-status" role="status">Für diesen Programmtag liegen noch keine Daten vor.</p>}
    {guide && end > start && !rows.length && <p className="raster-status" role="status">Keine Sendungen für diese Auswahl verfügbar.</p>}
    {rows.length > 0 && <Raster {...{ rows, start, end, now, jump }} onOpen={setSelection} />}
    <Details selection={selection} onClose={() => setSelection(null)} />
  </>;
}

createRoot(document.getElementById('root')).render(<App />);
