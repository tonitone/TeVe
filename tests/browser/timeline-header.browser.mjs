// Browser regression test for #19: the timeline header (date and time ruler) must stay
// pinned to the top of the viewport while the page scrolls, and stay aligned with the programmes.
// Run with `npm run test:browser`.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { slotOnDay } from '../../src/web/programme-time.js';

const port = 3200 + Math.floor(Math.random() * 500);
const base = `http://localhost:${port}/`;
const dir = mkdtempSync(join(tmpdir(), 'teve-browser-'));
let server;
let browser;

function writeFeed(file) {
  const channels = JSON.parse(readFileSync(new URL('../../src/server/channels.json', import.meta.url), 'utf8'));
  const list = Array.isArray(channels) ? channels : channels.channels;
  const time = instant => new Date(instant).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
  const now = Date.now();
  const start = now - now % 1800000 - 6 * 3600000;
  let xml = '<?xml version="1.0" encoding="UTF-8"?><tv>';
  for (const channel of list) {
    const name = channel.id === 'phoenix.de@HD' ? 'DE • phoenix' : (channel.id ?? channel.name).replace(/\.de@.*$/, '');
    xml += `<channel id="${channel.id}"><display-name>${name}</display-name></channel>`;
  }
  list.forEach((channel, index) => {
    for (let slot = 0, instant = start; instant < now + 24 * 3600000; slot++) {
      const duration = (30 + (slot * 17 + index * 7) % 90) * 60000;
      const title = index < 3 ? 'Fußball live' : `Sendung ${slot}`;
      xml += `<programme start="${time(instant)}" stop="${time(instant + duration)}" channel="${channel.id}"><title>${title}</title><category>Serie</category><icon src="https://img.teve.test/missing.jpg"/><icon src="https://img.teve.test/${slot % 2 ? 'ok' : 'gone'}-${index}-${slot}.png"/></programme>`;
      instant += duration;
    }
  });
  writeFileSync(file, gzipSync(xml + '</tv>'));
}

before(async () => {
  const feed = join(dir, 'feed.xml.gz');
  writeFeed(feed);
  server = spawn(process.execPath, ['scripts/dev.mjs'], {
    env: { ...process.env, PORT: String(port), TEVE_FEED_FILE: feed },
    stdio: 'ignore',
  });
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(base + 'api/guide')).ok) break;
    } catch { /* The server is still starting. */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  browser = await chromium.launch(process.env.TEVE_CHROMIUM ? { executablePath: process.env.TEVE_CHROMIUM } : {});
});

after(async () => {
  await browser?.close();
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});

const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

async function openLab(preferences, viewport = { width: 390, height: 844 }) {
  const page = await browser.newPage({ viewport });
  await page.route('https://img.teve.test/**', route => (/\/ok-[\d-]+\.png$/.test(route.request().url())
    ? route.fulfill({ contentType: 'image/png', body: pixel })
    : route.fulfill({ status: 404 })));
  if (preferences) await page.addInitScript(value => localStorage.setItem('TeVe-preferences-v1', value), JSON.stringify(preferences));
  await page.goto(base + 'lab/react/');
  return page;
}

test('React timeline keeps the programme title and time range visible next to the fixed column without IMDb', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ mode: 'system' })));
  const now = Date.parse('2026-12-14T08:55:00Z');
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: {
    updated: now,
    channels: [{
      id: 'zdf', name: 'ZDF', number: 2,
      entries: [
        { start: now - 50 * 60_000, end: now + 35 * 60_000, title: 'Volle Kanne', rating: 4.2 },
        { start: now + 35 * 60_000, end: now + 60 * 60_000, title: 'Notruf' },
      ],
    }],
  } }));
  try {
    await page.goto(base + 'lab/react/');
    const slot = page.locator('.programme-slot[data-live]');
    const button = slot.getByRole('button', { name: /Volle Kanne/ });
    await button.waitFor();
    assert.match(await button.innerText(), /09:05–10:30[\s\S]*Volle Kanne/);
    assert.doesNotMatch(await button.innerText(), /IMDb/);
    const geometry = () => button.evaluate(element => {
      const row = element.closest('.channel-row');
      const channel = row.querySelector('.channel-name').getBoundingClientRect();
      const programme = element.closest('.programme-slot').getBoundingClientRect();
      const label = element.getBoundingClientRect();
      return { channel: channel.right, slot: programme.left, label: label.left, width: label.width };
    });
    const before = await geometry();
    assert.ok(before.slot < before.channel - 40, 'the programme started well before the visible time window');
    assert.ok(Math.abs(before.label - before.channel) <= 2, 'the title begins immediately after the fixed column');
    const liveBackground = await slot.evaluate(element => getComputedStyle(element).backgroundColor);
    const nextBackground = await page.locator('.programme-slot').last().evaluate(element => getComputedStyle(element).backgroundColor);
    assert.notEqual(liveBackground, nextBackground);

    const scroll = page.getByRole('region', { name: 'TV-Zeitleiste' });
    await scroll.evaluate(element => { element.scrollLeft += 80; });
    await page.waitForFunction(width => document.querySelector('.programme-slot[data-live] button').getBoundingClientRect().width < width, before.width);
    const after = await geometry();
    assert.ok(Math.abs(after.label - after.channel) <= 2, 'the title stays outside the fixed column after scrolling');
    assert.ok(after.width > 60, 'the title still has room');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(light => getComputedStyle(document.querySelector('.programme-slot[data-live]')).backgroundColor !== light, liveBackground);
    await button.click();
    await page.getByRole('dialog', { name: 'Volle Kanne' }).waitFor();
  } finally {
    await page.close();
  }
});

