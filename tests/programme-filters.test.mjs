import assert from 'node:assert/strict';
import test from 'node:test';
import { getProgrammeRows } from '../src/web/programme-filters.js';

const at = 150;
const film = { title: 'Film', genre: 'Film', start: 100, end: 200, rating: 7.4 };
const upcomingSeries = { title: 'Serie', genre: 'Krimi', episode: 'S1E2', start: 200, end: 300 };
const news = { title: 'Nachrichten', genre: 'Nachrichten', start: 300, end: 400 };
const ratedDocumentary = { title: 'Dokumentation', genre: 'Doku', episode: 'S1E1243', start: 100, end: 200, rating: 8, ratingType: 'Folge' };
const sport = { title: 'DFB-Pokal', genre: 'Sport', mensFootball: true, start: 100, end: 200 };
const channel = (id, entries, payTv = false) => ({ id, name: id, entries, payTv });
const channels = [
  channel('ZDF', [film, upcomingSeries, news]), channel('Arte', [ratedDocumentary]),
  channel('Das Erste', [sport]), channel('KiKA.de@SD', [sport]), channel('Sky', [sport], true),
];

const settings = { filter: 'all', imdbOnly: false, showPayTv: false };

test('category filters apply both to the current programme and to all slots on the timeline', () => {
  const movies = getProgrammeRows(channels, { ...settings, filter: 'movies' }, at, false);
  assert.deepEqual(movies.map(row => row.program.title), ['Film']);
  assert.deepEqual(movies[0].entries, [film]);
  assert.deepEqual(getProgrammeRows(channels, { ...settings, filter: 'series' }, at, false), []);
  const series = getProgrammeRows(channels, { ...settings, filter: 'series' }, at, true);
  assert.deepEqual(series[0].entries, [upcomingSeries]);
});

test('IMDb includes any rated programme under All and narrows the selected category', () => {
  const rated = getProgrammeRows(channels, { ...settings, imdbOnly: true }, at, true);
  assert.deepEqual(rated.flatMap(row => row.entries.map(entry => entry.title)), ['Film', 'Dokumentation']);
  const ratedFilms = getProgrammeRows(channels, { ...settings, filter: 'movies', imdbOnly: true }, at, true);
  assert.deepEqual(ratedFilms.flatMap(row => row.entries.map(entry => entry.title)), ['Film']);
  assert.deepEqual(getProgrammeRows(channels, { ...settings, filter: 'series', imdbOnly: true }, at, true), []);
});

test('sport retains the existing football rules and Pay-TV preference', () => {
  const sportSettings = { ...settings, filter: 'sport' };
  assert.deepEqual(getProgrammeRows(channels, sportSettings, at, false).map(row => row.channel.id), ['Das Erste']);
  assert.deepEqual(getProgrammeRows(channels, { ...sportSettings, showPayTv: true }, at, false).map(row => row.channel.id), ['Das Erste', 'Sky']);
});

test('editorial formats and year-based feed episode tags do not imply a television series', () => {
  const programmes = [
    { ...film, genre: 'Unterhaltung', episode: 'S9E10', ratingType: 'Serie' },
    { ...film, genre: 'Kochen', episode: 'S1E5' },
    { ...film, genre: 'Krimi', episode: 'S2016E22' },
    { ...film, genre: 'Krimi', episode: 'S3E13', ratingType: 'Folge' },
  ];
  const candidates = programmes.map((entry, i) => channel(String(i), [entry]));
  const rows = getProgrammeRows(candidates, { ...settings, filter: 'series' }, at, false);
  assert.deepEqual(rows.map(row => row.channel.id), ['3']);
});

test('music programmes stay out of Movies even when IMDb classifies them as films', () => {
  const concert = { ...film, title: 'George Michael: Live In London', genre: 'Musik', ratingType: 'Film' };
  const unratedFilm = { ...film, title: 'Ein Ticket zur Bescherung', rating: undefined };
  const candidates = [channel('Stingray iConcerts', [concert]), channel('ZDF', [unratedFilm])];
  for (const timeline of [false, true]) {
    const rows = getProgrammeRows(candidates, { ...settings, filter: 'movies' }, at, timeline);
    assert.deepEqual(rows.map(row => row.program.title), [unratedFilm.title]);
    assert.deepEqual(getProgrammeRows(candidates, { ...settings, filter: 'movies', imdbOnly: true }, at, timeline), []);
  }
});

test('sport shows Europa League broadcasts and still excludes KiKA and hidden Pay-TV', () => {
  const europa = { title: 'UEFA Europa League', genre: 'Sport', mensFootball: true, start: 100, end: 200 };
  const list = [channel('RTL', [europa]), channel('KiKA', [europa]), channel('Sky Sport', [europa], true)];
  const sportSettings = { ...settings, filter: 'sport' };
  assert.deepEqual(getProgrammeRows(list, sportSettings, at, false).map(row => row.channel.id), ['RTL']);
  assert.deepEqual(getProgrammeRows(list, { ...sportSettings, showPayTv: true }, at, false).map(row => row.channel.id), ['RTL', 'Sky Sport']);
});

test('sport hides women\'s youth football matched via description or title', async () => {
  const { isMensFootball } = await import('../src/server/guide.mjs');
  const entry = (title, description = '') => ({ title, description, genre: 'Sport', mensFootball: isMensFootball(title, '', description), start: 100, end: 200 });
  const list = [
    channel('ZDF', [entry('Sport kompakt', 'Die U19-Juniorinnen spielen gegen Frankreich. Außerdem ein Ausblick auf die UEFA Europa League.')]),
    channel('Sport1', [entry('Fußball live: U19-Juniorinnen')]),
    channel('RTL', [entry('UEFA Europa League')]),
  ];
  assert.deepEqual(getProgrammeRows(list, { ...settings, filter: 'sport' }, at, false).map(row => row.channel.id), ['RTL']);
});
