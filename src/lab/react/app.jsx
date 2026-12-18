import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { canStep, stepRows } from '../../web/programme-step.js';
import { nextSlot, slotOnDay } from '../../web/programme-time.js';
import { UxApp } from './ux-app.jsx';
import { ProgrammeImage, ProgrammeList } from './programme-views.jsx';
import { getTimelineBounds, indexEntries } from './timeline.js';
import '../../web/teve-epg.js';
import '../../web/teve-epg.css';
import './app.css';

const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const score = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' });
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
  const [selectedJump, setSelectedJump] = useState(null);
  const [atEnd, setAtEnd] = useState(false);
  const targets = useMemo(() => jumpTargets(now), [now]);
  const { start, end } = bounds;
  if (selectedJump && selectedJump.id !== 'now' && !targets.some(target => target.id === selectedJump.id
    && target.time === selectedJump.time && target.time >= start && target.time < end)) {
    setSelectedJump(null);
  }
  useLayoutEffect(() => {
    const element = scroller.current;
    const open = event => onOpen(event.detail);
    const endChange = event => setAtEnd(event.detail);
    element.addEventListener('epg-programme-open', open);
    element.addEventListener('epg-end-change', endChange);
    return () => {
      element.removeEventListener('epg-programme-open', open);
      element.removeEventListener('epg-end-change', endChange);
    };
  }, [onOpen]);
  useLayoutEffect(() => {
    scroller.current.configure({ rows, bounds, now, anchor, selectedJump, showGaps });
  }, [rows, bounds, now, anchor, selectedJump, showGaps]);
  return <>
    {!anchor && <TimelineJumpBar bounds={bounds} now={now} targets={targets} selected={selectedJump} onJump={setSelectedJump} />}
    <teve-epg ref={scroller} class="timeline-scroll" />
    {atEnd && <Typography variant="caption" role="status">Ende der verfügbaren Programmdaten</Typography>}
  </>;
}

function App() {
  const { guide, error, loading, refresh } = useGuide();
  const [selection, setSelection] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [settings, setSettings] = useState(initialProgrammeSettings);
  const [{ slot, time }, setSlot] = useState({ slot: 'now', time: null });
  const [step, setStep] = useState({ offset: 0, at: null });
  const timeline = settings.view === 'timeline';
  const inlineTimeline = useMediaQuery('(min-width: 75rem)');
  const inlineOther = useMediaQuery('(min-width: 90rem)');
  const inlineControls = timeline ? inlineTimeline : inlineOther;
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
          <Typography component="div" variant="h6"><a className="teve-home-link" href="/lab/react/" aria-label="TeVe Startseite"><img src="/teve.svg" alt="" width="28" height="28" />TeVe</a></Typography>
          <IconButton type="button" aria-label="Aktualisieren" title="Aktualisieren" onClick={refresh} disabled={loading}
            sx={{ minWidth: 44, minHeight: 44 }}><svg width="22" height="22" aria-hidden="true"><use href="/icons.svg#arrow-clockwise" /></svg></IconButton>
          {inlineControls && <section className="programme-header-controls" aria-label="Ansicht & Filter">
            <ProgrammeControlFields settings={settings} slot={slot} onChange={changeSetting} onSlot={changeSlot} />
            {guide && <Typography variant="caption" role="status">{rows.length} Sender</Typography>}
          </section>}
          <Box sx={{ ml: 'auto', flexShrink: 0 }}><SettingsMenu onChange={changeSetting} /></Box>
        </Toolbar>
        {loading && <LinearProgress aria-label="TV-Programm wird geladen" sx={{ position: 'absolute', inset: '100% 0 auto' }} />}
      </AppBar>
      <Container component="main" className="programme-main" maxWidth="xl" sx={{ py: 1 }}>
      <h1 className="teve-visually-hidden">TV-Programm · {viewLabels[settings.view]}</h1>
      {!inlineControls && <ProgrammeControls settings={settings} slot={slot} senderCount={guide ? rows.length : null} onChange={changeSetting} onSlot={changeSlot} />}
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