test('React lab jumps to earlier times, tomorrow morning and back to now', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const now = Date.parse('2026-12-11T20:04:00Z');
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: {
    updated: now,
    channels: [{
      id: 'test', name: 'Testsender', entries: [{
        start: Date.parse('2026-12-11T13:00:00Z'),
        end: Date.parse('2026-12-12T08:00:00Z'),
        title: 'Sendung',
      }],
    }],
  } }));
  try {
    await page.goto(base + 'lab/react/');
    const rail = page.getByRole('group', { name: 'Zeitnavigation' });
    const slider = rail.getByRole('slider');
    const scrollPosition = () => page.getByRole('region', { name: 'TV-Zeitleiste' }).evaluate(element => element.scrollLeft);
    await slider.waitFor();
    const initialPosition = await scrollPosition();
    assert.match(await slider.getAttribute('aria-valuetext'), /21:04/);
    await slider.press('ArrowLeft');
    assert.ok(await scrollPosition() < initialPosition);
    assert.match(await slider.getAttribute('aria-valuetext'), /20:49/);
    await slider.press('End');
    assert.ok(await scrollPosition() > initialPosition);
    assert.match(await slider.getAttribute('aria-valuetext'), /12\.12\./);
    await rail.getByRole('button', { name: 'Jetzt' }).click();
    assert.equal(await scrollPosition(), initialPosition);
    const box = await slider.boundingBox();
    await page.mouse.move(box.x + box.width - 15, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 15, box.y + 20, { steps: 5 });
    assert.equal(await scrollPosition(), initialPosition, 'drag previews without scrolling EPG');
    assert.doesNotMatch(await slider.getAttribute('aria-valuetext'), /21:04/);
    await page.mouse.up();
    assert.ok(await scrollPosition() > initialPosition, 'release commits the jump');
  } finally {
    await page.close();
  }
});

// Opens the React lab with a controllable clock; `guide` returns the EPG for each request.
async function openJumpLab(now, guide) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.clock.install({ time: now });
  await page.route('**/api/guide', route => route.fulfill({ json: guide() }));
  await page.goto(base + 'lab/react/');
  await page.getByRole('group', { name: 'Zeitnavigation' }).waitFor();
  // Stop the clock; from here on only fastForward moves it and fires the app's 30-second tick.
  await page.clock.pauseAt(now + 60_000);
  return page;
}

// The timeline must be aligned to the current time: the "now" marker sits 20px from the left edge.
function nowOffset(page) {
  return page.evaluate(() => {
    const scroller = document.querySelector('[aria-label="TV-Zeitleiste"]');
    return parseFloat(scroller.querySelector('.timeline-now').style.marginInlineStart) - 20 - scroller.scrollLeft;
  });
}

test('React lab resets an absolute selection when refreshed EPG no longer contains it', async () => {
  const now = Date.parse('2026-12-11T22:45:00Z');
  let first = Date.parse('2026-12-11T13:00:00Z');
  const page = await openJumpLab(now, () => ({ updated: now, channels: [{ id: 'test', name: 'Testsender', entries: [{
    start: first, end: Date.parse('2026-12-13T08:00:00Z'), title: 'Sendung' }] }] }));
  try {
    const slider = page.getByRole('slider', { name: 'Programmzeit' });
    await slider.press('Home');
    assert.match(await slider.getAttribute('aria-valuetext'), /14:00/);
    first = Date.parse('2026-12-11T16:00:00Z');
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    await page.waitForFunction(() => document.querySelector('[role=slider]').getAttribute('aria-valuetext').includes('23:46'));
    assert.ok(Math.abs(await nowOffset(page)) <= 1);
  } finally { await page.close(); }
});

test('React lab keeps "Jetzt" at the current time when the EPG update moves the timeline (#38)', async () => {
  const now = Date.parse('2026-12-11T19:04:00Z'); // 20:04 in Berlin
  let first = Date.parse('2026-12-11T13:00:00Z');
  let last = Date.parse('2026-12-12T08:00:00Z');
  const page = await openJumpLab(now, () => ({ updated: now, channels: [{ id: 'test', name: 'Testsender', entries: [{
    start: first, end: last, title: 'Sendung' }] }] }));
  try {
    const rail = page.getByRole('group', { name: 'Zeitnavigation' });
    await rail.getByRole('button', { name: /Jetzt/ }).click();
    assert.ok(Math.abs(await nowOffset(page)) <= 1, 'the timeline starts at the current time');

    // An hour later the refreshed EPG begins later, so the timeline gets a new start.
    await page.clock.fastForward('01:00:00');
    first = Date.parse('2026-12-11T16:00:00Z');
    const marker = () => parseFloat(document.querySelector('.timeline-now').style.marginInlineStart);
    const before = await page.evaluate(marker);
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    // Wait for the new EPG: the "now" marker moves left once the timeline starts at 16:00 UTC.
    await page.waitForFunction(before => parseFloat(document.querySelector('.timeline-now').style.marginInlineStart) < before - 100, before);
    assert.match(await rail.getByRole('slider').getAttribute('aria-valuetext'), /21:05/);
    assert.ok(Math.abs(await nowOffset(page)) <= 1, `the timeline follows "Jetzt" to 21:05 (${await nowOffset(page)})`);

    // Another hour later only the end of the EPG moves; the start stays in the same half hour.
    await page.clock.fastForward('01:00:00');
    last = Date.parse('2026-12-12T12:00:00Z');
    const width = () => parseFloat(document.querySelector('.timeline-track').style.getPropertyValue('--time-width'));
    const widthBefore = await page.evaluate(width);
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    await page.waitForFunction(before => parseFloat(document.querySelector('.timeline-track').style.getPropertyValue('--time-width')) > before, widthBefore);
    assert.match(await rail.getByRole('slider').getAttribute('aria-valuetext'), /22:05/);
    assert.ok(Math.abs(await nowOffset(page)) <= 1, `the timeline follows "Jetzt" to 22:05 with an unchanged start (${await nowOffset(page)})`);
  } finally {
    await page.close();
  }
});

