/* 저장 계층 — 회원·신청 정보는 서버(Cloudflare Worker + D1)에만 저장합니다.
   브라우저에는 로그인 쿠키(HttpOnly, 브라우저를 닫으면 사라짐)만 남고 개인정보는 남지 않습니다.
   화면 코드는 CP.ready 가 끝난 뒤 시작하고, user()·content()·counts() 는 그때 받아 둔 값을 돌려줍니다. */
(function () {
  var D = window.CP_DEFAULTS, saved = null, ME = null, COUNTS = {};
  // 예전 시안이 이 브라우저에 남긴 회원·신청 정보 지우기 (공용 PC에 남지 않도록)
  try { ['cp_content_v1', 'cp_apps_v1', 'cp_admin_pw_v1', 'cp_users_v1', 'cp_session_v1'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}

  function api(method, path, body) {
    return fetch('/api/' + path, { method: method, credentials: 'same-origin', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || '서버에 연결하지 못했습니다.'); e.status = r.status; throw e; } return j; }); },
        function () { throw new Error('인터넷 연결을 확인해 주십시오.'); });
  }
  function content() {
    var s = saved || {};
    return {
      site: Object.assign({}, D.site, s.site || {}),
      cats: D.cats,
      items: Array.isArray(s.items) ? s.items : D.items,
      notice: Array.isArray(s.notice) ? s.notice : D.notice,
      refund: Array.isArray(s.refund) ? s.refund : D.refund,
      // 예전 기본 답변(가족 이용권)을 그대로 저장해 둔 단지는 새 기본 답변으로 보여 줌 (직접 고친 문구는 그대로)
      faqs: Array.isArray(s.faqs) ? s.faqs.map(function (f) { return f && f.a === '이용권은 이용자 한 분당 한 장입니다. 한 아이디로 로그인한 뒤 신청서의 이용자 이름을 가족분 이름으로 바꿔 각각 신청해 주십시오.' ? { q: f.q, a: (D.faqs.filter(function (x) { return x.q === f.q; })[0] || f).a } : f; }) : D.faqs,
      // 첫 화면 카드뉴스 사진 (관리자 › 기본 설정). 없으면 기본 사진 한 장
      hero: s.hero && Array.isArray(s.hero.slides) && s.hero.slides.length ? { text: s.hero.text !== false, slides: s.hero.slides.slice() } : null,
      // 첫 화면 바로가기 버튼 (관리자 › 기본 설정에서 추가·삭제). 저장한 적이 없으면 시설 4곳 + 마이페이지 + 이용 안내
      quick: Array.isArray(s.quick) ? s.quick.filter(function (k) { return k && k.to !== 'cancel'; }) /* 해지 신청은 마이페이지에서만 */ : D.cats.map(function (c) { return { label: c.short, to: 'cat:' + c.id, art: c.id }; }).concat([{ label: '마이페이지', to: 'mypage', art: 'list' }, { label: '이용 안내', to: 'guide', art: 'sky' }])
    };
  }
  var keep = function (r) { ME = r.user || null; return ME; };

  window.CP = {
    STATUS: ['신청', '확정', '취소요청', '취소'],
    ready: api('GET', 'boot').then(function (r) { saved = r.content; ME = r.user; COUNTS = r.counts || {}; }, function () { /* 서버가 안 되면 기본 내용으로 보여 줌 */ }),
    api: api,
    content: content,
    counts: function () { return COUNTS; },

    /* ---------- 회원 ---------- */
    user: function () { return ME; },
    idTaken: function (id) { return api('GET', 'id-taken?id=' + encodeURIComponent(id)).then(function (r) { return r.taken; }); },
    signup: function (r) { return api('POST', 'signup', r).then(keep); },
    signin: function (id, pw) { return api('POST', 'signin', { id: id, password: pw }).then(keep); },
    signout: function () { return api('POST', 'signout', {}).then(function () { ME = null; return true; }, function () { return true; }); },
    updateMe: function (r) { return api('POST', 'me', r).then(keep); },
    saveFamily: function (list, agree) { return api('POST', 'family', { family: list, agree: !!agree }).then(keep); },
    withdraw: function (pw) { return api('POST', 'withdraw', { password: pw }).then(function () { ME = null; return true; }); },

    /* ---------- 신청 ---------- */
    apply: function (rec) { return api('POST', 'apply', rec); },
    myApps: function () { return api('GET', 'my-apps'); },
    consult: function (rec) { return api('POST', 'consult', rec); },
    myConsults: function () { return api('GET', 'my-consults'); },
    requestCancel: function (no, want, reason) { return api('POST', 'cancel', { no: no, want: want || '', reason: reason || '' }); },

    /* ---------- 관리자 (모든 확인은 서버에서) ---------- */
    adminCheck: function () { return api('GET', 'admin/me').then(function () { return true; }, function () { return false; }); },
    adminMe: function () { return api('GET', 'admin/me').then(function (r) { return r; }, function () { return null; }); },
    login: function (pw) { return api('POST', 'admin/login', { password: pw }); },
    logout: function () { return api('POST', 'admin/logout', {}); },
    setPassword: function (cur, next) { return api('POST', 'admin/password', { current: cur, next: next }); },
    heroImage: function (data) { return api('POST', 'admin/hero-image', { data: data }).then(function (r) { return r.id; }); },
    saveContent: function (c) { return api('POST', 'admin/content', { content: { site: c.site, items: c.items, notice: c.notice, refund: c.refund, faqs: c.faqs, quick: c.quick, hero: c.hero } }).then(function () { saved = c; return true; }); },
    apps: function () { return api('GET', 'admin/apps'); },
    users: function () { return api('GET', 'admin/users'); },
    logs: function () { return api('GET', 'admin/logs'); },
    reveal: function (kind, key) { return api('POST', 'admin/reveal', { kind: kind, key: key }); },
    exportRows: function (kind, keys, reason) { return api('POST', 'admin/export', { kind: kind, keys: keys, reason: reason }); },
    removeUser: function (id) { return api('POST', 'admin/remove-user', { id: id }); },
    resetUserPw: function (id) { return api('POST', 'admin/reset-user-pw', { id: id }); },
    setStatus: function (no, st) { return api('POST', 'admin/status', { no: no, status: st }); },
    remove: function (no) { return api('POST', 'admin/remove', { no: no }); },
    consults: function () { return api('GET', 'admin/consults'); },
    consultStatus: function (key, st) { return api('POST', 'admin/consult-status', { key: key, status: st }); },
    consultRemove: function (key) { return api('POST', 'admin/consult-remove', { key: key }); }
  };
})();
