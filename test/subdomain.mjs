/* 본사가 단지 주소를 바꾸는 기능 점검: node test/server.mjs (빈 DB, 시크릿 있음) 가 떠 있어야 한다 */
const B = 'http://localhost:8799'; let bad = 0, ck = '';
const D = 'js-homesquare.kr';
const get = async (host, p) => { const r = await fetch(B + p, { redirect: 'manual', headers: { 'x-site-host': host } }); return { s: r.status, t: await r.text() }; };
const sup = async (m, p, b) => { const r = await fetch(B + '/api/super/' + p, { method: m, headers: { 'x-site-host': 'pass.' + D, origin: 'https://pass.' + D, ...(b ? { 'content-type': 'application/json' } : {}), ...(ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) bad++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let r;
r = await get('hanbit.' + D, '/index.html'); ok('정하기 전: 모르는 주소는 없는 주소(404)', r.s === 404 && r.t.includes('없는 주소'), r);
r = await get('99.' + D, '/index.html'); ok('없는 번호 주소도 404', r.s === 404, r);
r = await get('5.' + D, '/index.html'); ok('번호 주소는 열림', r.s === 200 && r.t.includes('<title>아파트5 |'), r.t.slice(0, 200));
r = await sup('POST', 'subdomain', { site: 's5', sub: 'hanbit' }); ok('로그인 없이는 못 바꿈', r.s === 401, r);
r = await sup('POST', 'login', { password: 'super-test-1234' }); if (r.s !== 200) { r = await sup('GET', 'state'); console.log('로그인 실패: 시험 서버의 통합관리자 비밀번호를 test/server.mjs 에서 확인', r); process.exit(1); }
for (const [v, why] of [['A B', '빈칸'], ['-abc', '붙임표로 시작'], ['a', '한 글자'], ['12', '숫자만'], ['www', '예약'], ['pass', '예약'], ['한글', '한글'], ['a'.repeat(31), '31자'], ['a.b', '점']]) {
  r = await sup('POST', 'subdomain', { site: 's5', sub: v }); ok('거절: ' + why, r.s === 400, r);
}
r = await sup('POST', 'subdomain', { site: 's99', sub: 'hanbit' }); ok('없는 단지 거절', r.s === 404, r);
r = await sup('POST', 'subdomain', { site: 's5', sub: ' HanBit ' }); ok('5번 단지 주소 정함 (대문자·빈칸 정리)', r.s === 200 && r.j.host === 'hanbit.' + D, r);
r = await get('hanbit.' + D, '/index.html'); ok('새 주소가 5번 단지로 열림', r.s === 200 && r.t.includes('<title>아파트5 |'), r.t.slice(0, 200));
r = await get('5.' + D, '/index.html'); ok('번호 주소도 그대로 열림', r.s === 200 && r.t.includes('<title>아파트5 |'));
r = await sup('POST', 'subdomain', { site: 's6', sub: 'hanbit' }); ok('다른 단지가 같은 주소 못 씀', r.s === 409, r);
r = await sup('POST', 'subdomain', { site: 's5', sub: 'hanbit' }); ok('같은 단지가 같은 주소 다시 정해도 됨', r.s === 200, r);
r = await sup('GET', 'sites'); const s5 = r.j.find((x) => x.key === 's5'); ok('목록에 새 주소가 먼저 나옴', s5.sub === 'hanbit' && s5.hosts[0] === 'hanbit.' + D && s5.hosts.includes('5.' + D), s5);
// 자료가 같은 단지인지: 새 주소에서 가입한 회원이 번호 주소에서 로그인됨, 다른 단지에서는 안 됨
const P = { name: '김시험', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true, id: 'subtest1', password: 'pass12345' };
const api = async (host, p, b) => { const x = await fetch(B + '/api/' + p, { method: 'POST', headers: { 'x-site-host': host, origin: 'https://' + host, 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { s: x.status, j: await x.json().catch(() => ({})) }; };
r = await api('hanbit.' + D, 'signup', P); ok('새 주소에서 가입', r.s === 200, r);
r = await api('5.' + D, 'signin', { id: 'subtest1', password: 'pass12345' }); ok('번호 주소에서 같은 회원 로그인', r.s === 200, r);
r = await api('6.' + D, 'signin', { id: 'subtest1', password: 'pass12345' }); ok('다른 단지에서는 로그인 안 됨', r.s === 401, r);
r = await sup('POST', 'subdomain', { site: 's5', sub: 'saesol' }); ok('주소를 다른 것으로 바꿈', r.s === 200, r);
r = await get('saesol.' + D, '/index.html'); ok('바꾼 주소 열림', r.s === 200 && r.t.includes('아파트5'));
r = await get('hanbit.' + D, '/index.html'); ok('예전에 정한 주소는 닫힘', r.s === 404, r.s);
r = await sup('POST', 'subdomain', { site: 's6', sub: 'hanbit' }); ok('비워진 주소는 다른 단지가 쓸 수 있음', r.s === 200, r);
r = await sup('POST', 'subdomain', { site: 's5', sub: '' }); ok('정한 주소 없애기', r.s === 200 && r.j.host === '', r);
r = await get('saesol.' + D, '/index.html'); ok('없앤 주소는 닫힘', r.s === 404, r.s);
r = await get('5.' + D, '/index.html'); ok('번호 주소는 끝까지 열림', r.s === 200);
r = await get('pass.' + D, '/index.html'); ok('기존 pass 주소는 1번 단지', r.s === 200 && r.t.includes('불당마을 동일하이빌'));
r = await sup('GET', 'logs'); ok('접속 기록에 남음', r.j.filter((x) => x.action === '단지 주소 바꿈').length >= 4, r.j.slice(0, 3));
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
