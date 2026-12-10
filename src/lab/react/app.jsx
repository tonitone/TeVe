import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import CssBaseline from '@mui/material/CssBaseline';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { frontendVariants } from '../../web/frontend-variants.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { nextSlot } from '../../web/programme-time.js';
import { ProgrammeList } from './programme-views.jsx';
import { getTimelineBounds, getVisibleEntries, halfHour, indexEntries, pixelsPerMs, rowHeight, rulerHeight } from './timeline.js';
import './app.css';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' });
const horizontalBuffer = 900;
const verticalBuffer = 5;
const viewLabels = { timeline: 'Zeitleiste', table: 'Tabelle', cards: 'Karten' };
const filterLabels = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport' };
const slots = ['now', '18:00', '20:15', '22:15'];
const preferencesKey = 'TeVe-preferences-v1';

function readPreferences() {
  try {
    return JSON.parse(localStorage.getItem(preferencesKey) ?? localStorage.getItem('fernsehblick-preferences-v1')) ?? {};
  } catch {
    return {};
  }
}

function initialProgrammeSettings() {
  const saved = readPreferences();
  return {
    view: Object.hasOwn(viewLabels, saved.view) ? saved.view : 'timeline',
    filter: programmeFilters.includes(saved.filter) ? saved.filter : 'all',
    imdbOnly: saved.imdbOnly === true,
    showPayTv: saved.showPayTv === true,
  };
}

function ProgrammeControls({ settings, slot, onChange, onSlot }) {
  return (
    <section className="lab-controls" aria-labelledby="programme-controls-heading">
      <Typography id="programme-controls-heading" component="h2" variant="subtitle1">Ansicht &amp; Filter</Typography>
      <div className="lab-control-row">
        <TextField select size="small" label="Ansicht" value={settings.view} onChange={event => onChange('view', event.target.value)}>
          {Object.entries(viewLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
        <ToggleButtonGroup exclusive size="small" value={settings.filter} aria-label="Sendungskategorie"
          onChange={(_, value) => { if (value) onChange('filter', value); }}>
          {programmeFilters.map(value => <ToggleButton key={value} value={value}>{filterLabels[value]}</ToggleButton>)}
        </ToggleButtonGroup>
        <FormControlLabel label="Nur mit IMDb" control={<Checkbox checked={settings.imdbOnly}
          onChange={event => onChange('imdbOnly', event.target.checked)} />} />
        {settings.view !== 'timeline' && (
          <TextField select size="small" label="Sendezeit" value={slot} onChange={event => onSlot(event.target.value)}>
            {slots.map(value => <MenuItem key={value} value={value}>{value === 'now' ? 'Jetzt' : value}</MenuItem>)}
          </TextField>
        )}
      </div>
    </section>
  );
}
const theme = createTheme({ cssVariables: true });
const cache = createCache({ key: 'mui', nonce: document.querySelector('meta[name="csp-nonce"]').content });

function useGuide() {
  const [guide, setGuide] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 28_000);
    setLoading(true);
    setError('');
    async function load() {
      try {
        const response = await fetch('/api/guide', { cache: 'no-store', signal: controller.signal });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.channels)) throw new Error('EPG nicht verfügbar');
        if (!controller.signal.aborted) setGuide(payload);
      } catch {
        if (controller.signal.reason !== 'cleanup') setError('Das TV-Programm konnte nicht geladen werden.');
      } finally {
        clearTimeout(timeout);
        if (controller.signal.reason !== 'cleanup') setLoading(false);
      }
    }
    load();
    return () => {
      clearTimeout(timeout);
      controller.abort('cleanup');
    };
  }, [request]);
  return { guide, error, loading, refresh: () => setRequest(value => value + 1) };
}

