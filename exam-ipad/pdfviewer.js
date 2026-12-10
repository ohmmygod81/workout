/* ══════════ 📄 내 이론서 PDF — 아이패드(exam-ipad) 전용 ══════════
   · 파일은 이 브라우저의 IndexedDB에만 저장한다(서버·GitHub에 올리지 않는다).
   · 두 가지로 쓴다.
     ① 좌우 분할(기본) — 왼쪽 패널에 PART 원본 페이지를 연속 스크롤로 그린다(pdfsplit.js).
        → 이 파일이 PDF 문서·저장소를 맡고, window.__pdfv 로 나눠 준다.
     ② 전체 화면 — '⤢' 로 연다. 한 쪽씩 크게 보고 다른 PDF로 바꾸거나 저장을 지운다.
   · PDF가 없으면 아무것도 바꾸지 않고, 안내 문구만 남긴다. */
(function () {
  'use strict';

  var BASE = 'vendor/pdfjs/';
  var DBNAME = 'exam_pdf_v1', STORE = 'files', KEY = 'book';
  var state = {
    doc: null,           /* pdf.js 문서 */
    name: '', size: 0,
    page: 1, zoom: 1,
    label: '',           /* '회로이론 · PART 03' */
    loading: false,
    savedAt: 0
  };

  var listeners = [];    /* 문서가 바뀌면 알린다(분할 패널이 다시 그린다) */
  function notify(kind) {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](kind || 'change'); } catch (e) { }
    }
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ───────────────────────── IndexedDB ───────────────────────── */
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open(DBNAME, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function idbPut(val) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(val, KEY);
        tx.oncomplete = function () { res(1); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function idbGet() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readonly');
        var q = tx.objectStore(STORE).get(KEY);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }
  function idbDel() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(KEY);
        tx.oncomplete = function () { res(1); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }

  /* ───────────────────────── 화면 뼈대(전체 화면 보기) ───────────────────────── */
  function buildViewer() {
    if ($('pdfv')) return;
    var d = document.createElement('div');
    d.id = 'pdfv'; d.className = 'pdfv'; d.hidden = true;
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('aria-label', '내 이론서 PDF');
    d.innerHTML =
      '<div class="pv-bar">' +
        '<div class="pv-t"><b>📄 이론서 원본</b><span class="pv-sub" id="pvLabel"></span></div>' +
        '<div class="pv-nav">' +
          '<button type="button" data-a="prev" aria-label="이전 페이지">◀</button>' +
          '<span class="pv-page" id="pvPage">– / –</span>' +
          '<button type="button" data-a="next" aria-label="다음 페이지">▶</button>' +
        '</div>' +
        '<div class="pv-zoom">' +
          '<button type="button" data-a="zo" aria-label="축소">−</button>' +
          '<span class="pv-z" id="pvZoom">100%</span>' +
          '<button type="button" data-a="zi" aria-label="확대">+</button>' +
        '</div>' +
        '<div class="pv-right">' +
          '<button type="button" class="sm" data-a="pick">PDF 바꾸기</button>' +
          '<button type="button" class="sm" data-a="del">저장 삭제</button>' +
          '<button type="button" data-a="close">닫기</button>' +
        '</div>' +
      '</div>' +
      '<div class="pv-body" id="pvBody">' +
        '<div class="pv-msg" id="pvMsg"><b>PDF를 불러오는 중…</b></div>' +
        '<canvas id="pvCanvas" hidden></canvas>' +
      '</div>';
    document.body.appendChild(d);

    var fi = document.createElement('input');
    fi.type = 'file'; fi.accept = 'application/pdf'; fi.id = 'pvFile'; fi.hidden = true;
    document.body.appendChild(fi);
    fi.addEventListener('change', onPick);

    d.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]');
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'prev') goPage(state.page - 1);
      else if (a === 'next') goPage(state.page + 1);
      else if (a === 'zi') setZoom(state.zoom + 0.25);
      else if (a === 'zo') setZoom(state.zoom - 0.25);
      else if (a === 'pick') pick();
      else if (a === 'del') clearSaved();
      else if (a === 'close') close();
    });

    /* 좌우로 밀어 페이지 넘기기 */
    var x0 = 0, y0 = 0;
    var body = $('pvBody');
    body.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    body.addEventListener('touchend', function (e) {
      if (e.touches.length) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        goPage(state.page + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    document.addEventListener('keydown', function (e) {
      if ($('pdfv').hidden) return;
      if (e.key === 'ArrowRight') { goPage(state.page + 1); }
      else if (e.key === 'ArrowLeft') { goPage(state.page - 1); }
      else if (e.key === 'Escape') { close(); }
    });
    window.addEventListener('resize', function () { if (!$('pdfv').hidden) render(); });
  }

  /* ───────────────────────── PDF 열기/저장 ───────────────────────── */
  function pdfjsOK() { return window.pdfjsLib && window.pdfjsLib.getDocument; }

  function loadFromBytes(buf, name, size) {
    if (!pdfjsOK()) throw new Error('pdf.js를 불러오지 못했습니다');
    var task = window.pdfjsLib.getDocument({ data: buf, disableAutoFetch: true, disableStream: true });
    return task.promise.then(function (doc) {
      state.doc = doc;
      state.name = name || '내 이론서.pdf';
      state.size = size || (buf.byteLength || 0);
      return doc;
    });
  }

  /* 저장해 둔 PDF를 연다(이미 열려 있으면 그대로). 없으면 null */
  var loading = null;
  function getDoc() {
    if (state.doc) return Promise.resolve(state.doc);
    if (loading) return loading;
    if (!pdfjsOK()) return Promise.reject(new Error('pdf.js를 불러오지 못했습니다'));
    loading = idbGet().then(function (rec) {
      if (!rec || !rec.data) return null;
      return loadFromBytes(rec.data, rec.name, rec.size).then(function (doc) {
        state.savedAt = rec.savedAt || 0;
        notify('load');
        return doc;
      });
    }).then(function (d) { loading = null; return d; }, function (e) { loading = null; throw e; });
    return loading;
  }

  /* 파일을 골라 저장하고 연다 — 분할 패널·전체 화면 모두 이 저장소를 쓴다 */
  function saveFile(f) {
    if (!f) return Promise.reject(new Error('파일 없음'));
    return f.arrayBuffer().then(function (buf) {
      return idbPut({ data: buf, name: f.name, size: f.size, savedAt: Date.now() })
        .then(function () {
          if (state.doc && state.doc.destroy) { try { state.doc.destroy(); } catch (e) { } }
          state.doc = null;
          return loadFromBytes(buf, f.name, f.size);
        });
    }).then(function (doc) {
      state.savedAt = Date.now();
      return doc;
    });
  }

  function pick() {
    buildViewer();
    var fi = $('pvFile');
    if (fi) fi.click();
  }

  function openAt(page, label) {
    buildViewer();
    state.label = label || '';
    $('pvLabel').textContent = state.label;
    $('pdfv').hidden = false;
    document.body.style.overflow = 'hidden';

    if (state.doc) {
      goPage(page || 1);
      return;
    }
    /* 저장해 둔 PDF 먼저 시도 */
    $('pvMsg').hidden = false;
    $('pvCanvas').hidden = true;
    $('pvMsg').innerHTML = '<b>저장된 PDF를 여는 중…</b>';
    idbGet().then(function (rec) {
      if (!rec || !rec.data) {
        showEmpty();
        return;
      }
      return loadFromBytes(rec.data, rec.name, rec.size).then(function () {
        state.savedAt = rec.savedAt || 0;
        goPage(page || 1);
        notify('load');
      });
    }).catch(function (err) {
      showEmpty(err);
    });
  }

  function showEmpty(err) {
    $('pvMsg').hidden = false;
    $('pvCanvas').hidden = true;
    $('pvPage').textContent = '– / –';
    $('pvMsg').innerHTML = '<b>아직 불러온 PDF가 없어요</b>' +
      '<span class="pv-lines">위 <span class="em">PDF 바꾸기</span> 단추를 눌러<br>' +
      '이 기기에 있는 이론서 PDF를 한 번만 골라 주세요.</span>' +
      '<span class="pv-tips">· 파일은 이 아이패드 브라우저 안(IndexedDB)에만 저장되고 서버로는 전송되지 않아요.<br>' +
      '· 다음부터는 앱을 다시 열어도 자동으로 불러옵니다.</span>' +
      (err ? '<span class="pv-err">(' + esc(err.message || err) + ')</span>' : '');
  }

  function onPick(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    $('pvMsg').hidden = false;
    $('pvCanvas').hidden = true;
    $('pvMsg').innerHTML = '<b>' + esc(f.name) + '</b>읽는 중…';
    saveFile(f).then(function () {
      toast('PDF를 이 기기에 저장했어요 · 다음부터 자동으로 열립니다');
      decorate();
      goPage(state.page || 1);
      notify('pick');
    }).catch(function (err) {
      showEmpty(err);
      notify('error');
    });
  }

  function clearSaved() {
    idbDel().then(function () {
      if (state.doc && state.doc.destroy) { try { state.doc.destroy(); } catch (e) { } }
      state.doc = null; state.page = 1;
      showEmpty();
      decorate();
      toast('이 기기에 저장한 PDF를 지웠어요');
      notify('clear');
    }).catch(function () { });
  }

  /* ───────────────────────── 렌더 ───────────────────────── */
  function goPage(n) {
    if (!state.doc) { showEmpty(); return; }
    var total = state.doc.numPages;
    if (n < 1) n = 1;
    if (n > total) n = total;
    state.page = n;
    $('pvPage').textContent = 'p.' + n + ' / ' + total;
    $('pdfv').querySelector('[data-a="prev"]').disabled = (n <= 1);
    $('pdfv').querySelector('[data-a="next"]').disabled = (n >= total);
    render();
  }

  function setZoom(z) {
    if (z < 0.5) z = 0.5;
    if (z > 4) z = 4;
    state.zoom = z;
    $('pvZoom').textContent = Math.round(z * 100) + '%';
    if (state.doc) render();
  }

  var renderT = 0, rendering = false;
  function render() {
    if (!state.doc) return;
    if (rendering) { clearTimeout(renderT); renderT = setTimeout(render, 120); return; }
    var body = $('pvBody'), canvas = $('pvCanvas');
    var msg = $('pvMsg');
    rendering = true;
    state.doc.getPage(state.page).then(function (page) {
      var base = page.getViewport({ scale: 1 });
      var pad = 26;
      var availW = Math.max(320, body.clientWidth - pad);
      var availH = Math.max(320, body.clientHeight - pad);
      var fit = Math.min(availW / base.width, availH / base.height);
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var scale = fit * state.zoom;
      var vp = page.getViewport({ scale: scale * dpr });
      var ctx = canvas.getContext('2d', { alpha: false });
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = Math.floor(vp.width / dpr) + 'px';
      canvas.style.height = Math.floor(vp.height / dpr) + 'px';
      msg.hidden = true;
      canvas.hidden = false;
      return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
        body.scrollTop = 0;
        body.scrollLeft = Math.max(0, (canvas.offsetWidth - body.clientWidth) / 2);
      });
    }).catch(function (err) {
      msg.hidden = false;
      msg.innerHTML = '<b>페이지를 그리지 못했어요</b>' + esc(err && err.message || err);
    }).then(function () {
      rendering = false;
    });
  }

  function close() {
    var v = $('pdfv');
    if (!v || v.hidden) return;
    v.hidden = true;
    document.body.style.overflow = '';
  }

  /* ───────────────────────── 이론 카드에 PDF 단추 달기 ───────────────────────── */
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  var CARDS = {};   /* sid → {name, parts: {k: [frm,to]}} */

  function mapFromTheory() {
    /* theory.js 가 그린 카드의 data-pg="4–5" 를 그대로 쓴다 */
    var cards = document.querySelectorAll('#exam-root .thc[data-pg]');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], sid = c.dataset.sid, k = c.dataset.k;
      if (!CARDS[sid]) CARDS[sid] = { name: '', parts: {} };
      var m = /^(\d+)\D+(\d+)$/.exec(c.dataset.pg);
      if (m) CARDS[sid].parts[k] = [+m[1], +m[2]];
    }
    var btns = document.querySelectorAll('#exam-root .sb[data-sid]');
    for (var j = 0; j < btns.length; j++) {
      var sid2 = btns[j].dataset.sid;
      if (!CARDS[sid2]) continue;
      var t = '';                       /* 숫자 배지(.n)를 뺀 과목 이름만 */
      for (var n2 = 0; n2 < btns[j].childNodes.length; n2++) {
        var cn = btns[j].childNodes[n2];
        if (cn.nodeType === 3) t += cn.textContent;
      }
      CARDS[sid2].name = t.trim();
    }
  }

  function decorate() {
    mapFromTheory();

    /* ① 책 위 안내 바 — PDF 열기 단추 + 안내 문구 */
    var bars = document.querySelectorAll('#exam-root .thbar');
    for (var i = 0; i < bars.length; i++) {
      var bar = bars[i], sid = bar.dataset.sid;
      if (!bar.querySelector('.tbb.pdf')) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tbb pdf';
        b.textContent = '📄 내 이론서 PDF 열기';
        b.addEventListener('click', function () {
          var sid2 = this.parentNode.dataset.sid;
          var first = 1, name = (CARDS[sid2] || {}).name || '';
          var parts = (CARDS[sid2] || {}).parts || {};
          for (var k in parts) { first = parts[k][0]; break; }
          openAt(first, name ? (name + ' · PART 01') : '');
        });
        bar.appendChild(b);
      }
      var tbs = bar.querySelector('.tbs');
      if (tbs && !tbs.querySelector('.tn')) {
        tbs.insertAdjacentHTML('beforeend', ' <span class="tn">· PDF가 있으면 원본 페이지로 바로 볼 수 있어요</span>');
      }
    }

    /* ② PART 카드 헤더 — '📄 p.4–5' 단추 */
    var cards = document.querySelectorAll('#exam-root .thc[data-pg]');
    for (var j = 0; j < cards.length; j++) {
      var card = cards[j];
      if (card.querySelector('.thpdf')) continue;
      var h = card.querySelector('.thh');
      if (!h) continue;
      var pg = card.dataset.pg || '';
      var m = /^(\d+)\D+(\d+)$/.exec(pg);
      if (!m) continue;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thpdf';
      btn.dataset.a = 'pdf';
      btn.dataset.page = m[1];
      btn.dataset.pg = pg;
      btn.dataset.sid = card.dataset.sid;
      btn.dataset.k = card.dataset.k;
      btn.textContent = '📄 p.' + pg;
      btn.addEventListener('click', function (e) {
        e.stopPropagation();               /* 카드 접기/펼치기와 분리 */
        e.preventDefault();
        var sid2 = this.dataset.sid, k = +this.dataset.k;
        var nm = (CARDS[sid2] || {}).name || '';
        var rng = ((CARDS[sid2] || {}).parts || {})[k];
        var pg2 = this.dataset.pg || (rng ? (rng[0] + '–' + rng[1]) : '');
        /* 분할 패널이 있으면 그 PART를 골라 왼쪽 패널로 보여 준다 */
        if (window.__pdfsplit && window.__pdfsplit.focusPart(sid2, k, +this.dataset.page)) return;
        openAt(+this.dataset.page, nm + ' · PART ' + ('0' + k).slice(-2) + (pg2 ? ' · p.' + pg2 : ''));
      });
      h.appendChild(btn);
    }
  }

  /* ───────────────────────── 시작 ───────────────────────── */
  function start() {
    if (!pdfjsOK()) { console.warn('pdf.js 없음'); }
    else window.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js';
    buildViewer();
    decorate();
    var n = 0;
    var t = setInterval(function () {
      decorate();
      if (++n >= 40) clearInterval(t);
    }, 500);
    var obs = new MutationObserver(function () {
      if (obs._t) return;
      obs._t = setTimeout(function () { obs._t = 0; decorate(); }, 200);
    });
    try { obs.observe(document.body, { childList: true, subtree: true }); } catch (e) { }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ── 다른 스크립트(분할 패널)가 쓰는 공용 저장소 ── */
  try {
    window.__pdfv = {
      state: state,
      doc: function () { return state.doc; },
      name: function () { return state.name; },
      getDoc: getDoc,
      saveFile: saveFile,
      pick: pick,
      clear: clearSaved,
      openModal: openAt,
      onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
      pages: function () { return state.doc ? state.doc.numPages : 0; }
    };
  } catch (e) { }

  /* 검증용 읽기 전용 훅(예전 이름 유지) */
  try {
    window.__pdfviewer = {
      state: state,
      openAt: openAt,
      goPage: goPage,
      decorate: decorate,
      getDoc: getDoc
    };
  } catch (e) { }
})();
