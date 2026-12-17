import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Toolbar from '@mui/material/Toolbar';
import useMediaQuery from '@mui/material/useMediaQuery';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LightModeIcon from '@mui/icons-material/LightMode';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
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
import { createTheme, ThemeProvider, useColorScheme } from '@mui/material/styles';
import { useGuide } from '../use-guide.js';
import { readPreferences, savePreferences } from '../../web/preferences.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { canStep, stepRows, getScheduleGaps } from '../../web/programme-step.js';
import { nextSlot, slotOnDay } from '../../web/programme-time.js';
import { UxApp } from './ux-app.jsx';
import { ProgrammeImage, ProgrammeList } from './programme-views.jsx';
import { getTimelineBounds, getVisibleEntries, halfHour, indexEntries, pixelsPerMs, rowHeight, rulerHeight } from './timeline.js';
import './app.css';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const score = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' });
const horizontalBuffer = 900;
const verticalBuffer = 5;
const viewLabels = { timeline: 'Zeitleiste', table: 'Tabelle', cards: 'Karten' };
const filterLabels = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport' };
const slots = ['now', '18:00', '20:15', '22:15'];
const jumpTimes = ['14:00', '16:30', '18:00', '19:00', '20:15', '22:00', '23:30'];
const colorModes = [
  { value: 'system', label: 'System', Icon: SettingsBrightnessIcon },
  { value: 'light', label: 'Hell', Icon: LightModeIcon },
  { value: 'dark', label: 'Dunkel', Icon: DarkModeIcon },
];

const savedMode = readPreferences().mode;
const defaultMode = colorModes.some(({ value }) => value === savedMode) ? savedMode : 'light';

function initialProgrammeSettings() {
  const saved = readPreferences();
  return {
    view: Object.hasOwn(viewLabels, saved.view) ? saved.view : 'timeline',
    filter: programmeFilters.includes(saved.filter) ? saved.filter : 'all',
    imdbOnly: saved.imdbOnly === true,
    showPayTv: saved.showPayTv === true,
  };
}

