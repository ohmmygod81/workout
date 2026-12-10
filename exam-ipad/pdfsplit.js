/* ══════════ 📄 좌우 분할 — 왼쪽 이론서 PDF · 오른쪽 기출문제 ══════════
   하는 일
   · PART를 고르면 화면이 좌우로 나뉜다.
     - 왼쪽: 그 PART의 원본 PDF 페이지(시작~끝)를 연속 스크롤로 그린다.
     - 오른쪽: 같은 PART의 기출문제(기존 app.js 화면 그대로) — 채점·회독·오답·별표·메모·동기화 그대로 동작.
   · PDF를 아직 안 불러왔으면 왼쪽에 [📄 내 이론서 PDF 열기] 안내 카드를 둔다.
     (파일은 pdfviewer.js 와 같은 IndexedDB(exam_pdf_v1)에 한 번만 저장한다.)
   · '전체'로 볼 때는 왼쪽에 PART 목차(page 표시)를 두어, PART를 고르면 바로 원본 페이지로 넘어간다.
   · 화면 폭이 1000px 미만이면(세로 모드) 예전처럼 한 줄 보기 — 아무것도 바꾸지 않는다.
   · app.js 의 데이터·상태·이벤트는 건드리지 않는다. 화면 배치(pdfsplit.css)와 패널만 더한다. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var wrap = document.querySelector('#exam-root main .wrap');
  if (!wrap) return;                                   /* 이 앱이 아니면 조용히 끝 */
  var app = $('exam-root'), books = $('books'), wview = $('wview'), todayCard = $('todayCard');

  var LS = 'exam.split.v1';
  var st = {
    on: false, fold: false, zoom: 1, showTh: false,
    mode: '', sid: '', k: 0, frm: 0, to: 0, cur: 1, list: [], name: '',
    key: '', rendered: '', gen: 0
  };
  try {
    var o = JSON.parse(localStorage.getItem(LS) || '{}');
    if (o && typeof o === 'object') {
      st.fold = !!o.fold;
      if (+o.zoom >= 0.6 && +o.zoom <= 3) st.zoom = +o.zoom;
      st.showTh = !!o.th;
    }
  } catch (e) { }
  function saveState() {
    try { localStorage.setItem(LS, JSON.stringify({ fold: st.fold, zoom: st.zoom, th: st.showTh })); } catch (e) { }
  }

  function pad2(n) { return ('0' + n).slice(-2); }
  function api() { return window.__pdfv || null; }
  function docNow() { var a = api(); return a ? a.doc() : null; }

  /* ── 패널 뼈대 ─────────────────────────────────────────────────────────── */
  var pvs = document.createElement('div');
  pvs.className = 'pvs'; pvs.id = 'pvs'; pvs.hidden = true;
  pvs.setAttribute('aria-label', '이론서 PDF 패널');
  pvs.innerHTML =
    '<div class="pvs-hd">' +
      '<span class="pvs-tag">📄 이론서</span>' +
      '<span class="pvs-sub" id="pvsSub">–</span>' +
      '<button type="button" class="pvs-fold" data-a="fold" aria-label="PDF 패널 접기" title="PDF 패널 접기">⟨</button>' +
    '</div>' +
    '<div class="pvs-nav">' +
      '<button type="button" data-a="prev" aria-label="이전 쪽">◀</button>' +
      '<span class="pvs-page" id="pvsPage">–</span>' +
      '<button type="button" data-a="next" aria-label="다음 쪽">▶</button>' +
      '<span class="pvs-gap"></span>' +
      '<button type="button" data-a="zo" aria-label="축소">−</button>' +
      '<span class="pvs-z" id="pvsZoom">100%</span>' +
      '<button type="button" data-a="zi" aria-label="확대">+</button>' +
      '<button type="button" data-a="big" aria-label="전체 화면으로 크게 보기" title="전체 화면으로 보기">⤢</button>' +
    '</div>' +
    '<div class="pvs-body" id="pvsBody"></div>';
  wrap.insertBefore(pvs, wrap.firstChild);

  var openBtn = document.createElement('button');
  openBtn.type = 'button'; openBtn.className = 'pvs-open'; openBtn.id = 'pvsOpen'; openBtn.hidden = true;
  openBtn.textContent = '📄 이론서 펼치기';
  wrap.appendChild(openBtn);

  var body = $('pvsBody'), subEl = $('pvsSub'), pageEl = $('pvsPage'), zoomEl = $('pvsZoom');
  zoomEl.textContent = Math.round(st.zoom * 100) + '%';

  /* ── 지금 보여야 하는 대상 ─────────────────────────────────────────────── */
  function nameOf(book) {
    var sb = document.querySelector('#ssubj .sb.on');
    if (sb && sb.dataset.sid === book.dataset.sid) {
      var t = '';
      for (var i = 0; i < sb.childNodes.length; i++) if (sb.childNodes[i].nodeType === 3) t += sb.childNodes[i].textContent;
      t = t.trim();
      if (t) return t;
    }
    var h = book.querySelector('.pagehead h1');
    if (h) return String(h.textContent || '').replace(/핵심\s*기출.*$/, '').trim();
    return book.dataset.sid || '';
  }
  function pagesOf(part) {
    var c = part.querySelector('.thc[data-pg]');
    if (c) {
      var m = /^(\d+)\D+(\d+)$/.exec(c.dataset.pg || '');
      if (m) return [+m[1], +m[2]];
    }
    var sid = part.closest('.book') ? part.closest('.book').dataset.sid : '';
    var btn = document.querySelector('#exam-root .thc[data-sid="' + sid + '"][data-k="' + part.dataset.k + '"][data-pg]');
    if (btn) {
      var m2 = /^(\d+)\D+(\d+)$/.exec(btn.dataset.pg || '');
      if (m2) return [+m2[1], +m2[2]];
    }
    return null;
  }
  function titleOf(part) {
    var t = part.querySelector('.parthead .pt');
    return t ? String(t.textContent || '').trim() : '';
  }

  function target() {
    if (!app || app.hidden) return null;
    if (wview && !wview.hidden) return null;                   /* 오답 모아보기 */
    if (window.innerWidth < 1000) return null;                 /* 세로 모드·아이폰 */
    var book = books.querySelector('.book.on');
    if (!book) return null;
    if (!book.querySelector('.q')) return null;                /* 이론만 있는 과목(전기설비기술기준) */
    var all = book.querySelectorAll('.part');
    var vis = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i].getClientRects().length && !all[i].classList.contains('hide')) vis.push(all[i]);
    }
    if (!vis.length) return null;
    var name = nameOf(book);
    if (vis.length === 1) {
      var pg = pagesOf(vis[0]);
      if (!pg) return null;                                    /* 원본 쪽수를 아직 모를 때 */
      return { mode: 'part', sid: book.dataset.sid, k: +vis[0].dataset.k,
               frm: pg[0], to: pg[1], name: name, list: [] };
    }
    var list = [];
    for (var j = 0; j < vis.length; j++) {
      var p2 = pagesOf(vis[j]);
      list.push({ k: +vis[j].dataset.k, pg: p2, title: titleOf(vis[j]) });
    }
    return { mode: 'all', sid: book.dataset.sid, k: 0, frm: 0, to: 0, name: name, list: list };
  }

  /* ── 켜기 / 끄기 ───────────────────────────────────────────────────────── */
  function labelText() {
    if (st.mode === 'part') {
      return st.name + ' · PART ' + pad2(st.k) + ' · p.' + st.frm + '–' + st.to;
    }
    return st.name + ' · 전체 (' + st.list.length + ' PART)';
  }

  function apply(t) {
    if (!t) { off(); return; }
    st.on = true;
    st.mode = t.mode; st.sid = t.sid; st.k = t.k; st.frm = t.frm; st.to = t.to;
    st.name = t.name; st.list = t.list || [];
    wrap.classList.add('split-on');
    wrap.classList.toggle('fold', !!st.fold);
    wrap.classList.toggle('thshow', !!st.showTh);
    pvs.hidden = !!st.fold;
    openBtn.hidden = !st.fold;
    subEl.textContent = labelText();
    var key = [t.mode, t.sid, t.k, t.frm, t.to].join(':');
    if (key !== st.key) { st.key = key; render(); }
    else ensureDoc();
  }

  function off() {
    if (!st.on) { return; }
    st.on = false; st.key = ''; st.rendered = '';
    wrap.classList.remove('split-on', 'fold', 'thshow');
    pvs.hidden = true;
    openBtn.hidden = true;
    decorate();
  }

  function setFold(f) {
    st.fold = f; saveState();
    wrap.classList.toggle('fold', !!st.fold);
    pvs.hidden = !!st.fold;
    openBtn.hidden = !st.fold;
    if (!st.fold && docNow()) paintAll();
  }

  /* ── 그리기 ────────────────────────────────────────────────────────────── */
  function render() {
    if (!st.on) return;
    if (!docNow()) { showEmpty(); return; }
    if (st.mode === 'part') showRange(st.frm, st.to);
    else showToc();
  }

  function ensureDoc() {
    if (!st.on) return;
    var a = api();
    if (!a || a.doc()) return;
    a.getDoc().then(function (doc) {
      if (doc) render();
    }).catch(function () { });
  }

  function showEmpty() {
    st.rendered = '';
    body.dataset.mode = 'empty';
    pvs.dataset.mode = 'empty';
    pageEl.textContent = '–';
    body.innerHTML =
      '<div class="pvs-empty">' +
        '<span class="pvs-ei" aria-hidden="true">📄</span>' +
        '<b>내 이론서 PDF 열기</b>' +
        '<p>이 아이패드에 있는 <b>「전기기사 필기 치트키」</b> PDF를<br>한 번만 골라 주세요.<br>' +
        '그 PART의 원본 페이지가 여기에 펼쳐집니다.</p>' +
        '<button type="button" class="pvs-pick" data-a="pick">📄 내 이론서 PDF 열기</button>' +
        '<span class="pvs-note">· 파일은 이 기기 브라우저 안(IndexedDB)에만 저장되고<br>서버로 전송되지 않아요.<br>' +
        '· 다음부터는 앱을 열면 자동으로 불러옵니다.<br>' +
        '· 페이지를 누르면 <b>전체 화면</b>으로 크게 볼 수 있어요.</span>' +
      '</div>';
  }

  function showToc() {
    st.rendered = '';
    body.dataset.mode = 'toc';
    pvs.dataset.mode = 'toc';
    pageEl.textContent = st.list.length + '개 PART';
    var rows = st.list.map(function (p) {
      return '<button type="button" class="pvt-row" data-a="part" data-k="' + p.k + '">' +
        '<span class="pvt-k">PART ' + pad2(p.k) + '</span>' +
        '<span class="pvt-t">' + (p.title || '') + '</span>' +
        '<span class="pvt-p">' + (p.pg ? ('p.' + p.pg[0] + '–' + p.pg[1]) : '–') + '</span></button>';
    }).join('');
    body.innerHTML = '<div class="pvs-toc">' +
      '<div class="pvt-h">📖 PART를 고르면 그 PART의 <b>원본 페이지</b>가 이 칸에 펼쳐져요.<br>' +
      '오른쪽 문제는 그대로 두고 왼쪽만 바뀝니다.</div>' + rows + '</div>';
  }

  function showRange(a, b) {
    st.rendered = a + '-' + b;
    body.dataset.mode = 'range';
    pvs.dataset.mode = 'range';
    body.innerHTML = '';
    st.cur = a;
    for (var n = a; n <= b; n++) {
      var d = document.createElement('div');
      d.className = 'pvs-p'; d.dataset.pg = n;
      var c = document.createElement('canvas');
      d.appendChild(c);
      body.appendChild(d);
    }
    pageLabel();
    body.scrollTop = 0;
    paintAll();
  }

  function pageLabel() {
    var n = (st.to - st.frm + 1) || 1;
    pageEl.textContent = 'p.' + st.cur + ' (' + (st.cur - st.frm + 1) + '/' + n + ')';
    var prev = pvs.querySelector('[data-a="prev"]'), next = pvs.querySelector('[data-a="next"]');
    if (prev) prev.disabled = (st.cur <= st.frm);
    if (next) next.disabled = (st.cur >= st.to);
  }

  function paintAll() {
    var doc = docNow();
    if (!doc || body.dataset.mode !== 'range') return;
    var my = ++st.gen;
    var els = body.querySelectorAll('.pvs-p');
    var i = 0;
    (function next() {
      if (my !== st.gen) return;
      if (i >= els.length) return;
      var el = els[i++];
      renderP(el, doc).then(next, next);
    })();
  }

  function renderP(el, doc) {
    var n = +el.dataset.pg;
    var w = body.clientWidth - 20;
    if (w < 80) return Promise.resolve();
    var cv = el.querySelector('canvas');
    return doc.getPage(n).then(function (page) {
      var base = page.getViewport({ scale: 1 });
      var scale = (w / base.width) * st.zoom;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var vp = page.getViewport({ scale: scale * dpr });
      var ctx = cv.getContext('2d', { alpha: false });
      cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
      var cw = Math.round(vp.width / dpr), ch = Math.round(vp.height / dpr);
      cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      el.style.width = cw + 'px'; el.style.height = ch + 'px';
      el.style.aspectRatio = 'auto';
      return page.render({ canvasContext: ctx, viewport: vp }).promise;
    }).catch(function () { });
  }

  function resetPages() {
    var els = body.querySelectorAll('.pvs-p');
    for (var i = 0; i < els.length; i++) {
      els[i].style.width = ''; els[i].style.height = '';
      els[i].style.aspectRatio = '';
      var c = els[i].querySelector('canvas');
      if (c) { c.width = 0; c.height = 0; c.style.width = ''; c.style.height = ''; }
    }
    paintAll();
  }

  function setZoom(z) {
    if (z < 0.6) z = 0.6;
    if (z > 3) z = 3;
    st.zoom = Math.round(z * 100) / 100;
    zoomEl.textContent = Math.round(st.zoom * 100) + '%';
    saveState();
    if (body.dataset.mode === 'range') resetPages();
  }

  function step(d) {
    var t = st.cur + d;
    if (t < st.frm || t > st.to) return;
    var el = body.querySelector('.pvs-p[data-pg="' + t + '"]');
    if (!el) return;
    var dy = el.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    body.scrollTop = Math.max(0, body.scrollTop + dy);
    st.cur = t; pageLabel();
  }

  function openBig() {
    var a = api(); if (!a) return;
    a.openModal(st.mode === 'part' ? st.cur : 1, labelText());
  }

  function selectPart(k) {
    var row = document.querySelector('#snparts .srow[data-k="' + k + '"]');
    if (row) { row.click(); queue(); }
  }

  /* PART 카드의 '📄 p.7–8' 단추 — 그 PART를 골라 왼쪽 패널로 보여 준다 */
  function focusPart(sid, k, page) {
    if (window.innerWidth < 1000) return false;          /* 세로 모드 — 전체 화면 보기로 넘긴다 */
    var book = books.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return false;
    if (st.fold) setFold(false);
    if (!book.classList.contains('on')) {
      var sb = document.querySelector('#ssubj .sb[data-sid="' + sid + '"]');
      if (!sb) return false;
      sb.click();
    }
    selectPart(k);
    if (page) {
      setTimeout(function () {
        var el = body.querySelector('.pvs-p[data-pg="' + page + '"]');
        if (el) {
          var dy = el.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
          body.scrollTop = Math.max(0, body.scrollTop + dy);
        }
      }, 420);
    }
    return true;
  }

  /* ── PART 머리의 '📖 이론' 단추 ───────────────────────────────────────── */
  function decorate() {
    var book = books.querySelector('.book.on');
    var keep = !!(st.on && book);
    var heads = document.querySelectorAll('#exam-root .book .parthead .thtog, #exam-root .book .tday .tfoot .thtog');
    if (!keep) {
      for (var r = 0; r < heads.length; r++) heads[r].parentNode.removeChild(heads[r]);
      return;
    }
    var hs = book.querySelectorAll('.part');
    for (var i = 0; i < hs.length; i++) {
      var sec = hs[i];
      if (!sec.querySelector('.thc')) continue;
      var head = sec.querySelector('.parthead');
      if (!head || head.querySelector('.thtog')) continue;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'thtog'; b.textContent = '📖 이론';
      b.setAttribute('aria-pressed', st.showTh ? 'true' : 'false');
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        st.showTh = !st.showTh; saveState();
        wrap.classList.toggle('thshow', st.showTh);
        var all = document.querySelectorAll('#exam-root .parthead .thtog, #exam-root .tday .tfoot .thtog');
        for (var j = 0; j < all.length; j++) {
          all[j].classList.toggle('on', st.showTh);
          all[j].setAttribute('aria-pressed', st.showTh ? 'true' : 'false');
        }
      });
      b.classList.toggle('on', st.showTh);
      head.appendChild(b);
    }
    var tf = book.querySelector('.tday .tfoot');
    if (tf && !tf.querySelector('.thtog') && book.querySelector('.thc')) {
      var b2 = document.createElement('button');
      b2.type = 'button'; b2.className = 'thtog'; b2.textContent = '📖 텍스트 이론';
      b2.classList.toggle('on', st.showTh);
      b2.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        st.showTh = !st.showTh; saveState();
        wrap.classList.toggle('thshow', st.showTh);
        var all2 = document.querySelectorAll('#exam-root .parthead .thtog, #exam-root .tday .tfoot .thtog');
        for (var j = 0; j < all2.length; j++) {
          all2[j].classList.toggle('on', st.showTh);
          all2[j].setAttribute('aria-pressed', st.showTh ? 'true' : 'false');
        }
      });
      tf.appendChild(b2);
    }
  }

  /* ── 이벤트 ────────────────────────────────────────────────────────────── */
  pvs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-a]');
    if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'fold') setFold(true);
    else if (a === 'prev') step(-1);
    else if (a === 'next') step(1);
    else if (a === 'zi') setZoom(st.zoom + 0.2);
    else if (a === 'zo') setZoom(st.zoom - 0.2);
    else if (a === 'big') openBig();
    else if (a === 'pick') { var p = api(); if (p) p.pick(); }
    else if (a === 'part') selectPart(+b.dataset.k);
  });
  openBtn.addEventListener('click', function () { setFold(false); });

  /* 페이지를 누르면 그 쪽을 전체 화면으로 */
  body.addEventListener('click', function (e) {
    var p = e.target.closest('.pvs-p');
    if (!p) return;
    var a = api();
    if (a) a.openModal(+p.dataset.pg, labelText());
  });

  var scT = 0;
  body.addEventListener('scroll', function () {
    if (scT) return;
    scT = setTimeout(function () {
      scT = 0;
      if (body.dataset.mode !== 'range') return;
      var els = body.querySelectorAll('.pvs-p');
      if (!els.length) return;
      var top = body.getBoundingClientRect().top + 10;
      var cur = +els[0].dataset.pg;
      for (var i = 0; i < els.length; i++) {
        if (els[i].getBoundingClientRect().top <= top) cur = +els[i].dataset.pg;
      }
      if (cur !== st.cur) { st.cur = cur; pageLabel(); }
    }, 90);
  }, { passive: true });

  var rzT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rzT);
    rzT = setTimeout(function () {
      queue();
      if (st.on && !st.fold && body.dataset.mode === 'range') resetPages();
    }, 220);
  });

  /* ── 동기화(화면 상태 따라 켜고 끄기) ─────────────────────────────────── */
  var syncT = 0;
  function queue() {
    if (syncT) return;
    syncT = setTimeout(function () { syncT = 0; sync(); }, 100);
  }
  function sync() {
    var t = target();
    apply(t);
    decorate();
  }

  try {
    var obs = new MutationObserver(function () { queue(); });
    obs.observe(books, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-pg'] });
    if (wview) obs.observe(wview, { attributes: true, attributeFilter: ['hidden'] });
    if (app) obs.observe(app, { attributes: true, attributeFilter: ['hidden'] });
    if (todayCard) obs.observe(todayCard, { attributes: true, attributeFilter: ['hidden'] });
  } catch (e) { }

  if (api()) api().onChange(function () { if (st.on) { st.key = ''; render(); } });
  else setTimeout(function () { if (api()) api().onChange(function () { if (st.on) { st.key = ''; render(); } }); }, 400);

  var n = 0;
  var tick = setInterval(function () { queue(); if (++n >= 30) clearInterval(tick); }, 500);

  /* 검증용 훅 */
  window.__pdfsplit = {
    state: st, sync: sync, focusPart: focusPart, setZoom: setZoom, setFold: setFold,
    target: target, render: render
  };
})();