test('React lab shows the programme image in the detail dialog, falling back to the next URL (#33)', async () => {
  const page = await openLab();
  try {
    await page.getByRole('button', { name: /, Sendung \d*[13579]$/ }).first().click();
    const image = page.getByRole('dialog').locator('img');
    await image.waitFor();
    await page.waitForFunction(() => document.querySelector('[role=dialog] img')?.complete && document.querySelector('[role=dialog] img').naturalWidth > 0);
    assert.match(await image.getAttribute('src'), /^https:\/\/img\.teve\.test\/ok-\d+-\d+\.png$/);
    assert.equal(await image.getAttribute('referrerpolicy'), 'no-referrer');
  } finally {
    await page.close();
  }
});

test('React lab cards restart the image search when the programme changes (#33)', async () => {
  // A tall viewport keeps every lazily loaded card image in view.
  const page = await openLab({ view: 'cards' }, { width: 1280, height: 12000 });
  try {
    await page.waitForSelector('article');
    // Walk through the time slots so the same cards show different programmes, then back to an earlier one.
    for (const slot of ['Jetzt', '18:00', '20:15', '22:15', '18:00']) {
      await page.getByRole('combobox', { name: 'Sendezeit' }).click();
      await page.getByRole('option', { name: slot, exact: true }).click();
      await page.waitForFunction(() => {
        const cards = [...document.querySelectorAll('article')].filter(card => /^Sendung \d+$/.test(card.querySelector('button')?.textContent ?? ''));
        return cards.length > 0 && cards.every(card => {
          const odd = Number(card.querySelector('button').textContent.split(' ')[1]) % 2 === 1;
          const img = card.querySelector('img');
          return odd ? img?.complete && img.naturalWidth > 0 : !img;
        });
      }, null, { timeout: 10000 }).catch(async error => {
        console.log(slot, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('article')].filter(card => { const t = card.querySelector('button')?.textContent ?? ''; const img = card.querySelector('img'); return /^Sendung \d+$/.test(t) && ((Number(t.split(' ')[1]) % 2 === 1) !== Boolean(img?.naturalWidth)); }).map(card => [card.querySelector('button')?.textContent, card.querySelector('img')?.src, card.querySelector('img')?.complete, card.querySelector('img')?.naturalWidth]))));
        throw error;
      });
    }
  } finally {
    await page.close();
  }
});

test('retired evening, design, Raster and Bootstrap pages redirect to the TV guide', async () => {
  for (const path of ['abend', 'abend/', 'lab/designs', 'lab/designs/', 'raster', 'raster/', 'raster/?theme=nacht', 'bootstrap', 'bootstrap/', 'index.html']) {
    const response = await fetch(base + path, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), base);
  }
});

test('header dropdown starts in light React and switches themes immediately', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  try {
    await page.goto(base);
    await page.waitForURL(base + 'lab/react/');
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-light'));
    const settings = page.getByRole('button', { name: 'Einstellungen', exact: true });
    const panel = page.getByRole('region', { name: 'Einstellungen', exact: true });
    await settings.click();
    assert.equal(await panel.getByRole('radio', { name: 'Material UI', exact: true }).isChecked(), true);
    assert.deepEqual(await panel.locator('[name=frontend]').evaluateAll(options => options.map(option => option.value)),
      ['ux-01', 'shadcn', 'react']);
    assert.equal(await page.locator('.theme-footer').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Anwenden' }).count(), 0);
    await panel.getByRole('radio', { name: 'shadcn', exact: true }).click();
    await page.waitForURL(base + 'lab/react/?theme=shadcn');
    await page.goto(base);
    await page.waitForURL(base + 'lab/react/?theme=shadcn');
    await settings.click();
    assert.equal(await panel.getByRole('radio', { name: 'shadcn', exact: true }).isChecked(), true);
    await page.keyboard.press('Escape');
    assert.equal(await panel.isVisible(), false);
    await page.locator('teve-epg .programme-slot-content').first().waitFor();
  } finally { await page.close(); }
});

test('preference migration falls back to a valid legacy theme when mode is invalid', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base + 'start.html');
    await page.waitForURL(base + 'lab/react/');
    await page.evaluate(() => localStorage.setItem('fernsehblick-preferences-v1',
      JSON.stringify({ mode: 'auto', theme: 'dark', showPayTv: true })));
    await page.reload();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await page.getByRole('radio', { name: 'shadcn', exact: true }).click();
    await page.waitForURL(base + 'lab/react/?theme=shadcn');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1'))),
      { mode: 'dark', showPayTv: true, frontend: 'shadcn', version: 2 });
  } finally {
    await page.close();
  }
});

test('a saved Raster theme falls back to React without losing the saved brightness', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base + 'lab/react/');
    await page.evaluate(() => localStorage.setItem('TeVe-preferences-v1',
      JSON.stringify({ frontend: 'nacht', mode: 'dark', version: 1 })));
    await page.goto(base + 'raster/?theme=nacht');
    await page.waitForURL(base + 'lab/react/');
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    assert.equal(await page.getByRole('radio', { name: 'Material UI', exact: true }).isChecked(), true);
  } finally {
    await page.close();
  }
});

