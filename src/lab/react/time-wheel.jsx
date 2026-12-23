import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';

const minute = 60_000;
const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' });

export function TimeWheel({ bounds, now, value, onChange, onNow }) {
  const [preview, setPreview] = useState(null);
  const drag = useRef(null);
  const clamp = time => Math.max(bounds.start, Math.min(bounds.end - minute, time));
  const selected = clamp(value ?? now);
  const shown = preview ?? selected;
  const adjust = delta => onChange(clamp(selected + delta * minute));
  const describe = time => date.format(time) + ' · ' + clock.format(time);
  function finish(event, commit) {
    if (drag.current?.id !== event.pointerId) return;
    if (commit && drag.current.moved) onChange(drag.current.time);
    drag.current = null;
    setPreview(null);
  }
  return <div className="time-wheel" role="group" aria-label="Zeitnavigation">
    <Button variant="outline" size="icon" type="button" className="size-11" aria-label="15 Minuten früher" disabled={selected <= bounds.start} onClick={() => adjust(-15)}><ChevronLeft aria-hidden="true" /></Button>
    <div className="wheel-dial" role="slider" tabIndex={0} aria-label="Programmzeit" aria-valuemin={Math.ceil(bounds.start / minute)}
      aria-valuemax={Math.floor((bounds.end - minute) / minute)} aria-valuenow={Math.floor(shown / minute)} aria-valuetext={describe(shown)}
      onKeyDown={event => {
        const offsets = { ArrowLeft: -15, ArrowDown: -15, ArrowRight: 15, ArrowUp: 15, PageDown: -60, PageUp: 60 };
        if (Object.hasOwn(offsets, event.key)) { event.preventDefault(); adjust(offsets[event.key]); }
        else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); onChange(clamp(event.key === 'Home' ? bounds.start : bounds.end)); }
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, start: selected, time: selected, moved: false };
      }}
      onPointerMove={event => {
        const d = drag.current;
        if (!d || d.id !== event.pointerId) return;
        const delta = d.x - event.clientX;
        if (Math.abs(delta) >= 5) d.moved = true;
        if (d.moved) { d.time = clamp(Math.round((d.start + delta * minute * 2.5) / (5 * minute)) * 5 * minute); setPreview(d.time); }
      }}
      onPointerUp={event => finish(event, true)} onPointerCancel={event => finish(event, false)} onLostPointerCapture={event => finish(event, false)}>
      <span className="wheel-readout"><small>{date.format(shown)}</small><time>{clock.format(shown)}</time></span>
      <span className="wheel-ticks" aria-hidden="true" style={{ backgroundPositionX: -(shown / minute % 30) * .4 + 'px' }} />
    </div>
    <Button variant="outline" size="icon" type="button" className="size-11" aria-label="15 Minuten später" disabled={selected >= bounds.end - minute} onClick={() => adjust(15)}><ChevronRight aria-hidden="true" /></Button>
    <Button variant="outline" type="button" className="min-h-11" onClick={onNow}>Jetzt</Button>
  </div>;
}
