// Browser tests for the release status dialog. Run with `npm run test:browser`.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const port = 3700 + Math.floor(Math.random() * 300);
const base = `http://localhost:${port}/`;
const releaseOps = 'https://releaseops.example';
let server;
let browser;

before(async () => {
  server = spawn(process.execPath, ['scripts/dev.mjs'], { env: { ...process.env, PORT: String(port), RELEASEOPS_URL: releaseOps + '/' }, stdio: 'ignore' });
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(base + 'api/version')).ok) break;
    } catch { /* The server is still starting. */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  browser = await chromium.launch(process.env.TEVE_CHROMIUM ? { executablePath: process.env.TEVE_CHROMIUM } : {});
});

after(async () => {
  await browser?.close();
  server?.kill();
});

const generated = Date.parse('2026-12-24T12:00:00Z');
const ago = minutes => new Date(generated - minutes * 60_000).toISOString();
const sha = digit => digit.repeat(40);
const github = path => 'https://github.com/tonitone/TeVe/' + path;

// The latest release is number 2. Production serves number 1 unless a test says otherwise.
function status(release = {}, production = {}) {
  const describe = (digit, overrides) => ({
    commit: sha(digit), commitUrl: github('commit/' + sha(digit)), title: `feat(flow): Release ${digit}`,
    pullRequest: { number: 100 + Number(digit), url: github(`pull/10${digit}`) },
    status: 'succeeded', reason: null, error: null, mergedAt: ago(5), ...overrides,
  });
  const commit = production.commit === undefined ? sha('1') : production.commit;
  return {
    generatedAt: ago(0),
    production: { commit, commitUrl: commit && github('commit/' + commit), health: 'healthy', checkedAt: ago(1), stale: false, error: null, ...production },
    releases: [describe('2', { status: 'deploying', ...release }), describe('1')],
  };
}

async function open(body, { preferences = {}, start = true, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, ...options });
  const api = { body, code: 200, requests: 0 };
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => /Content Security Policy/.test(message.text()) && problems.push(message.text()));
  await page.clock.install();
  await page.route('**/api/guide', route => route.fulfill({ json: { updated: generated, channels: [] } }));
  await page.route('**/api/release-status', route => { api.requests += 1; return route.fulfill({ status: api.code, json: api.body }); });
  await page.addInitScript(value => localStorage.setItem('TeVe-preferences-v1', value), JSON.stringify(preferences));
  await page.goto(base + 'lab/react/?theme=ux-01');
  const trigger = page.getByRole('button', { name: 'Release-Status', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Release-Status' });
  if (start) {
    await trigger.click();
    await dialog.getByRole('heading', { name: 'Produktion' }).waitFor();
  }
  return { page, api, problems, trigger, dialog };
}
const text = locator => locator.innerText().then(value => value.replace(/\s+/g, ' ').trim());
const animationsDone = page => page.evaluate(() => Promise.all(document.getAnimations()
  .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
  .map(animation => animation.finished.catch(() => {}))));

// Answers to polling arrive asynchronously, so an assertion is repeated until it holds.
async function assertEventually(check) {
  for (let tries = 1; ; tries++) {
    try { return await check(); } catch (error) { if (tries === 60) throw error; }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

test('the dialog shows the latest release and production, and loads nothing before it opens', async () => {
  const { page, api, problems, trigger, dialog } = await open(status(), { start: false });
  await page.getByRole('main').waitFor();
  assert.equal(api.requests, 0);
  await trigger.click();
  const release = dialog.getByRole('region', { name: 'Letztes Release' });
  assert.equal(await text(release), 'Letztes Release Wird veröffentlicht feat(flow): Release 2 Der Rollout veröffentlicht diese Version. #102 · 2222222 · gemergt vor 5 Minuten');
  const production = dialog.getByRole('region', { name: 'Produktion' });
  assert.equal(await text(production), 'Produktion In Ordnung feat(flow): Release 1 1111111 · 1 Release zurück · geprüft vor 1 Minute');
  for (const [name, href] of [['#102', github('pull/102')], ['2222222', github('commit/' + sha('2'))], ['1111111', github('commit/' + sha('1'))], ['Alle Releases (neuer Tab)', releaseOps]]) {
    assert.equal(await dialog.getByRole('link', { name }).getAttribute('href'), href);
  }
  assert.deepEqual(problems, []);
  await page.close();
});

test('the dialog explains every outcome in words', async () => {
  const { page, api, dialog } = await open(status());
  for (const [release, production, expected] of [
    [{ status: 'queued' }, {}, /Wartet auf Rollout .* Der Beginn des Rollouts wurde noch nicht gemeldet\./],
    [{ status: 'building' }, {}, /Wird gebaut .* Der Rollout baut diese Version\./],
    [{ status: 'verifying' }, { commit: sha('2') }, /Wird geprüft .* ob die Produktion diesen Commit ausliefert/],
    [{ status: 'succeeded' }, { commit: sha('2') }, /Live .* hat die Prüfung bestanden\. .* neuester Stand/],
    [{ status: 'succeeded' }, {}, /Erfolgreich .* hat diesen Commit ausgeliefert .* 1 Release zurück/],
    [{ status: 'failed', reason: 'reported', error: 'npm run build exited with 1' }, {}, /Fehlgeschlagen .* einen Fehler gemeldet\. npm run build exited with 1/],
    [{ status: 'failed', reason: 'mismatch' }, {}, /Fehlgeschlagen .* liefert aber noch einen anderen Commit aus\./],
    [{ status: 'failed', reason: 'unhealthy', error: '/api/guide returned 503' }, { commit: sha('2'), health: 'unhealthy' }, /eine Prüfung schlägt aber fehl\. \/api\/guide returned 503 .* Gestört/],
    [{ status: 'unknown', reason: 'no_signal' }, { commit: sha('9') }, /Unbekannt .* kein Rollout gemeldet\. .* Unbekannte Version 9999999 · nicht unter den letzten Releases/],
    [{ status: 'unknown', reason: 'silent' }, { commit: null, health: 'unknown', stale: true, error: '/api/version returned 404' }, /meldet sich aber nicht mehr\. .* Zustand unbekannt Version unbekannt \/api\/version returned 404 .* Veraltet: Die letzte Prüfung ist überfällig\./],
    [{ status: 'something-new' }, { health: 'something-new' }, /Unbekannt .* nicht bekannt\. .* Zustand unbekannt/],
  ]) {
    api.body = status(release, production);
    await page.clock.runFor(15_000);
    await assertEventually(async () => assert.match(await text(dialog), expected));
  }
  await page.close();
});

test('the dialog keeps the last status when ReleaseOps cannot be reached', async () => {
  const { page, api, dialog, trigger } = await open(status());
  api.code = 502;
  await page.clock.runFor(15_000);
  assert.match(await text(dialog.getByRole('alert')), /^Der Release-Status ist gerade nicht erreichbar\. Stand von 13:00 Uhr, möglicherweise veraltet\.$/);
  assert.match(await text(dialog), /Wird veröffentlicht/);
  api.code = 200;
  await page.clock.runFor(15_000);
  await dialog.getByRole('alert').waitFor({ state: 'detached' });

  // Without any data the rest of the page still works.
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  const before = api.requests;
  await page.clock.runFor(60_000);
  assert.equal(api.requests, before, 'a closed dialog does not poll');
  api.body = { unexpected: true };
  await page.reload();
  await trigger.click();
  assert.equal(await text(dialog.getByRole('alert')), 'Der Release-Status ist gerade nicht erreichbar.');
  await page.close();
});

test('text from GitHub and the rollout is never interpreted', async () => {
  const attack = '<img src=x onerror="document.title=1">';
  const { page, problems, dialog } = await open(status({ title: attack, error: attack, status: 'failed', commitUrl: 'javascript:alert(1)', pullRequest: { number: 102, url: 'http://github.example' } }));
  assert.equal(await dialog.locator('img').count(), 0);
  assert.equal(await dialog.getByText(attack).count(), 2);
  assert.deepEqual(await dialog.getByRole('link').evaluateAll(links => links.map(link => link.protocol)), ['https:', 'https:']);
  assert.deepEqual(problems, []);
  await page.close();
});

test('the dialog works by keyboard and returns the focus', async () => {
  const { page, api, trigger, dialog } = await open(status(), { start: false });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await dialog.getByRole('heading', { name: 'Produktion' }).waitFor();
  assert.ok(await dialog.evaluate(element => element === document.activeElement), 'the dialog takes the focus');
  assert.equal(await text(dialog.getByRole('status')), 'Letztes Release: Wird veröffentlicht. Produktion: In Ordnung.');

  const visited = [];
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => document.activeElement.closest('[role="dialog"]') && document.activeElement.textContent));
  }
  assert.deepEqual(visited, ['#102', '2222222', '1111111', 'Alle Releases(neuer Tab)', 'Schließen', '#102'], 'Tab stays inside');

  // An update keeps the focus and is announced.
  api.body = status({ status: 'succeeded' }, { commit: sha('2') });
  await page.clock.runFor(15_000);
  await assertEventually(async () => assert.equal(await text(dialog.getByRole('status')), 'Letztes Release: Live. Produktion: In Ordnung.'));
  assert.equal(await page.evaluate(() => document.activeElement.textContent), '#102');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.ok(await trigger.evaluate(element => element === document.activeElement), 'the focus returns to the button');
  await page.close();
});

