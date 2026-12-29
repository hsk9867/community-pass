/* 관리자 화면 — 신청 내역(엑셀 내려받기), 회원, 이용권 관리, 기본 설정, 접속 기록
   로그인·비밀번호 확인은 서버에서 합니다. 목록의 연락처·생년월일은 가려서 받고, '보기'·엑셀 내려받기는 서버에 기록이 남습니다. */
CP.ready.then(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var won = function (n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; };
  var C = CP.content(), view = $('view'), tab = 'apps', apps = [], F = { cat: '', st: '', month: '', q: '' };
  var ST = { '신청': 's1', '확정': 's2', '취소요청': 's3', '취소': 's4' };
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2400); }
  function oops(e) { if (e && e.status === 401) { toast('로그인이 끝났습니다. 다시 로그인해 주세요.'); setTimeout(function () { location.reload(); }, 1200); return; } toast((e && e.message) || '처리하지 못했습니다.'); }
  function save() { return CP.saveContent(C).then(function () { toast('저장했습니다.'); }).catch(oops); }
  function today() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()); }
  function askReason() { var r = window.prompt('개인정보가 담긴 파일입니다. 내려받는 이유를 적어 주세요.\n(예: 12월 이용권 확정 안내 문자 발송)\n\n받은 파일은 일이 끝나면 바로 지워 주세요.', ''); return r && r.trim() ? r.trim() : null; }
  function revealBtn(kind, key) { return ' <button class="rv" data-rk="' + kind + '" data-rv="' + esc(key) + '">보기</button>'; }
  var ROLE = { head: '세대주', member: '세대원' };
  function famText(l, full) { return (l || []).map(function (m) { return esc(m.name) + ' <small>(' + esc([m.rel].concat(full || m.birth || m.phone ? [m.birth, m.phone].filter(Boolean) : []).join(' · ')) + ')</small>'; }).join('<br>'); }
  function bindReveal(root) { root.querySelectorAll('[data-rv]').forEach(function (b) { b.onclick = function () { CP.reveal(b.dataset.rk, b.dataset.rv).then(function (r) { var tr = b.closest('tr'); tr.querySelector('.ph').textContent = r.phone; tr.querySelector('.bd').textContent = r.birth || ''; var fc = tr.querySelector('.fam'); if (fc && r.family) fc.innerHTML = famText(r.family, true); b.remove(); }).catch(oops); }; }); }

  /* ---------- 로그인 ---------- */
  function gate() {
    CP.adminMe().then(function (r) { if (r && r.mustChange) return forcePw(); if (r) return start(); showLogin(); });
  }
  function showLogin() {
    $('login').hidden = false;
    $('lf').onsubmit = function (e) {
      e.preventDefault();
      CP.login($('pw').value).then(function (r) { $('pw').value = ''; $('login').hidden = true; if (r && r.mustChange) return forcePw(); start(); }).catch(function (e2) { $('lerr').textContent = e2.message; });
    };
  }
  /* 임시 비밀번호로 들어온 관리자: 새 비밀번호를 정해야 관리자 화면이 열린다 */
  function forcePw() {
    $('login').hidden = true;
    var m = document.createElement('div'); m.style.cssText = 'position:fixed;inset:0;z-index:90;background:var(--soft,#f6f7f9);display:flex;align-items:center;justify-content:center;padding:20px';
    m.innerHTML = '<form style="background:#fff;border:1px solid var(--line,#e9eaee);border-radius:16px;padding:28px 24px;max-width:420px;width:100%"><h2 style="font-size:20px;margin:0 0 8px">새 비밀번호 정하기</h2>' +
      '<p style="font-size:14px;color:var(--ink2,#4a4d55);line-height:1.7;margin:0 0 16px">임시 비밀번호로 로그인했습니다. 앞으로 쓸 관리자 비밀번호를 정해야 관리자 화면을 쓸 수 있습니다.<br>영문과 숫자를 섞어 10자 이상</p>' +
      '<div class="f"><label>새 비밀번호</label><input id="fp1" type="password" autocomplete="new-password"></div><div class="f"><label>새 비밀번호 한 번 더</label><input id="fp2" type="password" autocomplete="new-password"></div>' +
      '<p id="fperr" style="color:var(--warn,#d92d20);font-size:14px;min-height:20px;margin:0 0 8px"></p><button class="btn dark full" type="submit">저장하고 들어가기</button></form>';
    document.body.appendChild(m);
    m.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var a = $('fp1').value, b = $('fp2').value;
      if (a !== b) { $('fperr').textContent = '두 칸에 적은 비밀번호가 서로 다릅니다.'; return; }
      CP.setPassword('', a).then(function () { m.remove(); toast('관리자 비밀번호를 정했습니다.'); start(); }).catch(function (e2) { $('fperr').textContent = e2.message; });
    };
  }
  function start() {
    $('adm').hidden = false; $('a-name').textContent = C.site.name + ' 관리자';
    $('tabs').onclick = function (e) { var b = e.target.closest('button'); if (b) go(b.dataset.t); };
    $('logout').onclick = function () { CP.logout().then(function () { location.reload(); }, function () { location.reload(); }); };
    go('apps');
  }
  function go(t) { tab = t; document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); }); ({ apps: drawApps, consults: drawConsults, users: drawUsers, items: drawItems, site: drawSite, logs: drawLogs })[t](); }

  /* ---------- 신청 내역 ---------- */
  function filtered() {
    var k = F.q.trim().replace(/-/g, '');
    return apps.filter(function (a) {
      return (!F.cat || a.cat === F.cat) && (!F.st || a.status === F.st) && (!F.month || String(a.createdAt).slice(0, 7) === F.month) &&
        (!k || [a.name, a.userId || '', a.phone4 || '', a.dong + '동', a.ho + '호', a.dong + '-' + a.ho, a.no, a.itemName].join(' ').replace(/-/g, '').indexOf(k) >= 0);
    });
  }
  function drawApps() {
    CP.apps().catch(function (e) { oops(e); return []; }).then(function (l) {
      apps = l;
      var months = []; l.forEach(function (a) { var m = String(a.createdAt).slice(0, 7); if (months.indexOf(m) < 0) months.push(m); });
      var cnt = function (s) { return l.filter(function (a) { return a.status === s; }).length; };
      view.innerHTML = '<div class="kpis">' + [['전체', l.length], ['신청(확인 전)', cnt('신청')], ['확정', cnt('확정')], ['취소 요청', cnt('취소요청')]].map(function (k) { return '<div><small>' + k[0] + '</small><b class="num">' + k[1] + '</b></div>'; }).join('') + '</div>' +
        '<div class="bar"><select id="f-cat"><option value="">전체 시설</option>' + C.cats.map(function (c) { return '<option value="' + c.id + '">' + esc(c.short) + '</option>'; }).join('') + '</select>' +
        '<select id="f-st"><option value="">전체 상태</option>' + CP.STATUS.map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select>' +
        '<select id="f-month"><option value="">전체 기간</option>' + months.map(function (m) { return '<option value="' + m + '">' + m.replace('-', '년 ') + '월 신청</option>'; }).join('') + '</select>' +
        '<input id="f-q" placeholder="이름·연락처 뒷자리·동호수 검색"><button class="btn dark sm" id="xls" style="margin-left:auto;height:40px">⬇ 엑셀 내려받기</button></div><div id="tbl"></div>';
      ['cat', 'st', 'month'].forEach(function (k) { $('f-' + k).value = F[k]; $('f-' + k).onchange = function () { F[k] = this.value; table(); }; });
      $('f-q').value = F.q; $('f-q').oninput = function () { F.q = this.value; table(); };
      $('xls').onclick = excel; table();
    });
  }
  function table() {
    var l = filtered();
    $('tbl').innerHTML = l.length ? '<p class="cnt">조회 ' + l.length + '건 · 합계 <b class="num">' + won(l.filter(function (a) { return a.status !== '취소'; }).reduce(function (s, a) { return s + (a.amount || 0); }, 0)) + '</b> (취소 제외)</p><div class="tw"><table><thead><tr><th>신청일시</th><th>신청번호</th><th>이용권</th><th>회원 아이디</th><th>이용자</th><th>동·호</th><th>연락처</th><th>생년월일</th><th>금액</th><th>상태</th><th>남긴 말</th><th></th></tr></thead><tbody>' +
      l.map(function (a) {
        return '<tr><td class="num">' + esc(a.createdAt) + '</td><td class="num">' + esc(a.no) + '</td><td>' + esc(a.itemName) + (a.qty > 1 ? ' ×' + a.qty : '') + '</td><td>' + esc(a.userId || '') + '</td><td><b>' + esc(a.name) + '</b>' + (a.who ? ' <span style="display:inline-block;font-size:11.5px;font-weight:700;border-radius:6px;padding:1px 7px;margin-left:4px;' + (a.who === '세대주' ? 'background:#eaf1ff;color:#1d4fd8' : 'background:#f1f2f5;color:#4a4d55') + '">' + esc(a.who) + '</span>' : '') + '</td><td class="num">' + esc(a.dong) + '동 ' + esc(a.ho) + '호</td><td class="num"><span class="ph">' + esc(a.phone) + '</span>' + revealBtn('app', a.no) + '</td><td class="num bd">' + esc(a.birth || '') + '</td><td class="num">' + (!a.amount && a.price > 0 ? '<small style="color:var(--ink3)">세대원 · 결제 없음</small>' : won(a.amount)) + '</td>' +
          '<td><select class="stsel ' + ST[a.status] + '" data-no="' + esc(a.no) + '">' + CP.STATUS.map(function (s) { return '<option' + (s === a.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></td><td class="memo">' + esc(a.memo || '') + '</td><td><button class="del" data-del="' + esc(a.no) + '">삭제</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">조건에 맞는 신청 내역이 없습니다.</div>';
    bindReveal($('tbl'));
    $('tbl').querySelectorAll('.stsel').forEach(function (s) { s.onchange = function () { CP.setStatus(s.dataset.no, s.value).then(function () { toast('상태를 "' + s.value + '"(으)로 바꿨습니다.'); drawApps(); }).catch(oops); }; });
    $('tbl').querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () { if (b.dataset.arm) { CP.remove(b.dataset.del).then(drawApps).catch(oops); return; } b.dataset.arm = '1'; b.textContent = '한 번 더'; setTimeout(function () { delete b.dataset.arm; b.textContent = '삭제'; }, 3000); };
    });
  }
  /* 지금 화면에 걸린 조건 그대로 .xlsx 로 내려받기 */
  function excel() {
    var keys = filtered().map(function (a) { return a.no; });
    if (!keys.length) return toast('내려받을 신청 내역이 없습니다.');
    if (!window.XLSX) return toast('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    var why = askReason(); if (!why) return;
    CP.exportRows('apps', keys, why).then(function (l) {
    var head = ['신청번호', '신청일시', '시설', '이용권', '이용기간', '수량', '금액', '결제', '이용자', '세대 구분', '동', '호', '연락처', '생년월일', '상태', '남긴 말', '회원 아이디'];
    var rows = l.map(function (a) { return [a.no, a.createdAt, a.catName || '', a.itemName, a.period || '', a.qty || 1, a.amount || 0, !a.amount && a.price > 0 ? '세대원 (결제 없음)' : '결제', a.name, a.who || '', a.dong, a.ho, a.phone, a.birth || '', a.status, a.memo || '', a.userId || '']; });
    var ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
    ws['!cols'] = [12, 17, 16, 34, 24, 6, 10, 16, 10, 9, 7, 7, 15, 11, 9, 30, 14].map(function (w) { return { wch: w }; });
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };
    for (var r = 1; r <= rows.length; r++) { var cell = ws[XLSX.utils.encode_cell({ r: r, c: 6 })]; if (cell) cell.z = '#,##0'; }
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '신청 내역');
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    XLSX.writeFile(wb, '이용권_신청내역_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.xlsx');
    toast(l.length + '건을 엑셀로 내려받았습니다. 일이 끝나면 파일을 지워 주세요.');
    }).catch(oops);
  }

  /* ---------- 회원 ---------- */
  function drawUsers() {
    CP.users().catch(function (e) { oops(e); return []; }).then(function (us) {
      var n = function (id) { var u = us.filter(function (x) { return x.id === id; })[0]; return u ? u.apps : 0; }, kw = '';
      view.innerHTML = '<div class="bar"><b>회원 ' + us.length + '명</b><input id="u-q" placeholder="이름·아이디·연락처 뒷자리·동호수 검색"><button class="btn dark sm" id="uxls" style="margin-left:auto;height:40px">⬇ 회원 엑셀 내려받기</button></div><div id="utbl"></div>';
      var list = function () { var k = kw.trim().replace(/-/g, ''); return us.filter(function (u) { return !k || [u.id, u.name, u.phone4 || '', u.dong + '동', u.ho + '호', u.dong + '-' + u.ho].join(' ').replace(/-/g, '').indexOf(k) >= 0; }); };
      function tbl() {
        var l = list();
        $('utbl').innerHTML = l.length ? '<div class="tw"><table><thead><tr><th>가입일시</th><th>아이디</th><th>이름</th><th>세대 구분</th><th>동·호</th><th>연락처</th><th>생년월일</th><th>세대원</th><th>신청 수</th><th>마지막 로그인</th><th></th></tr></thead><tbody>' + l.map(function (u) {
          return '<tr><td class="num">' + esc(u.joinedAt) + '</td><td>' + esc(u.id) + '</td><td><b>' + esc(u.name) + '</b></td><td>' + (ROLE[u.role] || '<span style="color:var(--ink3)">미선택</span>') + '</td><td class="num">' + esc(u.dong) + '동 ' + esc(u.ho) + '호</td><td class="num"><span class="ph">' + esc(u.phone) + '</span>' + revealBtn('user', u.id) + '</td><td class="num bd">' + esc(u.birth || '') + '</td><td class="fam" style="font-size:13px;line-height:1.5">' + famText(u.family) + '</td><td class="num">' + n(u.id) + '건</td><td class="num">' + esc(u.lastLogin || '') + '</td><td style="white-space:nowrap"><button class="rv" data-pw="' + esc(u.id) + '" data-name="' + esc(u.name) + '">임시 비밀번호</button> <button class="del" data-du="' + esc(u.id) + '">삭제</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">' + (us.length ? '검색 결과가 없습니다.' : '아직 가입한 회원이 없습니다.') + '</div>';
        /* 임시 비밀번호: 회원이 비밀번호를 잊었을 때. 두 번 눌러야 발급되고, 화면에 한 번만 보여 준다 */
        $('utbl').querySelectorAll('[data-pw]').forEach(function (b) { b.onclick = function () {
          if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = '한 번 더 누르면 발급'; setTimeout(function () { delete b.dataset.arm; b.textContent = '임시 비밀번호'; }, 3000); return; }
          delete b.dataset.arm; b.textContent = '임시 비밀번호';
          CP.resetUserPw(b.dataset.pw).then(function (r) {
            var m = document.createElement('div'); m.id = 'tmpbox'; m.style.cssText = 'position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px';
            m.innerHTML = '<div style="background:#fff;border-radius:16px;padding:26px 24px;max-width:420px;width:100%"><h2 style="font-size:19px;margin:0 0 6px">' + esc(b.dataset.name) + ' (' + esc(b.dataset.pw) + ') 임시 비밀번호</h2>' +
              '<p id="tmpval" class="num" style="font-size:30px;font-weight:800;letter-spacing:2px;text-align:center;background:var(--soft);border-radius:12px;padding:16px;margin:14px 0;user-select:all">' + esc(r.password) + '</p>' +
              '<p style="font-size:14px;color:var(--ink2);line-height:1.7;margin:0 0 16px">· 본인(동·호수, 연락처)을 확인한 뒤 알려 주세요.<br>· ' + esc(r.until) + ' 까지 쓸 수 있고, 로그인하면 새 비밀번호를 정하도록 안내합니다.<br>· 이 창을 닫으면 다시 볼 수 없습니다. 필요하면 다시 발급해 주세요.<br>· 기존 비밀번호와 열려 있던 로그인은 모두 끊겼습니다.</p>' +
              '<button class="btn dark full" type="button" id="tmpok">확인했습니다</button></div>';
            document.body.appendChild(m); $('tmpok').onclick = function () { m.remove(); };
          }).catch(oops);
        }; });
        $('utbl').querySelectorAll('[data-du]').forEach(function (b) { b.onclick = function () { if (b.dataset.arm) { CP.removeUser(b.dataset.du).then(drawUsers).catch(oops); return; } b.dataset.arm = '1'; b.textContent = '한 번 더'; setTimeout(function () { delete b.dataset.arm; b.textContent = '삭제'; }, 3000); }; });
        bindReveal($('utbl'));
      }
      $('u-q').oninput = function () { kw = this.value; tbl(); };
      $('uxls').onclick = function () {
        var ks = list().map(function (u) { return u.id; }); if (!ks.length) return toast('내려받을 회원이 없습니다.'); if (!window.XLSX) return toast('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
        var why = askReason(); if (!why) return;
        CP.exportRows('users', ks, why).then(function (l) {
        var ws = XLSX.utils.aoa_to_sheet([['아이디', '이름', '세대 구분', '동', '호', '연락처', '생년월일', '가입일시', '신청 수', '세대원 수', '세대원']].concat(l.map(function (u) { var fm = u.family || []; return [u.id, u.name, ROLE[u.role] || '', u.dong, u.ho, u.phone, u.birth || '', u.joinedAt, n(u.id), fm.length, fm.map(function (m) { return m.name + '(' + [m.rel, m.birth, m.phone].filter(Boolean).join(', ') + ')'; }).join(' / ')]; })));
        ws['!cols'] = [14, 10, 9, 7, 7, 15, 11, 17, 8, 9, 60].map(function (w) { return { wch: w }; });
        var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '회원'); var d = new Date(), p2 = function (x) { return (x < 10 ? '0' : '') + x; };
        XLSX.writeFile(wb, '회원목록_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '.xlsx'); toast(l.length + '명을 엑셀로 내려받았습니다. 일이 끝나면 파일을 지워 주세요.');
        }).catch(oops);
      };
      tbl();
    });
  }

  /* ---------- 이용권 관리 ---------- */
  function drawItems() {
    var cn = CP.counts();
    view.innerHTML = '<div class="bar"><b>이용권 ' + C.items.length + '개</b><button class="btn dark sm" id="add" style="margin-left:auto;height:40px">＋ 이용권 추가</button></div>' +
      C.items.map(function (i, n) {
        return '<div class="it" data-n="' + n + '"><div class="g"><label>시설<select data-f="cat">' + C.cats.map(function (c) { return '<option value="' + c.id + '"' + (c.id === i.cat ? ' selected' : '') + '>' + esc(c.short) + '</option>'; }).join('') + '</select></label>' +
          '<label class="w2">이용권 이름<input data-f="name" value="' + esc(i.name) + '"></label><label class="w2">한 줄 설명<input data-f="sum" value="' + esc(i.sum || '') + '"></label>' +
          '<label>이용기간<input data-f="period" value="' + esc(i.period || '') + '" placeholder="2026.12.01 ~ 2026.12.31"></label><label>금액(원)<input data-f="price" type="number" min="0" step="1000" value="' + (+i.price || 0) + '"></label>' +
          '<label>정가(할인 표시용)<input data-f="listPrice" type="number" min="0" step="1000" value="' + (+i.listPrice || 0) + '"></label><label>1인 최대 수량<input data-f="max" type="number" min="1" max="9" value="' + (+i.max || 1) + '"></label>' +
          '<label class="w4">상세 설명<textarea data-f="desc">' + esc(i.desc || '') + '</textarea></label>' +
          '<label class="w4">이용약관 (한 줄에 한 조항, 비우면 약관 동의 없이 신청)<textarea data-f="terms" style="min-height:140px">' + esc((Array.isArray(i.terms) ? i.terms : [i.terms || '']).join('\n')) + '</textarea></label></div>' +
          '<div class="ops"><label class="ck"><input type="checkbox" data-f="visible"' + (i.visible !== false ? ' checked' : '') + '> 사이트에 노출</label><label class="ck"><input type="checkbox" data-f="soldout"' + (i.soldout ? ' checked' : '') + '> 신청 마감</label>' +
          '<span class="cnt">신청 ' + (cn[i.id] || 0) + '건</span><button class="btn sm" data-copy="' + n + '">복사(다음 달용)</button><button class="del" data-rm="' + n + '">삭제</button></div></div>';
      }).join('') + '<div class="savebar"><button class="btn dark" id="isave">이용권 저장</button></div>';
    view.querySelectorAll('.it [data-f]').forEach(function (el) {
      el.oninput = el.onchange = function () {
        var i = C.items[+el.closest('.it').dataset.n], f = el.dataset.f;
        i[f] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? Math.max(0, +el.value || 0) : f === 'terms' ? el.value.split('\n').map(function (t) { return t.trim(); }).filter(Boolean) : el.value);
      };
    });
    $('add').onclick = function () { C.items.unshift({ id: 'p' + Date.now().toString(36), cat: C.cats[0].id, name: '', sum: '', period: '', price: 0, listPrice: 0, max: 1, soldout: false, visible: false, desc: '' }); drawItems(); toast('맨 위에 빈 이용권을 추가했습니다. 내용을 적고 저장하세요.'); };
    view.querySelectorAll('[data-copy]').forEach(function (b) { b.onclick = function () { var s = C.items[+b.dataset.copy], c = JSON.parse(JSON.stringify(s)); c.id = 'p' + Date.now().toString(36); c.name = s.name + ' (복사)'; c.visible = false; c.soldout = false; C.items.splice(+b.dataset.copy, 0, c); drawItems(); toast('복사했습니다. 이름과 기간을 고친 뒤 저장하세요.'); }; });
    view.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { if (b.dataset.arm) { C.items.splice(+b.dataset.rm, 1); drawItems(); return; } b.dataset.arm = '1'; b.textContent = '한 번 더'; setTimeout(function () { delete b.dataset.arm; b.textContent = '삭제'; }, 3000); }; });
    $('isave').onclick = function () { if (C.items.some(function (i) { return !String(i.name).trim(); })) return toast('이름이 비어 있는 이용권이 있습니다.'); save(); };
  }

  /* ---------- 상담 신청: 첫 화면의 PT 상담·필라테스 상담·무료체험 신청으로 들어온 것 ---------- */
  var CF = { kind: '', st: '' };
  function drawConsults() {
    CP.consults().then(function (l) {
      var cnt = function (fn) { return l.filter(fn).length; };
      var kinds = [['pt', 'PT 상담'], ['pilates', '필라테스 상담'], ['trial', '무료체험 신청']];
      view.innerHTML = '<div class="kpis">' + [['전체', l.length], ['연락 전', cnt(function (x) { return x.status === '신청'; })], ['연락 완료', cnt(function (x) { return x.status === '연락완료'; })], ['무료체험', cnt(function (x) { return x.kind === 'trial'; })]].map(function (k) { return '<div><small>' + k[0] + '</small><b class="num">' + k[1] + '</b></div>'; }).join('') + '</div>' +
        '<div class="bar"><select id="c-kind"><option value="">전체 종류</option>' + kinds.map(function (k) { return '<option value="' + k[0] + '">' + k[1] + '</option>'; }).join('') + '</select>' +
        '<select id="c-st"><option value="">전체 상태</option><option value="신청">연락 전</option><option value="연락완료">연락 완료</option></select><span class="cnt" style="margin:0">접수 6개월 뒤 자동으로 삭제됩니다.' + (C.site.consult === false ? ' · 지금은 첫 화면에 신청 버튼을 숨겨 둔 상태입니다(기본 설정).' : '') + '</span></div><div id="ctbl"></div>';
      var tbl = function () {
        var r = l.filter(function (x) { return (!CF.kind || x.kind === CF.kind) && (!CF.st || x.status === CF.st); });
        $('ctbl').innerHTML = r.length ? '<div class="tw"><table><thead><tr><th>접수 시각</th><th>종류</th><th>이름</th><th>연락처</th><th>남긴 말</th><th>상태</th><th></th></tr></thead><tbody>' + r.map(function (x) {
          return '<tr><td class="num">' + esc(x.at) + '</td><td><b>' + esc(x.kindName) + '</b></td><td>' + esc(x.name) + '</td><td class="num"><span class="ph">' + esc(x.phone) + '</span> <button class="rv" data-cv="' + esc(x.key) + '">보기</button></td><td class="memo">' + esc(x.memo) + '</td>' +
            '<td><select class="stsel ' + (x.status === '연락완료' ? 's2' : 's1') + '" data-cs="' + esc(x.key) + '"><option value="신청"' + (x.status === '신청' ? ' selected' : '') + '>연락 전</option><option value="연락완료"' + (x.status === '연락완료' ? ' selected' : '') + '>연락 완료</option></select></td>' +
            '<td><button class="del" data-cd="' + esc(x.key) + '">삭제</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="cnt" style="padding:30px 0;text-align:center">들어온 상담·체험 신청이 없습니다.</p>';
        $('ctbl').querySelectorAll('[data-cv]').forEach(function (b) { b.onclick = function () { CP.reveal('consult', b.dataset.cv).then(function (v) { b.closest('td').querySelector('.ph').textContent = String(v.phone).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3'); b.remove(); }).catch(oops); }; });
        $('ctbl').querySelectorAll('[data-cs]').forEach(function (s) { s.onchange = function () { CP.consultStatus(s.dataset.cs, s.value).then(function () { toast('상태를 바꿨습니다.'); drawConsults(); }).catch(oops); }; });
        $('ctbl').querySelectorAll('[data-cd]').forEach(function (b) { b.onclick = function () { if (b.dataset.arm) { CP.consultRemove(b.dataset.cd).then(function () { toast('삭제했습니다.'); drawConsults(); }).catch(oops); return; } b.dataset.arm = '1'; b.textContent = '한 번 더 누르면 삭제'; setTimeout(function () { delete b.dataset.arm; b.textContent = '삭제'; }, 4000); }; });
      };
      $('c-kind').value = CF.kind; $('c-st').value = CF.st;
      $('c-kind').onchange = function () { CF.kind = this.value; tbl(); }; $('c-st').onchange = function () { CF.st = this.value; tbl(); };
      tbl();
    }).catch(oops);
  }

  /* ---------- 기본 설정 ---------- */
  function drawSite() {
    var s = C.site, area = function (k, label, arr) { return '<label class="w4">' + label + '<small>한 줄에 하나씩</small><textarea id="s-' + k + '" style="min-height:120px">' + esc(arr.join('\n')) + '</textarea></label>'; };
    view.innerHTML = '<div class="it"><div class="g"><label class="w2">단지·시설 이름<input id="s-name" value="' + esc(s.name) + '"></label><label class="w2">한 줄 소개<input id="s-tagline" value="' + esc(s.tagline) + '"></label>' +
      '<label class="w2">문의 전화<input id="s-phone" value="' + esc(s.phone) + '"></label><label class="w2">신청 시작 안내<input id="s-openNote" value="' + esc(s.openNote) + '"></label>' +
      '<label class="w4">맨 아래 사업자 정보<input id="s-bizInfo" value="' + esc(s.bizInfo) + '"></label><label class="w2">최초 가입 유지 기간 (개월 · 0 = 제한 없음)<input id="s-keepMonths" type="number" min="0" max="36" value="' + (Math.floor(+s.keepMonths) || 0) + '"></label><label class="w2">4인 이상 가족의 유지 기간 (개월 · 0 = 위와 같음)<input id="s-keepMonthsBig" type="number" min="0" max="36" value="' + (Math.floor(+s.keepMonthsBig) || 0) + '"></label><p class="cnt w4" style="margin:0 0 10px">시설에 처음 가입한 날부터 이 기간이 지나야 입주민이 해지신청서를 낼 수 있습니다. 한 세대에서 같은 시설을 이용하는 사람이 4명 이상이면 「4인 이상 가족」 기간을 적용합니다. 관리자는 신청 탭에서 언제든 상태를 바꿀 수 있습니다.</p>' +
      '<label class="w4" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="s-consult" style="width:17px;height:17px"' + (s.consult === false ? '' : ' checked') + '> 첫 화면에 상담·체험 신청 버튼 보이기 (PT 상담 · 필라테스 상담 · 무료체험 신청)</label>' + area('notice', '신청 시 주의사항', C.notice) + area('refund', '취소 안내', C.refund) + '</div></div>' +
      '<div class="it" id="hbox"></div>' +
      '<div class="it" id="qbox"></div>' +
      '<div class="it"><div class="g"><label class="w4">관리자 비밀번호 바꾸기<small>영문과 숫자를 섞어 10자 이상. 바꾸면 다른 기기에 열려 있던 관리자 로그인은 모두 끊깁니다.</small></label><label class="w2">지금 비밀번호<input id="cpw" type="password" autocomplete="current-password"></label><label class="w2">새 비밀번호<input id="npw" type="password" autocomplete="new-password"></label>' +
      '<div class="w4"><button class="btn sm" id="pwsave" type="button">비밀번호 바꾸기</button></div></div></div>' +
      '<div class="savebar"><button class="btn dark" id="ssave">설정 저장</button></div>';
    /* 첫 화면 카드뉴스 사진: 올리기·삭제·순서. 사진은 올리는 즉시 서버에 저장되지만 '설정 저장'을 눌러야 사이트에 반영된다 */
    function shrink(file) {   // 큰 사진은 가로 1920 안으로 줄여 JPEG 로
      return new Promise(function (ok, no) {
        var img = new Image(), u = URL.createObjectURL(file);
        img.onload = function () {
          var k = Math.min(1, 1920 / img.naturalWidth, 1400 / img.naturalHeight), cv = document.createElement('canvas');
          cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
          var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
          var q = 0.86, d = cv.toDataURL('image/jpeg', q);
          while (d.length > 800000 && q > 0.4) { q -= 0.1; d = cv.toDataURL('image/jpeg', q); }
          d.length > 800000 ? no(new Error('사진이 너무 큽니다. 더 작은 사진으로 올려 주세요.')) : ok(d);
        };
        img.onerror = function () { URL.revokeObjectURL(u); no(new Error('사진 파일을 읽지 못했습니다. JPG·PNG 사진으로 올려 주세요.')); };
        img.src = u;
      });
    }
    function drawHero() {
      var H = C.hero, L = H ? H.slides : [];
      $('hbox').innerHTML = '<h3 style="font-size:15px;margin-bottom:4px">첫 화면 카드뉴스 사진 <span class="cnt" style="font-weight:400">' + (L.length ? L.length + '장 · 최대 5장' : '기본 사진 사용 중') + '</span></h3><p class="cnt" style="margin:0 0 12px">첫 화면 맨 위 큰 사진입니다. 가로로 긴 사진(가로:세로 약 2.5:1)이 잘 맞고, 2장 이상이면 자동으로 넘어갑니다. 고친 뒤 맨 아래 <b>설정 저장</b>을 눌러야 반영됩니다.</p>' +
        '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px">' + (L.length ? L.map(function (id, n) {
          return '<div style="width:200px"><div style="aspect-ratio:5/2;border-radius:10px;border:1px solid var(--line);background:#eee center/cover url(\'api/img?id=' + id + '\')"></div><div style="display:flex;gap:6px;align-items:center;margin-top:6px"><b style="font-size:13px;margin-right:auto">' + (n + 1) + '번</b><button class="btn sm" type="button" data-hl="' + n + '"' + (n ? '' : ' disabled') + ' aria-label="앞으로">◀</button><button class="btn sm" type="button" data-hr="' + n + '"' + (n < L.length - 1 ? '' : ' disabled') + ' aria-label="뒤로">▶</button><button class="del" type="button" data-hrm="' + n + '">삭제</button></div></div>';
        }).join('') : '<div style="width:200px"><div style="aspect-ratio:5/2;border-radius:10px;border:1px solid var(--line);background:#eee center/cover url(\'img/hero-2.jpg\')"></div><div class="cnt" style="margin-top:6px">기본 사진</div></div>') + '</div>' +
        '<label class="ck" style="display:flex;gap:6px;align-items:center;font-size:13.5px;margin-bottom:12px"><input type="checkbox" id="htext" style="width:17px;height:17px"' + (!H || H.text !== false ? ' checked' : '') + (L.length ? '' : ' disabled') + '> 첫 번째 사진 위에 단지 이름과 「이용권 보러 가기」 버튼 보이기 <small style="font-weight:400;color:var(--ink3)">(글자가 들어간 카드뉴스 사진이면 꺼 주세요)</small></label>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><input type="file" id="hfile" accept="image/jpeg,image/png,image/webp" hidden><button class="btn sm" type="button" id="hadd"' + (L.length >= 5 ? ' disabled' : '') + '>＋ 사진 올리기</button><button class="btn sm" type="button" id="hreset"' + (L.length ? '' : ' disabled') + '>기본 사진으로</button></div>';
      var mv = function (n, d) { var x = L.splice(n, 1)[0]; L.splice(n + d, 0, x); drawHero(); };
      $('hbox').querySelectorAll('[data-hl]').forEach(function (b) { b.onclick = function () { mv(+b.dataset.hl, -1); }; });
      $('hbox').querySelectorAll('[data-hr]').forEach(function (b) { b.onclick = function () { mv(+b.dataset.hr, 1); }; });
      $('hbox').querySelectorAll('[data-hrm]').forEach(function (b) { b.onclick = function () { L.splice(+b.dataset.hrm, 1); if (!L.length) C.hero = null; drawHero(); }; });
      $('htext').onchange = function () { if (C.hero) C.hero.text = this.checked; };
      $('hreset').onclick = function () { C.hero = null; drawHero(); };
      $('hadd').onclick = function () { $('hfile').click(); };
      $('hfile').onchange = function () {
        var f = this.files[0]; if (!f) return;
        $('hadd').disabled = true; $('hadd').textContent = '올리는 중…';
        shrink(f).then(CP.heroImage).then(function (id) { if (!C.hero) C.hero = { text: true, slides: [] }; C.hero.slides.push(id); toast('사진을 올렸습니다. 설정 저장을 눌러야 반영됩니다.'); drawHero(); }, function (e) { oops(e); drawHero(); });
      };
    }
    drawHero();
    /* 첫 화면 바로가기 버튼: 추가·삭제·순서. '설정 저장'을 눌러야 사이트에 반영된다 */
    var TO = [['list', '전체 이용권']].concat(C.cats.map(function (c) { return ['cat:' + c.id, c.short + ' 이용권']; }), [['mypage', '마이페이지'], ['consult:pt', 'PT 상담 신청 창'], ['consult:pilates', '필라테스 상담 신청 창'], ['consult:trial', '무료체험 신청 창'], ['guide', '이용 안내'], ['faq', '자주 묻는 질문'], ['url', '다른 사이트 주소 (직접 입력)']]);
    var ART = [['gym', '헬스장 사진'], ['study', '독서실 사진'], ['golf', '골프연습장 사진'], ['locker', '라커 사진'], ['combo', '헬스+골프 사진'], ['pt', 'PT 상담 사진'], ['pilates', '필라테스 사진'], ['trial', '상담·체험 사진'], ['list', '문서 그림'], ['sky', '건물 그림']];
    var opt = function (L, v) { return L.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
    function drawQuick() {
      var Q = C.quick;
      $('qbox').innerHTML = '<h3 style="font-size:15px;margin-bottom:4px">첫 화면 바로가기 버튼 <span class="cnt" style="font-weight:400">' + Q.length + '개 · 최대 12개</span></h3><p class="cnt" style="margin:0 0 12px">첫 화면 큰 사진 아래에 나오는 버튼입니다. 고친 뒤 맨 아래 <b>설정 저장</b>을 눌러야 반영됩니다.</p>' +
        (Q.length ? Q.map(function (k, n) {
          return '<div class="g qrow" data-n="' + n + '" style="align-items:end;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--line2)"><label>버튼 이름<input data-q="label" maxlength="12" value="' + esc(k.label) + '"></label><label>누르면 가는 곳<select data-q="to">' + opt(TO, k.to) + '</select></label><label>그림<select data-q="art">' + opt(ART, k.art) + '</select></label>' +
            '<div style="display:flex;gap:6px;height:42px;align-items:center"><button class="btn sm" type="button" data-up="' + n + '"' + (n ? '' : ' disabled') + ' aria-label="위로">▲</button><button class="btn sm" type="button" data-dn="' + n + '"' + (n < Q.length - 1 ? '' : ' disabled') + ' aria-label="아래로">▼</button><button class="del" type="button" data-qrm="' + n + '">삭제</button></div>' +
            (k.to === 'url' ? '<label class="w4">주소 (https:// 로 시작)<input data-q="url" maxlength="300" placeholder="https://" value="' + esc(k.url || '') + '"></label>' : '') + '</div>';
        }).join('') : '<p class="cnt">버튼이 없습니다. 첫 화면에 바로가기 줄이 나오지 않습니다.</p>') +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" type="button" id="qadd"' + (Q.length >= 12 ? ' disabled' : '') + '>＋ 버튼 추가</button><button class="btn sm" type="button" id="qreset">처음 상태로</button></div>';
      $('qbox').querySelectorAll('[data-q]').forEach(function (el) {
        el.oninput = el.onchange = function () { var k = Q[+el.closest('.qrow').dataset.n], f = el.dataset.q; k[f] = el.value; if (f === 'to') { if (el.value !== 'url') delete k.url; drawQuick(); } };
      });
      var move = function (n, d) { var x = Q.splice(n, 1)[0]; Q.splice(n + d, 0, x); drawQuick(); };
      $('qbox').querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { move(+b.dataset.up, -1); }; });
      $('qbox').querySelectorAll('[data-dn]').forEach(function (b) { b.onclick = function () { move(+b.dataset.dn, 1); }; });
      $('qbox').querySelectorAll('[data-qrm]').forEach(function (b) { b.onclick = function () { Q.splice(+b.dataset.qrm, 1); drawQuick(); }; });
      $('qadd').onclick = function () { Q.push({ label: '', to: 'list', art: 'list' }); drawQuick(); var i = $('qbox').querySelectorAll('[data-q="label"]'); i[i.length - 1].focus(); };
      $('qreset').onclick = function () { C.quick = C.cats.map(function (c) { return { label: c.short, to: 'cat:' + c.id, art: c.id }; }).concat([{ label: '마이페이지', to: 'mypage', art: 'list' }, { label: '이용 안내', to: 'guide', art: 'sky' }]); drawQuick(); };
    }
    drawQuick();
    $('ssave').onclick = function () {
      var qbad = C.quick.filter(function (k) { return !String(k.label || '').trim() || (k.to === 'url' && !/^https:\/\/[^\s"'<>]+$/.test(k.url || '')); })[0];
      if (qbad) return toast(String(qbad.label || '').trim() ? '"' + qbad.label + '" 버튼의 주소는 https:// 로 시작해야 합니다.' : '이름이 비어 있는 바로가기 버튼이 있습니다.');
      C.quick.forEach(function (k) { k.label = String(k.label).trim(); });
      ['name', 'tagline', 'phone', 'openNote', 'bizInfo'].forEach(function (k) { s[k] = $('s-' + k).value.trim(); });
      s.consult = $('s-consult').checked;
      s.keepMonthsBig = Math.max(0, Math.min(36, Math.floor(+$('s-keepMonthsBig').value) || 0));
      s.keepMonths = Math.max(0, Math.min(36, Math.floor(+$('s-keepMonths').value) || 0));
      ['notice', 'refund'].forEach(function (k) { C[k] = $('s-' + k).value.split('\n').map(function (t) { return t.trim(); }).filter(Boolean); });
      save().then(function () { $('a-name').textContent = s.name + ' 관리자'; });
    };
    $('pwsave').onclick = function () {
      var c = $('cpw').value, n = $('npw').value;
      if (!c || !n) return toast('지금 비밀번호와 새 비밀번호를 모두 적어 주세요.');
      if (n.length < 10 || !/[A-Za-z]/.test(n) || !/\d/.test(n)) return toast('새 비밀번호는 영문과 숫자를 섞어 10자 이상으로 정해 주세요.');
      CP.setPassword(c, n).then(function () { $('cpw').value = $('npw').value = ''; toast('관리자 비밀번호를 바꿨습니다.'); }).catch(function (e) { if (e && e.status === 401 && /맞지 않/.test(e.message || '')) return toast(e.message); oops(e); });   // 지금 비밀번호가 틀린 것은 로그인이 끝난 것이 아니다
    };
  }

  /* ---------- 접속 기록: 로그인, 연락처 보기, 엑셀 내려받기, 상태 변경, 삭제 ---------- */
  function drawLogs() {
    CP.logs().then(function (l) {
      view.innerHTML = '<div class="bar"><b>관리자 접속 기록</b><span class="cnt" style="margin:0">최근 500건 · 1년 보관 뒤 자동 삭제</span></div>' +
        (l.length ? '<div class="tw"><table><thead><tr><th>시각</th><th>한 일</th><th>내용</th><th>접속 IP</th></tr></thead><tbody>' + l.map(function (x) { return '<tr><td class="num">' + esc(x.at) + '</td><td><b>' + esc(x.action) + '</b></td><td class="memo">' + esc(x.detail) + '</td><td class="num">' + esc(x.ip) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">기록이 없습니다.</div>');
    }).catch(oops);
  
  }
  gate();
});
