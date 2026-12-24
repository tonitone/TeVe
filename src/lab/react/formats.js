const berlin = { timeZone: 'Europe/Berlin' };
export const clock = new Intl.DateTimeFormat('de-DE', { ...berlin, hour: '2-digit', minute: '2-digit' });
export const shortDate = new Intl.DateTimeFormat('de-DE', { ...berlin, weekday: 'short', day: 'numeric', month: 'short' });
export const calendarDay = new Intl.DateTimeFormat('de-DE', { ...berlin, dateStyle: 'short' });
export const score = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const timeRange = programme => `${clock.format(programme.start)}–${clock.format(programme.end)}`;

const relative = new Intl.RelativeTimeFormat('de-DE');
export function timeAgo(instant, now) {
  const minutes = Math.floor((now - instant) / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 48 * 60) return relative.format(-Math.floor(minutes / 60), 'hour');
  return relative.format(-Math.floor(minutes / 1440), 'day');
}