test('the dialog fits at 200 percent text size in every colour mode and orientation', async () => {
  const body = status({ status: 'failed', reason: 'reported', error: 'npm run build exited with 1\n' + 'x'.repeat(300) }, { stale: true });
  await Promise.all([
    ['light', 'standard', 1024, 768], ['dark', 'standard', 768, 1024], ['light', 'high', 768, 1024], ['dark', 'max', 1024, 768],
  ].map(async ([mode, contrastLevel, width, height]) => {
    const { page, dialog } = await open(body, { viewport: { width, height }, preferences: { mode, accessibility: { textSize: 200, contrastLevel } } });
    await animationsDone(page);
    const box = await dialog.boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${mode} ${width}: ${JSON.stringify(box)}`);
    assert.ok(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth), 'no horizontal scrolling');
    const link = dialog.getByRole('link', { name: /^Alle Releases/ });
    await link.scrollIntoViewIfNeeded();
    const { y, height: linkHeight } = await link.boundingBox();
    assert.ok(y >= box.y && y + linkHeight <= box.y + box.height, 'the last element can be reached');
    await page.close();
  }));
});

test('the button is only there on desktops and with a configured ReleaseOps', async () => {
  const buttonCount = async (options, configured = true) => {
    const page = await browser.newPage(options);
    if (!configured) {
      await page.route('**/lab/react/?theme=ux-01', async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace(releaseOps, '') });
      });
    }
    await page.goto(base + 'lab/react/?theme=ux-01');
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).waitFor();
    const count = await page.getByRole('button', { name: 'Release-Status', exact: true }).count();
    await page.close();
    return count;
  };
  assert.equal(await buttonCount({ viewport: { width: 1280, height: 860 } }), 1);
  assert.equal(await buttonCount({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true }), 0, 'not on an iPad');
  assert.equal(await buttonCount({ viewport: { width: 1280, height: 860 } }, false), 0);
});
