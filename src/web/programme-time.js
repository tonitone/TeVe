const berlinParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});

function berlinTime(timestamp) {
  const parts = Object.fromEntries(berlinParts.formatToParts(timestamp).map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

export function nextSlot(slot, now) {
  const [hour, minute] = slot.split(':').map(Number);
  const day = new Date(berlinTime(now));
  day.setUTCHours(hour, minute, 0, 0);
  const toInstant = wallTime => wallTime - (berlinTime(wallTime) - wallTime);
  let result = toInstant(day.getTime());
  if (result + 60000 <= now) {
    day.setUTCDate(day.getUTCDate() + 1);
    result = toInstant(day.getTime());
  }
  return result;
}
