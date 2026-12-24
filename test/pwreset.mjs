/* 임시 비밀번호(관리자 발급) 점검. 서버를 이 안에서 직접 띄운다:  node test/pwreset.mjs   (PG=1 이면 PGlite) */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { start } from '../aws/server.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); let db, raw;
if (process.env.PG) {
  const { PGlite } = await import('@electric-sql/pglite'); const { d1 } = await import('../aws/db.mjs');
  const pg = new PGlite({ parsers: { 20: Number, 1700: Number } }); await pg.exec(fs.readFileSync(root + '/aws/schema.sql', 'utf8'));
  const q = (s, a) => pg.query(s, a); db = d1({ query: q, connect: async () => ({ query: q, release() {} }) }); raw = (s) => pg.query(s);
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const lite = new DatabaseSync(':memory:'); for (const f of ['0001_init.sql', '0002_sites.sql']) lite.exec(fs.readFileSync(root + '/migrations/' + f, 'utf8'));
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), first: async () => lite.prepare(sql).get(...a) ?? null, all: async () => ({ results: lite.prepare(sql).all(...a) }), run: async () => { lite.prepare(sql).run(...a); return {}; } });
  db = { prepare: (s) => st(s), batch: async (l) => { for (const x of l) await x.run(); } }; raw = async (s) => lite.exec(s);
}
const port = 8797, B = 'http://localhost:' + port; let bad = 0;
const app = await start({ db, port, hostHeader: 'x-site-host', trustCf: true, secureCookie: false, setupUntil: '2000-01-01T00:00:00Z', env: { ADMIN_PASSWORD: 'local-test-1234', SUPER_PASSWORD: 'super-test-1234' } });
const jar = (host) => { let c = {}; return async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), ...(host ? { 'x-site-host': host, origin: 'https://' + host } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); const s = r.headers.get('set-cookie'); if (s) { const [k, v] = s.split(';')[0].split('='); c[k] = v; } return { s: r.status, j: await r.json().catch(() => ({})) }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const p = { name: '김시험', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true };
const u = jar(), u2 = jar(), ad = jar(), anon = jar();
let r = await u('POST', 'signup', { ...p, id: 'usera', password: 'pass12345' }); ok('가입', r.s === 200 && !r.j.user.mustChange, r);
r = await ad('POST', 'admin/reset-user-pw', { id: 'usera' }); ok('관리자 로그인 없이 발급 거절', r.s === 401, r);
r = await ad('POST', 'admin/login', { password: 'local-test-1234' }); ok('관리자 로그인', r.s === 200, r);
r = await ad('POST', 'admin/reset-user-pw', { id: 'nobody' }); ok('없는 회원 404', r.s === 404, r);
r = await ad('POST', 'admin/reset-user-pw', { id: 'usera' }); const tmp = r.j.password;
ok('임시 비밀번호 발급 (영문+숫자 10자)', r.s === 200 && /^[a-z2-9]{10}$/.test(tmp) && /[a-z]/.test(tmp) && /\d/.test(tmp) && !!r.j.until, { s: r.s });
r = await u('GET', 'boot'); ok('열려 있던 로그인 끊김', r.s === 200 && r.j.user === null, r.j.user);
r = await u2('POST', 'signin', { id: 'usera', password: 'pass12345' }); ok('예전 비밀번호 거절', r.s === 401, r);
r = await u2('POST', 'signin', { id: 'usera', password: tmp }); ok('임시 비밀번호 로그인 + 변경 안내 표시', r.s === 200 && r.j.user.mustChange === true, r);
r = await u2('GET', 'boot'); ok('다른 화면에서도 변경 안내 유지', r.j.user && r.j.user.mustChange === true, r.j.user);
r = await u2('POST', 'me', { ...p }); ok('비밀번호 없이 정보만 저장하면 안내 유지', r.s === 200 && r.j.user.mustChange === true, r);
r = await u2('POST', 'me', { ...p, password: 'short' }); ok('짧은 새 비밀번호 거절', r.s === 400, r);
r = await u2('POST', 'me', { ...p, password: 'brandnew123' }); ok('새 비밀번호 저장 → 안내 사라짐', r.s === 200 && !r.j.user.mustChange, r);
r = await anon('POST', 'signin', { id: 'usera', password: tmp }); ok('임시 비밀번호는 더 못 씀', r.s === 401, r);
r = await anon('POST', 'signin', { id: 'usera', password: 'brandnew123' }); ok('새 비밀번호 로그인, 안내 없음', r.s === 200 && !r.j.user.mustChange, r);
r = await ad('GET', 'admin/logs'); ok('접속 기록에 남음 (비밀번호는 안 남음)', JSON.stringify(r.j).includes('임시 비밀번호 발급') && !JSON.stringify(r.j).includes(tmp), {});
// 기한: 다시 발급하고 마감 시각을 과거로 돌린다
r = await ad('POST', 'admin/reset-user-pw', { id: 'usera' }); const tmp2 = r.j.password; ok('다시 발급하면 값이 달라짐', r.s === 200 && tmp2 !== tmp, {});
await raw("UPDATE cps_settings SET v='1000' WHERE k='pwtmp:usera'");
r = await anon('POST', 'signin', { id: 'usera', password: tmp2 }); ok('24시간 지난 임시 비밀번호 거절', r.s === 401 && /기간/.test(r.j.error || ''), r);
r = await ad('POST', 'admin/reset-user-pw', { id: 'usera' }); const tmp3 = r.j.password;
r = await anon('POST', 'signin', { id: 'usera', password: tmp3 }); ok('다시 발급받으면 로그인됨', r.s === 200 && r.j.user.mustChange === true, r);
// 단지 분리: 2번 단지 관리자는 1번 단지 회원을 못 건드린다
const sup = jar('pass.js-homesquare.kr'), ad2 = jar('2.js-homesquare.kr');
r = await sup('POST', 'super/login', { password: 'super-test-1234' }); ok('통합관리자 로그인', r.s === 200, r);
r = await sup('POST', 'super/admin-password', { site: 's2', next: 'branch-two-pass-1' }); ok('2번 단지 관리자 비밀번호 정함', r.s === 200, r);
r = await ad2('POST', 'admin/login', { password: 'branch-two-pass-1' }); ok('2번 단지 관리자 로그인', r.s === 200, r);
r = await ad2('POST', 'admin/reset-user-pw', { id: 'usera' }); ok('다른 단지 회원에게는 발급 안 됨', r.s === 404, r);
r = await anon('POST', 'signin', { id: 'usera', password: tmp3 }); ok('1번 단지 회원 비밀번호 그대로', r.s === 200, r);
r = await ad('POST', 'admin/remove-user', { id: 'usera' }); r = await ad('GET', 'admin/users'); ok('회원 삭제 정상', r.s === 200 && !JSON.stringify(r.j).includes('usera'), {});
console.log(bad ? `실패 ${bad}건` : '모두 통과'); await app.close(); process.exit(bad ? 1 : 0);
