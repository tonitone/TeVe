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
  for (const channel of list) xml += `<channel id="${channel.id}"><display-name>${channel.id}</display-name></channel>`;
  list.forEach((channel, index) => {
    for (let slot = 0, instant = start; instant < now + 24 * 3600000; slot++) {
      const duration = (30 + (slot * 17 + index * 7) % 90) * 60000;
      const title = index < 3 ? 'Fußball live' : `Sendung ${slot}`;
      xml += `<programme start="${time(instant)}" stop="${time(instant + duration)}" channel="${channel.id}"><title>${title}</title><category>Serie</category></programme>`;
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

async function openTimeline(viewport, colorScheme = 'light') {
  const page = await browser.newPage({ viewport, colorScheme });
  await page.goto(base);
  await page.waitForSelector('.timeline-row');
  return page;
}

const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

function geometry(page) {
  return page.evaluate(() => {
    const header = document.getElementById('timeline-header').getBoundingClientRect();
    const program = document.getElementById('program').getBoundingClientRect();
    const label = document.querySelector('.timeline-scale > *').getBoundingClientRect();
    const track = document.querySelector('.timeline-row > .timeline-track, .timeline-row > :not(.timeline-channel)').getBoundingClientRect();
    const channel = document.querySelector('.timeline-row > .timeline-channel').getBoundingClientRect();
    const date = document.getElementById('timeline-date').getBoundingClientRect();
    return {
      headerTop: header.top, headerBottom: header.bottom, headerHeight: header.height,
      programTop: program.top, programLeft: program.left, programBottom: program.bottom,
      labelLeft: label.left, trackLeft: track.left, channelLeft: channel.left,
      dateVisible: date.height > 0 && date.top >= 0 && date.bottom <= innerHeight,
    };
  });
}

async function assertPinned(page, label) {
  // Walk from page scrolling into the middle of the timeline and towards its end.
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const start = await page.evaluate(() => document.getElementById('program').getBoundingClientRect().top + scrollY);
  for (const y of [start - 20, start + 5, start + 300, Math.min(total, start + 1500)]) {
    await page.evaluate(y => window.scrollTo(0, y), Math.max(0, y));
    await settle(page);
    const g = await geometry(page);
    if (g.programTop >= 0) continue; // The timeline has not reached the top yet.
    if (g.programBottom <= g.headerHeight) continue; // The timeline has scrolled out of view.
    assert.ok(Math.abs(g.headerTop) <= 1, `${label}: header stays at the top at y=${y} (top ${g.headerTop})`);
    assert.ok(g.dateVisible, `${label}: date stays visible at y=${y}`);
  }
}

async function assertAligned(page, label) {
  const g = await geometry(page);
  assert.ok(Math.abs(g.labelLeft - g.trackLeft) < 0.5, `${label}: ruler and programmes stay aligned (${g.labelLeft} vs ${g.trackLeft})`);
  assert.ok(Math.abs(g.channelLeft - g.programLeft) < 0.5, `${label}: channel column stays on the left`);
}

for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 375, height: 740 }],
  ['iPad portrait', { width: 820, height: 1180 }], ['iPad landscape', { width: 1180, height: 820 }]]) {
  test(`timeline header stays pinned and aligned on ${name}`, async () => {
    const page = await openTimeline(viewport);
    try {
      await assertPinned(page, name);
      // Horizontal and diagonal scrolling while the header is pinned.
      await page.evaluate(() => document.getElementById('program').scrollBy(333, 0));
      await settle(page);
      await assertAligned(page, name + ' horizontal');
      await page.evaluate(() => { document.getElementById('program').scrollBy(-121, 0); window.scrollBy(0, 157); });
      await settle(page);
      await assertAligned(page, name + ' diagonal');
      await assertPinned(page, name + ' after horizontal scroll');
    } finally {
      await page.close();
    }
  });
}

test('timeline header stays pinned in dark mode, after filter changes and resizing', async () => {
  const page = await openTimeline({ width: 1280, height: 800 }, 'dark');
  try {
    await page.click('[data-filter="sport"]');
    await page.waitForFunction(() => document.querySelectorAll('.timeline-row').length <= 3);
    await assertPinned(page, 'few channels');
    await page.click('[data-filter="all"]');
    await page.waitForFunction(() => document.querySelectorAll('.timeline-row').length > 3);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.setViewportSize({ width: 600, height: 900 });
    await settle(page);
    await assertPinned(page, 'many channels after resize');
    await page.evaluate(() => document.getElementById('program').scrollBy(250, 0));
    await settle(page);
    await assertAligned(page, 'after resize');
  } finally {
    await page.close();
  }
});
