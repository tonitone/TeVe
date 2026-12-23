import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle, DialogTrigger } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from './ui/sheet';
import { ProgrammeImage } from './programme-views.jsx';
import { TimeWheel } from './time-wheel.jsx';
import { calendarDay, clock, score, shortDate, timeRange } from './formats.js';
import { slotOnDay } from '../../web/programme-time.js';

// Programmes are opened from lists and the EPG, not from a DialogTrigger, so the
// selection carries the element to return focus to. Reading document.activeElement
// would not work: Safari does not focus buttons on click.
export function Details({ selection, onClose, showRatings, wide }) {
  const close = useRef(null);
  const last = useRef(selection);
  if (selection) last.current = selection;
  const shown = last.current;

  return (
    <Sheet open={!!selection} onOpenChange={open => !open && onClose()}>
      {shown && (
        <SheetContent side={wide ? 'right' : 'bottom'} showCloseButton={false} aria-describedby={undefined}
          className={'gap-0 overflow-y-auto wrap-anywhere ' + (wide ? 'w-[min(28rem,100%)] sm:max-w-none' : 'max-h-[85dvh] rounded-t-xl pb-[env(safe-area-inset-bottom)]')}
          onOpenAutoFocus={event => { event.preventDefault(); close.current.focus(); }}
          onCloseAutoFocus={event => { event.preventDefault(); shown.origin?.focus({ preventScroll: true }); }}>
          <SheetHeader className="flex-row flex-wrap items-start justify-between">
            <SheetTitle className="text-xl">{shown.programme.title}</SheetTitle>
            <SheetClose asChild><Button ref={close} variant="outline" className="min-h-11">Schließen</Button></SheetClose>
          </SheetHeader>
          <div className="grid gap-3 px-4 pb-4 leading-normal">
            <p className="m-0">{shown.channel.name} · {shortDate.format(shown.programme.start)} · {timeRange(shown.programme)}</p>
            {showRatings && Number.isFinite(shown.programme.rating) && <p className="m-0">IMDb {score.format(shown.programme.rating)}</p>}
            <ProgrammeImage programme={shown.programme} eager />
            {shown.programme.description && <p className="m-0">{shown.programme.description}</p>}
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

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
  function moveDay(offset) {
    setDraftDay(slotOnDay('12:00', draftDay, offset));
    setDraftInstant(null);
    onError('');
  }
  const hasDay = offset => bounds && slotOnDay('00:00', draftDay, offset) < bounds.end &&
    slotOnDay('00:00', draftDay, offset + 1) > bounds.start;

  const draftSlot = draftTime ? slotOnDay(draftTime, draftDay) : null;
  const wheelTime = draftInstant ?? (target.live && draftDay === day && draftTime === time ? null : draftSlot);
  const today = calendarDay.format(draftDay) === calendarDay.format(now);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" type="button" className="ux-time-trigger min-h-11 rounded-full px-2 tabular-nums" aria-label={`Zeit wählen: ${time}`} title="Zeit wählen">
          {time}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] overflow-y-auto p-4 wrap-anywhere sm:max-w-md">
        <form className="grid min-w-0 gap-3" onSubmit={event => { event.preventDefault(); choose(draftTime, draftDay, draftInstant); }}>
          <DialogTitle>Zeit wählen</DialogTitle>
          <div className="flex items-center justify-between gap-1 text-center font-semibold" role="group" aria-label="Programmtag">
            <Button variant="outline" size="icon" type="button" className="size-11" onClick={() => moveDay(-1)} disabled={!hasDay(-1)} aria-label="Vorheriger Tag"><ChevronLeft aria-hidden="true" /></Button>
            <span aria-live="polite">{today ? `Heute, ${shortDate.format(draftDay).split(', ').at(-1)}` : shortDate.format(draftDay)}</span>
            <Button variant="outline" size="icon" type="button" className="size-11" onClick={() => moveDay(1)} disabled={!hasDay(1)} aria-label="Nächster Tag"><ChevronRight aria-hidden="true" /></Button>
          </div>
          {bounds && <TimeWheel bounds={bounds} now={now} value={wheelTime}
            onChange={instant => {
              setDraftInstant(instant);
              setDraftDay(instant);
              setDraftTime(clock.format(instant));
              onError('');
            }}
            onNow={() => { onNow(); setOpen(false); }} />}
          <Button variant={!target.live && time === '20:15' ? 'default' : 'outline'} type="button" className="min-h-11" aria-pressed={!target.live && time === '20:15'}
            onClick={() => choose('20:15', draftDay)}>20:15</Button>
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="ux-time" className="text-base">Uhrzeit</Label>
            <Input id="ux-time" type="time" className="h-11 w-auto max-w-full" value={draftTime} required
              onChange={event => { setDraftTime(event.target.value); setDraftInstant(null); onError(''); }} />
          </div>
          {error && <p role="alert" className="m-0 text-destructive">{error}</p>}
          <DialogFooter className="flex-row flex-wrap justify-end">
            <Button variant="outline" type="button" className="min-h-11" onClick={() => setOpen(false)}>Abbrechen</Button>
            <Button className="min-h-11">Übernehmen</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
