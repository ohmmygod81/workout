/* ══════════ 📖 25년 개정판 『전기기사 필기 치트키 F』 이론 카드 ══════════
   하는 일
   · theory/index.json + theory/{과목}.json 을 받아, 앱이 그린 각 PART(.part[data-k])의
     머리(.parthead) 바로 아래에 '이론 카드'를 끼워 넣는다.
   · 문제·회독·오답·별표·메모·동기화(app.js)는 건드리지 않는다 — 화면에 카드만 더한다.
   · 카드는 접기/펼치기가 되고, 접힘 상태는 기기에만 저장한다(동기화 대상 아님).
   · 파일이 없거나 과목이 맞지 않으면 아무것도 하지 않는다(조용히 통과).

   exam(아이폰) → <script src="theory.js">  · 데이터 theory/*.json
   exam-ipad(아이패드) → <script src="../exam/theory.js"> · 데이터 ../exam/theory/*.json */
(function () {
  'use strict';

  /* ── 이 스크립트의 위치로 데이터 경로를 잡는다 ── */
  var BASE = 'theory/';
  try {
    var me = document.currentScript;
    if (me && me.src) BASE = me.src.replace(/theory\.js.*$/, '') + 'theory/';
  } catch (e) { }

  var LSKEY = 'exam.theory.v1';
  var OPEN = {};                       /* { 'circuit.1': 0 } — 닫힌 것만 기록 */
  try {
    var o = JSON.parse(localStorage.getItem(LSKEY) || '{}');
    if (o && typeof o === 'object' && o.closed) OPEN = o.closed;
  } catch (e) { }
  function saveOpen() {
    try { localStorage.setItem(LSKEY, JSON.stringify({ closed: OPEN })); } catch (e) { }
  }
  function isClosed(sid, k) { return OPEN[sid + '.' + k] === 1; }

  var DATA = {};                       /* sid → theory json */
  var META = null;                     /* index.json */
  var painted = {};                    /* 'sid.k' → 1 */

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fetchJSON(u) {
    return fetch(u, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(u + ' ' + r.status);
      return r.json();
    });
  }
  function pad2(n) { return ('0' + n).slice(-2); }

  /* ── 한 항목 렌더 ── */
  function itemHTML(it) {
    var h = ['<div class="ti">'];
    h.push('<div class="tih"><span class="tin">' + esc(it.n) + '</span>' +
      '<span class="tit">' + it.t + '</span>' +
      (it.s ? '<span class="tisub">' + it.s + '</span>' : '') + '</div>');
    if (it.d) h.push('<p class="tid">' + it.d + '</p>');
    if (it.b && it.b.length) {
      h.push('<ul class="tib">' + it.b.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>');
    }
    if (it.eq && it.eq.length) {
      h.push('<div class="tie">' + it.eq.map(function (x) {
        /* "라벨 | 공식" 형태면 라벨을 왼쪽에 세운다 */
        var p = String(x).split('|');
        if (p.length > 1) {
          return '<span class="f"><span class="lbl">' + p[0].trim() + '</span>' + p.slice(1).join('|').trim() + '</span>';
        }
        return '<span class="f">' + x + '</span>';
      }).join('') + '</div>');
    }
    if (it.tbl) {
      h.push('<div class="tht-wrap"><table class="thtbl"><thead><tr>' +
        it.tbl.head.map(function (c) { return '<th' + (/^l$/.test(c) ? ' class="l"' : '') + '>' +
          String(c).replace(/^l:/, '') + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
        it.tbl.rows.map(function (r) {
          return '<tr>' + r.map(function (c) {
            var l = /^l:/.test(c);
            return '<td' + (l ? ' class="l"' : '') + '>' + String(c).replace(/^l:/, '') + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>');
    }
    if (it.note) h.push('<p class="thonly-note">' + it.note + '</p>');
    h.push('</div>');
    return h.join('');
  }

  /* ── PART 하나의 이론 카드 ── */
  function cardHTML(sid, p) {
    var closed = isClosed(sid, p.k);
    var n = (p.items || []).length;
    var h = ['<div class="thc' + (p.only ? ' only' : '') + (closed ? ' closed' : '') +
      '" data-sid="' + sid + '" data-k="' + p.k + '"' +
      (p.pg ? ' data-pg="' + p.pg[0] + '–' + p.pg[1] + '"' : '') + '>'];
    h.push('<button type="button" class="thh" aria-expanded="' + (closed ? 'false' : 'true') + '">' +
      '<span class="thi" aria-hidden="true">📖</span>' +
      '<span class="tht">PART ' + pad2(p.k) + ' 이론</span>' +
      '<span class="thm">' + n + '항목' + (p.pg ? ' · 원본 p.' + p.pg[0] + '–' + p.pg[1] : '') + '</span>' +
      '<span class="tha" aria-hidden="true">⌄</span></button>');
    h.push('<div class="thb">');
    (p.items || []).forEach(function (it) { h.push(itemHTML(it)); });
    if (p.tail) {
      h.push('<div class="thx"><div class="thxh">' + p.tail.label + '</div>');
      (p.tail.items || []).forEach(function (it) { h.push(itemHTML(it)); });
      h.push('</div>');
    }
    if (p.note) h.push('<p class="thonly-note">' + p.note + '</p>');
    h.push('</div></div>');
    return h.join('');
  }

  /* ── 과목 책 맨 위 안내 바 ── */
  function barHTML(sid, t) {
    var parts = (t.parts || []).length;
    var items = (t.parts || []).reduce(function (a, p) {
      return a + (p.items || []).length + (p.tail && p.tail.items ? p.tail.items.length : 0);
    }, 0);
    return '<div class="thbar" data-sid="' + sid + '">' +
      '<span class="tbk">📖 25년 개정판 치트키 이론</span>' +
      '<span class="tbs">PART ' + parts + '개 · 이론 ' + items + '항목 · 이론 → 기출 문제 순서로 읽어요</span>' +
      '<button type="button" class="tbb" data-act="toggle">전체 접기</button></div>';
  }

  /* ── 주입 ── */
  function injectBook(book) {
    var sid = book.dataset.sid;
    var t = DATA[sid];
    if (!t) return false;
    var did = false;

    /* 안내 바 */
    if (!book.querySelector('.thbar')) {
      var bar = document.createElement('div');
      bar.innerHTML = barHTML(sid, t);
      var first = book.querySelector('.part, .wempty, .pagehead');
      var node = bar.firstChild;
      if (first && first.parentNode === book) book.insertBefore(node, first);
      else book.appendChild(node);
      did = true;
      /* 이론만 있는 과목은 안내 문구를 바꾼다 */
      if (!(book.querySelectorAll('.q').length)) {
        var tbs = node.querySelector('.tbs');
        if (tbs) tbs.textContent = '기출 문제 없이 이론만 담았어요 · PART ' +
          (t.parts || []).length + '개';
        node.querySelector('.tbk').textContent = '📖 25년 개정판 치트키 이론 (이론만)';
      }
    }

    (t.parts || []).forEach(function (p) {
      var key = sid + '.' + p.k;
      if (painted[key]) return;
      var sec = book.querySelector('.part[data-k="' + p.k + '"]');
      if (!sec) return;
      if (sec.querySelector('.thc')) { painted[key] = 1; return; }
      var wrap = document.createElement('div');
      wrap.innerHTML = cardHTML(sid, p);
      var head = sec.querySelector('.parthead');
      var sub = sec.querySelector('.psub');
      var after = sub ? sub : head;
      if (after && after.parentNode === sec) sec.insertBefore(wrap.firstChild, after.nextSibling);
      else sec.insertBefore(wrap.firstChild, sec.firstChild);
      painted[key] = 1;
      did = true;
    });
    return did;
  }

  function paintAll() {
    var books = document.querySelectorAll('#exam-root .book[data-sid]');
    var any = false;
    for (var i = 0; i < books.length; i++) {
      if (injectBook(books[i])) any = true;
    }
    if (any) decorate();
    return any;
  }

  /* 이론만 있는 과목(kec)의 표시 정리 — 과목 탭 숫자·PART 번호·진행 숫자를 숨긴다 */
  function decorate() {
    var books = document.querySelectorAll('#exam-root .book[data-sid]');
    for (var i = 0; i < books.length; i++) {
      var sid = books[i].dataset.sid;
      if (books[i].querySelectorAll('.q').length) continue;
      var btns = document.querySelectorAll('#exam-root .sb[data-sid="' + sid + '"] .n');
      for (var j = 0; j < btns.length; j++) btns[j].textContent = '이론';
      var pml = document.querySelectorAll('.pmlive[data-sid="' + sid + '"]');
      for (var k = 0; k < pml.length; k++) pml[k].textContent = '이론만';
      var prs = books[i].querySelectorAll('.parthead .pr');
      for (var m = 0; m < prs.length; m++) {
        if (prs[m].textContent.indexOf('이론') < 0) {
          prs[m].textContent = '이론 정리';
          prs[m].classList.add('thpr');
        }
      }
    }
    patchOnlyNav();
  }

  /* 이론만 과목일 때 목차·PART 숫자를 CSS로 숨긴다 */
  function patchOnlyNav() {
    var act = document.querySelector('#exam-root .sb.on');
    var sid = act ? act.dataset.sid : '';
    var book = sid ? document.querySelector('#exam-root .book[data-sid="' + sid + '"]') : null;
    var only = !!(book && DATA[sid] && !book.querySelectorAll('.q').length);
    var ids = ['snparts', 'toc', 'chips', 'chiprow'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (!el) continue;
      if (only) el.setAttribute('data-only', '1'); else el.removeAttribute('data-only');
    }
    /* 회독·필터·오답 도구는 문제가 있는 과목에서만 의미가 있다 */
    var hideSel = ['.rpanel', '#rbar', '#tools', '#sall', '#tnote'];
    for (var j = 0; j < hideSel.length; j++) {
      var h = document.querySelector('#exam-root ' + hideSel[j]);
      if (!h) continue;
      if (only) h.classList.add('tonly-off'); else h.classList.remove('tonly-off');
    }
  }

  /* ── 클릭 처리 ── */
  function onClick(e) {
    var root = document.getElementById('exam-root');
    if (!root || !root.contains(e.target)) return;

    var h = e.target.closest ? e.target.closest('.thh') : null;
    if (h) {
      var card = h.closest('.thc');
      if (!card) return;
      var sid = card.dataset.sid, k = card.dataset.k;
      var closed = card.classList.toggle('closed');
      h.setAttribute('aria-expanded', closed ? 'false' : 'true');
      if (closed) OPEN[sid + '.' + k] = 1; else delete OPEN[sid + '.' + k];
      saveOpen();
      return;
    }

    var b = e.target.closest ? e.target.closest('.thbar .tbb') : null;
    if (b) {
      var book = b.closest('.book');
      if (!book) return;
      var cards = book.querySelectorAll('.thc');
      var anyOpen = 0;
      for (var i = 0; i < cards.length; i++) if (!cards[i].classList.contains('closed')) anyOpen = 1;
      var to = anyOpen ? 1 : 0;             /* 열린 게 있으면 전체 접기, 아니면 전체 펼치기 */
      for (var j = 0; j < cards.length; j++) {
        var c = cards[j];
        c.classList.toggle('closed', !!to);
        var hh = c.querySelector('.thh');
        if (hh) hh.setAttribute('aria-expanded', to ? 'false' : 'true');
        var key = c.dataset.sid + '.' + c.dataset.k;
        if (to) OPEN[key] = 1; else delete OPEN[key];
      }
      saveOpen();
      b.textContent = to ? '전체 펼치기' : '전체 접기';
      return;
    }
  }

  /* ── 시작 ── */
  function start() {
    document.addEventListener('click', onClick, true);

    /* 앱이 책을 그리는 시점을 기다린다(연속 변경은 한 번으로 묶는다) */
    var obs = null, tick = 0;
    try {
      obs = new MutationObserver(function () {
        if (tick) return;
        tick = setTimeout(function () { tick = 0; paintAll(); }, 120);
      });
      obs.observe(document.body, { childList: true, subtree: true });
    } catch (e) { }

    fetchJSON(BASE + 'index.json?t=' + Date.now())
      .then(function (m) {
        META = m;
        var subs = (m && m.subjects) || [];
        return Promise.all(subs.map(function (s) {
          return fetchJSON(BASE + s.file + '?t=' + Date.now())
            .then(function (t) { DATA[s.sid] = t; })
            .catch(function () { });
        }));
      })
      .then(function () {
        paintAll();
        /* 늦게 그려지는 경우를 위해 몇 번 더 시도한다(가볍게) */
        var n = 0;
        var t = setInterval(function () {
          n++;
          paintAll();
          if (n >= 12) clearInterval(t);
        }, 400);
        setTimeout(function () { if (obs) obs.disconnect(); }, 12000);
        /* 목차·사이드바가 다시 그려질 때 ‘이론만 과목’ 표시를 유지한다 */
        var navT = 0;
        try {
          var navObs = new MutationObserver(function () {
            if (navT) return;
            navT = setTimeout(function () { navT = 0; patchOnlyNav(); }, 200);
          });
          ['snparts', 'toc', 'chips', 'chiprow', 'subjbar', 'ssubj'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) navObs.observe(el, { childList: true, subtree: true });
          });
        } catch (e) { }
      })
      .catch(function () { /* 이론 파일이 없으면 기존 앱 그대로 */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