test('Flow keeps the selected time and filter when switching to the desktop timeline', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    const now = Date.now();
    const day = time => slotOnDay(time, now);
    await page.route('**/api/guide', route => route.fulfill({ json: {
      updated: now,
      channels: [{
        id: 'test', name: 'Testsender', number: 1, entries: [
          { title: 'Abendfilm', genre: 'Film', start: day('20:00'), end: day('21:00') },
          { title: 'Spätfilm', genre: 'Film', start: day('21:00'), end: day('23:30') },
        ],
      }],
    } }));
    await page.goto(base + 'lab/react/?theme=ux-01');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    assert.equal(await page.getByRole('radio', { name: 'Flow', exact: true }).isChecked(), true);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByRole('button', { name: '20:15', exact: true }).click();
    const film = page.getByRole('button', { name: /20:00–21:00 Abendfilm/ });
    await film.click();
    assert.equal(await page.getByRole('dialog', { name: 'Abendfilm' }).count(), 1);
    await page.keyboard.press('Escape');
    await film.evaluate(button => {
      if (document.activeElement !== button) throw new Error('Film should regain focus');
    });
    await page.getByRole('button', { name: 'Filter: Alle' }).click();
    await page.getByRole('menuitemradio', { name: 'Filme' }).click();
    assert.match(await page.getByRole('list', { name: 'Passende Sendungen nach Startzeit' }).innerText(), /Abendfilm[\s\S]*Spätfilm/);
    await page.setViewportSize({ width: 1280, height: 880 });
    await page.getByRole('region', { name: 'TV-Zeitleiste' }).waitFor();
    await page.getByRole('button', { name: 'Zeit wählen: 20:15' }).waitFor();
    await page.getByRole('button', { name: 'Filter: Filme' }).waitFor();
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByLabel('Uhrzeit').fill('21:30');
    await page.getByRole('button', { name: 'Übernehmen' }).click();
    await page.getByRole('button', { name: 'Zeit wählen: 21:30', exact: true }).waitFor();
  } finally {
    await page.close();
  }
});

test('accessibility settings persist across themes and can be reset at 200 percent', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  try {
    await page.goto(base + 'lab/react/?theme=shadcn');
    const trigger = page.getByRole('button', { name: 'Barrierefreiheit', exact: true });
    const dialog = page.getByRole('region', { name: 'Barrierefreiheit', exact: true });
    await trigger.click();
    await dialog.getByLabel('Schriftgröße').selectOption('200');
    await dialog.getByRole('radio', { name: 'Hoch (AAA-Ziel)', exact: true }).check();
    await dialog.getByLabel('Animationen reduzieren').check();
    await dialog.getByLabel('Tastaturfokus hervorheben').check();
    await page.keyboard.press('Escape');
    assert.equal(await trigger.evaluate(button => button === document.activeElement), true);

    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await page.getByRole('radio', { name: 'Flow', exact: true }).click();
    await page.waitForURL('**/lab/react/?theme=ux-01');
    for (const path of ['lab/react/?theme=ux-01', 'lab/react/']) {
      await page.goto(base + path);
      await trigger.waitFor();
      assert.equal(await page.locator('html').evaluate(root => getComputedStyle(root).fontSize), '32px');
      for (const attribute of ['contrast', 'reduce-motion', 'focus']) {
        assert.notEqual(await page.locator('html').getAttribute('data-teve-' + attribute), null);
      }
    }

    await trigger.click();
    await dialog.getByRole('button', { name: 'Einstellungen zurücksetzen' }).click();
    assert.equal(await dialog.getByLabel('Schriftgröße').inputValue(), '100');
    assert.equal(await dialog.getByRole('radio', { name: 'Hoch (AAA-Ziel)', exact: true }).isChecked(), false);
    await page.keyboard.press('Escape');
    await page.reload();
    await trigger.waitFor();
    assert.equal(await page.locator('html').evaluate(root => getComputedStyle(root).fontSize), '16px');
  } finally {
    await page.close();
  }
});

test('Flow rejects a Berlin time skipped by the spring clock change', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    const now = Date.parse('2027-03-28T10:00:00Z');
    await page.clock.install({ time: new Date(now) });
    await page.route('**/api/guide', route => route.fulfill({ json: {
      updated: now,
      channels: [{
        id: 'test', name: 'Testsender', number: 1, entries: [
          { title: 'Abendfilm', genre: 'Film', start: slotOnDay('20:00', now), end: slotOnDay('21:00', now) },
        ],
      }],
    } }));
    await page.goto(base + 'lab/react/?theme=ux-01');
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByLabel('Uhrzeit').fill('02:30');
    await page.getByRole('button', { name: 'Übernehmen' }).click();
    await page.getByRole('alert').getByText(/Zeitumstellung/).waitFor();
    await page.getByLabel('Uhrzeit').fill('03:30');
    await page.getByRole('button', { name: 'Übernehmen' }).click();
    await page.getByRole('button', { name: 'Zeit wählen: 03:30', exact: true }).waitFor();
  } finally {
    await page.close();
  }
});

