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

// Menus and popovers animate in and out; measure and reopen only once they are at rest.
const animationsDone = page => page.evaluate(() => Promise.all(document.getAnimations()
  .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
  .map(animation => animation.finished.catch(() => {}))));
const menuClosed = page => page.getByRole('menu').waitFor({ state: 'detached' });
// Radix removes menus and popovers, and returns focus, only after the exit animation.
async function escape(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('[role="menu"], [data-slot="dialog-content"], [data-slot="sheet-content"]'));
}

async function chooseView(page, label) {
  await page.getByRole('button', { name: /^Ansicht:/ }).click();
  await page.getByRole('menuitemradio', { name: label, exact: true }).click();
  await menuClosed(page);
}

const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

// Settings menus stay open after a choice.
const menu = (page, name) => page.getByRole('menu', { name, exact: true });
const radio = (scope, name) => scope.getByRole('menuitemradio', { name, exact: true });
const toggle = (scope, name) => scope.getByRole('menuitemcheckbox', { name, exact: true });
const checked = item => item.getAttribute('aria-checked').then(value => value === 'true');
async function chooseTextSize(page, percent) {
  await page.getByRole('button', { name: 'Barrierefreiheit', exact: true }).click();
  await radio(menu(page, 'Barrierefreiheit'), percent + ' %').click();
  await escape(page);
}

async function openLab(preferences, viewport = { width: 390, height: 844 }, options = {}) {
  const page = await browser.newPage({ viewport, ...options });
  await page.route('https://img.teve.test/**', route => (/\/ok-[\d-]+\.png$/.test(route.request().url())
    ? route.fulfill({ contentType: 'image/png', body: pixel })
    : route.fulfill({ status: 404 })));
  if (preferences) await page.addInitScript(value => localStorage.setItem('TeVe-preferences-v1', value), JSON.stringify(preferences));
  await page.goto(base + 'lab/react/?theme=ux-01');
  return page;
}

test('Flow keeps the title and time range visible and omits IMDb when disabled', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const now = Date.parse('2026-12-14T08:55:00Z');
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
    id: 'zdf', name: 'ZDF', number: 2, entries: [
      { start: now - 50 * 60_000, end: now + 35 * 60_000, title: 'Volle Kanne', rating: 4.2, imdbId: 'tt0133093', directors: ['Regie Beispiel'] },
      { start: now + 35 * 60_000, end: now + 60 * 60_000, title: 'Notruf' },
    ],
  }] } }));
  try {
    await page.route('**/api/credits?imdb=tt0133093', route => route.fulfill({ json: {
      actors: ['Schauspieler Beispiel'], directors: ['Nicht die Sendungsregie'],
    } }));
    await page.goto(base);
    const button = page.locator('.programme-slot[data-live] button');
    await button.waitFor();
    assert.match(await button.innerText(), /09:05–10:30[\s\S]*Volle Kanne/);
    assert.doesNotMatch(await button.getAttribute('aria-label'), /IMDb/);
    const geometry = () => button.evaluate(el => ({
      label: el.getBoundingClientRect().left,
      sender: el.closest('.channel-row').querySelector('.channel-name').getBoundingClientRect().right,
    }));
    assert.ok((await geometry()).label >= (await geometry()).sender - 2);
    await button.click();
    const details = page.getByRole('dialog', { name: 'Volle Kanne' });
    await details.getByText('Regie Beispiel', { exact: true }).waitFor();
    await details.getByText('Schauspieler Beispiel', { exact: true }).waitFor();
    assert.equal(await details.getByText('Nicht die Sendungsregie').count(), 0);
    assert.equal(await details.getByText('IMDb 4,2').count(), 0);
  } finally { await page.close(); }
});

test('Flow resets an expired selected time when the EPG refreshes', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const now = Date.parse('2026-12-11T19:04:00Z');
  let first = Date.parse('2026-12-11T13:00:00Z');
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
    id: 'test', name: 'Testsender', entries: [{ title: 'Sendung', start: first, end: now + 12 * 3600_000 }]
  }] } }));
  try {
    await page.goto(base);
    await page.getByRole('region', { name: 'TV-Zeitleiste' }).waitFor();
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByLabel('Uhrzeit').fill('14:00');
    await page.getByRole('button', { name: 'Übernehmen' }).click();
    await page.getByRole('button', { name: 'Zeit wählen: 14:00' }).waitFor();
    first = Date.parse('2026-12-11T16:00:00Z');
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    await page.getByRole('button', { name: 'Zeit wählen: 20:04' }).waitFor();
  } finally { await page.close(); }
});

test('Flow detail dialog falls back to the next image URL', async () => {
  const page = await openLab();
  try {
    await page.locator('.ux-show strong').filter({ hasText: /Sendung \d*[13579]$/ }).first().click();
    const image = page.getByRole('dialog').locator('img');
    await image.waitFor();
    await page.waitForFunction(() => document.querySelector('[role=dialog] img')?.naturalWidth > 0);
    assert.match(await image.getAttribute('src'), /^https:\/\/img\.teve\.test\/ok-\d+-\d+\.png$/);
    assert.equal(await image.getAttribute('referrerpolicy'), 'no-referrer');
  } finally { await page.close(); }
});

