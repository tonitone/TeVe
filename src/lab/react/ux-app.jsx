import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
const filters = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport' };
const timeRange = programme => `${clock.format(programme.start)}–${clock.format(programme.end)}`;

function ShowButton({ channel, programme, onOpen, next = false, channelLabel = false, reference = programme.start }) {
  return (
    <button className={next ? 'ux-next' : 'ux-show'} type="button" onClick={() => onOpen({ channel, programme })}>
      <span className="ux-show-time">{next && 'Danach '}{calendarDay.format(reference) !== calendarDay.format(programme.start) && shortDate.format(programme.start) + ' · '}{next ? clock.format(programme.start) : timeRange(programme)}</span>
      <strong>{programme.title}</strong>
      {channelLabel && <span className="ux-show-time"><ChannelLabel channel={channel} /></span>}
      <span className="ux-chevron" aria-hidden="true">›</span>
    </button>
  );
}

function ChannelList({ rows, at, now, live, onOpen }) {
  return (
    <ul className="ux-list" aria-label="Programm nach Sender">
      {rows.map(({ channel, entries, program }) => {
        const next = entries.find(entry => entry.start >= (program?.end ?? at));
        const elapsed = program && 100 * (now - program.start) / (program.end - program.start);
        return (
          <li className="ux-channel" key={channel.id}>
            <h2><ChannelLabel channel={channel} /></h2>
            {program
              ? <ShowButton channel={channel} programme={program} reference={at} onOpen={onOpen} />
              : <p className="ux-show-time">Zu dieser Zeit ist keine Sendung eingetragen.</p>}
            {live && program && <progress aria-label={`Fortschritt von ${program.title}`} value={elapsed} max={100} />}
            {next && <ShowButton channel={channel} programme={next} reference={program?.start ?? at} onOpen={onOpen} next />}
          </li>
        );
      })}
    </ul>
  );
}

function ShowList({ shows, onOpen }) {
  return (
    <ol className="ux-list" aria-label="Passende Sendungen nach Startzeit">
      {shows.map(({ channel, programme }) => (
        <li className="ux-channel" key={`${channel.id}-${programme.start}-${programme.title}`}>
          <ShowButton channel={channel} programme={programme} onOpen={onOpen} channelLabel />
        </li>
      ))}
    </ol>
  );
}

function Details({ selection, onClose }) {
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
            <button autoFocus>Schließen</button>
          </form>
          <p>{selection.channel.name} · {shortDate.format(selection.programme.start)} · {timeRange(selection.programme)}</p>
          {Number.isFinite(selection.programme.rating) && <p>IMDb {score.format(selection.programme.rating)}</p>}
          <ProgrammeImage programme={selection.programme} eager />
          {selection.programme.description && <p>{selection.programme.description}</p>}
        </>
      )}
    </dialog>
  );
}

