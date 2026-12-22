import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup,
  DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuCheckboxItem,
} from './ui/dropdown-menu';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { TimeWheel } from './time-wheel.jsx';
import { useColorScheme } from '@mui/material/styles';
import { canStep, stepRows, installProgrammeSwipe } from '../../web/programme-step.js';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useGuide } from '../use-guide.js';
import { readPreferences, savePreferences } from '../../web/preferences.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { slotOnDay } from '../../web/programme-time.js';
import { ChannelLabel, ProgrammeImage } from './programme-views.jsx';
import { getTimelineBounds, indexEntries } from './timeline.js';
import './ux.css';

const berlin = { timeZone: 'Europe/Berlin' };
const clock = new Intl.DateTimeFormat('de-DE', { ...berlin, hour: '2-digit', minute: '2-digit' });
const shortDate = new Intl.DateTimeFormat('de-DE', { ...berlin, weekday: 'short', day: 'numeric', month: 'short' });
const calendarDay = new Intl.DateTimeFormat('de-DE', { ...berlin, dateStyle: 'short' });
const score = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const filters = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport', mensSport: 'Männersport' };
const views = { auto: 'Automatisch', list: 'Liste', cards: 'Karten', timeline: 'Zeitleiste' };
const viewPaths = {
  auto: 'M8 3h8v18H8zM10 17h4',
  list: 'M4 5h16M4 12h16M4 19h16',
  cards: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  timeline: 'M3 4v16M7 5h8M11 12h10M7 19h6',
};
function ViewIcon({ view }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={viewPaths[view]} /></svg>;
}
const timeRange = programme => `${clock.format(programme.start)}–${clock.format(programme.end)}`;

function ShowButton({ channel, programme, onOpen, next = false, channelLabel = false, reference = programme.start, live = false, showRatings = false, card = false }) {
  return (
    <Button variant="ghost" className={next ? 'ux-next transition-none' : 'ux-show transition-none'} type="button" aria-current={live ? "time" : undefined} onClick={() => onOpen({ channel, programme })}>
      {card && <ProgrammeImage programme={programme} />}
      <span className="ux-show-time">{next && 'Danach '}{calendarDay.format(reference) !== calendarDay.format(programme.start) && shortDate.format(programme.start) + ' · '}{next ? clock.format(programme.start) : timeRange(programme)}</span>
      <strong>{programme.title}</strong>
      {channelLabel && <span className="ux-show-time"><ChannelLabel channel={channel} badge={card} /></span>}
      {showRatings && Number.isFinite(programme.rating) && <span className="ux-show-time">IMDb {score.format(programme.rating)}</span>}
      <span className="ux-chevron" aria-hidden="true">›</span>
    </Button>
  );
}

function ProgrammeCard({ cards, children }) {
  return cards ? <Card className="gap-2 p-2 min-w-0">{children}</Card> : children;
}

function ChannelList({ rows, at, now, live, onOpen, showRatings, cards }) {
  return (
    <ul className={cards ? "ux-list ux-cards" : "ux-list"} aria-label={cards ? "TV-Programm als Karten" : "Programm nach Sender"}>
      {rows.map(({ channel, entries, program }) => {
        const next = entries.find(entry => entry.start >= (program?.end ?? at));
        const elapsed = program && 100 * (now - program.start) / (program.end - program.start);
        return (
          <li className="ux-channel" key={channel.id}>
            <ProgrammeCard cards={cards}>
            <h2><ChannelLabel channel={channel} badge={cards} /></h2>
            {program
              ? <ShowButton card={cards} showRatings={showRatings} channel={channel} programme={program} reference={at} onOpen={onOpen} live={program.start <= now && now < program.end} />
              : <p className="ux-show-time">Zu dieser Zeit ist keine Sendung eingetragen.</p>}
            {live && program && <Progress className="h-1" aria-label={`Fortschritt von ${program.title}`} value={Math.max(0, Math.min(100, elapsed))} max={100} />}
            {next && <ShowButton showRatings={showRatings} channel={channel} programme={next} reference={program?.start ?? at} onOpen={onOpen} next />}
            </ProgrammeCard>
          </li>
        );
      })}
    </ul>
  );
}

function ShowList({ shows, onOpen, now, showRatings, cards }) {
  return (
    <ol className={cards ? "ux-list ux-cards" : "ux-list"} aria-label={cards ? "TV-Programm als Karten" : "Passende Sendungen nach Sender"}>
      {shows.map(({ channel, programme }) => (
        <li className="ux-channel" key={`${channel.id}-${programme.start}-${programme.title}`}>
          <ProgrammeCard cards={cards}><ShowButton card={cards} showRatings={showRatings} channel={channel} programme={programme} onOpen={onOpen} channelLabel live={programme.start <= now && now < programme.end} /></ProgrammeCard>
        </li>
      ))}
    </ol>
  );
}

