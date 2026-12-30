/* 커뮤니티 이용권 신청 서버 (Cloudflare Worker + D1)
   - 회원·신청 정보는 서버 DB 에만 저장합니다. 브라우저에는 로그인 쿠키(HttpOnly)만 남습니다.
   - 관리자 비밀번호 확인·잠금·접속 기록도 모두 서버에서 합니다.
   - 관리자 목록에는 연락처·생년월일을 일부 가려서 보내고, '보기'·엑셀 내려받기는 기록을 남깁니다. */
import '../js/data.js';
import { FIRST, BASE, RESERVED, PASS_THROUGH, resolveSite, registry, saveRegistry, forgetSites, subs, forgetSubs, siteDb } from './sites.js';
const D = globalThis.CP_DEFAULTS;

const DAY = 86400000;
const USER_TTL = 12 * 3600000;      // 회원 로그인 12시간 (브라우저를 닫으면 쿠키도 사라짐)
const ADMIN_TTL = 2 * 3600000;      // 관리자 로그인 2시간
const COOKIE = { user: 'cp_s', admin: 'cp_a', super: 'cp_h' };
// 회원·신청 내역 자동 파기는 보관 기간이 확정되면 넣는다(12개월 약정 이용권이 있어 신청일 기준으로 지우면 안 됨)
const KEEP_LOGS = 365 * DAY;        // 관리자 접속 기록 1년 보관
// 탈퇴한 회원의 신청은 남기되 아이디를 떼어 둔다(같은 아이디로 다시 가입한 사람에게 보이지 않게)
const GONE = "UPDATE cp_apps SET user_id='탈퇴:'||user_id WHERE user_id=?";
const STATUS = ['신청', '확정', '취소요청', '취소'];

class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
const bad = (m, s) => { throw new Bad(m, s); };
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });

/* ---------- 암호 ---------- */
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rand = (n = 24) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function pbkdf2(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: iter }, key, 256));
}
const DUMMY_PW = 'pbkdf2$100000$00000000000000000000000000000000$' + '0'.repeat(64);
async function hashPw(pw) { const salt = rand(16), it = 100000; return `pbkdf2$${it}$${salt}$${await pbkdf2(pw, salt, it)}`; }
async function checkPw(pw, stored) {
  const [k, it, salt, h] = String(stored || '').split('$');
  if (k !== 'pbkdf2') return false;
  const got = await pbkdf2(String(pw), salt, +it);
  let d = got.length ^ h.length; for (let i = 0; i < got.length && i < h.length; i++) d |= got.charCodeAt(i) ^ h.charCodeAt(i);
  return d === 0;
}

