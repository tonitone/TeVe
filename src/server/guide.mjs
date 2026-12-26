import { classifySport } from '../web/programme-filters.js';
import lineup from './channels.json' with { type: 'json' };
export const FEED = 'https://kaimandura.github.io/epg-de/DE-MAGENTA.xml.gz';

// MagentaTV 2.0, gültig ab 20.11.2026. Die IDs bezeichnen die jeweiligen EPG-Feeds.
const channelById = new Map(lineup.channels.filter(channel => channel.id).map(channel => [channel.id, channel]));
const normalizeChannelName = value => value.toLowerCase().replace(/^hd\s+|^uhd\s+/g, '').replace(/\s+hd$/g, '').replace(/[^a-z0-9]/g, '');
const channelByName = new Map(lineup.channels.filter(channel => channel.name).map(channel => [normalizeChannelName(channel.name), channel]));
function channelMetadata(id, name) {
  return channelById.get(id) ?? channelByName.get(normalizeChannelName(name)) ?? channelByName.get(normalizeChannelName(id.split('.')[0])) ?? null;
}
const startListExtras = new Set([56, 57, 58, 64, 70, 73, 75, 81]);
// Two 06:00-to-06:00 Berlin programme days, including the autumn clock change.
const guideLookahead = 49 * 3600000;

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decodeXML(value = '') {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (original, cdata, code) => {
    if (cdata !== undefined) return cdata;
    if (code[0] !== '#') return entities[code] ?? original;
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n <= 0x10ffff ? String.fromCodePoint(n) : original;
  }).trim();
}
const select = (xml, tag) => decodeXML(xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1]);
const attribute = (tag, name) => decodeXML(tag.match(new RegExp(`(?:^|\\s)${name}=["']([^"']*)["']`, 'i'))?.[1]);

