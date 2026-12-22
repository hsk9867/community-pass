/* 로컬 시험용: 메모리 DB 로 worker 를 실행한다 (node test/server.mjs [포트]) */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto'; globalThis.crypto ??= webcrypto;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new DatabaseSync(':memory:'); for (const f of ['0001_init.sql', '0002_sites.sql']) db.exec(fs.readFileSync(root + '/migrations/' + f, 'utf8'));
const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => { db.prepare(sql).run(...a); return {}; } });
const env = { DB: { prepare: (s) => st(s), batch: async (l) => { for (const x of l) await x.run(); } }, ADMIN_PASSWORD: 'local-test-1234', SUPER_SETUP_UNTIL: process.env.SETUP_UNTIL || '2000-01-01T00:00:00Z', ...(process.env.NO_SUPER ? {} : { SUPER_PASSWORD: 'super-test-1234' }), ASSETS: { fetch: async (r) => { let p = decodeURIComponent(new URL(r.url).pathname); if (p === '/') p = '/index.html'; const f = root + p; return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',  '.jpg': 'image/jpeg' }[path.extname(f)] || 'text/plain' } }) : new Response('404', { status: 404 }); } } };
const w = (await import('../worker/index.js')).default;
const port = +process.argv[2] || 8799;
http.createServer(async (q, s) => {
  const chunks = []; for await (const c of q) chunks.push(c);
  const r = await w.fetch(new Request((q.headers['x-site-host'] ? 'https://' + q.headers['x-site-host'] : 'http://localhost:' + port) + q.url, { method: q.method, headers: q.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env);
  const h = Object.fromEntries(r.headers); if (h['set-cookie']) h['set-cookie'] = h['set-cookie'].replace(' Secure;', ''); s.writeHead(r.status, h); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));
