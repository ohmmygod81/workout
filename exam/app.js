/* 전기기사 핵심기출 통합 앱 — 모바일(아이폰 15 프로) SPA
   subjects.json + data/{id}.json 만 늘리면 과목이 자동으로 추가된다. */
(function () {
  'use strict';

  var MARK = ['①', '②', '③', '④'];
  var LSKEY = 'exam.v1';
  var root = document.getElementById('books');
  var subjbar = document.getElementById('subjbar');
  var chipsEl = document.getElementById('chips');
  var tocEl = document.getElementById('toc');
  var tocSum = document.getElementById('tocsum');
  var leadEl = document.getElementById('lead');
  var cntEl = document.getElementById('hcnt');

  var SUBJ = [];
  var DATA = {};
  var S = { sid: null, part: {}, ans: {}, y: {}, no: {} };
  var ready = false;
  var saveT = 0;

  /* ── 저장 ── */
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(LSKEY) || '{}');
      if (o && typeof o === 'object') {
        S.sid = o.sid || null;
        S.part = o.part || {};
        S.ans = o.ans || {};
        S.y = o.y || {};
        S.no = o.no || {};
      }
    } catch (e) { /* 저장값이 깨졌으면 기본 상태로 시작 */ }
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) { }
    }, 250);
  }

  /* ── 도우미 ── */
  function pad3(n) { return ('00' + n).slice(-3); }
  function plain(s) { return String(s).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' '); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fetchJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }

  function chsClass(q) {
    var big = false, max = 0;
    q.ch.forEach(function (c) {
      if (/frac|mat|<br|box/.test(c)) big = true;
      max = Math.max(max, plain(c).length);
    });
    if (big) return 'chs';
    if (max <= 10) return 'chs c2';
    if (q.c2 && max <= 26) return 'chs c2';
    return 'chs';
  }

  function stepHTML(i, st) {
    var h = ['<div class="step"><div class="sno">STEP ' + i + '</div><h4>' + st[0] + '</h4>'];
    (st[1] || []).forEach(function (p) {
      var k = p[0], v = p[1];
      if (k === 'eq') h.push('<div class="eq">' + v + '</div>');
      else if (k === 'bul') h.push('<div class="bul">' + v + '</div>');
      else if (k === 'html') h.push('<div class="x">' + v + '</div>');
      else h.push('<p>' + v + '</p>');
    });
    h.push('</div>');
    return h.join('');
  }

  function qHTML(sid, q) {
    var n = pad3(q.no);
    var h = [];
    h.push('<article class="q" id="' + sid + '-q' + n + '" data-no="' + q.no + '" data-ans="' + q.ans + '">');
    h.push('<div class="qhead"><span class="pnum"><span class="z">' + n.slice(0, 2) +
      '</span><span class="r">' + n.slice(2) + '</span></span>' +
      (q.tag ? '<span class="qtag">' + q.tag + '</span>' : '') + '</div>');
    h.push('<div class="qtext">' + q.qtext + '</div>');
    if (q.fig) {
      var dim = (q.dw && q.dh) ? ' width="' + q.dw + '" height="' + q.dh + '"' : '';
      h.push('<figure class="figwrap" style="--w:' + q.w + '%"><img src="' + q.fig + '" alt="' + n +
        '번 문제 도표"' + dim + ' loading="lazy" decoding="async">' +
        (q.cap ? '<figcaption class="figcap">' + q.cap + '</figcaption>' : '') + '</figure>');
    }
    h.push('<div class="' + chsClass(q) + '" role="group" aria-label="보기">');
    q.ch.forEach(function (c, i) {
      h.push('<button type="button" class="ch" data-i="' + (i + 1) + '" aria-pressed="false">' +
        '<span class="no">' + MARK[i] + '</span><span class="tx">' + c + '</span></button>');
    });
    h.push('</div>');
    h.push('<div class="vd" aria-live="polite"><span class="y">정답입니다 ✓</span>' +
      '<span class="n">다시 확인해 보세요 ✕</span><span class="hint">아래 <b>해설 보기</b>에서 풀이를 확인하세요</span></div>');
    h.push('<details class="sol"><summary><span class="lbl-o">해설 보기</span><span class="lbl-c">해설 접기</span></summary><div class="solbody">');
    h.push('<div class="ansbar"><span class="al">정답</span><span class="an">' + MARK[q.ans - 1] +
      '</span><span class="av">' + (q.ansval || '') + '</span></div>');
    (q.steps || []).forEach(function (st, i) { h.push(stepHTML(i + 1, st)); });
    if (q.point) h.push('<div class="point"><span class="pl">POINT</span>' + q.point + '</div>');
    if (q.note) h.push('<div class="note">' + q.note + '</div>');
    h.push('<a class="vlink" href="' + q.video + '" target="_blank" rel="noopener">' +
      '<span class="pl">▶</span><span class="vt">소현쌤 영상 풀이 바로 보기</span>' +
      '<span class="tm">' + q.vt + '</span></a>');
    h.push('</div></details></article>');
    return h.join('');
  }

  function bookHTML(s) {
    var parts = s.parts.map(function (p) {
      var qs = DATA[s.id].filter(function (q) { return q.part === p.k; });
      return '<section class="part" id="' + s.id + '-p' + p.k + '" data-k="' + p.k + '">' +
        '<div class="parthead"><span class="pk">PART ' + p.k + '</span><span class="pt">' + p.title + '</span>' +
        '<span class="pr">' + pad3(p.frm) + '–' + pad3(p.to) + ' · ' + p.count + '문제</span></div>' +
        (p.sub ? '<div class="psub">' + p.sub + '</div>' : '') +
        qs.map(function (q) { return qHTML(s.id, q); }).join('') + '</section>';
    }).join('');
    return '<div class="book" data-sid="' + s.id + '" data-count="' + s.count + '" data-figs="' + s.figs + '">' + parts + '</div>';
  }

  /* ── 과목 탭 · PART 칩 · 목차 ── */
  function buildSubjbar() {
    subjbar.innerHTML = SUBJ.map(function (s) {
      return '<button type="button" class="sb" data-sid="' + s.id + '">' + esc(s.name) +
        '<span class="n">' + s.count + '</span></button>';
    }).join('');
  }

  function subjectOf(sid) {
    for (var i = 0; i < SUBJ.length; i++) if (SUBJ[i].id === sid) return SUBJ[i];
    return null;
  }

  function activePart(sid) {
    var p = S.part[sid];
    return (p === undefined || p === null) ? 'all' : p;
  }

  function buildChips(s) {
    var cur = activePart(s.id);
    var h = ['<span class="chiplbl">PART</span>', '<a href="#" data-k="all"' + (cur === 'all' ? ' class="on"' : '') + '>전체</a>'];
    s.parts.forEach(function (p) {
      h.push('<a href="#" data-k="' + p.k + '"' + (cur === p.k ? ' class="on"' : '') + '>' + p.k + '</a>');
    });
    chipsEl.innerHTML = h.join('');
  }

  function buildTOC(s) {
    tocSum.innerHTML = '<span>목차 · PART 1–' + s.parts.length + '</span><span class="tocnote">탭하면 그 파트만 보기</span>';
    var cur = activePart(s.id);
    tocEl.innerHTML = s.parts.map(function (p) {
      return '<a href="#" class="tocrow' + (cur === p.k ? ' on' : '') + '" data-k="' + p.k + '">' +
        '<span class="tk">PART ' + p.k + '</span><span class="tt">' + p.title + '</span>' +
        '<span class="tr">' + pad3(p.frm) + '–' + pad3(p.to) + '</span></a>';
    }).join('');
  }

  function buildLead(s) {
    leadEl.innerHTML = '<b>' + s.count + '문제</b> · 도표 ' + s.figs + '장 · PART 1–' + s.parts.length +
      ' · ' + esc(s.kick || '') + '<br>보기 ①~④를 탭하면 바로 채점되고, <b>해설 보기</b>를 누르면 풀이가 펼쳐집니다.';
  }

  /* ── 파트 필터 ── */
  function applyPart(sid, k, scroll) {
    S.part[sid] = k;
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return;
    var secs = book.querySelectorAll('.part');
    for (var i = 0; i < secs.length; i++) {
      secs[i].classList.toggle('hide', !(k === 'all' || +secs[i].dataset.k === k));
    }
    if (sid === S.sid) {
      var s = subjectOf(sid);
      buildChips(s);
      buildTOC(s);
      if (scroll) {
        var target = k === 'all' ? book.querySelector('.part') : book.querySelector('.part[data-k="' + k + '"]');
        if (target) target.scrollIntoView({ block: 'start' });
      }
    }
    save();
  }

  /* ── 채점 ── */
  function paint(qEl, i) {
    var ans = +qEl.dataset.ans;
    var btns = qEl.querySelectorAll('.ch');
    for (var b = 0; b < btns.length; b++) {
      var n = +btns[b].dataset.i;
      var sel = n === i;
      btns[b].classList.toggle('on', sel);
      btns[b].classList.toggle('right', sel && n === ans);
      btns[b].classList.toggle('wrong', sel && n !== ans);
      btns[b].setAttribute('aria-pressed', sel ? 'true' : 'false');
    }
    var vd = qEl.querySelector('.vd');
    if (i) {
      vd.classList.add('on');
      vd.classList.toggle('ok', i === ans);
      vd.classList.toggle('no', i !== ans);
    } else {
      vd.classList.remove('on', 'ok', 'no');
    }
  }

  function pick(btn) {
    var qEl = btn.closest('.q');
    var book = btn.closest('.book');
    if (!qEl || !book) return;
    var sid = book.dataset.sid, no = qEl.dataset.no, i = +btn.dataset.i;
    if (!S.ans[sid]) S.ans[sid] = {};
    S.ans[sid][no] = i;
    paint(qEl, i);
    save();
  }

  function paintAll(sid) {
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return;
    var map = S.ans[sid] || {};
    var qs = book.querySelectorAll('.q');
    for (var i = 0; i < qs.length; i++) {
      var v = map[qs[i].dataset.no];
      if (v) paint(qs[i], v);
    }
  }

  /* ── 과목 전환 ── */
  function ensureTab(btn) {
    // 5과목 탭바: 선택한 탭이 화면 밖에 있으면 가로로만 밀어 보이게 한다
    if (!btn) return;
    var r = btn.getBoundingClientRect(), br = subjbar.getBoundingClientRect();
    if (r.left < br.left + 6) subjbar.scrollLeft += r.left - br.left - 6;
    else if (r.right > br.right - 6) subjbar.scrollLeft += r.right - br.right + 6;
  }

  function showSubject(sid, scroll) {
    if (!subjectOf(sid)) sid = SUBJ[0].id;
    S.sid = sid;
    var books = root.querySelectorAll('.book');
    for (var i = 0; i < books.length; i++) books[i].classList.toggle('on', books[i].dataset.sid === sid);
    var btns = subjbar.querySelectorAll('.sb');
    var cur = null;
    for (var j = 0; j < btns.length; j++) {
      var on = btns[j].dataset.sid === sid;
      btns[j].classList.toggle('on', on);
      if (on) cur = btns[j];
    }
    ensureTab(cur);
    var s = subjectOf(sid);
    buildChips(s);
    buildTOC(s);
    buildLead(s);
    if (scroll) {
      var y = S.y[sid] || 0;
      window.scrollTo(0, y);
    }
    save();
  }

  /* ── 위치 기억 ── */
  function remember() {
    if (!ready || !S.sid) return;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    S.y[S.sid] = Math.round(y);
    var book = root.querySelector('.book[data-sid="' + S.sid + '"].on');
    if (book) {
      var qs = book.querySelectorAll('.q');
      var best = null, bestD = 1e9;
      for (var i = 0; i < qs.length; i++) {
        var d = Math.abs(qs[i].getBoundingClientRect().top - 210);
        if (d < bestD) { bestD = d; best = qs[i]; }
      }
      if (best) S.no[S.sid] = +best.dataset.no;
    }
    save();
  }

  /* ── 이벤트 ── */
  function bind() {
    subjbar.addEventListener('click', function (e) {
      var b = e.target.closest('.sb');
      if (!b || b.dataset.sid === S.sid) return;
      remember();
      showSubject(b.dataset.sid, true);
    });

    chipsEl.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      e.preventDefault();
      applyPart(S.sid, a.dataset.k === 'all' ? 'all' : +a.dataset.k, true);
      remember();
    });

    tocEl.addEventListener('click', function (e) {
      var a = e.target.closest('.tocrow');
      if (!a) return;
      e.preventDefault();
      var k = +a.dataset.k;
      var d = tocEl.closest('details');
      if (d) d.open = false;          // 먼저 접어 위쪽 높이를 확정한 뒤 스크롤한다
      applyPart(S.sid, k, false);
      requestAnimationFrame(function () {
        var t = root.querySelector('.book.on .part[data-k="' + k + '"]');
        if (t) t.scrollIntoView({ block: 'start' });
        setTimeout(remember, 350);
      });
    });

    root.addEventListener('click', function (e) {
      var b = e.target.closest('.ch');
      if (b) { pick(b); return; }
    });

    var st = 0;
    window.addEventListener('scroll', function () {
      if (st) return;
      st = setTimeout(function () { st = 0; remember(); }, 300);
    }, { passive: true });
    window.addEventListener('pagehide', function () { if (ready) { remember(); try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) { } } });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') remember(); });
  }

  /* ── 시작 ── */
  function fail(err) {
    root.innerHTML = '<div class="lderr"><b>문제 데이터를 불러오지 못했습니다.</b><br>' +
      '인터넷 연결을 확인한 뒤 새로 고쳐 주세요.<br><span style="color:#9a9a9a">' + esc(err && err.message || err) + '</span></div>';
    chipsEl.innerHTML = '';
    leadEl.textContent = '';
  }

  function init() {
    buildSubjbar();
    root.innerHTML = SUBJ.map(bookHTML).join('');
    cntEl.textContent = SUBJ.reduce(function (a, s) { return a + s.count; }, 0);
    bind();

    var sid = S.sid && subjectOf(S.sid) ? S.sid : SUBJ[0].id;
    // 첫 과목은 필터를 적용한 채로, 나머지 과목도 파트 필터만 적용해 둔다
    SUBJ.forEach(function (s) { if (s.id !== sid) applyPart(s.id, activePart(s.id), false); });
    showSubject(sid, false);
    applyPart(sid, activePart(sid), false);
    SUBJ.forEach(function (s) { paintAll(s.id); });
    ready = true;

    var y = S.y[sid] || 0;
    if (y > 0) {
      requestAnimationFrame(function () {
        window.scrollTo(0, y);
        setTimeout(function () { window.scrollTo(0, y); }, 120);
      });
    }
  }

  load();
  root.innerHTML = '<div class="loading">문제 데이터를 불러오는 중…</div>';
  fetchJSON('subjects.json')
    .then(function (meta) {
      SUBJ = meta.subjects || [];
      if (!SUBJ.length) throw new Error('과목 목록이 비어 있습니다');
      return Promise.all(SUBJ.map(function (s) {
        return fetchJSON(s.file).then(function (d) { DATA[s.id] = d.qs || []; });
      }));
    })
    .then(init)
    .catch(fail);
})();