test('Flow cards switch programme images and retain the view on reload', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1366 } });
  const now = Date.parse('2026-12-19T19:00:00Z');
  await page.clock.setFixedTime(now);
  await page.route('https://img.teve.test/**', route => route.request().url().includes('missing')
    ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: 'image/png', body: pixel }));
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels:
    Array.from({ length: 3 }, (_, i) => ({ id: 'c'+i, name: 'Test '+i, number: i+1, entries: [
      { title: 'Jetzt '+i, start: now - 3600_000, end: now + 1800_000, rating: 7.3, images: ['https://img.teve.test/missing.png', 'https://img.teve.test/first.png'] },
      { title: 'Später '+i, start: now + 1800_000, end: now + 7200_000, images: ['https://img.teve.test/second.png'] },
    ] })) } }));
  try {
    await page.goto(base);
    await chooseView(page, 'Karten');
    const grid = page.getByRole('list', { name: 'TV-Programm als Karten' });
    await grid.waitFor();
    const cards = grid.getByRole('listitem');
    assert.equal(await cards.count(), 3);
    const firstCard = cards.first().locator('[data-slot="card"]');
    assert.equal(await firstCard.count(), 1);
    assert.equal(await firstCard.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
    const firstLive = firstCard.locator('.ux-show[aria-current="time"]');
    assert.equal(await firstLive.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
    assert.equal(await firstCard.getByRole('progressbar').getAttribute('aria-valuenow'), String(100 * 3600_000 / 5400_000));
    assert.equal(await firstCard.locator('[data-slot="badge"]').textContent(), '1');
    // As in the shadcn docs: the image is the card's first child and reaches its edges.
    assert.ok(await firstCard.evaluate(el => el.firstElementChild.tagName === 'IMG' && el.firstElementChild.offsetWidth === el.clientWidth && getComputedStyle(el).paddingTop === '0px'));
    assert.equal(await firstLive.evaluate(el => el.tagName), 'BUTTON');
    const corner = await firstCard.boundingBox();
    await page.mouse.click(corner.x + 40, corner.y + 40);
    await page.getByRole('dialog', { name: 'Jetzt 0' }).waitFor();
    await escape(page);
    assert.ok(await firstLive.evaluate(el => el === document.activeElement), 'the image opens the programme and focus returns to its title');
    await firstCard.locator('.ux-next').click();
    await page.getByRole('dialog', { name: 'Später 0' }).waitFor();
    await escape(page);
    const [a,b,c] = await Promise.all([0,1,2].map(i => cards.nth(i).boundingBox()));
    assert.equal(a.y, b.y); assert.ok(a.x < b.x && c.y > a.y);
    await page.setViewportSize({ width: 390, height: 844 });
    await settle(page);
    const [phoneA, phoneB, phoneC] = await Promise.all([0,1,2].map(i => cards.nth(i).boundingBox()));
    assert.equal(phoneA.y, phoneB.y); assert.ok(phoneA.x < phoneB.x && phoneC.y > phoneA.y);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({ width: 1024, height: 1366 });
    await page.waitForFunction(() => document.querySelector('.ux-cards img')?.naturalWidth > 0);
    assert.match(await grid.locator('img').first().getAttribute('src'), /first.png$/);
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByLabel('Uhrzeit').fill('21:00');
    await page.getByRole('button', { name: 'Übernehmen' }).click();
    await grid.locator('.ux-show strong').filter({ hasText: 'Später 0' }).waitFor();
    await page.waitForFunction(() => document.querySelector('.ux-cards img')?.src.endsWith('second.png') && document.querySelector('.ux-cards img').naturalWidth > 0);
    await page.reload();
    await grid.waitFor();
    await page.getByRole('button', { name: 'Ansicht: Karten', exact: true }).click();
    assert.equal(await page.getByRole('menuitemradio', { name: 'Karten', exact: true }).getAttribute('aria-checked'), 'true');
    await escape(page);
    await chooseView(page, 'Liste');
    await page.getByRole('list', { name: 'Programm nach Sender' }).waitFor();
    await chooseView(page, 'Automatisch');
    await page.getByRole('region', { name: 'TV-Zeitleiste' }).waitFor();
  } finally { await page.close(); }
});

test('retired evening, design, Raster and Bootstrap pages redirect to the TV guide', async () => {
  for (const path of ['abend', 'abend/', 'lab/designs', 'lab/designs/', 'raster', 'raster/', 'raster/?theme=nacht', 'bootstrap', 'bootstrap/', 'index.html']) {
    const response = await fetch(base + path, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), base);
  }
});

test('Flow is the only theme and the theme selector is disabled', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  try {
    for (const path of ['', 'lab/react/', 'lab/react/?theme=shadcn']) {
      await page.goto(base + path);
      await page.waitForURL(base + 'lab/react/?theme=ux-01');
      await page.waitForFunction(() => document.documentElement.dataset.teveTheme === 'flow');
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-light'));
      await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
      assert.equal(await page.locator('[name=frontend]').count(), 0);
      assert.equal(await page.locator('[name=flowView]').count(), 0);
      await escape(page);
      await page.getByRole('button', { name: 'Ansicht: Automatisch (Liste)', exact: true }).click();
      assert.equal(await page.getByRole('menuitemradio', { name: 'Automatisch' }).getAttribute('aria-checked'), 'true');
      await page.getByRole('menuitemradio', { name: 'Karten' }).waitFor();
      await escape(page);
      assert.equal(await page.locator('.ux-view-switch').count(), 0);
    }
  } finally { await page.close(); }
});

