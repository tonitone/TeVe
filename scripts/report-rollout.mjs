// Tells ReleaseOps how far a rollout has come. For the automation that builds and publishes TeVe:
//   node scripts/report-rollout.mjs building
//   node scripts/report-rollout.mjs deploying
//   node scripts/report-rollout.mjs deployed
//   node scripts/report-rollout.mjs failed "npm run build exited with 1"
// A missing report must never stop a rollout, so problems are only printed.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';

const { RELEASEOPS_URL } = process.env;
const token = process.env.RELEASEOPS_TOKEN?.trim();
const [stage, error] = process.argv.slice(2);
const at = new Date().toISOString();
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trim();

// "building" starts a new attempt. Later stages run in other processes and find its ID next to the Git data.
function attemptId() {
  const file = git('rev-parse', '--git-path', 'releaseops-attempt');
  if (stage !== 'building' && existsSync(file)) return readFileSync(file, 'utf8');
  writeFileSync(file, at);
  return at;
}

async function send(report) {
  const response = await fetch(new URL('/api/events', RELEASEOPS_URL), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${await response.text()}`);
}

try {
  if (!RELEASEOPS_URL || !token) throw new Error('RELEASEOPS_URL und RELEASEOPS_TOKEN sind nicht gesetzt.');
  // Node quotes an invalid header in its error message, and the token must not end up in a log.
  if (!/^[\x21-\x7e]+$/.test(token)) throw new Error('RELEASEOPS_TOKEN enthält ungültige Zeichen, zum Beispiel einen Zeilenumbruch.');
  // Cloud environments send HTTPS through a proxy, which Node only uses on request.
  http.setGlobalProxyFromEnv?.();
  const report = { commit: git('rev-parse', 'HEAD'), attempt: attemptId(), stage, at, error };
  // ReleaseOps ignores duplicates, so a repeated report is harmless.
  for (const pause of [1000, 3000, null]) {
    try { await send(report); break; } catch (problem) { if (pause === null) throw problem; }
    await wait(pause);
  }
  console.log(`ReleaseOps: ${stage} für ${report.commit.slice(0, 7)} gemeldet`);
} catch ({ message, cause }) {
  // fetch() only says "fetch failed". The reason, such as an untrusted certificate, is in the cause.
  const reason = cause ? `${message}: ${cause.code ?? cause.message}` : message;
  console.warn(`ReleaseOps: ${stage} nicht gemeldet, der Rollout läuft weiter. ${reason}`);
}
