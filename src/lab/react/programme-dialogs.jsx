import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from './ui/sheet';
import { Slider } from './ui/slider';
import { ProgrammeImage } from './programme-views.jsx';
import { calendarDay, score, shortDate, timeRange } from './formats.js';
import { slotOnDay } from '../../web/programme-time.js';

// Programmes are opened from lists and the EPG, not from a DialogTrigger, so the
// selection carries the element to return focus to. Reading document.activeElement
// would not work: Safari does not focus buttons on click.
function ProgrammeCredits({ programme, active }) {
  const id = programme.castImdbId ?? programme.imdbId;
  const needsLookup = !!id && (!programme.actors?.length || !programme.directors?.length);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!active || !needsLookup) return;
    const controller = new AbortController();
    fetch('/api/credits?imdb=' + encodeURIComponent(id), { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Credits'); return response.json(); })
      .then(data => { if (!controller.signal.aborted) setResult({ id, data }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ id, data: null }); });
    return () => controller.abort();
  }, [active, id, needsLookup]);
  const remote = result && result.id === id ? result.data : null;
  const feedActors = programme.actors?.length ? programme.actors : null;
  const feedDirectors = programme.directors?.length ? programme.directors : null;
  const actors = feedActors ?? remote?.actors;
  const directors = feedDirectors ?? remote?.directors;
  if (!actors?.length && !directors?.length && (!needsLookup || result?.id === id)) return null;
  return (
    <div aria-live="polite">
      {(actors?.length > 0 || directors?.length > 0) && (
        <dl className="m-0 grid gap-2">
          {directors?.length > 0 && <div><dt className="font-semibold">Regie{!feedDirectors && ' (Film/Serie)'}</dt><dd className="m-0">{directors.join(', ')}</dd></div>}
          {actors?.length > 0 && <div><dt className="font-semibold">Schauspieler{!feedActors && ' (Film/Serie)'}</dt><dd className="m-0">{actors.join(', ')}</dd></div>}
        </dl>
      )}
      {needsLookup && result?.id !== id && <p className="m-0">Besetzungsdaten werden geladen …</p>}
      {remote && ((!feedActors && remote.actors?.length > 0) || (!feedDirectors && remote.directors?.length > 0)) && (
        <p className="mt-2 mb-0 text-xs">Ergänzende Angaben: Wikidata</p>
      )}
    </div>
  );
}

