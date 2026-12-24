import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeWorker } from '../src/server/worker.mjs';

const version = { commit: '1'.repeat(40), builtAt: '2026-12-24T12:00:00.000Z' };
const worker = makeWorker({}, {}, () => {}, version);
const get = (path, env) => worker.fetch(new Request('https://teve.example' + path), env);

test('the version endpoint names the commit in production and is never cached', async () => {
  const response = await get('/api/version');
  assert.deepEqual(await response.json(), version);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
