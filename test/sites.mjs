/* 단지 분리·본사 통합관리자 점검: node test/server.mjs 가 떠 있어야 한다 (빈 DB) */
const B = 'http://localhost:8799'; let bad = 0;
const jar = (host) => { let c = {}; return async (m, p, b, h = {}) => { const r = await fetch(B + (p.startsWith('/') ? p : '/api/' + p), { method: m, redirect: 'manual', headers: { ...(b ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; '), ...(host ? { 'x-site-host': host } : {}), ...h }, body: b ? JSON.stringify(b) : undefined }); const s = r.headers.get('set-cookie'); if (s) { const [k, v] = s.split(';')[0].split('='); c[k] = v; } const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch {} return { s: r.status, j, t, loc: r.headers.get('location'), c }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : String(JSON.stringify(x)).slice(0, 300)); if (!c) bad++; };
const H = (n) => n + '.js-homesquare.kr', p = { name: '김시험', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true };
let r;
// 화면 이름
r = await jar(H(1))('GET', '/index.html'); ok('1번 단지 이름', r.t.includes('불당마을 동일하이빌'), r.t.slice(0, 200));
r = await jar('pass.js-homesquare.kr')('GET', '/index.html'); ok('기존 주소도 1번 단지', r.t.includes('불당마을 동일하이빌'));
r = await jar(H(2))('GET', '/index.html'); ok('2번 단지 화면 이름', r.t.includes('<title>아파트2 |') && !r.t.includes('동일하이빌'), r.t.slice(0, 300));
r = await jar(H(28))('GET', '/js/data.js'); ok('28번 단지 기본값 이름', r.t.includes("name: '아파트28'") && !r.t.includes('동일하이빌'));
r = await jar(H(2))('GET', '/css/style.css'); ok('다른 파일은 그대로', r.s === 200 && r.t.length > 1000);
// 회원·신청 분리
const a1 = jar(H(1)), a2 = jar(H(2)), b2 = jar(H(2));
r = await a1('POST', 'signup', { ...p, id: 'sameid', password: 'pass12345' }); ok('1번 단지 가입', r.s === 200, r);
r = await a2('GET', 'id-taken?id=sameid'); ok('다른 단지에서는 같은 아이디가 비어 있음', r.j.taken === false, r);
r = await a2('POST', 'signin', { id: 'sameid', password: 'pass12345' }); ok('1번 단지 회원은 2번 단지 로그인 불가', r.s === 401, r);
r = await a2('POST', 'signup', { ...p, id: 'sameid', password: 'other9999' }); ok('2번 단지에 같은 아이디·같은 사람 가입 가능', r.s === 200, r);
r = await a1('POST', 'apply', { ...p, itemId: 'gym-family', agreeTerms: true }); ok('1번 단지 신청', r.s === 200, r); const no1 = r.j.no;
r = await a2('GET', 'my-apps'); ok('2번 단지에는 신청 없음', r.j.length === 0, r);
r = await a2('POST', 'apply', { ...p, itemId: 'gym-family', agreeTerms: true }); ok('2번 단지 신청 (같은 날 같은 번호 가능)', r.s === 200 && r.j.no === no1, r);
r = await a2('POST', 'cancel', { no: no1 }); r = await a1('GET', 'my-apps'); ok('다른 단지 신청은 취소 못 함', r.j[0].status === '신청', r);
// 1번 단지 로그인 쿠키를 2번 단지에 들고 가도 안 통함
const x = jar(H(2)); Object.assign((await x('GET', 'boot')).c, (await a1('GET', 'boot')).c); r = await x('GET', 'boot'); ok('다른 단지 로그인 쿠키 안 통함', r.j.user === null, r);
r = await a1('GET', 'boot'); ok('1번 단지 신청 수는 자기 것만', r.j.counts['gym-family'] === 1 && r.j.user.id === 'sameid', r);
// 단지 관리자
const ad1 = jar(H(1)), ad2 = jar(H(2));
r = await ad2('POST', 'admin/login', { password: 'local-test-1234' }); ok('새 단지는 관리자 비밀번호가 없어 로그인 불가', r.s === 503, r);
r = await ad1('POST', 'admin/login', { password: 'local-test-1234' }); ok('1번 단지 관리자 로그인', r.s === 200, r);
r = await ad1('GET', 'admin/apps'); ok('1번 단지 관리자는 자기 신청만', r.j.length === 1, r);
r = await ad1('GET', 'admin/users'); ok('1번 단지 관리자는 자기 회원만', r.j.length === 1, r);
const y = jar(H(2)); Object.assign((await y('GET', 'boot')).c, ad1 ? (await ad1('GET', 'admin/me')).c : {}); r = await y('GET', 'admin/apps'); ok('1번 단지 관리자 쿠키로 2번 단지 접근 불가', r.s === 401, r);
r = await ad1('POST', 'admin/content', { content: { site: { name: '불당마을 동일하이빌' }, items: [], notice: [], refund: [], faqs: [] } }); r = await a2('POST', 'apply', { ...p, name: '둘째', itemId: 'golf-1', agreeTerms: true }); ok('1번 단지 이용권 설정이 2번 단지에 영향 없음', r.s === 200, r);
// 본사 통합관리자
const su = jar(H(5));
r = await su('GET', 'super/sites'); ok('통합관리자는 로그인 필요', r.s === 401, r);
r = await su('POST', 'super/enter', { site: 's2' }); ok('로그인 없이 단지 들어가기 불가', r.s === 401, r);
r = await ad1('GET', 'super/sites'); ok('단지 관리자 로그인으로 통합관리자 접근 불가', r.s === 401, r);
r = await su('POST', 'super/login', { password: 'local-test-1234' }); ok('단지 비밀번호로 통합관리자 로그인 불가', r.s === 401, r);
r = await su('POST', 'super/login', { password: 'super-test-1234' }); ok('통합관리자 로그인', r.s === 200, r);
r = await su('GET', 'super/sites'); ok('단지 28곳과 숫자', r.j.length === 28 && r.j[0].name === '불당마을 동일하이빌' && r.j[0].users === 1 && r.j[1].name === '아파트2' && r.j[1].users === 1 && r.j[1].apps['신청'] + r.j[1].apps['취소요청'] === 2 && r.j[0].hasPw === true && r.j[1].hasPw === false && r.j[27].hosts[0] === H(28), r.j.slice(0, 2));
r = await su('GET', 'admin/apps'); ok('통합관리자 로그인만으로 단지 관리자 API 는 안 됨', r.s === 401, r);
r = await su('POST', 'super/admin-password', { site: 's2', next: 'short1' }); ok('약한 비밀번호 거절', r.s === 400, r);
r = await su('POST', 'super/admin-password', { site: 's2', next: 'branch2-pass9' }); ok('2번 단지 관리자 비밀번호 정함', r.s === 200, r);
r = await ad2('POST', 'admin/login', { password: 'branch2-pass9' }); ok('정한 비밀번호로 2번 단지 로그인', r.s === 200, r);
r = await ad1('POST', 'admin/login', { password: 'branch2-pass9' }); ok('2번 단지 비밀번호는 1번 단지에서 안 통함', r.s === 401, r);
r = await ad2('GET', 'admin/apps'); ok('2번 단지 관리자는 자기 신청 2건만', r.j.length === 2, r);
r = await su('POST', 'super/enter', { site: 's3' }); const t = new URL(r.j.url); ok('입장권 주소는 그 단지 주소', t.hostname === H(3) && t.pathname === '/api/sso', r);
const z2 = jar(H(2)); r = await z2('GET', t.pathname + t.search); r = await z2('GET', 'admin/me'); ok('입장권은 다른 단지에서 안 통함', r.s === 401, r);
const z3 = jar(H(3)); r = await z3('GET', t.pathname + t.search); ok('입장권으로 3번 단지 관리자 들어감', r.s === 302 && r.loc === '/admin.html', r); r = await z3('GET', 'admin/apps'); ok('3번 단지 관리자 화면 자료(0건)', r.s === 200 && r.j.length === 0, r);
const z3b = jar(H(3)); r = await z3b('GET', t.pathname + t.search); r = await z3b('GET', 'admin/me'); ok('입장권은 한 번만 쓸 수 있음', r.s === 401, r);
r = await su('GET', 'super/logs'); ok('통합관리자 접속 기록', r.j.length >= 3 && r.j.some((l) => l.action === '단지 관리자 들어가기'), r.j.slice(0, 3));
r = await z3('GET', 'admin/logs'); ok('단지 기록에 본사 입장이 남음', r.j.some((l) => l.detail.includes('본사')), r);
r = await su('POST', 'super/password', { current: 'super-test-1234', next: 'newsuper-5678' }); ok('통합관리자 비밀번호 변경', r.s === 200, r);
r = await jar(H(9))('POST', 'super/login', { password: 'newsuper-5678' }); ok('어느 단지 주소에서든 새 비밀번호로 로그인', r.s === 200, r);
r = await jar(H(1))('GET', '/super.html'); ok('통합관리자 화면 파일', r.s === 200 && r.t.includes('본사 통합관리자'), r.t.slice(0, 100));
console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
