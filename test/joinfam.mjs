/* 회원가입 때 세대원 같이 적기 점검.  node test/aws-server.mjs 8799  를 새로 띄운 뒤 실행 */
const B = process.env.BASE || 'http://localhost:8799'; if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(B)) throw new Error('시험 서버에서만 돌립니다');
const D = 'js-homesquare.kr'; let bad = 0;
const jar = (host) => { let c = {}; return async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), 'x-site-host': host, cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); (r.headers.getSetCookie() || []).forEach((x) => { const [kv] = x.split(';'), i = kv.indexOf('='); c[kv.slice(0, i)] = kv.slice(i + 1); }); let j = null; try { j = await r.json(); } catch { /* */ } return { s: r.status, j }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const H = '2.' + D, base = (id, ph) => ({ agree: true, id, password: 'test-pass-1234', name: '가입' + id.slice(-2), dong: '101', ho: '1203', phone: ph, birth: '' });
const fam = [{ name: '김배우', rel: '배우자', birth: '19820505', phone: '010-2222-3333' }, { name: '김자녀', rel: '자녀', birth: '', phone: '' }];
let r, u;
u = jar(H); r = await u('POST', 'signup', { ...base('jfhead01', '01030000001'), role: 'head', family: fam, familyAgree: true });
ok('세대주: 가입하면서 세대원 2명 저장', r.s === 200 && r.j.user.role === 'head' && r.j.user.family.length === 2 && r.j.user.family[0].name === '김배우', r);
r = await u('GET', 'boot'); ok('가입 직후 로그인 상태에서 세대원 보임', r.j.user && r.j.user.family.length === 2 && r.j.user.family[1].rel === '자녀', r.j.user);
r = await jar(H)('POST', 'signup', { ...base('jfhead02', '01030000002'), role: 'head', family: fam }); ok('동의 체크 없으면 거절', r.s === 400 && /동의/.test(r.j.error), r);
r = await jar(H)('POST', 'signin', { id: 'jfhead02', password: 'test-pass-1234' }); ok('거절되면 회원도 안 만들어짐', r.s === 401, r);
for (const [n, f] of [['이름 없는 세대원', [{ name: '', rel: '자녀' }]], ['없는 관계', [{ name: '가', rel: '친구' }]], ['엉터리 생년월일', [{ name: '가', rel: '자녀', birth: '1234' }]], ['엉터리 연락처', [{ name: '가', rel: '자녀', phone: '12' }]], ['9명', Array.from({ length: 9 }, (_, i) => ({ name: '가' + i, rel: '자녀' }))]]) {
  r = await jar(H)('POST', 'signup', { ...base('jfhead03', '01030000003'), role: 'head', family: f, familyAgree: true }); ok('거절: ' + n, r.s === 400, r);
}
r = await jar(H)('POST', 'signin', { id: 'jfhead03', password: 'test-pass-1234' }); ok('거절된 가입은 회원이 안 생김', r.s === 401, r);
u = jar(H); r = await u('POST', 'signup', { ...base('jfhead04', '01030000004'), role: 'head' }); ok('세대주: 세대원 없이 가입', r.s === 200 && r.j.user.family.length === 0, r);
u = jar(H); r = await u('POST', 'signup', { ...base('jfhead05', '01030000005'), role: 'head', family: [] }); ok('세대주: 빈 목록은 동의 없이 가입', r.s === 200, r);
u = jar(H); r = await u('POST', 'signup', { ...base('jfmemb06', '01030000006'), role: 'member', family: fam, familyAgree: true }); ok('세대원으로 가입하면 세대원 목록은 저장 안 함', r.s === 200 && r.j.user.role === 'member' && r.j.user.family.length === 0, r);
u = jar(H); r = await u('POST', 'signup', { ...base('jfhead07', '01030000007'), role: 'head', family: [{ name: '<script>alert(1)</script>가나다라마바사아자차카타파하', rel: '기타', extra: 'x' }], familyAgree: true });
ok('긴 이름은 20자로 자르고 모르는 칸은 버림', r.s === 200 && r.j.user.family[0].name.length === 20 && !('extra' in r.j.user.family[0]), r);
r = await jar('3.' + D)('POST', 'signin', { id: 'jfhead01', password: 'test-pass-1234' }); ok('다른 단지에서는 로그인 안 됨', r.s === 401, r);
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
