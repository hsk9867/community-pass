/* 해지신청서 + 최초 가입 유지 기간 점검.  TEST_HOOK=1 node test/aws-server.mjs 8799  를 새로 띄운 뒤 실행 */
const B = process.env.BASE || 'http://localhost:8799'; if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(B)) throw new Error('시험 서버에서만 돌립니다');
const HOOK = B.replace(/:(\d+)$/, (m, p) => ':' + (+p + 1000)); let bad = 0;
const jar = () => { let c = {}; return async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), cookie: Object.entries(c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined }); for (const x of r.headers.getSetCookie()) { const [kv] = x.split(';'), i = kv.indexOf('='); c[kv.slice(0, i)] = kv.slice(i + 1); } let j = null; try { j = await r.json(); } catch {} return { s: r.status, j }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x)); if (!c) bad++; };
const back = (days) => fetch(HOOK + '/?days=' + days).then((r) => r.text());
const u = jar(), ad = jar(), p = { name: '김해지', dong: '101', ho: '1203', phone: '010-1111-2222', birth: '', agree: true, agreeTerms: true };
let r = await u('POST', 'signup', { ...p, id: 'canc1', password: 'pass12345' }); ok('가입', r.s === 200, r);
r = await u('POST', 'apply', { ...p, itemId: 'gym-family' }); const gym = r.j.no; ok('헬스 신청', r.s === 200, r);

// 1) 유지 기간이 없는 단지(기본값 0): 바로 해지 신청 가능, 신청서 내용이 메모에 남는다
r = await u('GET', 'my-apps'); ok('제한 없는 단지: 잠금 표시 없음', r.j[0].cancelFrom === '', r.j[0]);
r = await u('POST', 'cancel', { no: gym, want: '2027-01-31', reason: '이사 <b>예정</b>' }); ok('해지 신청 접수', r.s === 200, r);
r = await u('GET', 'my-apps'); ok('상태 취소요청 + 희망일·사유 기록', r.j[0].status === '취소요청' && /\[해지신청 \d{4}-\d{2}-\d{2}\] 희망일 2027-01-31 · 사유: 이사/.test(r.j[0].memo), r.j[0]);
r = await u('POST', 'cancel', { no: gym, want: '2027-02-28', reason: '다시' }); r = await u('GET', 'my-apps'); ok('이미 접수된 건은 다시 못 냄(기록 그대로)', !/2027-02-28/.test(r.j[0].memo), r.j[0]);

// 2) 관리자가 유지 기간 6개월로 설정
r = await ad('POST', 'admin/login', { password: 'local-test-1234' }); ok('관리자 로그인', r.s === 200, r);
r = await u('GET', 'boot'); const C = r.j.content || {}; const D = (await import('../js/data.js'), globalThis.CP_DEFAULTS);
const content = { site: { ...D.site, ...(C.site || {}), keepMonths: 6 }, items: C.items || D.items, notice: C.notice || D.notice || [], refund: C.refund || D.refund || [], faqs: C.faqs || D.faqs || [] };
r = await ad('POST', 'admin/content', { content }); ok('유지 기간 6개월 저장', r.s === 200, r);
r = await u('POST', 'apply', { ...p, itemId: 'golf-1' }); const golf = r.j.no; ok('골프 신청', r.s === 200, r);
r = await u('GET', 'my-apps'); const g = r.j.find((a) => a.no === golf); ok('처음 가입한 시설: 해지 가능일 표시', /^\d{4}-\d{2}-\d{2}$/.test(g.cancelFrom), g);
const d = new Date(Date.now() + 9 * 3600000); const exp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 6, Math.min(d.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 7, 0)).getUTCDate()))).toISOString().slice(0, 10);
ok('해지 가능일 = 신청일 + 6개월 (' + exp + ')', g.cancelFrom === exp, g.cancelFrom);
r = await u('POST', 'cancel', { no: golf, want: '2027-01-31', reason: '그냥' }); ok('6개월 전 해지 신청 거절 + 안내', r.s === 400 && /6개월/.test(r.j.error || r.j.message || JSON.stringify(r.j)) && JSON.stringify(r.j).includes(exp), r);
r = await u('GET', 'my-apps'); ok('거절된 뒤 상태 그대로', r.j.find((a) => a.no === golf).status === '신청', r.j);
r = await ad('POST', 'admin/status', { no: golf, status: '확정' }); r = await u('POST', 'cancel', { no: golf }); ok('확정 상태여도 6개월 전에는 거절', r.s === 400, r);

// 3) 날짜 경계: 6개월 하루 전까지 막히고, 지나면 열린다
await back(170); r = await u('POST', 'cancel', { no: golf, want: '2027-01-31', reason: 'x' }); ok('170일 지난 시점: 아직 거절', r.s === 400, r);
await back(20); r = await u('GET', 'my-apps'); ok('190일 지난 시점: 잠금 풀림', r.j.find((a) => a.no === golf).cancelFrom === '', r.j);
r = await u('POST', 'cancel', { no: golf, want: '2027-01-31', reason: '기간 만료' }); ok('6개월 뒤 해지 신청 접수', r.s === 200, r);
r = await u('GET', 'my-apps'); ok('접수 상태로 바뀜', r.j.find((a) => a.no === golf).status === '취소요청', r.j);

// 4) 최초 가입만: 같은 시설에 다시 가입하면 제한 없음
r = await ad('POST', 'admin/status', { no: golf, status: '취소' });
r = await u('POST', 'apply', { ...p, itemId: 'golf-1' }); const golf2 = r.j && r.j.no; ok('해지 뒤 재가입', r.s === 200, r);
r = await u('GET', 'my-apps'); ok('재가입은 유지 기간 적용 안 됨', r.j.find((a) => a.no === golf2).cancelFrom === '', r.j);
r = await u('POST', 'cancel', { no: golf2, want: '2027-03-01', reason: '재가입 해지' }); ok('재가입 건은 바로 해지 신청 가능', r.s === 200, r);

// 5) 남의 신청, 관리자 화면
const v = jar(); r = await v('POST', 'signup', { ...p, name: '박남', phone: '010-9999-8888', id: 'canc2', password: 'pass12345' });
r = await u('POST', 'apply', { ...p, itemId: 'locker-2612' }); const lk = r.j.no; await back(400);
r = await v('POST', 'cancel', { no: lk, want: '2027-01-01', reason: '남의 것' }); r = await u('GET', 'my-apps'); ok('남의 이용권 해지 신청 불가', r.j.find((a) => a.no === lk).status === '신청', r.j);
r = await ad('GET', 'admin/apps'); ok('관리자 신청 목록에 해지 사유 보임', r.j.some((a) => a.no === golf2 && /재가입 해지/.test(a.memo)), r.j.slice(0, 2));
r = await ad('POST', 'admin/content', { content: { ...content, quick: [{ label: '해지신청서', to: 'cancel', art: 'list' }] } }); ok('바로가기에 해지신청서 버튼 저장', r.s === 200, r);
r = await fetch(B + '/cancel.html'); ok('해지신청서 화면 열림', r.status === 200 && /data-page="cancel"/.test(await r.text()));
console.log(bad ? bad + '개 실패' : '모두 통과'); process.exit(bad ? 1 : 0);
