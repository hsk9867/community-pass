/* 단지(지점) 목록 — 접속한 주소로 단지를 정한다.
   · 1번 = 불당마을 동일하이빌 (기존 pass.js-homesquare.kr 도 같은 단지)
   · 2~28번 = 이름이 정해지기 전 임시 단지 (아파트2 … 아파트28), 주소도 임시로 번호
   단지 이름·주소가 정해지면 아래 NAMES / HOSTS 에 적고 wrangler.jsonc 의 routes 에 주소를 더한 뒤 배포한다.
   회원·신청·설정은 모두 같은 표(cps_*)에 들어가고 site 칸으로 나뉜다 (scope() 가 모든 질의에 site 조건을 붙인다). */
export const BASE = 'js-homesquare.kr';
export const COUNT = 28;
export const FIRST = '불당마을 동일하이빌';
const NAMES = { 1: FIRST };                       // 번호: 단지 이름 (없으면 '아파트N')
const HOSTS = { 1: ['pass.' + BASE] };            // 번호: 추가 주소 (임시 주소 N.js-homesquare.kr 은 늘 열려 있음)
export const SITES = Array.from({ length: COUNT }, (_, i) => {
  const n = i + 1;
  return { key: 's' + n, n, name: NAMES[n] || '아파트' + n, hosts: [n + '.' + BASE, ...(HOSTS[n] || [])] };
});
export function siteOf(hostname) {
  const m = /^(\d+)\./.exec(hostname);
  return SITES.find((s) => s.hosts.includes(hostname)) || (m && SITES[+m[1] - 1]) || SITES[0];
}

/* 한 단지의 자료만 보이게 감싼 DB. 표 이름 cp_ → cps_, 모든 질의에 site 조건을 붙인다. */
export function scope(sql, key) {
  if (!/^[a-z0-9]+$/.test(key)) throw new Error('bad site');
  let s = sql.replace(/\bcp_/g, 'cps_');
  const lit = `'${key}'`;
  if (/^\s*INSERT\b/i.test(s)) {
    s = s.replace(/(INSERT INTO \w+\s*)\(/i, '$1(site,').replace(/VALUES\s*\(/i, `VALUES(${lit},`).replace(/ON CONFLICT\((\w+)\)/i, 'ON CONFLICT(site,$1)');
    return s;
  }
  if (/\bWHERE\b/i.test(s)) return s.replace(/\bWHERE\b/gi, `WHERE site=${lit} AND`);
  const m = /\b(GROUP BY|ORDER BY|LIMIT)\b/i.exec(s);
  return m ? s.slice(0, m.index) + `WHERE site=${lit} ` + s.slice(m.index) : s + ` WHERE site=${lit}`;
}
export const siteDb = (db, key) => ({ prepare: (sql) => db.prepare(scope(sql, key)), batch: (list) => db.batch(list) });
