import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeWorker } from '../src/server/worker.mjs';

const page = '<meta name="csp-nonce" content="TEVE_STYLE_NONCE"><meta name="releaseops" content="TEVE_RELEASEOPS">';
const version = { commit: '1'.repeat(40), builtAt: '2026-12-24T12:00:00.000Z' };
const worker = makeWorker({ '/lab/react/': ['text/html; charset=utf-8', page] }, {}, () => {}, version);
const get = (path, env) => worker.fetch(new Request('https://teve.example' + path), env);

test('the version endpoint names the commit in production and is never cached', async () => {
  const response = await get('/api/version');
  assert.deepEqual(await response.json(), version);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('the page only receives the origin of ReleaseOps', async () => {
  const releaseOps = async env => /name="releaseops" content="(.*?)">/.exec(await (await get('/lab/react/', env)).text())[1];
  assert.equal(await releaseOps(undefined), '');
  assert.equal(await releaseOps({ RELEASEOPS_URL: 'https://releaseops.example.workers.dev/' }), 'https://releaseops.example.workers.dev');
  assert.equal(await releaseOps({ RELEASEOPS_URL: 'http://localhost:8787' }), 'http://localhost:8787');
  assert.equal(await releaseOps({ RELEASEOPS_URL: 'javascript:alert(1)' }), '');
  assert.equal(await releaseOps({ RELEASEOPS_URL: 'https://a.example"><script>' }), 'https://a.example');
});

test('the release status is passed on without caching', async context => {
  const status = { project: 'tonitone/TeVe', releases: [] };
  const request = context.mock.method(globalThis, 'fetch', async () => Response.json(status, { headers: { 'Set-Cookie': 'a=b' } }));
  const response = await get('/api/release-status', { RELEASEOPS_URL: 'https://releaseops.example/' });
  assert.equal(request.mock.calls[0].arguments[0], 'https://releaseops.example/api/status');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), status);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('Set-Cookie'), null);
});

test('a missing or broken ReleaseOps is reported as such', async context => {
  const request = context.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  context.mock.method(console, 'error', () => {});
  assert.equal((await get('/api/release-status', {})).status, 404);
  assert.equal(request.mock.callCount(), 0);
  const env = { RELEASEOPS_URL: 'https://releaseops.example' };
  assert.equal((await get('/api/release-status', env)).status, 502);
  request.mock.mockImplementation(async () => new Response('<h1>Error</h1>', { status: 500 }));
  assert.equal((await get('/api/release-status', env)).status, 502);
  request.mock.mockImplementation(async () => new Response('<h1>Login</h1>'));
  assert.equal((await get('/api/release-status', env)).status, 502);
});


test('credits use the exact title identifier, deduplicate names, and cache successes', async () => {
  const role = (property, name) => ({ role: { value: 'http://www.wikidata.org/prop/direct/' + property }, personLabel: { value: name } });
  let calls = 0;
  const env = { FETCH_CREDITS: async url => {
    calls++;
    assert.equal(new URL(url).hostname, 'query.wikidata.org');
    assert.match(new URL(url).searchParams.get('query'), /wdt:P345 "tt0133093"/);
    return Response.json({ results: { bindings: [
      role('P161', 'Person A'), role('P161', 'Person A'), role('P161', 'Q123'), role('P57', 'Person B'),
    ] } });
  } };
  assert.equal((await get('/api/credits?imdb=invalid', env)).status, 400);
  const response = await get('/api/credits?imdb=tt0133093', env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { actors: ['Person A'], directors: ['Person B'] });
  assert.equal((await get('/api/credits?imdb=tt0133093', env)).status, 200);
  assert.equal(calls, 1);
});

test('unavailable supplemental credits never break the guide', async context => {
  context.mock.method(console, 'error', () => {});
  const env = { FETCH_CREDITS: async () => new Response(null, { status: 503 }) };
  const response = await get('/api/credits?imdb=tt9876543', env);
  assert.equal(response.status, 502);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
