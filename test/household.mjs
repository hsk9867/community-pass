/* 세대 요금 한 번(세대원 결제 없음) + 4인 이상 가족 유지 기간 점검.  TEST_HOOK=1 node test/aws-server.mjs 8799  를 새로 띄운 뒤 실행 */
const B = process.env.BASE || 'http://localhost:8799'; if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(B)) throw new Error('시험 서버에서만 돌립니다');
const D = 'js-homesquare.kr'; let bad = 0; await import('../js/data.js'); const DEF = globalThis.CP_DEFAULTS;
const jar = (host) => { let c = {}; return async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), 'x-site-host': host, cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); (r.headers.getSetCookie() || []).forEach((x) => { const [kv] = x.split(';'), i = kv.indexOf('='); c[kv.slice(0, i)] = kv.slice(i + 1); }); let j = null; try { j = await r.json(); } catch { /* */ } return { s: r.status, j }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const back = (days) => fetch(B.replace(/:(\d+)$/, (m, p) => ':' + (+p + 1000)) + '/?days=' + days);
const H = '2.' + D, sup = jar('pass.' + D), ad = jar(H);
await sup('POST', 'super/login', { password: 'super-test-1234' }); await sup('POST', 'super/admin-password', { site: 's2', next: 'branch-two-pass-1' });
let r = await ad('POST', 'admin/login', { password: 'branch-two-pass-1' }); ok('관리자 로그인', r.s === 200, r);
r = await ad('POST', 'admin/content', { content: { site: { ...DEF.site, keepMonths: 6, keepMonthsBig: 12 }, items: DEF.items, notice: DEF.notice, refund: DEF.refund, faqs: DEF.faqs } }); ok('유지 기간 6개월 / 4인 이상 12개월 저장', r.s === 200, r);
const fam = ['배우자', '자녀', '자녀', '부모'].map((rel, k) => ({ name: '가족' + (k + 1), rel, birth: '', phone: '' }));
const u = jar(H); r = await u('POST', 'signup', { agree: true, id: 'househead1', password: 'test-pass-1234', name: '세대주', dong: '101', ho: '1203', phone: '01040000001', birth: '', role: 'head', family: fam, familyAgree: true }); ok('세대주 가입(세대원 4명)', r.s === 200 && r.j.user.family.length === 4, r);
const P = { agree: true, agreeTerms: true, dong: '101', ho: '1203', phone: '01040000001', birth: '', memo: '' };
r = await u('POST', 'apply', { ...P, itemId: 'gym-family', name: '세대주' }); ok('세대주 신청: 금액 부과', r.s === 200 && r.j.amount === 30000, r);
r = await u('POST', 'apply', { ...P, itemId: 'gym-family', name: '가족1', amount: 30000, price: 1 }); ok('세대원 신청: 금액 0 (결제 없음)', r.s === 200 && r.j.amount === 0 && r.j.price === 30000, r);
r = await u('POST', 'apply', { ...P, itemId: 'gym-family', name: '남의이름' }); ok('세대원 목록에 없는 이름은 금액 부과', r.s === 200 && r.j.amount === 30000, r);
r = await u('POST', 'apply', { ...P, itemId: 'golf-1', name: '가족1' }); ok('결제 줄이 없는 이용권은 세대원 신청이 결제 줄이 됨', r.s === 200 && r.j.amount === 30000, r); const golfNo = r.j.no;
r = await u('POST', 'apply', { ...P, itemId: 'golf-1', name: '가족2' }); ok('그 뒤 세대원은 금액 0', r.s === 200 && r.j.amount === 0, r);
r = await ad('GET', 'admin/apps'); const rows = r.j.filter((a) => a.userId === 'househead1');
ok('관리자 목록: 결제 3건(9만원) + 결제 없음 2건', rows.length === 5 && rows.filter((a) => a.amount > 0).length === 3 && rows.reduce((s, a) => s + a.amount, 0) === 90000, rows.map((a) => [a.name, a.amount]));
ok('관리자 목록: 세대주·세대원 표시', rows.find((a) => a.name === '세대주').who === '세대주' && rows.filter((a) => a.who === '세대원').length === 3 && rows.find((a) => a.name === '남의이름').who === '', rows.map((a) => [a.name, a.who]));
r = await ad('POST', 'admin/export', { kind: 'apps', keys: rows.map((a) => a.no), reason: '시험' }); ok('엑셀 자료에도 세대원 금액 0, 단가는 남음', r.s === 200 && r.j.filter((a) => a.amount === 0 && a.price === 30000).length === 2 && r.j.filter((a) => a.who === '세대원').length === 3, r.j && r.j.map((a) => [a.name, a.amount, a.price]));
// 세대원으로 가입한 회원·세대 구분 없는 회원은 해당 없음
const m = jar(H); await m('POST', 'signup', { agree: true, id: 'housememb1', password: 'test-pass-1234', name: '세대원회원', dong: '102', ho: '301', phone: '01040000002', birth: '', role: 'member' });
r = await m('POST', 'apply', { ...P, itemId: 'gym-family', name: '세대원회원', phone: '01040000002' }); r = await m('POST', 'apply', { ...P, itemId: 'gym-family', name: '가족1', phone: '01040000002' }); ok('세대주가 아닌 회원은 가족 이름으로 신청해도 금액 부과', r.s === 200 && r.j.amount === 30000, r);
// 결제 줄이 취소되면 다음 세대원 신청이 결제 줄이 된다
r = await ad('POST', 'admin/status', { no: golfNo, status: '취소' }); r = await u('POST', 'apply', { ...P, itemId: 'golf-1', name: '가족3' }); ok('결제 줄이 취소된 뒤 세대원 신청은 금액 부과', r.s === 200 && r.j.amount === 30000, r);

