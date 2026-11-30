const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};
export function makeWorker(assets, index, downloadGuide) {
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
      if (path === '/api/guide') return guideResponse(env);
      const asset = assets[path === '/' ? '/index.html' : path];
      if (!Object.hasOwn(assets, path === '/' ? '/index.html' : path) || !asset) {
        return new Response('Seite nicht gefunden', { status: 404, headers });
      }
      const [type, content] = asset;
      const body = type === 'image/png' ? Uint8Array.from(atob(content), char => char.charCodeAt(0)) : content;
      return new Response(request.method === 'HEAD' ? null : body, {
        headers: { ...headers, 'Content-Type': type, 'Cache-Control': 'no-cache' },
      });
    },
  };
}