test('Flow Visual orders appearance, accents and Pay-TV and reflows at large text sizes', async () => {
  const page = await openLab({ mode: 'dark', flowAccent: 'default' });
  try {
    const trigger = page.getByRole('button', { name: 'Einstellungen', exact: true });
    const panel = menu(page, 'Einstellungen');
    const mode = panel.getByRole('group', { name: 'Darstellung' });
    const accent = panel.getByRole('group', { name: 'Akzentfarbe' });
    const sender = toggle(panel, 'Pay-TV anzeigen');
    await trigger.click();
    await animationsDone(page);
    const [a, b, c, p] = await Promise.all([mode.boundingBox(), accent.boundingBox(), sender.boundingBox(), panel.boundingBox()]);
    assert.equal(await panel.getByRole('group', { name: 'Ansicht' }).count(), 0);
    assert.ok(a.y < b.y && b.y < c.y, 'appearance, accent, Pay-TV in order');
    assert.ok(p.x >= 0 && p.x + p.width <= 390 && p.y + p.height <= 844, 'settings fit within the viewport');
    assert.equal(await accent.getByRole('menuitemradio').count(), 7);
    await radio(panel, 'Violett').click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'violet');
    await sender.click();
    await escape(page);
    await chooseTextSize(page, '200');
    await trigger.click();
    await animationsDone(page);
    const large = await panel.boundingBox();
    assert.ok(large.x >= 0 && large.x + large.width <= 390, 'menu stays on screen at 200 percent');
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'no horizontal overflow at 200 percent');
    assert.ok(await checked(radio(panel, 'Violett')));
    assert.ok(await checked(sender));
  } finally { await page.close(); }
});

test('Legacy brightness and Pay-TV preferences migrate to Flow', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base);
    await page.waitForURL(base + 'lab/react/?theme=ux-01');
    await page.evaluate(() => localStorage.setItem('fernsehblick-preferences-v1',
      JSON.stringify({ mode: 'auto', theme: 'dark', showPayTv: true })));
    await page.reload();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1'))),
      { mode: 'dark', showPayTv: true, frontend: 'ux-01', version: 5 });
  } finally { await page.close(); }
});

test('A saved Raster theme falls back to Flow without losing brightness', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base);
    await page.waitForURL(base + 'lab/react/?theme=ux-01');
    await page.evaluate(() => localStorage.setItem('TeVe-preferences-v1',
      JSON.stringify({ frontend: 'nacht', mode: 'dark', version: 1 })));
    await page.goto(base + 'raster/?theme=nacht');
    await page.waitForURL(base + 'lab/react/?theme=ux-01');
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1')).frontend), 'ux-01');
  } finally { await page.close(); }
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
    assert.equal(await page.locator('[name=frontend]').count(), 0);
    await escape(page);
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByRole('button', { name: '20:15', exact: true }).click();
    const film = page.getByRole('button', { name: /20:00–21:00 Abendfilm/ });
    await film.click();
    assert.equal(await page.getByRole('dialog', { name: 'Abendfilm' }).count(), 1);
    await escape(page);
    await film.evaluate(button => {
      if (document.activeElement !== button) throw new Error('Film should regain focus');
    });
    await page.getByRole('button', { name: 'Filter: Alle' }).click();
    await page.getByRole('menuitemradio', { name: 'Filme' }).click();
    assert.match(await page.getByRole('list', { name: 'Passende Sendungen nach Sender' }).innerText(), /Abendfilm[\s\S]*Spätfilm/);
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

test('accessibility settings persist across views and can be reset at 200 percent', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    const trigger = page.getByRole('button', { name: 'Barrierefreiheit', exact: true });
    const panel = menu(page, 'Barrierefreiheit');
    await trigger.click();
    assert.deepEqual(await panel.getByRole('group', { name: 'Schriftgröße' }).getByRole('menuitemradio').allInnerTexts(),
      ['100 %', '112,5 %', '125 %', '150 %', '200 %']);
    await radio(panel, '200 %').click();
    await radio(panel, 'Hoch (AAA-Ziel)').click();
    await toggle(panel, 'Animationen reduzieren').click();
    await toggle(panel, 'Tastaturfokus hervorheben').click();
    await escape(page);
    assert.equal(await trigger.evaluate(button => button === document.activeElement), true);

    await chooseView(page, 'Karten');
    await page.goto(base + 'lab/react/?theme=ux-01');
    await trigger.waitFor();
    assert.equal(await page.locator('html').evaluate(root => getComputedStyle(root).fontSize), '32px');
    for (const attribute of ['contrast', 'reduce-motion', 'focus']) {
      assert.notEqual(await page.locator('html').getAttribute('data-teve-' + attribute), null);
    }

    await trigger.click();
    await panel.getByRole('menuitem', { name: 'Einstellungen zurücksetzen' }).click();
    assert.ok(await checked(radio(panel, '100 %')));
    assert.equal(await checked(radio(panel, 'Hoch (AAA-Ziel)')), false);
    await escape(page);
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
          // The valid replacement time must be inside available EPG bounds.
          { title: 'Frühprogramm', start: slotOnDay('03:00', now), end: slotOnDay('04:00', now) },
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
  for (const path of ['lab/react/?theme=ux-01']) {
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

test('Flow uses a 90px half-hour in landscape, normal titles and compact time labels', async () => {
  const page = await browser.newPage({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true });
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
        assert.ok(timeline.height >= 220 && timeline.bottom <= 403, `timeline occupies the remaining viewport: ${JSON.stringify({header, timeline})}`);
        assert.ok(button.height >= 44, 'touch targets stay large enough');
      }
    }
  } finally {
    await page.close();
  }
});