function Details({ selection, onClose, showRatings }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (selection && !ref.current.open) ref.current.showModal();
  }, [selection]);

  return (
    <dialog ref={ref} className="ux-dialog ux-details" aria-labelledby="ux-details-title" onClose={onClose}>
      {selection && (
        <>
          <form method="dialog" className="ux-dialog-head">
            <h2 id="ux-details-title">{selection.programme.title}</h2>
            <Button variant="outline" autoFocus>Schließen</Button>
          </form>
          <p>{selection.channel.name} · {shortDate.format(selection.programme.start)} · {timeRange(selection.programme)}</p>
          {showRatings && Number.isFinite(selection.programme.rating) && <p>IMDb {score.format(selection.programme.rating)}</p>}
          <ProgrammeImage programme={selection.programme} eager />
          {selection.programme.description && <p>{selection.programme.description}</p>}
        </>
      )}
    </dialog>
  );
}

export function UxApp({ Timeline }) {
  const { guide, error, loading, refresh } = useGuide();
  const wide = useMediaQuery('(min-width: 40rem)');
  const { setMode } = useColorScheme();
  const [view, setView] = useState(() => {
    const saved = readPreferences().flowView;
    return Object.hasOwn(views, saved) ? saved : 'auto';
  });
  const [compactView, setCompactView] = useState(() => readPreferences().flowCompactView === 'cards' ? 'cards' : 'list');
  const activeView = view === 'auto' ? (wide ? 'timeline' : compactView) : view;
  const cards = activeView === 'cards';
  const timeline = activeView === 'timeline';
  function changeView(next) {
    setView(next);
    if (next === 'list' || next === 'cards') {
      setCompactView(next);
      savePreferences({ flowView: next, flowCompactView: next });
    } else savePreferences({ flowView: next });
  }
  const [now, setNow] = useState(Date.now);
  const [selection, setSelection] = useState(null);
  const [settings, setSettings] = useState(() => {
    const saved = readPreferences();
    return {
      filter: programmeFilters.includes(saved.filter) ? saved.filter : 'all',
      imdbOnly: saved.imdbOnly === true,
      showPayTv: saved.showPayTv === true,
    };
  });
  const [accent, setAccent] = useState(() => {
    const saved = readPreferences().flowAccent;
    return ['default', 'orange', 'green', 'blue', 'violet', 'rose', 'teal'].includes(saved) ? saved : 'default';
  });
  useLayoutEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  const [draftTime, setDraftTime] = useState('20:15');
  const [draftDay, setDraftDay] = useState(Date.now);
  const [draftInstant, setDraftInstant] = useState(null);
  const [timeError, setTimeError] = useState('');
  const [target, setTarget] = useState({ live: true });
  const [step, setStep] = useState({ offset: 0, at: null });
  const content = useRef(null);
  const day = target.live ? now : target.day;
  const time = target.live ? clock.format(now) : target.slot;
  const anchor = useMemo(() => target.live ? target : { time: target.instant ?? slotOnDay(target.slot, target.day) }, [target]);
  const at = step.at ?? (anchor.live ? now : anchor.time);
  const dayEnd = slotOnDay('00:00', day, 1);
  const timePicker = useRef(null);
  const bounds = useMemo(() => guide && getTimelineBounds(guide.channels, guide.updated), [guide]);
  useEffect(() => {
    if (bounds && !target.live && (anchor.time < bounds.start || anchor.time >= bounds.end)) {
      setTarget({ live: true });
      setStep({ offset: 0, at: null });
    }
  }, [bounds, target, anchor]);
  const rows = useMemo(() => guide ? getProgrammeRows(guide.channels, settings, guide.updated, true) : [], [guide, settings]);
  const timelineRows = useMemo(() => timeline ? rows.map(row => ({ ...row, latestEnds: indexEntries(row.entries) })) : [], [timeline, rows]);
  const channelRows = useMemo(() => step.offset ? stepRows(rows, at, step.offset).filter(row => row.program) : rows.map(row => ({
    ...row,
    program: row.entries.findLast(entry => entry.start <= at && at < entry.end),
  })).filter(row => row.program || row.entries.some(entry => entry.start >= at && entry.start < dayEnd)), [rows, at, dayEnd, step.offset]);
  // The guide already orders channels by number and each schedule by start time.
  const shows = useMemo(() => settings.filter === 'all' || timeline ? [] : rows.flatMap(({ channel, entries }) =>
    entries.filter(programme => programme.end > at && programme.start < dayEnd)
      .map(programme => ({ channel, programme }))
  ), [settings.filter, timeline, rows, at, dayEnd]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, []);

  function changeSetting(name, value) {
    setStep({ offset: 0, at: null });
    setSettings(previous => ({ ...previous, [name]: value }));
    savePreferences({ [name]: value });
  }

  useEffect(() => {
    const listener = event => {
      const { name, value } = event.detail;
      if (name === 'mode') setMode(value);
      else if (name === 'flowAccent') setAccent(value);
      else if (name === 'showPayTv' || name === 'imdbOnly') changeSetting(name, value);
    };
    document.addEventListener('teve-setting', listener);
    return () => document.removeEventListener('teve-setting', listener);
  }, [setMode]);
  useEffect(() => {
    if (timeline) { setStep({ offset: 0, at: null }); return; }
    return installProgrammeSwipe(content.current, direction => {
      setStep(previous => {
        const reference = previous.at ?? (anchor.live ? Date.now() : anchor.time);
        if (!canStep(rows, reference, previous.offset, direction)) return previous;
        const offset = previous.offset + direction;
        return { offset, at: offset ? reference : null };
      });
    });
  }, [timeline, rows, anchor]);
  function selectTime(slot, selectedDay, instant = null) {
    if (!slot || clock.format(slotOnDay(slot, selectedDay)) !== slot) {
      setTimeError('Diese Uhrzeit gibt es an diesem Tag wegen der Zeitumstellung nicht.');
      return false;
    }
    setTimeError('');
    setStep({ offset: 0, at: null });
    setTarget({ live: false, day: selectedDay, slot, instant });
    return true;
  }

  function moveDay(offset) {
    setDraftDay(slotOnDay('12:00', draftDay, offset));
    setDraftInstant(null);
    setTimeError('');
  }

  function hasDay(offset) {
    return bounds && slotOnDay('00:00', draftDay, offset) < bounds.end &&
      slotOnDay('00:00', draftDay, offset + 1) > bounds.start;
  }

  const draftSlot = draftTime ? slotOnDay(draftTime, draftDay) : null;
  const wheelTime = draftInstant ?? (target.live && draftDay === day && draftTime === time ? null : draftSlot);
  const today = calendarDay.format(draftDay) === calendarDay.format(now);
  const filterLabel = `Filter: ${filters[settings.filter]}${settings.imdbOnly ? ', IMDb aktiv' : ''}`;
  const listEmpty = settings.filter === 'all' || step.offset ? channelRows.length === 0 : shows.length === 0;
  const empty = timeline ? timelineRows.length === 0 || at >= bounds?.end || dayEnd <= bounds?.start : listEmpty;

  return (
    <div className="ux-page">
      <a className="ux-skip" href="#ux-programme">Zum TV-Programm</a>
      <header className="ux-header">
        <div className="ux-toolbar">
          <a className="teve-home-link ux-brand-name" href="/lab/react/?theme=ux-01" aria-label="TeVe Startseite"><img src="/teve.svg" alt="" width="28" height="28" />TeVe</a>
          <div className="ux-nav-actions">
            <Button variant="ghost" size="icon" type="button" className="ux-refresh" aria-label="Aktualisieren" title="Aktualisieren" disabled={loading} onClick={refresh}><svg width="22" height="22" aria-hidden="true"><use href="/icons.svg#arrow-clockwise" /></svg></Button>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="ux-view-trigger" aria-label={`Ansicht: ${views[view]}${view === 'auto' ? ' (' + views[activeView] + ')' : ''}`} title={`Ansicht: ${views[view]}`}>
                <ViewIcon view={activeView} />
              </Button></DropdownMenuTrigger>
              <DropdownMenuContent className="ux-filter-menu ux-view-menu z-[1500]" align="end" sideOffset={5} collisionPadding={8}>
                <DropdownMenuLabel className="filter-label">Ansicht</DropdownMenuLabel>
                <DropdownMenuRadioGroup aria-label="Ansicht" value={view} onValueChange={changeView}>
                  {Object.entries(views).map(([key, label]) => <DropdownMenuRadioItem key={key} value={key} className="filter-item"><ViewIcon view={key} />{label}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="ux-filter-trigger" aria-label={filterLabel} title={filterLabel} data-active={settings.filter !== 'all' || settings.imdbOnly}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>
              </Button></DropdownMenuTrigger>
              <DropdownMenuContent className="ux-filter-menu z-[1500]" align="end" sideOffset={5} collisionPadding={8}>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="filter-label">Sendungskategorie</DropdownMenuLabel>
                  <DropdownMenuRadioGroup aria-label="Sendungskategorie" value={settings.filter} onValueChange={value => changeSetting('filter', value)}>
                    {programmeFilters.map(filter => <DropdownMenuRadioItem className="filter-item" key={filter} value={filter}>{filters[filter]}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="filter-label">IMDb</DropdownMenuLabel>
                  <DropdownMenuCheckboxItem className="filter-item ux-imdb-filter" checked={settings.imdbOnly} onCheckedChange={value => changeSetting('imdbOnly', value)}>
                    <svg className="size-4 shrink-0" aria-hidden="true"><use href={settings.imdbOnly ? '/icons.svg#star-fill' : '/icons.svg#star'} /></svg>
                    Nur mit IMDb
                  </DropdownMenuCheckboxItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="secondary" type="button" className="ux-time-trigger" aria-label={`Zeit wählen: ${time}`} aria-haspopup="dialog" title="Zeit wählen" onClick={() => { setTimeError(''); setDraftTime(time); setDraftDay(day); setDraftInstant(target.live ? null : anchor.time); timePicker.current.showModal(); }}>
              <span>{time}</span>
            </Button>
            <teve-settings frontend="ux-01" />
          </div>
        </div>
      </header>

      <main ref={content} className={timeline ? "ux-content" : "ux-content ux-swipe"} id="ux-programme" tabIndex={-1} aria-label="TV-Programm" aria-busy={loading}>
        <h1 className="teve-visually-hidden">TV-Programm</h1>
        {timeError && !timePicker.current?.open && <p role="status">{timeError}</p>}
        {loading && <p role="status">Programm wird geladen …</p>}
        {(error || guide?.stale) && (
          <p role="status">{error || 'Zuletzt verfügbares Programm.'}{' '}
            <button type="button" onClick={refresh} disabled={loading}>Aktualisieren</button>
          </p>
        )}
        {guide && empty && <p role="status">Für diese Zeit sind keine passenden Sendungen verfügbar.</p>}
        {!!step.offset && !timeline && <p role="status">{step.offset > 0 ? 'Spätere' : 'Frühere'} Sendungen ({step.offset > 0 ? '+' : ''}{step.offset})</p>}
        {guide && !empty && (timeline
          ? <Timeline rows={timelineRows} bounds={bounds} now={now} onOpen={setSelection} anchor={anchor} showRatings={settings.imdbOnly} showGaps={settings.filter === 'all' && !settings.imdbOnly} />
          : settings.filter === 'all' || step.offset
            ? <ChannelList cards={cards} showRatings={settings.imdbOnly} rows={channelRows} at={at} now={now} live={target.live && !step.offset} onOpen={setSelection} />
            : <ShowList cards={cards} showRatings={settings.imdbOnly} shows={shows} onOpen={setSelection} now={now} />)}
      </main>

      <Details showRatings={settings.imdbOnly} selection={selection} onClose={() => setSelection(null)} />
      <dialog className="ux-dialog" ref={timePicker} aria-labelledby="ux-time-title">
        <form method="dialog" onSubmit={event => { event.preventDefault(); if (selectTime(draftTime, draftDay, draftInstant)) timePicker.current.close(); }}>
          <h2 id="ux-time-title">Zeit wählen</h2>
          <div className="ux-day" role="group" aria-label="Programmtag">
            <button type="button" onClick={() => moveDay(-1)} disabled={!hasDay(-1)} aria-label="Vorheriger Tag">‹</button>
            <span aria-live="polite">{today ? `Heute, ${shortDate.format(draftDay).split(', ').at(-1)}` : shortDate.format(draftDay)}</span>
            <button type="button" onClick={() => moveDay(1)} disabled={!hasDay(1)} aria-label="Nächster Tag">›</button>
          </div>
          {bounds && <TimeWheel bounds={bounds} now={now} value={wheelTime}
            onChange={instant => {
              setDraftInstant(instant);
              setDraftDay(instant);
              setDraftTime(clock.format(instant));
              setTimeError('');
            }}
            onNow={() => { setStep({ offset: 0, at: null }); setTarget({ live: true }); timePicker.current.close(); }} />}
          <div className="ux-times"><button type="button" aria-pressed={!target.live && time === '20:15'} onClick={() => { if (selectTime('20:15', draftDay)) timePicker.current.close(); }}>20:15</button></div>
          <label htmlFor="ux-time">Uhrzeit</label>{' '}
          <input id="ux-time" type="time" value={draftTime} onChange={event => { setDraftTime(event.target.value); setDraftInstant(null); setTimeError(''); }} required />
          {timeError && <p role="alert">{timeError}</p>}
          <div className="ux-dialog-actions">
            <Button variant="outline" type="button" onClick={() => timePicker.current.close()}>Abbrechen</Button>
            <Button>Übernehmen</Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