export function Details({ selection, onClose, showRatings, wide }) {
  const last = useRef(selection);
  if (selection) last.current = selection;
  const shown = last.current;

  return (
    <Sheet open={!!selection} onOpenChange={open => !open && onClose()}>
      {shown && (
        <SheetContent side={wide ? 'right' : 'bottom'} aria-describedby={undefined}
          className={'overflow-y-auto wrap-anywhere ' + (wide ? '' : 'max-h-[85dvh] pb-[env(safe-area-inset-bottom)]')}
          onCloseAutoFocus={event => { event.preventDefault(); shown.origin?.focus({ preventScroll: true }); }}>
          <SheetHeader className="pr-10">
            <SheetTitle>{shown.programme.title}</SheetTitle>
          </SheetHeader>
          <div className="grid gap-3 px-4 pb-4 text-sm">
            <p className="m-0">{shown.channel.name} · {shortDate.format(shown.programme.start)} · {timeRange(shown.programme)}</p>
            {showRatings && Number.isFinite(shown.programme.rating) && <p className="m-0">IMDb {score.format(shown.programme.rating)}</p>}
            <ProgrammeImage programme={shown.programme} eager />
            {shown.programme.description && <p className="m-0">{shown.programme.description}</p>}
            <ProgrammeCredits key={shown.programme.castImdbId ?? shown.programme.imdbId ?? shown.programme.title} programme={shown.programme} active={!!selection} />
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

// The slider covers one day in quarter hours; the time field takes exact times.
const step = 15;
// The quarter hour a time falls in, so that 23:59 stays within the slider's range.
const quarter = slot => { const [hour, minute] = slot.split(':').map(Number); return hour * 60 + minute - minute % step; };
const slotAt = value => [Math.floor(value / 60), value % 60].map(part => String(part).padStart(2, '0')).join(':');

export function TimeDialog({ bounds, now, target, time, day, anchorTime, error, onError, onSelect, onNow }) {
  const [open, setOpen] = useState(false);
  const [draftTime, setDraftTime] = useState('20:15');
  const [draftDay, setDraftDay] = useState(Date.now);
  const [draftInstant, setDraftInstant] = useState(null);

  function changeOpen(next) {
    if (next) {
      onError('');
      setDraftTime(time);
      setDraftDay(day);
      setDraftInstant(target.live ? null : anchorTime);
    }
    setOpen(next);
  }
  function choose(slot, selectedDay, instant) {
    if (onSelect(slot, selectedDay, instant)) setOpen(false);
  }
  function changeTime(slot) {
    setDraftTime(slot);
    setDraftInstant(null);
    onError('');
  }
  function moveDay(offset) {
    setDraftDay(slotOnDay('12:00', draftDay, offset));
    setDraftInstant(null);
    onError('');
  }
  const hasDay = offset => bounds && slotOnDay('00:00', draftDay, offset) < bounds.end &&
    slotOnDay('00:00', draftDay, offset + 1) > bounds.start;

  const sliderValue = quarter(draftTime || time);
  const today = calendarDay.format(draftDay) === calendarDay.format(now);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" type="button" className="ux-time-trigger px-2 tabular-nums" aria-label={`Zeit wählen: ${time}`} title="Zeit wählen">
          {time}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-1rem)] overflow-y-auto wrap-anywhere">
        <form className="grid min-w-0 gap-4" onSubmit={event => { event.preventDefault(); choose(draftTime, draftDay, draftInstant); }}>
          <DialogHeader><DialogTitle>Zeit wählen</DialogTitle></DialogHeader>
          <div className="flex items-center justify-between gap-1 text-center font-semibold" role="group" aria-label="Programmtag">
            <Button variant="outline" size="icon" type="button" onClick={() => moveDay(-1)} disabled={!hasDay(-1)} aria-label="Vorheriger Tag"><ChevronLeft aria-hidden="true" /></Button>
            <span aria-live="polite">{today ? `Heute, ${shortDate.format(draftDay).split(', ').at(-1)}` : shortDate.format(draftDay)}</span>
            <Button variant="outline" size="icon" type="button" onClick={() => moveDay(1)} disabled={!hasDay(1)} aria-label="Nächster Tag"><ChevronRight aria-hidden="true" /></Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="ux-time">Uhrzeit</Label>
            <Input id="ux-time" type="time" className="w-auto max-w-full" value={draftTime} required
              onChange={event => changeTime(event.target.value)} />
          </div>
          <div className="grid">
            <Slider className="min-h-11" min={0} max={24 * 60 - step} step={step} value={[sliderValue]}
              aria-label="Programmzeit" aria-valuetext={`${slotAt(sliderValue)} Uhr`}
              onValueChange={([value]) => changeTime(slotAt(value))} />
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums" aria-hidden="true">
              {[0, 6, 12, 18, 24].map(hour => <span key={hour}>{hour}</span>)}
            </div>
          </div>
          {/* These apply at once and close the dialog, so they are set apart from the fields above. */}
          <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="ux-time-shortcuts">
            <p id="ux-time-shortcuts" className="col-span-2 text-sm font-medium">Direkt springen zu</p>
            <Button variant="secondary" type="button" onClick={() => { onNow(); setOpen(false); }}>Jetzt</Button>
            <Button variant={!target.live && time === '20:15' ? 'default' : 'secondary'} type="button" aria-pressed={!target.live && time === '20:15'}
              onClick={() => choose('20:15', draftDay)}>20:15</Button>
          </div>
          {error && <p role="alert" className="m-0 text-destructive">{error}</p>}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline" type="button">Abbrechen</Button></DialogClose>
            <Button>Übernehmen</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
