import { execFileSync } from 'node:child_process';

// Everything a build takes from the repository. The IMDb index is generated locally and never committed.
const inputs = ['src', 'scripts/build.mjs', 'package.json', 'package-lock.json'];

// The commit that a build of this directory represents, or null if Git cannot vouch for it.
// ReleaseOps compares it with `main`, so a wrong commit would be worse than none.
export function readCommit(directory) {
  const git = (...args) => execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: 'pipe' }).trimEnd();
  try {
    const [commit, parent] = git('rev-parse', 'HEAD', '--show-prefix').split('\n');
    if (parent) throw new Error('TeVe liegt in einem anderen Repository');
    const changes = git('status', '--porcelain', '--', ...inputs);
    if (changes) throw new Error('geänderte Dateien: ' + changes.split('\n').map(line => line.slice(3)).join(', '));
    return commit;
  } catch (error) {
    console.warn('Build ohne Commit: ' + error.message);
    return null;
  }
}
