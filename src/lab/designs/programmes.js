export const minute = 60_000;
export const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
export const day = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long' });
export const score = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const formatTime = instant => clock.format(instant);
export const minutes = (start, end) => Math.max(0, Math.ceil((end - start) / minute));
export const itemKey = ({ channel, programme }) => JSON.stringify([channel.id, programme.start, programme.end, programme.title]);
export const isLive = (programme, now) => programme.start <= now && now < programme.end;

export function currentProgrammes(rows) {
  return rows.flatMap(({ channel, program }) => program ? [{ channel, programme: program }] : []);
}

export function upcomingProgrammes(rows, from, until) {
  return rows.flatMap(({ channel, entries }) => entries
    .filter(programme => programme.start < until && programme.end > from)
    .map(programme => ({ channel, programme })))
    .sort((a, b) => a.programme.start - b.programme.start);
}

export function district(programme) {
  const label = `${programme.genre ?? ''} ${programme.title}`;
  if (programme.mensFootball || /sport|fußball|bundesliga|tennis|handball/i.test(label)) return 'sport';
  if (/doku|reportage|natur|wissen|reise/i.test(label)) return 'doku';
  if (/krimi|tatort|thriller|polizei|film|serie/i.test(label)) return 'krimi';
  return 'show';
}

export function normalise(value) {
  return value.toLocaleLowerCase('de-DE').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

export function searchable({ channel, programme }) {
  return normalise([channel.name, programme.title, programme.genre, programme.description].filter(Boolean).join(' '));
}

const requestCategories = [
  [/lustig|komodie|comedy|humor|witzig/, /lustig|komodie|comedy|humor|satire|kabarett|sitcom/],
  [/spannend|krimi|thriller/, /krimi|thriller|tatort|action|spannung/],
  [/doku|reportage/, /doku|reportage|natur|wissen/],
  [/sport|fussball/, /sport|fußball|fussball|bundesliga|champions league/],
  [/\bserien?\b/, /\bserien?\b|sitcom/],
  [/\bfilme?\b/, /\bfilme?\b|komodie|thriller|spielfilm/],
];

export function questionMatches(items, query, now) {
  const input = normalise(query.trim());
  const duration = input.match(/(\d{1,3})\s*(min(?:ute[n]?)?\b)/);
  const maxMinutes = duration ? Number(duration[1]) : /halbe stunde/.test(input) ? 30 : /eine stunde/.test(input) ? 60 : Infinity;
  const category = requestCategories.find(([phrase]) => phrase.test(input))?.[1];
  const keywords = input.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  return items.filter(item => {
    const { channel, programme } = item;
    if (channel.payTv && /free[- ]?tv|kostenlos/.test(input)) return false;
    if (minutes(Math.max(now, programme.start), programme.end) > maxMinutes) return false;
    if (category) return category.test(searchable(item));
    if (maxMinutes !== Infinity || /^(ab )?jetzt$|^free[- ]?tv$|^kostenlos$/.test(input)) return true;
    return keywords.every(word => searchable(item).includes(word));
  });
}
