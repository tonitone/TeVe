import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuSeparator,
  DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuCheckboxItem,
} from './ui/dropdown-menu';
import { ChartGantt, ChevronRight, LayoutGrid, List, ListFilter, RotateCw, Smartphone } from 'lucide-react';
import { AccessibilityMenu, accents, SettingsMenu } from './settings-menus.jsx';
import { Alert, AlertDescription } from './ui/alert';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './ui/card';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from './ui/item';
import { Spinner } from './ui/spinner';
import { Button } from './ui/button';
import { cn } from './ui/utils';
import { Progress } from './ui/progress';
import { Details, TimeDialog } from './programme-dialogs.jsx';
import { calendarDay, clock, score, shortDate, timeRange } from './formats.js';
import { canStep, stepRows, installProgrammeSwipe } from '../../web/programme-step.js';
import { useColorMode, useMediaQuery } from './hooks.js';
import { useGuide } from '../use-guide.js';
import { readPreferences, savePreferences } from '../../web/preferences.js';
import { getProgrammeRows, programmeFilters } from '../../web/programme-filters.js';
import { slotOnDay } from '../../web/programme-time.js';
import { ChannelLabel, ProgrammeImage } from './programme-views.jsx';
import { getTimelineBounds, indexEntries } from './timeline.js';
// Imported here so that it precedes teve-epg.css, which wins ties for the timeline.
import './app.css';

const filters = { all: 'Alle', movies: 'Filme', series: 'Serien', sport: 'Sport', mensSport: 'Männersport' };
const views = { auto: 'Automatisch', list: 'Liste', cards: 'Karten', timeline: 'Zeitleiste' };
const viewIcons = { auto: Smartphone, list: List, cards: LayoutGrid, timeline: ChartGantt };
function ViewIcon({ view }) {
  const Icon = viewIcons[view];
  return <Icon aria-hidden="true" />;
}
// Entries on another day than the reference carry their date.
function startLabel(programme, reference, next) {
  const day = calendarDay.format(reference) !== calendarDay.format(programme.start) ? shortDate.format(programme.start) + ' · ' : '';
  return (next ? 'Danach ' : '') + day + (next ? clock.format(programme.start) : timeRange(programme));
}
const hasRating = (programme, showRatings) => showRatings && Number.isFinite(programme.rating);
const isLive = (programme, now) => programme.start <= now && now < programme.end;

// Programme entries are shadcn Items. The running programme uses the primary token, so the accent applies.
function ShowItem({ channel, programme, onOpen, next = false, channelLabel = false, reference = programme.start, live = false, showRatings = false }) {
  const current = live && !next;
  const muted = current ? 'text-primary-foreground' : undefined;
  return (
    <Item asChild size="sm" variant={next ? 'outline' : 'muted'}
      className={cn(next ? 'ux-next' : 'ux-show', 'mb-1 w-full flex-nowrap text-left wrap-anywhere', current && 'bg-primary text-primary-foreground')}>
      <button type="button" aria-current={live ? 'time' : undefined} onClick={event => onOpen({ channel, programme, origin: event.currentTarget })}>
        <ItemContent className="min-w-0">
          <ItemDescription className={muted}>{startLabel(programme, reference, next)}</ItemDescription>
          <ItemTitle><strong className="font-medium">{programme.title}</strong></ItemTitle>
          {channelLabel && <ChannelLabel channel={channel} />}
          {hasRating(programme, showRatings) && <ItemDescription className={muted}>IMDb {score.format(programme.rating)}</ItemDescription>}
        </ItemContent>
        <ItemActions><ChevronRight className="size-4" aria-hidden="true" /></ItemActions>
      </button>
    </Item>
  );
}

function ProgrammeProgress({ programme, now, className }) {
  const elapsed = 100 * (now - programme.start) / (programme.end - programme.start);
  return <Progress className={className} aria-label={`Fortschritt von ${programme.title}`} value={Math.max(0, Math.min(100, elapsed))} max={100} />;
}

