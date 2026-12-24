import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readCommit } from '../scripts/version.mjs';

function checkout(context) {
  const directory = mkdtempSync(join(tmpdir(), 'teve-version-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: directory, encoding: 'utf8', stdio: 'pipe' }).trim();
  const write = (name, text) => { mkdirSync(join(directory, name, '..'), { recursive: true }); writeFileSync(join(directory, name), text); };
  return { directory, git, write };
}

test('a build only names its commit if nothing in it differs from that commit', context => {
  const warnings = context.mock.method(console, 'warn', () => {});
  const { directory, git, write } = checkout(context);
  git('init', '--quiet');
  write('.gitignore', '/data/imdb-index.json\n');
  write('src/web/app.js', 'original');
  git('add', '.');
  git('commit', '--quiet', '--message', 'test');
  const commit = git('rev-parse', 'HEAD');
  assert.equal(readCommit(directory), commit);

  write('data/imdb-index.json', '{}');
  write('README.md', 'not part of the build');
  assert.equal(readCommit(directory), commit);
  assert.equal(warnings.mock.callCount(), 0);

  // The build bundles every file in src/web, also one that Git does not know yet.
  write('src/web/new.js', 'added');
  assert.equal(readCommit(directory), null);
  rmSync(join(directory, 'src/web/new.js'));
  write('src/web/app.js', 'changed');
  assert.equal(readCommit(directory), null);
  assert.match(warnings.mock.calls.at(-1).arguments[0], /geänderte Dateien: src\/web\/app\.js/);
});

test('a copy without its own repository has no commit', context => {
  context.mock.method(console, 'warn', () => {});
  const { directory, git, write } = checkout(context);
  write('teve/src/app.js', 'copy');
  assert.equal(readCommit(join(directory, 'teve')), null);

  // The commit of a surrounding repository says nothing about TeVe.
  git('init', '--quiet');
  git('add', '.');
  git('commit', '--quiet', '--message', 'test');
  assert.equal(readCommit(join(directory, 'teve')), null);
});
