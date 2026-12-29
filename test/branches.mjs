/* 단지 추가·이름 바꾸기·삭제, 카드뉴스 사진 점검: node test/server.mjs (빈 DB, 시크릿 있음) 가 떠 있어야 한다 */
const B = 'http://localhost:8799', D = 'js-homesquare.kr'; let bad = 0;
const jar = (host) => { let ck = ''; return async (m, p, b) => { const r = await fetch(B + (p[0] === '/' ? p : '/api/' + p), { method: m, redirect: 'manual', headers: { 'x-site-host': host, origin: 'https://' + host, ...(b ? { 'content-type': 'application/json' } : {}), ...(ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const buf = Buffer.from(await r.arrayBuffer()); let j = {}; try { j = JSON.parse(buf.toString()); } catch {} return { s: r.status, j, t: buf.toString(), buf, h: r.headers }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) bad++; };
const sup = jar('pass.' + D); let r;
const P = { name: '김시험', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true, id: 'brtest1', password: 'pass12345' };
r = await sup('POST', 'super/site-add', { name: '한빛마을' }); ok('로그인 없이는 단지 추가 못 함', r.s === 401, r.j);
r = await sup('POST', 'super/login', { password: 'super-test-1234' }); ok('통합관리자 로그인', r.s === 200, r.j);
r = await sup('GET', 'super/sites'); ok('처음에는 28곳', r.j.length === 28, r.j.length);
r = await jar('29.' + D)('GET', '/index.html'); ok('추가 전 29번 주소는 없음', r.s === 404, r.s);
for (const [v, why] of [['', '빈 이름'], ['  ', '빈칸뿐'], ['<b>x</b>', '꺾쇠'], ["a'b", '따옴표'], ['아파트2', '이미 있는 이름']]) { r = await sup('POST', 'super/site-add', { name: v }); ok('추가 거절: ' + why, r.s === 400 || r.s === 409, r.j); }
r = await sup('POST', 'super/site-add', { name: '한빛마을 푸르지오' }); ok('단지 추가 → 29번', r.s === 200 && r.j.key === 's29' && r.j.host === '29.' + D, r.j);
r = await sup('GET', 'super/sites'); ok('목록 29곳, 맨 끝에 새 단지', r.j.length === 29 && r.j[28].name === '한빛마을 푸르지오' && r.j[28].users === 0, r.j[28]);
r = await jar('29.' + D)('GET', '/index.html'); ok('새 단지 화면이 새 이름으로 열림', r.s === 200 && r.t.includes('<title>한빛마을 푸르지오 |') && !r.t.includes('동일하이빌'), r.t.slice(0, 200));
const m29 = jar('29.' + D);
r = await m29('POST', 'signup', P); ok('새 단지에서 회원 가입', r.s === 200, r.j);
r = await m29('POST', 'apply', { ...P, itemId: 'gym-family', agreeTerms: true }); ok('새 단지에서 신청', r.s === 200, r.j);
r = await jar('1.' + D)('POST', 'signin', { id: 'brtest1', password: 'pass12345' }); ok('다른 단지에서는 그 회원 로그인 안 됨', r.s === 401, r.j);
r = await sup('POST', 'super/subdomain', { site: 's29', sub: 'hanbit' }); r = await jar('hanbit.' + D)('GET', '/index.html'); ok('새 단지에 주소도 정할 수 있음', r.s === 200 && r.t.includes('한빛마을 푸르지오'), r.s);
r = await sup('POST', 'super/admin-password', { site: 's29', next: 'branch-pass-29a' }); ok('새 단지 관리자 비밀번호 정함', r.s === 200, r.j);
r = await sup('POST', 'super/enter', { site: 's29' }); ok('새 단지 관리자 들어가기 주소', r.s === 200 && r.j.url.startsWith('https://hanbit.' + D + '/api/sso?t='), r.j);
// 이름 바꾸기
r = await sup('POST', 'super/site-name', { site: 's2', name: '새솔마을 자이' }); ok('2번 단지 이름 바꿈', r.s === 200, r.j);
r = await jar('2.' + D)('GET', '/index.html'); ok('2번 단지 화면에 새 이름', r.t.includes('<title>새솔마을 자이 |'), r.t.slice(0, 200));
r = await sup('POST', 'super/site-name', { site: 's3', name: '새솔마을 자이' }); ok('같은 이름으로는 못 바꿈', r.s === 409, r.j);
r = await sup('POST', 'super/site-name', { site: 's1', name: '불당 동일하이빌 1단지' }); r = await jar('pass.' + D)('GET', '/index.html'); ok('1번 단지 이름도 바뀜 (기존 pass 주소)', r.t.includes('<title>불당 동일하이빌 1단지 |'), r.t.slice(0, 200));
// 삭제
r = await sup('POST', 'super/site-remove', { site: 's29', confirm: '한빛마을' }); ok('이름이 다르면 삭제 안 됨', r.s === 400, r.j);
r = await sup('POST', 'super/site-remove', { site: 's29' }); ok('이름 없이도 삭제 안 됨', r.s === 400, r.j);
r = await m29('GET', 'my-apps'); ok('삭제 거절 뒤 자료는 그대로', r.s === 200 && r.j.length === 1, r.j);
r = await sup('POST', 'super/site-remove', { site: 's29', confirm: '한빛마을 푸르지오' }); ok('이름이 맞으면 삭제 (회원 1, 신청 1)', r.s === 200 && r.j.users === 1 && r.j.apps === 1, r.j);
r = await jar('29.' + D)('GET', '/index.html'); ok('삭제한 단지 번호 주소 닫힘', r.s === 404, r.s);
r = await jar('hanbit.' + D)('GET', '/index.html'); ok('삭제한 단지의 정한 주소도 닫힘', r.s === 404, r.s);
r = await m29('GET', 'boot'); ok('삭제한 단지 주소로는 자료 요청도 안 됨', r.s === 404, r.s);
r = await sup('GET', 'super/sites'); ok('목록 28곳으로 돌아옴', r.j.length === 28 && !r.j.some((x) => x.key === 's29'), r.j.length);
r = await sup('POST', 'super/site-add', { name: '한빛마을 푸르지오' }); ok('다시 만들면 새 번호 30번 (번호 재사용 안 함)', r.j.key === 's30', r.j);
const m30 = jar('30.' + D); r = await m30('POST', 'signin', { id: 'brtest1', password: 'pass12345' }); ok('새로 만든 단지에 예전 회원 없음', r.s === 401, r.j);
r = await sup('POST', 'super/subdomain', { site: 's30', sub: 'hanbit' }); ok('비워진 주소를 다시 쓸 수 있음', r.s === 200, r.j);
r = await sup('POST', 'super/site-remove', { site: 's5', confirm: '아파트5' }); ok('기존 단지(5번)도 삭제됨', r.s === 200, r.j);
r = await jar('5.' + D)('GET', '/index.html'); ok('5번 주소 닫힘, 6번은 열림', r.s === 404 && (await jar('6.' + D)('GET', '/index.html')).s === 200, r.s);
r = await sup('GET', 'super/logs'); ok('기록에 남음', ['단지 추가', '단지 삭제', '단지 이름 바꿈'].every((a) => r.j.some((x) => x.action === a)), r.j.slice(0, 4));

// ---- 카드뉴스 사진 (6번 단지)
const a6 = jar('6.' + D), a7 = jar('7.' + D);
const jpg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]).toString('base64');
const base = { site: { name: '아파트6' }, items: [{ id: 'x', cat: 'gym', name: '시험권', price: 1000 }], notice: [], refund: [], faqs: [] };
r = await a6('POST', 'admin/hero-image', { data: jpg }); ok('로그인 없이는 사진 못 올림', r.s === 401, r.j);
await sup('POST', 'super/admin-password', { site: 's6', next: 'branch-pass-06a' }); await sup('POST', 'super/admin-password', { site: 's7', next: 'branch-pass-07a' });
r = await a6('POST', 'admin/login', { password: 'branch-pass-06a' }); ok('6번 단지 관리자 로그인', r.s === 200, r.j); await a7('POST', 'admin/login', { password: 'branch-pass-07a' });
for (const [d, why] of [['data:text/html;base64,PGI+', 'HTML'], ['data:image/svg+xml;base64,PHN2Zz4=', 'SVG'], ['data:image/jpeg;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64'), '사진인 척하는 글자'], ['hello', '엉뚱한 값'], ['data:image/jpeg;base64,' + 'A'.repeat(900004), '너무 큰 사진']]) { r = await a6('POST', 'admin/hero-image', { data: d }); ok('사진 거절: ' + why, r.s === 400 || r.s === 413, r.s); }
r = await a6('POST', 'admin/hero-image', { data: jpg }); const id1 = r.j.id; ok('사진 올림', r.s === 200 && /^[a-f0-9]{16}$/.test(id1), r.j);
r = await a6('POST', 'admin/hero-image', { data: jpg }); const id2 = r.j.id;
r = await a6('POST', 'admin/hero-image', { data: jpg }); const id3 = r.j.id;
r = await jar('6.' + D)('GET', 'img?id=' + id1); ok('올린 사진이 그대로 나옴', r.s === 200 && r.h.get('content-type') === 'image/jpeg' && r.buf.length === 2004 && r.buf[0] === 0xff, [r.s, r.buf.length]);
r = await jar('7.' + D)('GET', 'img?id=' + id1); ok('다른 단지 주소에서는 안 나옴', r.s === 404, r.s);
r = await jar('6.' + D)('GET', 'img?id=../../x'); ok('이상한 번호는 404', r.s === 404, r.s);
r = await a7('POST', 'admin/content', { content: { ...base, hero: { text: true, slides: [id1] } } }); ok('다른 단지가 남의 사진 번호를 못 씀', r.s === 400, r.j);
r = await a6('POST', 'admin/content', { content: { ...base, hero: { text: false, slides: [id2, id1] } } }); ok('사진 2장 저장 (순서 바꿔서)', r.s === 200, r.j);
r = await a6('GET', 'boot'); ok('저장한 순서·글자 끔이 그대로', JSON.stringify(r.j.content.hero) === JSON.stringify({ text: false, slides: [id2, id1] }), r.j.content.hero);
r = await jar('6.' + D)('GET', 'img?id=' + id3); ok('안 쓰는 사진은 저장 때 지워짐', r.s === 404, r.s);
r = await a6('POST', 'admin/content', { content: { ...base, hero: { slides: [id1, id1] } } }); ok('같은 사진 두 번은 거절', r.s === 400, r.j);
r = await a6('POST', 'admin/content', { content: { ...base, hero: { slides: ['x', 'y', 'z', 'a', 'b', 'c'] } } }); ok('6장은 거절', r.s === 400, r.j);
r = await a6('POST', 'admin/content', { content: base }); r = await a6('GET', 'boot'); ok('기본 사진으로 되돌림', r.j.content.hero === undefined && (await jar('6.' + D)('GET', 'img?id=' + id1)).s === 404, r.j.content);
console.log(bad ? '\n실패 ' + bad + '건' : '\n모두 통과'); process.exit(bad ? 1 : 0);
