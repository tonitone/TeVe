import test from 'node:test';
import assert from 'node:assert/strict';
import { epgTime, parseGuide, downloadGuide, isMensFootball } from '../src/server/guide.mjs';
import { gzipSync } from 'node:zlib';

const inputs = `<?xml version="1.0" encoding="UTF-8"?><tv>
<channel id="DasErste.de@SD"><display-name>Das Erste</display-name></channel>
<programme start="20261129200000 +0100" stop="20261129210000 +0100" channel="DasErste.de@SD">
<title lang="de">Ärger &amp; Freude</title><date>20220101</date>
<icon src="http://images.example.org/current.jpg"/><image>https://images.example.org/current.jpg</image>
<credits><actor role="Hauptrolle">Anna &amp; Ben</actor><actor>Anna &amp; Ben</actor><actor> Clara </actor><director>Regie Eins</director><director>Regie Zwei</director><producer>Not an actor</producer></credits>
 <episode-num system="onscreen">S01E02</episode-num><url>https://www.imdb.com/title/tt1234/</url>
</programme>
<programme start="20261129210000 +0100" stop="20261129220000 +0100" channel="DasErste.de@SD">
<title>Der doppelte Titel</title><date>20220101</date><category>100-Spielfilm</category>
</programme></tv>`;
const time = Date.parse('2026-11-29T19:59:59Z');
const index = {
  ids: { tt1234: [8.2, 'Serie'] },
  titles: { 'der doppelte titel': [['tt9999', 7.2, 'Film', 2022], ['tt5555', null, 'Film', 2022]] },
  episodes: { 'tt1234:S1E2': ['tt4321', 8.6] },
};

test('XMLTV timestamps respect signed offsets', () => {
  assert.equal(epgTime('20261129210000 +0100'), Date.parse('2026-11-29T20:00:00Z'));
  assert.equal(epgTime('20261129130000 -0730'), Date.parse('2026-11-29T20:30:00Z'));
  assert.ok(Number.isNaN(epgTime('invalid')));
});

test('streaming XML keeps upcoming programmes, links exact episodes, and omits ambiguous ratings', async () => {
  const bytes = new TextEncoder().encode(inputs);
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 17) controller.enqueue(bytes.slice(i, i + 17));
      controller.close();
    },
  });
  const guide = await parseGuide(stream, time, index);
  const [channel] = guide.channels;
  assert.equal(channel.preferred, true);
  const [current, next] = channel.entries;
  assert.equal(current.title, 'Ärger & Freude');
  assert.deepEqual(current.images, ['https://images.example.org/current.jpg']);
  assert.deepEqual([current.rating, current.ratingType, current.imdbId], [8.6, 'Folge', 'tt4321']);
  assert.deepEqual(current.actors, ['Anna & Ben', 'Clara']);
  assert.deepEqual(current.directors, ['Regie Eins', 'Regie Zwei']);
  assert.equal(current.castImdbId, 'tt1234');
  assert.equal(next.actors, undefined);
  assert.equal(next.directors, undefined);
  assert.equal(next.rating, undefined);
  assert.equal(current.end, next.start);
});

test('the compressed provider response is decoded and expired feeds are rejected', async () => {
  const feed = () => new Response(gzipSync(inputs), { headers: { 'Content-Type': 'application/gzip' } });
  assert.equal((await downloadGuide(index, feed, time)).channels.length, 1);
  await assert.rejects(downloadGuide(index, feed, time + 48 * 3600000), /keine aktuellen Sendungen/);
});

test('DFB-Pokal is recognized even with generic Sport category', () => {
  assert.equal(isMensFootball('DFB-Pokal, Achtelfinale', '', '', ['Sport']), true);
  assert.equal(isMensFootball('DFB-Pokal der Frauen', '', '', ['Sport']), false);
  assert.equal(isMensFootball('DFB-Pokal Highlights', '', '', ['Sport']), true);
  assert.equal(isMensFootball('Handball', '', '', ['Sport']), false);
  assert.equal(isMensFootball('Fußball: DFB-Pokal', '', '', ['Fußball']), true);
});

test('XMLTV ZDF generic Sport DFB-Pokal retains channel number and football flag', async () => {
  const xml = '<tv><channel id="ZDF.de@SD"><display-name>ZDF</display-name></channel><programme start="20261202174000 +0100" stop="20261202184500 +0100" channel="ZDF.de@SD"><title>DFB-Pokal, Achtelfinale</title><category>Sport</category></programme></tv>';
  const guide = await parseGuide(new Response(xml).body, Date.parse('2026-12-02T17:43:00Z'), index);
  assert.equal(guide.channels[0].number, 2);
  assert.equal(guide.channels[0].entries[0].mensFootball, true);
});