test('React themes show the actual sender number without the feed country prefix', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ view: 'table' })));
    for (const [path, selector] of [
      ['lab/react/?theme=shadcn', 'th[scope="row"] .programme-channel-label'],
      ['lab/react/', 'th[scope="row"] .programme-channel-label'],
      ['lab/react/?theme=ux-01', '.ux-channel h2 .programme-channel-label'],
    ]) {
      await page.goto(base + path);
      const sender = page.locator(selector).filter({ hasText: 'phoenix' });
      await sender.waitFor();
      const parts = await sender.locator(':scope > *').allTextContents();
      assert.deepEqual(parts.slice(0, 2), ['15', 'phoenix']);
    }
  } finally {
    await page.close();
  }
});

test('React tables step across midnight using the same keyboard navigation as swiping', async () => {
  const now = Date.parse('2026-12-17T22:30:00Z');
  for (const path of ['lab/react/', 'lab/react/?theme=ux-01', 'lab/react/?theme=shadcn']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    try {
      await page.clock.setFixedTime(now);
      await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ view: 'table' })));
      await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
        id: 'test', name: 'Test', number: 1, entries: [
          { title: 'Letzte Sendung', start: now - 1800000, end: now + 1800000 },
          { title: 'Erste am Freitag', start: now + 1800000, end: now + 3600000 },
        ],
      }] } }));
      await page.goto(base + path);
      const region = path.includes('ux-01') ? page.locator('#ux-programme') : page.getByRole('region', { name: /Sendungen –/ });
      await region.getByRole('button', { name: /Letzte Sendung/ }).waitFor();
      await region.focus();
      await page.keyboard.press('ArrowRight');
      await region.getByRole('button', { name: /Erste am Freitag/ }).waitFor();
      await page.keyboard.press('ArrowLeft');
      await region.getByRole('button', { name: /Letzte Sendung/ }).waitFor();
    } finally { await page.close(); }
  }
});

test('all three themes use a 90px half-hour in landscape, normal titles and compact time labels', async () => {
  const page = await browser.newPage({ viewport: { width: 874, height: 402 } });
  const now = Date.parse('2026-12-17T19:00:00Z');
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: {
    updated: now,
    channels: Array.from({ length: 10 }, (_, index) => ({
      id: 'test' + index, name: 'Testsender ' + index, number: index + 1,
      entries: [
        { title: 'Tagesschau', start: now, end: now + 30 * 60_000, rating: 7.3 },
        { title: 'Das 1% Quiz - Wie clever ist Deutschland?', start: now + 30 * 60_000, end: now + 120 * 60_000, rating: 6.6 },
        { title: 'Nachrichten', start: now + 120 * 60_000, end: now + 135 * 60_000 },
        { title: 'Buchstaben Battle', start: now + 135 * 60_000, end: now + 6 * 3600_000 },
      ],
    })),
  } }));
  try {
    for (const [path, slotClass, buttonClass, endClass] of [
      ['lab/react/?theme=shadcn', '.programme-slot', '.programme-slot-content', '.programme-slot-end'],
      ['lab/react/', '.programme-slot', '.programme-slot-content', '.programme-slot-end'],
      ['lab/react/?theme=ux-01', '.programme-slot', '.programme-slot-content', '.programme-slot-end'],
    ]) {
      await page.goto(base + path);
      const short = page.locator(slotClass).filter({ hasText: 'Tagesschau' }).first();
      const long = page.locator(slotClass).filter({ hasText: 'Das 1% Quiz' }).first();
      await short.waitFor();
      await settle(page);
      assert.equal(Math.round((await short.boundingBox()).width), 90, path);
      assert.equal(await short.locator('strong').evaluate(node => getComputedStyle(node).fontWeight), '400', path);
      assert.equal(await short.locator('strong').evaluate(node => getComputedStyle(node).whiteSpace), 'nowrap', path);
      assert.equal(await short.locator(endClass).isVisible(), true, path);
      const mini = page.locator(slotClass).filter({ hasText: 'Nachrichten' }).first();
      assert.equal(await mini.locator(endClass).isVisible(), false, path);
      assert.equal(await long.locator(endClass).isVisible(), true, path);
      assert.doesNotMatch(await short.locator(buttonClass).getAttribute('aria-label'), /IMDb/, path);
      if (path.includes('ux-01')) {
        const { header, timeline, filters, time, button } = await page.evaluate(() => {
          const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
          return { header: box('.ux-header'), timeline: box('.timeline-scroll'),
            filters: box('.ux-filter-trigger'), time: box('.ux-time-trigger'), button: box('.ux-refresh') };
        });
        assert.ok(header.height <= 56, 'Flow fits the header in one row on landscape');
        assert.ok(Math.abs(time.top - filters.top) <= 2, 'time and filters are on one row');
        assert.ok(timeline.height >= 270 && timeline.bottom <= 403, `timeline occupies the remaining viewport: ${JSON.stringify({header, timeline})}`);
        assert.ok(button.height >= 44, 'touch targets stay large enough');
      }
    }
  } finally {
    await page.close();
  }
});

