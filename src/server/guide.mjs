export const FEED = 'https://kaimandura.github.io/epg-de/DE-MAGENTA.xml.gz';

// MagentaTV 2.0, gültig ab 20.11.2026. Die IDs bezeichnen die jeweiligen EPG-Feeds.
const channelNumbers = new Map([
  [1, 'DasErste.de@SD'], [2, 'ZDF.de@SD'], [3, 'RTL.de@SD'], [4, 'SAT1.de@SD'],
  [5, 'ProSieben.de@SD'], [6, 'VOX.de@SD'], [7, 'kabeleins.de@SD'], [8, 'RTLZwei.de@SD'],
  [9, 'RTLSuper.de@SD'], [10, 'KiKA.de@SD'], [11, 'ComedyCentral.de@Plus1'], [12, '3sat.de@SD'],
  [13, 'WELT.de@SD'], [14, 'ntv.de@SD'], [15, 'phoenix.de@HD'], [16, 'TELE5.de@SD'],
  [17, 'ZDFneo.de@SD'], [21, 'BRFernsehen.de@Sud'], [25, 'hrfernsehen.de@SD'],
  [30, 'RadioBremenFernsehen.de@SD'], [36, 'SRFernsehen.de@SD'],
  [37, 'SWRFernsehenBadenWurttemberg.de@SD'], [38, 'SWRFernsehenRheinlandPfalz.de@SD'],
  [49, 'MoreThanSportsTV.de@SD'], [50, 'MagentaTV.de@MSSport'], [54, 'RedBullTV.at@SD'],
  [55, 'MagentaTV.de@RedBullTVMotorsport'], [56, 'Sport1.de@SD'], [57, 'arte.de@SD'],
  [58, 'One.de@SD'], [59, 'AnixePlus.de@SD'], [60, 'AnixeHDSerie.de@SD'], [61, 'ComedyCentral.de@SD'],
  [62, 'TOPSERIEN.de@HD'], [63, 'DisneyChannel.de@SD'], [64, 'DMAX.de@SD'],
  [65, 'FashionTVEurope.fr@SD'], [69, 'ProSiebenMaxx.de@SD'], [70, 'Nitro.de@SD'], [71, 'RTLup.de@SD'],
  [72, 'RiC.de@SD'], [73, 'SAT1Gold.de@SD'], [74, 'ServusTV.at@SD'], [75, 'sixx.de@SD'],
  [76, 'TLC.de@SD'], [77, 'TOGGOplus.de@SD'], [78, 'Voxup.de@SD'], [80, 'ARDalpha.de@SD'],
  [81, 'ZDFinfo.de@SD'], [82, 'tagesschau24.de@SD'], [83, 'EuronewsGerman.fr@SD'],
  [84, 'BibelTV.de@SD'], [85, 'HopeChannelGerman.de@SD'], [86, 'KTV.at@SD'], [87, 'IMEARTH.fr@SD'],
  [89, 'kabeleinsDoku.de@SD'], [90, 'MarcoPoloTV.de@SD'], [91, 'N24Doku.de@SD'],
  [92, 'WeltderWunderTV.de@SD'], [93, 'StimmungsgartenTV.at@SD'], [94, 'SchlagerDeluxe.de@SD'],
  [95, 'DeluxeMusic.de@SD'], [96, 'MTV.de@SD'], [97, 'DMF.de@SD'], [100, 'VolksmusikTV.de@SD'],
  [102, 'OneMusicTelevision.de@SD'], [103, 'ZweiMusicTelevision.de@SD'], [104, 'StingrayClassica.ca@SD'],
  [105, 'StingrayiConcerts.ca@SD'], [106, 'StingrayDJAZZ.ca@SD'], [107, '123tv.de@SD'],
  [109, 'HSE.de@SD'], [110, 'Juwelo.it@SD'], [112, 'QVC.de@SD'], [114, 'ShopLC.us@SD'],
  [115, 'SonnenklarTV.de@SD'], [119, 'LiloTV.de@SD'], [123, 'AsharqNews.sa@SD'], [126, 'BBCNews.uk@Europe'],
  [128, 'CNNInternational.us@MENA'], [129, 'EuronewsEnglish.fr@SD'], [136, 'France24.fr@French'],
  [138, 'TV5MondeEurope.fr@SD'], [200, '13thStreetUniversal.de@SD'], [202, 'AXNBlack.de@SD'],
  [205, 'kabeleinsClassics.de@SD'], [206, 'KinoweltTV.de@SD'], [207, 'ProSiebenFun.de@SD'],
  [208, 'RTLCrime.de@SD'], [210, 'SYFY.de@SD'], [211, 'WarnerTVComedy.de@SD'],
  [212, 'WarnerTVFilm.de@SD'], [213, 'WarnerTVSerie.de@SD'], [214, 'UniversalTV.de@SD'],
  [216, 'Boomerang.de@SD'], [217, 'CartoonNetworkCEE.uk@Germany'], [220, 'FixFoxi.de@SD'],
  [222, 'NickJr.de@SD'], [234, 'RTLPassion.de@SD'], [236, 'RomanceTV.de@SD'], [240, 'AXNWhite.de@SD'],
  [245, 'AnimalPlanet.de@SD'], [247, 'DiscoveryChannel.de@SD'], [254, 'NationalGeographicWild.de@SD'],
  [260, 'automotorundsportchannel.de@SD'],
].map(([number, id]) => [id, number]));
const startListExtras = new Set([56, 57, 58, 64, 70, 73, 75, 81]);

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