/* ---------- 도우미 ---------- */
const pad = (n) => String(n).padStart(2, '0');
const kst = (ms) => new Date(ms + 9 * 3600000);
const stamp = (ms) => { const d = kst(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const digits = (s) => String(s || '').replace(/\D/g, '');
const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const maskPhone = (p) => { const d = digits(p); return d.length >= 10 ? d.slice(0, 3) + '-****-' + d.slice(-4) : '****'; };
const maskBirth = (b) => (b ? String(b).slice(0, 4) + '****' : '');
const ipOf = (req) => req.headers.get('cf-connecting-ip') || '';
// 잠금·횟수 제한에 쓰는 주소: IPv6 는 앞 64비트만 본다 (한 회선이 뒷자리를 바꿔 가며 잠금을 피하지 못하게)
const ipKey = (req) => { const ip = ipOf(req); if (!ip.includes(':')) return ip; const [a, b = ''] = ip.split('::'); const h = a ? a.split(':') : [], t = b ? b.split(':') : []; const full = ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h; return full.slice(0, 4).join(':') + '::/64'; };

function cookies(req) { const o = {}; (req.headers.get('cookie') || '').split(/;\s*/).forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); }); return o; }
const setCookie = (name, val, strict) => `${name}=${val}; Path=/; HttpOnly; Secure; SameSite=${strict ? 'Strict' : 'Lax'}`;   // Max-Age 없음 → 브라우저를 닫으면 지워짐
const clearCookie = (name) => `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

async function getSetting(env, k) { const r = await env.DB.prepare('SELECT v FROM cp_settings WHERE k=?').bind(k).first(); return r ? r.v : null; }
const putSetting = (env, k, v) => env.DB.prepare('INSERT INTO cp_settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run();

async function content(env) {
  const raw = await getSetting(env, 'content'); let s = {};
  try { s = raw ? JSON.parse(raw) : {}; } catch { s = {}; }
  return { saved: raw ? s : null, items: Array.isArray(s.items) ? s.items : D.items, cats: D.cats };
}

/* ---------- 로그인 실패 잠금 ---------- */
async function locked(env, key) {
  const r = await env.DB.prepare('SELECT n, until FROM cp_login_fail WHERE k=?').bind(key).first();
  if (r && r.until > Date.now()) bad(`로그인을 여러 번 실패해 잠시 막아 두었습니다. ${Math.ceil((r.until - Date.now()) / 60000)}분 뒤에 다시 시도해 주십시오.`, 429);
}
async function failed(env, key, limit, lockMs) {
  const r = await env.DB.prepare('SELECT n FROM cp_login_fail WHERE k=?').bind(key).first();
  const n = (r ? r.n : 0) + 1, until = n >= limit ? Date.now() + lockMs : 0;
  await env.DB.prepare('INSERT INTO cp_login_fail(k,n,until) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=?, until=?').bind(key, n >= limit ? 0 : n, until, n >= limit ? 0 : n, until).run();
  return n >= limit;
}
const cleared = (env, key) => env.DB.prepare('DELETE FROM cp_login_fail WHERE k=?').bind(key).run();
/* 횟수 제한: 정해진 시간 안에 limit 번까지만. (cp_login_fail 을 같이 쓴다 — n=횟수, until=이 구간이 끝나는 시각) */
async function rate(env, key, limit, windowMs) {
  const now = Date.now(), r = await env.DB.prepare('SELECT n, until FROM cp_login_fail WHERE k=?').bind(key).first();
  const fresh = !r || r.until <= now, n = fresh ? 1 : r.n + 1, until = fresh ? now + windowMs : r.until;
  await env.DB.prepare('INSERT INTO cp_login_fail(k,n,until) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=?, until=?').bind(key, n, until, n, until).run();
  if (n > limit) bad(`요청이 너무 많습니다. ${Math.max(1, Math.ceil((until - now) / 60000))}분 뒤에 다시 시도해 주십시오.`, 429);
}
/* 주소를 바꿔 가며 비밀번호를 맞혀 보는 것 막기: 주소와 상관없이 한 대상(회원 아이디·관리자)에 실패가 쌓이면 잠시 막는다 */
const WIDE = { user: [20, 15 * 60000], admin: [50, 15 * 60000] };

/* ---------- 세션 ---------- */
async function newSession(env, kind, subject, ttl) {
  const tok = rand(32);
  await env.DB.prepare('INSERT INTO cp_sessions(token,kind,subject,expires_at) VALUES(?,?,?,?)').bind(await sha(tok), kind, subject, Date.now() + ttl).run();
  return tok;
}
async function session(env, req, kind) {
  const tok = cookies(req)[COOKIE[kind]]; if (!tok || !/^[0-9a-f]{64}$/.test(tok)) return null;
  const r = await env.DB.prepare('SELECT subject, expires_at FROM cp_sessions WHERE token=? AND kind=?').bind(await sha(tok), kind).first();
  return r && r.expires_at > Date.now() ? r.subject : null;
}
async function endSession(env, req, kind) {
  const tok = cookies(req)[COOKIE[kind]];
  if (tok && /^[0-9a-f]{64}$/.test(tok)) await env.DB.prepare('DELETE FROM cp_sessions WHERE token=?').bind(await sha(tok)).run();
}
const pubUser = (u, must, h) => (u ? { id: u.id, name: u.name, dong: u.dong, ho: u.ho, phone: u.phone, birth: u.birth, joinedAt: stamp(u.joined_at), ...(must ? { mustChange: true } : {}), ...(h ? { role: h.role, family: h.family } : {}) } : null);
/* 세대 구분·세대원 (2026-12-29): 설정 hh:<아이디> = {role:'head'(세대주)|'member'(세대원), family:[{name,rel,birth,phone}]}.
   세대원 정보는 세대주만 적을 수 있고(최대 8명), 탈퇴·회원 삭제 때 함께 지운다. 예전 회원은 role 이 빈 값이다. */
const ROLES = ['head', 'member'], RELS = ['배우자', '자녀', '부모', '형제자매', '기타'], FAMILY_MAX = 8;
const hhParse = (v) => { try { const o = JSON.parse(v || '{}'); return { role: ROLES.includes(o.role) ? o.role : '', family: Array.isArray(o.family) ? o.family : [] }; } catch { return { role: '', family: [] }; } };
const hhGet = async (env, id) => hhParse(await getSetting(env, 'hh:' + id));
const hhPut = (env, id, h) => putSetting(env, 'hh:' + id, JSON.stringify({ role: h.role, family: h.role === 'head' ? h.family : [] }));
const hhDel = (env, id) => env.DB.prepare('DELETE FROM cp_settings WHERE k=?').bind('hh:' + id).run();
const hhAll = async (env) => { const m = {}; ((await env.DB.prepare("SELECT k, v FROM cp_settings WHERE k LIKE 'hh:%'").all()).results || []).forEach((r) => (m[r.k.slice(3)] = hhParse(r.v))); return m; };
function familyOf(list) {
  if (!Array.isArray(list)) bad('세대원 정보가 올바르지 않습니다.');
  if (list.length > FAMILY_MAX) bad(`세대원은 ${FAMILY_MAX}명까지 적을 수 있습니다.`);
  return list.map((x, i) => {
    const o = { name: str(x && x.name, 20), rel: str(x && x.rel, 10), birth: digits(x && x.birth).slice(0, 8), phone: str(x && x.phone, 13) }, n = i + 1;
    if (!o.name) bad(`${n}번째 세대원의 이름을 적어 주십시오.`);
    if (!RELS.includes(o.rel)) bad(`${n}번째 세대원의 관계를 골라 주십시오.`);
    if (o.birth && !/^(19|20)\d{6}$/.test(o.birth)) bad(`${n}번째 세대원의 생년월일은 숫자 8자리로 적어 주십시오. (예: 19800101)`);
    if (o.phone && !/^01\d{8,9}$/.test(digits(o.phone))) bad(`${n}번째 세대원의 연락처를 정확히 적어 주십시오.`);
    return o;
  });
}
const maskFamily = (l) => l.map((m) => ({ name: m.name, rel: m.rel, birth: maskBirth(m.birth), phone: m.phone ? maskPhone(m.phone) : '' }));
/* 임시 비밀번호 (2026-12-24): 회원이 비밀번호를 잊으면 단지 관리자가 발급한다. 설정 pwtmp:<아이디> = 쓸 수 있는 마감 시각(24시간).
   마감 전에는 로그인되고 화면이 새 비밀번호를 정하라고 안내한다. 마감이 지나면 그 비밀번호로는 로그인되지 않는다. 회원이 비밀번호를 바꾸면 표시를 지운다. */
const TMP_TTL = 24 * 3600000;
const tmpUntil = async (env, id) => +(await getSetting(env, 'pwtmp:' + id)) || 0;
const tmpClear = (env, id) => env.DB.prepare('DELETE FROM cp_settings WHERE k=?').bind('pwtmp:' + id).run();
const TMP_CH = 'abcdefghjkmnpqrstuvwxyz', TMP_NUM = '23456789';   // 헷갈리는 글자(l·o·i·0·1) 제외
const tmpPw = () => { const r = crypto.getRandomValues(new Uint8Array(10)); let s = ''; for (let i = 0; i < 10; i++) s += i % 2 ? TMP_NUM[r[i] % TMP_NUM.length] : TMP_CH[r[i] % TMP_CH.length]; return s; };
async function me(env, req) { const id = await session(env, req, 'user'); return id ? env.DB.prepare('SELECT * FROM cp_users WHERE id=?').bind(id).first() : null; }
async function needMe(env, req) { const u = await me(env, req); if (!u) bad('로그인이 필요합니다.', 401); return u; }
async function needAdmin(env, req) { if (!(await session(env, req, 'admin'))) bad('관리자 로그인이 필요합니다.', 401); }
const log = (env, req, action, detail = '') => env.DB.prepare('INSERT INTO cp_admin_logs(at,ip,action,detail) VALUES(?,?,?,?)').bind(Date.now(), ipOf(req), action, String(detail).slice(0, 500)).run();

/* ---------- 입력 검사 ---------- */
function person(b, partial) {
  const o = { name: str(b.name, 20), dong: digits(b.dong).slice(0, 6), ho: digits(b.ho).slice(0, 6), phone: str(b.phone, 13), birth: digits(b.birth).slice(0, 8) };
  if (!o.name) bad('이름을 적어 주십시오.');
  if (!o.dong || !o.ho) bad('동과 호수를 숫자로 적어 주십시오.');
  if (!/^01\d{8,9}$/.test(digits(o.phone))) bad('연락처를 정확히 적어 주십시오.');
  if (o.birth && !/^(19|20)\d{6}$/.test(o.birth)) bad('생년월일은 숫자 8자리로 적어 주십시오. (예: 19800101)');
  return o;
}
const ymd = (ms) => { const d = kst(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
/* 최초 가입 유지 기간: 그 시설에 처음 신청한 날부터 N개월이 지나야 해지 신청을 받는다 (N 은 단지 설정, 0 이면 제한 없음) */
const keepMonths = (c) => { const n = Math.floor(+(((c.saved && c.saved.site) || D.site || {}).keepMonths) || 0); return n > 0 ? Math.min(n, 36) : 0; };
function plusMonths(ms, n) {   // 한국 날짜로 n개월 뒤 0시 (말일이 없는 달은 그 달 말일)
  const d = kst(ms), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d.getUTCDate(), last)) - 9 * 3600000;
}
async function firstJoins(env, uid) {
  const r = await env.DB.prepare('SELECT cat, MIN(created_at) t FROM cp_apps WHERE user_id=? GROUP BY cat').bind(uid).all();
  const m = {}; (r.results || []).forEach((x) => (m[x.cat] = +x.t)); return m;
}
const cancelFrom = (first, cat, months, now) => { if (!months || !first[cat]) return ''; const t = plusMonths(first[cat], months); return now < t ? ymd(t) : ''; };
const pubApp = (a) => ({ no: a.no, userId: a.user_id, itemId: a.item_id, itemName: a.item_name, cat: a.cat, catName: a.cat_name, period: a.period, price: a.price, qty: a.qty, amount: a.amount, name: a.name, dong: a.dong, ho: a.ho, phone: a.phone, birth: a.birth, memo: a.memo, status: a.status, createdAt: stamp(a.created_at) });
const masked = (o) => ({ ...o, phone: maskPhone(o.phone), phone4: digits(o.phone).slice(-4), birth: maskBirth(o.birth), masked: true });

/* ---------- 회원 API ---------- */
/* 4인 이상 가족의 유지 기간 (2026-12-29): 한 세대(한 회원 아이디)가 같은 시설에 신청한 이용자가 4명 이상이면 더 긴 기간을 적용한다.
   단지 설정 keepMonthsBig (0 이거나 기본 기간보다 짧으면 쓰지 않음). 취소된 신청은 세지 않는다. */
const BIG_FAMILY = 4;
const keepBig = (c) => { const n = Math.floor(+(((c.saved && c.saved.site) || D.site || {}).keepMonthsBig) || 0); return n > 0 ? Math.min(n, 36) : 0; };
async function keepOf(env, uid, c) {
  const base = keepMonths(c), big = keepBig(c);
  if (big <= base) return () => base;
  const r = await env.DB.prepare("SELECT cat, COUNT(DISTINCT name) n FROM cp_apps WHERE user_id=? AND status!='취소' GROUP BY cat").bind(uid).all();
  const m = {}; (r.results || []).forEach((x) => (m[x.cat] = +x.n));
  return (cat) => (m[cat] >= BIG_FAMILY ? big : base);
}
async function boot(env, req) {
  const [c, u, cnt] = await Promise.all([content(env), me(env, req), env.DB.prepare("SELECT item_id, SUM(qty) n FROM cp_apps WHERE status!='취소' GROUP BY item_id").all()]);
  const counts = {}; (cnt.results || []).forEach((r) => (counts[r.item_id] = r.n));
  return json({ content: c.saved, user: pubUser(u, u && (await tmpUntil(env, u.id)), u && (await hhGet(env, u.id))), counts });
}
async function signup(env, req, b) {
  const id = str(b.id, 20).toLowerCase();
  if (!/^[a-z0-9_]{4,20}$/.test(id)) bad('아이디는 영문 소문자·숫자 4~20자로 정해 주십시오.');
  if (String(b.password || '').length < 8) bad('비밀번호는 8자 이상으로 정해 주십시오.');
  if (!b.agree) bad('필수 약관에 모두 동의해 주십시오.');
  const p = person(b);
  if (b.role != null && b.role !== '' && !ROLES.includes(b.role)) bad('세대주인지 세대원인지 골라 주십시오.');
  const hh = { role: ROLES.includes(b.role) ? b.role : '', family: [] };
  if (hh.role === 'head' && Array.isArray(b.family) && b.family.length) {   // 세대주는 가입하면서 세대원을 같이 적을 수 있다 (2026-12-29)
    if (!b.familyAgree) bad('세대원 본인의 동의를 받았는지 확인해 주십시오.');
    hh.family = familyOf(b.family);
  }
  await locked(env, 'join:' + ipKey(req));
  await rate(env, 'r:join:' + ipKey(req), 20, 3600000);   // 가입 시도(아이디·이름+연락처 확인 포함)는 한 곳에서 1시간에 20번까지
  if (await env.DB.prepare('SELECT 1 FROM cp_users WHERE id=?').bind(id).first()) bad('이미 사용 중인 아이디입니다.');
  const all = await env.DB.prepare('SELECT phone FROM cp_users WHERE name=?').bind(p.name).all();
  if ((all.results || []).some((u) => digits(u.phone) === digits(p.phone))) bad('같은 이름과 연락처로 가입한 회원이 있습니다. 로그인해 주십시오.');
  await failed(env, 'join:' + ipKey(req), 30, 3600000);   // 한 곳에서 30명 넘게 가입하면 잠시 막음
  const now = Date.now();
  await env.DB.prepare('INSERT INTO cp_users(id,pw,name,dong,ho,phone,birth,joined_at,last_login) VALUES(?,?,?,?,?,?,?,?,?)').bind(id, await hashPw(String(b.password)), p.name, p.dong, p.ho, p.phone, p.birth, now, now).run();
  await hhDel(env, id);   // 예전에 같은 아이디를 쓰던 회원의 흔적이 남아 있으면 지운다
  if (hh.role) await hhPut(env, id, hh);
  const tok = await newSession(env, 'user', id, USER_TTL);
  return json({ user: pubUser(await env.DB.prepare('SELECT * FROM cp_users WHERE id=?').bind(id).first(), false, hh) }, 200, { 'set-cookie': setCookie('cp_s', tok) });
}
async function signin(env, req, b) {
  const id = str(b.id, 20).toLowerCase(), key = 'u:' + id + ':' + ipKey(req), wide = 'uw:' + id;
  await locked(env, key); await locked(env, wide);
  const u = await env.DB.prepare('SELECT * FROM cp_users WHERE id=?').bind(id).first();
  // 없는 아이디도 같은 계산을 해서 걸리는 시간으로 아이디가 있는지 알 수 없게 한다
  if (!(await checkPw(b.password, u ? u.pw : DUMMY_PW)) || !u) {
    const lock = await failed(env, key, 5, 15 * 60000);
    if (u) await failed(env, wide, ...WIDE.user);
    bad(lock ? '비밀번호를 5번 틀려 15분 동안 로그인을 막았습니다.' : '아이디 또는 비밀번호가 맞지 않습니다.', 401);
  }
  await cleared(env, key); await cleared(env, wide);
  const tmp = await tmpUntil(env, id);
  if (tmp && tmp < Date.now()) bad('임시 비밀번호를 쓸 수 있는 기간(24시간)이 지났습니다. 관리사무소에 다시 요청해 주십시오.', 401);
  await env.DB.prepare('UPDATE cp_users SET last_login=? WHERE id=?').bind(Date.now(), id).run();
  const tok = await newSession(env, 'user', id, USER_TTL);
  return json({ user: pubUser(u, tmp, await hhGet(env, u.id)) }, 200, { 'set-cookie': setCookie('cp_s', tok) });
}
async function updateMe(env, req, b) {
  const u = await needMe(env, req), p = person(b);
  if (b.role != null && b.role !== '' && !ROLES.includes(b.role)) bad('세대주인지 세대원인지 골라 주십시오.');
  const role = ROLES.includes(b.role) ? b.role : '';
  let head = {};
  if (b.password) {
    if (String(b.password).length < 8) bad('비밀번호는 8자 이상으로 정해 주십시오.');
    // 지금 비밀번호를 알아야 바꿀 수 있다 (임시 비밀번호로 막 들어온 회원은 방금 그 비밀번호로 로그인했으므로 묻지 않는다)
    if (!(await tmpUntil(env, u.id))) {
      const key = 'pw:' + u.id;
      await locked(env, key);
      if (!(await checkPw(b.current, u.pw))) { await failed(env, key, 5, 15 * 60000); bad('지금 비밀번호가 맞지 않습니다.', 403); }
      await cleared(env, key);
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE cp_users SET pw=? WHERE id=?').bind(await hashPw(String(b.password)), u.id),
      env.DB.prepare('DELETE FROM cp_sessions WHERE kind=? AND subject=?').bind('user', u.id),   // 다른 기기에 열려 있던 로그인도 모두 끊는다
    ]);
    await tmpClear(env, u.id);
    head = { 'set-cookie': setCookie('cp_s', await newSession(env, 'user', u.id, USER_TTL)) };
  }
  await env.DB.prepare('UPDATE cp_users SET name=?, dong=?, ho=?, phone=?, birth=? WHERE id=?').bind(p.name, p.dong, p.ho, p.phone, p.birth, u.id).run();
  let hh = await hhGet(env, u.id);
  if (role && role !== hh.role) { hh = { role, family: role === 'head' ? hh.family : [] }; await hhPut(env, u.id, hh); }   // 세대원으로 바꾸면 적어 둔 세대원 정보는 지운다
  return json({ user: pubUser(await env.DB.prepare('SELECT * FROM cp_users WHERE id=?').bind(u.id).first(), await tmpUntil(env, u.id), hh) }, 200, head);
}
async function saveFamily(env, req, b) {
  const u = await needMe(env, req), hh = await hhGet(env, u.id);
  if (hh.role !== 'head') bad('세대원 정보는 세대주만 적을 수 있습니다.', 403);
  if (!b.agree && Array.isArray(b.family) && b.family.length) bad('세대원 본인의 동의를 받았는지 확인해 주십시오.');
  hh.family = familyOf(b.family);
  await hhPut(env, u.id, hh);
  return json({ user: pubUser(u, await tmpUntil(env, u.id), hh) });
}
async function withdraw(env, req, b) {
  const u = await needMe(env, req);
  if (!(await checkPw(b.password, u.pw))) bad('비밀번호가 맞지 않습니다.', 401);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM cp_sessions WHERE kind=? AND subject=?').bind('user', u.id),
    env.DB.prepare(GONE).bind(u.id),
    env.DB.prepare('DELETE FROM cp_users WHERE id=?').bind(u.id),
  ]);
  await hhDel(env, u.id); await tmpClear(env, u.id);
  return json({ ok: true }, 200, { 'set-cookie': clearCookie('cp_s') });
}
async function apply(env, req, b) {
  const u = await needMe(env, req), p = person(b), c = await content(env);
  const i = c.items.find((x) => x.id === b.itemId);
  if (!i || i.visible === false) bad('신청할 수 없는 이용권입니다.');
  if (i.soldout) bad('신청이 마감된 이용권입니다.');
  const terms = (Array.isArray(i.terms) ? i.terms : String(i.terms || '').split('\n')).filter((t) => String(t).trim());
  if (!b.agree || (terms.length && !b.agreeTerms)) bad('확인 사항과 이용약관에 동의해 주십시오.');
  const qty = Math.max(1, Math.min(+i.max || 1, Math.floor(+b.qty || 1)));
  const dup = await env.DB.prepare("SELECT 1 FROM cp_apps WHERE item_id=? AND user_id=? AND name=? AND status!='취소'").bind(i.id, u.id, p.name).first();
  if (dup) bad('같은 이용자 이름으로 이미 신청한 이용권입니다. 마이페이지에서 확인해 주십시오.');
  const recent = await env.DB.prepare('SELECT COUNT(*) n FROM cp_apps WHERE user_id=? AND created_at>?').bind(u.id, Date.now() - DAY).first();
  if (recent.n >= 20) bad('하루에 신청할 수 있는 건수를 넘었습니다. 관리사무소로 문의해 주십시오.');
  const cat = c.cats.find((x) => x.id === i.cat) || {};
  /* 요금은 세대당 한 번(세대주 몫)만 낸다 (2026-12-29). 세대주 계정이 이 이용권을 이미 신청해 결제 줄이 있고,
     이번 이용자가 세대주가 적어 둔 세대원이면 금액 0 으로 접수한다. 결제 줄이 없으면 이번 신청이 결제 줄이 된다. */
  const hh = await hhGet(env, u.id);
  const isFam = hh.role === 'head' && p.name !== u.name && hh.family.some((m) => m.name === p.name);
  const free = isFam && !!(await env.DB.prepare("SELECT 1 FROM cp_apps WHERE item_id=? AND user_id=? AND amount>0 AND status!='취소'").bind(i.id, u.id).first());
  const now = Date.now(), d = kst(now), day = String(d.getUTCFullYear()).slice(2) + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
  for (let t = 0; t < 5; t++) {
    const seq = (await env.DB.prepare('SELECT COUNT(*) n FROM cp_apps WHERE no LIKE ?').bind(day + '-%').first()).n + 1 + t;
    const no = day + '-' + String(seq).padStart(3, '0');
    try {
      await env.DB.prepare('INSERT INTO cp_apps(no,user_id,item_id,item_name,cat,cat_name,period,price,qty,amount,name,dong,ho,phone,birth,memo,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(no, u.id, i.id, str(i.name, 100), i.cat || '', cat.name || '', str(i.period, 60), +i.price || 0, qty, free ? 0 : (+i.price || 0) * qty, p.name, p.dong, p.ho, p.phone, p.birth, str(b.memo, 300), '신청', now).run();
      return json(pubApp(await env.DB.prepare('SELECT * FROM cp_apps WHERE no=?').bind(no).first()));
    } catch (e) { if (!/UNIQUE/i.test(String(e))) throw e; }
  }
  bad('잠시 뒤 다시 신청해 주십시오.', 503);
}
async function myApps(env, req) {
  const u = await me(env, req); if (!u) return json([]);
  const [r, first, c] = await Promise.all([env.DB.prepare('SELECT * FROM cp_apps WHERE user_id=? ORDER BY created_at DESC').bind(u.id).all(), firstJoins(env, u.id), content(env)]);
  const keep = await keepOf(env, u.id, c), now = Date.now();
  return json((r.results || []).map((a) => ({ ...pubApp(a), cancelFrom: a.status === '신청' || a.status === '확정' ? cancelFrom(first, a.cat, keep(a.cat), now) : '' })));
}
async function cancel(env, req, b) {
  const u = await needMe(env, req);
  const a = await env.DB.prepare("SELECT * FROM cp_apps WHERE no=? AND user_id=? AND status IN ('신청','확정')").bind(str(b.no, 20), u.id).first();
  if (!a) return json({ ok: true });   // 남의 신청·이미 처리된 신청은 아무 일도 하지 않는다
  const months = (await keepOf(env, u.id, await content(env)))(a.cat), now = Date.now(), from = cancelFrom(await firstJoins(env, u.id), a.cat, months, now);
  if (from) bad(`최초 가입 후 ${months}개월 동안은 해지 신청을 할 수 없습니다. ${from}부터 신청할 수 있습니다.`);
  const want = /^\d{4}-\d{2}-\d{2}$/.test(String(b.want || '')) ? String(b.want) : '', reason = str(b.reason, 200);
  const note = `[해지신청 ${ymd(now)}]` + (want ? ` 희망일 ${want}` : '') + (reason ? ` · 사유: ${reason}` : '');
  await env.DB.prepare("UPDATE cp_apps SET status='취소요청', memo=? WHERE no=? AND user_id=? AND status IN ('신청','확정')").bind(((a.memo ? a.memo + '\n' : '') + note).slice(0, 700), a.no, u.id).run();
  return json({ ok: true });
}

/* ---------- 관리자 API ---------- */
async function adminPwHash(env) {
  const h = await getSetting(env, 'admin_pw'); if (h) return h;
  // 처음 비밀번호: 본사 통합관리자가 정해 준다. 서버 비밀값(ADMIN_PASSWORD)은 1번 단지에만 쓴다(28개 단지가 같은 비밀번호가 되지 않게)
  if (env.site !== 's1' || !env.ADMIN_PASSWORD || String(env.ADMIN_PASSWORD).length < 10) return null;
  const nh = await hashPw(env.ADMIN_PASSWORD); await putSetting(env, 'admin_pw', nh); return nh;
}
/* 관리자 임시 비밀번호 (2026-12-29): 단지 관리자가 비밀번호를 잊으면 본사 통합관리자가 리셋한다. 설정 admin_tmp = 임시 비밀번호 마감 시각(24시간).
   임시 비밀번호로 들어오면 새 비밀번호를 정하기 전에는 다른 관리자 기능을 쓸 수 없다. 통합관리자에서 「관리자 들어가기」로 들어온 경우(subject 'sso')는 막지 않는다. */
const adminTmp = async (env) => +(await getSetting(env, 'admin_tmp')) || 0;
const adminTmpClear = (env) => env.DB.prepare("DELETE FROM cp_settings WHERE k='admin_tmp'").run();
const TMP_FREE = ['GET /api/admin/me', 'POST /api/admin/password'];
async function adminLogin(env, req, b) {
  const key = 'admin:' + ipKey(req), wide = 'adminw';
  await locked(env, key); await locked(env, wide);
  const h = await adminPwHash(env);
  if (!h) bad('관리자 비밀번호가 아직 정해지지 않았습니다. 본사에 문의해 주십시오.', 503);
  if (!(await checkPw(b.password, h))) {
    const lock = await failed(env, key, 5, 30 * 60000); await failed(env, wide, ...WIDE.admin);
    await log(env, req, '로그인 실패', lock ? '5회 실패로 30분 잠금' : '');
    bad(lock ? '비밀번호를 5번 틀려 30분 동안 로그인을 막았습니다.' : '비밀번호가 맞지 않습니다.', 401);
  }
  await cleared(env, key); await cleared(env, wide);
  const tmp = await adminTmp(env);
  if (tmp && tmp < Date.now()) { await log(env, req, '로그인 실패', '임시 비밀번호 기한 지남'); bad('임시 비밀번호를 쓸 수 있는 기한(24시간)이 지났습니다. 본사에 다시 요청해 주십시오.', 401); }
  await log(env, req, '로그인', tmp ? '임시 비밀번호' : '');
  const tok = await newSession(env, 'admin', 'admin', ADMIN_TTL);
  return json({ ok: true, ...(tmp ? { mustChange: true } : {}) }, 200, { 'set-cookie': setCookie('cp_a', tok, true) });
}
/* 신청 줄의 이용자가 그 세대의 세대주인지 세대원인지 (관리자 목록·엑셀 표시용). 회원 이름·세대원 목록과 이름이 같을 때만 붙인다 */
async function whoOf(env) {
  const names = {}; ((await env.DB.prepare('SELECT id, name FROM cp_users ORDER BY id').all()).results || []).forEach((u) => (names[u.id] = u.name));
  const hh = await hhAll(env);
  return (a) => {
    const h = hh[a.user_id]; if (!h || !h.role) return '';
    const self = a.name === names[a.user_id];
    if (h.role === 'head') return self ? '세대주' : h.family.some((m) => m.name === a.name) ? '세대원' : '';
    return self ? '세대원' : '';
  };
}
async function adminApps(env) {
  const [r, who] = await Promise.all([env.DB.prepare('SELECT * FROM cp_apps ORDER BY created_at DESC').all(), whoOf(env)]);
  return json((r.results || []).map((a) => ({ ...masked(pubApp(a)), who: who(a) })));
}
async function adminUsers(env) {
  const [u, n] = await Promise.all([env.DB.prepare('SELECT * FROM cp_users ORDER BY joined_at DESC').all(), env.DB.prepare("SELECT user_id, COUNT(*) n FROM cp_apps WHERE status!='취소' GROUP BY user_id").all()]);
  const cnt = {}; (n.results || []).forEach((r) => (cnt[r.user_id] = r.n));
  const hh = await hhAll(env), of = (id) => hh[id] || { role: '', family: [] };
  return json((u.results || []).map((x) => ({ ...masked(pubUser(x)), role: of(x.id).role, family: maskFamily(of(x.id).family), apps: cnt[x.id] || 0, lastLogin: stamp(x.last_login) })));
}
async function adminReveal(env, req, b) {
  if (b.kind === 'consult') {
    const x = await csOne(env, b.key);
    await log(env, req, '연락처 보기', `상담 ${csName(x)} (${x.name})`);
    return json({ phone: x.phone });
  }
  if (b.kind === 'app') {
    const a = await env.DB.prepare('SELECT * FROM cp_apps WHERE no=?').bind(str(b.key, 20)).first(); if (!a) bad('없는 신청입니다.', 404);
    await log(env, req, '연락처 보기', `신청 ${a.no} (${a.name})`);
    return json({ phone: a.phone, birth: a.birth });
  }
  const u = await env.DB.prepare('SELECT * FROM cp_users WHERE id=?').bind(str(b.key, 20)).first(); if (!u) bad('없는 회원입니다.', 404);
  await log(env, req, '연락처 보기', `회원 ${u.id} (${u.name})`);
  return json({ phone: u.phone, birth: u.birth, family: (await hhGet(env, u.id)).family });
}
async function adminExport(env, req, b) {
  const keys = Array.isArray(b.keys) ? b.keys.slice(0, 5000).map((k) => str(k, 20)) : [];
  if (!keys.length) bad('내려받을 항목이 없습니다.');
  const reason = str(b.reason, 100); if (!reason) bad('내려받는 이유를 적어 주십시오.');
  const isUser = b.kind === 'users', rows = [], hh = isUser ? await hhAll(env) : {}, who = isUser ? null : await whoOf(env);
  for (let i = 0; i < keys.length; i += 90) {
    const part = keys.slice(i, i + 90), q = part.map(() => '?').join(',');
    const r = await env.DB.prepare(isUser ? `SELECT * FROM cp_users WHERE id IN (${q})` : `SELECT * FROM cp_apps WHERE no IN (${q})`).bind(...part).all();
    rows.push(...(r.results || []).map(isUser ? (x) => pubUser(x, false, hh[x.id] || { role: '', family: [] }) : (x) => ({ ...pubApp(x), who: who(x) })));
  }
  await log(env, req, isUser ? '회원 엑셀 내려받기' : '신청 엑셀 내려받기', `${rows.length}건 · 이유: ${reason}`);
  return json(rows);
}
async function adminStatus(env, req, b) {
  if (!STATUS.includes(b.status)) bad('알 수 없는 상태입니다.');
  await env.DB.prepare('UPDATE cp_apps SET status=? WHERE no=?').bind(b.status, str(b.no, 20)).run();
  await log(env, req, '상태 변경', `신청 ${str(b.no, 20)} → ${b.status}`);
  return json({ ok: true });
}
async function adminRemove(env, req, b) {
  await env.DB.prepare('DELETE FROM cp_apps WHERE no=?').bind(str(b.no, 20)).run();
  await log(env, req, '신청 삭제', `신청 ${str(b.no, 20)}`);
  return json({ ok: true });
}
async function adminRemoveUser(env, req, b) {
  const id = str(b.id, 20);
  await env.DB.batch([env.DB.prepare('DELETE FROM cp_sessions WHERE kind=? AND subject=?').bind('user', id), env.DB.prepare(GONE).bind(id), env.DB.prepare('DELETE FROM cp_users WHERE id=?').bind(id)]);
  await tmpClear(env, id); await hhDel(env, id);
  await log(env, req, '회원 삭제', `회원 ${id}`);
  return json({ ok: true });
}
async function adminResetUserPw(env, req, b) {   // 임시 비밀번호는 이 응답에서 한 번만 보여 준다 (저장은 되돌릴 수 없는 값으로만)
  const id = str(b.id, 20), u = await env.DB.prepare('SELECT id, name FROM cp_users WHERE id=?').bind(id).first();
  if (!u) bad('없는 회원입니다.', 404);
  const pw = tmpPw(), until = Date.now() + TMP_TTL;
  await env.DB.batch([env.DB.prepare('UPDATE cp_users SET pw=? WHERE id=?').bind(await hashPw(pw), id), env.DB.prepare('DELETE FROM cp_sessions WHERE kind=? AND subject=?').bind('user', id)]);
  await putSetting(env, 'pwtmp:' + id, String(until));
  await log(env, req, '임시 비밀번호 발급', `회원 ${id} (${u.name})`);
  return json({ password: pw, until: stamp(until) });
}
async function adminContent(env, req, b) {
  const c = b.content || {};
  let quick;   // 첫 화면 바로가기 버튼: 정해진 곳이나 https 주소만 받는다
  if (Array.isArray(c.quick)) {
    if (c.quick.length > 12) bad('바로가기 버튼은 12개까지 둘 수 있습니다.');
    quick = c.quick.map((k) => {
      const label = str(k && k.label, 12), to = str(k && k.to, 40), art = str(k && k.art, 10), url = str(k && k.url, 300);
      if (!label) bad('이름이 비어 있는 바로가기 버튼이 있습니다.');
      if (!(['list', 'mypage', 'cancel', 'guide', 'faq', 'url'].includes(to) || (to.startsWith('consult:') && CONSULT[to.slice(8)]) || D.cats.some((x) => 'cat:' + x.id === to))) bad('바로가기 버튼이 가는 곳이 올바르지 않습니다.');
      if (to === 'url' && !/^https:\/\/[^\s"'<>]+$/.test(url)) bad('바로가기 버튼의 주소는 https:// 로 시작해야 합니다.');
      return { label, to, art: ['gym', 'study', 'golf', 'locker', 'glocker', 'combo', 'pt', 'pilates', 'trial', 'list', 'sky'].includes(art) ? art : 'sky', ...(to === 'url' ? { url } : {}) };
    });
  }
  let hero;    // 첫 화면 카드뉴스 사진: 이 단지에 올려 둔 사진 번호만 받는다
  const have = ((await env.DB.prepare("SELECT k FROM cp_settings WHERE k LIKE 'hero:%'").all()).results || []).map((x) => x.k.slice(5));
  if (c.hero && Array.isArray(c.hero.slides) && c.hero.slides.length) {
    if (c.hero.slides.length > 5) bad('카드뉴스 사진은 5장까지 둘 수 있습니다.');
    const ids = c.hero.slides.map((x) => String(x));
    if (ids.some((id) => !have.includes(id)) || new Set(ids).size !== ids.length) bad('카드뉴스 사진을 찾지 못했습니다. 사진을 다시 올려 주세요.');
    hero = { text: c.hero.text !== false, slides: ids };
  }
  if (!Array.isArray(c.items)) bad('이용권 목록이 비어 있습니다.');
  if (c.items.length > 300) bad('이용권이 너무 많습니다.');
  const seen = new Set();
  for (const i of c.items) {   // 화면에 그대로 쓰이는 값(번호·분류·사진 주소)은 정해진 모양만 받는다
    if (!i || typeof i !== 'object' || Array.isArray(i)) bad('이용권 내용이 올바르지 않습니다.');
    if (typeof i.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(i.id) || seen.has(i.id)) bad('이용권 번호가 올바르지 않습니다.');
    seen.add(i.id);
    if (!D.cats.some((x) => x.id === i.cat)) bad('이용권 분류가 올바르지 않습니다.');
    if (i.photo != null && i.photo !== '' && !PHOTO_OK.test(String(i.photo))) bad('이용권 사진 주소가 올바르지 않습니다.');
    for (const k of ['name', 'sum', 'period', 'desc']) if (i[k] != null && typeof i[k] !== 'string') bad('이용권 내용이 올바르지 않습니다.');
    for (const k of ['price', 'listPrice', 'max']) if (i[k] != null && !Number.isFinite(+i[k])) bad('이용권 금액·수량은 숫자로 적어 주세요.');
  }
  const s = JSON.stringify({ site: c.site, items: c.items, notice: c.notice, refund: c.refund, faqs: c.faqs, quick, hero });
  if (s.length > 200000) bad('내용이 너무 깁니다.');
  await putSetting(env, 'content', s);
  for (const id of have) if (!hero || !hero.slides.includes(id)) await env.DB.prepare('DELETE FROM cp_settings WHERE k=?').bind('hero:' + id).run();   // 안 쓰는 사진 지우기
  await log(env, req, '설정·이용권 저장');
  return json({ ok: true });
}
/* 카드뉴스 사진 올리기: 브라우저가 줄여서 보낸 JPEG·PNG·WebP 를 이 단지 설정에 넣어 둔다 (설정 저장 때 안 쓰는 것은 지움) */
const PHOTO_OK = /^(img\/[A-Za-z0-9._-]+|api\/img\?id=[a-f0-9]{16})$/;   // 이용권 사진: 이 사이트 안의 사진만
const IMG_MAGIC = { jpeg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46] };
async function adminHeroImage(env, req, b) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(String(b.data || ''));
  if (!m) bad('JPG·PNG 사진만 올릴 수 있습니다.');
  if (m[2].length > 900000) bad('사진이 너무 큽니다.', 413);
  let head; try { head = atob(m[2].slice(0, 16)); } catch { bad('사진 파일이 올바르지 않습니다.'); }
  if (!IMG_MAGIC[m[1]].every((x, i) => head.charCodeAt(i) === x)) bad('사진 파일이 올바르지 않습니다.');
  const n = (await env.DB.prepare("SELECT COUNT(*) n FROM cp_settings WHERE k LIKE 'hero:%'").first()).n;
  if (n >= 12) bad('올려 둔 사진이 너무 많습니다. 설정 저장을 한 번 누른 뒤 다시 올려 주세요.');
  const id = rand(8);
  await putSetting(env, 'hero:' + id, m[1] + ';' + m[2]);
  await log(env, req, '카드뉴스 사진 올림');
  return json({ id });
}
async function heroImage(env, req, b, url) {
  const id = url.searchParams.get('id') || '';
  const v = /^[a-f0-9]{16}$/.test(id) ? await getSetting(env, 'hero:' + id) : null;
  if (!v) return new Response('', { status: 404 });
  const i = v.indexOf(';'), bin = atob(v.slice(i + 1)), u8 = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
  return new Response(u8, { headers: { 'content-type': 'image/' + v.slice(0, i), 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}
async function adminPassword(env, req, b) {
  const h = await adminPwHash(env);
  const byTmp = (await adminTmp(env)) && (await session(env, req, 'admin')) === 'admin';   // 방금 임시 비밀번호로 들어왔으므로 지금 비밀번호를 다시 묻지 않는다
  if (!byTmp && (!h || !(await checkPw(b.current, h)))) bad('지금 비밀번호가 맞지 않습니다.', 401);
  const n = String(b.next || '');
  pwRule(n);
  await putSetting(env, 'admin_pw', await hashPw(n));
  await adminTmpClear(env);
  await env.DB.prepare("DELETE FROM cp_sessions WHERE kind='admin'").run();     // 다른 곳에 열려 있던 관리자 로그인도 모두 끊음
  await log(env, req, '관리자 비밀번호 변경');
  const tok = await newSession(env, 'admin', 'admin', ADMIN_TTL);
  return json({ ok: true }, 200, { 'set-cookie': setCookie('cp_a', tok, true) });
}
async function adminLogs(env) {
  const r = await env.DB.prepare('SELECT at, ip, action, detail FROM cp_admin_logs ORDER BY id DESC LIMIT 500').all();
  return json((r.results || []).map((x) => ({ at: stamp(x.at), ip: x.ip, action: x.action, detail: x.detail })));
}

const pwRule = (n) => { if (n.length < 10 || n.length > 100 || !/[A-Za-z]/.test(n) || !/\d/.test(n)) bad('새 비밀번호는 영문과 숫자를 섞어 10자 이상으로 정해 주세요.'); };

/* ---------- 본사 통합관리자 (모든 단지) ----------
   본사 자료(비밀번호·로그인·접속 기록)는 site='hq' 로 따로 둔다. 단지 자료는 env.RAW(감싸지 않은 DB)로 한꺼번에 센다. */
async function superPwHash(h) {
  const v = await getSetting(h, 'super_pw'); if (v) return v;
  if (!h.SUPER_PASSWORD || String(h.SUPER_PASSWORD).length < 10) return null;
  const nh = await hashPw(h.SUPER_PASSWORD); await putSetting(h, 'super_pw', nh); return nh;
}
/* 첫 비밀번호 정하기: 비밀번호가 하나도 없고(SUPER_PASSWORD 시크릿도 없음), wrangler.jsonc 의 SUPER_SETUP_UNTIL 시각 전일 때만 열린다.
   한 번 정하면 닫히고, 그 뒤로는 로그인한 사람만 바꿀 수 있다. */
const setupOpen = async (h) => !(await superPwHash(h)) && Date.now() < (Date.parse(h.SUPER_SETUP_UNTIL || '') || 0);
async function superSetup(h, req, b) {
  const key = 'susetup:' + ipKey(req);
  await locked(h, key);
  if (!(await setupOpen(h))) bad('지금은 첫 비밀번호를 정할 수 없습니다. 이미 정해졌거나 정할 수 있는 기간이 지났습니다.', 403);
  const n = String(b.next || '');
  try { pwRule(n); } catch (e) { await failed(h, key, 10, 30 * 60000); throw e; }
  await putSetting(h, 'super_pw', await hashPw(n));
  await log(h, req, '첫 비밀번호 정함');
  return json({ ok: true }, 200, { 'set-cookie': setCookie('cp_h', await newSession(h, 'super', 'super', ADMIN_TTL), true) });
}
async function superLogin(h, req, b) {
  const key = 'super:' + ipKey(req), wide = 'superw';
  await locked(h, key); await locked(h, wide);
  const hash = await superPwHash(h);
  if (!hash) bad('본사 통합관리자 비밀번호가 아직 정해지지 않았습니다.', 503);
  if (!(await checkPw(b.password, hash))) {
    const lock = await failed(h, key, 5, 30 * 60000); await failed(h, wide, ...WIDE.admin);
    await log(h, req, '로그인 실패', lock ? '5회 실패로 30분 잠금' : '');
    bad(lock ? '비밀번호를 5번 틀려 30분 동안 로그인을 막았습니다.' : '비밀번호가 맞지 않습니다.', 401);
  }
  await cleared(h, key); await cleared(h, wide);
  await log(h, req, '로그인');
  return json({ ok: true }, 200, { 'set-cookie': setCookie('cp_h', await newSession(h, 'super', 'super', ADMIN_TTL), true) });
}
async function superSites(h) {
  const R = h.RAW, all = (sql) => R.prepare(sql).all().then((r) => r.results || []);
  const [users, apps, pws, saved] = await Promise.all([
    all('SELECT site, COUNT(*) n FROM cps_users GROUP BY site'),
    all('SELECT site, status, COUNT(*) n, SUM(amount) amt FROM cps_apps GROUP BY site, status'),
    all("SELECT site FROM cps_settings WHERE k='admin_pw'"),
    all("SELECT site, v FROM cps_settings WHERE k='content'"),
  ]);
  forgetSites(); const S = await subs(R), SITES = (await registry(R)).sites;
  const U = {}, A = {}, P = new Set(pws.map((x) => x.site)), N = {};
  users.forEach((x) => (U[x.site] = x.n));
  apps.forEach((x) => { const a = (A[x.site] ??= { 신청: 0, 확정: 0, 취소요청: 0, 취소: 0, amount: 0 }); a[x.status] = x.n; if (x.status !== '취소') a.amount += x.amt || 0; });
  saved.forEach((x) => { try { const n = JSON.parse(x.v).site?.name; if (n) N[x.site] = String(n).slice(0, 60); } catch { /* 깨진 설정은 건너뜀 */ } });
  return json(SITES.map((s) => ({ key: s.key, n: s.n, name: N[s.key] || s.name, rname: s.name, sub: S[s.key] || '', hosts: S[s.key] ? [S[s.key] + '.' + BASE] : s.hosts, users: U[s.key] || 0, apps: A[s.key] || { 신청: 0, 확정: 0, 취소요청: 0, 취소: 0, amount: 0 }, hasPw: P.has(s.key) })));
}
const siteByKey = async (h, k) => { forgetSites(); return (await registry(h.RAW)).sites.find((s) => s.key === k) || bad('없는 단지입니다.', 404); };
const siteEnv = (h, s) => ({ ...h, site: s.key, DB: siteDb(h.RAW, s.key) });
// 단지 관리자로 들어가기: 1분짜리 입장권을 만들어 그 단지 주소로 보낸다 (단지 비밀번호 없이)
async function superEnter(h, req, b) {
  const s = await siteByKey(h, b.site), e = siteEnv(h, s);
  const tok = await newSession(e, 'ticket', 'super', 60000);
  await log(h, req, '단지 관리자 들어가기', s.name);
  return json({ url: 'https://' + s.hosts[0] + '/api/sso?t=' + tok });
}
/* 단지 주소(앞글자) 정하기. 비워 보내면 정한 주소를 없앤다. 번호 주소는 그대로 남는다. */
async function superSub(h, req, b) {
  const s = await siteByKey(h, b.site), v = String(b.sub || '').trim().toLowerCase();
  if (v) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(v) || v.length < 2) bad('주소는 영문 소문자·숫자·붙임표(-)로 2~30자, 처음과 끝은 글자나 숫자여야 합니다.');
    if (/^\d+$/.test(v)) bad('숫자만으로 된 주소는 단지 번호 주소로 쓰고 있어 정할 수 없습니다.');
    if (RESERVED.includes(v)) bad('이 주소는 다른 곳에서 쓰고 있어 정할 수 없습니다.');
    forgetSubs(); const map = await subs(h.RAW);
    const other = Object.keys(map).find((k) => map[k] === v && k !== s.key);
    if (other) bad('이미 다른 단지(' + other.slice(1) + '번)가 쓰는 주소입니다.', 409);
  }
  await putSetting(h, 'sub:' + s.key, v);
  forgetSubs();
  await log(h, req, '단지 주소 바꿈', s.name + ' → ' + (v ? v + '.' + BASE : '(정한 주소 없앰)'));
  return json({ ok: true, host: v ? v + '.' + BASE : '' });
}
/* 단지 추가·이름 바꾸기·삭제 */
const siteName = (v) => { const n = str(v, 40); if (!n) bad('단지 이름을 적어 주세요.'); if (/[<>"'&\\]/.test(n)) bad('단지 이름에 쓸 수 없는 글자가 있습니다. ( < > " \' & \\ )'); return n; };
async function superSiteAdd(h, req, b) {
  const name = siteName(b.name);
  forgetSites(); const reg = await registry(h.RAW);
  if (reg.sites.length >= 200) bad('단지는 200곳까지 만들 수 있습니다.');
  if (reg.sites.some((s) => s.name === name)) bad('같은 이름의 단지가 이미 있습니다.', 409);
  const n = reg.next, key = 's' + n;
  // 예전에 지운 번호의 찌꺼기가 없도록 한 번 더 비운다
  await h.RAW.batch(DATA_TABLES.map((tb) => h.RAW.prepare('DELETE FROM ' + tb + ' WHERE site=?').bind(key)));
  await saveRegistry(h.RAW, { next: n + 1, sites: [...reg.sites, { n, name }] });
  await log(h, req, '단지 추가', name + ' (' + n + '번)');
  return json({ ok: true, key, n, host: n + '.' + BASE });
}
async function superSiteName(h, req, b) {
  const s = await siteByKey(h, b.site), name = siteName(b.name), reg = await registry(h.RAW);
  if (reg.sites.some((x) => x.name === name && x.key !== s.key)) bad('같은 이름의 단지가 이미 있습니다.', 409);
  await saveRegistry(h.RAW, { next: reg.next, sites: reg.sites.map((x) => (x.key === s.key ? { n: x.n, name } : x)) });
  await log(h, req, '단지 이름 바꿈', s.name + ' → ' + name);
  return json({ ok: true });
}
const DATA_TABLES = ['cps_users', 'cps_apps', 'cps_sessions', 'cps_settings', 'cps_login_fail', 'cps_admin_logs'];
/* 단지 삭제: 그 단지의 회원·신청·설정·기록을 모두 지운다(되돌릴 수 없음). 단지 이름을 똑같이 적어 보내야 한다. */
async function superSiteRemove(h, req, b) {
  const s = await siteByKey(h, b.site), reg = await registry(h.RAW);
  if (String(b.confirm || '').trim() !== s.name) bad('단지 이름을 똑같이 적어야 삭제됩니다.');
  if (reg.sites.length <= 1) bad('마지막 남은 단지는 삭제할 수 없습니다.');
  const cnt = async (tb) => (await h.RAW.prepare('SELECT COUNT(*) n FROM ' + tb + ' WHERE site=?').bind(s.key).first()).n;
  const users = await cnt('cps_users'), apps = await cnt('cps_apps');
  await saveRegistry(h.RAW, { next: reg.next, sites: reg.sites.filter((x) => x.key !== s.key) });   // 먼저 주소부터 닫는다
  await h.RAW.batch([...DATA_TABLES.map((tb) => h.RAW.prepare('DELETE FROM ' + tb + ' WHERE site=?').bind(s.key)), h.RAW.prepare("DELETE FROM cps_settings WHERE site='hq' AND k=?").bind('sub:' + s.key)]);
  forgetSites();
  await log(h, req, '단지 삭제', s.name + ' (' + s.n + '번) · 회원 ' + users + '명, 신청 ' + apps + '건 함께 삭제');
  return json({ ok: true, users, apps });
}
async function superAdminPw(h, req, b) {
  const s = await siteByKey(h, b.site), e = siteEnv(h, s), n = String(b.next || '');
  pwRule(n);
  await putSetting(e, 'admin_pw', await hashPw(n));
  await adminTmpClear(e);
  await e.DB.prepare("DELETE FROM cp_sessions WHERE kind='admin'").run();
  await log(h, req, '단지 관리자 비밀번호 정함', s.name);
  await log(e, req, '관리자 비밀번호 변경', '본사 통합관리자가 정함');
  return json({ ok: true });
}
async function superAdminReset(h, req, b) {   // 임시 비밀번호는 이 응답에서 한 번만 보여 준다
  const s = await siteByKey(h, b.site), e = siteEnv(h, s), pw = tmpPw(), until = Date.now() + TMP_TTL;
  await putSetting(e, 'admin_pw', await hashPw(pw));
  await putSetting(e, 'admin_tmp', String(until));
  await e.DB.batch([e.DB.prepare("DELETE FROM cp_sessions WHERE kind='admin'"), e.DB.prepare("DELETE FROM cp_login_fail WHERE k LIKE 'admin%'")]);   // 열려 있던 로그인을 끊고, 틀려서 걸린 잠금도 푼다
  await log(h, req, '단지 관리자 비밀번호 리셋', s.name);
  await log(e, req, '관리자 비밀번호 변경', '본사 통합관리자가 리셋(임시 비밀번호 발급)');
  return json({ password: pw, until: stamp(until) });
}
async function superPassword(h, req, b) {
  const hash = await superPwHash(h);
  if (!hash || !(await checkPw(b.current, hash))) bad('지금 비밀번호가 맞지 않습니다.', 401);
  const n = String(b.next || ''); pwRule(n);
  await putSetting(h, 'super_pw', await hashPw(n));
  await h.DB.prepare("DELETE FROM cp_sessions WHERE kind='super'").run();
  await log(h, req, '통합관리자 비밀번호 변경');
  return json({ ok: true }, 200, { 'set-cookie': setCookie('cp_h', await newSession(h, 'super', 'super', ADMIN_TTL), true) });
}
// 입장권 확인 → 이 단지 관리자 로그인으로 바꾼다 (입장권은 한 번 쓰면 사라짐)
async function sso(env, req, b, url) {
  const tok = url.searchParams.get('t') || '';
  const go = (h = {}) => new Response(null, { status: 302, headers: { location: '/admin.html', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...h } });
  if (!/^[0-9a-f]{64}$/.test(tok)) return go();
  const r = await env.DB.prepare("SELECT expires_at FROM cp_sessions WHERE token=? AND kind='ticket'").bind(await sha(tok)).first();
  await env.DB.prepare("DELETE FROM cp_sessions WHERE token=? AND kind='ticket'").bind(await sha(tok)).run();
  if (!r || r.expires_at < Date.now()) return go();
  await log(env, req, '로그인', '본사 통합관리자에서 들어옴');
  return go({ 'set-cookie': setCookie('cp_a', await newSession(env, 'admin', 'sso', ADMIN_TTL), true) });
}
const SUPER_OPEN = { 'GET /api/super/state': async (h) => json({ setup: await setupOpen(h) }), 'POST /api/super/setup': superSetup, 'POST /api/super/login': superLogin, 'POST /api/super/logout': async (h, req) => { await endSession(h, req, 'super'); return json({ ok: true }, 200, { 'set-cookie': clearCookie('cp_h') }); } };
const SUPER = {
  'GET /api/super/me': async () => json({ ok: true }),
  'GET /api/super/sites': superSites,
  'POST /api/super/enter': superEnter,
  'POST /api/super/admin-password': superAdminPw,
  'POST /api/super/admin-reset': superAdminReset,
  'POST /api/super/subdomain': superSub,
  'POST /api/super/site-add': superSiteAdd,
  'POST /api/super/site-name': superSiteName,
  'POST /api/super/site-remove': superSiteRemove,
  'POST /api/super/password': superPassword,
  'GET /api/super/logs': async (h) => adminLogs(h),
};

/* ---------- 상담·체험 신청 (2026-12-29) ----------
   로그인 없이 이름·연락처만 받는다. 표를 늘리지 않고 cp_settings 의 'cs:<접수 시각>-<난수>' 줄에 둔다(세대원 정보 hh: 와 같은 방식).
   단지 관리자가 '상담 신청' 탭에서 보고, 연락처는 가려서 보내며 '보기'는 기록을 남긴다. 접수 6개월 뒤 자동으로 지운다. */
const CONSULT = { pt: 'PT 상담', pilates: '필라테스 상담', trial: '무료체험 신청' };
const CONSULT_ST = ['신청', '연락완료'];
const KEEP_CONSULT = 180 * DAY;
const CS_KEY = /^cs:\d{13}-[a-f0-9]{8}$/;
const csAll = async (env) => ((await env.DB.prepare("SELECT k, v FROM cp_settings WHERE k LIKE 'cs:%'").all()).results || [])
  .map((r) => { try { return { ...JSON.parse(r.v), key: r.k }; } catch { return null; } }).filter((x) => x && CS_KEY.test(x.key)).sort((a, b) => b.at - a.at);
async function csOne(env, k) {
  const key = String(k || ''); if (!CS_KEY.test(key)) bad('없는 신청입니다.', 404);
  const v = await getSetting(env, key); if (!v) bad('없는 신청입니다.', 404);
  return { ...JSON.parse(v), key };
}
const csName = (x) => CONSULT[x.kind] || '상담';
const pubConsult = (x) => ({ key: x.key, kind: x.kind, kindName: csName(x), name: x.name, phone: maskPhone(x.phone), memo: x.memo || '', status: CONSULT_ST.includes(x.status) ? x.status : '신청', at: stamp(x.at) });
async function consult(env, req, b) {
  const c = await content(env);
  if (((c.saved && c.saved.site) || {}).consult === false) bad('지금은 상담·체험 신청을 받지 않습니다.');
  const kind = str(b.kind, 10); if (!Object.prototype.hasOwnProperty.call(CONSULT, kind)) bad('신청 종류가 올바르지 않습니다.');
  const name = str(b.name, 20), phone = digits(b.phone).slice(0, 11), memo = str(b.memo, 200);
  if (!name) bad('이름을 적어 주십시오.');
  if (!/^01\d{8,9}$/.test(phone)) bad('연락처를 정확히 적어 주십시오.');
  if (!b.agree) bad('개인정보 수집·이용에 동의해 주십시오.');
  await rate(env, 'r:cs:' + ipKey(req), 5, 3600000);   // 한 회선에서 1시간에 5건까지
  const all = await csAll(env), now = Date.now();
  if (all.length >= 2000) bad('지금은 신청을 받을 수 없습니다. 관리사무소로 문의해 주십시오.', 503);
  if (all.some((x) => x.kind === kind && x.phone === phone && x.status === '신청' && now - x.at < DAY)) bad('같은 연락처로 이미 접수된 신청이 있습니다. 담당 선생님 배정 후 연락드리겠습니다.');
  const u = await me(env, req);   // 로그인한 회원이 낸 신청은 마이페이지에서 볼 수 있게 회원과 묶는다 (가입 시각까지 맞아야 같은 회원)
  await putSetting(env, 'cs:' + now + '-' + rand(4), JSON.stringify({ kind, name, phone, memo, status: '신청', at: now, ...(u ? { uid: u.id, ujoin: u.joined_at } : {}) }));
  return json({ ok: true, kindName: CONSULT[kind] });
}
async function myConsults(env, req) {
  const u = await me(env, req); if (!u) return json([]);
  return json((await csAll(env)).filter((x) => x.uid === u.id && x.ujoin === u.joined_at).map((x) => ({ kindName: csName(x), name: x.name, status: CONSULT_ST.includes(x.status) ? x.status : '신청', at: stamp(x.at) })));
}
async function adminConsults(env) { return json((await csAll(env)).map(pubConsult)); }
async function adminConsultStatus(env, req, b) {
  if (!CONSULT_ST.includes(b.status)) bad('알 수 없는 상태입니다.');
  const { key, ...x } = await csOne(env, b.key);
  await putSetting(env, key, JSON.stringify({ ...x, status: b.status }));
  await log(env, req, '상담 상태 변경', `${csName(x)} (${x.name}) → ${b.status}`);
  return json({ ok: true });
}
async function adminConsultRemove(env, req, b) {
  const x = await csOne(env, b.key);
  await env.DB.prepare('DELETE FROM cp_settings WHERE k=?').bind(x.key).run();
  await log(env, req, '상담 신청 삭제', `${csName(x)} (${x.name})`);
  return json({ ok: true });
}

/* ---------- 보관 기간이 지난 정보 파기 (매일) ---------- */
async function purge(env) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM cps_sessions WHERE expires_at<?').bind(now),
    env.DB.prepare('DELETE FROM cps_login_fail WHERE until<? AND until>0').bind(now - DAY),
    env.DB.prepare('DELETE FROM cps_admin_logs WHERE at<?').bind(now - KEEP_LOGS),
    env.DB.prepare("DELETE FROM cps_settings WHERE k LIKE 'cs:%' AND k<?").bind('cs:' + (now - KEEP_CONSULT)),   // 상담·체험 신청: 접수 6개월 뒤
  ]);
}

/* ---------- 길 찾기 ---------- */
const ROUTES = {
  'GET /api/boot': boot,
  'GET /api/img': heroImage,
  'GET /api/id-taken': async (env, req, b, url) => (await rate(env, 'r:id:' + ipKey(req), 30, 10 * 60000), json({ taken: !!(await env.DB.prepare('SELECT 1 FROM cp_users WHERE id=?').bind(str(url.searchParams.get('id'), 20).toLowerCase()).first()) })),
  'POST /api/signup': signup,
  'POST /api/signin': signin,
  'POST /api/signout': async (env, req) => { await endSession(env, req, 'user'); return json({ ok: true }, 200, { 'set-cookie': clearCookie('cp_s') }); },
  'POST /api/me': updateMe,
  'POST /api/family': saveFamily,
  'POST /api/withdraw': withdraw,
  'POST /api/apply': apply,
  'POST /api/consult': consult,
  'GET /api/my-apps': myApps,
  'GET /api/my-consults': myConsults,
  'POST /api/cancel': cancel,
  'GET /api/sso': sso,
  'POST /api/admin/login': adminLogin,
  'POST /api/admin/logout': async (env, req) => { await endSession(env, req, 'admin'); await log(env, req, '로그아웃'); return json({ ok: true }, 200, { 'set-cookie': clearCookie('cp_a') }); },
};
const ADMIN = {
  'GET /api/admin/me': async (env, req) => json({ ok: true, ...((await adminTmp(env)) && (await session(env, req, 'admin')) === 'admin' ? { mustChange: true } : {}) }),
  'GET /api/admin/apps': adminApps,
  'GET /api/admin/users': adminUsers,
  'GET /api/admin/logs': adminLogs,
  'POST /api/admin/reveal': adminReveal,
  'POST /api/admin/export': adminExport,
  'POST /api/admin/status': adminStatus,
  'POST /api/admin/remove': adminRemove,
  'GET /api/admin/consults': adminConsults,
  'POST /api/admin/consult-status': adminConsultStatus,
  'POST /api/admin/consult-remove': adminConsultRemove,
  'POST /api/admin/remove-user': adminRemoveUser,
  'POST /api/admin/reset-user-pw': adminResetUserPw,
  'POST /api/admin/content': adminContent,
  'POST /api/admin/hero-image': adminHeroImage,
  'POST /api/admin/password': adminPassword,
};

/* 화면 파일: 1번 단지 이름으로 적혀 있는 글자를 접속한 단지 이름으로 바꿔 보낸다 (관리자가 '기본 설정'에서 이름을 바꾸면 그 값이 우선) */
async function page(env, req, url, site) {
  const res = await env.ASSETS.fetch(req);
  if (url.pathname === '/manifest.webmanifest' && res.status === 200) {   // 홈 화면에 추가할 때 보이는 이름: 관리자가 정한 단지 이름 → 없으면 등록된 이름
    let name = site.name; try { const row = await env.DB.prepare("SELECT v FROM cps_settings WHERE site=? AND k='content'").bind(site.key).first(); const n = row && JSON.parse(row.v).site.name; if (typeof n === 'string' && n.trim()) name = n.trim().slice(0, 40); } catch (e) {}
    if (name === FIRST) return res;
    const m = await res.json(); m.name = name + ' PASS'; m.short_name = name;
    return new Response(JSON.stringify(m), { status: 200, headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'no-cache' } });
  }
  if (site.name === FIRST || res.status !== 200) return res;
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html') && url.pathname !== '/js/data.js') return res;
  const h = new Headers(res.headers); h.delete('etag'); h.delete('content-length'); h.set('cache-control', 'no-cache');
  return new Response((await res.text()).split(FIRST).join(site.name), { status: 200, headers: h });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.protocol === 'http:' && url.hostname.endsWith('js-homesquare.kr')) { url.protocol = 'https:'; return Response.redirect(url.href, 301); }
    const raw = env.DB, site = await resolveSite(raw, url.hostname);
    if (!site) {   // 우리 도메인이지만 어느 단지 주소도 아님
      if (PASS_THROUGH.includes(url.hostname.slice(0, -BASE.length - 1))) return fetch(req);
      return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>없는 주소</title><body style="font-family:sans-serif;text-align:center;padding:18vh 20px;color:#333"><h1 style="font-size:20px">없는 주소입니다</h1><p style="color:#777">주소가 바뀌었을 수 있습니다. 관리사무소에 새 주소를 문의해 주세요.</p>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    if (!url.pathname.startsWith('/api/')) return page(env, req, url, site);
    env = { ...env, RAW: raw, DB: siteDb(raw, site.key), site: site.key };   // 이 아래로는 이 단지 자료만 보인다
    try {
      const key = req.method + ' ' + url.pathname;
      let b = {};
      if (req.method === 'POST') {
        // 다른 사이트에서 몰래 보내는 요청 막기: 같은 주소에서 보낸 JSON 만 받음
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin) bad('허용되지 않은 요청입니다.', 403);
        if (!(req.headers.get('content-type') || '').includes('application/json')) bad('허용되지 않은 요청입니다.', 415);
        const t = await req.text(); if (t.length > (url.pathname === '/api/admin/hero-image' ? 1000000 : 250000)) bad('내용이 너무 깁니다.', 413);
        try { b = t ? JSON.parse(t) : {}; } catch { bad('잘못된 요청입니다.'); }
      }
      if (url.pathname.startsWith('/api/super/')) {
        const h = { ...env, DB: siteDb(raw, 'hq'), site: 'hq' };
        if (SUPER_OPEN[key]) return await SUPER_OPEN[key](h, req, b, url);
        if (!SUPER[key]) return json({ error: '없는 주소입니다.' }, 404);
        if (!(await session(h, req, 'super'))) bad('본사 통합관리자 로그인이 필요합니다.', 401);
        return await SUPER[key](h, req, b, url);
      }
      if (ROUTES[key]) return await ROUTES[key](env, req, b, url);
      if (ADMIN[key]) {
        await needAdmin(env, req);
        if (!TMP_FREE.includes(key) && (await adminTmp(env)) && (await session(env, req, 'admin')) === 'admin') bad('새 비밀번호를 먼저 정해 주십시오.', 403);
        return await ADMIN[key](env, req, b, url);
      }
      return json({ error: '없는 주소입니다.' }, 404);
    } catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: '서버에 문제가 생겼습니다. 잠시 뒤 다시 시도해 주십시오.' }, 500);
    }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(purge(env)); },
};