const ChannelRow = memo(function ChannelRow({ row, index, start, from, until, now, focused, onOpen, onFocus }) {
  const { channel, entries, latestEnds } = row;
  const visible = getVisibleEntries(entries, latestEnds, from, until);
  if (focused && !visible.includes(focused)) visible.push(focused);
  return (
    <div className="channel-row" style={{ top: rulerHeight + index * rowHeight }}>
      <div className="channel-name" title={channel.name}>{channel.number ? `${channel.number} · ` : ''}{channel.name}</div>
      {visible.map(programme => (
        <button
          className="programme-slot"
          key={`${programme.start}-${programme.end}-${programme.title}`}
          type="button"
          style={{ marginInlineStart: (programme.start - start) * pixelsPerMs, width: (programme.end - programme.start) * pixelsPerMs }}
          data-live={programme.start <= now && now < programme.end || undefined}
          aria-label={`${channel.name}, ${clock.format(programme.start)} bis ${clock.format(programme.end)} Uhr, ${programme.title}`}
          onFocus={() => onFocus(index, programme)}
          onBlur={() => onFocus(null)}
          onClick={() => onOpen({ channel, programme })}
        >
          <span>{clock.format(programme.start)}</span>
          <strong>{programme.title}</strong>
        </button>
      ))}
    </div>
  );
});

function Timeline({ rows, bounds, now, onOpen }) {
  const scroller = useRef(null);
  const channelHeader = useRef(null);
  const [visibleWindow, setVisibleWindow] = useState(null);
  const [focus, setFocus] = useState(null);
  const { start, end } = bounds;
  const timelineWidth = (end - start) * pixelsPerMs;
  const onFocus = useCallback((index, programme) => setFocus(index === null ? null : { index, programme }), []);
  const jumpToNow = useCallback(() => {
    scroller.current.scrollLeft = Math.max(0, (Date.now() - start) * pixelsPerMs - 20);
  }, [start]);

  useLayoutEffect(jumpToNow, [jumpToNow]);

  useLayoutEffect(() => {
    const element = scroller.current;
    let frame = 0;
    function measure() {
      frame = 0;
      const left = Math.max(0, element.scrollLeft);
      const top = Math.max(0, element.scrollTop);
      const width = Math.max(0, element.clientWidth - channelHeader.current.offsetWidth);
      const height = Math.max(0, element.clientHeight - rulerHeight);
      // Moving inside a buffered window needs no React update.
      const block = Math.floor(left / (horizontalBuffer / 2));
      const firstRow = Math.max(0, Math.floor(top / rowHeight) - verticalBuffer);
      const lastRow = Math.min(rows.length, Math.ceil((top + height) / rowHeight) + verticalBuffer);
      const from = Math.max(0, (block - 2) * horizontalBuffer / 2);
      const until = (block + 3) * horizontalBuffer / 2 + width;
      setVisibleWindow(previous => previous?.from === from && previous.until === until && previous.firstRow === firstRow && previous.lastRow === lastRow
        ? previous
        : { from, until, firstRow, lastRow });
    }
    function scheduleMeasure() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    const size = new ResizeObserver(scheduleMeasure);
    size.observe(element);
    size.observe(channelHeader.current);
    element.addEventListener('scroll', scheduleMeasure, { passive: true });
    measure();
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('scroll', scheduleMeasure);
      size.disconnect();
    };
  }, [rows.length]);

  const from = start + (visibleWindow?.from ?? 0) / pixelsPerMs;
  const until = start + (visibleWindow?.until ?? 0) / pixelsPerMs;
  const visibleRows = visibleWindow ? rows.slice(visibleWindow.firstRow, visibleWindow.lastRow).map((_, index) => visibleWindow.firstRow + index) : [];
  const focused = focus && rows[focus.index]?.entries.includes(focus.programme) ? focus : null;
  if (visibleWindow && focused && !visibleRows.includes(focused.index)) visibleRows.push(focused.index);
  visibleRows.sort((a, b) => a - b);
  const ticks = [];
  for (let tick = Math.ceil(from / halfHour) * halfHour; tick < Math.min(until, end); tick += halfHour) ticks.push(tick);

  return (
    <>
      <Button variant="outlined" onClick={jumpToNow}>Jetzt</Button>
      <div className="timeline-scroll" ref={scroller} tabIndex={0} role="region" aria-label="TV-Zeitleiste">
        <div className="timeline-track" style={{ '--time-width': `${timelineWidth}px`, height: rulerHeight + rows.length * rowHeight }}>
          <div className="timeline-ruler">
            <div className="channel-heading" ref={channelHeader}>Sender</div>
            {ticks.map(tick => (
              <div className="timeline-tick" key={tick} style={{ marginInlineStart: (tick - start) * pixelsPerMs }}>
                <small>{date.format(tick)}</small>{clock.format(tick)}
              </div>
            ))}
          </div>
          {visibleRows.map(index => (
            <ChannelRow key={rows[index].channel.id} row={rows[index]} index={index} start={start}
              from={from} until={until} now={now} focused={focused?.index === index ? focused.programme : null}
              onOpen={onOpen} onFocus={onFocus} />
          ))}
          {now >= start && now < end && <div className="timeline-now" aria-hidden="true" style={{ marginInlineStart: (now - start) * pixelsPerMs }} />}
        </div>
      </div>
    </>
  );
}