test('React keeps iPad controls compact and refreshes the guide in place', async () => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 1024 }, reducedMotion: 'reduce' });
  const now = Date.parse('2026-12-17T22:43:00Z');
  await page.clock.setFixedTime(now);
  let title = 'Testsendeprogramm';
  await page.route('**/api/guide', route => route.fulfill({ json: {
    updated: now,
    channels: Array.from({ length: 20 }, (_, index) => ({
      id: 'ipad-' + index, name: 'Testsender ' + index, number: index + 1,
      entries: [{ title, start: now - 4 * 3600_000, end: now + 9 * 3600_000 }],
    })),
  } }));
  try {
    await page.goto(base + 'lab/react/');
    await page.locator('.programme-slot').first().waitFor();
    await settle(page);
    const refresh = page.getByRole('button', { name: 'Aktualisieren' });
    const heading = await page.locator('.programme-toolbar > div:first-child').boundingBox();
    assert.ok((await refresh.boundingBox()).x - (heading.x + heading.width) < 12);
    const headerControls = page.locator('.programme-header-controls');
    assert.equal(await headerControls.count(), 1);
    const toolbar = await page.locator('.programme-toolbar').boundingBox();
    for (const control of [page.getByRole('combobox', { name: 'Ansicht' }), page.getByRole('button', { name: 'Filter: Alle' }), page.getByRole('slider', { name: 'Programmzeit' })]) {
      const box = await control.boundingBox();
      assert.ok(box.y >= toolbar.y && box.y + box.height <= toolbar.y + toolbar.height);
      assert.ok(Math.abs((box.y + box.height / 2) - (toolbar.y + toolbar.height / 2)) < 3);
    }
    const jump = page.getByRole('group', { name: 'Zeitnavigation' });
    assert.ok((await jump.boundingBox()).x > (await headerControls.boundingBox()).x);
    assert.ok((await jump.boundingBox()).height <= 50);
    const timeline = page.getByRole('region', { name: 'TV-Zeitleiste' });
    assert.ok((await timeline.boundingBox()).y < 180);
    assert.ok((await timeline.boundingBox()).height > 830);

    await timeline.evaluate(node => { node.scrollLeft += 400; node.scrollTop = 90; });
    await settle(page);
    const position = () => timeline.evaluate(node => [node.scrollLeft, node.scrollTop, node.getBoundingClientRect().top]);
    const before = await position();
    let navigated = false;
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigated = true; });
    title = 'Aktualisiertes Testsendeprogramm';
    await refresh.click();
    await page.locator('.programme-slot').getByText(title, { exact: true }).first().waitFor();
    assert.equal(navigated, false);
    assert.deepEqual(await position(), before);

    await page.setViewportSize({ width: 1024, height: 1366 });
    await page.getByRole('combobox', { name: 'Ansicht' }).click();
    await page.getByRole('option', { name: 'Karten' }).click();
    const cards = page.locator('[aria-label="TV-Programm als Karten"] article');
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();
    const third = await cards.nth(2).boundingBox();
    assert.equal(first.y, second.y);
    assert.ok(first.x < second.x && third.y > first.y);
    assert.equal(first.x, third.x);
  } finally {
    await page.close();
  }
});

test('a saved Bootstrap theme migrates to Material UI and retains other preferences', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base + 'lab/react/');
    await page.evaluate(() => localStorage.setItem('TeVe-preferences-v1',
      JSON.stringify({ frontend: 'bootstrap', mode: 'dark', showPayTv: true, version: 1 })));
    await page.goto(base + 'bootstrap/');
    await page.waitForURL(base + 'lab/react/');
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1'))),
      { frontend: 'react', mode: 'dark', showPayTv: true, version: 2 });
    assert.equal((await fetch(base + 'bootstrap.min.css')).status, 404);
    assert.equal((await fetch(base + 'app.js')).status, 404);
    assert.equal((await fetch(base + 'programme.css')).status, 404);
  } finally { await page.close(); }
});

test('TeVe home links reference the current frontend', async () => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  try {
    for (const path of ['lab/react/', 'lab/react/?theme=ux-01', 'lab/react/?theme=shadcn']) {
      await page.goto(base + path);
      const link = page.getByRole('link', { name: 'TeVe Startseite' });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), '/' + path);
      assert.equal(await link.locator('img').getAttribute('src'), '/teve.svg');
      if (path === 'lab/react/') assert.equal(await page.locator('.programme-toolbar > div:first-child').innerText(), 'TeVe');
      assert.equal(await page.locator('header h1').count(), 0);
      assert.equal(await page.locator('main h1').count(), 1);
      await link.click();
      await page.waitForURL(base + path);
    }
  } finally { await page.close(); }
});

test('React and Flow use the native EPG component', async () => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  try {
    for (const path of ['lab/react/', 'lab/react/?theme=ux-01', 'lab/react/?theme=shadcn']) {
      await page.goto(base + path);
      await page.locator('teve-epg .programme-slot-content').first().waitFor();
      assert.equal(await page.locator('teve-epg').evaluate(node => typeof node.configure), 'function');
    }
  } finally { await page.close(); }
});

test('React filter menu applies choices and view switching retains the same control', async () => {
  const page = await openLab(undefined, { width: 1280, height: 900 });
  try {
    const filter = page.getByRole('button', { name: 'Filter: Alle' });
    await filter.click();
    await page.getByRole('menuitemradio', { name: 'Serien' }).click();
    assert.equal(await page.getByRole('menuitemradio', { name: 'Serien' }).getAttribute('aria-checked'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('button', { name: 'Filter: Serien' }).evaluate(el => el === document.activeElement), true);
    const view = page.getByRole('combobox', { name: 'Ansicht' });
    const handle = await view.elementHandle();
    await view.click();
    await page.getByRole('option', { name: 'Tabelle' }).click();
    assert.equal(await handle.evaluate(el => el.isConnected && el === document.activeElement), true);
  } finally { await page.close(); }
});

test('EPG preserves focused programme on refresh and opens the updated record', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ imdbOnly: true })));
  const now = Date.now();
  let rating = 5, description = 'Alt';
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
    id: 'test', name: 'Testsender', entries: [{ title: 'Sendung', start: now - 3600_000, end: now + 7200_000, rating, description }]
  }] } }));
  try {
    await page.goto(base + 'lab/react/');
    const button = page.locator('.programme-slot-content').first();
    await button.focus();
    const handle = await button.elementHandle();
    rating = 8; description = 'Neu';
    await page.getByRole('button', { name: 'Aktualisieren' }).evaluate(el => el.click());
    await page.getByRole('button', { name: /Sendung, IMDb 8,0/ }).waitFor();
    assert.equal(await handle.evaluate(el => el.isConnected && document.activeElement === el), true);
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').getByText('Neu', { exact: true }).waitFor();
  } finally { await page.close(); }
});

