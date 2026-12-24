const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};
// Only a plain origin gets into the page, so the setting cannot inject markup.
const releaseOpsOrigin = env => /^https?:\/\/[\w.-]+(?::\d+)?/.exec(env?.RELEASEOPS_URL ?? '')?.[0] ?? '';

// Passes on the public release status, so that the page needs no access to another origin.
async function releaseStatusResponse(origin) {
  const respond = (body, status) => Response.json(body, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
  if (!origin) return respond({ error: 'ReleaseOps ist nicht eingerichtet.' }, 404);
  try {
    const response = await fetch(origin + '/api/status', { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return respond(await response.json(), 200);
  } catch (error) {
    console.error('ReleaseOps:', error.message);
    return respond({ error: 'ReleaseOps ist gerade nicht erreichbar.' }, 502);
  }
}

export function makeWorker(assets, index, downloadGuide, version) {
  let lastGuide;

  async function guideResponse(env) {
    const now = Date.now();
    if (lastGuide && now - lastGuide.updated < 15 * 60000) {
      return Response.json(lastGuide, { headers: { ...headers, 'Cache-Control': 'private, max-age=60' } });
    }
    try {
      lastGuide = await downloadGuide(index, env?.FETCH_GUIDE || fetch, now);
      return Response.json(lastGuide, { headers: { ...headers, 'Cache-Control': 'private, max-age=60' } });
    } catch (error) {
      console.error('EPG:', error.message);
      if (lastGuide && now - lastGuide.updated < 3 * 3600000) {
        return Response.json({ ...lastGuide, stale: true }, { headers: { ...headers, 'Cache-Control': 'no-store' } });
      }
      return Response.json({ error: 'Der TV-Programmfeed ist gerade nicht erreichbar oder hat keine aktuellen Daten.' },
        { status: 503, headers: { ...headers, 'Cache-Control': 'no-store' } });
    }
  }

  return {
    async fetch(request, env) {
      if (!['GET', 'HEAD'].includes(request.method)) {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
      }
      const path = new URL(request.url).pathname;
      if (/^\/(?:abend|lab\/designs|raster|bootstrap|index\.html)\/?$/.test(path)) return Response.redirect(new URL('/', request.url), 302);
      if (path === '/api/guide') return guideResponse(env);
      if (path === '/api/version') return Response.json(version, { headers: { ...headers, 'Cache-Control': 'no-store' } });
      if (path === '/api/release-status') return releaseStatusResponse(releaseOpsOrigin(env));
      const assetPath = path === '/' ? '/start.html' : Object.hasOwn(assets, path + '/') ? path + '/' : path;
      if (!Object.hasOwn(assets, assetPath)) {
        return new Response('Seite nicht gefunden', { status: 404, headers });
      }
      const [type, content] = assets[assetPath];
      const responseHeaders = { ...headers, 'Content-Type': type, 'Cache-Control': 'no-cache' };
      let body = type === 'image/png' ? Uint8Array.from(atob(content), char => char.charCodeAt(0)) : content;
      if (assetPath === '/lab/react/') {
        // Radix uses this nonce for the style element that locks page scrolling behind dialogs.
        const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
        responseHeaders['Content-Security-Policy'] += `; style-src 'self' 'nonce-${nonce}'`;
        responseHeaders['Cache-Control'] = 'no-store';
        body = content.replace('TEVE_STYLE_NONCE', nonce).replace('TEVE_RELEASEOPS', releaseOpsOrigin(env));
      }
      return new Response(request.method === 'HEAD' ? null : body, {
        headers: responseHeaders,
      });
    },
  };
}