function App() {
  const { guide, error, loading, refresh } = useGuide();
  const [selection, setSelection] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [settings, setSettings] = useState(initialProgrammeSettings);
  const [{ slot, time }, setSlot] = useState({ slot: 'now', time: null });
  const timeline = settings.view === 'timeline';
  const at = timeline ? now : (time ?? now);

  function changeSetting(name, value) {
    setSettings(previous => ({ ...previous, [name]: value }));
    try {
      localStorage.setItem(preferencesKey, JSON.stringify({ ...readPreferences(), [name]: value }));
    } catch { /* In-memory settings are still available. */ }
  }

  function changeSlot(value) {
    setSlot({ slot: value, time: value === 'now' ? null : nextSlot(value, Date.now()) });
  }
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const bounds = useMemo(() => guide && getTimelineBounds(guide.channels, guide.updated), [guide]);
  const queryTime = timeline ? (guide?.updated ?? 0) : at;
  const rows = useMemo(() => {
    if (!guide) return [];
    const matches = getProgrammeRows(guide.channels, settings, queryTime, timeline);
    return timeline ? matches.map(row => ({ ...row, latestEnds: indexEntries(row.entries) })) : matches;
  }, [guide, queryTime, settings, timeline]);

  return (
    <main className="lab-page">
      <header className="lab-header">
        <Typography component="h1" variant="h5">TeVe · {viewLabels[settings.view]}</Typography>
        <TextField select size="small" label="Erscheinungsbild" value="react" onChange={event => {
          const variant = frontendVariants.find(item => item.id === event.target.value);
          if (variant) location.assign(variant.href);
        }}>
          {frontendVariants.map(variant => <MenuItem key={variant.id} value={variant.id}>{variant.label}</MenuItem>)}
        </TextField>
      </header>
      <ProgrammeControls settings={settings} slot={slot} onChange={changeSetting} onSlot={changeSlot} />
      {loading && <LinearProgress aria-label="TV-Programm wird geladen" />}
      {error && <Alert severity="error">{error}</Alert>}
      {guide?.stale && <Alert severity="warning">Der zuletzt verfügbare Programmstand wird angezeigt.</Alert>}
      <div className="lab-actions"><Button onClick={refresh} disabled={loading}>Aktualisieren</Button>{guide && <span role="status">{rows.length} Sender</span>}</div>
      {rows.length > 0 && (timeline
        ? <Timeline rows={rows} bounds={bounds} now={now} onOpen={setSelection} />
        : <ProgrammeList view={settings.view} rows={rows} at={at} onOpen={setSelection} />)}
      {guide && !rows.length && <Alert severity="info">{timeline ? 'Keine passenden Sendungen im verfügbaren Programm.' : 'Keine passenden Sendungen zu dieser Zeit.'}</Alert>}
      <Dialog open={Boolean(selection)} onClose={() => setSelection(null)} aria-labelledby="programme-title" fullWidth maxWidth="sm">
        <DialogTitle id="programme-title">{selection?.programme.title}</DialogTitle>
        {selection && <DialogContent>
          <Typography gutterBottom>{selection.channel.name} · {date.format(selection.programme.start)} · {clock.format(selection.programme.start)}–{clock.format(selection.programme.end)} Uhr</Typography>
          {Number.isFinite(selection.programme.rating) && <Typography gutterBottom>IMDb {selection.programme.rating.toFixed(1).replace('.', ',')}</Typography>}
          {selection.programme.description && <Typography>{selection.programme.description}</Typography>}
        </DialogContent>}
        <DialogActions><Button onClick={() => setSelection(null)}>Schließen</Button></DialogActions>
      </Dialog>
    </main>
  );
}

createRoot(document.getElementById('root')).render(
  <CacheProvider value={cache}><ThemeProvider theme={theme}><CssBaseline /><App /></ThemeProvider></CacheProvider>,
);
