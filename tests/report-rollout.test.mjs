import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/report-rollout.mjs', import.meta.url));
const token = 'test-token';
const received = [];
let answers = [];
let directory, server, commit;

before(async () => {
  directory = mkdtempSync(join(tmpdir(), 'teve-report-'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: directory, encoding: 'utf8' }).trim();
  git('init', '--quiet');
  git('commit', '--quiet', '--allow-empty', '--message', 'test');
  commit = git('rev-parse', 'HEAD');
  server = createServer(async (request, response) => {
    received.push({ path: request.url, authorization: request.headers.authorization, body: JSON.parse((await request.toArray()).join('')) });
    response.writeHead(answers.shift() ?? 201).end('{}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
});
after(() => { server.close(); rmSync(directory, { recursive: true, force: true }); });

async function report(args, env = {}) {
  received.length = 0;
  const child = spawn(process.execPath, [script, ...args], {
    cwd: directory, env: { PATH: process.env.PATH, RELEASEOPS_URL: `http://127.0.0.1:${server.address().port}`, RELEASEOPS_TOKEN: token, ...env },
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', text => { output += text; });
  const code = await new Promise(resolve => child.on('close', resolve));
  assert.equal(code, 0, 'a rollout must go on without reports');
  assert.equal(output.includes(token), false, 'the token must not be printed');
  return output;
}

test('all stages of a rollout share one attempt, and the next rollout starts a new one', async () => {
  await report(['building']);
  const [{ path, authorization, body }] = received;
  assert.deepEqual([path, authorization, body.commit, body.stage], ['/api/events', `Bearer ${token}`, commit, 'building']);
  assert.ok(Math.abs(Date.now() - Date.parse(body.at)) < 10_000);

  await report(['deploying']);
  assert.deepEqual([received[0].body.stage, received[0].body.attempt], ['deploying', body.attempt]);
  await report(['failed', 'npm run build exited with 1']);
  assert.deepEqual([received[0].body.error, received[0].body.attempt], ['npm run build exited with 1', body.attempt]);
  await report(['building']);
  assert.notEqual(received[0].body.attempt, body.attempt);
});

test('a failed report is repeated unchanged', async () => {
  answers = [503];
  assert.match(await report(['deployed']), /deployed für [0-9a-f]{7} gemeldet/);
  assert.equal(received.length, 2);
  assert.deepEqual(received[0].body, received[1].body);
});

test('an unusable token is not printed', async () => {
  const output = await report(['building'], { RELEASEOPS_TOKEN: 'secret\nremainder' });
  assert.match(output, /RELEASEOPS_TOKEN enthält ungültige Zeichen/);
  assert.doesNotMatch(output, /secret|remainder/);
  assert.equal(received.length, 0);
  await report(['building'], { RELEASEOPS_TOKEN: token + '\n' });
  assert.equal(received[0].authorization, `Bearer ${token}`, 'a copied line break at the end does no harm');
});

test('the warning names the reason if ReleaseOps cannot be reached', async () => {
  const closed = createServer();
  await new Promise(resolve => closed.listen(0, '127.0.0.1', resolve));
  const RELEASEOPS_URL = `http://127.0.0.1:${closed.address().port}`;
  await new Promise(resolve => closed.close(resolve));
  assert.match(await report(['building'], { RELEASEOPS_URL }), /nicht gemeldet, der Rollout läuft weiter\. fetch failed: ECONNREFUSED/);
});

test('a missing configuration only prints a warning', async () => {
  assert.match(await report(['building'], { RELEASEOPS_URL: '' }), /nicht gemeldet, der Rollout läuft weiter\. RELEASEOPS_URL/);
  assert.equal(received.length, 0);
});
