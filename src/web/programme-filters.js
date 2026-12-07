export const programmeFilters = ['all', 'movies', 'series', 'sport'];

const nonSeriesGenre = /^(?:doku(?:mentation)?|reportage|magazin|nachrichten|sport|kochen|kochshow|unterhaltung|show|quiz|talk(?:show)?|reality|infotainment)(?:$|[\s/-])/i;

function matchesProgramme(program, filter, imdbOnly) {
  if (imdbOnly && !Number.isFinite(program.rating)) return false;
  if (filter === 'sport') return program.mensFootball === true;
  const musicProgramme = /^(?:musik|konzert)(?:$|[\s/-])/i.test(program.genre);
  const film = program.genre === 'Film' || (program.ratingType === 'Film' && !musicProgramme);
  if (filter === 'movies') return film;
  if (filter === 'series') {
    if (film || program.mensFootball || nonSeriesGenre.test(program.genre)) return false;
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
    if (filter === 'sport' && (/^kika\.de(?:@|$)/i.test(channel.id) || /^kika(?:\s+hd)?$/i.test(channel.name.trim()))) continue;
    const entries = filterProgrammes ? channel.entries.filter(program => matchesProgramme(program, filter, imdbOnly)) : channel.entries;
    const program = entries.findLast(entry => entry.start <= at && at < entry.end);
    if (!filterProgrammes || (timeline ? entries.length > 0 : program)) rows.push({ channel, entries, program });
  }
  return rows;
}
