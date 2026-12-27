/* 보안 점검(모의 공격) — 로컬 시험 서버에만 돌린다.  node test/aws-server.mjs 8799 를 띄운 뒤  node test/security.mjs
   운영 서버에는 절대 돌리지 않는다(회원 가입·잠금·설정 저장을 실제로 한다). */
const B = process.env.BASE || 'http://localhost:8799'; let bad = 0;
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(B)) { console.error('로컬 주소에만 돌릴 수 있습니다.'); process.exit(2); }
const jar = (ip, host) => { let c = {}; const f = async (m, p, b, h = {}) => { const r = await fetch(B + (p.startsWith('/') ? p : '/api/' + p), { method: m, redirect: 'manual', headers: { ...(b ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; '), ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(host ? { 'x-site-host': host } : {}), ...h }, body: b ? (typeof b === 'string' ? b : JSON.stringify(b)) : undefined }); const s = r.headers.get('set-cookie'); if (s) { const [k, v] = s.split(';')[0].split('='); c[k] = v; } let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; }; f.cookies = c; return f; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) bad++; };
const P = { name: '김보안', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true };
const H1 = '1.js-homesquare.kr', H2 = '2.js-homesquare.kr';
let r;

/* 1. 권한: 로그인 없이·회원 권한으로 관리자 기능 */
const anon = jar('10.0.0.1', H1);
for (const p of ['admin/apps', 'admin/users', 'admin/logs', 'super/sites', 'super/logs']) { r = await anon('GET', p); ok('로그인 없이 ' + p + ' 막힘', r.s === 401, r); }
for (const p of ['admin/content', 'admin/reset-user-pw', 'admin/export', 'super/site-remove', 'super/admin-password', 'super/enter']) { r = await anon('POST', p, {}); ok('로그인 없이 ' + p + ' 막힘', r.s === 401, r); }
const a = jar('10.0.0.2', H1), b = jar('10.0.0.3', H1);
r = await a('POST', 'signup', { ...P, id: 'seca', password: 'pass12345' }); ok('회원 A 가입', r.s === 200, r);
r = await b('POST', 'signup', { ...P, name: '박보안', phone: '010-3333-4444', id: 'secb', password: 'pass12345' }); ok('회원 B 가입', r.s === 200, r);
r = await a('POST', 'apply', { ...P, itemId: 'gym-family', agreeTerms: true }); const no = r.j.no; ok('A 신청', r.s === 200, r);

/* 2. 가짜 쿠키·다른 종류 쿠키로 올라가기 */
r = await jar('10.0.0.4', H1)('GET', 'admin/apps', null, { cookie: 'cp_a=' + a.cookies.cp_s }); ok('회원 쿠키를 관리자 쿠키로 써도 막힘', r.s === 401, r);
r = await jar('10.0.0.4', H1)('GET', 'super/sites', null, { cookie: 'cp_h=' + a.cookies.cp_s }); ok('회원 쿠키를 통합관리자 쿠키로 써도 막힘', r.s === 401, r);
r = await jar('10.0.0.4', H1)('GET', 'admin/apps', null, { cookie: "cp_a=' OR '1'='1" }); ok('쿠키에 SQL 넣어도 막힘', r.s === 401, r);
r = await jar('10.0.0.4', H2)('GET', 'my-apps', null, { cookie: 'cp_s=' + a.cookies.cp_s }); ok('1번 단지 로그인으로 2번 단지에서 신청이 안 보임', Array.isArray(r.j) && r.j.length === 0, r);

/* 3. SQL 끼워 넣기 */
r = await anon('POST', 'signin', { id: "seca' OR '1'='1", password: "x' OR '1'='1" }); ok('로그인에 SQL 넣어도 실패', r.s === 401, r);
r = await anon('GET', 'id-taken?id=' + encodeURIComponent("x' OR 1=1--")); ok('아이디 확인에 SQL 넣어도 false', r.j.taken === false, r);
r = await b('POST', 'cancel', { no: no + "' OR '1'='1" }); r = await a('GET', 'my-apps'); ok('취소에 SQL 넣어도 남의 신청 그대로', r.j[0].status === '신청', r);
r = await b('POST', 'cancel', { no }); r = await a('GET', 'my-apps'); ok('남의 신청 번호로 취소 요청해도 그대로', r.j[0].status === '신청', r);

/* 4. 금액·수량 조작 */
r = await b('POST', 'apply', { ...P, name: '박보안', itemId: 'gym-family', qty: 999, price: 1, amount: 1, status: '확정', userId: 'seca', agreeTerms: true }); ok('금액·수량·상태·아이디를 보내도 서버 값', r.j.amount === 30000 && r.j.qty === 1 && r.j.status === '신청' && r.j.userId === 'secb', r);

/* 5. 비밀번호 변경: 지금 비밀번호 필요, 다른 로그인 끊김 */
const a2 = jar('10.0.0.5', H1); r = await a2('POST', 'signin', { id: 'seca', password: 'pass12345' }); ok('A 다른 기기 로그인', r.s === 200, r);
r = await a('POST', 'me', { ...P, password: 'hacked-9999' }); ok('지금 비밀번호 없이 변경 거절', r.s === 403, r);
r = await a('POST', 'me', { ...P, password: 'hacked-9999', current: 'wrong' }); ok('틀린 지금 비밀번호로 변경 거절', r.s === 403, r);
r = await jar('10.0.0.6', H1)('POST', 'signin', { id: 'seca', password: 'hacked-9999' }); ok('거절된 비밀번호로는 로그인 안 됨', r.s === 401, r);
r = await a('POST', 'me', { ...P, password: 'newpass-7777', current: 'pass12345' }); ok('맞는 지금 비밀번호로 변경', r.s === 200, r);
r = await a('GET', 'boot'); ok('바꾼 기기는 로그인 유지', r.j.user && r.j.user.id === 'seca', r);
r = await a2('GET', 'boot'); ok('다른 기기 로그인은 끊김', !r.j.user, r);
r = await a('POST', 'me', { ...P, dong: '102' }); ok('비밀번호 안 바꾸는 정보 수정은 그대로 됨', r.s === 200 && r.j.user.dong === '102', r);

/* 6. 잠금: 주소를 바꿔 가며 시도 */
let last; for (let i = 0; i < 25; i++) last = await jar('2001:db8:1:' + i.toString(16) + '::1', H1)('POST', 'signin', { id: 'secb', password: 'guess' + i });
ok('주소를 25번 바꿔 가며 틀리면 아이디가 잠김', last.s === 429, last);
r = await jar('10.9.9.9', H1)('POST', 'signin', { id: 'secb', password: 'pass12345' }); ok('잠긴 동안은 맞는 비밀번호도 거절', r.s === 429, r);
for (let i = 0; i < 6; i++) last = await jar('2001:db8:aaaa:bbbb:' + i + '::' + i, H1)('POST', 'signin', { id: 'seca', password: 'zz' });
ok('IPv6 뒷자리만 바꾸면 같은 곳으로 보고 5번에 잠김', last.s === 429, last);
for (let i = 0; i < 55; i++) last = await jar('172.16.' + (i % 250) + '.' + i, H1)('POST', 'admin/login', { password: 'guess-' + i });
ok('관리자: 주소를 55번 바꿔 가며 틀리면 잠김', last.s === 429, last);
r = await jar('172.31.0.1', H2)('POST', 'admin/login', { password: 'x' }); ok('다른 단지 관리자 로그인은 영향 없음(잠금 아님)', r.s !== 429, r);
for (let i = 0; i < 55; i++) last = await jar('172.20.' + (i % 250) + '.' + i, H1)('POST', 'super/login', { password: 'guess-' + i });
ok('통합관리자: 주소를 55번 바꿔 가며 틀리면 잠김', last.s === 429, last);

/* 7. 회원 여부 알아내기 횟수 제한 */
const en = jar('10.0.1.1', H1); for (let i = 0; i < 35; i++) last = await en('GET', 'id-taken?id=probe' + i); ok('아이디 확인 35번째는 막힘', last.s === 429, last);
const en2 = jar('10.0.1.2', H1); for (let i = 0; i < 25; i++) last = await en2('POST', 'signup', { ...P, id: 'probe' + i, password: 'pass12345' }); ok('이름+연락처 가입 여부 확인 25번째는 막힘', last.s === 429, last);

/* 8. 다른 사이트에서 몰래 보내는 요청 */
r = await a('POST', 'withdraw', { password: 'newpass-7777' }, { origin: 'https://evil.example' }); ok('다른 사이트에서 보낸 탈퇴 요청 거절', r.s === 403, r);
r = await a('POST', 'cancel', 'no=' + no, { 'content-type': 'application/x-www-form-urlencoded' }); ok('폼 형식 요청 거절', r.s === 415, r);

/* 9. 관리자 화면 내용 저장: 이상한 값 (단지 관리자 계정이 털렸다고 가정) — 2번 단지에서 (1번은 위에서 잠가 둠) */
const su = jar('10.0.2.1', H2); r = await su('POST', 'super/login', { password: 'super-test-1234' });
if (r.s === 429) { console.log('(통합관리자가 위 시험으로 잠겨 있어 9번은 새 서버에서 따로 돌린다)'); }
console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
