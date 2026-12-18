import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { TimeWheel } from './time-wheel.jsx';
import { createRoot } from 'react-dom/client';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Toolbar from '@mui/material/Toolbar';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import Button from '@mui/material/Button';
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
import { nextSlot } from '../../web/programme-time.js';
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
  return <div className="programme-fields">
    <TextField select size="small" label="Ansicht" value={settings.view} sx={{ minWidth: 130 }}
      onChange={event => onChange('view', event.target.value)}>
      {Object.entries(viewLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
    </TextField>
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger className="teve-control filter-trigger">
        Filter: {filterLabels[settings.filter]}{settings.imdbOnly ? ' · IMDb' : ''} <span aria-hidden="true">⌄</span>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="teve-filter-menu" align="start" sideOffset={5} collisionPadding={8}>
          <Dropdown.Label className="filter-label">Sendungskategorie</Dropdown.Label>
          <Dropdown.RadioGroup value={settings.filter} onValueChange={value => onChange('filter', value)}>
            {programmeFilters.map(value => <Dropdown.RadioItem className="filter-item" key={value} value={value} onSelect={event => event.preventDefault()}>
              <Dropdown.ItemIndicator className="filter-mark">✓</Dropdown.ItemIndicator>{filterLabels[value]}
            </Dropdown.RadioItem>)}
          </Dropdown.RadioGroup>
          <Dropdown.Separator className="filter-separator" />
          <Dropdown.CheckboxItem className="filter-item" checked={settings.imdbOnly} onCheckedChange={value => onChange('imdbOnly', value)} onSelect={event => event.preventDefault()}>
            <Dropdown.ItemIndicator className="filter-mark">✓</Dropdown.ItemIndicator>Nur mit IMDb
          </Dropdown.CheckboxItem>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
    {settings.view !== 'timeline' && <TextField select size="small" label="Sendezeit" value={slot} sx={{ minWidth: 105 }} onChange={event => onSlot(event.target.value)}>
      {slots.map(value => <MenuItem key={value} value={value}>{value === 'now' ? 'Jetzt' : value}</MenuItem>)}
    </TextField>}
  </div>;
}

function SettingsMenu({ onChange, frontend }) {
  const { setMode } = useColorScheme();
  useEffect(() => {
    const listener = event => {
      const { name, value } = event.detail;
      if (name === 'mode') setMode(value);
      else if (name === 'showPayTv' || name === 'accent') onChange(name, value);
    };
    document.addEventListener('teve-setting', listener);
    return () => document.removeEventListener('teve-setting', listener);
  }, [setMode, onChange]);
  return <teve-settings frontend={frontend} />;
}

const variant = new URLSearchParams(location.search).get('theme');
const monochrome = variant === 'shadcn';
const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data' },
  ...(monochrome ? {
    shape: { borderRadius: 10 },
    colorSchemes: {
      light: { palette: { primary: { main: '#242424' }, background: { default: '#fff', paper: '#fff' }, text: { primary: '#171717', secondary: '#484848' } } },
      dark: { palette: { primary: { main: '#e5e5e5' }, background: { default: '#171717', paper: '#171717' }, text: { primary: '#fafafa', secondary: '#d4d4d4' } } },
    },
  } : { colorSchemes: { light: true, dark: true } }),
});
const cache = createCache({ key: 'mui', nonce: document.querySelector('meta[name="csp-nonce"]').content });

function Timeline({ rows, bounds, now, onOpen, anchor, showGaps = false }) {
  const scroller = useRef(null);
  const [atEnd, setAtEnd] = useState(false);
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
    scroller.current.configure({ rows, bounds, now, anchor, showGaps });
  }, [rows, bounds, now, anchor, showGaps]);
  return <>
    <teve-epg ref={scroller} class="timeline-scroll" />
    {atEnd && <Typography variant="caption" role="status">Ende der verfügbaren Programmdaten</Typography>}
  </>;
}

function App({ frontend }) {
  const { guide, error, loading, refresh } = useGuide();
  const [selection, setSelection] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [settings, setSettings] = useState(initialProgrammeSettings);
  const [{ slot, time }, setSlot] = useState({ slot: 'now', time: null });
  const [step, setStep] = useState({ offset: 0, at: null });
  const timeline = settings.view === 'timeline';
  const [target, setTarget] = useState(() => ({ live: true }));
  const [accent, setAccent] = useState(() => readPreferences().accent || 'orange');
  useLayoutEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  const at = timeline ? now : (step.at ?? time ?? now);


  function changeSetting(name, value) {
    if (name === 'accent') { setAccent(value); savePreferences({ accent: value }); return; }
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
  useEffect(() => {
    if (bounds && !target.live && (target.time < bounds.start || target.time >= bounds.end)) setTarget({ live: true });
  }, [bounds, target]);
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
          <Typography component="div" variant="h6"><a className="teve-home-link" href={frontend === 'shadcn' ? '/lab/react/?theme=shadcn' : '/lab/react/'} aria-label="TeVe Startseite"><img src="/teve.svg" alt="" width="28" height="28" />TeVe</a></Typography>
          <IconButton type="button" aria-label="Aktualisieren" title="Aktualisieren" onClick={refresh} disabled={loading}
            sx={{ minWidth: 44, minHeight: 44 }}><svg width="22" height="22" aria-hidden="true"><use href="/icons.svg#arrow-clockwise" /></svg></IconButton>
          <section className="programme-header-controls" aria-label="Ansicht & Filter">
            <ProgrammeControlFields settings={settings} slot={slot} onChange={changeSetting} onSlot={changeSlot} />
          </section>
          <Box className="programme-settings" sx={{ flexShrink: 0 }}><SettingsMenu frontend={frontend} onChange={changeSetting} /></Box>
          {timeline && bounds && <TimeWheel bounds={bounds} now={now} value={target.live ? null : target.time}
            onChange={time => setTarget({ time })} onNow={() => setTarget({ live: true })} />}
        </Toolbar>
        {loading && <LinearProgress aria-label="TV-Programm wird geladen" sx={{ position: 'absolute', inset: '100% 0 auto' }} />}
      </AppBar>
      <Container component="main" className="programme-main" maxWidth="xl" sx={{ py: 1 }}>
      <h1 className="teve-visually-hidden">TV-Programm · {viewLabels[settings.view]}</h1>
      {error && <Alert severity="error">{error}</Alert>}
      {guide?.stale && <Alert severity="warning">Der zuletzt verfügbare Programmstand wird angezeigt.</Alert>}
      {step.offset !== 0 && <Typography component="div" variant="caption" role="status">{step.offset > 0 ? 'Spätere' : 'Frühere'} Sendungen ({step.offset > 0 ? '+' : ''}{step.offset})</Typography>}
      {rows.length > 0 && (timeline
        ? <Timeline rows={rows} bounds={bounds} now={now} anchor={target} onOpen={setSelection} showGaps={settings.filter === 'all' && !settings.imdbOnly} />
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

const useUxTheme = variant === 'ux-01';
if (monochrome) { document.title = 'TeVe · shadcn'; document.documentElement.dataset.teveTheme = 'shadcn'; }
if (useUxTheme) document.title = 'TeVe · UX 01';

createRoot(document.getElementById('root')).render(
  <CacheProvider value={cache}><ThemeProvider theme={theme} defaultMode={defaultMode} storageManager={null}><CssBaseline />{useUxTheme ? <UxApp Timeline={Timeline} /> : <App frontend={monochrome ? 'shadcn' : 'react'} />}</ThemeProvider></CacheProvider>,
);
