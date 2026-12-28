/* AWS 용 서버(aws/server.mjs)를 시험용 DB 로 띄운다 — 기존 점검(test/*.mjs)을 그대로 돌려 보기 위한 것.
   node test/aws-server.mjs [포트]            메모리 SQLite (Cloudflare D1 과 같은 문법)
   PG=1 node test/aws-server.mjs [포트]       메모리 PostgreSQL(PGlite) + aws/schema.sql + aws/db.mjs — RDS 와 같은 문법 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { start } from '../aws/server.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let db;
if (process.env.PG) {
  const { PGlite } = await import('@electric-sql/pglite'); const { d1 } = await import('../aws/db.mjs');
  const pg = new PGlite({ parsers: { 20: Number, 1700: Number } });   // aws/main.mjs 와 같은 숫자 변환
  await pg.exec(fs.readFileSync(root + '/aws/schema.sql', 'utf8'));
  const q = (s, a) => pg.query(s, a);
  db = d1({ query: q, connect: async () => ({ query: q, release() {} }) });
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const lite = new DatabaseSync(':memory:'); for (const f of ['0001_init.sql', '0002_sites.sql']) lite.exec(fs.readFileSync(root + '/migrations/' + f, 'utf8'));
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), first: async () => lite.prepare(sql).get(...a) ?? null, all: async () => ({ results: lite.prepare(sql).all(...a) }), run: async () => { lite.prepare(sql).run(...a); return {}; } });
  db = { prepare: (s) => st(s), batch: async (l) => { for (const x of l) await x.run(); } };
}
const port = +process.argv[2] || 8799;
await start({ db, port, hostHeader: 'x-site-host', trustCf: true, secureCookie: false, setupUntil: process.env.SETUP_UNTIL || '2000-01-01T00:00:00Z', env: { ADMIN_PASSWORD: 'local-test-1234', ...(process.env.NO_SUPER ? {} : { SUPER_PASSWORD: 'super-test-1234' }) } });
console.log('http://localhost:' + port);
/* 시험 전용: 신청일을 과거로 돌려 "6개월 뒤" 같은 날짜 규칙을 확인한다 (TEST_HOOK=1 일 때만, 내 PC 에서만 열림) */
if (process.env.TEST_HOOK) {
  const http = await import('node:http');
  http.createServer(async (q, s) => { const days = +new URL(q.url, 'http://x').searchParams.get('days') || 0; await db.prepare('UPDATE cps_apps SET created_at = created_at - ?').bind(days * 86400000).run(); s.end('ok'); }).listen(port + 1000, '127.0.0.1');
}
