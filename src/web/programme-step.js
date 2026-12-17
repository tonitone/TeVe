// A stable reference time and a signed programme offset work across calendar days.
export function programmeAtStep(entries, at, step = 0) {
  const current = entries.findLastIndex(entry => entry.start <= at && at < entry.end);
  if (!step) return current < 0 ? undefined : entries[current];
  if (current >= 0) return entries[current + step];
  const next = entries.findIndex(entry => entry.start >= at);
  const insertion = next < 0 ? entries.length : next;
  return entries[insertion + (step > 0 ? step - 1 : step)];
}

export function canStep(rows, at, step, direction) {
  // At the EPG boundary never wrap or return to an earlier date.
  return direction && (
    step + direction === 0 ||
    rows.some(({ entries }) => {
      const current = programmeAtStep(entries, at, step);
      const next = programmeAtStep(entries, at, step + direction);
      return next && next !== current;
    })
  );
}

export function stepRows(rows, at, step) {
  if (!step) return rows;
  return rows.map(row => ({ ...row, program: programmeAtStep(row.entries, at, step) }));
}

export function installProgrammeSwipe(element, onStep) {
  let start, suppressClickUntil = 0;
  const down = event => {
    if (event.pointerType === 'touch' && event.isPrimary) start = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };
  const cancel = () => { start = null; };
  const up = event => {
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    start = null;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressClickUntil = performance.now() + 400;
      onStep(dx < 0 ? 1 : -1);
    }
  };
  const click = event => {
    if (event.detail > 0 && performance.now() < suppressClickUntil) {
      suppressClickUntil = 0;
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  };
  const key = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target !== element) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      onStep(event.key === 'ArrowRight' ? 1 : -1);
    }
  };
  element.addEventListener('pointerdown', down);
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', cancel);
  element.addEventListener('click', click, true);
  element.addEventListener('keydown', key);
  return () => {
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointerup', up);
    element.removeEventListener('pointercancel', cancel);
    element.removeEventListener('click', click, true);
    element.removeEventListener('keydown', key);
  };
}

// A gap between source entries is missing EPG data; never invent a programme.
export function getScheduleGaps(entries, minimumDuration = 30 * 60_000) {
  const gaps = [];
  let previousEnd = -Infinity;
  for (const entry of entries) {
    if (Number.isFinite(previousEnd) && entry.start - previousEnd >= minimumDuration) {
      gaps.push({ start: previousEnd, end: entry.start });
    }
    previousEnd = Math.max(previousEnd, entry.end);
  }
  return gaps;
}