test('shadcn has four persistent accent choices with light and dark contrast', async () => {
  const page = await openLab();
  try {
    await page.goto(base + 'lab/react/?theme=shadcn');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    const group = page.getByRole('group', { name: 'Akzentfarbe' });
    assert.equal(await group.getByRole('radio').count(), 4);
    await group.getByRole('radio', { name: 'Neongrün' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    assert.equal(await accent(), '#285400');
    await page.getByRole('radio', { name: 'Dunkel', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.equal(await accent(), '#b7f54b');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    assert.equal(await accent(), '#b7f54b');
  } finally { await page.close(); }
});

test('React and shadcn keep the date and time inside the dial at 200 percent text size', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1',
      JSON.stringify({ accessibility: { textSize: 200 } })));
    for (const path of ['lab/react/', 'lab/react/?theme=shadcn']) {
      await page.goto(base + path);
      const dial = page.locator('.wheel-dial');
      await dial.waitFor();
      await page.waitForFunction(() => getComputedStyle(document.documentElement).fontSize === '32px');
      const fits = await dial.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const labels = element.querySelectorAll('.wheel-readout :is(small, time)');
        return labels.length === 2 && Array.from(labels).every(label => {
          const box = label.getBoundingClientRect();
          return box.height > 0 && box.top >= bounds.top && box.bottom <= bounds.bottom - 8;
        });
      });
      assert.ok(fits, path + ' should show both lines above the scale');
    }
  } finally {
    await page.close();
  }
});

test('all themes provide a direct, accessible IMDb toggle in the header', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    for (const path of ['lab/react/', 'lab/react/?theme=ux-01', 'lab/react/?theme=shadcn']) {
      await page.goto(base + path);
      const trigger = page.getByRole('button', { name: 'IMDb-Filter', exact: true });
      await trigger.waitFor();
      assert.equal(await page.locator('header').getByRole('button', { name: 'IMDb-Filter' }).count(), 1);
      const bounds = await trigger.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 390 && bounds.y + bounds.height <= 844 && bounds.width >= 44 && bounds.height >= 44);
      const wasPressed = await trigger.getAttribute('aria-pressed') === 'true';
      await trigger.press('Enter');
      assert.equal(await trigger.getAttribute('aria-pressed'), String(!wasPressed));
      assert.equal(await trigger.locator('use').getAttribute('href'), wasPressed ? '/icons.svg#star' : '/icons.svg#star-fill');
      assert.ok(await trigger.evaluate(button => button === document.activeElement));
      assert.equal(await page.getByRole('region', { name: 'IMDb-Filter', exact: true }).count(), 0);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1')).imdbOnly), !wasPressed);
      await page.reload();
      await trigger.waitFor();
      assert.equal(await trigger.getAttribute('aria-pressed'), String(!wasPressed));
      await page.evaluate(() => {
        Storage.prototype.setItem = () => { throw new DOMException('Storage unavailable', 'QuotaExceededError'); };
      });
      await trigger.press('Space');
      assert.equal(await trigger.getAttribute('aria-pressed'), String(wasPressed));
      assert.equal(await trigger.locator('use').getAttribute('href'), wasPressed ? '/icons.svg#star-fill' : '/icons.svg#star');
      await trigger.press('Enter');
      assert.equal(await trigger.getAttribute('aria-pressed'), String(!wasPressed));
      assert.ok(await trigger.evaluate(button => button === document.activeElement));
    }
  } finally { await page.close(); }
});