test('Flow refreshes the guide in place on iPad', async () => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 1024 }, reducedMotion: 'reduce' });
  const now = Date.parse('2026-12-17T22:43:00Z');
  await page.clock.setFixedTime(now);
  let title = 'Testsendeprogramm';
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels:
    Array.from({ length: 20 }, (_, i) => ({ id: 'ipad-'+i, name: 'Testsender '+i, number: i+1,
      entries: [{ title, start: now - 4*3600_000, end: now + 9*3600_000 }] })) } }));
  try {
    await page.goto(base);
    const timeline = page.getByRole('region', { name: 'TV-Zeitleiste' });
    await timeline.waitFor();
    await page.locator('.programme-slot').first().waitFor();
    assert.ok((await timeline.boundingBox()).height > 830);
    const handle = await timeline.elementHandle();
    title = 'Aktualisiertes Testsendeprogramm';
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    await timeline.getByText(title, { exact: true }).first().waitFor();
    assert.ok(await handle.evaluate(el => el.isConnected));
  } finally { await page.close(); }
});

test('a saved Bootstrap theme migrates to Flow and retains other preferences', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    await page.evaluate(() => localStorage.setItem('TeVe-preferences-v1',
      JSON.stringify({ frontend: 'bootstrap', mode: 'dark', showPayTv: true, version: 1 })));
    await page.goto(base + 'bootstrap/');
    await page.waitForURL(base + 'lab/react/?theme=ux-01');
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1'))),
      { frontend: 'ux-01', mode: 'dark', showPayTv: true, version: 5 });
    assert.equal((await fetch(base + 'bootstrap.min.css')).status, 404);
    assert.equal((await fetch(base + 'app.js')).status, 404);
    assert.equal((await fetch(base + 'programme.css')).status, 404);
  } finally { await page.close(); }
});

test('TeVe home links reference the current frontend', async () => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  try {
    for (const path of ['lab/react/?theme=ux-01']) {
      await page.goto(base + path);
      const link = page.getByRole('link', { name: 'TeVe Startseite' });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), '/' + path);
      assert.equal(await link.locator('img').getAttribute('src'), '/teve.svg');
      assert.equal(await link.innerText(), 'TeVe');
      assert.equal(await page.locator('header h1').count(), 0);
      assert.equal(await page.locator('main h1').count(), 1);
      await link.click();
      await page.waitForURL(base + path);
    }
  } finally { await page.close(); }
});

test('Flow uses the native EPG component', async () => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  try {
    for (const path of ['lab/react/?theme=ux-01']) {
      await page.goto(base + path);
      await page.locator('teve-epg .programme-slot-content').first().waitFor();
      assert.equal(await page.locator('teve-epg').evaluate(node => typeof node.configure), 'function');
    }
  } finally { await page.close(); }
});

