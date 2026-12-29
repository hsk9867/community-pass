/* 상담·체험 신청(PT 상담·필라테스 상담·무료체험) 점검.  node test/aws-server.mjs 8799  를 새로 띄운 뒤 실행 */
const B = process.env.BASE || 'http://localhost:8799'; if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(B)) throw new Error('시험 서버에서만 돌립니다');
const D = 'js-homesquare.kr'; let bad = 0;
const jar = (host, extra = {}) => { let c = {}; return async (m, p, b) => { const r = await fetch(B + (p.startsWith('/') ? p : '/api/' + p), { method: m, redirect: 'manual', headers: { ...(b ? { 'content-type': 'application/json' } : {}), ...(host ? { 'x-site-host': host } : {}), ...extra, cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach((x) => { const [kv] = x.split(';'), i = kv.indexOf('='); if (kv.slice(i + 1)) c[kv.slice(0, i)] = kv.slice(i + 1); else delete c[kv.slice(0, i)]; }); let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch { /* 글 */ } return { s: r.status, j, t }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const H2 = '2.' + D, H3 = '3.' + D, sup = jar('pass.' + D);
let r = await sup('POST', 'super/login', { password: 'super-test-1234' }); ok('통합관리자 로그인', r.s === 200, r);
await sup('POST', 'super/admin-password', { site: 's2', next: 'branch-two-pass-1' }); await sup('POST', 'super/admin-password', { site: 's3', next: 'branch-three-pw-1' });
const ip = (n) => ({ 'cf-connecting-ip': '10.9.0.' + n });
const v = jar(H2, ip(1));
const good = { kind: 'pt', name: '홍길동', phone: '010-1234-5678', memo: '저녁 7시 이후', agree: true };
r = await v('POST', 'consult', good); ok('로그인 없이 PT 상담 접수', r.s === 200 && r.j.kindName === 'PT 상담', r);
r = await v('POST', 'consult', good); ok('같은 연락처·같은 종류 하루 안 중복 거절', r.s === 400 && /이미 접수/.test(r.j.error), r);
r = await v('POST', 'consult', { ...good, kind: 'pilates' }); ok('필라테스 상담 접수', r.s === 200 && r.j.kindName === '필라테스 상담', r);
r = await v('POST', 'consult', { ...good, kind: 'trial', phone: '01099998888' }); ok('무료체험 신청 접수', r.s === 200 && r.j.kindName === '무료체험 신청', r);
const w = jar(H2, ip(2));
for (const [n, body] of [['없는 종류', { ...good, kind: 'golf' }], ['__proto__ 종류', { ...good, kind: '__proto__' }], ['이름 없음', { ...good, name: ' ' }], ['엉터리 연락처', { ...good, phone: '1234' }], ['동의 안 함', { ...good, agree: false }], ['빈 내용', {}]]) { r = await w('POST', 'consult', body); ok('거절: ' + n, r.s === 400, r); }
r = await w('POST', 'consult', { ...good, phone: '01011112222', name: '<img src=x onerror=alert(1)>'.repeat(3), memo: 'ㄱ'.repeat(900) }); ok('긴 이름·긴 글은 잘라서 받음', r.s === 200, r);
r = await fetch(B + '/api/consult', { method: 'POST', headers: { 'content-type': 'application/json', 'x-site-host': H2, origin: 'https://evil.example', ...ip(3) }, body: JSON.stringify({ ...good, phone: '01033334444' }) }); ok('다른 사이트에서 보낸 접수 거절', r.status === 403, r.status);
r = await v('GET', 'admin/consults'); ok('로그인 없이 목록 못 봄', r.s === 401, r);
r = await v('POST', 'admin/reveal', { kind: 'consult', key: 'cs:1-x' }); ok('로그인 없이 연락처 못 봄', r.s === 401, r);

const a = jar(H2); r = await a('POST', 'admin/login', { password: 'branch-two-pass-1' }); ok('2번 관리자 로그인', r.s === 200, r);
r = await a('GET', 'admin/consults'); const L = r.j || [];
ok('관리자 목록 4건', r.s === 200 && L.length === 4, r);
ok('연락처는 가려서 옴', L.every((x) => /^010-\*{4}-\d{4}$/.test(x.phone)) && !r.t.includes('12345678'), L);
ok('이름 20자·글 200자로 잘림', L.some((x) => x.name.length === 20) && L.every((x) => x.memo.length <= 200), L);
const one = L.find((x) => x.kind === 'pt' && x.name === '홍길동');
ok('종류 이름·상태·시각', one && one.kindName === 'PT 상담' && one.status === '신청' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(one.at) && one.memo === '저녁 7시 이후', one);
r = await a('POST', 'admin/reveal', { kind: 'consult', key: one.key }); ok('보기: 전체 연락처', r.s === 200 && r.j.phone === '01012345678', r);
r = await a('GET', 'admin/logs'); ok('보기는 기록에 남음', (r.j || []).some((x) => x.action === '연락처 보기' && /상담 PT 상담 \(홍길동\)/.test(x.detail)), r.j && r.j.slice(0, 3));
r = await a('POST', 'admin/consult-status', { key: one.key, status: '확정' }); ok('없는 상태 거절', r.s === 400, r);
r = await a('POST', 'admin/consult-status', { key: one.key, status: '연락완료' }); ok('연락 완료로 바꿈', r.s === 200, r);
r = await a('GET', 'admin/consults'); ok('바뀐 상태 반영, 다른 값은 그대로', r.j.find((x) => x.key === one.key).status === '연락완료' && r.j.find((x) => x.key === one.key).memo === '저녁 7시 이후' && r.j.length === 4, r.j);
r = await v('POST', 'consult', good); ok('연락 완료 뒤에는 다시 접수 가능', r.s === 200, r);
for (const key of ['content', 'admin_pw', 'hh:someone', "cs:1' OR '1'='1", 'cs:1234567890123-zzzzzzzz', '']) {
  r = await a('POST', 'admin/consult-remove', { key }); const r2 = await a('POST', 'admin/reveal', { kind: 'consult', key }); const r3 = await a('POST', 'admin/consult-status', { key, status: '연락완료' });
  ok('다른 설정 줄은 못 건드림: ' + (key || '(빈 값)'), r.s === 404 && r2.s === 404 && r3.s === 404, [r, r2, r3]);
}
r = await a('GET', 'admin/me'); ok('관리자 로그인 그대로(비밀번호 줄 안 지워짐)', r.s === 200, r);
r = await jar(H2)('POST', 'admin/login', { password: 'branch-two-pass-1' }); ok('관리자 비밀번호 그대로', r.s === 200, r);

// 다른 단지와 섞이지 않음
const a3 = jar(H3); await a3('POST', 'admin/login', { password: 'branch-three-pw-1' });
r = await a3('GET', 'admin/consults'); ok('3번 단지 목록은 비어 있음', r.s === 200 && r.j.length === 0, r);
r = await a3('POST', 'admin/reveal', { kind: 'consult', key: one.key }); ok('3번 관리자는 2번 신청 못 봄', r.s === 404, r);
r = await a3('POST', 'admin/consult-remove', { key: one.key }); ok('3번 관리자는 2번 신청 못 지움', r.s === 404, r);
r = await a('POST', 'admin/consult-remove', { key: one.key }); ok('삭제', r.s === 200, r);
r = await a('GET', 'admin/consults'); ok('삭제 반영', r.j.length === 4 && !r.j.some((x) => x.key === one.key), r.j);

// 공개 화면 자료에 상담 내용이 새지 않음
r = await jar(H2)('GET', 'boot'); ok('공개 자료에 연락처 없음', r.s === 200 && !/0101234|0109999|홍길동/.test(r.t), r.t.slice(0, 200));

// 한 회선 1시간 5건 제한
const s = jar(H3, ip(9)); let last;
for (let i = 0; i < 6; i++) last = await s('POST', 'consult', { ...good, phone: '0105555000' + i });
ok('한 회선에서 6번째는 막힘', last.s === 429, last);
r = await jar(H3, ip(10))('POST', 'consult', { ...good, phone: '01066660000' }); ok('다른 회선은 접수됨', r.s === 200, r);

// 기본 설정에서 끄면 접수 안 받음
r = await a3('POST', 'admin/content', { content: { site: { consult: false }, items: [] } }); ok('3번 단지: 신청 버튼 끔', r.s === 200, r);
r = await jar(H3, ip(11))('POST', 'consult', { ...good, phone: '01077770000' }); ok('끈 단지는 접수 거절', r.s === 400 && /받지 않습니다/.test(r.j.error), r);
r = await jar(H2, ip(12))('POST', 'consult', { ...good, phone: '01077770000' }); ok('다른 단지는 계속 접수', r.s === 200, r);
// 로그인한 회원이 낸 신청은 마이페이지에서 보인다
const m1 = jar(H2, ip(20)), m2 = jar(H2, ip(21));
await m1('POST', 'signup', { agree: true, id: 'csmember1', password: 'test-pass-1234', name: '회원하나', dong: '101', ho: '101', phone: '01088880001', birth: '', role: 'member' });
await m2('POST', 'signup', { agree: true, id: 'csmember2', password: 'test-pass-1234', name: '회원둘', dong: '101', ho: '102', phone: '01088880002', birth: '', role: 'member' });
r = await m1('GET', 'my-consults'); ok('처음에는 내 상담 신청 없음', r.s === 200 && r.j.length === 0, r);
r = await m1('POST', 'consult', { kind: 'trial', name: '회원하나', phone: '01088880001', memo: '', agree: true }); ok('로그인한 회원 무료체험 접수', r.s === 200, r);
r = await m1('GET', 'my-consults'); ok('마이페이지에 내 신청이 보임(연락처·메모 없음)', r.s === 200 && r.j.length === 1 && r.j[0].kindName === '무료체험 신청' && r.j[0].status === '신청' && !('phone' in r.j[0]) && !('memo' in r.j[0]) && !('key' in r.j[0]), r);
r = await m2('GET', 'my-consults'); ok('다른 회원에게는 안 보임', r.s === 200 && r.j.length === 0, r);
r = await jar(H2, ip(22))('GET', 'my-consults'); ok('로그인 없으면 빈 목록', r.s === 200 && r.j.length === 0, r);
r = await m1('POST', 'withdraw', { password: 'test-pass-1234' }); ok('회원 탈퇴', r.s === 200, r);
const m3 = jar(H2, ip(23)); await new Promise((z) => setTimeout(z, 1100));
r = await m3('POST', 'signup', { agree: true, id: 'csmember1', password: 'test-pass-1234', name: '새사람', dong: '103', ho: '101', phone: '01088880003', birth: '', role: 'member' }); ok('같은 아이디로 새 가입', r.s === 200, r);
r = await m3('GET', 'my-consults'); ok('탈퇴 뒤 같은 아이디로 새로 가입한 사람에게는 안 보임', r.s === 200 && r.j.length === 0, r);
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
