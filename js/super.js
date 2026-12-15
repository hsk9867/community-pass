/* 본사 통합관리자 화면 (2026-12-15, 시안) — 전체 단지 현황, 전체 신청 내역(엑셀), 지점 관리자 계정
   · 첫 단지(지금 사이트)는 이 브라우저에 저장된 실제 시안 자료(CP.apps / CP.users)를 그대로 읽는다.
   · '예시' 단지는 화면을 보여 주기 위한 가상 자료로, 날짜 기준으로 매번 같은 값이 만들어진다(저장하지 않음).
   · 지점 관리자 계정과 통합관리자 비밀번호는 localStorage 'cp_super_v1' 에 저장한다.
   서버(Cloudflare Worker + D1)로 옮길 때는 load() 와 S(저장) 부분만 서버 호출로 바꾸면 된다. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var won = function (n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var stamp = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  var C = CP.content(), view = $('view'), tab = 'dash';
  var ST = { '신청': 's1', '확정': 's2', '취소요청': 's3', '취소': 's4' };
  var NOW = new Date(), THIS = NOW.getFullYear() + '-' + pad(NOW.getMonth() + 1);
  var F = { site: '', cat: '', st: '', month: '', q: '' };
  var SITES = [], ALL = [];   /* 단지 목록, 모든 단지의 신청(단지 정보 붙임) */
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400); }

  /* ---------- 저장(통합관리자 비밀번호·지점 관리자 계정) ---------- */
  var SK = 'cp_super_v1';
  var S = (function () { try { return JSON.parse(localStorage.getItem(SK)) || {}; } catch (e) { return {}; } })();
  function keep() { try { localStorage.setItem(SK, JSON.stringify(S)); return true; } catch (e) { return false; } }

  /* ---------- 예시 단지 자료 만들기 (씨앗 값이 같으면 늘 같은 결과) ---------- */
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
  var EX = [
    { id: 'ex1', name: '천안 푸른마을', region: '충남 천안', users: 412, per: 46, seed: 11 },
    { id: 'ex2', name: '아산 한빛마을', region: '충남 아산', users: 268, per: 29, seed: 23 },
    { id: 'ex3', name: '세종 새솔마을', region: '세종', users: 530, per: 61, seed: 37 }
  ];
  var FAM = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권'];
  function sample(site) {
    var r = rng(site.seed), out = [], items = C.items.filter(function (i) { return i.visible !== false; });
    var cat = function (id) { var c = C.cats.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; };
    for (var back = 0; back < 3; back++) {
      var d0 = new Date(NOW.getFullYear(), NOW.getMonth() - back, 1), last = back ? new Date(NOW.getFullYear(), NOW.getMonth() - back + 1, 0).getDate() : NOW.getDate();
      var n = Math.round(site.per * (back ? 0.85 + r() * 0.3 : Math.max(0.25, NOW.getDate() / 30)));
      for (var k = 0; k < n; k++) {
        var it = items[Math.floor(r() * items.length)], day = 1 + Math.floor(r() * last), x = r();
        var st = back ? (x < 0.86 ? '확정' : x < 0.95 ? '취소' : '취소요청') : (x < 0.42 ? '신청' : x < 0.88 ? '확정' : x < 0.94 ? '취소요청' : '취소');
        var dt = new Date(d0.getFullYear(), d0.getMonth(), day, 8 + Math.floor(r() * 13), Math.floor(r() * 60));
        out.push({
          no: String(dt.getFullYear()).slice(2) + pad(dt.getMonth() + 1) + pad(dt.getDate()) + '-' + ('00' + (1 + Math.floor(r() * 40))).slice(-3),
          createdAt: stamp(dt), cat: it.cat, catName: cat(it.cat), itemName: it.name, period: it.period || '', qty: 1, amount: it.price || 0,
          name: FAM[Math.floor(r() * FAM.length)] + '○○', dong: 101 + Math.floor(r() * 12), ho: (1 + Math.floor(r() * 20)) * 100 + 1 + Math.floor(r() * 4),
          phone: '010-****-' + ('000' + Math.floor(r() * 10000)).slice(-4), birth: '', status: st, memo: '', userId: ''
        });
      }
    }
    return out.sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
  }
  function load() {
    return Promise.all([CP.apps(), CP.users()]).then(function (v) {
      SITES = [{ id: 'main', name: C.site.name, region: '충남 천안', real: true, users: v[1].length, apps: v[0] }]
        .concat(EX.map(function (e) { return { id: e.id, name: e.name, region: e.region, real: false, users: e.users, apps: sample(e) }; }));
      ALL = [];
      SITES.forEach(function (s) { s.apps.forEach(function (a) { ALL.push(Object.assign({}, a, { siteId: s.id, siteName: s.name })); }); });
      ALL.sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; });
      if (!Array.isArray(S.admins)) {   /* 처음 한 번: 단지마다 관리자 계정 하나씩 */
        S.admins = SITES.map(function (s, i) { return { id: ['bd_admin', 'pureun_admin', 'hanbit_admin', 'saesol_admin'][i], siteId: s.id, name: ['관리사무소', '김○○', '이○○', '박○○'][i], phone: s.real ? '' : '010-****-' + (1200 + i * 37), status: '사용', createdAt: stamp(new Date(NOW.getFullYear(), NOW.getMonth() - 2, 3 + i, 10, 0)), lastLogin: s.real ? '' : stamp(new Date(NOW.getFullYear(), NOW.getMonth(), Math.max(1, NOW.getDate() - i), 9, 12 + i)) }; });
        keep();
      }
    });
  }
  var siteName = function (id) { var s = SITES.filter(function (x) { return x.id === id; })[0]; return s ? s.name : '(삭제된 단지)'; };
  var isReal = function (id) { return SITES.some(function (x) { return x.id === id && x.real; }); };
  var badge = function (s) { return s.real ? '<span class="tag live">시안 자료</span>' : '<span class="tag ex">예시</span>'; };

  /* ---------- 로그인 ---------- */
  function gate() {
    var ok = false; try { ok = sessionStorage.getItem('cp_super') === '1'; } catch (e) {}
    if (ok) return start();
    $('login').hidden = false;
    $('lf').onsubmit = function (e) {
      e.preventDefault();
      if (String($('pw').value) !== String(S.pw || '0000')) { $('lerr').textContent = '비밀번호가 맞지 않습니다.'; return; }
      try { sessionStorage.setItem('cp_super', '1'); } catch (e2) {} $('login').hidden = true; start();
    };
  }
  function start() {
    $('adm').hidden = false;
    $('tabs').onclick = function (e) { var b = e.target.closest('button'); if (b) go(b.dataset.t); };
    $('logout').onclick = function () { try { sessionStorage.removeItem('cp_super'); } catch (e) {} location.reload(); };
    $('chpw').onclick = pwForm;
    load().then(function () { go('dash'); });
  }
  function go(t) { tab = t; document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); }); ({ dash: drawDash, apps: drawApps, admins: drawAdmins })[t](); window.scrollTo(0, 0); }
  function pwForm() {
    if ($('pwf')) { $('pwf').remove(); return; }
    var d = document.createElement('form'); d.className = 'it'; d.id = 'pwf';
    d.innerHTML = '<h3>통합관리자 비밀번호 변경</h3><div class="g"><label>새 비밀번호 (4자 이상)<input id="np1" type="password" autocomplete="new-password"></label><label>한 번 더<input id="np2" type="password" autocomplete="new-password"></label><span></span><span></span><button class="btn dark sm" type="submit">변경</button></div>';
    view.parentNode.insertBefore(d, view);
    d.onsubmit = function (e) {
      e.preventDefault();
      var a = $('np1').value, b = $('np2').value;
      if (a.length < 4) return toast('비밀번호는 4자 이상으로 정해 주세요.');
      if (a !== b) return toast('두 비밀번호가 서로 다릅니다.');
      S.pw = a; keep(); d.remove(); toast('비밀번호를 바꿨습니다.');
    };
    $('np1').focus();
  }

  /* ---------- 전체 현황 ---------- */
  var cntOf = function (l, st) { return l.filter(function (a) { return a.status === st; }).length; };
  var monthOf = function (l) { return l.filter(function (a) { return String(a.createdAt).slice(0, 7) === THIS; }); };
  var sumOf = function (l) { return l.filter(function (a) { return a.status !== '취소'; }).reduce(function (s, a) { return s + (a.amount || 0); }, 0); };
  function drawDash() {
    var rows = SITES.map(function (s) { var m = monthOf(s.apps); return { s: s, users: s.users, all: s.apps.length, wait: cntOf(s.apps, '신청'), ok: cntOf(s.apps, '확정'), cancel: cntOf(s.apps, '취소요청'), mCnt: m.length, mSum: sumOf(m) }; });
    var tot = function (k) { return rows.reduce(function (x, r) { return x + r[k]; }, 0); };
    var top = Math.max.apply(null, rows.map(function (r) { return r.mSum; }).concat([1]));
    var mm = NOW.getMonth() + 1;
    var todo = ALL.filter(function (a) { return a.status === '신청' || a.status === '취소요청'; }).slice(0, 8);
    var mAll = monthOf(ALL);
    view.innerHTML =
      '<div class="kpis">' + [['운영 단지', SITES.length, '곳'], ['전체 회원', tot('users').toLocaleString('ko-KR'), '명'], [mm + '월 신청', tot('mCnt').toLocaleString('ko-KR'), '건'], [mm + '월 신청 금액 (취소 제외)', tot('mSum').toLocaleString('ko-KR'), '원'], ['확인이 필요한 신청', (tot('wait') + tot('cancel')).toLocaleString('ko-KR'), '건', 1]]
        .map(function (k) { return '<div' + (k[3] ? ' class="hot"' : '') + '><small>' + k[0] + '</small><b class="num">' + k[1] + '<i>' + k[2] + '</i></b></div>'; }).join('') + '</div>' +
      '<div class="sech"><h2>단지별 현황</h2><span>' + NOW.getFullYear() + '년 ' + mm + '월 ' + NOW.getDate() + '일 기준</span></div>' +
      '<div class="tw"><table><thead><tr><th>단지</th><th>지역</th><th class="r">회원</th><th class="r">전체 신청</th><th class="r">확인 전</th><th class="r">확정</th><th class="r">취소 요청</th><th class="r">' + mm + '월 신청</th><th>' + mm + '월 신청 금액</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td><b>' + esc(r.s.name) + '</b>' + badge(r.s) + '</td><td>' + esc(r.s.region) + '</td><td class="r num">' + r.users.toLocaleString('ko-KR') + '</td><td class="r num">' + r.all + '</td><td class="r num">' + (r.wait ? '<b style="color:#1d4fd8">' + r.wait + '</b>' : 0) + '</td><td class="r num">' + r.ok + '</td><td class="r num">' + (r.cancel ? '<b style="color:#9a6400">' + r.cancel + '</b>' : 0) + '</td><td class="r num">' + r.mCnt + '</td>' +
          '<td><div class="meter"><i><u style="width:' + Math.round(r.mSum / top * 100) + '%"></u></i><span class="num">' + won(r.mSum) + '</span></div></td>' +
          '<td><button class="lnk" data-site="' + r.s.id + '">신청 내역</button>' + (r.s.real ? '<a class="lnk" href="admin.html" target="_blank">관리자 화면 ↗</a>' : '') + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><td>합계</td><td></td><td class="r num">' + tot('users').toLocaleString('ko-KR') + '</td><td class="r num">' + tot('all') + '</td><td class="r num">' + tot('wait') + '</td><td class="r num">' + tot('ok') + '</td><td class="r num">' + tot('cancel') + '</td><td class="r num">' + tot('mCnt') + '</td><td class="num" style="text-align:right;padding-right:12px">' + won(tot('mSum')) + '</td><td></td></tr></tfoot></table></div>' +
      '<div class="sech"><h2>시설별 ' + mm + '월 신청</h2><span>전체 단지 합계</span></div>' +
      '<div class="tw"><table><thead><tr><th>시설</th>' + SITES.map(function (s) { return '<th class="r">' + esc(s.name) + '</th>'; }).join('') + '<th class="r">합계</th><th class="r">금액 (취소 제외)</th></tr></thead><tbody>' +
      C.cats.map(function (c) {
        var l = mAll.filter(function (a) { return a.cat === c.id; });
        return '<tr><td><b>' + esc(c.short) + '</b></td>' + SITES.map(function (s) { return '<td class="r num">' + l.filter(function (a) { return a.siteId === s.id; }).length + '</td>'; }).join('') + '<td class="r num"><b>' + l.length + '</b></td><td class="r num">' + won(sumOf(l)) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="sech"><h2>확인이 필요한 신청</h2><span>확인 전 · 취소 요청, 최근 8건</span></div>' +
      (todo.length ? '<div class="tw"><table><thead><tr><th>신청일시</th><th>단지</th><th>이용권</th><th>이용자</th><th>동호수</th><th class="r">금액</th><th>상태</th></tr></thead><tbody>' +
        todo.map(function (a) { return '<tr><td class="num">' + esc(a.createdAt) + '</td><td>' + esc(a.siteName) + '</td><td>' + esc(a.itemName) + '</td><td><b>' + esc(a.name) + '</b></td><td class="num">' + esc(a.dong) + '동 ' + esc(a.ho) + '호</td><td class="r num">' + won(a.amount) + '</td><td><span class="tag ' + ST[a.status] + '">' + esc(a.status) + '</span></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<div class="empty">확인이 필요한 신청이 없습니다.</div>');
    view.querySelectorAll('[data-site]').forEach(function (b) { b.onclick = function () { F = { site: b.dataset.site, cat: '', st: '', month: '', q: '' }; go('apps'); }; });
  }

  /* ---------- 전체 신청 내역 ---------- */
  function filtered() {
    var k = F.q.trim().replace(/-/g, '');
    return ALL.filter(function (a) {
      return (!F.site || a.siteId === F.site) && (!F.cat || a.cat === F.cat) && (!F.st || a.status === F.st) && (!F.month || String(a.createdAt).slice(0, 7) === F.month) &&
        (!k || [a.siteName, a.name, a.userId || '', a.phone, a.dong + '동', a.ho + '호', a.dong + '-' + a.ho, a.no, a.itemName].join(' ').replace(/-/g, '').indexOf(k) >= 0);
    });
  }
  function drawApps() {
    var months = []; ALL.forEach(function (a) { var m = String(a.createdAt).slice(0, 7); if (months.indexOf(m) < 0) months.push(m); }); months.sort().reverse();
    view.innerHTML = '<div class="bar"><select id="f-site"><option value="">전체 단지</option>' + SITES.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('') + '</select>' +
      '<select id="f-cat"><option value="">전체 시설</option>' + C.cats.map(function (c) { return '<option value="' + c.id + '">' + esc(c.short) + '</option>'; }).join('') + '</select>' +
      '<select id="f-st"><option value="">전체 상태</option>' + CP.STATUS.map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select>' +
      '<select id="f-month"><option value="">전체 기간</option>' + months.map(function (m) { return '<option value="' + m + '">' + m.replace('-', '년 ') + '월 신청</option>'; }).join('') + '</select>' +
      '<input id="f-q" placeholder="단지·이름·연락처·동호수 검색"><button class="btn dark sm" id="xls" style="margin-left:auto;height:40px">⬇ 엑셀 내려받기</button></div><div id="tbl"></div>';
    ['site', 'cat', 'st', 'month'].forEach(function (k) { $('f-' + k).value = F[k]; $('f-' + k).onchange = function () { F[k] = this.value; table(); }; });
    $('f-q').value = F.q; $('f-q').oninput = function () { F.q = this.value; table(); };
    $('xls').onclick = excel; table();
  }
  function table() {
    var l = filtered(), show = l.slice(0, 300);
    $('tbl').innerHTML = l.length ? '<p class="cnt">조회 ' + l.length + '건 · 합계 <b class="num">' + won(sumOf(l)) + '</b> (취소 제외)' + (l.length > show.length ? ' · 화면에는 최근 300건만 보입니다. 전체는 엑셀로 내려받아 주세요.' : '') + ' · 상태 변경은 각 단지 관리자 화면에서 합니다.</p>' +
      '<div class="tw"><table><thead><tr><th>신청일시</th><th>단지</th><th>신청번호</th><th>이용권</th><th>이용자</th><th>동호수</th><th>연락처</th><th class="r">금액</th><th>상태</th><th>남긴 말</th></tr></thead><tbody>' +
      show.map(function (a) {
        return '<tr><td class="num">' + esc(a.createdAt) + '</td><td>' + esc(a.siteName) + '</td><td class="num">' + esc(a.no) + '</td><td>' + esc(a.itemName) + (a.qty > 1 ? ' ×' + a.qty : '') + '</td><td><b>' + esc(a.name) + '</b></td><td class="num">' + esc(a.dong) + '동 ' + esc(a.ho) + '호</td><td class="num">' + esc(a.phone) + '</td><td class="r num">' + won(a.amount) + '</td><td><span class="tag ' + ST[a.status] + '">' + esc(a.status) + '</span></td><td class="memo">' + esc(a.memo || '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">조건에 맞는 신청 내역이 없습니다.</div>';
  }
  /* 지금 화면에 걸린 조건 그대로 .xlsx 로 내려받기 (단지 열 포함) */
  function excel() {
    var l = filtered();
    if (!l.length) return toast('내려받을 신청 내역이 없습니다.');
    if (!window.XLSX) return toast('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    var head = ['단지', '신청번호', '신청일시', '시설', '이용권', '이용기간', '수량', '금액', '이용자', '동', '호', '연락처', '생년월일', '상태', '남긴 말', '회원 아이디'];
    var rows = l.map(function (a) { return [a.siteName, a.no, a.createdAt, a.catName || '', a.itemName, a.period || '', a.qty || 1, a.amount || 0, a.name, a.dong, a.ho, a.phone, a.birth || '', a.status, a.memo || '', a.userId || '']; });
    var ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
    ws['!cols'] = [18, 12, 17, 16, 34, 24, 6, 10, 10, 7, 7, 15, 11, 9, 30, 14].map(function (w) { return { wch: w }; });
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };
    for (var r = 1; r <= rows.length; r++) { var cell = ws[XLSX.utils.encode_cell({ r: r, c: 7 })]; if (cell) cell.z = '#,##0'; }
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '전체 신청 내역');
    /* 단지별 요약 시트 */
    var sum = [['단지', '조회 건수', '확인 전', '확정', '취소 요청', '취소', '금액(취소 제외)']].concat(SITES.map(function (s) { var x = l.filter(function (a) { return a.siteId === s.id; }); return [s.name, x.length, cntOf(x, '신청'), cntOf(x, '확정'), cntOf(x, '취소요청'), cntOf(x, '취소'), sumOf(x)]; }));
    var ws2 = XLSX.utils.aoa_to_sheet(sum); ws2['!cols'] = [18, 10, 9, 9, 10, 8, 16].map(function (w) { return { wch: w }; });
    for (var r2 = 1; r2 < sum.length; r2++) { var c2 = ws2[XLSX.utils.encode_cell({ r: r2, c: 6 })]; if (c2) c2.z = '#,##0'; }
    XLSX.utils.book_append_sheet(wb, ws2, '단지별 요약');
    XLSX.writeFile(wb, '통합_신청내역_' + NOW.getFullYear() + pad(NOW.getMonth() + 1) + pad(NOW.getDate()) + '.xlsx');
  }

  /* ---------- 지점 관리자 계정 ---------- */
  var note = '';   /* 방금 만든 임시 비밀번호 안내 (화면에 한 번만) */
  function tempPw() { var c = 'abcdefghjkmnpqrstuvwxyz23456789', s = '', a = new Uint32Array(8); (window.crypto || { getRandomValues: function (x) { for (var i = 0; i < x.length; i++) x[i] = Math.floor(Math.random() * 1e9); } }).getRandomValues(a); for (var i = 0; i < 8; i++) s += c[a[i] % c.length]; return s; }
  function drawAdmins() {
    var l = S.admins || [];
    view.innerHTML = (note ? '<div class="pwbox">' + note + '</div>' : '') +
      '<form class="it" id="af"><h3>지점 관리자 계정 만들기</h3><div class="g">' +
      '<label>단지<select id="a-site">' + SITES.map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>아이디 (영문 소문자·숫자·_ 4~20자)<input id="a-id" autocomplete="off" maxlength="20"></label>' +
      '<label>담당자 이름<input id="a-nm" maxlength="20"></label><label>연락처<input id="a-ph" inputmode="tel" maxlength="20"></label>' +
      '<button class="btn dark sm" type="submit">계정 만들기</button></div></form>' +
      '<p class="cnt">지점 관리자 ' + l.length + '명 · 지점 관리자는 자기 단지의 신청·회원·이용권만 볼 수 있습니다.</p>' +
      (l.length ? '<div class="tw"><table><thead><tr><th>단지</th><th>아이디</th><th>담당자</th><th>연락처</th><th>만든 날</th><th>최근 접속</th><th>상태</th><th></th></tr></thead><tbody>' +
        l.map(function (a, i) {
          return '<tr><td><b>' + esc(siteName(a.siteId)) + '</b></td><td class="num">' + esc(a.id) + '</td><td>' + esc(a.name) + '</td><td class="num">' + esc(a.phone || '-') + '</td><td class="num">' + esc(String(a.createdAt).slice(0, 10)) + '</td><td class="num">' + esc(a.lastLogin || '-') + '</td>' +
            '<td><span class="tag ' + (a.status === '사용' ? 's2' : 's4') + '">' + esc(a.status) + '</span></td>' +
            '<td><button class="lnk" data-act="pw" data-i="' + i + '">비밀번호 초기화</button><button class="lnk" data-act="tg" data-i="' + i + '">' + (a.status === '사용' ? '사용 중지' : '다시 사용') + '</button><button class="lnk warn" data-act="del" data-i="' + i + '">삭제</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">등록된 지점 관리자가 없습니다.</div>');
    note = '';
    $('af').onsubmit = function (e) {
      e.preventDefault();
      var id = $('a-id').value.trim().toLowerCase(), nm = $('a-nm').value.trim(), site = $('a-site').value;
      if (!/^[a-z0-9_]{4,20}$/.test(id)) return toast('아이디는 영문 소문자·숫자·_ 4~20자로 정해 주세요.');
      if (S.admins.some(function (a) { return a.id === id; })) return toast('이미 있는 아이디입니다.');
      if (!nm) return toast('담당자 이름을 적어 주세요.');
      var pw = tempPw();
      S.admins.unshift({ id: id, siteId: site, name: nm, phone: $('a-ph').value.trim(), status: '사용', createdAt: stamp(new Date()), lastLogin: '' });
      keep(); issued(id, site, pw, '계정을 만들었습니다.');
    };
    view.querySelectorAll('[data-act]').forEach(function (b) {
      b.onclick = function () {
        var a = S.admins[+b.dataset.i], act = b.dataset.act;
        if (!a) return;
        if (act === 'tg') { a.status = a.status === '사용' ? '중지' : '사용'; keep(); toast(a.id + ' 계정을 "' + a.status + '"(으)로 바꿨습니다.'); return drawAdmins(); }
        /* 비밀번호 초기화·삭제는 한 번 더 눌러야 실행 */
        if (!b.dataset.arm) { b.dataset.arm = '1'; var t = b.textContent; b.textContent = '한 번 더 누르면 실행'; setTimeout(function () { delete b.dataset.arm; b.textContent = t; }, 3000); return; }
        if (act === 'del') { S.admins.splice(+b.dataset.i, 1); keep(); toast(a.id + ' 계정을 삭제했습니다.'); return drawAdmins(); }
        if (act === 'pw') issued(a.id, a.siteId, tempPw(), '비밀번호를 초기화했습니다.');
      };
    });
  }
  /* 임시 비밀번호 발급: 실제 시안 단지는 관리자 화면(admin.html) 비밀번호를 실제로 바꾼다 */
  function issued(id, site, pw, msg) {
    var done = function () {
      note = '<b>' + esc(id) + '</b> ' + msg + ' 임시 비밀번호 <b class="num">' + esc(pw) + '</b> — 이 안내는 지금 한 번만 보입니다. 담당자에게 전달해 주세요.' +
        (isReal(site) ? '<br>' + esc(siteName(site)) + ' 관리자 화면(admin.html)의 로그인 비밀번호가 이 값으로 바뀌었습니다.' : '');
      drawAdmins(); window.scrollTo(0, 0);
    };
    if (isReal(site)) CP.setPassword(pw).then(done); else done();
  }

  gate();
})();
