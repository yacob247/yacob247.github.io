// Cloudflare Worker: "clean lens" proxy. Fetches the HTML of a page, strips its CSP, injects a protective script
// FIRST in <head>, and routes in-page links back through itself. Subresources (images/CSS/JS) load straight from
// the original site's CDN, so only HTML passes through the Worker (cheap on the free tier).
const NAME = "__NAME__";
const INJECT = __INJECT__;

const BLOCKED_HOST = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\..*|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*|\[?::1\]?)$/i;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function landing(origin) {
  const bm = `javascript:location.href='${origin}/?u='+encodeURIComponent(location.href)`;
  return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>${NAME}</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:560px;margin:10vh auto;padding:0 16px}
input{width:100%;padding:10px;font:inherit;box-sizing:border-box}button{padding:10px 16px;font:inherit;margin-top:8px}code{word-break:break-all}</style>
<h1>${NAME}</h1><p>Open any article/page through this lens.</p>
<form action="/" method=get><input name=u placeholder="https://example.com/article" required autofocus><button>Open</button></form>
<p>Bookmarklet (drag to your bookmarks bar): <a href="${esc(bm)}">Open in ${NAME}</a></p>`,
    { headers: { 'content-type': 'text/html;charset=utf-8' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/inject.js')
      return new Response(INJECT, { headers: { 'content-type': 'application/javascript', 'cache-control': 'public,max-age=3600', 'access-control-allow-origin': '*' } });

    // Optional access key (set ACCESS_KEY in Worker variables) so strangers can't burn your free quota
    if (env.ACCESS_KEY) {
      const ck = /(?:^|;\s*)pk=([^;]+)/.exec(req.headers.get('cookie') || '');
      if (url.searchParams.get('key') === env.ACCESS_KEY) {
        url.searchParams.delete('key');
        return new Response(null, { status: 302, headers: { location: url.pathname + url.search, 'set-cookie': `pk=${env.ACCESS_KEY}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000` } });
      }
      if (!ck || decodeURIComponent(ck[1]) !== env.ACCESS_KEY) return new Response('Access key required: add ?key=YOUR_KEY once.', { status: 401 });
    }

    let target = url.searchParams.get('u');
    if (!target) return landing(url.origin);
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
    let t; try { t = new URL(target); } catch { return new Response('Bad URL', { status: 400 }); }
    if (!/^https?:$/.test(t.protocol) || BLOCKED_HOST.test(t.hostname) || t.hostname === url.hostname) return new Response('Blocked target', { status: 400 });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('GET only', { status: 405 });

    const up = await fetch(t.href, {
      headers: { 'user-agent': req.headers.get('user-agent') || 'Mozilla/5.0', accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': req.headers.get('accept-language') || 'en' },
      redirect: 'manual',
    });
    const loc = up.headers.get('location');
    if (up.status >= 300 && up.status < 400 && loc)
      return Response.redirect(`${url.origin}/?u=${encodeURIComponent(new URL(loc, t).href)}`, 302);
    const ct = up.headers.get('content-type') || '';
    if (!/text\/html|application\/xhtml/i.test(ct)) return Response.redirect(t.href, 302); // not a page: let the browser go direct

    let cfg = '{}';
    try { cfg = JSON.stringify(JSON.parse(env.CFG || '{}')).replace(/</g, '\\u003c'); } catch {}
    const inject = `<base href="${esc(up.url || t.href)}"><script>window.__CFG=${cfg}</script><script src="${url.origin}/inject.js"></script>`;
    let injected = false;
    const rw = new HTMLRewriter()
      .on('head', { element(el) { injected = true; el.prepend(inject, { html: true }); } })
      .on('body', { element(el) { if (!injected) { injected = true; el.prepend(inject, { html: true }); } } })
      .on('a[href]', { element(el) {
        const h = el.getAttribute('href');
        if (!h || h.startsWith('#') || /^(mailto|tel|sms|javascript):/i.test(h)) return;
        try { const abs = new URL(h, up.url || t.href); if (/^https?:$/.test(abs.protocol)) el.setAttribute('href', `${url.origin}/?u=${encodeURIComponent(abs.href)}`); } catch {}
      } })
      .on('meta[http-equiv]', { element(el) { if (/refresh|content-security-policy/i.test(el.getAttribute('http-equiv'))) el.remove(); } });

    const h = new Headers();
    h.set('content-type', ct);
    h.set('cache-control', 'no-store');
    h.set('x-proxied-by', NAME);
    h.set('referrer-policy', 'no-referrer');
    return rw.transform(new Response(up.body, { status: up.status, headers: h }));
  },
};
