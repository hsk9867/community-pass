/* 보안 점검 2 — 새로 띄운 로컬 시험 서버에 돌린다 (security.mjs 가 관리자를 잠가 두므로 따로) */
const B = process.env.BASE || 'http://localhost:8799'; let bad = 0;
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(B)) { console.error('로컬 주소에만 돌릴 수 있습니다.'); process.exit(2); }
const jar = (ip, host) => { let c = {}; const f = async (m, p, b, h = {}) => { const r = await fetch(B + (p.startsWith('/') ? p : '/api/' + p), { method: m, redirect: 'manual', headers: { ...(b ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; '), ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(host ? { 'x-site-host': host } : {}), ...h }, body: b ? JSON.stringify(b) : undefined }); const s = r.headers.get('set-cookie'); if (s) { const [k, v] = s.split(';')[0].split('='); c[k] = v; } let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; }; f.cookies = c; return f; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) bad++; };
const H1 = '1.js-homesquare.kr', H2 = '2.js-homesquare.kr';
const D = (await import('../js/data.js'), globalThis.CP_DEFAULTS);
let r;
const ad = jar('10.1.0.1', H1); r = await ad('POST', 'admin/login', { password: 'local-test-1234' }); ok('1번 단지 관리자 로그인', r.s === 200, r);
const good = { site: D.site, items: D.items, notice: D.notice, refund: D.refund, faqs: D.faqs };
r = await ad('POST', 'admin/content', { content: good }); ok('정상 내용 저장됨', r.s === 200, r);
const X = '"><img src=x onerror=alert(1)>';
const bads = { '분류에 스크립트': { cat: X }, '없는 분류': { cat: 'zzz' }, '번호에 스크립트': { id: X }, '사진에 바깥 주소': { photo: 'https://evil.example/p.png' }, '사진에 스타일 끼우기': { photo: "x');position:fixed;inset:0;background:url('https://evil.example" }, '이름이 글자가 아님': { name: { a: 1 } }, '금액이 숫자가 아님': { price: 'abc' } };
for (const [n, patch] of Object.entries(bads)) { r = await ad('POST', 'admin/content', { content: { ...good, items: [{ ...D.items[0], ...patch }, ...D.items.slice(1)] } }); ok('저장 거절: ' + n, r.s === 400, r); }
r = await ad('POST', 'admin/content', { content: { ...good, items: [D.items[0], D.items[0]] } }); ok('저장 거절: 같은 번호 두 개', r.s === 400, r);
r = await ad('POST', 'admin/content', { content: { ...good, items: [{ ...D.items[0], photo: 'img/photo-gym.jpg' }] } }); ok('사이트 안 사진은 저장됨', r.s === 200, r);
r = await ad('POST', 'admin/content', { content: { ...good, quick: [{ label: 'x', to: 'url', url: 'javascript:alert(1)' }] } }); ok('바로가기에 javascript: 주소 거절', r.s === 400, r);
r = await ad('POST', 'admin/hero-image', { data: 'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+' }); ok('SVG(스크립트 든 그림) 올리기 거절', r.s === 400, r);
r = await ad('POST', 'admin/hero-image', { data: 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64') }); ok('PNG 인 척하는 파일 거절', r.s === 400, r);

/* 단지 사이 분리 */
const u1 = jar('10.1.0.2', H1); r = await u1('POST', 'signup', { name: '일번이', dong: '1', ho: '1', phone: '010-5555-0001', birth: '', agree: true, id: 'onlyone', password: 'pass12345' }); ok('1번 단지 가입', r.s === 200, r);
r = await jar('10.1.0.3', H2)('POST', 'signin', { id: 'onlyone', password: 'pass12345' }); ok('1번 단지 회원이 2번 단지에 로그인 안 됨', r.s === 401, r);
r = await jar('10.1.0.3', H2)('GET', 'admin/users', null, { cookie: 'cp_a=' + ad.cookies.cp_a }); ok('1번 단지 관리자 쿠키로 2번 단지 관리자 안 됨', r.s === 401, r);
r = await jar('10.1.0.3', H2)('GET', 'super/sites', null, { cookie: 'cp_h=' + ad.cookies.cp_a }); ok('단지 관리자 쿠키로 통합관리자 안 됨', r.s === 401, r);

/* 통합관리자 입장권 */
const su = jar('10.1.0.4', H1); r = await su('POST', 'super/login', { password: 'super-test-1234' }); ok('통합관리자 로그인', r.s === 200, r);
r = await su('POST', 'super/enter', { site: 's2' }); const t = new URL(r.j.url); ok('입장권 발급', r.s === 200 && t.hostname === H2, r);
const e1 = jar('10.1.0.5', H1); r = await e1('GET', '/api/sso' + t.search); r = await e1('GET', 'admin/me'); ok('2번 단지 입장권을 1번 단지에서 쓰면 안 됨', r.s === 401, r);
const e2 = jar('10.1.0.6', H2); r = await e2('GET', '/api/sso' + t.search); r = await e2('GET', 'admin/me'); ok('입장권은 그 단지에서 됨', r.s === 200, r);
const e3 = jar('10.1.0.7', H2); r = await e3('GET', '/api/sso' + t.search); r = await e3('GET', 'admin/me'); ok('입장권은 두 번 못 씀', r.s === 401, r);
r = await jar('10.1.0.8', H2)('GET', 'admin/me', null, { cookie: 'cp_a=' + t.searchParams.get('t') }); ok('입장권을 쿠키로 바로 써도 안 됨', r.s === 401, r);
r = await su('POST', 'super/site-remove', { site: 's2', confirm: '틀린이름' }); ok('이름이 틀리면 단지 삭제 안 됨', r.s === 400, r);

/* 파일 꺼내기 */
for (const p of ['/.git/config', '/..%2f..%2fetc/passwd', '/js/..%2faws/main.mjs', '/js/%2e%2e/package.json', '/aws/main.mjs', '/worker/index.js', '/package.json', '/cf-token.local.txt', '/test/security.mjs', '/migrations/0001_init.sql', '/js\\..\\package.json', '/node_modules/pg/package.json']) { r = await jar('10.1.0.9', H1)('GET', p); ok('파일 안 열림 ' + p, r.s === 404, { s: r.s }); }

/* 보안 헤더 */
r = await jar('10.1.0.9', H1)('GET', '/'); const csp = r.h.get('content-security-policy') || '';
ok('CSP 있음: 이 사이트 스크립트만', /script-src 'self' https:\/\/cdnjs\.cloudflare\.com;/.test(csp) && !/unsafe-inline'[^;]*;[^]*$/.test(csp.split('script-src')[1].split(';')[0]), csp);
ok('틀 안에 넣기 금지·형식 추측 금지', r.h.get('x-frame-options') === 'DENY' && r.h.get('x-content-type-options') === 'nosniff', {});
r = await jar('10.1.0.9', H1)('GET', '/admin.html'); ok('관리자 화면은 저장·검색 금지', r.h.get('cache-control') === 'no-store' && r.h.get('x-robots-tag') === 'noindex', {});

/* 큰 요청 */
r = await jar('10.1.0.9', H1)('POST', 'signin', { id: 'a', password: 'x'.repeat(300000) }); ok('너무 큰 요청 거절', r.s === 413, r);
console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
