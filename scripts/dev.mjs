import { createServer } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
const result = spawnSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
const { default: worker } = await import('../dist/server/index.js');
const env = {
  RELEASEOPS_URL: process.env.RELEASEOPS_URL,
  ...(process.env.TEVE_FEED_FILE && {
    FETCH_GUIDE: () => new Response(Readable.toWeb(createReadStream(process.env.TEVE_FEED_FILE))),
  }),
};
const port = process.env.PORT || 3000;
createServer(async (req, res) => {
  try {
    const output = await worker.fetch(new Request('http://localhost:' + port + req.url, { method: req.method }), env);
    res.writeHead(output.status, Object.fromEntries(output.headers));
    if (output.body) await pipeline(Readable.fromWeb(output.body), res);
    else res.end();
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, '0.0.0.0');
