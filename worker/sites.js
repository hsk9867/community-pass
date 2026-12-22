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

/* 본사 통합관리자가 정한 단지 주소 (2026-12-22). cps_settings 의 site='hq', k='sub:s5', v='앞글자' 로 둔다.
   번호 주소(N.js-homesquare.kr)는 늘 열려 있고, 여기 정한 주소가 하나 더 열린다. 30초 동안 기억해 둔다. */
export const RESERVED = ['www', 'pass', 'api', 'admin', 'super', 'hq', 'mail', 'ftp', 'ns1', 'ns2', 'm', 'dev', 'test', 'staging', 'app', 'cdn', 'static'];
export const PASS_THROUGH = ['www'];             // 다른 사이트가 쓰는 주소: 그대로 넘긴다
/* 단지 목록 (2026-12-22 본사가 추가·삭제). cps_settings 의 site='hq', k='sites', v={ next, list:[{n,name}] }.
   저장한 적이 없으면 위의 기본 28곳. 번호는 다시 쓰지 않는다(지운 단지의 자료와 섞이지 않게). 30초 동안 기억해 둔다. */
let regCache = { at: 0, reg: null };
const toSite = (x) => ({ key: 's' + x.n, n: x.n, name: x.name, hosts: [x.n + '.' + BASE, ...(HOSTS[x.n] || [])] });
export async function registry(raw) {            // { next, sites: [...] }
  if (regCache.reg && Date.now() - regCache.at < 30000) return regCache.reg;
  const r = await raw.prepare("SELECT v FROM cps_settings WHERE site='hq' AND k='sites'").first();
  let reg = { next: COUNT + 1, sites: SITES };
  try { if (r && r.v) { const j = JSON.parse(r.v); reg = { next: j.next, sites: j.list.map(toSite) }; } } catch { /* 깨졌으면 기본 목록 */ }
  regCache = { at: Date.now(), reg }; return reg;
}
export const saveRegistry = async (raw, reg) => {
  await raw.prepare("INSERT INTO cps_settings(site,k,v) VALUES('hq','sites',?) ON CONFLICT(site,k) DO UPDATE SET v=excluded.v").bind(JSON.stringify({ next: reg.next, list: reg.sites.map((s) => ({ n: s.n, name: s.name })) })).run();
  regCache.at = 0;
};
export const forgetSites = () => { regCache.at = 0; subCache.at = 0; };
let subCache = { at: 0, map: {} };
export const forgetSubs = () => { subCache.at = 0; };
export async function subs(raw) {                // { s5: 'hanbit', ... }
  if (Date.now() - subCache.at < 30000) return subCache.map;
  const r = await raw.prepare("SELECT k, v FROM cps_settings WHERE site='hq' AND k LIKE 'sub:%'").all();
  const map = {}; (r.results || []).forEach((x) => { if (x.v) map[x.k.slice(4)] = x.v; });
  subCache = { at: Date.now(), map }; return map;
}
/* 접속한 주소 → 단지. 우리 도메인인데 어느 단지도 아니면 null (없는 주소) */
export async function resolveSite(raw, hostname) {
  const L = (await registry(raw)).sites;
  if (!hostname.endsWith('.' + BASE)) return L[0] || null;              // workers.dev, 시험용 주소 → 첫 단지
  const label = hostname.slice(0, -BASE.length - 1);
  const fixed = L.find((s) => s.hosts.includes(hostname)); if (fixed) return fixed;
  const map = await subs(raw);
  const key = Object.keys(map).find((k) => map[k] === label);
  return L.find((s) => s.key === key) || null;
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