export function epgTime(value) {
  const parts = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\s*(?:([+-])(\d\d)(\d\d))?$/.exec(value);
  if (!parts) return NaN;
  const [, year, month, day, hour, min, sec, sign, zoneH = 0, zoneM = 0] = parts;
  const offset = (Number(zoneH) * 60 + Number(zoneM)) * (sign === '-' ? -1 : 1);
  return Date.UTC(+year, +month - 1, +day, +hour, +min, +sec) - offset * 60000;
}
export function keyTitle(title) {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function httpsImages(xml) {
  const candidates = [
    ...Array.from(xml.matchAll(/<icon\b([^>]+)>/gi), match => attribute(match[1], 'src')),
    ...Array.from(xml.matchAll(/<image(?:\s[^>]*)?>([^<]+)<\/image>/gi), match => decodeXML(match[1])),
  ];
  const urls = [...new Set(candidates.map(value => value.replace(/^http:\/\//i, 'https://')).filter(value => /^https:\/\/[^\s]+$/i.test(value)))];
  return urls.slice(0, 3);
}

function matchRating(program, index) {
  const exact = program.imdbId && index.ids[program.imdbId];
  const key = keyTitle(program.title);
  const group = Object.hasOwn(index.titles, key) ? index.titles[key] : [];
  const isSeries = Boolean(program.episode || /Serie|Sitcom|Soap/i.test(program.genre));
  let byTitle = group.filter(([, , type, year]) =>
    (!isSeries || type === 'Serie') &&
    (!program.year || (year && (isSeries ? year <= program.year : Math.abs(year - program.year) <= 1))),
  );
  if (!isSeries && program.genre === 'Film') byTitle = byTitle.filter(([, , type]) => type === 'Film');
  if (!isSeries && program.year) {
    const sameYear = byTitle.filter(([, , , year]) => year === program.year);
    if (sameYear.length) byTitle = sameYear;
  }
  const match = exact
    ? [program.imdbId, ...exact]
    : byTitle.length === 1 && (program.year || isSeries || program.genre === 'Film') ? byTitle[0] : null;
  if (!match || !Number.isFinite(match[1])) return program;
  const [id, score, type] = match;
  const episode = type === 'Serie' && index.episodes[id + ':' + program.episode];
  const [ratedId, ratedScore, ratedType] = episode ? [...episode, 'Folge'] : [id, score, type];
  return { ...program, rating: ratedScore, ratingType: ratedType, imdbId: ratedId };
}

export function isMensFootball(title, subtitle = '', description = '') {
  const heading = keyTitle(title + ' ' + subtitle);
  const details = keyTitle(description);
  if (/frauen|damen|womens?|women s|madchen|juniorinnen|spielerinnen|fussballerinnen|sportlerinnen|athletinnen|ladies|girls/.test(heading + ' ' + details)) return false;
  // Women's sport is excluded above for every keyword, competition and field.
  const europaLeague = /europa\s+league/;
  const keywords = /dfb\s*pokal|bundesliga|champions\s+league|europa\s+league|fussball/;
  return keywords.test(heading) || europaLeague.test(details) || (/sportschau/.test(heading) && keywords.test(details));
}

// Match all sport categories, plus football and sports shows with incomplete EPG metadata.
export function isSport(title, subtitle = '', categories = []) {
  const sports = /\b(?:sport|sportschau|sportstudio|(?:frauen|manner|herren|damen)?fussball|handball|basketball|volleyball|eishockey|tennis|tischtennis|radsport|motorsport|leichtathletik|biathlon|wintersport|skispringen|schwimmen|rugby|golf|baseball|darts|boxen|formel 1|dfb pokal|bundesliga|champions league|europa league)\b/;
  return categories.some(category => sports.test(keyTitle(category))) ||
    sports.test(keyTitle(title + ' ' + subtitle));
}

const filmGenres = new Set([
  'action', 'abenteuer', 'animation', 'biografie', 'comedy', 'drama', 'fantasy',
  'horror', 'komodie', 'krimi', 'romantik', 'science fiction', 'sciencefiction', 'thriller', 'western',
]);

function programmeCredits(xml) {
  const credits = select(xml, 'credits');
  if (!credits) return [];
  const people = [];
  for (const match of credits.matchAll(/<(director|actor)\\b([^>]*)>([\\s\\S]*?)<\\/\\1>/gi)) {
    const role = match[1].toLowerCase() === 'director' ? 'Regie' : 'Schauspiel';
    const name = decodeXML(match[3]);
    if (!name) continue;
    const character = role === 'Schauspiel' ? attribute(match[2], 'role') : '';
    if (!people.some(person => person.name === name && person.role === role)) {
      people.push({ name, role, ...(character ? { character } : {}) });
    }
  }
  return people.sort((a, b) => (a.role === 'Regie' ? 0 : 1) - (b.role === 'Regie' ? 0 : 1));
}

function readProgram(header, xml, index) {
  const title = select(xml, 'title');
  if (!title) return null;
  const cats = Array.from(xml.matchAll(/<category(?:\s[^>]*)?>([^<]+)<\/category>/gi), match => decodeXML(match[1]));
  const episode = select(xml.match(/<episode-num\s+system=["']onscreen["'][^>]*>[\s\S]*?<\/episode-num>/i)?.[0] || '', 'episode-num');
  const episodeKey = /S0*(\d+)E0*(\d+)$/i.exec(episode);
  const genres = cats.map(category => category.replace(/^\d+-/, ''));
  const categories = genres.map(keyTitle);
  const genre = categories.some(category => /^(?:spielfilm|film|fernsehfilm|tv film|kurzfilm)$/.test(category)) ? 'Film' :
    categories.some(category => /^(?:serie|serien|sitcom|soap|soap opera|telenovela|.+ serie)$/.test(category)) ? 'Serie' :
      categories.includes('sport') ? 'Sport' : genres[0] || '';
  const subtitle = select(xml, 'sub-title');
  const description = select(xml, 'desc');
  const program = matchRating({
    title, subtitle, description, credits: programmeCredits(xml), ...classifySport({ title, subtitle, description, genre }, categories), mensFootball: isMensFootball(title, subtitle, description),
    start: epgTime(attribute(header, 'start')), end: epgTime(attribute(header, 'stop')),
    genre, year: Number(select(xml, 'date').slice(0, 4)) || null,
    episode: episodeKey ? `S${Number(episodeKey[1])}E${Number(episodeKey[2])}` : '',
    images: httpsImages(xml),
    imdbId: select(xml, 'url').match(/imdb\.com\/title\/(tt\d+)/i)?.[1] || null,
  }, index);
  // Some XMLTV entries provide genres without a programme type.
  const standalone = !subtitle && !/<episode-num\b/i.test(xml);
  const featureLength = program.end - program.start >= 75 * 60_000;
  if (standalone && featureLength && genres.length && categories.every(category => filmGenres.has(category)) &&
      !['Serie', 'Folge'].includes(program.ratingType)) {
    return { ...program, genre: 'Film' };
  }
  return program;
}
export async function parseGuide(stream, now, index) {
  const labels = new Map();
  const schedules = new Map();
  const decoder = new TextDecoder();
  let buffer = '';

  function consume(chunk) {
    buffer += chunk;
    const record = /<(channel|programme)\s+([^>]+)>([\s\S]*?)<\/\1>/g;
    let end = 0;
    for (const match of buffer.matchAll(record)) {
      end = match.index + match[0].length;
      const [, tag, header, xml] = match;
      if (tag === 'channel') {
        const id = attribute(header, 'id');
        const name = select(xml, 'display-name').replace(/^DE\s*[•·]\s*/i, '');
        if (id && name) labels.set(id, name);
        continue;
      }
      const start = epgTime(attribute(header, 'start'));
      const stop = epgTime(attribute(header, 'stop'));
      if (!Number.isFinite(start) || !Number.isFinite(stop) || stop <= start || stop <= now - 6 * 3600000 || start >= now + guideLookahead) continue;
      const id = attribute(header, 'channel');
      const entries = schedules.get(id) || [];
      const program = readProgram(header, xml, index);
      if (program) {
        entries.push(program);
        schedules.set(id, entries);
      }
    }
    buffer = buffer.slice(end);
    if (buffer.length > 256000 || (end === 0 && buffer.length > 32000 && !/<(?:program|channe)/.test(buffer))) {
      throw new Error('Unerwartetes TV-Datenformat');
    }
  }

  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      consume(decoder.decode(value, { stream: true }));
    }
    consume(decoder.decode());
  } finally {
    reader.releaseLock();
  }
  const channels = [...labels].map(([id, name]) => {
    const metadata = channelMetadata(id, name);
    const number = metadata?.number ?? null;
    const payTv = metadata?.payTv ?? (/^sky/i.test(name.trim()) || /^sky/i.test(id));
    return {
      id, name, number, payTv, preferred: number !== null && (number <= 17 || startListExtras.has(number)),
      entries: (schedules.get(id) || []).sort((a, b) => a.start - b.start),
    };
  }).filter(channel => channel.number !== null || channel.payTv)
    .sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.name.localeCompare(b.name, 'de'));
  const current = channels.filter(channel => channel.entries.some(p => p.start <= now && p.end > now)).length;
  if (!current) throw new Error('Der TV-Feed hat keine aktuellen Sendungen');
  return { updated: now, channels, ratingsUpdated: index.updated };
}

export async function downloadGuide(index, fetcher = fetch, now = Date.now()) {
  const response = await fetcher(FEED, { signal: AbortSignal.timeout(20000) });
  if (!response.ok || !response.body) throw new Error(`TV-Feed HTTP ${response.status}`);
  const stream = response.headers.get('content-type')?.includes('xml')
    ? response.body
    : response.body.pipeThrough(new DecompressionStream('gzip'));
  return parseGuide(stream, now, index);
}
