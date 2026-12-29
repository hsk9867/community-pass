/* 세대 구분(세대주·세대원) + 세대원 정보 점검.  node test/aws-server.mjs 8799  를 새로 띄운 뒤 실행 */
const B = process.env.BASE || 'http://localhost:8799'; if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(B)) throw new Error('시험 서버에서만 돌립니다');
let bad = 0;
const jar = () => { let c = {}; return async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); for (const x of r.headers.getSetCookie()) { const [kv] = x.split(';'), i = kv.indexOf('='); c[kv.slice(0, i)] = kv.slice(i + 1); } let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const P = { name: '김세대', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true };
const h = jar(), m = jar(), old = jar(), ad = jar(), anon = jar();
const F = [{ name: '이배우', rel: '배우자', birth: '19820505', phone: '010-5555-6666' }, { name: '김자녀', rel: '자녀', birth: '', phone: '' }];

let r = await h('POST', 'signup', { ...P, id: 'fhead', password: 'pass12345', role: 'head' }); ok('세대주로 가입', r.s === 200 && r.j.user.role === 'head' && r.j.user.family.length === 0, r);
r = await m('POST', 'signup', { ...P, name: '박세대', phone: '010-3333-4444', id: 'fmemb', password: 'pass12345', role: 'member' }); ok('세대원으로 가입', r.s === 200 && r.j.user.role === 'member', r);
r = await old('POST', 'signup', { ...P, name: '최예전', phone: '010-7777-8888', id: 'fold1', password: 'pass12345' }); ok('세대 구분 없이 가입(예전 방식)도 됨, 빈 값', r.s === 200 && r.j.user.role === '', r);
r = await anon('POST', 'signup', { ...P, name: '이상한', phone: '010-2222-9999', id: 'fbad1', password: 'pass12345', role: 'admin' }); ok('이상한 세대 구분 거절', r.s === 400, r);

r = await anon('POST', 'family', { family: F, agree: true }); ok('로그인 없이 세대원 저장 거절', r.s === 401, r);
r = await m('POST', 'family', { family: F, agree: true }); ok('세대원 계정은 세대원 정보 못 적음', r.s === 403, r);
r = await old('POST', 'family', { family: F, agree: true }); ok('세대 구분 안 고른 계정도 못 적음', r.s === 403, r);
r = await h('POST', 'family', { family: F }); ok('동의 체크 없으면 거절', r.s === 400, r);
r = await h('POST', 'family', { family: F, agree: true }); ok('세대주가 세대원 2명 저장', r.s === 200 && r.j.user.family.length === 2 && r.j.user.family[0].phone === '010-5555-6666', r);
r = await h('GET', 'boot'); ok('다시 열어도 세대원 정보가 나옴', r.j.user.role === 'head' && r.j.user.family[1].name === '김자녀', r.j.user);
r = await m('GET', 'boot'); ok('다른 회원에게는 안 보임', r.j.user.family.length === 0, r.j.user);
for (const [n, f] of [['이름 없음', [{ name: '', rel: '자녀' }]], ['관계 없음', [{ name: '김', rel: '' }]], ['목록에 없는 관계', [{ name: '김', rel: '<b>x</b>' }]], ['생년월일 형식', [{ name: '김', rel: '자녀', birth: '1234' }]], ['연락처 형식', [{ name: '김', rel: '자녀', phone: '02-123' }]], ['9명', Array.from({ length: 9 }, (_, i) => ({ name: '김' + i, rel: '자녀' }))], ['목록이 아님', 'x']]) {
  r = await h('POST', 'family', { family: f, agree: true }); ok('잘못된 세대원 거절: ' + n, r.s === 400, r);
}
r = await h('POST', 'family', { family: [{ name: '<img src=x onerror=1>', rel: '기타', extra: 'zz' }], agree: true }); ok('모르는 칸은 버리고 글자 그대로 저장', r.s === 200 && Object.keys(r.j.user.family[0]).join() === 'name,rel,birth,phone', r);
r = await h('POST', 'family', { family: F, agree: true });
r = await h('POST', 'signout', {}); r = await h('POST', 'signin', { id: 'fhead', password: 'pass12345' }); ok('다시 로그인해도 세대 구분·세대원 유지', r.j.user.role === 'head' && r.j.user.family.length === 2, r);

