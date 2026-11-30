import test from 'node:test';
import assert from 'node:assert/strict';
import { epgTime, parseGuide, downloadGuide } from '../src/server/guide.mjs';
import { gzipSync } from 'node:zlib';

const inputs = `<?xml version="1.0" encoding="UTF-8"?><tv>
<channel id="DasErste.de@SD"><display-name>Das Erste</display-name></channel>
<programme start="20261129200000 +0100" stop="20261129210000 +0100" channel="DasErste.de@SD">
<title lang="de">Ärger &amp; Freude</title><date>20220101</date>
<icon src="http://images.example.org/current.jpg"/><image>https://images.example.org/current.jpg</image>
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
  assert.equal(next.rating, undefined);
  assert.equal(current.end, next.start);
});

test('the compressed provider response is decoded and expired feeds are rejected', async () => {
  const feed = () => new Response(gzipSync(inputs), { headers: { 'Content-Type': 'application/gzip' } });
  assert.equal((await downloadGuide(index, feed, time)).channels.length, 1);
  await assert.rejects(downloadGuide(index, feed, time + 48 * 3600000), /keine aktuellen Sendungen/);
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