export function isMensFootball(title, subtitle, description, genres) {
  const heading = title + ' ' + subtitle;
  const text = heading + ' ' + description;
  if (/frauen|damen|womens?|women’s|mädchen|junior|jugend|\bu[ -]?(?:1[5-9]|2[013])\b/i.test(text)) return false;
  if (/\b(?:highlights?|kompakt|magazin|talk|pressekonferenz|torparade|doku|90in30|weekly|review|rewind|box2box|stories|spieltag komplett|goal of the season)|alle spiele|club 100|1 to 11\b|^Es folgt:/i.test(heading)) return false;
  if (!genres.some(genre => /fußball|football|soccer/i.test(genre)) && !/fußball|football|soccer|\bdfb-pokal\b/i.test(heading)) return false;
  if (!/\s(?:[-–—]|gegen|vs\.?)\s/i.test(heading) &&
      !/^(?:live[ :]+)?(?:fußball[: ]+)?(?:premier league|2\. bundesliga|3\. liga|bundesliga|dfb-pokal|uefa champions league)(?:[\s,:–—-]|$)/i.test(title)) return false;
  return /\b(?:herren|männer|premier league|serie a|la liga|ligue 1|2\. bundesliga|3\. liga|dfb-pokal|uefa champions league|conmebol libertadores)\b/i.test(text) ||
    /\b(?:sky sport bundesliga|fußball[- :]+bundesliga)\b/i.test(text);
}

function readProgram(header, xml, index) {
  const title = select(xml, 'title');
  if (!title) return null;
  const cats = Array.from(xml.matchAll(/<category(?:\s[^>]*)?>([^<]+)<\/category>/gi), match => decodeXML(match[1]));
  const episode = select(xml.match(/<episode-num\s+system=["']onscreen["'][^>]*>[\s\S]*?<\/episode-num>/i)?.[0] || '', 'episode-num');
  const episodeKey = /S0*(\d+)E0*(\d+)$/i.exec(episode);
  const genres = cats.map(category => category.replace(/^\d+-/, ''));
  const genre = genres.includes('Spielfilm') ? 'Film' : genres.includes('Serie') ? 'Serie' :
    genres.includes('Sport') ? 'Sport' : genres[0] || '';
  const subtitle = select(xml, 'sub-title');
  const description = select(xml, 'desc');
  return matchRating({
    title, subtitle, description, mensFootball: isMensFootball(title, subtitle, description, genres),
    start: epgTime(attribute(header, 'start')), end: epgTime(attribute(header, 'stop')),
    genre, year: Number(select(xml, 'date').slice(0, 4)) || null,
    episode: episodeKey ? `S${Number(episodeKey[1])}E${Number(episodeKey[2])}` : '',
    images: httpsImages(xml),
    imdbId: select(xml, 'url').match(/imdb\.com\/title\/(tt\d+)/i)?.[1] || null,
  }, index);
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
        const name = select(xml, 'display-name');
        if (id && name) labels.set(id, name);
        continue;
      }
      const start = epgTime(attribute(header, 'start'));
      const stop = epgTime(attribute(header, 'stop'));
      if (!Number.isFinite(start) || !Number.isFinite(stop) || stop <= start || stop <= now - 60000 || start > now + 26 * 3600000) continue;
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
    const number = channelNumbers.get(id) ?? null;
    return {
      id, name, number, preferred: number !== null && (number <= 17 || startListExtras.has(number)),
      entries: (schedules.get(id) || []).sort((a, b) => a.start - b.start),
    };
  }).filter(channel => channel.number !== null && channel.number < 200)
    .sort((a, b) => a.number - b.number || a.name.localeCompare(b.name, 'de'));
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