// 유지 기간: 헬스(gym)는 이용자 3명(세대주·가족1·남의이름) → 6개월
const exp = (n) => { const d = new Date(Date.now() + 9 * 3600000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0)).getUTCDate()))).toISOString().slice(0, 10); };
r = await u('GET', 'my-apps'); let g = r.j.find((a) => a.itemId === 'gym-family' && a.name === '세대주'); ok('3명: 해지 가능일 = 6개월 뒤', g.cancelFrom === exp(6), g.cancelFrom);
r = await u('POST', 'apply', { ...P, itemId: 'gym-family', name: '가족2' }); ok('4번째 이용자 신청(금액 0)', r.s === 200 && r.j.amount === 0, r); const fourth = r.j.no;
r = await u('GET', 'my-apps'); g = r.j.find((a) => a.no === g.no); ok('4명: 해지 가능일 = 12개월 뒤', g.cancelFrom === exp(12), g.cancelFrom);
ok('다른 시설(골프 2명)은 6개월 그대로', r.j.find((a) => a.cat === 'golf' && a.status === '신청').cancelFrom === exp(6), r.j.filter((a) => a.cat === 'golf'));
r = await u('POST', 'cancel', { no: g.no, reason: 'x' }); ok('4명: 해지 신청 거절 문구에 12개월', r.s === 400 && /12개월/.test(r.j.error) && r.j.error.includes(exp(12)), r);
await back(200); r = await u('POST', 'cancel', { no: g.no, reason: 'x' }); ok('200일 뒤(6개월 지남): 4명이면 아직 거절', r.s === 400, r);
r = await ad('POST', 'admin/status', { no: fourth, status: '취소' }); r = await u('GET', 'my-apps'); ok('한 명이 취소돼 3명이 되면 6개월 기준(이미 지남)', r.j.find((a) => a.no === g.no).cancelFrom === '', r.j.find((a) => a.no === g.no));
r = await ad('POST', 'admin/status', { no: fourth, status: '확정' }); await back(170); r = await u('POST', 'cancel', { no: g.no, reason: '기간 만료' }); ok('370일 뒤(12개월 지남): 4명도 해지 신청 접수', r.s === 200, r);
// 4인 이상 기간을 안 정한 단지는 기본 기간만
const H3 = '3.' + D, u3 = jar(H3); await sup('POST', 'super/admin-password', { site: 's3', next: 'branch-three-pw-1' }); const ad3 = jar(H3); await ad3('POST', 'admin/login', { password: 'branch-three-pw-1' });
await ad3('POST', 'admin/content', { content: { site: { ...DEF.site, keepMonths: 6 }, items: DEF.items, notice: DEF.notice, refund: DEF.refund, faqs: DEF.faqs } });
await u3('POST', 'signup', { agree: true, id: 'househead3', password: 'test-pass-1234', name: '세대주', dong: '101', ho: '1203', phone: '01040000003', birth: '', role: 'head', family: fam, familyAgree: true });
for (const n of ['세대주', '가족1', '가족2', '가족3']) await u3('POST', 'apply', { ...P, itemId: 'gym-family', name: n, phone: '01040000003' });
r = await u3('GET', 'my-apps'); ok('4인 이상 기간을 안 정한 단지: 4명이어도 6개월', r.j.length === 4 && r.j.every((a) => a.cancelFrom === exp(6)), r.j.map((a) => a.cancelFrom));
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