test('Flow uses rounded live programme surfaces, compact navigation and persistent accents', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const now = Date.parse('2026-12-19T19:00:00Z');
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
    id: 'test', name: 'Testsender', number: 1, entries: [{ title: 'Sendung', start: now - 60 * 60_000, end: now + 60 * 60_000 }, { title: 'Danach', start: now + 60 * 60_000, end: now + 120 * 60_000 }]
  }] } }));
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    const live = page.locator('.ux-show[aria-current="time"]');
    await live.waitFor();
    assert.ok(await live.evaluate(el => parseFloat(getComputedStyle(el).borderRadius) >= 12));
    assert.ok((await page.locator('.ux-header').boundingBox()).height <= 56);
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await page.getByRole('radio', { name: 'Neongrün' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    assert.equal(await live.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(40, 84, 0)');
    await page.getByRole('radio', { name: 'Dunkel', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.equal(await live.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(183, 245, 75)');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Zeit wählen' });
    const slider = dialog.getByRole('slider', { name: 'Programmzeit' });
    await slider.press('ArrowRight');
    assert.ok(await slider.evaluate(el => el === document.activeElement));
    await page.keyboard.press('ArrowRight');
    assert.ok(await dialog.isVisible());
    assert.ok(await slider.evaluate(el => el === document.activeElement));
    assert.equal(await dialog.getByLabel('Uhrzeit').inputValue(), '20:30');
    await dialog.getByRole('button', { name: 'Übernehmen' }).click();
    await page.getByRole('button', { name: 'Zeit wählen: 20:30' }).waitFor();
    await page.setViewportSize({ width: 1280, height: 800 });
    const slot = page.locator('.programme-slot[data-live]').first();
    await slot.waitFor();
    assert.ok(await slot.evaluate(el => parseFloat(getComputedStyle(el).borderRadius) >= 12));
    assert.equal(await slot.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(183, 245, 75)');
  } finally { await page.close(); }
});

test('IMDb ratings occupy no space until the filter is active across themes and views', async () => {
  const now = Date.now();
  for (const [path, view, width, height, selector] of [
    ['lab/react/', 'timeline', 1100, 800, '.programme-slot-content'],
    ['lab/react/', 'table', 1100, 800, 'tbody tr'],
    ['lab/react/', 'cards', 1100, 800, 'article'],
    ['lab/react/?theme=shadcn', 'timeline', 1100, 800, '.programme-slot-content'],
    ['lab/react/?theme=ux-01', 'timeline', 1100, 800, '.programme-slot-content'],
    ['lab/react/?theme=ux-01', 'timeline', 390, 844, '.ux-show'],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(view => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ view, imdbOnly: false })), view);
    await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
      id: 'test', name: 'Test', number: 1, entries: [
        { title: 'Bewertete Sendung', start: now - 60 * 60_000, end: now + 120 * 60_000, rating: 7.3 },
      ],
    }] } }));
    try {
      await page.goto(base + path);
      const item = page.locator(selector).filter({ hasText: 'Bewertete Sendung' }).first();
      await item.waitFor();
      const trigger = page.getByRole('button', { name: 'IMDb-Filter', exact: true });
      const main = page.locator('main');
      assert.doesNotMatch(await main.innerText(), /IMDb|7,3/, path + view);
      if (view === 'table') assert.equal(await page.locator('thead th').count(), 2);
      if (view === 'timeline') assert.doesNotMatch(await item.getAttribute('aria-label') || '', /IMDb/);
      await trigger.click();
      await main.getByText('7,3', { exact: false }).filter({ visible: true }).first().waitFor();
      if (view === 'table') assert.equal(await page.locator('thead th').count(), 3);
      await trigger.click();
      await main.getByText('7,3', { exact: false }).filter({ visible: true }).first().waitFor({ state: 'hidden' });
      if (view === 'table') assert.equal(await page.locator('thead th').count(), 2);
      if (view === 'timeline') assert.doesNotMatch(await item.getAttribute('aria-label') || '', /IMDb/);
    } finally { await page.close(); }
  }
});

test('Flow Default is neutral in both modes and its accent is independent of shadcn', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.addInitScript(() => {
      if (!localStorage.getItem('TeVe-preferences-v1')) localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ accent: 'violet', mode: 'light' }));
    });
    await page.goto(base + 'lab/react/?theme=ux-01');
    const slot = page.locator('.programme-slot[data-live]').first();
    await slot.waitFor();
    const color = () => slot.evaluate(el => getComputedStyle(el).backgroundColor);
    assert.equal(await color(), 'rgb(38, 38, 38)');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    const group = page.getByRole('group', { name: 'Akzentfarbe' });
    assert.equal(await group.getByRole('radio').count(), 5);
    assert.equal(await group.getByRole('radio', { name: 'Default', exact: true }).isChecked(), true);
    await page.getByRole('radio', { name: 'Dunkel', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.equal(await color(), 'rgb(229, 229, 229)');
    await group.getByRole('radio', { name: 'Neongrün' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    assert.equal(await color(), 'rgb(183, 245, 75)');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await group.getByRole('radio', { name: 'Default', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'default');
    assert.equal(await color(), 'rgb(229, 229, 229)');
    await page.goto(base + 'lab/react/?theme=shadcn');
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'violet');
  } finally { await page.close(); }
});

test('EPG midnight date does not shift the time baseline across React themes', async () => {
  const now = Date.parse('2026-12-19T22:28:00Z');
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
    id: 'test', name: 'Testsender', entries: [{ title: 'Sendung', start: now - 4 * 3600_000, end: now + 5 * 3600_000 }]
  }] } }));
  try {
    for (const path of ['lab/react/?theme=ux-01', 'lab/react/?theme=shadcn', 'lab/react/']) {
      await page.goto(base + path);
      const midnight = page.locator('.timeline-tick-time').filter({ hasText: /^00:00$/ });
      await midnight.waitFor();
      const geometry = () => page.evaluate(() => {
        const labels = [...document.querySelectorAll('.timeline-tick-time')];
        const positions = ['23:30', '00:00', '00:30'].map(time => labels.find(el => el.textContent === time).getBoundingClientRect().toJSON());
        const date = labels.find(el => el.textContent === '00:00').previousElementSibling.getBoundingClientRect().toJSON();
        return { positions, date };
      });
      for (const size of ['100', '200']) {
        await page.getByRole('button', { name: 'Barrierefreiheit', exact: true }).click();
        await page.getByRole('region', { name: 'Barrierefreiheit', exact: true }).getByLabel('Schriftgröße').selectOption(size);
        await page.keyboard.press('Escape');
        await page.waitForFunction(size => getComputedStyle(document.documentElement).fontSize === (16 * Number(size) / 100) + 'px', size);
        await settle(page);
        const { positions, date } = await geometry();
        assert.ok(positions.every(box => Math.abs(box.top - positions[0].top) < 1), path + ' at ' + size + '%');
        assert.ok(date.bottom <= positions[1].top + 1, 'date fits above midnight');
      }
    }
  } finally { await page.close(); }
});
