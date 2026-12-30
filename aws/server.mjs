/* AWS(EC2)에서 도는 서버. Cloudflare Worker 용 코드(worker/index.js)를 그대로 불러 쓴다.
   - 화면 파일: 이 저장소의 *.html, css/, js/, img/, robots.txt 만 내보낸다 (그 밖의 파일은 404)
   - 접속 주소(IP): Cloudflare 를 거쳐 들어올 때만 cf-connecting-ip 를 믿는다 (TRUST_CF=1, 보안 그룹으로 Cloudflare 주소만 열어 둘 것)
   - 보관 기간이 지난 기록 지우기: 하루 한 번 */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
globalThis.crypto ??= crypto.webcrypto;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8' };
const SEC = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'strict-transport-security': 'max-age=31536000',
  // 이 사이트의 스크립트만 실행 (화면에 끼어든 스크립트는 브라우저가 막는다). 엑셀 내려받기용 스크립트와 글꼴만 바깥 주소 허용
  'content-security-policy': "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; font-src 'self' data: https://cdn.jsdelivr.net; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" };
const HIDDEN = /^\/(admin|super)(\.html)?$/;   // 검색에 안 나오고 저장도 안 되게 (_headers 와 같은 규칙)

/* 주소 → 내보낼 파일. 허용한 곳의 파일만, 위쪽 폴더로 빠져나가지 못하게 */
function fileFor(pathname) {
  let p; try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.includes('\0') || p.includes('\\') || p.split('/').some((s) => s === '..' || s.startsWith('.'))) return null;
  if (p === '/') p = '/index.html';
  const top = /^\/[^/]+$/.test(p);
  if (top && !path.extname(p)) p += '.html';                                   // /admin → admin.html
  const ok = top ? (/^\/[a-z0-9-]+\.html$/.test(p) && !['/quick-options.html'].includes(p)) || p === '/robots.txt' || p === '/favicon.ico' || p === '/sw.js' || p === '/manifest.webmanifest' : /^\/(css|js|img|pwa)\/[A-Za-z0-9._/-]+$/.test(p);
  if (!ok || !TYPES[path.extname(p)]) return null;
  const f = path.join(root, p);
  return f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}
const assets = { fetch: async (req) => {
  const url = new URL(req.url), f = fileFor(url.pathname);
  if (!f) return new Response('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>없는 페이지</title><body style="font-family:sans-serif;text-align:center;padding:18vh 20px;color:#333"><h1 style="font-size:20px">없는 페이지입니다</h1><p><a href="/">처음으로</a></p>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  const buf = fs.readFileSync(f), etag = '"' + crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20) + '"';
  const h = { 'content-type': TYPES[path.extname(f)], etag, 'cache-control': 'public, max-age=0, must-revalidate' };
  if (req.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: h });
  return new Response(buf, { headers: h });
} };

/* opts: { db(D1 모양), port, host, hostHeader(시험용: 이 머리글의 값을 접속 주소로 씀), trustCf, setupUntil, secureCookie } */
export async function start(opts) {
  const worker = (await import('../worker/index.js')).default;
  const env = { DB: opts.db, ASSETS: assets, SUPER_SETUP_UNTIL: opts.setupUntil || '', ...(opts.env || {}) };
  const server = http.createServer(async (q, s) => {
    try {
      if (q.url === '/healthz') { await opts.db.prepare('SELECT 1 ok').first(); s.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return s.end('ok'); }
      const chunks = []; let size = 0;
      for await (const c of q) { size += c.length; if (size > 1200000) { s.writeHead(413, { 'content-type': 'application/json; charset=utf-8' }); return s.end('{"error":"내용이 너무 깁니다."}'); } chunks.push(c); }
      const host = (opts.hostHeader && q.headers[opts.hostHeader]) || q.headers.host || 'localhost';
      const proto = opts.hostHeader && !q.headers[opts.hostHeader] ? 'http' : 'https';   // 앞단(Cloudflare·nginx)이 HTTPS 를 맡는다
      const headers = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v != null && !k.startsWith(':')) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      if (!opts.trustCf) headers.set('cf-connecting-ip', (q.socket.remoteAddress || '').replace(/^::ffff:/, ''));
      const res = await worker.fetch(new Request(proto + '://' + host + q.url, { method: q.method, headers, body: chunks.length && !['GET', 'HEAD'].includes(q.method) ? Buffer.concat(chunks) : undefined }), env);
      const h = { ...SEC, ...Object.fromEntries(res.headers) };
      if (HIDDEN.test(new URL(q.url, 'http://x').pathname)) { h['cache-control'] = 'no-store'; h['x-robots-tag'] = 'noindex'; }
      if (h['set-cookie'] && opts.secureCookie === false) h['set-cookie'] = h['set-cookie'].replace(' Secure;', '');   // 로컬 시험(http)에서만
      s.writeHead(res.status, h); s.end(q.method === 'HEAD' ? undefined : Buffer.from(await res.arrayBuffer()));
    } catch (e) {
      console.error(new Date().toISOString(), q.method, q.url, e);
      if (!s.headersSent) s.writeHead(500, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      s.end('{"error":"서버에 문제가 생겼습니다. 잠시 뒤 다시 시도해 주십시오."}');
    }
  });
  const purge = () => worker.scheduled({}, env, { waitUntil: (p) => p.catch((e) => console.error('purge', e)) });
  const timer = setInterval(purge, 86400000); timer.unref();
  await new Promise((r) => server.listen(opts.port, opts.host || '127.0.0.1', r));
  return { server, purge, close: () => { clearInterval(timer); return new Promise((r) => server.close(r)); } };
}
