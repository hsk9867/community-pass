/* 본사 통합관리자 첫 비밀번호 정하기 점검.
   1) NO_SUPER=1 SETUP_UNTIL=2099-01-01T00:00:00Z node test/server.mjs  → node test/setup.mjs open
   2) NO_SUPER=1 node test/server.mjs (기간 지남)                        → node test/setup.mjs closed
   3) node test/server.mjs (시크릿 있음)                                  → node test/setup.mjs secret */
const B = 'http://localhost:8799', mode = process.argv[2] || 'open'; let bad = 0, ck = '';
const H = 'pass.js-homesquare.kr';
const call = async (m, p, b, keep = true) => { const r = await fetch(B + '/api/super/' + p, { method: m, headers: { 'x-site-host': H, origin: 'https://' + H, ...(b ? { 'content-type': 'application/json' } : {}), ...(keep && ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc && keep) ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
let r;
if (mode === 'open') {
  r = await call('GET', 'state'); ok('처음에는 정하기 화면이 열림', r.j.setup === true, r);
  r = await call('POST', 'login', { password: 'anything-123' }); ok('비밀번호 없을 때 로그인 503', r.s === 503, r);
  r = await call('POST', 'setup', { next: 'short1' }); ok('짧은 비밀번호 거절', r.s === 400, r);
  r = await call('POST', 'setup', { next: 'onlyletterslong' }); ok('숫자 없는 비밀번호 거절', r.s === 400, r);
  r = await call('GET', 'sites'); ok('정하기 전에는 안쪽 화면 못 봄', r.s === 401, r);
  r = await call('POST', 'setup', { next: 'first-pass-2026' }); ok('첫 비밀번호 정함', r.s === 200 && !!ck, r);
  r = await call('GET', 'sites'); ok('정하자마자 로그인됨 (단지 28곳)', r.s === 200 && r.j.length === 28, r);
  r = await call('GET', 'state', null, false); ok('정한 뒤에는 정하기 화면 닫힘', r.j.setup === false, r);
  r = await call('POST', 'setup', { next: 'second-pass-2026' }, false); ok('두 번째로 정하려 하면 거절', r.s === 403, r);
  r = await call('POST', 'login', { password: 'second-pass-2026' }, false); ok('거절된 비밀번호로 로그인 안 됨', r.s === 401, r);
  r = await call('POST', 'login', { password: 'first-pass-2026' }, false); ok('정한 비밀번호로 로그인 됨', r.s === 200, r);
  r = await call('GET', 'logs'); ok('접속 기록에 남음', r.j.some((x) => x.action === '첫 비밀번호 정함'), r);
} else {
  r = await call('GET', 'state'); ok(mode + ': 정하기 화면 닫힘', r.j.setup === false, r);
  r = await call('POST', 'setup', { next: 'first-pass-2026' }); ok(mode + ': 정하기 거절', r.s === 403, r);
  r = await call('POST', 'login', { password: 'first-pass-2026' }); ok(mode + ': 그 비밀번호로 로그인 안 됨', r.s === (mode === 'secret' ? 401 : 503), r);
}
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
