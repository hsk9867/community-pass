/* Cloudflare D1 의 자료를 RDS(PostgreSQL)로 복사한다. D1 은 읽기만 한다.
   DATABASE_URL=... node aws/copy-from-d1.mjs            실제 복사 (표가 비어 있어야 한다. 다시 하려면 --replace)
   node aws/copy-from-d1.mjs --dry                       시험: 메모리 PostgreSQL(PGlite)에 넣어 보고 건수만 비교
   RDS 는 밖에서 접속할 수 없으므로 실제로는 두 번에 나눠 한다:
     PC 에서      node aws/copy-from-d1.mjs --export d1.local.json     (D1 → 파일. 개인정보가 들어 있으니 옮긴 뒤 지운다)
     서버에서     node aws/copy-from-d1.mjs --import d1.local.json      (파일 → RDS. 연결 값은 aws/main.mjs 와 같다)
   로그인(세션)과 로그인 잠금 기록은 옮기지 않는다 → 옮긴 뒤 한 번씩 다시 로그인하면 된다. */
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WRANGLER = process.env.WRANGLER || 'C:/Users/Administrator/gymbid/node_modules/wrangler/bin/wrangler.js';
const TABLES = {
  cps_users: ['site', 'id', 'pw', 'name', 'dong', 'ho', 'phone', 'birth', 'joined_at', 'last_login'],
  cps_apps: ['site', 'no', 'user_id', 'item_id', 'item_name', 'cat', 'cat_name', 'period', 'price', 'qty', 'amount', 'name', 'dong', 'ho', 'phone', 'birth', 'memo', 'status', 'created_at'],
  cps_settings: ['site', 'k', 'v'],
  cps_admin_logs: ['id', 'site', 'at', 'ip', 'action', 'detail'],
};
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const dry = process.argv.includes('--dry'), replace = process.argv.includes('--replace'), exportTo = arg('--export'), importFrom = arg('--import');
if (exportTo) { const d = {}; for (const t of Object.keys(TABLES)) { d[t] = read(t); console.log('읽음', t, d[t].length + '건'); } fs.writeFileSync(exportTo, JSON.stringify(d)); console.log('저장: ' + exportTo); process.exit(0); }
function read(table) {   // D1 에서 1,000줄씩 읽는다
  const rows = [];
  for (let off = 0; ; off += 1000) {
    const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'hongslab-db', '--remote', '--json', '--command', `SELECT * FROM ${table} ORDER BY rowid LIMIT 1000 OFFSET ${off}`], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
    const part = JSON.parse(out.slice(out.indexOf('[')))[0].results; rows.push(...part);
    if (part.length < 1000) return rows;
  }
}
let query, end = async () => {};
if (dry) {
  const { PGlite } = await import('@electric-sql/pglite'); const pg = new PGlite({ parsers: { 20: Number } });
  await pg.exec(fs.readFileSync(root + '/aws/schema.sql', 'utf8')); query = (s, a) => pg.query(s, a);
} else {
  const { pool } = await import('./pool.mjs'); const c = await pool.connect();   // aws/main.mjs 와 같은 연결 값
  query = (s, a) => c.query(s, a); end = async () => { c.release(); await pool.end(); };
}
let bad = 0;
try {
  const data = importFrom ? JSON.parse(fs.readFileSync(importFrom, 'utf8')) : {};
  if (!importFrom) for (const t of Object.keys(TABLES)) { data[t] = read(t); console.log('읽음', t, data[t].length + '건'); }
  await query('BEGIN');
  for (const [t, cols] of Object.entries(TABLES)) {
    const have = (await query(`SELECT COUNT(*) n FROM ${t}`)).rows[0].n;
    if (have && !replace) throw new Error(`${t} 에 이미 ${have}건이 있습니다. 덮어쓰려면 --replace`);
    if (have) await query(`DELETE FROM ${t}`);
    for (const r of data[t]) await query(`INSERT INTO ${t}(${cols.join(',')}) VALUES(${cols.map((_, i) => '$' + (i + 1)).join(',')})`, cols.map((c) => r[c]));
  }
  await query("SELECT setval(pg_get_serial_sequence('cps_admin_logs','id'), GREATEST((SELECT COALESCE(MAX(id),0) FROM cps_admin_logs), 1))");
  await query('COMMIT');
  for (const [t, cols] of Object.entries(TABLES)) {   // 건수와 글자 수 합계를 비교한다
    const len = (rows) => rows.reduce((a, r) => a + cols.reduce((b, c) => b + String(r[c] ?? '').length, 0), 0);
    const got = (await query(`SELECT * FROM ${t}`)).rows, ok = got.length === data[t].length && len(got) === len(data[t]);
    console.log(ok ? '같음' : '다름', t, data[t].length + '건 → ' + got.length + '건'); if (!ok) bad++;
  }
} catch (e) { await query('ROLLBACK').catch(() => {}); console.error('중단:', e.message); bad++; }
await end(); console.log(bad ? '\n실패' : dry ? '\n시험 통과 (실제 DB 에는 넣지 않음)' : '\n복사 끝'); process.exit(bad ? 1 : 0);
