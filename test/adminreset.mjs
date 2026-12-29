/* 본사 통합관리자의 단지 관리자 비밀번호 리셋(임시 비밀번호) 점검.  node test/aws-server.mjs 8799  를 새로 띄운 뒤 실행 */
const B = process.env.BASE || 'http://localhost:8799'; if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(B)) throw new Error('시험 서버에서만 돌립니다');
const D = 'js-homesquare.kr'; let bad = 0;
const jar = (host) => { let c = {}; return async (m, p, b) => { const r = await fetch(B + (p.startsWith('/') ? p : '/api/' + p), { method: m, redirect: 'manual', headers: { ...(b ? { 'content-type': 'application/json' } : {}), ...(host ? { 'x-site-host': host } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); for (const x of r.headers.getSetCookie()) { const [kv] = x.split(';'), i = kv.indexOf('='); c[kv.slice(0, i)] = kv.slice(i + 1); } let j = null; try { j = await r.json(); } catch {} return { s: r.status, j, loc: r.headers.get('location') }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const H2 = '2.' + D, H3 = '3.' + D, sup = jar('pass.' + D), anon = jar(H2);
let r = await sup('POST', 'super/login', { password: 'super-test-1234' }); ok('통합관리자 로그인', r.s === 200, r);
r = await sup('POST', 'super/admin-password', { site: 's2', next: 'branch-two-pass-1' }); ok('2번 단지 비밀번호 정함', r.s === 200, r);
r = await sup('POST', 'super/admin-password', { site: 's3', next: 'branch-three-pw-1' });
const a = jar(H2); r = await a('POST', 'admin/login', { password: 'branch-two-pass-1' }); ok('2번 관리자 로그인(보통)', r.s === 200 && !r.j.mustChange, r);
r = await a('GET', 'admin/users'); ok('보통 로그인: 회원 목록 보임', r.s === 200, r);

r = await anon('POST', 'super/admin-reset', { site: 's2' }); ok('통합관리자 아니면 리셋 못 함', r.s === 401 || r.s === 404, r);
r = await jar('pass.' + D)('POST', 'super/admin-reset', { site: 's2' }); ok('로그인 없는 통합관리자 주소에서도 거절', r.s === 401, r);
r = await sup('POST', 'super/admin-reset', { site: 's99' }); ok('없는 단지 리셋 거절', r.s >= 400, r);
r = await sup('POST', 'super/admin-reset', { site: 's2' }); const tmp = r.j && r.j.password; ok('리셋: 임시 비밀번호 발급', r.s === 200 && /^[a-z2-9]{10}$/.test(tmp || '') && r.j.until, r);
r = await a('GET', 'admin/users'); ok('리셋하면 열려 있던 관리자 로그인 끊김', r.s === 401, r);
const b = jar(H2); r = await b('POST', 'admin/login', { password: 'branch-two-pass-1' }); ok('예전 비밀번호 안 통함', r.s === 401, r);
r = await b('POST', 'admin/login', { password: tmp }); ok('임시 비밀번호 로그인 → 새 비밀번호 요구', r.s === 200 && r.j.mustChange === true, r);
r = await b('GET', 'admin/me'); ok('상태 확인에 새 비밀번호 요구 표시', r.s === 200 && r.j.mustChange === true, r);
for (const [n, m, p, body] of [['회원 목록', 'GET', 'admin/users'], ['신청 내역', 'GET', 'admin/apps'], ['접속 기록', 'GET', 'admin/logs'], ['엑셀', 'POST', 'admin/export', { kind: 'users', keys: ['x'], reason: 'x' }], ['설정 저장', 'POST', 'admin/content', { content: {} }]]) { r = await b(m, p, body); ok('임시 상태에서는 막힘: ' + n, r.s === 403, r); }
r = await b('POST', 'admin/password', { current: '', next: 'short1' }); ok('새 비밀번호 규칙 적용', r.s === 400, r);
r = await b('POST', 'admin/password', { current: '', next: 'new-branch-pass-22' }); ok('지금 비밀번호 없이 새 비밀번호 정함', r.s === 200, r);
r = await b('GET', 'admin/users'); ok('정한 뒤 관리자 기능 열림', r.s === 200, r);
r = await b('GET', 'admin/me'); ok('새 비밀번호 요구 표시 사라짐', r.s === 200 && !r.j.mustChange, r);
r = await jar(H2)('POST', 'admin/login', { password: tmp }); ok('임시 비밀번호는 더 안 통함', r.s === 401, r);
r = await jar(H2)('POST', 'admin/login', { password: 'new-branch-pass-22' }); ok('새 비밀번호로 로그인(보통)', r.s === 200 && !r.j.mustChange, r);
r = await b('POST', 'admin/password', { current: 'wrong', next: 'another-pass-333' }); ok('보통 상태에서는 지금 비밀번호 필요', r.s === 401, r);

// 다른 단지는 영향 없음
r = await jar(H3)('POST', 'admin/login', { password: 'branch-three-pw-1' }); ok('3번 단지 비밀번호는 그대로', r.s === 200 && !r.j.mustChange, r);
r = await jar(H3)('POST', 'admin/login', { password: tmp }); ok('2번 임시 비밀번호로 3번에 못 들어감', r.s === 401, r);

// 리셋 상태에서도 통합관리자의 「관리자 들어가기」는 막지 않는다
r = await sup('POST', 'super/admin-reset', { site: 's3' }); const tmp3 = r.j.password; ok('3번 리셋', r.s === 200, r);
r = await sup('POST', 'super/enter', { site: 's3' }); const u = new URL(r.j.url); const e = jar(u.host); r = await e('GET', u.pathname + u.search); ok('통합관리자에서 들어가기', r.s === 302, r);
r = await e('GET', 'admin/users'); ok('들어간 통합관리자는 바로 쓸 수 있음', r.s === 200, r);
r = await e('GET', 'admin/me'); ok('들어간 통합관리자에게는 요구 표시 없음', !r.j.mustChange, r);
// 틀려서 잠긴 단지도 리셋하면 풀린다
const L = jar(H3); for (let i = 0; i < 5; i++) r = await L('POST', 'admin/login', { password: 'nope' + i }); r = await L('POST', 'admin/login', { password: tmp3 }); ok('5번 틀리면 맞는 임시 비밀번호도 잠김', r.s !== 200, r);
r = await sup('POST', 'super/admin-reset', { site: 's3' }); const tmp3b = r.j.password; r = await L('POST', 'admin/login', { password: tmp3b }); ok('다시 리셋하면 잠금도 풀림', r.s === 200 && r.j.mustChange, r);
// 통합관리자가 직접 정하면 임시 상태가 풀린다
r = await sup('POST', 'super/admin-password', { site: 's3', next: 'branch-three-pw-2' }); r = await jar(H3)('POST', 'admin/login', { password: 'branch-three-pw-2' }); ok('직접 정하면 임시 상태 해제', r.s === 200 && !r.j.mustChange, r);
r = await sup('GET', 'super/logs'); ok('통합관리자 기록에 리셋 남음', JSON.stringify(r.j).includes('단지 관리자 비밀번호 리셋'), (r.j || []).slice?.(0, 2));
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
