import { getProgrammeRows } from '../../web/programme-filters.js';
import { slotOnDay } from '../../web/programme-time.js';

export const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
export const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', month: 'long', day: 'numeric' });
export const rating = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const channelName = channel => channel.name.replace(/^DE\s*•\s*/, '');
export const programmeKey = ({ channel, programme }) => JSON.stringify([channel.id, programme.start, programme.end, programme.title]);
const minute = 60_000;

export function eveningSchedule(channels, filters, now, offset) {
  // Before 02:00 the evening continues across midnight, in Berlin time.
  const dayOffset = (now < slotOnDay('02:00', now) ? -1 : 0) + offset;
  const start = slotOnDay('20:15', now, dayOffset);
  const late = slotOnDay('21:30', now, dayOffset);
  const night = slotOnDay('23:00', now, dayOffset);
  const end = slotOnDay('02:00', now, dayOffset + 1);
  const sections = [
    { label: '20:15', items: [] },
    { label: 'Ab 21:30', items: [] },
    { label: 'Ab 23:00', items: [] },
  ];
  const query = filters.query.trim().toLocaleLowerCase('de');
  for (const { channel, entries } of getProgrammeRows(channels, filters, start, true)) {
    for (const programme of entries) {
      if (programme.start >= end || programme.end <= start) continue;
      if (query && !`${programme.title} ${channelName(channel)} ${programme.genre ?? ''}`.toLocaleLowerCase('de').includes(query)) continue;
      const section = programme.start >= night ? 2 : programme.start >= late ? 1 : 0;
      sections[section].items.push({ channel, programme });
    }
  }
  for (const { items } of sections) {
    items.sort((a, b) => Math.max(start, a.programme.start) - Math.max(start, b.programme.start));
  }
  const prime = sections[0].items;
  const atPrimeTime = prime.filter(({ programme }) => programme.start <= start + 5 * minute && programme.end >= start + 25 * minute);
  // Give the lead space to feature programme artwork, when the feed provides it.
  const featured = atPrimeTime.find(({ programme }) => programme.images?.length && programme.genre === 'Film')
    ?? atPrimeTime.find(({ programme }) => programme.images?.length)
    ?? atPrimeTime[0] ?? prime[0] ?? null;
  if (featured) prime.splice(prime.indexOf(featured), 1);
  return { start, sections, featured, dayOffset };
}
