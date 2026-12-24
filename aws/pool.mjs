/* RDS 연결 (aws/main.mjs · aws/copy-from-d1.mjs 가 함께 쓴다). 연결 값 설명은 aws/main.mjs 머리말 참고 */
import fs from 'node:fs'; import { execFile } from 'node:child_process'; import pg from 'pg'; 
pg.types.setTypeParser(20, Number);     // BIGINT(시각, COUNT) → 숫자
pg.types.setTypeParser(1700, Number);   // NUMERIC(SUM) → 숫자
const E = process.env;
if (!E.DATABASE_URL && !(E.PGHOST && E.DB_SECRET_ARN)) { console.error('DATABASE_URL 또는 PGHOST + DB_SECRET_ARN 이 필요합니다.'); process.exit(1); }
const ca = E.PGSSL_CA ? fs.readFileSync(E.PGSSL_CA, 'utf8') : null;
const ssl = E.PGSSL === 'off' ? false : ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
let sec = { at: 0, v: null };
const secret = () => new Promise((ok, no) => {   // 1분 동안 기억. 값은 어디에도 찍지 않는다
  if (sec.v && Date.now() - sec.at < 60000) return ok(sec.v);
  execFile('aws', ['secretsmanager', 'get-secret-value', '--secret-id', E.DB_SECRET_ARN, '--query', 'SecretString', '--output', 'text'], { timeout: 15000 }, (e, out) => {
    if (e) return no(new Error('DB 비밀번호를 읽지 못했습니다: ' + (e.code || e.message)));
    try { sec = { at: Date.now(), v: JSON.parse(out) }; ok(sec.v); } catch { no(new Error('DB 비밀 형식이 올바르지 않습니다.')); }
  });
});
const conn = E.DATABASE_URL ? { connectionString: E.DATABASE_URL } : { host: E.PGHOST, port: +E.PGPORT || 5432, database: E.PGDATABASE || 'jshome', user: (await secret()).username, password: async () => (await secret()).password };
export const pool = new pg.Pool({ ...conn, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000, ssl });
pool.on('error', (e) => console.error('db', e.message));
await pool.query('SELECT 1');