// Composed like the "Image" card in the shadcn docs: image, header, footer. The title button
// is stretched over the card, so the image and the header open the programme as well. Its name
// includes time and channel, because the same title can appear in several cards.
function ProgrammeCard({ channel, programme, next, reference = programme?.start, now, progress = false, onOpen, showRatings }) {
  const id = useId();
  const open = shown => event => onOpen({ channel, programme: shown, origin: event.currentTarget });
  return (
    <Card size="sm" className="relative h-full min-w-0">
      {programme && <ProgrammeImage programme={programme} className="aspect-video w-full object-cover" />}
      <CardHeader>
        <CardDescription><h2 id={id + 'channel'}><ChannelLabel channel={channel} /></h2></CardDescription>
        {programme ? <>
          <CardTitle>
            <button type="button" className="ux-show -m-1.5 rounded-lg p-1.5 text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
              aria-current={isLive(programme, now) ? 'time' : undefined} aria-labelledby={`${id}title ${id}time ${id}channel`} onClick={open(programme)}><strong id={id + 'title'} className="font-medium">{programme.title}</strong></button>
          </CardTitle>
          <CardDescription id={id + 'time'}>{startLabel(programme, reference)}</CardDescription>
          {hasRating(programme, showRatings) && <CardDescription>IMDb {score.format(programme.rating)}</CardDescription>}
        </> : <CardDescription>Zu dieser Zeit ist keine Sendung eingetragen.</CardDescription>}
      </CardHeader>
      {progress && programme && <CardContent className="mt-auto"><ProgrammeProgress programme={programme} now={now} /></CardContent>}
      {next && (
        <CardFooter className={cn('relative p-0', !(progress && programme) && 'mt-auto')}>
          <button type="button" className="ux-next grid w-full p-(--card-spacing) text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset" onClick={open(next)}>
            <span className="text-muted-foreground">{startLabel(next, programme?.start ?? reference, true)}</span>
            <span className="font-medium">{next.title}</span>
            {hasRating(next, showRatings) && <span className="text-muted-foreground">IMDb {score.format(next.rating)}</span>}
          </button>
        </CardFooter>
      )}
    </Card>
  );
}

const listClass = cards => cn('m-0 list-none p-0', cards ? 'ux-list ux-cards grid w-full gap-2' : 'ux-list mx-auto max-w-[44rem]');
const itemClass = cards => cn('ux-channel', cards ? 'min-w-0 wrap-anywhere' : 'py-1');

function ChannelList({ rows, at, now, live, onOpen, showRatings, cards }) {
  return (
    <ul className={listClass(cards)} aria-label={cards ? "TV-Programm als Karten" : "Programm nach Sender"}>
      {rows.map(({ channel, entries, program }) => {
        const next = entries.find(entry => entry.start >= (program?.end ?? at));
        return (
          <li className={itemClass(cards)} key={channel.id}>
            {cards
              ? <ProgrammeCard channel={channel} programme={program} next={next} reference={at} now={now} progress={live} onOpen={onOpen} showRatings={showRatings} />
              : <>
                <h2 className="mx-1 mb-1 text-sm"><ChannelLabel channel={channel} /></h2>
                {program
                  ? <ShowItem showRatings={showRatings} channel={channel} programme={program} reference={at} onOpen={onOpen} live={isLive(program, now)} />
                  : <p className="text-sm text-muted-foreground">Zu dieser Zeit ist keine Sendung eingetragen.</p>}
                {live && program && <ProgrammeProgress className="mb-1 shrink-0" programme={program} now={now} />}
                {next && <ShowItem showRatings={showRatings} channel={channel} programme={next} reference={program?.start ?? at} onOpen={onOpen} next />}
              </>}
          </li>
        );
      })}
    </ul>
  );
}