function ProgrammeControlFields({ settings, slot, onChange, onSlot }) {
  return (
    <Stack direction="row" useFlexGap spacing={1.5} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      <TextField select size="small" label="Ansicht" value={settings.view} sx={{ minWidth: 140 }}
        onChange={event => onChange('view', event.target.value)}>
        {Object.entries(viewLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
      <ToggleButtonGroup exclusive color="primary" value={settings.filter} aria-label="Sendungskategorie"
        onChange={(_, value) => { if (value) onChange('filter', value); }}>
        {programmeFilters.map(value => <ToggleButton key={value} value={value}>{filterLabels[value]}</ToggleButton>)}
      </ToggleButtonGroup>
      <FormControlLabel label="Nur mit IMDb" control={<Checkbox checked={settings.imdbOnly}
        onChange={event => onChange('imdbOnly', event.target.checked)} />} />
      {settings.view !== 'timeline' && (
        <TextField select size="small" label="Sendezeit" value={slot} sx={{ minWidth: 140 }} onChange={event => onSlot(event.target.value)}>
          {slots.map(value => <MenuItem key={value} value={value}>{value === 'now' ? 'Jetzt' : value}</MenuItem>)}
        </TextField>
      )}
    </Stack>
  );
}

function ProgrammeControls({ senderCount, ...props }) {
  const count = senderCount != null && <Typography variant="caption" role="status">{senderCount} Sender</Typography>;
  const wide = useMediaQuery(theme => theme.breakpoints.up('md'));
  const [expanded, setExpanded] = useState(false);
  if (wide) {
    return (
      <section className="programme-controls" aria-label="Ansicht & Filter">
        <ProgrammeControlFields {...props} />
        {count}
      </section>
    );
  }
  // On narrow screens the controls fold away; the settings live in App state and survive collapsing.
  return (
    <>
      <Accordion disableGutters variant="outlined" expanded={expanded} onChange={(_, open) => setExpanded(open)} sx={{ mb: .5 }}
        slotProps={{ heading: { component: 'h2' } }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} id="programme-controls-heading" aria-controls="programme-controls-content">
          <Typography component="span" variant="subtitle1">Ansicht &amp; Filter</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto', mr: 1, alignSelf: 'center' }}>
            {viewLabels[props.settings.view]} · {filterLabels[props.settings.filter]}
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <ProgrammeControlFields {...props} />
        </AccordionDetails>
      </Accordion>
      {count}
    </>
  );
}

function SettingsMenu({ onChange }) {
  const { setMode } = useColorScheme();
  useEffect(() => {
    const listener = event => {
      const { name, value } = event.detail;
      if (name === 'mode') setMode(value);
      else if (name === 'showPayTv') onChange(name, value);
    };
    document.addEventListener('teve-setting', listener);
    return () => document.removeEventListener('teve-setting', listener);
  }, [setMode, onChange]);
  return <teve-settings frontend="react" />;
}

const theme = createTheme({ cssVariables: { colorSchemeSelector: 'data' }, colorSchemes: { light: true, dark: true } });
const cache = createCache({ key: 'mui', nonce: document.querySelector('meta[name="csp-nonce"]').content });

const ChannelRow = memo(function ChannelRow({ row, index, start, from, until, now, focused, onOpen, onFocus, metrics, scale, showGaps }) {
  const { channel, entries, latestEnds } = row;
  const visible = getVisibleEntries(entries, latestEnds, from, until);
  if (focused && !visible.includes(focused)) visible.push(focused);
  return (
    <div className="channel-row" style={{ top: metrics.ruler + index * metrics.row }}>
      <div className="channel-name" title={channel.name}>
        {channel.number ? <small>{channel.number}</small> : null}
        <span>{channel.name}</span>
      </div>
      {showGaps && getScheduleGaps(entries).filter(gap => gap.end > from && gap.start < until).map(gap => (
        <div className="programme-data-gap" key={gap.start} style={{ marginInlineStart: (gap.start - start) * scale, width: (gap.end - gap.start) * scale }}>Keine Programmdaten</div>
      ))}
      {visible.map(programme => {
        const starts = clock.format(programme.start);
        const ends = clock.format(programme.end);
        const rating = Number.isFinite(programme.rating) ? `IMDb ${score.format(programme.rating)}` : '';
        const title = `${channel.name}, ${starts} bis ${ends} Uhr, ${programme.title}`;
        return (
          <div
            className="programme-slot"
            key={`${programme.start}-${programme.end}-${programme.title}`}
            style={{
              '--slot-start': `${(programme.start - start) * scale}px`,
              width: (programme.end - programme.start) * scale,
            }}
            data-live={programme.start <= now && now < programme.end || undefined}
            title={`${starts}–${ends} · ${programme.title}`}
          >
            <button type="button" className="programme-slot-content"
              aria-label={rating ? `${title}, ${rating}` : title}
              onFocus={() => onFocus(index, programme)} onBlur={() => onFocus(null)}
              onClick={() => onOpen({ channel, programme })}>
              <span className="programme-slot-time">{starts}<span className="programme-slot-end">–{ends}</span></span>
              <strong>{programme.title}</strong>
              {rating && <span className="programme-slot-rating">{rating}</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
});

function jumpTargets(now) {
  return [
    ...jumpTimes.map(label => ({ id: label, label, time: slotOnDay(label, now) })),
    { id: 'now', label: 'Jetzt', time: now },
    { id: 'tomorrow', label: 'Morgen früh', time: slotOnDay('06:00', now, 1) },
  ].sort((a, b) => a.time - b.time);
}

function TimelineJumpBar({ bounds, now, targets, onJump, selected }) {
  const rail = useRef(null);
  const nowButton = useRef(null);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const strip = rail.current;
      const button = nowButton.current.getBoundingClientRect();
      const position = button.left + button.width / 2 - strip.getBoundingClientRect().left - strip.clientWidth / 2;
      strip.scrollTo({ left: strip.scrollLeft + position, behavior: reducedMotion || document.documentElement.hasAttribute('data-teve-reduce-motion') ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  const selectedTime = selected?.id === 'now' || !selected ? now : selected.time;

  return (
    <div className="timeline-jump">
      <Typography id="timeline-jump-label" variant="subtitle2">Springe zu</Typography>
      <Typography className="timeline-jump-date" variant="body2" color="text.secondary" role="status">
        {date.format(selectedTime)} · {clock.format(selectedTime)}
      </Typography>
      <Stack className="timeline-jump-rail" ref={rail} direction="row" useFlexGap spacing={0.75} role="group" aria-labelledby="timeline-jump-label"
        sx={{ overflowX: 'auto', overscrollBehaviorX: 'contain', scrollbarWidth: 'thin', p: 0.5 }}>
        {targets.map(({ id, label, time }) => (
          <ToggleButton key={id} ref={id === 'now' ? nowButton : undefined} value={id} color="primary"
            selected={id === 'now' ? !selected || selected.id === 'now' : selected?.id === id && selected.time === time}
            disabled={id !== 'now' && (time < bounds.start || time >= bounds.end)}
            onClick={() => onJump(id === 'now' ? { id } : { id, time })}
            sx={{ flexShrink: 0, minHeight: 44, px: 1.5, py: 0.5, whiteSpace: 'nowrap', textTransform: 'none',
              '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: 2 } }}>
            {id === 'now' ? (
              <Stack component="span" sx={{ alignItems: 'center', lineHeight: 1.2 }}>
                <Box component="span" sx={{ fontSize: '0.75rem' }}>{label}</Box>
                <time dateTime={clock.format(now)}>{clock.format(now)}</time>
              </Stack>
            ) : label}
          </ToggleButton>
        ))}
      </Stack>
    </div>
  );
}

function Timeline({ rows, bounds, now, onOpen, anchor, showGaps = false }) {
  const scroller = useRef(null);
  const channelHeader = useRef(null);
  const [visibleWindow, setVisibleWindow] = useState(null);
  const [metrics, setMetrics] = useState({ ruler: rulerHeight, row: rowHeight });
  const [focus, setFocus] = useState(null);
  const [selectedJump, setSelectedJump] = useState(null);
  const [clippedTick, setClippedTick] = useState(null);
  const [visibleDay, setVisibleDay] = useState(() => date.format(now));
  const [atEnd, setAtEnd] = useState(false);
  const { start, end } = bounds;
  const landscape = useMediaQuery('(orientation: landscape)');
  const scale = pixelsPerMs * (landscape ? 0.6 : 1);
  const positionRef = useRef(null);
  const timelineWidth = (end - start) * scale;
  const onFocus = useCallback((index, programme) => setFocus(index === null ? null : { index, programme }), []);
  const targets = useMemo(() => jumpTargets(now), [now]);
  // After a Berlin date change or an EPG update a fixed target can move or leave the timeline.
  // Fall back to "Jetzt" so the selection, the status line and the scroll position agree again.
  if (selectedJump && selectedJump.id !== 'now' && !targets.some(target => target.id === selectedJump.id
    && target.time === selectedJump.time && target.time >= start && target.time < end)) {
    setSelectedJump(null);
  }
  useLayoutEffect(() => {
    // "Jetzt" resolves to the current time whenever the timeline is aligned, also after new EPG bounds.
    const time = anchor ? (anchor.live ? Date.now() : anchor.time)
      : selectedJump && selectedJump.id !== 'now' ? selectedJump.time : Date.now();
    const previous = positionRef.current;
    const element = scroller.current;
    const sameTarget = previous && previous.anchor === anchor && previous.selectedJump === selectedJump;
    const manuallyScrolled = sameTarget && Math.abs(previous.lastLeft - previous.alignedLeft) > 2;
    const previousTime = previous && previous.start + previous.lastLeft / previous.scale;
    element.scrollLeft = sameTarget && (manuallyScrolled || previous.scale !== scale)
      ? Math.max(0, (previousTime - start) * scale)
      : Math.max(0, (time - start) * scale - 20);
    positionRef.current = { start, end, anchor, selectedJump, scale, lastLeft: element.scrollLeft, alignedLeft: manuallyScrolled ? -100 : element.scrollLeft };
  }, [anchor, selectedJump, start, end, scale]);

  useLayoutEffect(() => {
    const element = scroller.current;
    let frame = 0;
    function measure() {
      frame = 0;
      const left = Math.max(0, element.scrollLeft);
      if (positionRef.current) positionRef.current.lastLeft = left;
      const leftTime = start + left / scale;
      const leadingTick = Math.floor(leftTime / halfHour) * halfHour;
      setVisibleDay(date.format(leftTime));
      setClippedTick(left - (leadingTick - start) * scale > 1 ? leadingTick : null);
      setAtEnd(left >= Math.max(0, element.scrollWidth - element.clientWidth) - 1);
      const top = Math.max(0, element.scrollTop);
      const width = Math.max(0, element.clientWidth - channelHeader.current.offsetWidth);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const ruler = channelHeader.current.parentElement.getBoundingClientRect().height;
      const row = rem * parseFloat(getComputedStyle(element).getPropertyValue('--timeline-row-height'));
      setMetrics(previous => previous.ruler === ruler && previous.row === row ? previous : { ruler, row });
      const height = Math.max(0, element.clientHeight - ruler);
      element.style.setProperty('--time-scroll-left', `${left}px`);
      element.style.setProperty('--time-viewport-width', `${width}px`);
      // Moving inside a buffered window needs no React update.
      const block = Math.floor(left / (horizontalBuffer / 2));
      const firstRow = Math.max(0, Math.floor(top / row) - verticalBuffer);
      const lastRow = Math.min(rows.length, Math.ceil((top + height) / row) + verticalBuffer);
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
  }, [rows.length, scale, start]);

  const from = start + (visibleWindow?.from ?? 0) / scale;
  const until = start + (visibleWindow?.until ?? 0) / scale;
  const visibleRows = visibleWindow ? rows.slice(visibleWindow.firstRow, visibleWindow.lastRow).map((_, index) => visibleWindow.firstRow + index) : [];
  const focused = focus && rows[focus.index]?.entries.includes(focus.programme) ? focus : null;
  if (visibleWindow && focused && !visibleRows.includes(focused.index)) visibleRows.push(focused.index);
  visibleRows.sort((a, b) => a - b);
  const ticks = [];
  for (let tick = Math.ceil(from / halfHour) * halfHour; tick < Math.min(until, end); tick += halfHour) ticks.push(tick);

  return (
    <>
      {!anchor && <TimelineJumpBar bounds={bounds} now={now} targets={targets} selected={selectedJump} onJump={setSelectedJump} />}
      <div className="timeline-scroll" ref={scroller} tabIndex={0} role="region" aria-label="TV-Zeitleiste">
        <div className="timeline-track" style={{ '--time-width': `${timelineWidth}px`, height: metrics.ruler + rows.length * metrics.row }}>
          <div className="timeline-ruler">
            <div className="channel-heading" ref={channelHeader}><span>Sender</span><small>{visibleDay}</small></div>
            {ticks.map(tick => (
              <div className="timeline-tick" key={tick} style={{ marginInlineStart: (tick - start) * scale }}>
                {tick !== clippedTick && <>
                  {date.format(tick - halfHour) !== date.format(tick) && <small>{date.format(tick)}</small>}
                  {clock.format(tick)}
                </>}
              </div>
            ))}
          </div>
          {visibleRows.map(index => (
            <ChannelRow key={rows[index].channel.id} row={rows[index]} index={index} start={start}
              from={from} until={until} now={now} focused={focused?.index === index ? focused.programme : null}
              onOpen={onOpen} onFocus={onFocus} metrics={metrics} scale={scale} showGaps={showGaps} />
          ))}
          {now >= start && now < end && <div className="timeline-now" aria-hidden="true" style={{ marginInlineStart: (now - start) * scale }} />}
        </div>
      </div>
      {atEnd && <Typography variant="caption" role="status">Ende der verfügbaren Programmdaten</Typography>}
    </>
  );
}

function App() {
  const { guide, error, loading, refresh } = useGuide();
  const [selection, setSelection] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [settings, setSettings] = useState(initialProgrammeSettings);
  const [{ slot, time }, setSlot] = useState({ slot: 'now', time: null });
  const [step, setStep] = useState({ offset: 0, at: null });
  const timeline = settings.view === 'timeline';
  const at = timeline ? now : (step.at ?? time ?? now);


  function changeSetting(name, value) {
    setStep({ offset: 0, at: null });
    setSettings(previous => ({ ...previous, [name]: value }));
    savePreferences({ [name]: value });
  }

  function changeSlot(value) {
    setStep({ offset: 0, at: null });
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
    const matches = getProgrammeRows(guide.channels, settings, queryTime, timeline || !!step.offset);
    if (timeline) return matches.map(row => ({ ...row, latestEnds: indexEntries(row.entries) }));
    return step.offset ? stepRows(matches, queryTime, step.offset).filter(row => row.program) : matches;
  }, [guide, queryTime, settings, timeline, step.offset]);
  function stepProgramme(direction) {
    if (!guide || settings.view !== 'table') return;
    setStep(previous => {
      const reference = previous.at ?? time ?? Date.now();
      const candidates = getProgrammeRows(guide.channels, settings, reference, true);
      if (!canStep(candidates, reference, previous.offset, direction)) return previous;
      const offset = previous.offset + direction;
      return { offset, at: offset ? reference : null };
    });
  }

  return (
    <>
      <AppBar position="sticky" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar className="programme-toolbar" variant="dense">
          <Typography component="h1" variant="h6">TeVe · {viewLabels[settings.view]}</Typography>
          <IconButton type="button" aria-label="Aktualisieren" title="Aktualisieren" onClick={refresh} disabled={loading}
            sx={{ minWidth: 44, minHeight: 44 }}><svg width="22" height="22" aria-hidden="true"><use href="/icons.svg#arrow-clockwise" /></svg></IconButton>
          <Box sx={{ ml: 'auto', flexShrink: 0 }}><SettingsMenu onChange={changeSetting} /></Box>
        </Toolbar>
        {loading && <LinearProgress aria-label="TV-Programm wird geladen" sx={{ position: 'absolute', inset: '100% 0 auto' }} />}
      </AppBar>
      <Container component="main" className="programme-main" maxWidth="xl" sx={{ py: 1 }}>
      <ProgrammeControls settings={settings} slot={slot} senderCount={guide ? rows.length : null} onChange={changeSetting} onSlot={changeSlot} />
      {error && <Alert severity="error">{error}</Alert>}
      {guide?.stale && <Alert severity="warning">Der zuletzt verfügbare Programmstand wird angezeigt.</Alert>}
      {step.offset !== 0 && <Typography component="div" variant="caption" role="status">{step.offset > 0 ? 'Spätere' : 'Frühere'} Sendungen ({step.offset > 0 ? '+' : ''}{step.offset})</Typography>}
      {rows.length > 0 && (timeline
        ? <Timeline rows={rows} bounds={bounds} now={now} onOpen={setSelection} showGaps={settings.filter === 'all' && !settings.imdbOnly} />
        : <ProgrammeList view={settings.view} rows={rows} at={at} onOpen={setSelection} onStep={stepProgramme} />)}
      {guide && !rows.length && <Alert severity="info">{timeline ? 'Keine passenden Sendungen im verfügbaren Programm.' : 'Keine passenden Sendungen zu dieser Zeit.'}</Alert>}
      <Dialog open={Boolean(selection)} onClose={() => setSelection(null)} aria-labelledby="programme-title" fullWidth maxWidth="sm">
        <DialogTitle id="programme-title">{selection?.programme.title}</DialogTitle>
        {selection && <DialogContent>
          <ProgrammeImage programme={selection.programme} eager sx={{ borderRadius: 1, mb: 2 }} />
          <Typography gutterBottom>{selection.channel.name} · {date.format(selection.programme.start)} · {clock.format(selection.programme.start)}–{clock.format(selection.programme.end)} Uhr</Typography>
          {Number.isFinite(selection.programme.rating) && <Typography gutterBottom>IMDb {selection.programme.rating.toFixed(1).replace('.', ',')}</Typography>}
          {selection.programme.description && <Typography>{selection.programme.description}</Typography>}
        </DialogContent>}
        <DialogActions><Button onClick={() => setSelection(null)}>Schließen</Button></DialogActions>
      </Dialog>
      </Container>
    </>
  );
}

const useUxTheme = new URLSearchParams(location.search).get('theme') === 'ux-01';
if (useUxTheme) document.title = 'TeVe · UX 01';

createRoot(document.getElementById('root')).render(
  <CacheProvider value={cache}><ThemeProvider theme={theme} defaultMode={defaultMode} storageManager={null}><CssBaseline />{useUxTheme ? <UxApp Timeline={Timeline} /> : <App />}</ThemeProvider></CacheProvider>,
);