test('Flow filters and selected time are shared by both views', async () => {
  const page = await openLab(undefined, { width: 1280, height: 900 });
  try {
    await page.getByRole('button', { name: 'Filter: Alle' }).click();
    await page.getByRole('menuitemradio', { name: 'Serien' }).click();
    await page.getByRole('button', { name: 'Filter: Serien' }).waitFor();
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    await page.getByRole('button', { name: '20:15', exact: true }).click();
    await chooseView(page, 'Karten');
    await page.getByRole('button', { name: 'Filter: Serien' }).waitFor();
    await page.getByRole('button', { name: 'Zeit wählen: 20:15' }).waitFor();
    await chooseView(page, 'Liste');
    await page.getByRole('button', { name: 'Filter: Serien' }).waitFor();
    await page.getByRole('button', { name: 'Zeit wählen: 20:15' }).waitFor();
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
    await page.goto(base + 'lab/react/?theme=ux-01');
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

test('Flow time slider sets the time field, names its value and fits at 200 percent text size', async () => {
  const page = await openLab({ accessibility: { textSize: 200, contrastLevel: 'high' } });
  try {
    await page.getByRole('button', { name: /^Zeit wählen:/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Zeit wählen' });
    const slider = dialog.getByRole('slider', { name: 'Programmzeit' });
    const field = dialog.getByLabel('Uhrzeit');
    await animationsDone(page);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'no horizontal overflow');
    await field.fill('20:20');
    assert.equal(await slider.getAttribute('aria-valuetext'), '20:15 Uhr');
    assert.equal(await field.inputValue(), '20:20', 'the field keeps the exact time');
    await slider.press('ArrowRight');
    assert.equal(await field.inputValue(), '20:30');
    await slider.press('Home');
    assert.equal(await field.inputValue(), '00:00');
    await slider.press('End');
    assert.equal(await field.inputValue(), '23:45');
    const track = dialog.locator('[data-slot="slider"]');
    await track.scrollIntoViewIfNeeded();
    const box = await track.boundingBox();
    assert.ok(box.height >= 44, 'the whole row accepts a finger');
    await page.mouse.click(box.x + box.width / 2, box.y + 4);
    assert.equal(await field.inputValue(), '12:00');
    assert.match(await dialog.locator('[data-slot="slider-track"]').evaluate(el => getComputedStyle(el).outline), /rgb\(0, 0, 0\) solid 1px|1px solid rgb\(0, 0, 0\)/);
    await field.fill('23:59');
    assert.deepEqual(await slider.evaluate(el => ['aria-valuenow', 'aria-valuemax', 'aria-valuetext'].map(name => el.getAttribute(name))), ['1425', '1425', '23:45 Uhr']);
    assert.equal(await field.inputValue(), '23:59');
    await field.fill('');
    await slider.press('ArrowLeft');
    assert.match(await field.inputValue(), /^\d\d:\d\d$/, 'an empty field does not break the slider');
    await field.fill('23:59');
    await dialog.getByRole('button', { name: 'Übernehmen' }).click();
    await page.getByRole('button', { name: 'Zeit wählen: 23:59' }).waitFor();
  } finally { await page.close(); }
});

test('Flow combines the accessible IMDb filter and categories in one menu', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    const trigger = page.getByRole('button', { name: /^Filter: / });
    const imdb = page.getByRole('menuitemcheckbox', { name: 'Nur mit IMDb', exact: true });
    const all = page.getByRole('menuitemradio', { name: 'Alle', exact: true });
    await trigger.waitFor();
    assert.equal(await page.locator('header').getByRole('button', { name: 'IMDb-Filter' }).count(), 0);
    assert.ok((await page.locator('.ux-header').boundingBox()).height <= 56);
    await trigger.click();
    await imdb.waitFor();
    await animationsDone(page);
    const [left, right, menu] = await Promise.all([all.boundingBox(), imdb.boundingBox(), page.getByRole('menu').boundingBox()]);
    assert.ok(left.x === right.x && right.y > left.y, 'one column, IMDb below the categories');
    assert.ok(menu.x >= 0 && menu.x + menu.width <= 390);
    assert.equal(await imdb.getAttribute('aria-checked'), 'false');
    await imdb.press('Enter');
    await menuClosed(page);
    assert.equal(await trigger.getAttribute('data-variant'), 'default');
    assert.match(await trigger.getAttribute('aria-label'), /IMDb aktiv/);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1')).imdbOnly), true);
    await page.reload();
    await trigger.click();
    assert.equal(await imdb.getAttribute('aria-checked'), 'true');
    await page.evaluate(() => {
      Storage.prototype.setItem = () => { throw new DOMException('Storage unavailable', 'QuotaExceededError'); };
    });
    await imdb.press('Space');
    await menuClosed(page);
    assert.equal(await trigger.getAttribute('data-variant'), 'ghost');
    await trigger.click();
    assert.equal(await imdb.getAttribute('aria-checked'), 'false');
    await imdb.press('Enter');
    await menuClosed(page);
    assert.equal(await trigger.getAttribute('data-variant'), 'default');
    await trigger.click();
    await page.getByRole('menuitemradio', { name: 'Serien', exact: true }).click();
    assert.equal(await trigger.getAttribute('aria-label'), 'Filter: Serien, IMDb aktiv');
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
    assert.ok(await live.evaluate(el => parseFloat(getComputedStyle(el).borderRadius) > 0));
    assert.ok((await page.locator('.ux-header').boundingBox()).height <= 56);
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await radio(page, 'Neongrün').click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    await animationsDone(page);
    assert.equal(await live.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(40, 84, 0)');
    await radio(page, 'Dunkel').click();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    await animationsDone(page);
    assert.equal(await live.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(183, 245, 75)');
    await escape(page);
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

test('IMDb ratings occupy no space until the filter is active across Flow layouts', async () => {
  const now = Date.now();
  for (const [path, view, width, height, selector] of [
    ['lab/react/?theme=ux-01', 'cards', 1100, 800, '.ux-cards .ux-show'],
    ['lab/react/?theme=ux-01', 'timeline', 1100, 800, '.programme-slot-content'],
    ['lab/react/?theme=ux-01', 'timeline', 390, 844, '.ux-show'],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(view => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ flowView: view === 'cards' ? 'cards' : 'current', imdbOnly: false })), view);
    await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
      id: 'test', name: 'Test', number: 1, entries: [
        { title: 'Bewertete Sendung', start: now - 60 * 60_000, end: now + 120 * 60_000, rating: 7.3 },
      ],
    }] } }));
    try {
      await page.goto(base + path);
      const item = page.locator(selector).filter({ hasText: 'Bewertete Sendung' }).first();
      await item.waitFor();
      const trigger = page.getByRole('button', { name: /^Filter: / });
      const imdb = page.getByRole('menuitemcheckbox', { name: 'Nur mit IMDb', exact: true });
      const toggleImdb = async () => { await trigger.click(); await imdb.click(); await menuClosed(page); };
      const main = page.locator('main');
      assert.doesNotMatch(await main.innerText(), /IMDb|7,3/, path + view);
      if (view === 'timeline') assert.doesNotMatch(await item.getAttribute('aria-label') || '', /IMDb/);
      await toggleImdb();
      await main.getByText('7,3', { exact: false }).filter({ visible: true }).first().waitFor();
      await toggleImdb();
      await main.getByText('7,3', { exact: false }).filter({ visible: true }).first().waitFor({ state: 'hidden' });
      if (view === 'timeline') assert.doesNotMatch(await item.getAttribute('aria-label') || '', /IMDb/);
    } finally { await page.close(); }
  }
});