test('Sport filter matches requested title keywords without genre restrictions', () => {
  for (const title of ['DFB Pokal', 'DFB-Pokal, Achtelfinale', '2. Bundesliga', 'Champions League', 'Fußball', 'FUSSBALL', 'Fußball-Magazin']) {
    assert.equal(isMensFootball(title), true, title);
  }
  assert.equal(isMensFootball('Live', 'DFB-Pokal'), true);
  for (const title of ['Frauenfußball', 'Frauen-Bundesliga', 'DFB Pokal der Frauen', 'Champions League der Damen', "Women's Champions League", 'Handball', 'Tennis']) {
    assert.equal(isMensFootball(title), false, title);
  }
  assert.equal(isMensFootball('Sportschau', 'Frauen-Bundesliga'), false);
  assert.equal(isMensFootball('Sportschau', '', 'Bundesliga und DFB-Pokal'), true);
  assert.equal(isMensFootball('Sportschau live', '', 'Highlights der Frauen-Bundesliga'), false);
  assert.equal(isMensFootball('Sportschau', '', 'Handball und Tennis'), false);
  assert.equal(isMensFootball('Fußball', '', 'DFB-Pokal der Frauen'), false);
  assert.equal(isMensFootball('Nachrichten', '', 'Bundesliga'), false);
});

test('guide retains Sky and mapped pay-TV channels with explicit classification', async () => {
  const feed = inputs.replace('</tv>', '<channel id="SkySport.de@HD"><display-name>Sky Sport</display-name></channel><channel id="SYFY.de@SD"><display-name>SYFY</display-name></channel><channel id="unknown"><display-name>Unknown</display-name></channel></tv>');
  const guide = await parseGuide(new Response(feed).body, time, index);
  assert.equal(guide.channels.find(c => c.id === 'DasErste.de@SD').payTv, false);
  assert.equal(guide.channels.find(c => c.id === 'SkySport.de@HD').payTv, true);
  assert.equal(guide.channels.find(c => c.id === 'SYFY.de@SD').payTv, true);
  assert.equal(guide.channels.some(c => c.id === 'unknown'), false);
});

test('MagentaTV Sky numbers match normalized feed names and sort numerically', async () => {
  const channels = [[825, 'Sky Sport 5 HD'], [822, 'Sky Sport 2'], [824, 'HD Sky Sport 4'], [823, 'Sky Sport 3'], [812, 'Sky Sport Bundesliga 2'], [807, 'Sky Sport Tennis']];
  const xml = channels.map(([number, name]) => '<channel id="test-' + number + '"><display-name>' + name + '</display-name></channel>').join('');
  const guide = await parseGuide(new Response(inputs.replace('</tv>', xml + '</tv>')).body, time, index);
  assert.deepEqual(guide.channels.filter(c => c.payTv).map(c => c.number), [807, 812, 822, 823, 824, 825]);
});

test('the guide retains recent history for the timeline and drops older broadcasts', async () => {
  const feed = inputs.replace('</tv>', `
    <programme start="20261129180000 +0100" stop="20261129190000 +0100" channel="DasErste.de@SD">
      <title>Vergangene Sendung</title>
    </programme>
    <programme start="20261129120000 +0100" stop="20261129130000 +0100" channel="DasErste.de@SD">
      <title>Zu alte Sendung</title>
    </programme></tv>`);
  const result = await parseGuide(new Response(feed).body, time, index);
  assert.deepEqual(result.channels[0].entries.map(program => program.title),
    ['Vergangene Sendung', 'Ärger & Freude', 'Der doppelte Titel']);
});

test('film genres classify standalone features without IMDb and keep episodic programmes out', async () => {
  const guide = await parseGuide(new Response(`<tv>
    <channel id="ZDF.de@SD"><display-name>ZDF</display-name></channel>
    <channel id="ProSieben.de@SD"><display-name>ProSieben</display-name></channel>
    <programme channel="ZDF.de@SD" start="20261207191500 +0000" stop="20261207204500 +0000">
      <title>Ein Ticket zur Bescherung</title><category>Komödie</category>
    </programme>
    <programme channel="ProSieben.de@SD" start="20261207191500 +0000" stop="20261207221203 +0000">
      <title>Mission: Impossible - Fallout</title><category>Action</category><category>Abenteuer</category><category>Thriller</category>
    </programme>
    <programme channel="ProSieben.de@SD" start="20261207221203 +0000" stop="20261207234203 +0000">
      <title>Actionserie</title><category>Action</category><episode-num system="xmltv_ns">0.1.0/1</episode-num>
    </programme>
  </tv>`).body, Date.parse('2026-12-07T19:21:00Z'), index);
  assert.deepEqual(guide.channels.flatMap(channel => channel.entries.map(({ genre, rating }) => [genre, rating])),
    [['Film', undefined], ['Film', undefined], ['Action', undefined]]);
});