export function UxApp({ Timeline }) {
  const { guide, error, loading, refresh } = useGuide();
  const wide = useMediaQuery('(min-width: 54rem), (orientation: landscape) and (min-width: 600px)');
  const { setMode } = useColorScheme();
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
  const [draftTime, setDraftTime] = useState('20:15');
  const [timeError, setTimeError] = useState('');
  const [target, setTarget] = useState({ live: true });
  const [step, setStep] = useState({ offset: 0, at: null });
  const content = useRef(null);
  const day = target.live ? now : target.day;
  const time = target.live ? clock.format(now) : target.slot;
  const anchor = useMemo(() => target.live ? target : { time: slotOnDay(target.slot, target.day) }, [target]);
  const at = step.at ?? (anchor.live ? now : anchor.time);
  const dayEnd = slotOnDay('00:00', day, 1);
  const timePicker = useRef(null);
  const bounds = useMemo(() => guide && getTimelineBounds(guide.channels, guide.updated), [guide]);
  const rows = useMemo(() => guide ? getProgrammeRows(guide.channels, settings, guide.updated, true) : [], [guide, settings]);
  const timelineRows = useMemo(() => wide ? rows.map(row => ({ ...row, latestEnds: indexEntries(row.entries) })) : [], [wide, rows]);
  const channelRows = useMemo(() => step.offset ? stepRows(rows, at, step.offset).filter(row => row.program) : rows.map(row => ({
    ...row,
    program: row.entries.findLast(entry => entry.start <= at && at < entry.end),
  })).filter(row => row.program || row.entries.some(entry => entry.start >= at && entry.start < dayEnd)), [rows, at, dayEnd, step.offset]);
  const shows = useMemo(() => settings.filter === 'all' || wide ? [] : rows.flatMap(({ channel, entries }) =>
    entries.filter(programme => programme.end > at && programme.start < dayEnd)
      .map(programme => ({ channel, programme }))
  ).sort((a, b) => a.programme.start - b.programme.start), [settings.filter, wide, rows, at, dayEnd]);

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
      else if (name === 'showPayTv' || name === 'imdbOnly') changeSetting(name, value);
    };
    document.addEventListener('teve-setting', listener);
    return () => document.removeEventListener('teve-setting', listener);
  }, [setMode]);
  useEffect(() => {
    if (wide) { setStep({ offset: 0, at: null }); return; }
    return installProgrammeSwipe(content.current, direction => {
      setStep(previous => {
        const reference = previous.at ?? (anchor.live ? Date.now() : anchor.time);
        if (!canStep(rows, reference, previous.offset, direction)) return previous;
        const offset = previous.offset + direction;
        return { offset, at: offset ? reference : null };
      });
    });
  }, [wide, rows, anchor]);
  function selectTime(slot, selectedDay = day) {
    if (!slot || clock.format(slotOnDay(slot, selectedDay)) !== slot) {
      setTimeError('Diese Uhrzeit gibt es an diesem Tag wegen der Zeitumstellung nicht.');
      return false;
    }
    setTimeError('');
    setStep({ offset: 0, at: null });
    setTarget({ live: false, day: selectedDay, slot });
    return true;
  }

  function moveDay(offset) {
    selectTime(time, slotOnDay('12:00', day, offset));
  }

  function hasDay(offset) {
    return bounds && slotOnDay('00:00', day, offset) < bounds.end &&
      slotOnDay('00:00', day, offset + 1) > bounds.start;
  }

  const today = calendarDay.format(day) === calendarDay.format(now);
  const listEmpty = settings.filter === 'all' || step.offset ? channelRows.length === 0 : shows.length === 0;
  const empty = wide ? timelineRows.length === 0 || at >= bounds?.end || dayEnd <= bounds?.start : listEmpty;

  return (
    <div className="ux-page">
      <a className="ux-skip" href="#ux-programme">Zum TV-Programm</a>
      <header className="ux-header">
        <div className="ux-toolbar">
          <div className="ux-brand">
            <a className="teve-home-link ux-brand-name" href="/lab/react/?theme=ux-01" aria-label="TeVe Startseite"><img src="/teve.svg" alt="" width="28" height="28" />TeVe</a>
            <div className="ux-header-actions"><button className="ux-refresh" aria-label="Aktualisieren" title="Aktualisieren" disabled={loading} onClick={refresh}><svg width="22" height="22" aria-hidden="true"><use href="/icons.svg#arrow-clockwise" /></svg></button><teve-settings frontend="ux-01" /></div>
          </div>
          <div className="ux-day" role="group" aria-label="Programmtag">
            <button type="button" onClick={() => moveDay(-1)} disabled={!hasDay(-1)} aria-label="Vorheriger Tag">‹</button>
            <span aria-live="polite">{today ? `Heute, ${shortDate.format(day).split(', ').at(-1)}` : shortDate.format(day)}</span>
            <button type="button" onClick={() => moveDay(1)} disabled={!hasDay(1)} aria-label="Nächster Tag">›</button>
          </div>
          <div className="ux-times" role="group" aria-label="Sendezeit">
            <button type="button" aria-pressed={target.live} onClick={() => { setStep({ offset: 0, at: null }); setTarget({ live: true }); }}>Jetzt</button>
            <button type="button" aria-pressed={!target.live && time === '20:15'} onClick={() => selectTime('20:15')}>20:15</button>
            <button type="button" aria-haspopup="dialog" onClick={() => { setTimeError(''); setDraftTime(time); timePicker.current.showModal(); }}>
              {!target.live && time !== '20:15' ? time : 'Zeit wählen'}
            </button>
          </div>
          <div className="ux-filters" role="group" aria-label="Sendungskategorie">
            {programmeFilters.map(filter => (
              <button key={filter} type="button" aria-pressed={settings.filter === filter}
                onClick={() => changeSetting('filter', filter)}>{filters[filter]}</button>
            ))}
          </div>
        </div>
      </header>

      <main ref={content} className={wide ? "ux-content" : "ux-content ux-swipe"} id="ux-programme" tabIndex={-1} aria-label="TV-Programm" aria-busy={loading}>
        <h1 className="teve-visually-hidden">TV-Programm</h1>
        {timeError && !timePicker.current?.open && <p role="status">{timeError}</p>}
        {loading && <p role="status">Programm wird geladen …</p>}
        {(error || guide?.stale) && (
          <p role="status">{error || 'Zuletzt verfügbares Programm.'}{' '}
            <button type="button" onClick={refresh} disabled={loading}>Aktualisieren</button>
          </p>
        )}
        {guide && empty && <p role="status">Für diese Zeit sind keine passenden Sendungen verfügbar.</p>}
        {!!step.offset && !wide && <p role="status">{step.offset > 0 ? 'Spätere' : 'Frühere'} Sendungen ({step.offset > 0 ? '+' : ''}{step.offset})</p>}
        {guide && !empty && (wide
          ? <Timeline rows={timelineRows} bounds={bounds} now={now} onOpen={setSelection} anchor={anchor} showGaps={settings.filter === 'all' && !settings.imdbOnly} />
          : settings.filter === 'all' || step.offset
            ? <ChannelList rows={channelRows} at={at} now={now} live={target.live && !step.offset} onOpen={setSelection} />
            : <ShowList shows={shows} onOpen={setSelection} />)}
      </main>

      <Details selection={selection} onClose={() => setSelection(null)} />
      <dialog className="ux-dialog" ref={timePicker} aria-labelledby="ux-time-title">
        <form method="dialog" onSubmit={event => { event.preventDefault(); if (selectTime(draftTime)) timePicker.current.close(); }}>
          <h2 id="ux-time-title">Zeit wählen</h2>
          <label htmlFor="ux-time">Uhrzeit</label>{' '}
          <input id="ux-time" type="time" value={draftTime} onChange={event => setDraftTime(event.target.value)} required />
          {timeError && <p role="alert">{timeError}</p>}
          <div className="ux-dialog-actions">
            <button type="button" onClick={() => timePicker.current.close()}>Abbrechen</button>
            <button>Übernehmen</button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
