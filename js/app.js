/* 고객 화면 — body[data-page] 로 페이지를 구분해 그립니다. 서버에서 내용·로그인 상태를 받은 뒤(CP.ready) 시작합니다. */
CP.ready.then(function () {
  var C = CP.content(), S = C.site, $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var won = function (n) { return Number(n || 0).toLocaleString('ko-KR') + '원'; };
  var q = function (k) { return new URLSearchParams(location.search).get(k) || ''; };
  var cat = function (id) { return C.cats.filter(function (c) { return c.id === id; })[0]; };
  var item = function (id) { return C.items.filter(function (i) { return i.id === id; })[0]; };
  var shown = function () { return C.items.filter(function (i) { return i.visible !== false; }); };
  var pct = function (i) { return i.listPrice > i.price ? Math.round((1 - i.price / i.listPrice) * 100) : 0; };
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }

  /* 선으로 그린 그림 (시설 사진을 받기 전 자리 표시) */
  var IC = {
    gym: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 24v16M17 19v26M47 19v26M54 24v16M17 32h30M5 32h5M54 32h5"/></svg>',
    study: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M32 18c-6-4-13-5-22-4v32c9-1 16 0 22 4 6-4 13-5 22-4V14c-9-1-16 0-22 4zM32 18v32"/></svg>',
    golf: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M26 52V10l20 8-20 9"/><ellipse cx="30" cy="53" rx="18" ry="4"/><circle cx="43" cy="44" r="2.6" fill="currentColor"/></svg>',
    locker: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="13" y="9" width="38" height="46" rx="4"/><path d="M32 9v46M21 17h5M21 22h5M38 17h5M38 22h5M26 34v5M38 34v5"/></svg>',
    sky: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 54h48M14 54V22l14-8v40M28 54V28l18-6v32M19 28v3M19 36v3M19 44v3M34 34v3M34 42v3M40 32v3M40 40v3"/></svg>',
    list: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="10" width="36" height="46" rx="4"/><path d="M23 23h18M23 33h18M23 43h10"/></svg>'
  };
  /* 시설 사진 (이용권에 따로 올린 사진이 없으면 시설별 기본 사진) */
  /* 화면에 그대로 들어가는 분류 값은 정해 둔 것만 쓴다 (저장된 값이 이상해도 화면에 끼어들지 못하게) */
  IC.glocker = IC.locker; IC.combo = IC.gym; IC.pt = IC.gym; IC.pilates = IC.gym; IC.trial = IC.list;
  var KIND_OK = function (k) { return typeof k === 'string' && Object.prototype.hasOwnProperty.call(IC, k); };
  var PH = { gym: 'img/photo-gym.jpg', study: 'img/photo-study.jpg', golf: 'img/photo-golf.jpg', locker: 'img/photo-locker2.jpg', glocker: 'img/photo-locker2.jpg', combo: 'img/photo-combo.jpg', pt: 'img/photo-pt.jpg', pilates: 'img/photo-pilates.jpg', trial: 'img/photo-trial.jpg' };
  /* 이용권이 하나도 없는 시설은 메뉴에서 뺀다 (단지마다 운영하는 시설이 다르다) */
  var liveCats = function () { var l = C.cats.filter(function (c) { return shown().some(function (i) { return i.cat === c.id; }); }); return l.length ? l : C.cats; };
  function art(kind, photo) { if (!KIND_OK(kind)) kind = 'list'; if (photo && !/^(img\/[A-Za-z0-9._-]+|api\/img\?id=[a-f0-9]{16})$/.test(String(photo))) photo = ''; photo = photo || PH[kind]; return photo ? '<div class="art ph-' + kind + '" style="background-image:url(\'' + esc(photo) + '\')"></div>' : '<div class="art ' + kind + '">' + (IC[kind] || '') + '</div>'; }
  function tags(i) { var p = pct(i); return '<div class="tags">' + (i.soldout ? '<span class="badge out">마감</span>' : '') + (p ? '<span class="badge sale">' + p + '%</span>' : '') + '</div>'; }
  function priceHtml(i) { var p = pct(i); return '<div class="pr num">' + (p ? '<em>' + p + '%</em>' : '') + won(i.price) + (p ? '<del>' + won(i.listPrice) + '</del>' : '') + '</div>'; }
  function card(i, row) {
    var c = cat(i.cat) || {};
    return '<a class="card' + (row ? ' row' : '') + '" href="item.html?id=' + encodeURIComponent(i.id) + '"><div class="ph">' + art(i.cat, i.photo) + tags(i) + (i.soldout ? '<div class="dim"></div>' : '') + '</div>' +
      '<div><div class="meta">' + esc(c.short || '') + ' · ' + esc(i.sum || '') + '</div><h3>' + esc(i.name) + '</h3>' + priceHtml(i) + '</div>' + (row ? '<span class="go">›</span>' : '') + '</a>';
  }

  /* 공통 머리·바닥 */
  var ME = CP.user();
  function needLogin(next) { location.replace('login.html?next=' + encodeURIComponent(next || (location.pathname.split('/').pop() + location.search))); }
  function shell(active) {
    var nav = liveCats().map(function (c) { return '<a href="list.html?cat=' + c.id + '"' + (active === c.id ? ' class="on"' : '') + '>' + esc(c.name) + '</a>'; }).join('');
    var h = document.createElement('header'); h.className = 'hd';
    h.innerHTML = '<div class="wrap"><a class="logo" href="index.html"><span>' + esc(S.name) + '</span></a>' +
      '<div class="r">' + (ME ? '<a class="pill keep" href="mypage.html"><b style="font-weight:700;margin-right:3px">' + esc(ME.name) + '</b>님</a><button class="pill" data-lo>로그아웃</button>'
        : '<a class="pill dark keep" href="login.html">로그인</a>') + '<button class="menu-btn" id="mbtn" aria-label="메뉴"><span></span></button></div></div>';
    var d = document.createElement('div'); d.className = 'drawer'; d.id = 'drawer';
    d.innerHTML = nav + (ME ? '<a href="mypage.html">마이페이지 · 신청내역</a><a href="#" data-lo>로그아웃</a>' : '<a href="login.html">로그인</a>') + '<a href="index.html#guide">이용 안내</a>';
    document.body.prepend(d); document.body.prepend(h);
    $('mbtn').onclick = function () { d.classList.toggle('on'); };
    document.querySelectorAll('[data-lo]').forEach(function (b) { b.onclick = function (e) { e.preventDefault(); try { sessionStorage.removeItem('cp_last'); } catch (e2) {} CP.signout().then(function () { location.href = 'index.html'; }); }; });
    var f = document.createElement('footer'); f.className = 'ft';
    f.innerHTML = '<div class="wrap"><div class="links"><a href="index.html#guide">이용 안내</a><a href="index.html#faq">자주 묻는 질문</a><a href="mypage.html">마이페이지</a><a href="privacy.html"><b>개인정보처리방침</b></a><a href="admin.html">관리자</a></div>' +
      '<p><b>' + esc(S.name) + '</b>' + (S.phone ? ' · 문의 ' + esc(S.phone) : '') + '</p>' + (S.bizInfo ? '<p>' + esc(S.bizInfo) + '</p>' : '') + '<p>© ' + new Date().getFullYear() + ' ' + esc(S.name) + '</p></div>';
    document.body.appendChild(f);
    var fab = document.createElement('div'); fab.className = 'fab';
    fab.innerHTML = '<a class="a1" href="list.html"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/></svg>이용권 신청</a>' +
      '<a class="a2" href="mypage.html"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.500 2 8 6"/></svg>내 신청</a>';
    document.body.appendChild(fab);
    document.title = (document.title ? document.title + ' | ' : '') + S.name;
  }

  var P = {};

  /* 경로 할인 이용권을 운영하는 단지에서만 경로 할인 안내를 보여 준다 (보이는 이용권 가운데 경로·만 65세 이용권이 있을 때) */
  var SENIOR = function () { return shown().some(function (i) { return /경로|65세/.test(String(i.name || '') + ' ' + String(i.sum || '')); }); };

  /* ---------- 상담·체험 신청 창 (로그인 없이 이름·연락처만) ---------- */
  var CONSULT = [['pt', 'PT 상담'], ['pilates', '필라테스 상담'], ['trial', '무료체험 신청']];
  function consultForm(kind, label) {
    var m = document.createElement('div'); m.className = 'cmodal';
    var hy = function (p) { var d = String(p || '').replace(/\D/g, ''); return d.length === 11 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7) : d; };
    m.innerHTML = '<form class="cbox" novalidate><h2>' + esc(label) + '</h2><p class="cnote">이름과 연락처를 남겨 주세요.<br>신청하시면 <b>담당 선생님 배정 후 연락드립니다.</b></p>' +
      '<div class="f"><label>이름 <i>*</i></label><input name="name" maxlength="20" autocomplete="name" value="' + esc(ME ? ME.name : '') + '"></div>' +
      '<div class="f"><label>연락처 <i>*</i></label><input name="phone" inputmode="tel" maxlength="13" autocomplete="tel" placeholder="010-0000-0000" value="' + esc(ME ? hy(ME.phone) : '') + '"></div>' +
      '<div class="f"><label>남기실 말씀 <span style="font-weight:400;color:var(--ink3)">(선택)</span></label><textarea name="memo" maxlength="200" placeholder="연락받기 편한 시간 등"></textarea></div>' +
      '<label class="cagree"><input type="checkbox" name="agree"><span>상담·체험 안내 연락을 위해 이름과 연락처를 수집·이용하는 데 동의합니다. 접수일부터 6개월 뒤 삭제합니다. <a href="privacy.html" target="_blank" rel="noopener">개인정보처리방침</a></span></label>' +
      '<p class="cerr" role="alert"></p><div class="crow"><button class="btn" type="button" data-x>닫기</button><button class="btn dark" type="submit">신청하기</button></div></form>';
    document.body.appendChild(m);
    var f = m.querySelector('form'), err = m.querySelector('.cerr'), close = function () { m.remove(); };
    m.onclick = function (e) { if (e.target === m || e.target.hasAttribute('data-x')) close(); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var name = f.name.value.trim(), phone = f.phone.value.replace(/\D/g, '');
      if (!name) { err.textContent = '이름을 적어 주세요.'; return; }
      if (!/^01\d{8,9}$/.test(phone)) { err.textContent = '연락처를 정확히 적어 주세요.'; return; }
      if (!f.agree.checked) { err.textContent = '개인정보 수집·이용에 동의해 주세요.'; return; }
      var b = f.querySelector('[type=submit]'); b.disabled = true; err.textContent = '';
      CP.consult({ kind: kind, name: name, phone: phone, memo: f.memo.value.trim(), agree: true }).then(function () {
        f.innerHTML = '<h2>신청이 접수되었습니다</h2><p class="cnote"><b>' + esc(label) + '</b> 신청을 받았습니다.<br>담당 선생님 배정 후 남겨 주신 연락처로 연락드리겠습니다.</p><div class="crow"><button class="btn dark" type="button" data-x>확인</button></div>';
      }).catch(function (e2) { b.disabled = false; err.textContent = e2.message; });
    };
    (f.name.value ? (f.phone.value ? f.memo : f.phone) : f.name).focus();
  }

  /* ---------- 첫 화면 ---------- */
  P.home = function (el) {
    shell('');
    var items = shown();
    var HS = C.hero ? C.hero.slides.filter(function (id) { return /^[a-f0-9]{16}$/.test(id); }) : [];
    var slides = (HS.length ? HS.map(function (id) { return 'api/img?id=' + id; }) : ['img/hero-2.jpg']).map(function (src, i) {
      return ['sky', S.tagline, S.name + '\n이용권 신청', S.openNote, 'list.html', '이용권 보러 가기', src, i === 0 && (!C.hero || C.hero.text !== false), HS.length > 0];
    });
    var QTO = { list: 'list.html', mypage: 'mypage.html', guide: '#guide', faq: '#faq' };
    var quick = (C.quick || []).map(function (k) {
      var to = String(k.to || ''), href = to.indexOf('cat:') === 0 ? 'list.html?cat=' + encodeURIComponent(to.slice(4)) : to === 'url' ? (/^https:\/\/[^\s"'<>]+$/.test(k.url || '') ? k.url : '') : (QTO[to] || '');
      if (to.indexOf('consult:') === 0) return S.consult !== false && CONSULT.some(function (c) { return c[0] === to.slice(8); }) ? ['', k.label, '#', IC[k.art] ? k.art : 'sky', false, to.slice(8)] : null;
      if (to === 'cancel') return ['', k.label, '#', IC[k.art] ? k.art : 'list', false, '', true];
      return href ? ['', k.label, href, IC[k.art] ? k.art : 'sky', to === 'url'] : null;
    }).filter(Boolean);
    /* 상담·체험 신청: 관리자가 바로가기에 따로 넣지 않은 것은 끝에 자동으로 붙인다 (기본 설정에서 끄면 모두 사라진다) */
    if (S.consult !== false) CONSULT.forEach(function (c) { if (!quick.some(function (k) { return k[5] === c[0]; })) quick.push(['', c[1], '#', c[0], false, c[0]]); });
    /* 해지신청서: 관리자가 바로가기에 따로 넣지 않았으면 맨 끝에 붙인다 (모든 단지 공통) */
    if (!quick.some(function (k) { return k[6]; })) quick.push(['', '해지신청서', '#', 'list', false, '', true]);
    el.innerHTML = '<div class="wrap"><div class="top"><div class="hero" id="hero">' +
      slides.map(function (s, i) { return '<div class="slide' + (i ? '' : ' on') + (s[6] ? ' photo' : '') + (s[7] ? '' : ' plain') + (s[8] ? ' up' : '') + '">' + art(s[0], s[6]) + (s[7] ? '' : '</div>') + (s[7] ? '' : '<!--') + '<div class="tx"' + (s[0] === 'gym' || s[6] ? ' style="color:#fff"' : '') + '><small>' + esc(s[1]) + '</small><h1>' + esc(s[2]).replace(/\n/g, '<br>') + '</h1><a class="btn ' + (s[0] === 'gym' || s[6] ? '' : 'dark') + '" href="' + s[4] + '">' + esc(s[5]) + ' →</a></div></div>' + (s[7] ? '' : '-->'); }).join('') +
      '<div class="nav"' + (slides.length < 2 ? ' hidden' : '') + '><button id="hp" aria-label="이전">‹</button><span class="num" id="hn">01 / 0' + slides.length + '</span><button id="hx" aria-label="다음">›</button></div></div>' +
      '<div class="qgrid"' + (quick.length ? ' style="--qn:' + Math.min(quick.length, 6) + '"' : ' hidden') + '>' + quick.map(function (k) { return '<a class="qcard" href="' + esc(k[2]) + '"' + (k[4] ? ' target="_blank" rel="noopener"' : '') + (k[5] ? ' data-ck="' + k[5] + '"' : '') + (k[6] ? ' data-cx' : '') + '><b>' + esc(k[1]) + '</b><div class="cir">' + art(k[3]) + '</div></a>'; }).join('') + '</div></div>' +


      '<div class="strip"><div><b>신청한 이용권,<br>마이페이지에서 바로 확인하세요</b></div><a class="btn dark" href="' + (ME ? 'mypage.html' : 'login.html') + '">' + (ME ? '내 신청내역 보기' : '로그인하고 신청하기') + '</a></div>' +

      '<section class="sec" id="guide"><div class="sec-h"><div><h2>이용 안내</h2></div></div>' +
      '<ol class="steps"><li><b>회원가입</b><p>이름, 동·호수, 연락처로 한 번만 가입합니다.</p></li><li><b>이용권 신청</b><p>이용할 시설과 달을 골라 신청합니다.</p></li><li><b>관리자 확인</b><p>확인이 끝나면 상태가 "확정"으로 바뀝니다.</p></li><li><b>시설 이용</b><p>첫 방문 때 출입 등록 후 이용합니다.</p></li></ol>' +
      '</section>' +

      '<section class="sec" id="faq"><div class="sec-h"><div><h2>자주 묻는 질문</h2></div></div><div class="faq">' + C.faqs.map(function (f) { return '<details><summary>' + esc(f.q) + '</summary><div class="a">' + esc(f.a) + '</div></details>'; }).join('') + '</div></section></div>';
    var cur = 0, sl = el.querySelectorAll('.slide'), go = function (n) { cur = (n + sl.length) % sl.length; sl.forEach(function (s, i) { s.classList.toggle('on', i === cur); }); $('hn').textContent = '0' + (cur + 1) + ' / 0' + sl.length; };
    var timer = sl.length > 1 ? setInterval(function () { go(cur + 1); }, 5500) : 0, stop = function () { clearInterval(timer); };
    el.querySelectorAll('[data-ck]').forEach(function (b) { b.onclick = function (e) { e.preventDefault(); consultForm(b.dataset.ck, (b.querySelector('b') || b).textContent); }; });
    el.querySelectorAll('[data-cx]').forEach(function (b) { b.onclick = function (e) { e.preventDefault(); cancelModal(); }; });
    $('hp').onclick = function () { stop(); go(cur - 1); }; $('hx').onclick = function () { stop(); go(cur + 1); };
    guidePopup();
  };

  /* ---------- 이용권 목록 ---------- */
  P.list = function (el) {
    var cid = q('cat'), c = cat(cid); shell(cid);
    var view = 'grid'; try { view = localStorage.getItem('cp_view') || 'grid'; } catch (e) {}
    document.title = (c ? c.name : '전체 이용권') + ' | ' + S.name;
    el.innerHTML = '<div class="wrap"><div class="page-h"><h1>' + esc(c ? c.name : '전체 이용권') + '</h1><p>' + esc(c ? c.desc : '시설별 이용권을 한눈에 보고 신청하세요.') + '</p></div>' +
      '<div class="tabs"><a class="tab' + (c ? '' : ' on') + '" href="list.html">전체<small>' + shown().length + '</small></a>' + liveCats().map(function (k) { return '<a class="tab' + (k.id === cid ? ' on' : '') + '" href="list.html?cat=' + k.id + '">' + esc(k.short) + '<small>' + shown().filter(function (i) { return i.cat === k.id; }).length + '</small></a>'; }).join('') + '</div>' +
      '<div class="tools"><span id="cnt"></span><select id="sort"><option value="">기본순</option><option value="low">낮은 가격순</option><option value="high">높은 가격순</option><option value="name">이름순</option></select>' +
      '<div class="vt"><button id="v-grid" aria-label="갤러리로 보기"><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="1" width="6" height="6" rx="1"/><rect x="9" y="1" width="6" height="6" rx="1"/><rect x="1" y="9" width="6" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg></button><button id="v-row" aria-label="목록으로 보기"><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="2" width="14" height="3" rx="1"/><rect x="1" y="6.5" width="14" height="3" rx="1"/><rect x="1" y="11" width="14" height="3" rx="1"/></svg></button></div></div><div id="out"></div></div>';
    function draw() {
      var l = shown().filter(function (i) { return !c || i.cat === cid; }), s = $('sort').value;
      if (s === 'low') l.sort(function (a, b) { return a.price - b.price; }); if (s === 'high') l.sort(function (a, b) { return b.price - a.price; }); if (s === 'name') l.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
      $('cnt').textContent = '이용권 ' + l.length + '개';
      $('v-grid').classList.toggle('on', view === 'grid'); $('v-row').classList.toggle('on', view === 'row');
      $('out').innerHTML = l.length ? (view === 'row' ? '<div class="list-rows">' + l.map(function (i) { return card(i, true); }).join('') + '</div>' : '<div class="grid">' + l.map(function (i) { return card(i); }).join('') + '</div>') : '<div class="empty">지금 신청할 수 있는 이용권이 없습니다.</div>';
    }
    $('sort').onchange = draw;
    $('v-grid').onclick = function () { view = 'grid'; try { localStorage.setItem('cp_view', view); } catch (e) {} draw(); };
    $('v-row').onclick = function () { view = 'row'; try { localStorage.setItem('cp_view', view); } catch (e) {} draw(); };
    draw();
  };

  /* ---------- 이용권 상세 ---------- */
  P.item = function (el) {
    var i = item(q('id')); shell(i ? i.cat : '');
    if (!i || i.visible === false) { el.innerHTML = '<div class="wrap"><div class="empty" style="margin-top:40px">이용권을 찾을 수 없습니다. <a href="list.html" style="text-decoration:underline">전체 이용권 보기</a></div></div>'; return; }
    var c = cat(i.cat) || {}, p = pct(i), max = Math.max(1, +i.max || 1), n = 1;
    document.title = i.name + ' | ' + S.name; document.body.classList.add('has-bar');
    var others = shown().filter(function (x) { return x.cat === i.cat && x.id !== i.id; }).slice(0, 4);
    el.innerHTML = '<div class="wrap"><div class="crumb"><a href="index.html">홈</a> › <a href="list.html?cat=' + encodeURIComponent(String(i.cat)) + '">' + esc(c.name || '') + '</a></div>' +
      '<div class="detail"><div class="ph">' + art(i.cat, i.photo) + tags(i) + '</div><div class="buy"><span class="chip">' + esc(c.short || '') + '</span><h1>' + esc(i.name) + '</h1><p class="sum">' + esc(i.sum || '') + '</p>' +
      '<div class="price num">' + (p ? '<em>' + p + '%</em>' : '') + won(i.price) + (p ? '<del>' + won(i.listPrice) + '</del>' : '') + '</div>' +
      '<dl class="kv"><div><dt>이용기간</dt><dd>' + esc(i.period || '-') + '</dd></div><div><dt>신청 수량</dt><dd>한 분당 최대 ' + max + '장</dd></div><div><dt>요금 납부</dt><dd>신청 확정 뒤 안내 (온라인 결제 없음)</dd></div>' +
      (max > 1 ? '<div><dt>수량</dt><dd><span class="qty"><button id="qm" aria-label="줄이기">−</button><span class="num" id="qn">1</span><button id="qp" aria-label="늘리기">＋</button></span></dd></div>' : '') + '</dl>' +
      '<div class="total"><span>신청 금액</span><b class="num" id="tot">' + won(i.price) + '</b></div>' +
      '<div class="buy-bar"><button class="btn dark full" id="go"' + (i.soldout ? ' disabled' : '') + '>' + (i.soldout ? '신청이 마감되었습니다' : '신청하기') + '</button></div></div></div>' +
      '<nav class="dtabs"><a href="#d1" class="on">내용</a><a href="#d2">비용</a>' + (terms(i).length ? '<a href="#d5">이용약관</a>' : '') + '<a href="#d3">신청 시 주의사항</a><a href="#d4">취소 안내</a></nav>' +
      '<section class="dsec" id="d1"><h2>이용권 안내</h2><div class="tx">' + esc(i.desc || '') + '</div></section>' +
      '<section class="dsec" id="d2"><h2>비용</h2><div class="note">' + esc(i.name) + ' — <b class="num">' + won(i.price) + '</b>' + (p ? ' (정가 ' + won(i.listPrice) + ', ' + p + '% 할인)' : '') + '<br>이 사이트에서는 결제하지 않으며, 신청이 확정되면 납부 방법을 안내해 드립니다.</div></section>' +
      (terms(i).length ? '<section class="dsec" id="d5"><h2>이용약관</h2>' + termsList(i) + '</section>' : '') +
      '<section class="dsec" id="d3"><h2>신청 시 주의사항</h2><ul>' + C.notice.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="dsec" id="d4"><h2>취소 안내</h2><ul>' + C.refund.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></section>' +
      (others.length ? '<section class="sec"><div class="sec-h"><div><h2>같은 시설의 다른 이용권</h2></div></div><div class="grid">' + others.map(function (x) { return card(x); }).join('') + '</div></section>' : '') + '</div>';
    var upd = function () { if ($('qn')) $('qn').textContent = n; $('tot').textContent = won(i.price * n); };
    if ($('qm')) { $('qm').onclick = function () { n = Math.max(1, n - 1); upd(); }; $('qp').onclick = function () { if (n >= max) toast('한 분당 최대 ' + max + '장까지 신청할 수 있습니다.'); n = Math.min(max, n + 1); upd(); }; }
    $('go').onclick = function () { var u = 'apply.html?id=' + encodeURIComponent(i.id) + '&qty=' + n; location.href = ME ? u : 'login.html?next=' + encodeURIComponent(u); };
    var tabs = el.querySelectorAll('.dtabs a');
    tabs.forEach(function (a) { a.onclick = function () { tabs.forEach(function (t) { t.classList.toggle('on', t === a); }); }; });
  };

  /* 2026-12-14 상품별 이용약관 (단지 신청서 내용). 관리자에서 한 줄에 한 조항으로 고칠 수 있음 */
  function terms(i) { return (Array.isArray(i.terms) ? i.terms : String(i.terms || '').split('\n')).map(function (t) { return String(t).trim(); }).filter(Boolean); }
  function termsList(i) { return '<ol class="terms">' + terms(i).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>'; }

  /* ---------- 신청서 (회원만) ---------- */
  P.apply = function (el) {
    if (!ME) return needLogin();
    var i = item(q('id')); shell(i ? i.cat : '');
    if (!i || i.visible === false || i.soldout) { el.innerHTML = '<div class="wrap"><div class="empty" style="margin-top:40px">신청할 수 없는 이용권입니다. <a href="list.html" style="text-decoration:underline">전체 이용권 보기</a></div></div>'; return; }
    var n = Math.min(Math.max(1, +q('qty') || 1), Math.max(1, +i.max || 1)), c = cat(i.cat) || {};
    document.title = '이용권 신청 | ' + S.name;
    el.innerHTML = '<div class="wrap"><form class="form-wrap" id="af" novalidate><div class="page-h" style="padding-top:0"><h1>이용권 신청</h1><p>아래 내용을 확인해 주시면 관리자가 확인한 뒤 확정해 드립니다.</p></div>' +
      '<div class="box" style="margin-top:18px"><h2>신청 이용권</h2><div class="sum-item"><div class="ph">' + art(i.cat, i.photo) + '</div><div><b>' + esc(i.name) + '</b><br><small style="color:var(--ink3)">' + esc(i.period || '') + ' · ' + n + '장</small><div class="num" style="font-weight:800;font-size:18px;margin-top:4px">' + won(i.price * n) + '</div></div></div></div>' +
      '<div class="box"><h2>이용자 정보</h2><p class="note" style="margin-bottom:14px">' + (ME.family && ME.family.length ? '이용권을 신청할 분을 골라 주십시오. 여러 분을 고르면 고른 분마다 신청서가 한 장씩 접수됩니다.' : '회원 정보로 채워 두었습니다. 가족분이 이용하시면 이용자 이름과 생년월일만 바꿔 주십시오.') + '</p>' +
      (ME.family && ME.family.length ? '<div class="f"><label>이용자 고르기 <i>*</i></label><div class="who">' + [ME].concat(ME.family).map(function (m, k) { return '<label><input type="checkbox" data-who="' + k + '"' + (k ? '' : ' checked') + '><span><b>' + esc(m.name) + '</b> ' + (k ? esc(m.rel) : '본인') + '</span></label>'; }).join('') + '</div><small id="whomsg"></small></div>' : '') +
      '<div class="f solo"><label>이용자 이름 <i>*</i></label><input name="name" value="' + esc(ME.name) + '" maxlength="20"></div>' +
      '<div class="row2"><div class="f"><label>동 <i>*</i></label><input name="dong" inputmode="numeric" value="' + esc(ME.dong) + '" maxlength="6"></div><div class="f"><label>호 <i>*</i></label><input name="ho" inputmode="numeric" value="' + esc(ME.ho) + '" maxlength="6"></div></div>' +
      '<div class="f solo"><label>연락처 <i>*</i></label><input name="phone" inputmode="tel" value="' + esc(ME.phone) + '" maxlength="13"></div>' +
      '<div class="f solo"><label>생년월일</label><input name="birth" inputmode="numeric" value="' + esc(ME.birth || '') + '" placeholder="예: 19800101 (할인 이용권은 꼭 적어 주십시오)" maxlength="8"></div>' +
      '<div class="f"><label>남기실 말씀</label><textarea name="memo" maxlength="300" placeholder="요청 사항이 있으면 적어 주십시오."></textarea></div></div>' +
      '<div class="box"><h2>확인 사항</h2><ul style="padding-left:18px;color:var(--ink2);font-size:14px;display:grid;gap:5px;margin-bottom:14px">' + C.notice.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<label class="agree"><input type="checkbox" name="a1"><span>위 주의사항과 취소 안내를 확인했습니다. <b>(필수)</b></span></label>' +
      (terms(i).length ? '</div><div class="box"><h2>이용약관</h2>' + termsList(i) + '<label class="agree"><input type="checkbox" name="a2"><span>위 이용약관을 모두 읽었으며 동의합니다. <b>(필수)</b></span></label>' : '') +
      '<p class="err" id="err" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn dark full" type="submit">신청서 제출하기</button></div></form></div>';
    var f = $('af'); f.phone.oninput = function () { f.phone.value = fmtPhone(f.phone.value); };
    /* 세대원이 있으면 이용자를 여러 명 고를 수 있다. 한 명이면 아래 칸을 채워 고칠 수 있게 하고, 여러 명이면 적어 둔 정보로 한 장씩 접수한다 */
    var WHO = [].slice.call(f.querySelectorAll('[data-who]')), ALL = [ME].concat(ME.family || []);
    var picked = function () { return WHO.filter(function (c) { return c.checked; }).map(function (c) { return ALL[+c.dataset.who]; }); };
    var whoSync = function () {
      var p = picked(), many = p.length > 1;
      [].forEach.call(f.querySelectorAll('.solo'), function (d) { d.hidden = many; });
      if (p.length === 1) { f.name.value = p[0].name; f.birth.value = p[0].birth || ''; f.phone.value = fmtPhone(p[0].phone || ME.phone); }
      $('whomsg').textContent = many ? p.length + '명을 골랐습니다. 신청서 ' + p.length + '장이 접수됩니다. 요금은 세대당 한 번(' + won(i.price * n) + ')만 부과되고 세대원은 추가 결제가 없습니다. (연락처를 적어 두지 않은 세대원은 세대주 연락처로 접수)' + (p.length >= 4 && Math.floor(+S.keepMonthsBig) > (Math.floor(+S.keepMonths) || 0) ? ' 이용하는 가족이 4인 이상이면 ' + Math.floor(+S.keepMonthsBig) + '개월 동안 해지할 수 없습니다.' : '') : p.length ? '마이페이지에 적어 둔 세대원을 고르면 아래 칸이 채워집니다.' : '이용자를 한 분 이상 골라 주십시오.';
    };
    WHO.forEach(function (c) { c.onchange = whoSync; }); if (WHO.length) whoSync();
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = function (k) { return f[k].value.trim(); }, err = '';
      var P2 = WHO.length ? picked() : null, many = P2 && P2.length > 1;
      if (P2 && !P2.length) err = '이용자를 한 분 이상 골라 주십시오.';
      else if (!many && !v('name')) err = '이용자 이름을 적어 주십시오.';
      else if (!v('dong') || !v('ho')) err = '동과 호수를 적어 주십시오.';
      else if (!many && v('phone').replace(/\D/g, '').length < 10) err = '연락처를 정확히 적어 주십시오.';
      else if (!many && v('birth') && !/^(19|20)\d{6}$/.test(v('birth'))) err = '생년월일은 숫자 8자리로 적어 주십시오. (예: 19800101)';
      else if (!f.a1.checked) err = '확인 사항에 체크해 주십시오.';
      else if (f.a2 && !f.a2.checked) err = '이용약관에 동의해 주십시오.';
      $('err').textContent = err; if (err) return;
      if (many) {   // 고른 분마다 한 장씩 차례로 접수. 중간에 안 되는 분이 있으면 거기서 멈추고 알려 준다
        var btn = f.querySelector('[type=submit]'), done = [], rest = P2.slice(); btn.disabled = true;
        var step = function () {
          var m = rest.shift();
          if (!m) { try { sessionStorage.setItem('cp_last', JSON.stringify({ no: done[0].no + (done.length > 1 ? ' 외 ' + (done.length - 1) + '건' : ''), itemName: done[0].itemName, period: done[0].period, name: done.map(function (r) { return r.name; }).join(', '), dong: done[0].dong, ho: done[0].ho, amount: done.reduce(function (a, r) { return a + r.amount; }, 0) })); } catch (e3) {} location.href = 'done.html'; return; }
          CP.apply({ agree: f.a1.checked, agreeTerms: !f.a2 || f.a2.checked, itemId: i.id, qty: n, name: m.name, dong: v('dong'), ho: v('ho'), phone: m.phone || ME.phone, birth: m.birth || '', memo: v('memo') })
            .then(function (r) { done.push(r); WHO.forEach(function (c) { if (ALL[+c.dataset.who] === m) { c.checked = false; c.disabled = true; } }); step(); })
            .catch(function (e2) { btn.disabled = false; whoSync(); $('err').textContent = (done.length ? done.map(function (r) { return r.name; }).join(', ') + ' 님은 접수되었습니다. ' : '') + m.name + ' 님: ' + e2.message; });
        };
        return step();
      }
      CP.apply({ agree: f.a1.checked, agreeTerms: !f.a2 || f.a2.checked, itemId: i.id, itemName: i.name, cat: i.cat, catName: c.name, period: i.period, price: i.price, qty: n, amount: i.price * n, name: v('name'), dong: v('dong'), ho: v('ho'), phone: v('phone'), birth: v('birth'), memo: v('memo') })
        .then(function (r) { try { sessionStorage.setItem('cp_last', JSON.stringify({ no: r.no, itemName: r.itemName, period: r.period, name: r.name, dong: r.dong, ho: r.ho, amount: r.amount })); } catch (e2) {} location.href = 'done.html'; })
        .catch(function (e2) { $('err').textContent = e2.message; });
    };
  };
  function fmtPhone(s) { var d = String(s).replace(/\D/g, '').slice(0, 11); return d.length > 7 ? d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7) : d.length > 3 ? d.slice(0, 3) + '-' + d.slice(3) : d; }

  /* ---------- 개인정보처리방침 (2026-12-14 초안: 변호사 검토본을 받으면 이 내용을 바꿈. 노란 칸은 확정 후 채움) ---------- */
  P.privacy = function (el) {
    shell(''); document.title = '개인정보처리방침 | ' + S.name;
    var T = function (t) { return '<span class="todo">' + t + '</span>'; };
    el.innerHTML = '<div class="wrap"><div class="form-wrap policy" style="max-width:820px"><div class="page-h" style="padding-top:0"><h1>개인정보처리방침</h1><p>' + esc(S.name) + ' 커뮤니티 이용권 신청 사이트</p></div>' +
      '<p class="draft">검토 중인 초안입니다. 노란 칸은 내용이 확정되면 채워 넣습니다.</p>' +
      '<p>' + T('[관리 주체 — 입주자대표회의 또는 관리사무소]') + '(이하 "관리 주체")는 입주민의 개인정보를 소중히 다루며, 「개인정보 보호법」에 따라 아래와 같이 처리합니다.</p>' +
      '<h2>1. 수집하는 항목과 이용 목적</h2><table><tr><th>구분</th><th>항목</th><th>목적</th></tr>' +
      '<tr><td>회원가입 (필수)</td><td>아이디, 비밀번호, 이름, 세대 구분(세대주·세대원), 동·호수, 연락처</td><td>입주민 확인, 회원 관리, 문의 응대</td></tr>' +
      '<tr><td>회원가입 (선택)</td><td>생년월일</td><td>' + (SENIOR() ? '경로 할인 이용권 대상 확인' : '이용자 확인') + '</td></tr>' +
      '<tr><td>세대원 정보 (선택 · 세대주가 가입할 때나 마이페이지에서 입력)</td><td>세대원 이름, 세대주와의 관계, 생년월일(선택), 연락처(선택)</td><td>같은 세대 이용자 확인, 이용권 신청 때 이용자 정보 채우기</td></tr>' +
      '<tr><td>이용권 신청</td><td>이용자 이름, 동·호수, 연락처, 생년월일(선택), 남긴 말</td><td>신청 접수·확정 안내, 시설 출입 등록, 이용요금의 관리비 부과</td></tr>' +
      '<tr><td>상담·체험 신청 (PT 상담, 필라테스 상담, 무료체험)</td><td>이름, 연락처, 남긴 말(선택)</td><td>담당 강사 배정, 상담·체험 안내 연락</td></tr></table>' +
      '<p>동의하지 않을 수 있습니다. 다만 필수 항목에 동의하지 않으면 회원가입과 이용권 신청을 할 수 없습니다.</p>' +
      '<h2>2. 보관 기간과 파기</h2><ul><li>회원 정보: 회원 탈퇴 때까지 보관하고, 탈퇴하면 바로 삭제합니다.</li><li>이용권 신청 내역: 이용 기간이 끝난 뒤 ' + T('[보관 기간]') + ' 동안 보관합니다. (관리비 정산과 문의 확인용)</li><li>상담·체험 신청 내역: 접수일부터 6개월 보관한 뒤 자동으로 삭제합니다.</li></ul>' +
      '<p>보관 기간이 지난 정보는 복구할 수 없도록 삭제하고, 출력물은 분쇄하거나 소각합니다.</p>' +
      '<h2>3. 제3자 제공</h2><p>입주민의 개인정보를 외부에 제공하지 않습니다. 다만 법령에 따라 수사기관 등이 요청하는 경우는 예외로 합니다.</p>' +
      '<h2>4. 처리 위탁</h2><table><tr><th>받는 곳</th><th>맡기는 일</th></tr><tr><td>' + T('[시스템 운영 업체]') + '</td><td>이용권 신청 시스템 운영과 유지관리</td></tr><tr><td>Amazon Web Services (서울 리전)</td><td>사이트 운영 서버와 데이터 저장 (국내 서버에 저장)</td></tr><tr><td>Cloudflare, Inc. (미국)</td><td>접속 중계와 보안 (통신이 해외 서버를 거칠 수 있으며, 회원 정보를 저장하지 않음)</td></tr></table>' +
      '<h2>5. 안전하게 지키기 위한 조치</h2><ul><li>사이트 접속은 암호화(HTTPS)합니다.</li><li>비밀번호는 되돌릴 수 없는 방식으로 암호화해 저장하므로 관리자도 알 수 없습니다.</li><li>권한이 있는 관리자만 개인정보를 볼 수 있고, 연락처·생년월일은 일부 가려서 보여 줍니다.</li><li>관리자가 연락처를 보거나 엑셀로 내려받으면 기록을 남겨 1년 보관합니다.</li><li>로그인을 여러 번 틀리면 일정 시간 로그인을 막습니다.</li></ul>' +
      '<h2>6. 입주민의 권리</h2><p>언제든지 자기 정보를 보거나 고칠 수 있습니다(마이페이지 › 내 정보), 같은 화면에서 탈퇴할 수 있습니다. 신청 내역 삭제나 처리 정지를 원하시면 아래 담당자에게 연락해 주십시오. 만 14세 미만은 회원가입을 받지 않습니다.</p>' +
      '<h2>7. 개인정보 보호책임자</h2><table><tr><th>책임자</th><td>' + T('[이름·직책]') + '</td></tr><tr><th>연락처</th><td>' + (S.phone ? esc(S.phone) : T('[연락처]')) + '</td></tr></table>' +
      '<p>개인정보 침해에 대한 신고·상담은 개인정보침해신고센터(국번 없이 118, privacy.kisa.or.kr), 개인정보분쟁조정위원회(1833-6972, kopico.go.kr)에도 할 수 있습니다.</p>' +
      '<h2>8. 바뀌는 경우</h2><p>이 방침이 바뀌면 사이트에 미리 알립니다. 시행일: ' + T('[운영 시작일]') + '</p></div></div>';
  };

  /* ---------- 신청 완료 ---------- */
  P.done = function (el) {
    shell(''); var r = null; try { r = CP.user() ? JSON.parse(sessionStorage.getItem('cp_last')) : null; if (!CP.user()) sessionStorage.removeItem('cp_last'); } catch (e) {}   // 로그인한 본인에게만 보여 준다
    if (!r) { location.replace(CP.user() ? 'mypage.html' : 'index.html'); return; }   // 방금 신청한 내역이 없으면 완료 화면을 보여 주지 않는다
    el.innerHTML = '<div class="wrap"><div class="form-wrap"><div class="done"><div class="ic">✓</div><h1>신청이 접수되었습니다</h1><p>관리자가 확인한 뒤 확정해 드립니다. 요금 납부는 확정 뒤 안내해 드립니다.</p></div>' +
      (r ? '<div class="box"><dl class="kv" style="border-top:0"><div><dt>신청번호</dt><dd class="num">' + esc(r.no) + '</dd></div><div><dt>이용권</dt><dd>' + esc(r.itemName) + '</dd></div><div><dt>이용기간</dt><dd>' + esc(r.period || '-') + '</dd></div><div><dt>이용자</dt><dd>' + esc(r.name) + ' · ' + esc(r.dong) + '동 ' + esc(r.ho) + '호</dd></div><div style="border-bottom:0"><dt>신청 금액</dt><dd class="num"><b>' + won(r.amount) + '</b></dd></div></dl></div>' : '') +
      '<div class="row2"><a class="btn" href="list.html">다른 이용권 보기</a><a class="btn dark" href="mypage.html">신청내역 보기</a></div><a class="btn full" href="index.html" style="margin-top:10px">홈으로 가기</a></div></div>';
  };

  /* ---------- 로그인 ---------- */
  P.login = function (el) {
    var next = q('next') || 'index.html'; if (!/^[a-z]+\.html(\?[^#]*)?$/.test(next)) next = 'index.html';
    if (ME) return location.replace(next);
    shell('');
    el.innerHTML = '<div class="wrap"><form class="form-wrap auth" id="lf" novalidate><div class="page-h" style="padding-top:0;text-align:center"><h1>로그인</h1><p>' + (q('next') ? '이용권 신청은 로그인 후 이용할 수 있습니다.' : '입주민 회원 아이디로 로그인해 주십시오.') + '</p></div>' +
      '<div class="box" style="margin-top:18px"><div class="f"><label>아이디</label><input name="id" autocomplete="username" autocapitalize="none"></div><div class="f"><label>비밀번호</label><input name="pw" type="password" autocomplete="current-password"></div>' +
      '<p id="err" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn dark full" type="submit">로그인</button></div>' +
      '<div class="box" style="text-align:center"><p style="color:var(--ink2);font-size:14.5px;margin:0 0 12px">아직 회원이 아니신가요?</p><a class="btn full" href="join.html?next=' + encodeURIComponent(next) + '">회원가입하기</a></div></form></div>';
    var f = $('lf');
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!f.id.value.trim() || !f.pw.value) { $('err').textContent = '아이디와 비밀번호를 입력해 주십시오.'; return; }
      CP.signin(f.id.value.trim(), f.pw.value).then(function (u) { location.href = u && u.mustChange ? 'mypage.html' : next; })   /* 임시 비밀번호로 들어오면 비밀번호부터 바꾸게 한다 */.catch(function (e2) { $('err').textContent = e2.message; });
    };
  };

  /* ---------- 회원가입 ---------- */
  P.join = function (el) {
    var next = q('next') || 'index.html'; if (!/^[a-z]+\.html(\?[^#]*)?$/.test(next)) next = 'index.html';
    if (ME) return location.replace(next);
    shell('');
    el.innerHTML = '<div class="wrap"><form class="form-wrap auth" id="jf" novalidate><div class="page-h" style="padding-top:0;text-align:center"><h1>회원가입</h1><p>' + esc(S.name) + ' 입주민 전용입니다.</p></div>' +
      '<div class="box" style="margin-top:18px"><h2>로그인 정보</h2><div class="f"><label>아이디 <i>*</i></label><input name="id" autocomplete="username" autocapitalize="none" maxlength="20" placeholder="영문 소문자·숫자 4~20자"><small id="idmsg"></small></div>' +
      '<div class="row2"><div class="f"><label>비밀번호 <i>*</i></label><input name="pw" type="password" autocomplete="new-password" placeholder="8자 이상"></div><div class="f"><label>비밀번호 확인 <i>*</i></label><input name="pw2" type="password" autocomplete="new-password"></div></div></div>' +
      '<div class="box"><h2>입주민 정보</h2>' + '<div class="f"><label>세대 구분 <i>*</i></label><div class="seg"><label><input type="radio" name="role" value="head"' + ('' === 'head' ? ' checked' : '') + '><span>세대주</span></label><label><input type="radio" name="role" value="member"' + ('' === 'member' ? ' checked' : '') + '><span>세대원</span></label></div><small>세대주가 시설을 이용하지 않는 세대는 이용하시는 분 가운데 대표 한 분이 <b>세대주</b>를 선택해 주십시오.<br>세대주를 고르면 아래에서 세대원을 바로 추가할 수 있습니다. 가입한 뒤 마이페이지에서도 고칠 수 있습니다.</small></div>' +
      '<div class="f"><label>이름 <i>*</i></label><input name="name" autocomplete="name" maxlength="20"></div>' +
      '<div class="row2"><div class="f"><label>동 <i>*</i></label><input name="dong" inputmode="numeric" placeholder="예: 101" maxlength="6"></div><div class="f"><label>호 <i>*</i></label><input name="ho" inputmode="numeric" placeholder="예: 1203" maxlength="6"></div></div>' +
      '<div class="f"><label>연락처 <i>*</i></label><input name="phone" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000" maxlength="13"></div>' +
      '<div class="f"><label>생년월일' + (SENIOR() ? '' : ' <span style="font-weight:400;color:var(--ink3)">(선택)</span>') + '</label><input name="birth" inputmode="numeric" placeholder="예: 19800101" maxlength="8">' + (SENIOR() ? '<small>경로 할인 이용권을 신청하실 분은 적어 주십시오.</small>' : '') + '</div></div>' +
      '<div class="box" id="jfam" hidden><h2>세대원 정보 <span style="font-weight:400;font-size:14px;color:var(--ink3)">(선택)</span></h2><p class="note" style="margin-bottom:12px">함께 사는 세대원을 적어 두면 이용권을 신청할 때 이용자를 바로 고를 수 있습니다. 최대 8명까지 적을 수 있고, 적지 않아도 됩니다.</p><div id="jfamrows"></div>' +
      '<button class="btn sm" type="button" id="jfamadd">＋ 세대원 추가</button>' +
      '<label class="agree" id="jfamokw" style="margin-top:14px" hidden><input type="checkbox" id="jfamok"><span>세대원 본인에게 알리고 동의를 받았습니다. 만 14세 미만 자녀는 보호자로서 동의합니다. <b>(필수)</b></span></label></div>' +
      '<div class="box"><h2>약관 동의</h2><label class="agree"><input type="checkbox" name="all"><span><b>전체 동의</b></span></label>' +
      '<label class="agree"><input type="checkbox" name="a1"><span>이용약관에 동의합니다. <b>(필수)</b></span></label>' +
      '<label class="agree"><input type="checkbox" name="a2"><span>회원 관리와 이용권 신청 확인을 위해 아이디, 이름, 세대 구분, 동·호수, 연락처, 생년월일을 수집·이용하는 데 동의합니다. 회원 정보는 탈퇴하면 바로 삭제합니다. (생년월일은 선택) 동의하지 않으면 가입과 신청을 할 수 없습니다. <a href="privacy.html" target="_blank" style="text-decoration:underline">처리방침 보기</a> <b>(필수)</b></span></label>' +
      '<p id="err" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn dark full" type="submit">가입하기</button></div>' +
      '<p style="text-align:center;color:var(--ink2);font-size:14.5px">이미 회원이신가요? <a href="login.html?next=' + encodeURIComponent(next) + '" style="font-weight:700;text-decoration:underline">로그인</a></p></form></div>';
    var f = $('jf');
    f.phone.oninput = function () { f.phone.value = fmtPhone(f.phone.value); };
    f.all.onchange = function () { f.a1.checked = f.a2.checked = f.all.checked; };
    /* 세대주를 고르면 세대원을 같이 적을 수 있다 (마이페이지의 세대원 정보와 같은 칸) */
    var RELS = ['배우자', '자녀', '부모', '형제자매', '기타'], fam = [];
    var famRead = function () { fam = [].map.call($('jfamrows').querySelectorAll('.famrow'), function (r) { var g = function (k) { return r.querySelector('[data-k="' + k + '"]').value.trim(); }; return { name: g('name'), rel: g('rel'), birth: g('birth'), phone: g('phone') }; }); };
    var famDraw = function () {
      $('jfamrows').innerHTML = fam.map(function (m, k) {
        return '<div class="famrow"><div class="famh"><b>세대원 ' + (k + 1) + '</b><button class="del" type="button" data-fd="' + k + '">삭제</button></div>' +
          '<div class="row2"><div class="f"><label>이름 <i>*</i></label><input data-k="name" value="' + esc(m.name) + '" maxlength="20"></div><div class="f"><label>관계 <i>*</i></label><select data-k="rel"><option value="">고르기</option>' + RELS.map(function (r) { return '<option' + (r === m.rel ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></div></div>' +
          '<div class="row2"><div class="f"><label>생년월일</label><input data-k="birth" inputmode="numeric" value="' + esc(m.birth) + '" placeholder="예: 19800101" maxlength="8"></div><div class="f"><label>연락처</label><input data-k="phone" inputmode="tel" value="' + esc(m.phone) + '" placeholder="010-0000-0000" maxlength="13"></div></div></div>';
      }).join('');
      $('jfamrows').querySelectorAll('[data-k="phone"]').forEach(function (i) { i.oninput = function () { i.value = fmtPhone(i.value); }; });
      $('jfamrows').querySelectorAll('[data-fd]').forEach(function (b) { b.onclick = function () { famRead(); fam.splice(+b.dataset.fd, 1); famDraw(); }; });
      $('jfamadd').hidden = fam.length >= 8; $('jfamokw').hidden = !fam.length;
    };
    $('jfamadd').onclick = function () { famRead(); fam.push({ name: '', rel: '', birth: '', phone: '' }); famDraw(); var rs = $('jfamrows').querySelectorAll('[data-k="name"]'); rs[rs.length - 1].focus(); };
    [].forEach.call(f.querySelectorAll('[name=role]'), function (r) { r.onchange = function () { $('jfam').hidden = f.role.value !== 'head'; }; });
    f.id.onblur = function () {
      var id = f.id.value.trim().toLowerCase(); f.id.value = id; if (!id) { $('idmsg').textContent = ''; return; }
      if (!/^[a-z0-9_]{4,20}$/.test(id)) { $('idmsg').textContent = '영문 소문자·숫자 4~20자로 정해 주십시오.'; $('idmsg').className = 'err'; return; }
      CP.idTaken(id).then(function (t) { $('idmsg').textContent = t ? '이미 사용 중인 아이디입니다.' : '사용할 수 있는 아이디입니다.'; $('idmsg').className = t ? 'err' : ''; });
    };
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = function (k) { return f[k].value.trim(); }, err = '';
      if (!/^[a-z0-9_]{4,20}$/.test(v('id').toLowerCase())) err = '아이디는 영문 소문자·숫자 4~20자로 정해 주십시오.';
      else if (f.pw.value.length < 8) err = '비밀번호는 8자 이상으로 정해 주십시오.';
      else if (f.pw.value !== f.pw2.value) err = '비밀번호 확인이 맞지 않습니다.';
      else if (!f.role.value) err = '세대주인지 세대원인지 골라 주십시오.';
      else if (!v('name')) err = '이름을 적어 주십시오.';
      else if (!v('dong') || !v('ho')) err = '동과 호수를 적어 주십시오.';
      else if (v('phone').replace(/\D/g, '').length < 10) err = '연락처를 정확히 적어 주십시오.';
      else if (v('birth') && !/^(19|20)\d{6}$/.test(v('birth'))) err = '생년월일은 숫자 8자리로 적어 주십시오. (예: 19800101)';
      var head = f.role.value === 'head'; famRead(); var list = head ? fam : [];
      if (!err) list.forEach(function (m, k) {
        if (err) return; var n = (k + 1) + '번째 세대원의 ';
        if (!m.name) err = n + '이름을 적어 주십시오. (적지 않으려면 그 칸을 삭제해 주십시오.)'; else if (!m.rel) err = n + '관계를 골라 주십시오.';
        else if (m.birth && !/^(19|20)\d{6}$/.test(m.birth)) err = n + '생년월일은 숫자 8자리로 적어 주십시오. (예: 19800101)';
        else if (m.phone && m.phone.replace(/\D/g, '').length < 10) err = n + '연락처를 정확히 적어 주십시오.';
      });
      if (!err && list.length && !$('jfamok').checked) err = '세대원 본인의 동의를 받았는지 체크해 주십시오.';
      if (!err && (!f.a1.checked || !f.a2.checked)) err = '필수 약관에 모두 동의해 주십시오.';
      $('err').textContent = err; if (err) return;
      CP.signup({ agree: true, id: v('id'), password: f.pw.value, role: f.role.value, name: v('name'), dong: v('dong'), ho: v('ho'), phone: v('phone'), birth: v('birth'), family: list, familyAgree: !!(list.length && $('jfamok').checked) })
        .then(function (u) { location.href = u && u.role === 'head' && !list.length && next === 'index.html' ? 'mypage.html?tab=family' : next; }).catch(function (e2) { $('err').textContent = e2.message; });
    };
  };

  /* ---------- 해지신청서 (해지 신청 화면과 첫 화면의 해지신청서 창이 같이 쓴다) ---------- */
  /* 유지 의무 기간 안내: 단지 기본 설정에 유지 기간이 있을 때만 나온다 */
  function keepNote() {
    var K = Math.floor(+S.keepMonths) || 0, KB = Math.floor(+S.keepMonthsBig) || 0;
    return K ? '<p class="note" style="background:#fff7e0;border:1px solid #f0d58a;border-radius:10px;padding:12px 14px;color:#6b4e00;margin:0 0 14px">시설에 처음 가입하시면 가입일부터 <b>' + K + '개월</b>' + (KB > K ? '(같은 시설을 이용하는 가족이 4인 이상이면 <b>' + KB + '개월</b>)' : '') + ' 동안 유지 의무가 있습니다. <b>이 기간이 지나기 전에는 해지 신청이 불가능합니다.</b></p>' : '';
  }
  function cancelBody(host, pick) {
    CP.myApps().then(function (l) {
      var act = l.filter(function (a) { return a.status === '신청' || a.status === '확정'; }), sent = l.filter(function (a) { return a.status === '취소요청'; });
      var open = act.filter(function (a) { return !a.cancelFrom; });
      if (!open.some(function (a) { return a.no === pick; })) pick = '';
      var today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
      host.innerHTML = keepNote() +
        (sent.length ? '<div class="box" style="margin-bottom:14px"><h2 style="font-size:15px;margin-bottom:8px">접수된 해지 신청</h2>' + sent.map(function (a) { return '<p class="note" style="margin:4px 0">' + esc(a.itemName) + ' · 이용자 ' + esc(a.name) + ' · 신청번호 <span class="num">' + esc(a.no) + '</span></p>'; }).join('') + '</div>' : '') +
        (act.length ? '<form class="box" novalidate><div class="f"><label>해지할 이용권 <i>*</i></label><small style="display:block;color:var(--ink2);margin:-2px 0 8px">신청하신 내역 가운데 해지할 이용권을 골라 주십시오.</small>' + act.map(function (a) {
          return '<label class="agree" style="align-items:flex-start' + (a.cancelFrom ? ';opacity:.55' : '') + '"><input type="radio" name="no" value="' + esc(a.no) + '"' + (a.cancelFrom ? ' disabled' : '') + (a.no === pick ? ' checked' : '') + '><span><b>' + esc(a.itemName) + '</b><br><small>이용자 ' + esc(a.name) + ' · 신청일 ' + esc(String(a.createdAt).slice(0, 10)) + ' · 신청번호 <span class="num">' + esc(a.no) + '</span>' + (a.cancelFrom ? '<br><b>' + esc(a.cancelFrom) + '부터 해지 신청 가능</b>' : '') + '</small></span></label>';
        }).join('') + '</div>' +
          '<div class="f"><label>해지 희망일</label><input name="want" type="date" min="' + today + '"></div>' +
          '<div class="f"><label>해지 사유</label><textarea name="reason" maxlength="200" placeholder="해지 사유를 적어 주십시오."></textarea></div>' +
          '<label class="agree"><input type="checkbox" name="ok"><span>해지 신청 내용을 확인했으며, 관리자 확인 뒤 해지가 처리되는 것에 동의합니다. <b>(필수)</b></span></label>' +
          '<p class="xerr" role="alert" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn dark" type="submit"' + (open.length ? '' : ' disabled') + '>해지 신청하기</button></form>'
          : '<div class="empty">해지할 수 있는 이용권이 없습니다.<br><a class="btn dark sm" href="mypage.html" style="margin-top:14px">신청내역 보기</a></div>');
      var f = host.querySelector('form'); if (!f) return;
      f.onsubmit = function (e) {
        e.preventDefault();
        var no = (f.querySelector('input[name="no"]:checked') || {}).value, want = f.want.value, reason = f.reason.value.trim(), err = host.querySelector('.xerr');
        if (!no) return (err.textContent = '해지할 이용권을 선택해 주십시오.');
        if (!want) return (err.textContent = '해지 희망일을 선택해 주십시오.');
        if (!reason) return (err.textContent = '해지 사유를 적어 주십시오.');
        if (!f.ok.checked) return (err.textContent = '확인 사항에 동의해 주십시오.');
        err.textContent = '';
        CP.requestCancel(no, want, reason).then(function () { toast('해지 신청을 접수했습니다.'); setTimeout(function () { location.href = 'mypage.html'; }, 900); }).catch(function (e2) { err.textContent = e2.message; });
      };
    });
  }
  P.cancel = function (el) {
    if (!ME) return needLogin();
    shell('');
    el.innerHTML = '<div class="wrap"><div class="form-wrap" style="max-width:640px"><div class="page-h" style="padding-top:0"><h1>해지 신청</h1><p><b>' + esc(ME.name) + '</b>님 · ' + esc(ME.dong) + '동 ' + esc(ME.ho) + '호</p></div><div id="cf"></div></div></div>';
    cancelBody($('cf'), new URLSearchParams(location.search).get('no') || '');
  };
  /* 첫 화면 바로가기의 해지신청서: 화면을 옮기지 않고 창으로 띄운다 */
  function cancelModal() {
    var m = document.createElement('div'); m.className = 'cmodal';
    m.innerHTML = '<div class="cbox xbox" role="dialog" aria-modal="true" aria-label="해지신청서"><h2>해지신청서</h2>' + (ME ? '<p class="cnote"><b>' + esc(ME.name) + '</b>님 · ' + esc(ME.dong) + '동 ' + esc(ME.ho) + '호</p><div class="xhost"></div>' : keepNote() + '<p class="cnote">해지 신청은 <b>로그인한 뒤</b> 신청하신 이용권을 골라 작성합니다.</p>') +
      '<div class="crow" style="margin-top:12px"><button class="btn" type="button" data-x>닫기</button>' + (ME ? '' : '<a class="btn dark" href="login.html?next=cancel.html" style="display:flex;align-items:center;justify-content:center">로그인하기</a>') + '</div></div>';
    document.body.appendChild(m);
    m.onclick = function (e) { if (e.target === m || e.target.hasAttribute('data-x')) m.remove(); };
    if (ME) cancelBody(m.querySelector('.xhost'), '');
  }

  /* ---------- 이용 안내 창: 모든 단지 첫 화면에서 한 번 띄운다 ('오늘 하루 보지 않기'를 누르면 그날은 안 뜬다) ---------- */
  function guidePopup() {
    var day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), KEY = 'cp_guide_hide';
    try { if (localStorage.getItem(KEY) === day) return; } catch (e) {}
    var K = Math.floor(+S.keepMonths) || 0, KB = Math.floor(+S.keepMonthsBig) || 0;
    var m = document.createElement('div'); m.className = 'cmodal';
    m.innerHTML = '<div class="cbox gbox" role="dialog" aria-modal="true" aria-label="이용 안내"><h2>이용 안내</h2><p class="cnote" style="margin-bottom:10px"><b>' + esc(S.name) + '</b> 커뮤니티 시설 이용권 신청 안내입니다.</p>' +
      '<ol class="gsteps"><li><b>회원가입</b> 이름, 동·호수, 연락처로 한 번만 가입합니다.</li><li><b>이용권 신청</b> 이용할 시설을 골라 신청합니다.</li><li><b>관리자 확인</b> 확인이 끝나면 신청 상태가 "확정"으로 바뀝니다.</li><li><b>시설 이용</b> 첫 방문 때 출입 등록 후 이용합니다.</li></ol>' +
      '<ul class="gnotes"><li>이용 요금은 <b>매월 관리비에 합산되어 청구</b>됩니다. 이 사이트에서는 결제하지 않습니다.</li>' +
      (K ? '<li>처음 가입하시면 <b>' + K + '개월</b>' + (KB > K ? '(가족 4인 이상은 <b>' + KB + '개월</b>)' : '') + ' 유지 의무가 있어, 그 전에는 해지 신청이 불가능합니다.</li>' : '') +
      '<li>해지는 첫 화면의 <b>해지신청서</b>에서 신청합니다.</li></ul>' +
      '<div class="crow"><button class="btn" type="button" data-day>오늘 하루 보지 않기</button><button class="btn dark" type="button" data-x>확인</button></div></div>';
    document.body.appendChild(m);
    m.onclick = function (e) {
      if (e.target.hasAttribute('data-day')) { try { localStorage.setItem(KEY, day); } catch (e2) {} m.remove(); }
      else if (e.target === m || e.target.hasAttribute('data-x')) m.remove();
    };
  }

  /* ---------- 마이페이지: 신청내역 + 내 정보 ---------- */
  P.mypage = function (el) {
    if (!ME) return needLogin('mypage.html');
    shell('');
    var ST = { '신청': 's1', '확정': 's2', '취소요청': 's3', '취소': 's4' };
    el.innerHTML = '<div class="wrap"><div class="form-wrap" style="max-width:760px"><div class="page-h" style="padding-top:0"><h1>마이페이지</h1><p><b>' + esc(ME.name) + '</b>님 · ' + esc(ME.dong) + '동 ' + esc(ME.ho) + '호</p></div>' +
      '<div class="tabs"><button class="tab on" data-t="o">신청내역</button><button class="tab" data-t="i">내 정보</button></div><div id="mp" style="padding-top:14px"></div></div></div>';
    function orders() {
      Promise.all([CP.myApps(), CP.myConsults().catch(function () { return []; })]).then(function (rr) {
        var l = rr[0], cs = rr[1];
        var csHtml = cs.length ? '<h3 style="font-size:15.5px;margin:22px 0 10px">상담·체험 신청</h3>' + cs.map(function (x) { return '<div class="ord"><div><small class="num">' + esc(x.at) + '</small><h3>' + esc(x.kindName) + '</h3><small>신청자 ' + esc(x.name) + ' · ' + (x.status === '연락완료' ? '담당 선생님이 연락을 드렸습니다.' : '담당 선생님 배정 후 연락드립니다.') + '</small></div><span class="st ' + (x.status === '연락완료' ? 's2' : 's1') + '">' + (x.status === '연락완료' ? '연락 완료' : '접수') + '</span></div>'; }).join('') : '';
        var any = l.some(function (a) { return a.status === '신청' || a.status === '확정'; });
        $('mp').innerHTML = l.length ? (any ? '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 12px"><small style="color:var(--ink2)">해지하실 이용권은 해지 신청에서 골라 주십시오.</small><a class="btn sm" id="gocancel" href="cancel.html" style="flex:none">해지 신청</a></div>' : '') + l.map(function (a) {
          var can = a.status === '신청' || a.status === '확정';
          return '<div class="ord"><div><small class="num">' + esc(a.createdAt) + ' · 신청번호 ' + esc(a.no) + '</small><h3>' + esc(a.itemName) + '</h3><small>이용자 ' + esc(a.name) + ' · ' + esc(a.period || '') + ' · ' + a.qty + '장 · <span class="num">' + won(a.amount) + '</span></small></div><span class="st ' + ST[a.status] + '">' + esc(a.status) + '</span>' +
            (can && a.cancelFrom ? '<div class="a"><small class="num" style="color:var(--sub,#6b7280)">해지 신청은 ' + esc(a.cancelFrom) + '부터</small></div>' : '') + '</div>';
        }).join('') : '<div class="empty">아직 신청한 이용권이 없습니다.<br><a class="btn dark sm" href="list.html" style="margin-top:14px">이용권 보러 가기</a></div>';
        $('mp').innerHTML += csHtml;
      });
    }
    function info() {
      var u = CP.user();
      $('mp').innerHTML = '<form class="box" id="uf" novalidate>' + (u.mustChange ? '<p class="note" style="background:#fff7e0;border:1px solid #f0d58a;border-radius:10px;padding:12px 14px;color:#6b4e00;margin:0 0 14px"><b>임시 비밀번호로 로그인했습니다.</b> 아래 "새 비밀번호"에 앞으로 쓸 비밀번호를 적고 저장해 주십시오. 임시 비밀번호는 발급 후 24시간까지만 쓸 수 있습니다.</p>' : '') + '<div class="f"><label>아이디</label><input value="' + esc(u.id) + '" disabled style="background:var(--soft)"></div>' + '<div class="f"><label>세대 구분 <i>*</i></label><div class="seg"><label><input type="radio" name="role" value="head"' + (u.role === 'head' ? ' checked' : '') + '><span>세대주</span></label><label><input type="radio" name="role" value="member"' + (u.role === 'member' ? ' checked' : '') + '><span>세대원</span></label></div><small>' + (u.role === 'head' && (u.family || []).length ? '세대원으로 바꾸면 적어 둔 세대원 정보는 삭제됩니다.' : u.role ? '' : '세대주인지 세대원인지 골라 주십시오.') + '</small></div><div class="f"><label>이름</label><input name="name" value="' + esc(u.name) + '" maxlength="20"></div>' +
        '<div class="row2"><div class="f"><label>동</label><input name="dong" value="' + esc(u.dong) + '" maxlength="6"></div><div class="f"><label>호</label><input name="ho" value="' + esc(u.ho) + '" maxlength="6"></div></div>' +
        '<div class="f"><label>연락처</label><input name="phone" value="' + esc(u.phone) + '" maxlength="13"></div><div class="f"><label>생년월일</label><input name="birth" value="' + esc(u.birth || '') + '" maxlength="8"></div>' +
        '<div class="f"><label>새 비밀번호</label><input name="pw" type="password" autocomplete="new-password" placeholder="' + (u.mustChange ? '새 비밀번호 (8자 이상)' : '바꿀 때만 입력 (8자 이상)') + '"></div>' +
        (u.mustChange ? '' : '<div class="f"><label>지금 비밀번호</label><input name="cur" type="password" autocomplete="current-password" placeholder="비밀번호를 바꿀 때만 입력"></div>') +
        '<p id="err" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn dark full" type="submit">내 정보 저장</button></form>' +
        (u.role === 'head' ? '<div class="box" id="fam"><h2>세대원 정보</h2><p class="note" style="margin-bottom:12px">함께 사는 세대원을 적어 두면 이용권을 신청할 때 이용자를 바로 고를 수 있습니다. 최대 8명까지 적을 수 있고, 적지 않아도 됩니다.</p><div id="famrows"></div>' +
          '<button class="btn sm" type="button" id="famadd">＋ 세대원 추가</button>' +
          '<label class="agree" style="margin-top:14px"><input type="checkbox" id="famok"><span>세대원 본인에게 알리고 동의를 받았습니다. 만 14세 미만 자녀는 보호자로서 동의합니다. <b>(필수)</b></span></label>' +
          '<p id="famerr" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn dark full" type="button" id="famsave">세대원 정보 저장</button></div>' : '') +
        '<div class="box wd"><h2>회원 탈퇴</h2><p class="note">탈퇴하면 회원 정보가 바로 삭제되고 되돌릴 수 없습니다. 이미 접수된 이용권 신청 내역은 관리비 정산을 위해 관리자에게 남습니다. 이용 중인 이용권이 있으면 먼저 취소를 요청해 주십시오.</p>' +
        '<div class="f"><label>비밀번호 확인</label><input id="wdpw" type="password" autocomplete="current-password"></div><p id="wderr" style="color:var(--warn);font-size:14px;min-height:20px"></p><button class="btn full" id="wdbtn" type="button">탈퇴하기</button></div>';
      var f = $('uf'); f.phone.oninput = function () { f.phone.value = fmtPhone(f.phone.value); };
      if ($('fam')) {
        var RELS = ['배우자', '자녀', '부모', '형제자매', '기타'], fam = (u.family || []).map(function (m) { return { name: m.name, rel: m.rel, birth: m.birth || '', phone: m.phone || '' }; });
        var read = function () { fam = [].map.call($('famrows').querySelectorAll('.famrow'), function (r) { var g = function (k) { return r.querySelector('[data-k="' + k + '"]').value.trim(); }; return { name: g('name'), rel: g('rel'), birth: g('birth'), phone: g('phone') }; }); };
        var draw = function () {
          $('famrows').innerHTML = fam.length ? fam.map(function (m, k) {
            return '<div class="famrow"><div class="famh"><b>세대원 ' + (k + 1) + '</b><button class="del" type="button" data-fd="' + k + '">삭제</button></div>' +
              '<div class="row2"><div class="f"><label>이름 <i>*</i></label><input data-k="name" value="' + esc(m.name) + '" maxlength="20"></div><div class="f"><label>관계 <i>*</i></label><select data-k="rel"><option value="">고르기</option>' + RELS.map(function (r) { return '<option' + (r === m.rel ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></div></div>' +
              '<div class="row2"><div class="f"><label>생년월일</label><input data-k="birth" inputmode="numeric" value="' + esc(m.birth) + '" placeholder="예: 19800101" maxlength="8"></div><div class="f"><label>연락처</label><input data-k="phone" inputmode="tel" value="' + esc(m.phone) + '" placeholder="010-0000-0000" maxlength="13"></div></div></div>';
          }).join('') : '<div class="empty" style="margin:0 0 12px;padding:22px 12px">아직 적어 둔 세대원이 없습니다.</div>';
          $('famrows').querySelectorAll('[data-k="phone"]').forEach(function (i) { i.oninput = function () { i.value = fmtPhone(i.value); }; });
          $('famrows').querySelectorAll('[data-fd]').forEach(function (b) { b.onclick = function () { read(); fam.splice(+b.dataset.fd, 1); draw(); }; });
          $('famadd').hidden = fam.length >= 8;
        };
        $('famadd').onclick = function () { read(); fam.push({ name: '', rel: '', birth: '', phone: '' }); draw(); var rs = $('famrows').querySelectorAll('[data-k="name"]'); rs[rs.length - 1].focus(); };
        $('famsave').onclick = function () {
          read(); var err = '';
          fam.forEach(function (m, k) {
            if (err) return; var n = (k + 1) + '번째 세대원의 ';
            if (!m.name) err = n + '이름을 적어 주십시오.'; else if (!m.rel) err = n + '관계를 골라 주십시오.';
            else if (m.birth && !/^(19|20)\d{6}$/.test(m.birth)) err = n + '생년월일은 숫자 8자리로 적어 주십시오. (예: 19800101)';
            else if (m.phone && m.phone.replace(/\D/g, '').length < 10) err = n + '연락처를 정확히 적어 주십시오.';
          });
          if (!err && fam.length && !$('famok').checked) err = '세대원 본인의 동의를 받았는지 체크해 주십시오.';
          $('famerr').textContent = err; if (err) return;
          CP.saveFamily(fam, $('famok').checked).then(function () { toast(fam.length ? '세대원 ' + fam.length + '명을 저장했습니다.' : '세대원 정보를 비웠습니다.'); u = CP.user(); }).catch(function (e2) { $('famerr').textContent = e2.message; });
        };
        draw();
      }
      $('wdbtn').onclick = function () {
        var b = this; if (!$('wdpw').value) { $('wderr').textContent = '비밀번호를 입력해 주십시오.'; return; }
        if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = '한 번 더 누르면 탈퇴합니다'; setTimeout(function () { delete b.dataset.arm; b.textContent = '탈퇴하기'; }, 4000); return; }
        CP.withdraw($('wdpw').value).then(function () { try { sessionStorage.removeItem('cp_last'); } catch (e3) {} location.href = 'index.html'; }).catch(function (e2) { $('wderr').textContent = e2.message; });
      };
      f.onsubmit = function (e) {
        e.preventDefault(); var v = function (k) { return f[k].value.trim(); };
        if (!v('name') || !v('dong') || !v('ho') || v('phone').replace(/\D/g, '').length < 10) { $('err').textContent = '이름, 동·호수, 연락처를 정확히 적어 주십시오.'; return; }
        if (!f.role.value) { $('err').textContent = '세대주인지 세대원인지 골라 주십시오.'; return; }
        var was = u.role || '';
        if (f.pw.value && f.cur && !f.cur.value) { $('err').textContent = '비밀번호를 바꾸려면 지금 비밀번호도 적어 주십시오.'; return; }
        CP.updateMe({ role: f.role.value, name: v('name'), dong: v('dong'), ho: v('ho'), phone: v('phone'), birth: v('birth'), password: f.pw.value, current: f.cur ? f.cur.value : '' })
          .then(function (nu) { toast('내 정보를 저장했습니다.'); $('err').textContent = ''; f.pw.value = ''; if (f.cur) f.cur.value = ''; if ((u.mustChange && !(nu && nu.mustChange)) || (nu && (nu.role || '') !== was)) info(); }).catch(function (e2) { $('err').textContent = e2.message; });
      };
    }
    el.querySelectorAll('.tab').forEach(function (b) { b.onclick = function () { el.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('on', t === b); }); (b.dataset.t === 'o' ? orders : info)(); }; });
    if (ME.mustChange || q('tab') === 'family') { el.querySelector('.tab[data-t="i"]').click(); if (q('tab') === 'family' && $('fam')) setTimeout(function () { $('fam').scrollIntoView({ block: 'start' }); }, 50); } else
    orders();
  };

  var run = function () { var el = document.getElementById('app'), p = document.body.dataset.page; if (P[p]) P[p](el); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
});
