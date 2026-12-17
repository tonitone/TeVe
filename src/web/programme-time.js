const berlinParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});

function berlinTime(timestamp) {
  const parts = Object.fromEntries(berlinParts.formatToParts(timestamp).map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

export function slotOnDay(slot, now, dayOffset = 0) {
  const [hour, minute] = slot.split(':').map(Number);
  const day = new Date(berlinTime(now));
  day.setUTCDate(day.getUTCDate() + dayOffset);
  const wallTime = day.setUTCHours(hour, minute, 0, 0);
  // A transition can put the UTC estimate on the other side of the offset change.
  const offsets = [-86_400_000, 0, 86_400_000].map(delta => {
    const sample = wallTime + delta;
    return berlinTime(sample) - sample;
  });
  const matches = offsets.map(offset => wallTime - offset)
    .filter(candidate => berlinTime(candidate) === wallTime);
  // During the autumn overlap use the first occurrence of the requested time.
  if (matches.length) return Math.min(...matches);
  return wallTime - offsets[1];
}

export function nextSlot(slot, now) {
  const today = slotOnDay(slot, now);
  return today + 60_000 <= now ? slotOnDay(slot, now, 1) : today;
}
