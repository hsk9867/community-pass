/* 운영 서버 점검: 시험 회원으로 가입·신청·취소·탈퇴 (끝나면 시험 신청 1건을 DB 에서 지울 것) */
const B = process.argv[2]; let c = '';
const f = async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), cookie: c }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) c = s.split(';')[0]; const t = await r.text(); console.log(r.status, m, p, t.slice(0, 160)); return t; };
const id = 'zztest' + Date.now() % 1e6, u = { name: '점검용', dong: '999', ho: '999', phone: '010-0000-0000', birth: '', agree: true };
await f('POST', 'signup', { ...u, id, password: 'Check-2026x' }); c = '';
await f('POST', 'signin', { id, password: 'wrong-one' }); await f('POST', 'signin', { id, password: 'Check-2026x' });
const r = JSON.parse(await f('POST', 'apply', { ...u, itemId: 'golf-1', qty: 1, agreeTerms: true }));
await f('POST', 'cancel', { no: r.no }); await f('GET', 'my-apps'); await f('POST', 'withdraw', { password: 'Check-2026x' }); await f('GET', 'my-apps');
await f('POST', 'admin/login', { password: '0000' });
