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
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Toolbar from '@mui/material/Toolbar';
import useMediaQuery from '@mui/material/useMediaQuery';
import CheckIcon from '@mui/icons-material/Check';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LightModeIcon from '@mui/icons-material/LightMode';
import SettingsIcon from '@mui/icons-material/Settings';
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
import { frontendVariants } from '../../web/frontend-variants.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { nextSlot, slotOnDay } from '../../web/programme-time.js';
import { ProgrammeImage, ProgrammeList } from './programme-views.jsx';
import { getTimelineBounds, getVisibleEntries, halfHour, indexEntries, pixelsPerMs, rowHeight, rulerHeight } from './timeline.js';
import './app.css';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' });
const horizontalBuffer = 900;
const verticalBuffer = 5;
const viewLabels = { timeline: 'Zeitleiste', table: 'Tabelle', cards: 'Karten' };
const filterLabels = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport' };
const slots = ['now', '18:00', '20:15', '22:15'];
const jumpTimes = ['14:00', '16:30', '18:00', '19:00', '20:15', '22:00', '23:30'];
const preferencesKey = 'TeVe-preferences-v1';
const colorModes = [
  { value: 'system', label: 'System', Icon: SettingsBrightnessIcon },
  { value: 'light', label: 'Hell', Icon: LightModeIcon },
  { value: 'dark', label: 'Dunkel', Icon: DarkModeIcon },
];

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

function ProgrammeControlFields({ settings, slot, onChange, onSlot }) {
  return (
    <Stack direction="row" useFlexGap spacing={2} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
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

function ProgrammeControls(props) {
  const wide = useMediaQuery(theme => theme.breakpoints.up('md'));
  const [expanded, setExpanded] = useState(false);
  if (wide) {
    return (
      <Paper component="section" variant="outlined" aria-labelledby="programme-controls-heading" sx={{ p: 2, mb: 2 }}>
        <Typography id="programme-controls-heading" component="h2" variant="subtitle1" gutterBottom>Ansicht &amp; Filter</Typography>
        <ProgrammeControlFields {...props} />
      </Paper>
    );
  }
  // On narrow screens the controls fold away; the settings live in App state and survive collapsing.
  return (
    <Accordion disableGutters variant="outlined" expanded={expanded} onChange={(_, open) => setExpanded(open)} sx={{ mb: 2 }}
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
  );
}

function SettingsMenu() {
  const { mode, setMode } = useColorScheme();
  const [anchor, setAnchor] = useState(null);
  useEffect(() => {
    // Follow the brightness chosen in the Bootstrap interface.
    const saved = readPreferences().mode;
    if (colorModes.some(item => item.value === saved)) setMode(saved);
  }, [setMode]);
  function chooseMode(value) {
    setMode(value);
    try {
      localStorage.setItem(preferencesKey, JSON.stringify({ ...readPreferences(), mode: value }));
    } catch { /* The mode is still kept by Material UI. */ }
  }
  const open = Boolean(anchor);
  return (
    <>
      <IconButton color="inherit" aria-label="Einstellungen" id="settings-button" aria-haspopup="true"
        aria-controls={open ? 'settings-menu' : undefined} aria-expanded={open || undefined}
        onClick={event => setAnchor(event.currentTarget)}>
        <SettingsIcon />
      </IconButton>
      <Menu id="settings-menu" anchorEl={anchor} open={open} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ list: { 'aria-labelledby': 'settings-button' } }}>
        <ListSubheader>Helligkeit</ListSubheader>
        {colorModes.map(({ value, label, Icon }) => (
          <MenuItem key={value} selected={mode === value} onClick={() => chooseMode(value)}>
            <ListItemIcon><Icon fontSize="small" /></ListItemIcon>
            <ListItemText>{label}</ListItemText>
            {mode === value && <CheckIcon fontSize="small" />}
          </MenuItem>
        ))}
        <Divider />
        <ListSubheader>Oberfläche</ListSubheader>
        {frontendVariants.map(variant => (
          <MenuItem key={variant.id} selected={variant.id === 'react'} onClick={() => { if (variant.id !== 'react') location.assign(variant.href); setAnchor(null); }}>
            <ListItemText>{variant.label}</ListItemText>
            {variant.id === 'react' && <CheckIcon fontSize="small" />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

const theme = createTheme({ cssVariables: { colorSchemeSelector: 'data' }, colorSchemes: { light: true, dark: true } });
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
      strip.scrollTo({ left: strip.scrollLeft + position, behavior: reducedMotion ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  const selectedTime = selected?.id === 'now' || !selected ? now : selected.time;

  return (
    <Box sx={{ mb: 1 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
        <Typography id="timeline-jump-label" variant="subtitle2">Springe zu</Typography>
        <Typography variant="body2" color="text.secondary" role="status">
          {date.format(selectedTime)} · {clock.format(selectedTime)}
        </Typography>
      </Stack>
      <Stack ref={rail} direction="row" useFlexGap spacing={0.75} role="group" aria-labelledby="timeline-jump-label"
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
    </Box>
  );
}

function Timeline({ rows, bounds, now, onOpen }) {
  const scroller = useRef(null);
  const channelHeader = useRef(null);
  const [visibleWindow, setVisibleWindow] = useState(null);
  const [focus, setFocus] = useState(null);
  const [selectedJump, setSelectedJump] = useState(null);
  const { start, end } = bounds;
  const timelineWidth = (end - start) * pixelsPerMs;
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
    const time = selectedJump && selectedJump.id !== 'now' ? selectedJump.time : Date.now();
    scroller.current.scrollLeft = Math.max(0, (time - start) * pixelsPerMs - 20);
  }, [selectedJump, start, end]);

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
      <TimelineJumpBar bounds={bounds} now={now} targets={targets} selected={selectedJump} onJump={setSelectedJump} />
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
    <>
      <AppBar position="sticky" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar>
          <Typography component="h1" variant="h6" sx={{ flexGrow: 1 }}>TeVe · {viewLabels[settings.view]}</Typography>
          <SettingsMenu />
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth="xl" sx={{ py: 2 }}>
      <ProgrammeControls settings={settings} slot={slot} onChange={changeSetting} onSlot={changeSlot} />
      {loading && <LinearProgress aria-label="TV-Programm wird geladen" />}
      {error && <Alert severity="error">{error}</Alert>}
      {guide?.stale && <Alert severity="warning">Der zuletzt verfügbare Programmstand wird angezeigt.</Alert>}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', my: 1.5 }}><Button onClick={refresh} disabled={loading}>Aktualisieren</Button>{guide && <Typography variant="body2" role="status">{rows.length} Sender</Typography>}</Stack>
      {rows.length > 0 && (timeline
        ? <Timeline rows={rows} bounds={bounds} now={now} onOpen={setSelection} />
        : <ProgrammeList view={settings.view} rows={rows} at={at} onOpen={setSelection} />)}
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

createRoot(document.getElementById('root')).render(
  <CacheProvider value={cache}><ThemeProvider theme={theme}><CssBaseline /><App /></ThemeProvider></CacheProvider>,
);
