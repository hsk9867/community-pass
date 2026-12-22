/* 첫 화면 바로가기 버튼 저장 점검: node test/server.mjs (빈 DB) 가 떠 있어야 한다 */
const B = 'http://localhost:8799', D = 'js-homesquare.kr'; let bad = 0;
const jar = (host) => { let ck = ''; return async (m, p, b) => { const r = await fetch(B + '/api/' + p, { method: m, headers: { 'x-site-host': host, origin: 'https://' + host, ...(b ? { 'content-type': 'application/json' } : {}), ...(ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) }; }; };
const ok = (n, c, x) => { console.log(c ? '통과' : '실패', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) bad++; };
const a = jar('1.' + D), other = jar('2.' + D); let r;
r = await a('GET', 'boot'); ok('처음에는 저장된 바로가기 없음 (기본값 사용)', !r.j.content || r.j.content.quick === undefined, r.j.content);
const base = { site: { name: '시험' }, items: [{ id: 'x', cat: 'gym', name: '시험권', price: 1000 }], notice: [], refund: [], faqs: [] };
r = await a('POST', 'admin/content', { content: { ...base, quick: [] } }); ok('로그인 없이는 저장 못 함', r.s === 401, r);
r = await a('POST', 'admin/login', { password: 'local-test-1234' }); ok('관리자 로그인', r.s === 200, r);
const save = (quick) => a('POST', 'admin/content', { content: { ...base, quick } });
for (const [q, why] of [[[{ label: '', to: 'list', art: 'list' }], '이름 없음'], [[{ label: '가', to: 'nowhere', art: 'list' }], '없는 곳'], [[{ label: '가', to: 'cat:nope', art: 'list' }], '없는 시설'],
  [[{ label: '가', to: 'url', url: 'javascript:alert(1)' }], 'javascript 주소'], [[{ label: '가', to: 'url', url: 'http://a.com' }], 'http 주소'], [[{ label: '가', to: 'url', url: 'https://a.com/"><script>' }], '따옴표 든 주소'],
  [[{ label: '가', to: 'url' }], '주소 없음'], [Array.from({ length: 13 }, () => ({ label: '가', to: 'list', art: 'list' })), '13개'], [[null], '빈 값']]) {
  r = await save(q); ok('거절: ' + why, r.s === 400, r);
}
r = await save([{ label: '헬스장', to: 'cat:gym', art: 'gym' }, { label: '공지 카페', to: 'url', url: 'https://cafe.naver.com/test', art: 'weird', extra: 'x' }, { label: '아주아주아주 긴 이름의 버튼입니다', to: 'faq', art: 'sky', url: 'https://x.com' }]);
ok('바로가기 3개 저장', r.s === 200, r);
r = await a('GET', 'boot'); const q = r.j.content.quick;
ok('저장한 대로 나옴', q.length === 3 && q[0].to === 'cat:gym' && q[1].url === 'https://cafe.naver.com/test', q);
ok('모르는 그림은 기본 그림, 모르는 칸은 버림', q[1].art === 'sky' && q[1].extra === undefined, q[1]);
ok('이름 12자로 자름, 주소형이 아니면 주소 버림', q[2].label.length === 12 && q[2].url === undefined, q[2]);
r = await save([]); r = await a('GET', 'boot'); ok('전부 지우면 빈 목록으로 저장', r.s === 200 && Array.isArray(r.j.content.quick) && r.j.content.quick.length === 0, r.j.content);
r = await a('POST', 'admin/content', { content: base }); r = await a('GET', 'boot'); ok('바로가기 없이 저장하면 기본값으로 돌아감', r.j.content.quick === undefined, r.j.content);
r = await other('GET', 'boot'); ok('다른 단지에는 영향 없음', !r.j.content, r.j.content);
console.log(bad ? `\n실패 ${bad}건` : '\n모두 통과'); process.exit(bad ? 1 : 0);
