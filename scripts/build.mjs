import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readCommit } from './version.mjs';

const web = new URL('../src/web/', import.meta.url);
const dist = new URL('../dist/', import.meta.url);
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const assets = {};
for (const filename of (await readdir(web)).sort()) {
  const extension = extname(filename);
  if (!Object.hasOwn(mimeTypes, extension)) continue;
  const content = await readFile(new URL(filename, web), extension === '.png' ? 'base64' : 'utf8');
  assets['/' + filename] = [mimeTypes[extension], content];
}

for (const [frontend, route] of [['react', '/lab/react/']]) {
  const directory = new URL(`../src/lab/${frontend}/`, import.meta.url);
  const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(directory),
    entryPoints: { app: 'app.jsx' },
    outdir: 'out',
    write: false,
    bundle: true,
    minify: true,
    format: 'esm',
    jsx: 'automatic',
    legalComments: 'eof',
    target: 'safari17',
    entryNames: '[name]-[hash]',
  });
  let page = await readFile(new URL('index.html', directory), 'utf8');
  const tw = execFileSync(process.execPath, [
    fileURLToPath(new URL('../node_modules/@tailwindcss/cli/dist/index.mjs', import.meta.url)),
    '-i', fileURLToPath(new URL('shadcn.css', directory)), '--minify',
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const twName = route + 'shadcn-' + createHash('sha256').update(tw).digest('hex').slice(0, 12) + '.css';
  assets[twName] = [mimeTypes['.css'], tw];
  page = page.replace(route + 'shadcn.css', twName);
  for (const file of outputFiles) {
    const name = route + file.path.split('/').pop();
    const extension = extname(name);
    assets[name] = [mimeTypes[extension], file.text];
    page = page.replace(`${route}app${extension}`, name);
  }
  assets[route] = [mimeTypes['.html'], page];
}

async function loadImdbIndex() {
  try {
    return JSON.parse(await readFile(new URL('../data/imdb-index.json', import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { ids: {}, titles: {}, episodes: {} };
    throw error;
  }
}

// The hosting entry point is a single module with embedded assets and data.
const [guide, worker, index, lineup, programmeFilters] = await Promise.all([
  readFile(new URL('../src/server/guide.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../src/server/worker.mjs', import.meta.url), 'utf8'),
  loadImdbIndex(),
  readFile(new URL('../src/server/channels.json', import.meta.url), 'utf8'),
  readFile(new URL('../src/web/programme-filters.js', import.meta.url), 'utf8'),
]);
const version = { commit: readCommit(new URL('..', import.meta.url)), builtAt: new Date().toISOString() };
const entry = [
  `const lineup = ${JSON.stringify(JSON.parse(lineup))};`,
  programmeFilters,
  guide.replace("import lineup from './channels.json' with { type: 'json' };", '').replace("import { classifySport } from '../web/programme-filters.js';", ''),
  worker,
  `export default makeWorker(${JSON.stringify(assets)}, ${JSON.stringify(index)}, downloadGuide, ${JSON.stringify(version)});\n`,
].join('\n');

await Promise.all([
  mkdir(new URL('server/', dist), { recursive: true }),
  mkdir(new URL('.openai/', dist), { recursive: true }),
]);
await Promise.all([
  writeFile(new URL('server/index.js', dist), entry),
  copyFile(new URL('../.openai/hosting.json', import.meta.url), new URL('.openai/hosting.json', dist)),
]);