test('Europa League is recognized in title, subtitle or description without other football keywords', () => {
  assert.equal(isMensFootball('UEFA Europa League'), true);
  assert.equal(isMensFootball('Europa League: Eintracht Frankfurt – AS Rom'), true);
  assert.equal(isMensFootball('Live', 'UEFA Europa League, 6. Spieltag'), true);
  assert.equal(isMensFootball('Highlights', '', 'Alle Tore der UEFA Europa League'), true);
  assert.equal(isMensFootball('Europa-League'), true);
});

test('women\'s sport stays excluded for Europa League and existing keywords', () => {
  assert.equal(isMensFootball('UEFA Europa League der Frauen'), false);
  assert.equal(isMensFootball('Europa League', '', 'Spiel der Frauen-Mannschaften'), false);
  assert.equal(isMensFootball('Highlights', '', 'Women\'s Europa League'), false);
  assert.equal(isMensFootball('Bundesliga', 'Frauen'), false);
  assert.equal(isMensFootball('Bundesliga', '', 'Topspiel der Damen'), false);
});

test('XMLTV Europa League broadcast without other football keyword is flagged', async () => {
  const xml = '<tv><channel id="RTL.de@SD"><display-name>RTL</display-name></channel><programme start="20261210210000 +0100" stop="20261210230000 +0100" channel="RTL.de@SD"><title>UEFA Europa League</title><sub-title>Live</sub-title><category>Sport</category></programme></tv>';
  const guide = await parseGuide(new Response(xml).body, Date.parse('2026-12-10T20:30:00Z'), index);
  assert.equal(guide.channels[0]?.entries[0]?.mensFootball, true);
});

test('women\'s youth and other female terms are excluded for description and title matches', () => {
  assert.equal(isMensFootball('Sport kompakt', '', 'Die U19-Juniorinnen spielen gegen Frankreich. Außerdem ein Ausblick auf die UEFA Europa League.'), false);
  assert.equal(isMensFootball('Fußball live: U19-Juniorinnen'), false);
  assert.equal(isMensFootball('Bundesliga', '', 'Die Nationalspielerinnen im Porträt'), false);
  assert.equal(isMensFootball('Fußball: U19-Junioren'), true);
});

test('the guide keeps tomorrow prime time and the following early morning', async () => {
  const now = Date.parse('2026-12-14T11:00:00Z');
  const xml = `<tv>
    <channel id="DasErste.de@SD"><display-name>Das Erste</display-name></channel>
    <programme channel="DasErste.de@SD" start="20261214113000 +0100" stop="20261214123000 +0100"><title>Mittagsprogramm</title></programme>
    <programme channel="DasErste.de@SD" start="20261215201500 +0100" stop="20261215220000 +0100"><title>Abendfilm</title></programme>
    <programme channel="DasErste.de@SD" start="20261216053000 +0100" stop="20261216060000 +0100"><title>Frühsendung</title></programme>
    <programme channel="DasErste.de@SD" start="20261216133000 +0100" stop="20261216140000 +0100"><title>Außerhalb des Zeitfensters</title></programme>
  </tv>`;
  const guide = await parseGuide(new Response(xml).body, now, index);
  assert.deepEqual(guide.channels[0].entries.map(({ title }) => title),
    ['Mittagsprogramm', 'Abendfilm', 'Frühsendung']);
});

test('the guide removes provider country prefixes and retains the mapped channel number', async () => {
  const xml = inputs.replaceAll('DasErste.de@SD', 'phoenix.de@HD')
    .replace('<display-name>Das Erste</display-name>', '<display-name>DE &#8226; phoenix</display-name>');
  const guide = await parseGuide(new Response(xml).body, time, index);
  const [channel] = guide.channels;
  assert.equal(channel.name, 'phoenix');
  assert.equal(channel.number, 15);
  assert.equal(channel.id, 'phoenix.de@HD');
});

test('general Sport recognizes women, other sports and incomplete metadata', async () => {
  const { isSport } = await import('../src/server/guide.mjs');
  assert.equal(isSport('Fußball der Frauen'), true);
  assert.equal(isSport('Frauenfußball'), true);
  assert.equal(isSport('Sportschau'), true);
  assert.equal(isSport('Weltcup', '', ['Sport']), true);
  assert.equal(isSport('Finale', '', ['Handball']), true);
  assert.equal(isSport('Tatort', '', ['Krimi']), false);
});