function ShowList({ shows, onOpen, now, showRatings, cards }) {
  return (
    <ol className={listClass(cards)} aria-label={cards ? "TV-Programm als Karten" : "Passende Sendungen nach Sender"}>
      {shows.map(({ channel, programme }) => (
        <li className={itemClass(cards)} key={`${channel.id}-${programme.start}-${programme.title}`}>
          {cards
            ? <ProgrammeCard channel={channel} programme={programme} now={now} onOpen={onOpen} showRatings={showRatings} />
            : <ShowItem showRatings={showRatings} channel={channel} programme={programme} onOpen={onOpen} channelLabel live={isLive(programme, now)} />}
        </li>
      ))}
    </ol>
  );
}

export function UxApp({ Timeline }) {
  const { guide, error, loading, refresh } = useGuide();
  const wide = useMediaQuery('(min-width: 40rem)');
  const sideSheet = useMediaQuery('(min-width: 54rem)');
  const [mode, changeMode] = useColorMode();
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
    return Object.hasOwn(accents, saved) ? saved : 'default';
  });
  useLayoutEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  const [timeError, setTimeError] = useState('');
  const [target, setTarget] = useState({ live: true });
  const [step, setStep] = useState({ offset: 0, at: null });
  const content = useRef(null);
  const day = target.live ? now : target.day;
  const time = target.live ? clock.format(now) : target.slot;
  const anchor = useMemo(() => target.live ? target : { time: target.instant ?? slotOnDay(target.slot, target.day) }, [target]);
  const at = step.at ?? (anchor.live ? now : anchor.time);
  const dayEnd = slotOnDay('00:00', day, 1);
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

  function changeAccent(value) {
    setAccent(value);
    savePreferences({ flowAccent: value });
  }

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

  const filterLabel = `Filter: ${filters[settings.filter]}${settings.imdbOnly ? ', IMDb aktiv' : ''}`;
  const listEmpty = settings.filter === 'all' || step.offset ? channelRows.length === 0 : shows.length === 0;
  const empty = timeline ? timelineRows.length === 0 || at >= bounds?.end || dayEnd <= bounds?.start : listEmpty;

  return (
    <div className="ux-page">
      <a className="sr-only rounded-md bg-card focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:p-2" href="#ux-programme">Zum TV-Programm</a>
      <header className="ux-header sticky top-0 z-10 bg-card [@media(max-height:31rem)]:static">
        <div className="ux-toolbar mx-auto flex w-full max-w-[94rem] flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 py-1 pr-[max(.75rem,env(safe-area-inset-right))] pl-[max(.75rem,env(safe-area-inset-left))] max-[391px]:px-1">
          <a className="inline-flex items-center gap-1.5 rounded-md text-[1.55rem] font-extrabold tracking-tighter no-underline hover:underline max-[391px]:gap-1 max-[391px]:text-xl" href="/lab/react/?theme=ux-01" aria-label="TeVe Startseite"><img className="shrink-0 max-[391px]:size-[24px]" src="/teve.svg" alt="" width="28" height="28" />TeVe</a>
          <div className="ux-nav-actions ms-auto flex flex-wrap items-center justify-end">
            <Button variant="ghost" size="icon" type="button" className="ux-refresh" aria-label="Aktualisieren" title="Aktualisieren" disabled={loading} onClick={refresh}><RotateCw aria-hidden="true" /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="ux-view-trigger" aria-label={`Ansicht: ${views[view]}${view === 'auto' ? ' (' + views[activeView] + ')' : ''}`} title={`Ansicht: ${views[view]}`}>
                <ViewIcon view={activeView} />
              </Button></DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 max-w-[calc(100vw-1rem)]" align="end" collisionPadding={8}>
                <DropdownMenuLabel>Ansicht</DropdownMenuLabel>
                <DropdownMenuRadioGroup aria-label="Ansicht" value={view} onValueChange={changeView}>
                  {Object.entries(views).map(([key, label]) => <DropdownMenuRadioItem key={key} value={key}><ViewIcon view={key} />{label}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant={settings.filter !== 'all' || settings.imdbOnly ? 'default' : 'ghost'} size="icon" className="ux-filter-trigger" aria-label={filterLabel} title={filterLabel}>
                <ListFilter aria-hidden="true" />
              </Button></DropdownMenuTrigger>
              <DropdownMenuContent className="ux-filter-menu w-56 max-w-[calc(100vw-1rem)]" align="end" collisionPadding={8}>
                <DropdownMenuLabel>Sendungskategorie</DropdownMenuLabel>
                <DropdownMenuRadioGroup aria-label="Sendungskategorie" value={settings.filter} onValueChange={value => changeSetting('filter', value)}>
                  {programmeFilters.map(filter => <DropdownMenuRadioItem key={filter} value={filter}>{filters[filter]}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>IMDb</DropdownMenuLabel>
                <DropdownMenuCheckboxItem checked={settings.imdbOnly} onCheckedChange={value => changeSetting('imdbOnly', value)}>Nur mit IMDb</DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <TimeDialog bounds={bounds} now={now} target={target} time={time} day={day} anchorTime={anchor.time}
              error={timeError} onError={setTimeError} onSelect={selectTime}
              onNow={() => { setStep({ offset: 0, at: null }); setTarget({ live: true }); }} />
            <AccessibilityMenu />
            <SettingsMenu mode={mode} onMode={changeMode} accent={accent} onAccent={changeAccent}
              showPayTv={settings.showPayTv} onShowPayTv={value => changeSetting('showPayTv', value)} />
          </div>
        </div>
      </header>

      <main ref={content} className={cn('ux-content mx-auto w-full max-w-[94rem] pt-1 pr-[max(.75rem,env(safe-area-inset-right))] pb-4 pl-[max(.75rem,env(safe-area-inset-left))] landscape:pb-1', !timeline && 'touch-pan-y')} id="ux-programme" tabIndex={-1} aria-label="TV-Programm" aria-busy={loading}>
        <h1 className="sr-only">TV-Programm</h1>
        {loading && (guide
          ? <p role="status" className="my-2 flex items-center gap-2 text-sm"><Spinner role="presentation" aria-hidden="true" />Programm wird geladen …</p>
          : <Empty role="status"><EmptyHeader><EmptyMedia variant="icon"><Spinner role="presentation" aria-hidden="true" /></EmptyMedia><EmptyTitle>Programm wird geladen …</EmptyTitle></EmptyHeader></Empty>)}
        {(error || guide?.stale) && (
          <Alert role="status" className="my-2">
            <AlertDescription className="flex flex-wrap items-center gap-2 text-foreground">{error || 'Zuletzt verfügbares Programm.'}
              <Button variant="outline" size="sm" type="button" onClick={refresh} disabled={loading}>Aktualisieren</Button>
            </AlertDescription>
          </Alert>
        )}
        {guide && empty && <Empty role="status"><EmptyHeader><EmptyTitle>Für diese Zeit sind keine passenden Sendungen verfügbar.</EmptyTitle></EmptyHeader></Empty>}
        {!!step.offset && !timeline && <p role="status" className="my-2">{step.offset > 0 ? 'Spätere' : 'Frühere'} Sendungen ({step.offset > 0 ? '+' : ''}{step.offset})</p>}
        {guide && !empty && (timeline
          ? <Timeline rows={timelineRows} bounds={bounds} now={now} onOpen={setSelection} anchor={anchor} showRatings={settings.imdbOnly} showGaps={settings.filter === 'all' && !settings.imdbOnly} />
          : settings.filter === 'all' || step.offset
            ? <ChannelList cards={cards} showRatings={settings.imdbOnly} rows={channelRows} at={at} now={now} live={target.live && !step.offset} onOpen={setSelection} />
            : <ShowList cards={cards} showRatings={settings.imdbOnly} shows={shows} onOpen={setSelection} now={now} />)}
      </main>

      <Details showRatings={settings.imdbOnly} selection={selection} onClose={() => setSelection(null)} wide={sideSheet} />
    </div>
  );
}
