/* 본사 통합관리자 화면 (2026-12-22, 서버 저장) — 모든 단지의 회원·신청 수, 단지 관리자로 들어가기, 단지 관리자 비밀번호 정하기.
   모든 확인은 서버(/api/super/*)에서 한다. 회원·신청의 자세한 내용은 각 단지 관리자 화면에서 본다. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var won = function (n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; };
  var view = $('view'), tab = 'dash';
  function api(method, path, body) {
    return fetch('/api/super/' + path, { method: method, credentials: 'same-origin', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || '서버에 연결하지 못했습니다.'); e.status = r.status; throw e; } return j; }); });
  }
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
  function fail(e) { if (e.status === 401) { show(false); return; } toast(e.message); }
  function show(inside) {
    $('adm').hidden = !inside; $('setup').hidden = true; $('login').hidden = true;
    if (inside) { draw(); return; }
    api('GET', 'state').then(function (s) { return !!s.setup; }, function () { return false; }).then(function (first) {
      $('setup').hidden = !first; $('login').hidden = first; $(first ? 'np1' : 'pw').focus();
    });
  }
  $('sf').addEventListener('submit', function (ev) {
    ev.preventDefault(); $('serr').textContent = '';
    if ($('np1').value !== $('np2').value) { $('serr').textContent = '두 번 적은 비밀번호가 다릅니다.'; return; }
    api('POST', 'setup', { next: $('np1').value }).then(function () { $('np1').value = $('np2').value = ''; show(true); }, function (e) { $('serr').textContent = e.message; if (e.status === 403) setTimeout(function () { show(false); }, 1800); });
  });

  $('lf').addEventListener('submit', function (ev) {
    ev.preventDefault(); $('lerr').textContent = '';
    api('POST', 'login', { password: $('pw').value }).then(function () { $('pw').value = ''; show(true); }, function (e) { $('lerr').textContent = e.message; });
  });
  $('logout').addEventListener('click', function () { api('POST', 'logout', {}).then(function () { show(false); }, function () { show(false); }); });
  $('chpw').addEventListener('click', function () {
    var cur = prompt('지금 통합관리자 비밀번호'); if (!cur) return;
    var next = prompt('새 비밀번호 (영문과 숫자를 섞어 10자 이상)'); if (!next) return;
    if (next !== prompt('새 비밀번호를 한 번 더 적어 주세요')) { toast('두 번 적은 비밀번호가 다릅니다.'); return; }
    api('POST', 'password', { current: cur, next: next }).then(function () { toast('비밀번호를 바꿨습니다.'); }, function (e) { if (e && e.status === 401 && /맞지 않/.test(e.message || '')) return toast(e.message); fail(e); });   // 지금 비밀번호가 틀린 것은 로그인이 끝난 것이 아니다
  });
  $('tabs').addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b) { tab = b.dataset.t; draw(); } });

  function draw() {
    [].forEach.call($('tabs').children, function (b) { b.classList.toggle('on', b.dataset.t === tab); });
    view.innerHTML = '<p class="cnt">불러오는 중…</p>';
    (tab === 'logs' ? api('GET', 'logs').then(logs) : api('GET', 'sites').then(dash)).catch(fail);
  }
  function dash(L) {
    var sum = function (f) { return L.reduce(function (a, s) { return a + f(s); }, 0); };
    var wait = sum(function (s) { return s.apps['신청'] + s.apps['취소요청']; });
    view.innerHTML = '<div class="kpis"><div><small>단지</small><b>' + L.length + '<i>곳</i></b></div><div><small>회원</small><b>' + sum(function (s) { return s.users; }).toLocaleString() + '<i>명</i></b></div>'
      + '<div class="' + (wait ? 'hot' : '') + '"><small>처리할 신청 (신청·취소요청)</small><b>' + wait.toLocaleString() + '<i>건</i></b></div><div><small>확정</small><b>' + sum(function (s) { return s.apps['확정']; }).toLocaleString() + '<i>건</i></b></div>'
      + '<div><small>신청 금액 (취소 제외)</small><b>' + won(sum(function (s) { return s.apps.amount; })) + '</b></div></div>'
      + '<div class="bar"><b>단지 ' + L.length + '곳</b><button class="btn dark" id="siteadd" style="margin-left:auto;height:40px">＋ 단지 추가</button></div>'
      + '<div class="tw"><table><thead><tr><th>번호</th><th>단지</th><th>주소</th><th class="r">회원</th><th class="r">신청</th><th class="r">확정</th><th class="r">취소요청</th><th class="r">신청 금액</th><th>관리자 비밀번호</th><th></th></tr></thead><tbody>'
      + L.map(function (s) {
        return '<tr><td>' + s.n + '</td><td><b>' + esc(s.name) + '</b></td><td>' + s.hosts.map(function (h) { return '<a class="lnk" href="https://' + esc(h) + '/" target="_blank" rel="noopener">' + esc(h) + '</a>'; }).join(' ') + '</td>'
          + '<td class="r">' + s.users + '</td><td class="r">' + s.apps['신청'] + '</td><td class="r">' + s.apps['확정'] + '</td><td class="r">' + s.apps['취소요청'] + '</td><td class="r">' + won(s.apps.amount) + '</td>'
          + '<td>' + (s.hasPw ? '<span class="okpw">정해짐</span>' : '<span class="nopw">아직 없음</span>') + '</td>'
          + '<td class="acts"><button class="btn dark" data-enter="' + s.key + '">관리자 들어가기</button><button class="btn" data-sub="' + s.key + '" data-name="' + esc(s.name) + '" data-cur="' + esc(s.sub) + '">' + (s.sub ? '주소 수정' : '주소 추가') + '</button>' + (s.sub ? '<button class="btn" data-subdel="' + s.key + '" data-name="' + esc(s.name) + '" data-cur="' + esc(s.sub) + '">주소 삭제</button>' : '') + '<button class="btn" data-pw="' + s.key + '" data-name="' + esc(s.name) + '">비밀번호 정하기</button><button class="btn" data-reset="' + s.key + '" data-name="' + esc(s.name) + '">비밀번호 리셋</button><button class="btn" data-rename="' + s.key + '" data-name="' + esc(s.rname) + '">이름 바꾸기</button><button class="lnk warn" data-del="' + s.key + '" data-name="' + esc(s.rname) + '" data-users="' + s.users + '" data-apps="' + (s.apps['신청'] + s.apps['확정'] + s.apps['취소요청'] + s.apps['취소']) + '">삭제</button></td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function logs(L) {
    view.innerHTML = '<p class="cnt">통합관리자 접속 기록 (최근 500건, 1년 보관)</p><div class="tw"><table><thead><tr><th>시각</th><th>한 일</th><th>내용</th><th>접속 주소(IP)</th></tr></thead><tbody>'
      + (L.length ? L.map(function (x) { return '<tr><td>' + esc(x.at) + '</td><td>' + esc(x.action) + '</td><td class="memo">' + esc(x.detail) + '</td><td>' + esc(x.ip) + '</td></tr>'; }).join('') : '<tr><td colspan="4">기록이 없습니다.</td></tr>') + '</tbody></table></div>';
  }
  view.addEventListener('click', function (ev) {
    var e = ev.target.closest('[data-enter]'), p = ev.target.closest('[data-pw]'), u = ev.target.closest('[data-sub]'), rn = ev.target.closest('[data-rename]'), dl = ev.target.closest('[data-del]');
    if (ev.target.closest('#siteadd')) {
      var nm = prompt('새 단지 이름을 적어 주세요. (예: 한빛마을 푸르지오)'); if (!nm || !nm.trim()) return;
      api('POST', 'site-add', { name: nm.trim() }).then(function (r) { toast(nm.trim() + ' 단지를 만들었습니다. 주소: ' + r.host); draw(); }, fail);
    }
    if (rn) {
      var nn = prompt('단지 이름을 적어 주세요.', rn.dataset.name); if (!nn || !nn.trim() || nn.trim() === rn.dataset.name) return;
      api('POST', 'site-name', { site: rn.dataset.rename, name: nn.trim() }).then(function () { toast('단지 이름을 바꿨습니다.'); draw(); }, fail);
    }
    if (dl) {
      var typed = prompt('[' + dl.dataset.name + '] 단지를 삭제합니다.\n\n이 단지의 회원 ' + dl.dataset.users + '명, 신청 ' + dl.dataset.apps + '건, 설정과 기록이 모두 지워지고 되돌릴 수 없습니다. 단지 주소도 닫힙니다.\n\n삭제하려면 단지 이름을 똑같이 적어 주세요.');
      if (typed === null) return;
      if (typed.trim() !== dl.dataset.name) { toast('단지 이름이 달라 삭제하지 않았습니다.'); return; }
      api('POST', 'site-remove', { site: dl.dataset.del, confirm: typed.trim() }).then(function (r) { toast(dl.dataset.name + ' 단지를 삭제했습니다. (회원 ' + r.users + '명, 신청 ' + r.apps + '건)'); draw(); }, fail);
    }
    var sd = ev.target.closest('[data-subdel]');
    if (sd) {
      if (!sd.dataset.arm) { sd.dataset.arm = '1'; sd.textContent = '한 번 더 누르면 삭제'; setTimeout(function () { delete sd.dataset.arm; sd.textContent = '주소 삭제'; }, 3000); return; }
      api('POST', 'subdomain', { site: sd.dataset.subdel, sub: '' }).then(function () { toast(sd.dataset.name + ' 의 ' + sd.dataset.cur + ' 주소를 삭제했습니다. 번호 주소는 그대로 열립니다.'); draw(); }, fail);
      return;
    }
    if (u) {
      var sub = prompt(u.dataset.name + ' 단지 주소의 앞부분을 적어 주세요.\n예) hanbit 라고 적으면 hanbit.js-homesquare.kr\n(영문 소문자·숫자·붙임표 2~30자. 번호 주소는 계속 열려 있습니다.)', u.dataset.cur);
      if (sub !== null && !sub.trim()) { toast('주소를 적어 주세요. 없애려면 「주소 삭제」를 눌러 주세요.'); return; }
      if (sub !== null && sub.trim().toLowerCase() === u.dataset.cur) return;
      if (sub === null) return;
      api('POST', 'subdomain', { site: u.dataset.sub, sub: sub }).then(function (r) { toast(r.host ? '주소를 ' + r.host + ' 로 정했습니다.' : '정한 주소를 없앴습니다.'); draw(); }, fail);
    }
    if (e) { var w = window.open('', '_blank'); api('POST', 'enter', { site: e.dataset.enter }).then(function (r) { if (w) { try { w.opener = null; } catch (e9) {} w.location = r.url; } else location.href = r.url; }, function (x) { if (w) w.close(); fail(x); }); }
    var rs = ev.target.closest('[data-reset]');
    if (rs) {
      if (!rs.dataset.arm) { rs.dataset.arm = '1'; rs.textContent = '한 번 더 누르면 리셋'; setTimeout(function () { delete rs.dataset.arm; rs.textContent = '비밀번호 리셋'; }, 3000); return; }
      delete rs.dataset.arm; rs.textContent = '비밀번호 리셋';
      api('POST', 'admin-reset', { site: rs.dataset.reset }).then(function (r) {
        var m = document.createElement('div'); m.style.cssText = 'position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:20px';
        m.innerHTML = '<div style="background:#fff;border-radius:16px;padding:26px 24px;max-width:440px;width:100%"><h2 style="font-size:19px;margin:0 0 6px">' + esc(rs.dataset.name) + ' 관리자 임시 비밀번호</h2>' +
          '<p id="rsval" style="font-size:30px;font-weight:800;letter-spacing:2px;text-align:center;background:#f6f7f9;border-radius:12px;padding:16px;margin:14px 0;user-select:all;font-variant-numeric:tabular-nums">' + esc(r.password) + '</p>' +
          '<p style="font-size:14px;color:#4a4d55;line-height:1.7;margin:0 0 16px">· 단지 담당자에게 이 임시 비밀번호를 알려 주세요.<br>· ' + esc(r.until) + ' 까지 쓸 수 있고, 로그인하면 새 비밀번호를 정해야 관리자 화면이 열립니다.<br>· 이 창을 닫으면 다시 볼 수 없습니다. 필요하면 다시 리셋해 주세요.<br>· 기존 비밀번호와 열려 있던 관리자 로그인은 모두 끊겼습니다.</p>' +
          '<button class="btn dark" type="button" id="rsok" style="width:100%;height:46px">확인했습니다</button></div>';
        document.body.appendChild(m); document.getElementById('rsok').onclick = function () { m.remove(); draw(); };
      }, fail);
      return;
    }
    if (p) {
      var next = prompt(p.dataset.name + ' 관리자가 쓸 새 비밀번호 (영문과 숫자를 섞어 10자 이상)'); if (!next) return;
      if (next !== prompt('한 번 더 적어 주세요')) { toast('두 번 적은 비밀번호가 다릅니다.'); return; }
      api('POST', 'admin-password', { site: p.dataset.pw, next: next }).then(function () { toast(p.dataset.name + ' 관리자 비밀번호를 정했습니다.'); draw(); }, fail);
    }
  });
  api('GET', 'me').then(function () { show(true); }, function () { show(false); });
})();
