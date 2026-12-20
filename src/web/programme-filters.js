export const programmeFilters = ['all', 'movies', 'series', 'sport', 'mensSport'];


const normalize = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sportWords = /\b(?:sport|sportschau|sportstudio|(?:frauen|manner|herren|damen)?fussball|handball|basketball|volleyball|eishockey|tennis|tischtennis|radsport|motorsport|leichtathletik|biathlon|wintersport|skispringen|schwimmen|rugby|golf|baseball|darts|boxen|formel 1|dfb pokal|bundesliga|champions league|europa league|nfl|american football|[123] liga|weltcup|olympia|sportmagazin)\b/;
const female = /\b(?:frauen|damen|women s|women|girls|juniorinnen|madchen)(?:\s*(?:fussball|handball|basketball|volleyball|bundesliga|liga|wm|em|nationalmannschaft|mannschaften|pokal))?\b|\b(?:frauen|damen)(?:fussball|handball|basketball|volleyball|bundesliga)\b/;
const male = /\b(?:manner|herren|men s|junioren)(?:\s*(?:fussball|handball|basketball|volleyball|bundesliga|liga|wm|em|nationalmannschaft|mannschaften|pokal))?\b|\b(?:manner|herren)(?:fussball|handball|basketball|volleyball|bundesliga)\b/;
const womensEvent = /\b(?:frauen|damen|women s)\s*(?:fussball|handball|basketball|volleyball|bundesliga|liga|wm|em|nationalmannschaft|mannschaften|pokal|europa league|champions league)|\b(?:frauen|damen)(?:fussball|handball|basketball|volleyball|bundesliga)\b|\b(?:spiel|topspiel|finale|pokal|bundesliga)\s+(?:der|von)\s+(?:frauen|damen)\b|\b(?:u\d{1,2}\s+)?juniorinnen\b/;

export function classifySport(program, categories = []) {
  const title = normalize(program.title);
  const subtitle = normalize(program.subtitle);
  const description = normalize(program.description);
  const metadata = [...categories, program.genre].map(normalize);
  const heading = title + ' ' + subtitle;
  const structuredSport = metadata.some(value => sportWords.test(value));
  const nonSport = metadata.some(value => /^(?:film|serie|krimi|drama|komodie|doku|dokumentation|geschichte|nachrichten|reportage|unterhaltung)(?:$| )/.test(value));
  const sport = structuredSport || (!nonSport && (sportWords.test(heading) || program.sport === true));
  if (!sport) return { sport: false, sportGender: 'unknown' };
  const cues = [...metadata, heading].join(' ');
  const hasFemale = female.test(cues);
  const hasMale = male.test(cues);
  const magazine = /\b(?:sportschau|sportstudio|sport kompakt|sportmagazin|sport news)\b/.test(title);
  const mixed = /\b(?:mixed|gemischt|mixed doubles)\b/.test(cues) || (hasFemale && hasMale);
  const sportGender = mixed ? 'mixed' : hasMale ? 'men' : hasFemale ? 'women' :
    !magazine && womensEvent.test(description) && !/\b(?:nfl|american football|[123] liga)\b/.test(heading) ? 'women' : 'unknown';
  return { sport: true, sportGender };
}

const sportsCache = new WeakMap();
function sportClassification(program) {
  if (typeof program.sport === 'boolean' && ['men', 'women', 'mixed', 'unknown'].includes(program.sportGender)) return program;
  if (!sportsCache.has(program)) sportsCache.set(program, classifySport(program));
  return sportsCache.get(program);
}

const nonSeriesGenre = /^(?:doku(?:mentation)?|reportage|magazin|nachrichten|sport|kochen|kochshow|unterhaltung|show|quiz|talk(?:show)?|reality|infotainment)(?:$|[\s/-])/i;

function matchesProgramme(program, filter, imdbOnly) {
  if (imdbOnly && !Number.isFinite(program.rating)) return false;
  if (filter === 'sport' || filter === 'mensSport') {
    const { sport, sportGender } = sportClassification(program);
    return sport && (filter === 'sport' || sportGender !== 'women');
  }
  const musicProgramme = /^(?:musik|konzert)(?:$|[\s/-])/i.test(program.genre);
  const film = program.genre === 'Film' || (program.ratingType === 'Film' && !musicProgramme);
  if (filter === 'movies') return film;
  if (filter === 'series') {
    if (film || sportClassification(program).sport || nonSeriesGenre.test(program.genre)) return false;
    return program.genre === 'Serie' || program.ratingType === 'Serie' || program.ratingType === 'Folge' ||
      /^S\d{1,2}E\d+$/i.test(program.episode);
  }
  return true;
}

export function getProgrammeRows(channels, { filter, imdbOnly, showPayTv }, at, timeline) {
  const filterProgrammes = filter !== 'all' || imdbOnly;
  const rows = [];
  for (const channel of channels) {
    if (channel.payTv && !showPayTv) continue;
    if ((filter === 'sport' || filter === 'mensSport') && (/^kika\.de(?:@|$)/i.test(channel.id) || /^kika(?:\s+hd)?$/i.test(channel.name.trim()))) continue;
    const entries = filterProgrammes ? channel.entries.filter(program => matchesProgramme(program, filter, imdbOnly)) : channel.entries;
    const program = entries.findLast(entry => entry.start <= at && at < entry.end);
    if (!filterProgrammes || (timeline ? entries.length > 0 : program)) rows.push({ channel, entries, program });
  }
  return rows;
}