test('Flow Default is neutral in both modes and ignores legacy accent', async () => {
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
    assert.equal(await group.getByRole('menuitemradio').count(), 7);
    assert.ok(await checked(radio(group, 'Default')));
    await radio(page, 'Dunkel').click();
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-dark'));
    assert.equal(await color(), 'rgb(229, 229, 229)');
    await radio(group, 'Neongrün').click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    assert.equal(await color(), 'rgb(183, 245, 75)');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await radio(group, 'Default').click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'default');
    assert.equal(await color(), 'rgb(229, 229, 229)');

  } finally { await page.close(); }
});

test('EPG midnight date does not shift the time baseline in Flow', async () => {
  const now = Date.parse('2026-12-19T22:28:00Z');
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await page.clock.setFixedTime(now);
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{
    id: 'test', name: 'Testsender', entries: [{ title: 'Sendung', start: now - 4 * 3600_000, end: now + 5 * 3600_000 }]
  }] } }));
  try {
    for (const path of ['lab/react/?theme=ux-01']) {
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
        await chooseTextSize(page, size);
        await page.waitForFunction(size => getComputedStyle(document.documentElement).fontSize === (16 * Number(size) / 100) + 'px', size);
        await settle(page);
        const { positions, date } = await geometry();
        assert.ok(positions.every(box => Math.abs(box.top - positions[0].top) < 1), path + ' at ' + size + '%');
        assert.ok(date.bottom <= positions[1].top + 1, 'date fits above midnight');
      }
    }
  } finally { await page.close(); }
});

test('Flow offers Sport and Männersport independently in both programme views', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const now = Date.parse('2026-12-20T12:00:00Z');
  await page.clock.setFixedTime(now);
  const entries = [
    { title: 'Männerfußball', genre: 'Sport', mensFootball: true },
    { title: 'Frauenfußball', genre: 'Sport', mensFootball: false },
    { title: 'Handball', genre: 'Sport' },
    { title: 'Spielfilm', genre: 'Film' },
  ];
  await page.route('**/api/guide', route => route.fulfill({ json: {
    updated: now,
    channels: entries.map((entry, i) => ({
      id: 'test-' + i, name: 'Test ' + i, number: i + 1,
      entries: [{ ...entry, start: now - 3600_000, end: now + 3600_000 }],
    })),
  } }));
  try {
    await page.goto(base);
    await page.getByRole('button', { name: 'Filter: Alle' }).click();
    await page.getByRole('menuitemradio', { name: 'Sport', exact: true }).click();
    await page.locator('teve-epg').getByText('Frauenfußball', { exact: true }).waitFor();
    assert.equal(await page.locator('teve-epg').getByText('Handball', { exact: true }).count(), 1);
    assert.equal(await page.locator('teve-epg').getByText('Spielfilm', { exact: true }).count(), 0);
    await chooseView(page, 'Karten');
    await page.getByText('Frauenfußball', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Filter: Sport', exact: true }).click();
    await page.getByRole('menuitemradio', { name: 'Männersport', exact: true }).click();
    await page.getByText('Männerfußball', { exact: true }).waitFor();
    assert.equal(await page.getByText('Frauenfußball', { exact: true }).count(), 0);
    assert.equal(await page.getByText('Handball', { exact: true }).count(), 1);
    await page.reload();
    await page.getByRole('button', { name: 'Filter: Männersport', exact: true }).waitFor();
  } finally { await page.close(); }
});