// 관리자: 목록에는 가려서, 보기·엑셀에는 그대로 (기록 남음)
r = await ad('POST', 'admin/login', { password: 'local-test-1234' }); ok('관리자 로그인', r.s === 200, r);
r = await ad('GET', 'admin/users'); let row = r.j.find((x) => x.id === 'fhead');
ok('관리자 목록: 세대 구분 표시', row.role === 'head' && r.j.find((x) => x.id === 'fmemb').role === 'member' && r.j.find((x) => x.id === 'fold1').role === '', r.j);
ok('관리자 목록: 세대원 연락처·생년월일 가림', row.family.length === 2 && row.family[0].phone === '010-****-6666' && row.family[0].birth === '1982****' && row.family[1].phone === '', row);
r = await ad('POST', 'admin/reveal', { kind: 'user', key: 'fhead' }); ok('보기: 세대원 정보 그대로', r.j.family[0].phone === '010-5555-6666', r);
r = await ad('POST', 'admin/export', { kind: 'users', keys: ['fhead', 'fmemb'], reason: '시험' }); ok('엑셀: 세대 구분·세대원 포함', r.j.find((x) => x.id === 'fhead').family.length === 2 && r.j.find((x) => x.id === 'fmemb').role === 'member', r);
r = await anon('GET', 'admin/users'); ok('관리자 아니면 회원 목록 못 봄', r.s === 401, r);

// 세대 구분 바꾸기
r = await old('POST', 'me', { ...P, name: '최예전', phone: '010-7777-8888', role: 'head' }); ok('예전 회원이 세대주로 고름', r.s === 200 && r.j.user.role === 'head', r);
r = await old('POST', 'me', { ...P, name: '최예전', phone: '010-7777-8888' }); ok('세대 구분 없이 내 정보 저장해도 그대로', r.j.user.role === 'head', r);
r = await h('POST', 'me', { ...P, role: 'member' }); ok('세대원으로 바꾸면 세대원 정보 삭제', r.s === 200 && r.j.user.role === 'member' && r.j.user.family.length === 0, r);
r = await h('POST', 'me', { ...P, role: 'head' }); ok('다시 세대주로 바꿔도 지운 정보는 안 돌아옴', r.j.user.role === 'head' && r.j.user.family.length === 0, r);

// 탈퇴·삭제하면 세대원 정보도 지워지고, 같은 아이디로 다시 가입해도 안 딸려 온다
r = await h('POST', 'family', { family: F, agree: true });
r = await h('POST', 'withdraw', { password: 'pass12345' }); ok('탈퇴', r.s === 200, r);
const h2 = jar(); r = await h2('POST', 'signup', { ...P, id: 'fhead', password: 'pass12345', role: 'head' }); ok('같은 아이디로 다시 가입: 예전 세대원 정보 없음', r.s === 200 && r.j.user.family.length === 0, r);
r = await h2('POST', 'family', { family: F, agree: true });
r = await ad('POST', 'admin/remove-user', { id: 'fhead' }); ok('관리자가 회원 삭제', r.s === 200, r);
const h3 = jar(); r = await h3('POST', 'signup', { ...P, id: 'fhead', password: 'pass12345', role: 'member' }); ok('삭제 뒤 다시 가입: 세대원 정보 없음', r.s === 200 && r.j.user.family.length === 0, r);
r = await h3('POST', 'me', { ...P, role: 'head' }); ok('세대주로 바꿔도 예전 정보 없음', r.j.user.family.length === 0, r);
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