test('Flow preserves numeric channel order for filtered programmes in list and cards', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const now = Date.parse('2026-12-20T21:05:00+01:00');
  await page.clock.setFixedTime(now);
  const film = (title, offset, duration) => ({
    title, genre: 'Film', rating: 7, start: now + offset * 60_000, end: now + (offset + duration) * 60_000,
  });
  await page.route('**/api/guide', route => route.fulfill({ json: {
    updated: now,
    channels: [
      { id: 'zdf', name: 'ZDF', number: 2, entries: [film('ZDF später', 10, 100)] },
      { id: 'kabel', name: 'Kabel Eins', number: 7, entries: [film('Kabel später', 15, 100)] },
      { id: 'one', name: 'ONE', number: 58, entries: [film('ONE aktuell', -100, 105), film('ONE danach', 5, 80)] },
      { id: 'df1', name: 'DF1', number: 74, entries: [film('DF1 aktuell', -100, 110)] },
      { id: 'sky', name: 'Sky', number: null, payTv: true, entries: [film('Sky aktuell', -30, 60)] },
    ],
  } }));
  try {
    await page.goto(base);
    await page.getByRole('button', { name: 'Filter: Alle' }).click();
    await page.getByRole('menuitemradio', { name: 'Filme', exact: true }).click();
    const expected = ['ZDF später', 'Kabel später', 'ONE aktuell', 'ONE danach', 'DF1 aktuell'];
    const titles = page.locator('.ux-list .ux-show strong');
    await titles.last().waitFor();
    assert.deepEqual(await titles.allTextContents(), expected);
    await chooseView(page, 'Karten');
    await page.locator('.ux-cards').waitFor();
    assert.deepEqual(await titles.allTextContents(), expected);
    await page.getByRole('button', { name: 'Filter: Filme', exact: true }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Nur mit IMDb' }).click();
    assert.deepEqual(await titles.allTextContents(), expected);
  } finally { await page.close(); }
});

test('Flow navbar view choice overrides automatic layout and cards fit 4–6 columns', async () => {
  const page = await openLab(undefined);
  const grid = page.locator('.ux-cards');
  const timeline = page.getByRole('region', { name: 'TV-Zeitleiste' });
  const list = page.getByRole('list', { name: 'Programm nach Sender' });
  try {
    await list.waitFor();
    await page.setViewportSize({ width: 874, height: 402 });
    await timeline.waitFor();
    await chooseView(page, 'Liste');
    await list.waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await list.waitFor();
    await chooseView(page, 'Zeitleiste');
    await timeline.waitFor();
    await chooseView(page, 'Karten');
    await grid.waitFor();
    for (const [width, height, columns] of [[390, 844, 2], [667, 375, 4], [874, 402, 5], [1366, 1024, 6]]) {
      await page.setViewportSize({ width, height });
      await settle(page);
      assert.equal(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), columns, `columns at ${width}px`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await chooseView(page, 'Automatisch');
    await timeline.waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await list.waitFor();
    await page.reload();
    await list.waitFor();
    // The portrait timeline reaches the bottom of the screen.
    await chooseView(page, 'Zeitleiste');
    await timeline.waitFor();
    const gap = await timeline.evaluate(el => innerHeight - el.getBoundingClientRect().bottom);
    assert.ok(gap >= 0 && gap <= 16, `${gap}px below the timeline`);
  } finally { await page.close(); }
});

test('Flow settings menus work by keyboard and keep maximum contrast in dark mode', async () => {
  const page = await openLab({ mode: 'dark', accessibility: { contrastLevel: 'max' } });
  try {
    const trigger = page.getByRole('button', { name: 'Einstellungen', exact: true });
    const panel = menu(page, 'Einstellungen');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await panel.waitFor();
    await animationsDone(page);
    assert.ok(await panel.evaluate(el => el.contains(document.activeElement)), 'focus moves into the menu');
    assert.equal(await panel.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 0, 0)');
    assert.equal(await panel.evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)');
    assert.match(await panel.evaluate(el => getComputedStyle(el).boxShadow), /^rgb\(255, 255, 255\) 0px 0px 0px 1px/, 'the menu has a visible edge');
    const indicator = page.locator('[data-slot="progress-indicator"]').first();
    if (await indicator.count()) assert.equal(await indicator.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
    // Arrow keys move through the menu, Enter selects and the menu stays open.
    await radio(panel, 'Dunkel').focus();
    await page.keyboard.press('ArrowDown');
    // Radix moves focus in a timeout, so wait for it before selecting.
    await page.waitForFunction(() => document.activeElement.textContent === 'System');
    await page.keyboard.press('Enter');
    assert.ok(await checked(radio(panel, 'System')));
    await escape(page);
    await panel.waitFor({ state: 'detached' });
    assert.ok(await trigger.evaluate(el => el === document.activeElement), 'focus returns to the trigger');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('TeVe-preferences-v1')).mode), 'system');
  } finally { await page.close(); }
});

test('High contrast keeps the chosen accent and stays neutral for Default', async () => {
  for (const [mode, flowAccent, background, color] of [
    ['light', 'default', 'rgb(38, 38, 38)', 'rgb(255, 255, 255)'],
    ['dark', 'default', 'rgb(229, 229, 229)', 'rgb(23, 23, 23)'],
    ['light', 'green', 'rgb(40, 84, 0)', 'rgb(255, 255, 255)'],
    ['dark', 'green', 'rgb(183, 245, 75)', 'rgb(23, 23, 23)'],
  ]) {
    for (const [width, selector] of [[390, '.ux-show[aria-current="time"]'], [1280, '.programme-slot[data-live]']]) {
      const page = await openLab({ mode, flowAccent, accessibility: { contrastLevel: 'high' } }, { width, height: 844 });
      try {
        const live = page.locator(selector).first();
        await live.waitFor();
        assert.deepEqual(await live.evaluate(el => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]), [background, color], `${mode} ${flowAccent} ${width}`);
      } finally { await page.close(); }
    }
  }
});

test('Flow dialogs respect the CSP, lock page scrolling and return focus', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const violations = [];
  page.on('console', message => message.type() === 'error' && /Content Security Policy/.test(message.text()) && violations.push(message.text()));
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    const programme = page.locator('.ux-show').first();
    await programme.focus();
    await page.keyboard.press('Enter');
    const details = page.getByRole('dialog');
    await details.waitFor();
    await animationsDone(page);
    assert.ok(await details.getByRole('button', { name: 'Schließen' }).evaluate(el => el === document.activeElement));
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden');
    await page.keyboard.press('Escape');
    await details.waitFor({ state: 'detached' });
    assert.ok(await programme.evaluate(el => el === document.activeElement));

    const trigger = page.getByRole('button', { name: /^Zeit wählen:/ });
    await trigger.click();
    await page.getByRole('dialog', { name: 'Zeit wählen' }).getByRole('button', { name: 'Abbrechen' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    assert.ok(await trigger.evaluate(el => el === document.activeElement));
    assert.deepEqual(violations, []);
  } finally { await page.close(); }
});

// Safari does not focus a button that is clicked or tapped, so the opener must not be read from focus.
test('Flow details return focus to the clicked programme without click focus, as in Safari', async () => {
  for (const [view, selector] of [['list', '.ux-show'], ['cards', '.ux-show'], ['timeline', '.programme-slot-content']]) {
    const page = await openLab({ flowView: view }, { width: 1280, height: 900 });
    try {
      const programme = page.locator(selector).nth(1);
      await programme.waitFor();
      await page.evaluate(() => document.addEventListener('mousedown', event => event.preventDefault(), true));
      await programme.click();
      await page.getByRole('dialog').waitFor();
      await escape(page);
      assert.ok(await programme.evaluate(el => el === document.activeElement), view);
    } finally { await page.close(); }
  }
});

test('Flow keeps timeline text metrics, visible data gaps and plain card entries', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const now = Date.parse('2026-12-23T19:00:00Z');
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ accessibility: { contrastLevel: 'max' } })));
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: [{ id: 'a', name: 'Test', number: 1, entries: [
    { title: 'Jetzt', start: now - 3600_000, end: now + 1800_000 },
    { title: 'Nach der Lücke', start: now + 5400_000, end: now + 9000_000 },
  ] }] } }));
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    const gap = page.locator('.programme-data-gap').first();
    await gap.waitFor();
    assert.equal(await gap.evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(0, 0, 0)');
    assert.equal(await page.locator('.programme-slot-content').first().evaluate(el => getComputedStyle(el).letterSpacing), 'normal');
    await chooseView(page, 'Karten');
    const next = page.locator('.ux-cards .ux-next');
    await next.waitFor();
    assert.equal(await next.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
    assert.equal(await next.locator('svg').count(), 0, 'card entries carry no list chevron');
    const card = page.locator('.ux-cards [data-slot="card"]').first();
    assert.match(await card.evaluate(el => getComputedStyle(el).boxShadow), /^rgb\(0, 0, 0\) 0px 0px 0px 1px/, 'the card has one visible edge');
    assert.equal(await card.locator('.ux-show').evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'entries have no frame of their own');
  } finally { await page.close(); }
});

test('Flow cards name equal titles by time and channel', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const now = Date.parse('2026-12-23T19:00:00Z');
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem('TeVe-preferences-v1', JSON.stringify({ flowView: 'cards', filter: 'series' })));
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: now, channels: ['Eins', 'Zwei'].map((name, index) => ({
    id: name, name, number: index + 1, entries: [{ title: 'Gleicher Titel', genre: 'Serie', start: now, end: now + 3600_000 }],
  })) } }));
  try {
    await page.goto(base + 'lab/react/?theme=ux-01');
    await page.getByRole('button', { name: 'Filter: Serien' }).waitFor();
    for (const channel of ['1 Eins', '2 Zwei']) {
      await page.getByRole('button', { name: `Gleicher Titel 20:00–21:00 ${channel}`, exact: true }).waitFor();
    }
  } finally { await page.close(); }
});

test('Flow keeps shadcn sizes for a mouse and finger sized controls on touch screens', async () => {
  const touch = { hasTouch: true, isMobile: true };
  for (const [options, preferences, expected] of [[{}, undefined, 32], [touch, undefined, 44], [touch, { accessibility: { largeTargets: true } }, 52]]) {
    const page = await openLab(preferences, { width: 390, height: 844 }, options);
    try {
      const trigger = page.getByRole('button', { name: 'Einstellungen', exact: true });
      const button = await trigger.boundingBox();
      assert.deepEqual([Math.round(button.width), Math.round(button.height)], [expected, expected]);
      await trigger.click();
      await animationsDone(page);
      const item = await radio(page, 'Hell').boundingBox();
      if (expected > 32) assert.ok(item.height >= expected - 0.5, `menu row ${item.height} for ${expected}`);
      else assert.ok(item.height < 40, `menu row ${item.height}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    } finally { await page.close(); }
  }
});
