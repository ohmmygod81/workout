/* 전기기사 핵심기출 통합 앱 — 아이패드 가로모드 SPA
   subjects.json + data/{id}.json 만 늘리면 과목이 자동으로 추가된다.
   v2: 과목별 회독수 체크 · 문제별 누적 풀이/오답 배지 · 틀린문제 모아보기 */
(function () {
  'use strict';

  var MARK = ['①', '②', '③', '④'];
  var DVER = 5;                                     /* 문제 데이터 버전 — data/*.json 이 바뀌면 올린다 */
  var LSKEY = 'exam.ipad.v1';
  var APP = document.getElementById('exam-root');   /* 이 앱의 루트 — 한 페이지 안의 CBT 앱과 분리 */
  function $(id) { return document.getElementById(id); }
  var root = $('books'), wview = $('wview');
  var ssubj = $('ssubj'), snav = $('snparts'), sall = $('sall'), sallp = $('sallp');
  var chiprow = $('chiprow'), cntEl = $('hcnt');
  var rnorm = $('rnorm'), rwrong = $('rwrong');
  var rnumEl = $('rnum2'), rprogEl = $('rprog'), pbarEl = $('pbarfill'), fwcntEl = $('fwcnt');
  var rwcntEl = $('rwcnt'), ntEl = $('nt'), wnEl = $('wn');
  var toastEl = $('toast');
  var todayCard = $('todayCard');   /* 상단 🎯 오늘의 공부 배너(today.json 이 있을 때만 채운다) */

  /* v3: 회독 체크 시 보기 선택 리셋 · Skip(쉬운 문제 제외) · 오답 모아보기에서 바로 해결 */
  var SUBJ = [], DATA = {}, IDX = {};
  var S = {
    sid: null, part: {}, ans: {}, y: {}, no: {},
    rnd: {}, tries: {}, wcnt: {}, wl: {}, skip: {}, star: {}, memo: {}, wf: 0, wr: 0, mig: 0
  };
  var ready = false, saveT = 0, toastT = 0;

  /* ── 저장 ── */
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(LSKEY) || '{}');
      if (o && typeof o === 'object') {
        S.sid = o.sid || null; S.part = o.part || {}; S.ans = o.ans || {};
        S.y = o.y || {}; S.no = o.no || {};
        S.rnd = o.rnd || {}; S.tries = o.tries || {}; S.wcnt = o.wcnt || {};
        S.wl = o.wl || {}; S.skip = o.skip || {}; S.star = o.star || {}; S.memo = o.memo || {};
        S.wf = 0; S.mig = o.mig ? 1 : 0;
      }
    } catch (e) { }
  }
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) { }
    }, 250);
  }
  function saveNow() {
    clearTimeout(saveT);
    try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) { }
  }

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

  /* ── 회독·오답 상태 ── */
  var RMAX = 5;                       // 문제별·과목별 최대 회독
  function rndOf(sid) { var r = +S.rnd[sid] || 0; return r < 1 ? 1 : (r > RMAX ? RMAX : r); }
  /* 문제별 회독수(0~5) — S.tries[과목][문항] 에 그대로 담아 기존 동기화 경로로 함께 오간다 */
  function rqOf(sid, no) {
    var v = +((S.tries[sid] || {})[no]) || 0;
    return v < 0 ? 0 : (v > RMAX ? RMAX : v);
  }
  function triesOf(sid, no) { return (S.tries[sid] || {})[no] || 0; }
  function wcntOf(sid, no) { return (S.wcnt[sid] || {})[no] || 0; }
  function inWl(sid, no) { return !!((S.wl[sid] || {})[no]); }
  function inSkip(sid, no) { return !!((S.skip[sid] || {})[no]); }
  function skipCount(sid) {
    var m = S.skip[sid] || {}, n = 0;
    for (var k in m) if (m[k]) n++;
    return n;
  }
  function wrongCount(sid) {
    var m = S.wl[sid] || {}, n = 0;
    for (var k in m) if (m[k]) n++;
    return n;
  }
  /* ★ 별표(중요 문제) · 한 줄 메모 — 문항 번호로 S.star/S.memo에 담아 동기화에 함께 실린다 */
  function starOf(sid, no) { return !!((S.star[sid] || {})[no]); }
  function starCount(sid) {
    var m = S.star[sid] || {}, n = 0;
    for (var k in m) if (m[k]) n++;
    return n;
  }
  function memoOf(sid, no) {
    var v = (S.memo[sid] || {})[no];
    return (v === undefined || v === null) ? '' : String(v);
  }
  function totalWrong() {
    var n = 0;
    for (var i = 0; i < SUBJ.length; i++) n += wrongCount(SUBJ[i].id);
    return n;
  }
  function progOf(sid) {
    var qs = DATA[sid] || [], map = S.ans[sid] || {}, wl = S.wl[sid] || {};
    var done = 0, wrong = 0;
    for (var i = 0; i < qs.length; i++) {
      if (map[qs[i].no]) done++;
      if (wl[qs[i].no]) wrong++;
    }
    return { done: done, total: qs.length, wrong: wrong };
  }
  function partProg(sid, k) {
    var qs = (DATA[sid] || []).filter(function (q) { return q.part === k; });
    var map = S.ans[sid] || {}, wl = S.wl[sid] || {}, done = 0, wrong = 0;
    for (var i = 0; i < qs.length; i++) { if (map[qs[i].no]) done++; if (wl[qs[i].no]) wrong++; }
    return { done: done, total: qs.length, wrong: wrong };
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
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

  function metaHTML(sid, no, inW) {
    var w = wcntOf(sid, no), inw = inWl(sid, no), h = '';
    if (w) h += '<b class="mb wb" title="지금까지 틀린 횟수">오답 ' + w + '</b>';
    if (inW) h += '<button type="button" class="wdone" title="오답 목록에서 바로 빼기">✓ 해결</button>';
    else {
      if (inw) h += '<button type="button" class="wclr" title="오답 목록에서 빼기">오답 해제</button>';
      if (inSkip(sid, no)) h += '<button type="button" class="skipbtn on" title="Skip 해제 · 다시 목록에 보이기">Skip 해제</button>';
      else h += '<button type="button" class="skipbtn" title="쉬운 문제는 건너뛰기 · 기본 목록에서 숨김">Skip</button>';
    }
    return h;
  }

  /* ── 문제별 회독 체크(1~5 칸 · 빈 칸은 네모, 체크되면 단계 색 + 흰 V자) ── */
  var CHK = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M4.8 12.6l4.6 4.6L19.2 7.4"/></svg>';

  function stepsHTML(sid, no) {
    var r = rqOf(sid, no), h = ['<div class="rsteps" data-r="' + r + '" role="group" aria-label="문제 회독 표시·최대 5회독">',
      '<span class="rlab">회독</span>'];
    for (var i = 1; i <= RMAX; i++) {
      var on = i <= r;
      h.push('<button type="button" class="rsb' + (on ? ' on' : '') + '" data-r="' + i +
        '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + i + '회독">' + CHK + '</button>');
    }
    h.push('<span class="rmax" aria-hidden="true">★</span></div>');
    return h.join('');
  }

  function paintSteps(qEl) {
    var box = qEl.querySelector('.rsteps');
    if (!box) return;
    var r = rqOf(qEl.dataset.sid, qEl.dataset.no);
    box.dataset.r = r;
    var bs = box.querySelectorAll('.rsb');
    for (var i = 0; i < bs.length; i++) {
      var on = (+bs[i].dataset.r) <= r;
      if (bs[i].classList.contains('on') !== on) bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    qEl.classList.toggle('master', r >= RMAX);
  }

  /* 같은 문항 카드가 본문·오답 모아보기에 동시에 있을 수 있어 전부 다시 칠한다 */
  function setRq(sid, no, val) {
    if (!S.tries[sid]) S.tries[sid] = {};
    var prev = rqOf(sid, no);
    val = Math.max(0, Math.min(RMAX, val | 0));
    if (val) S.tries[sid][no] = val;
    else delete S.tries[sid][no];
    /* 회독을 새로 체크하면 그 문제의 ‘이번 회독’ 보기 선택을 지운다 → 정답·채점 색 즉시 리셋
       (누적 오답 기록 S.wl·S.wcnt 는 그대로 남긴다) */
    var reset = val > prev;
    if (reset && S.ans[sid]) delete S.ans[sid][no];
    var cards = document.querySelectorAll('.q[data-sid="' + sid + '"][data-no="' + no + '"]');
    for (var i = 0; i < cards.length; i++) {
      if (reset) paint(cards[i], 0);     /* 보기 선택·정답/오답 표시 초기화 */
      paintSteps(cards[i]);
    }
    saveNow();
    syPush();
    return val;
  }

  /* ── ★ 별표 · 한 줄 메모 ── */
  function starHTML(sid, no) {
    var on = starOf(sid, no);
    return '<button type="button" class="starbtn' + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') +
      '" aria-label="별표" title="별표 · 중요 문제로 표시"><span aria-hidden="true">★</span></button>';
  }
  function memoBtnHTML(sid, no) {
    var t = memoOf(sid, no);
    return '<button type="button" class="memo-btn' + (t ? ' on' : '') + '" aria-expanded="false" ' +
      'aria-label="한 줄 메모" title="한 줄 메모">' + (t ? '메모 있음' : '메모') + '</button>';
  }
  function memoHTML(sid, no) {
    var t = memoOf(sid, no);
    return '<div class="qmemo' + (t ? ' has' : '') + '"' + (t ? '' : ' hidden') + '>' +
      '<p class="qmemo-txt"><span class="mml">메모</span><span class="mmv">' + esc(t) + '</span></p>' +
      '<form class="qmemo-edit" hidden><input class="qmemo-in" type="text" maxlength="140" ' +
      'placeholder="이 문제 한 줄 메모" autocomplete="off" enterkeyhint="done" aria-label="한 줄 메모">' +
      '<span class="qmemo-act"><button type="submit" class="qmemo-save">저장</button>' +
      '<button type="button" class="qmemo-del">삭제</button></span></form></div>';
  }
  function paintStarMemo(qEl) {
    var sid = qEl.dataset.sid, no = qEl.dataset.no;
    var t = memoOf(sid, no), on = starOf(sid, no);
    var st = qEl.querySelector('.starbtn');
    if (st) { st.classList.toggle('on', on); st.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    var mb = qEl.querySelector('.memo-btn');
    if (mb) { mb.classList.toggle('on', !!t); mb.textContent = t ? '메모 있음' : '메모'; }
    var box = qEl.querySelector('.qmemo');
    if (!box) return;
    box.classList.toggle('has', !!t);
    var v = box.querySelector('.mmv');
    if (v) v.textContent = t;
    if (!box.classList.contains('editing')) box.hidden = !t;
  }
  function cardsOf(sid, no) {
    return document.querySelectorAll('.q[data-sid="' + sid + '"][data-no="' + no + '"]');
  }
  function setStar(sid, no, on) {
    if (!S.star[sid]) S.star[sid] = {};
    if (on) S.star[sid][no] = 1; else delete S.star[sid][no];
    var cards = cardsOf(sid, no);
    for (var i = 0; i < cards.length; i++) paintStarMemo(cards[i]);
    saveNow();
    syPush();
    updateChrome();
    if (S.wf === 3) applyFilters(S.sid);
    toast(on ? '★ 별표했어요 · ★ 탭에서 모아 볼 수 있어요' : '별표를 풀었어요');
  }
  function setMemo(sid, no, text, silent) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!S.memo[sid]) S.memo[sid] = {};
    if (text) S.memo[sid][no] = text; else delete S.memo[sid][no];
    var cards = cardsOf(sid, no);
    for (var i = 0; i < cards.length; i++) paintStarMemo(cards[i]);
    saveNow();
    syPush();
    if (!silent) toast(text ? '메모를 저장했어요' : '메모를 지웠어요');
  }
  var MEMOLOCK = 0, MEMOACT = 0;
  function openMemo(qEl) {
    var box = qEl.querySelector('.qmemo');
    if (!box) return;
    var others = APP.querySelectorAll('.qmemo.editing');
    for (var i = 0; i < others.length; i++) {
      if (others[i] === box) continue;
      var oq = others[i].closest('.q');
      if (oq) commitMemo(oq);
    }
    box.hidden = false;
    box.classList.add('editing');
    var form = box.querySelector('.qmemo-edit');
    if (form) form.hidden = false;
    var inp = box.querySelector('.qmemo-in');
    if (inp) inp.value = memoOf(qEl.dataset.sid, qEl.dataset.no);
    var btn = qEl.querySelector('.memo-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    if (inp) setTimeout(function () {
      try { inp.focus(); var l = inp.value.length; inp.setSelectionRange(l, l); } catch (e) { }
    }, 30);
  }
  function closeMemo(qEl) {
    var box = qEl.querySelector('.qmemo');
    if (!box || !box.classList.contains('editing')) return;
    MEMOLOCK = 1;
    box.classList.remove('editing');
    var form = box.querySelector('.qmemo-edit');
    if (form) form.hidden = true;
    var inp = box.querySelector('.qmemo-in');
    if (inp) inp.blur();
    var btn = qEl.querySelector('.memo-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    paintStarMemo(qEl);
    MEMOLOCK = 0;
  }
  function commitMemo(qEl) {
    if (MEMOLOCK) return;
    var inp = qEl.querySelector('.qmemo-in');
    if (!inp) return;
    var changed = String(inp.value).replace(/\s+/g, ' ').trim().slice(0, 140) !== memoOf(qEl.dataset.sid, qEl.dataset.no);
    setMemo(qEl.dataset.sid, qEl.dataset.no, inp.value, !changed);
    closeMemo(qEl);
  }

  function qHTML(sid, q, pre) {
    var n = pad3(q.no), p = pre || '';
    var h = [];
    h.push('<article class="q" id="' + p + sid + '-q' + n + '" data-sid="' + sid + '" data-no="' + q.no + '" data-ans="' + q.ans + '">');
    /* 좌: 문제 */
    h.push('<div class="qmain">');
    h.push('<div class="qhead">');
    h.push('<div class="qh1"><span class="pnum"><span class="z">' + n.slice(0, 2) +
      '</span><span class="r">' + n.slice(2) + '</span></span>' +
      (q.tag ? '<span class="qtag">' + q.tag + '</span>' : '') +
      '<span class="qhx">' + starHTML(sid, q.no) + memoBtnHTML(sid, q.no) + '</span></div>');
    h.push('<div class="qh2">' + stepsHTML(sid, q.no) + '<span class="qmeta"></span></div>');
    h.push('</div>');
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
      '<span class="n">다시 확인해 보세요 ✕</span><span class="hint">오른쪽 <b>해설 보기</b>에서 풀이를 확인하세요</span>' +
      '<span class="vact" hidden><span class="vt2">오답 목록에서 뺄까요?</span>' +
      '<button type="button" class="vclr">해제</button><button type="button" class="vkeep">유지</button></span></div>');
    h.push(memoHTML(sid, q.no));
    h.push('</div>');
    /* 우: 해설 카드 */
    h.push('<div class="qside"><details class="sol"><summary>' +
      '<span class="sumico" aria-hidden="true"></span>' +
      '<span class="sumlbl"><span class="lbl-o">해설 보기</span><span class="lbl-c">해설 접기</span></span>' +
      '<span class="sumhint">정답 · 단계별 풀이 · POINT · 영상 풀이</span>' +
      '</summary><div class="solbody">');
    h.push('<div class="ansbar"><span class="al">정답</span><span class="an">' + MARK[q.ans - 1] +
      '</span><span class="av">' + (q.ansval || '') + '</span></div>');
    (q.steps || []).forEach(function (st, i) { h.push(stepHTML(i + 1, st)); });
    if (q.point) h.push('<div class="point"><span class="pl">POINT</span>' + q.point + '</div>');
    if (q.note) h.push('<div class="note">' + q.note + '</div>');
    h.push('<a class="vlink" href="' + q.video + '" target="_blank" rel="noopener">' +
      '<span class="pl">▶</span><span class="vt">소현쌤 영상 풀이 바로 보기</span>' +
      '<span class="tm">' + q.vt + '</span></a>');
    h.push('</div></details></div>');
    h.push('</article>');
    return h.join('');
  }

  function bookHTML(s) {
    var head = '<header class="pagehead">' +
      '<div class="pkick">전기기사 필기 · ' + esc(s.name) + ' · 아이패드 가로모드</div>' +
      '<h1>' + esc(s.name) + ' 핵심 기출<em>' + s.count + '문제</em></h1>' +
      '<p class="pmeta"><span class="pmlive" data-sid="' + s.id + '">1회독 0/' + s.count + '</span> · PART 1–' +
      s.parts.length + ' · 도표 ' + s.figs + '장 · 전 범위</p>' +
      '<p class="phint">보기 ①~④를 탭하면 바로 채점되고, <b>해설 보기</b>를 누르면 오른쪽 칸에 정답과 단계별 풀이가 펼쳐집니다. ' +
      '문제 위 <b>1~5 회독 칸</b>을 눌러 그 문제의 회독을 표시하고(최대 5회독), 왼쪽에서 과목·PART·문항 번호로 바로 이동할 수 있습니다.</p></header>';
    var parts = s.parts.map(function (p) {
      var qs = DATA[s.id].filter(function (q) { return q.part === p.k; });
      return '<section class="part" id="' + s.id + '-p' + p.k + '" data-k="' + p.k + '">' +
        '<div class="parthead"><span class="pk">PART ' + p.k + '</span><span class="pt">' + p.title + '</span>' +
        '<span class="pr">' + pad3(p.frm) + '–' + pad3(p.to) + ' · ' + p.count + '문제' +
        '<span class="pp" data-pk="' + p.k + '"></span></span></div>' +
        (p.sub ? '<div class="psub">' + p.sub + '</div>' : '') +
        qs.map(function (q) { return qHTML(s.id, q); }).join('') + '</section>';
    }).join('');
    return '<div class="book" data-sid="' + s.id + '" data-count="' + s.count + '">' + head +
      '<div class="wempty" hidden>이 과목엔 아직 틀린 문제가 없어요. 문제를 풀어 틀리면 자동으로 모아 둘게요.</div>' +
      parts + '</div>';
  }

  function subjectOf(sid) {
    for (var i = 0; i < SUBJ.length; i++) if (SUBJ[i].id === sid) return SUBJ[i];
    return null;
  }
  function activePart(sid) {
    var p = S.part[sid];
    return (p === undefined || p === null) ? 'all' : p;
  }

  /* ══════════════════════════════════════════════════════════
     🎯 오늘의 공부 — today.json 이 정한 하루 분량만 화면에 남기는 모드
     · today.json 이 없거나 과목·범위가 틀렸으면 아무 흔적 없이 기존 525 그대로
     · 기존 필터(Skip·틀린·★)와 똑같이 '화면에서 숨김'만 하므로
       정답 기록·회독·별표·메모·Firebase 동기화에는 손대지 않는다
     ══════════════════════════════════════════════════════════ */
  var TODAY = null;
  var TD = { on: 0, sid: '', frm: 0, to: 0, parts: {} };
  var WDAY = ['일', '월', '화', '수', '목', '금', '토'];

  function tdIn(no) { return no >= TD.frm && no <= TD.to; }
  function tdDateLabel(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return String(s || '');
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return m[1] + '. ' + (+m[2]) + '. ' + (+m[3]) + ' (' + WDAY[d.getDay()] + ')';
  }
  function tdPartNo(n) { return ('0' + n).slice(-2); }
  function tdRangeQs(sid, frm, to) {
    return (DATA[sid] || []).filter(function (q) { return q.no >= frm && q.no <= to; });
  }
  function tdDone(sid, frm, to) {
    var map = S.ans[sid] || {}, qs = tdRangeQs(sid, frm, to), n = 0;
    for (var i = 0; i < qs.length; i++) if (map[qs[i].no]) n++;
    return n;
  }
  function tdTitleSub(t) { return String(t.title || '').replace(/^PART\s+\d+\s*·\s*/, ''); }
  function tdIsToday() {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(TODAY && TODAY.date || ''));
    if (!m) return true;                    /* 날짜가 없으면 가리지 않는다 */
    var d = new Date();
    return d.getFullYear() === +m[1] && d.getMonth() + 1 === +m[2] && d.getDate() === +m[3];
  }
  /* 배너 첫 줄 — 오늘 분량이면 TODAY, 날짜가 지났으면 지난 범위로 표시 */
  function tdKick() {
    return tdIsToday() ? ('TODAY · ' + tdDateLabel(TODAY.date)) : (tdDateLabel(TODAY.date) + ' · 지난 범위');
  }
  function tdFmt(s) { return esc(s).replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>'); }   /* V_L → V<sub>L</sub> */

  /* today.json — 실패해도 앱은 그대로 뜨다(기능만 숨김) */
  function loadToday() {
    return fetch('today.json?t=' + Date.now(), { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; })
      .then(function (t) {
        TODAY = null;
        if (!t || typeof t !== 'object') return null;
        var sid = String(t.subject || '');
        var frm = +t.frm, to = +t.to;
        if (!subjectOf(sid) || !(frm >= 1) || !(to >= frm)) return null;
        if (!tdRangeQs(sid, frm, to).length) return null;      /* 범위에 문제가 없으면 배너를 안 띄운다 */
        var o = {
          date: String(t.date || ''), subject: sid, part: +t.part || 0,
          title: String(t.title || ''), frm: frm, to: to,
          summary: Array.isArray(t.summary) ? t.summary.map(function (x) { return String(x); }) : []
        };
        TODAY = o;
        return o;
      });
  }

  /* 상단 배너 */
  function paintTodayProgress(sid) {
    if (todayCard && TODAY && !TD.on) {
      var b = todayCard.querySelector('.tpr b');
      if (b) b.textContent = tdDone(TODAY.subject, TODAY.frm, TODAY.to);
    }
    if (TD.on && TD.sid === sid) {
      var th = root.querySelector('.book[data-sid="' + sid + '"] .tday .tm b');
      if (th) th.textContent = tdDone(sid, TD.frm, TD.to) + '/' + tdRangeQs(sid, TD.frm, TD.to).length;
    }
  }

  function renderTodayCard() {
    if (!todayCard) return;
    if (!TODAY) { todayCard.hidden = true; todayCard.innerHTML = ''; return; }
    var s = subjectOf(TODAY.subject);
    if (!s) { todayCard.hidden = true; return; }
    var qs = tdRangeQs(TODAY.subject, TODAY.frm, TODAY.to);
    var done = tdDone(TODAY.subject, TODAY.frm, TODAY.to);
    var sub = tdTitleSub(TODAY) || (TODAY.part ? ('PART ' + tdPartNo(TODAY.part)) : '');
    todayCard.innerHTML =
      '<button type="button" class="tcard" id="tcard" aria-label="오늘의 공부 — ' + esc(s.name) + ' ' +
        esc(sub) + ' ' + qs.length + '문항 보기">' +
        '<span class="temo" aria-hidden="true">🎯</span>' +
        '<span class="tbd">' +
          '<span class="tkick">' + esc(tdKick()) + '</span>' +
          '<span class="tt">오늘의 공부 · ' + esc(s.name) + (TODAY.part ? ' PART ' + tdPartNo(TODAY.part) : '') + '</span>' +
          '<span class="tsub">' + esc(sub) + ' · ' + qs.length + '문항 · #' + pad3(TODAY.frm) + '–#' + pad3(TODAY.to) + '</span>' +
        '</span>' +
        '<span class="tct">' +
          '<span class="tpr"><b>' + done + '</b>/' + qs.length + '</span>' +
          '<span class="tgo">시작 <i>→</i></span>' +
        '</span>' +
      '</button>';
    todayCard.hidden = !!TD.on;
  }

  /* 과목 책 안에 넣는 오늘의 이론 카드(문제 목록 바로 위) */
  function buildTodayHead() {
    if (!TODAY) return;
    var book = root.querySelector('.book[data-sid="' + TODAY.subject + '"]');
    if (!book) return;
    var s = subjectOf(TODAY.subject);
    var qs = tdRangeQs(TODAY.subject, TODAY.frm, TODAY.to);
    var done = tdDone(TODAY.subject, TODAY.frm, TODAY.to);
    var sec = document.createElement('section');
    sec.className = 'tday';
    sec.id = 'tday';
    sec.hidden = true;
    sec.innerHTML =
      '<div class="thd">' +
        '<div class="tk">🎯 오늘의 공부 · ' + esc(tdKick()) + '</div>' +
        '<h2>' + esc(TODAY.title || ('PART ' + tdPartNo(TODAY.part))) + '</h2>' +
        '<p class="tm">' + esc(s.name) + ' 전체 ' + s.count + '문제 중 오늘은 #' + pad3(TODAY.frm) + '–#' +
          pad3(TODAY.to) + ' · ' + qs.length + '문항 · 진행 <b>' + done + '/' + qs.length + '</b></p>' +
      '</div>' +
      (TODAY.summary.length
        ? '<div class="tsum"><div class="tsumhd">오늘의 핵심 이론</div><ol>' +
          TODAY.summary.map(function (x) { return '<li>' + tdFmt(x) + '</li>'; }).join('') +
          '</ol></div>'
        : '') +
      '<div class="tfoot">' +
        '<button type="button" class="tback" id="tback">← 전체 ' + s.count + '문제 보기</button>' +
        '<span class="tnote">풀이·별표·메모는 그대로 저장돼요</span>' +
      '</div>';
    var ph = book.querySelector('.pagehead');
    if (ph && ph.nextSibling) book.insertBefore(sec, ph.nextSibling);
    else book.appendChild(sec);
  }

  function enterToday() {
    if (!TODAY) return;
    var sid = TODAY.subject;
    TD.on = 1; TD.sid = sid; TD.frm = TODAY.frm; TD.to = TODAY.to;
    TD.parts = {};
    tdRangeQs(sid, TD.frm, TD.to).forEach(function (q) { TD.parts[q.part] = 1; });
    S.wf = 0;                                   /* 오늘 보기는 항상 '전체'에서 시작 */
    if (S.wr) exitWrongView(true);
    showSubject(sid, false);
    applyPart(sid, TODAY.part || 'all', false);
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (book) {
      book.classList.add('today-on');
      var th = book.querySelector('.tday');
      if (th) th.hidden = false;
    }
    if (todayCard) todayCard.hidden = true;
    updateChrome();
    applyFilters(sid);
    var top = book && book.querySelector('.tday');
    if (top) {
      var y = top.getBoundingClientRect().top + (window.pageYOffset || 0) - 6;
      window.scrollTo(0, Math.max(0, y));
    }
    save();
    toast('🎯 오늘의 공부 · ' + subjectOf(sid).name + (TODAY.part ? ' PART ' + tdPartNo(TODAY.part) : '') +
      ' · ' + tdRangeQs(sid, TD.frm, TD.to).length + '문항만 보는 중');
  }

  function exitToday(scrollTop) {
    if (!TD.on) return;
    var sid = TD.sid;
    TD.on = 0;
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (book) {
      book.classList.remove('today-on');
      var th = book.querySelector('.tday');
      if (th) th.hidden = true;
    }
    if (todayCard) todayCard.hidden = !TODAY;
    applyPart(sid, 'all', false);
    updateChrome();
    applyFilters(sid);
    if (scrollTop !== false && sid === S.sid) {
      var ph = book && book.querySelector('.pagehead');
      if (ph) ph.scrollIntoView({ block: 'start' });
    }
  }

  /* ── 사이드바 ── */
  function buildSubjbar() {
    ssubj.innerHTML = SUBJ.map(function (s) {
      return '<button type="button" class="sb" data-sid="' + s.id + '">' + esc(s.name) +
        '<span class="n">' + s.count + '</span></button>';
    }).join('');
  }

  function buildNav(s) {
    var cur = activePart(s.id);
    sall.classList.toggle('on', cur === 'all');
    if (sallp) sallp.textContent = progOf(s.id).done + '/' + s.count;
    snav.innerHTML = s.parts.map(function (p) {
      var qs = DATA[s.id].filter(function (q) { return q.part === p.k; });
      var chips = qs.map(function (q) {
        return '<a class="sq" href="#" data-no="' + q.no + '">' + q.no + '</a>';
      }).join('');
      return '<div class="sp"><a class="srow' + (cur === p.k ? ' on' : '') + '" href="#" data-k="' + p.k + '">' +
        '<span class="sk">PART ' + p.k + '</span><span class="sr">' + pad3(p.frm) + '–' + pad3(p.to) +
        '<span class="sw" data-k="' + p.k + '"></span></span>' +
        '<span class="stt">' + p.title + '</span></a><div class="sqs">' + chips + '</div></div>';
    }).join('');
    chiprow.innerHTML = '<span class="chiplbl">PART</span>' +
      '<a href="#" data-k="all"' + (cur === 'all' ? ' class="on"' : '') + '>전체</a>' +
      s.parts.map(function (p) {
        return '<a href="#" data-k="' + p.k + '"' + (cur === p.k ? ' class="on"' : '') + '>' + p.k + '</a>';
      }).join('');    markChips(s.id);
    markParts(s.id);
  }

  function markChips(sid) {
    var map = S.ans[sid] || {}, wl = S.wl[sid] || {};
    var chips = snav.querySelectorAll('.sq');
    for (var i = 0; i < chips.length; i++) {
      var no = chips[i].dataset.no;
      chips[i].classList.toggle('done', !!map[no]);
      chips[i].classList.toggle('bad', !!wl[no]);
    }
  }

  function markParts(sid) {
    var sws = snav.querySelectorAll('.sw');
    for (var i = 0; i < sws.length; i++) {
      var pg = partProg(sid, +sws[i].dataset.k);
      sws[i].textContent = '· ' + pg.done + '/' + pg.total + (pg.wrong ? '\u00a0✕' + pg.wrong : '');
      sws[i].classList.toggle('done', pg.total > 0 && pg.done >= pg.total);
      sws[i].classList.toggle('bad', pg.wrong > 0);
    }
  }

  function updatePartHeads(sid) {
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return;
    var pps = book.querySelectorAll('.pp');
    for (var i = 0; i < pps.length; i++) {
      var pg = partProg(sid, +pps[i].dataset.pk);
      pps[i].textContent = pg.done + '/' + pg.total;
      pps[i].classList.toggle('done', pg.total > 0 && pg.done >= pg.total);
      pps[i].classList.toggle('bad', pg.wrong > 0);
    }
    var live = book.querySelector('.pmlive');
    if (live) {
      var p = progOf(sid);
      live.textContent = rndOf(sid) + '회독 ' + p.done + '/' + p.total + (p.wrong ? ' · 오답 ' + p.wrong : '');
    }
  }

  /* ── 필터 ── */
  function applyFilters(sid) {
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return;
    var k = activePart(sid), wf = (S.wf && sid === S.sid) ? S.wf : 0;
    var td = (TD.on && sid === TD.sid) ? TD : null;   /* 오늘의 공부 중이면 그 범위 밖은 숨김 */
    var secs = book.querySelectorAll('.part');
    for (var i = 0; i < secs.length; i++) {
      var sec = secs[i];
      var pk = +sec.dataset.k;
      var showPart = td ? !!td.parts[pk] : (k === 'all' || pk === k);
      var qs = sec.querySelectorAll('.q'), any = 0;
      for (var j = 0; j < qs.length; j++) {
        var no = +qs[j].dataset.no;
        var hide;
        if (wf === 3) hide = !starOf(sid, no);              /* ★ 탭은 빼둔(Skip) 문제도 함께 보여 준다 */
        else hide = (wf === 1 && !inWl(sid, no)) ||
                    (wf === 2 ? !inSkip(sid, no) : inSkip(sid, no));   /* Skip한 문제는 전체·틀린에서 숨김 */
        if (td && !tdIn(no)) hide = true;
        if (qs[j].classList.contains('hide') !== hide) qs[j].classList.toggle('hide', hide);
        if (!hide) any = 1;
      }
      sec.classList.toggle('hide', !(showPart && (!wf || any)));
    }
  }

  function applyPart(sid, k, scroll) {
    S.part[sid] = k;
    applyFilters(sid);
    if (sid === S.sid) {
      buildNav(subjectOf(sid));
      if (scroll) {
        var book = root.querySelector('.book[data-sid="' + sid + '"]');
        var target = k === 'all' ? book.querySelector('.pagehead') : book.querySelector('.part[data-k="' + k + '"]');
        if (target) target.scrollIntoView({ block: 'start' });
      }
    }
    save();
  }

  function setFilter(w) {
    S.wf = (w === 1 || w === 2 || w === 3) ? w : 0;
    if (S.wr) exitWrongView(true);
    applyFilters(S.sid);
    updateChrome();
    save();
    if (S.wf === 1) {
      var pg = progOf(S.sid);
      toast(pg.wrong ? ('틀린문제만 보는 중 · ' + pg.wrong + '문제')
        : (TD.on ? '오늘 범위엔 아직 틀린 문제가 없어요' : '이 과목엔 아직 틀린 문제가 없어요'));
    } else if (S.wf === 2) {
      var ns = skipCount(S.sid);
      toast(ns ? ('Skip한 문제만 보는 중 · ' + ns + '문제') : '이 과목엔 Skip한 문제가 없어요 · 문제 오른쪽 Skip을 눌러 보세요');
    } else if (S.wf === 3) {
      var nst = starCount(S.sid);
      toast(nst ? ('★ 별표한 문제만 보는 중 · ' + nst + '문제') : '이 과목엔 별표한 문제가 없어요 · 문제 오른쪽 ☆를 눌러 보세요');
    }
  }

  /* ── 채점 ── */
  function paint(qEl, i) {
    var ans = +qEl.dataset.ans;
    var btns = qEl.querySelectorAll('.ch');
    for (var b = 0; b < btns.length; b++) {
      var n = +btns[b].dataset.i, sel = n === i;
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
    var vact = qEl.querySelector('.vact');
    if (vact) vact.hidden = true;
  }

  function paintMeta(qEl) {
    var el = qEl.querySelector('.qmeta');
    if (el) el.innerHTML = metaHTML(qEl.dataset.sid, qEl.dataset.no, qEl.id.indexOf('w-') === 0);
    paintSteps(qEl);
    paintStarMemo(qEl);
  }

  /* 회독 칸 클릭: 누르면 그 회독수로, 같은 마지막 칸을 다시 누르면 한 칸 줄어든다 */
  function stepClick(btn) {
    var qEl = btn.closest('.q');
    if (!qEl) return;
    var sid = qEl.dataset.sid, no = qEl.dataset.no;
    var cur = rqOf(sid, no), c = +btn.dataset.r;
    var reset = (c !== cur && c > cur);        /* 회독을 새로 체크한 경우 */
    var next = setRq(sid, no, (c === cur) ? c - 1 : c);
    if (reset && S.wr) {                       /* 오답 모아보기에서 체크하면 오답 목록에서 바로 사라짐 */
      clearWrong(sid, no, null, true);
      toast('오답 목록에서 뺐어요 · 회독 ' + next + ' 표시 · 누적 오답 기록은 유지');
      return;
    }
    if (next >= RMAX) toast('★ 5회독 마스터 · 이 문제는 최대 회독을 채웠어요');
    else if (next === 0) toast('회독 표시를 지웠어요');
    else if (reset) toast(next + '회독으로 표시 · 이번 회독 보기 선택을 지웠어요');
    else toast(next + '회독으로 표시했어요');
  }

  function pick(btn) {
    var qEl = btn.closest('.q');
    if (!qEl) return;
    var sid = qEl.dataset.sid, no = qEl.dataset.no, i = +btn.dataset.i, ans = +qEl.dataset.ans;
    if (!S.ans[sid]) S.ans[sid] = {};
    var first = !S.ans[sid][no];      /* 이번 회독에서 처음 고른 답이면 누적 오답 횟수를 올린다 */
    S.ans[sid][no] = i;
    if (first) {
      /* 처음 풀면 최소 1회독을 자동으로 채운다(이미 2회독 이상 표시돼 있으면 그대로 둔다) */
      if (!S.tries[sid]) S.tries[sid] = {};
      if (!(S.tries[sid][no] > 0)) S.tries[sid][no] = 1;
    }
    if (i !== ans) {
      if (first) {
        if (!S.wcnt[sid]) S.wcnt[sid] = {};
        S.wcnt[sid][no] = (S.wcnt[sid][no] || 0) + 1;
      }
      if (!S.wl[sid]) S.wl[sid] = {};
      S.wl[sid][no] = 1;
    }
    paint(qEl, i);
    paintMeta(qEl);
    var vact = qEl.querySelector('.vact');
    if (vact) vact.hidden = !(i === ans && inWl(sid, no));
    updateChrome();
    saveNow();
    syPush();
  }

  function clearWrong(sid, no, qEl, silent) {
    var m = S.wl[sid];
    if (m) delete m[no];
    if (qEl) {
      paintMeta(qEl);
      var vact = qEl.querySelector('.vact');
      if (vact) vact.hidden = true;
    }
    if (S.wf) applyFilters(S.sid);
    updateChrome();
    syncWrongView();
    saveNow();
    syPush();
    if (!silent) toast('오답 목록에서 뺐어요 · 다시 틀리면 또 담겨요');
  }

  /* Skip: 쉬운 문제는 기본 목록(전체·틀린)에서 빼고 Skip 탭에만 모아 둔다 */
  function setSkip(sid, no, on) {
    if (!S.skip[sid]) S.skip[sid] = {};
    if (on) S.skip[sid][no] = 1; else delete S.skip[sid][no];
    var cards = document.querySelectorAll('.q[data-sid="' + sid + '"][data-no="' + no + '"]');
    for (var i = 0; i < cards.length; i++) paintMeta(cards[i]);
    saveNow();
    syPush();
    applyFilters(S.sid);
    updateChrome();
    toast(on ? 'Skip 했어요 · Skip 탭에서 다시 꺼낼 수 있어요' : 'Skip을 풀었어요 · 목록에 다시 보여요');
  }

  function paintAll(sid) {
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return;
    var map = S.ans[sid] || {};
    var qs = book.querySelectorAll('.q');
    for (var i = 0; i < qs.length; i++) {
      var v = map[qs[i].dataset.no];
      if (v) paint(qs[i], v);
      paintMeta(qs[i]);
    }
  }

  /* ── 회독 ── */
  function adjRound(d) {
    if (S.wr) return;
    var sid = S.sid, r = rndOf(sid) + d;
    if (r < 1) r = 1;
    if (r > RMAX) { toast('회독은 최대 5회독까지예요'); return; }
    if (r === rndOf(sid)) return;
    S.rnd[sid] = r;
    updateChrome();
    saveNow();
    syPush();
    toast('회독 수를 ' + r + '회독으로 조정했어요');
  }

  function nextRound() {
    if (S.wr) return;
    var sid = S.sid, s = subjectOf(sid), r = rndOf(sid), pg = progOf(sid);
    if (r >= RMAX) { toast('5회독이 최대예요 · 더는 늘릴 수 없어요'); return; }
    var msg = '‘' + s.name + '’ ' + (r + 1) + '회독을 시작할까요?\n\n' +
      '· 지금 회독(' + r + '회독) 풀이 ' + pg.done + '/' + pg.total + ' → 보기 선택만 초기화\n' +
      '· 문제별 누적 풀이·오답 기록은 그대로 유지\n' +
      '· 틀린문제 모아보기 ' + pg.wrong + '문제도 그대로 남아 있어요';
    if (!window.confirm(msg)) return;
    S.rnd[sid] = r + 1;
    S.ans[sid] = {};
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    var qs = book.querySelectorAll('.q');
    for (var i = 0; i < qs.length; i++) paint(qs[i], 0);
    updateChrome();
    saveNow();
    syPush();
    toast((r + 1) + '회독을 시작했어요 · 오답 ' + pg.wrong + '개는 그대로 유지');
    var head = book.querySelector('.pagehead');
    if (head) window.scrollTo({ top: Math.max(0, head.getBoundingClientRect().top + window.pageYOffset), behavior: 'smooth' });
  }

  /* ── 틀린문제 모아보기 ── */
  function emptyWrongHTML() {
    return '<header class="whead"><div class="wkick">5과목 통합</div><h1>틀린문제 모아보기</h1></header>' +
      '<div class="wempty wbig">아직 담긴 오답이 없어요.<br>' +
      '문제를 풀어 <b>틀리면 자동으로</b> 이곳에 모입니다.<br>' +
      '<button type="button" class="wgo">문제 풀러 가기</button></div>';
  }

  function renderWrongView() {
    var groups = [], tot = 0;
    SUBJ.forEach(function (s) {
      var qs = (DATA[s.id] || []).filter(function (q) { return inWl(s.id, q.no); });
      if (!qs.length) return;
      tot += qs.length;
      groups.push('<section class="wgroup" data-sid="' + s.id + '"><div class="wghead">' +
        '<span class="wgk">' + esc(s.name) + '</span><span class="wgn">' + qs.length + '문제</span></div>' +
        qs.map(function (q) { return qHTML(s.id, q, 'w-'); }).join('') + '</section>');
    });
    if (!tot) { wview.innerHTML = emptyWrongHTML(); return; }
    wview.innerHTML = '<header class="whead"><div class="wkick">5과목 통합 · ' + tot + '문제</div>' +
      '<h1>틀린문제 모아보기</h1>' +
      '<p class="whint">틀렸던 문제만 모았습니다. 맞히면 <b>바로 뺄지</b> 물어보고, <b>오답 해제</b>를 누르면 목록에서 빠져요. ' +
      '해제해도 누적 오답 횟수는 그대로 남습니다.</p></header>' + groups.join('');
    var qs = wview.querySelectorAll('.q');
    for (var i = 0; i < qs.length; i++) {
      var v = (S.ans[qs[i].dataset.sid] || {})[qs[i].dataset.no];
      if (v) paint(qs[i], v);
      paintMeta(qs[i]);
    }
  }

  function syncWrongView() {
    if (!S.wr || !wview || wview.hidden) return;
    var cards = wview.querySelectorAll('.q');
    for (var i = 0; i < cards.length; i++) {
      var q = cards[i];
      if (inWl(q.dataset.sid, q.dataset.no)) continue;
      var grp = q.closest('.wgroup');
      q.parentNode.removeChild(q);
      if (grp && !grp.querySelector('.q')) grp.parentNode.removeChild(grp);
    }
    var left = wview.querySelectorAll('.q').length;
    if (!left) { wview.innerHTML = emptyWrongHTML(); return; }
    var lk = wview.querySelector('.wkick');
    if (lk) lk.textContent = '5과목 통합 · ' + left + '문제';
  }

  function openWrongView() {
    S.wr = 1;
    root.hidden = true;
    wview.hidden = false;
    renderWrongView();
    updateChrome();
    window.scrollTo(0, 0);
    save();
  }

  function exitWrongView(keepScroll) {
    if (!S.wr) return;
    S.wr = 0;
    wview.hidden = true;
    root.hidden = false;
    updateChrome();
    applyFilters(S.sid);
    if (!keepScroll) window.scrollTo(0, S.y[S.sid] || 0);
    save();
  }

  /* ── 크롬 갱신 ── */
  function updateChrome() {
    if (!ready) return;
    var sid = S.sid, s = subjectOf(sid), tot = totalWrong();
    var btns = ssubj.querySelectorAll('.sb');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i], n = wrongCount(b.dataset.sid), bd = b.querySelector('.wb');
      if (n) {
        if (!bd) { bd = document.createElement('i'); bd.className = 'wb'; b.appendChild(bd); }
        bd.textContent = n;
      } else if (bd) { b.removeChild(bd); }
    }
    if (wnEl) wnEl.textContent = tot;
    var r = rndOf(sid), pg = progOf(sid), top = r >= RMAX;
    if (rnumEl) rnumEl.textContent = r;
    var plusBtn = rnorm.querySelector('.rst[data-d="1"]');
    if (plusBtn) { plusBtn.classList.toggle('off', top); plusBtn.setAttribute('aria-disabled', top ? 'true' : 'false'); }
    var minusBtn = rnorm.querySelector('.rst[data-d="-1"]');
    if (minusBtn) { minusBtn.classList.toggle('off', r <= 1); minusBtn.setAttribute('aria-disabled', r <= 1 ? 'true' : 'false'); }
    var nbBtn = $('nextbtn');
    if (nbBtn) { nbBtn.classList.toggle('off', top); nbBtn.setAttribute('aria-disabled', top ? 'true' : 'false'); }
    if (rprogEl) rprogEl.textContent = pg.done + '/' + pg.total;
    if (pbarEl) pbarEl.style.width = pg.total ? (pg.done / pg.total * 100).toFixed(1) + '%' : '0%';
    if (fwcntEl) fwcntEl.textContent = pg.wrong;
    var fscntEl = $('fscnt');
    if (fscntEl) fscntEl.textContent = skipCount(sid);
    var fstcntEl = $('fstcnt');
    if (fstcntEl) fstcntEl.textContent = starCount(sid);
    if (sallp) sallp.textContent = pg.done + '/' + pg.total;
    markChips(sid);
    markParts(sid);
    updatePartHeads(sid);
    paintTodayProgress(sid);
    if (S.wr) {
      rnorm.hidden = true; rwrong.hidden = false;
      if (rwcntEl) rwcntEl.textContent = tot + '문제';
      var pb0 = APP.querySelector('.rpanel .pbar');
      if (pb0) pb0.hidden = true;
      if (chiprow) chiprow.hidden = true;
      return;
    }
    rnorm.hidden = false; rwrong.hidden = true;
    var pb1 = APP.querySelector('.rpanel .pbar');
    if (pb1) pb1.hidden = false;
    if (chiprow) chiprow.hidden = false;
    var fbs = rnorm.querySelectorAll('.fb');
    for (var j = 0; j < fbs.length; j++) fbs[j].classList.toggle('on', (+fbs[j].dataset.w) === S.wf);
    if (ntEl) ntEl.textContent = (r >= RMAX) ? '최대 5회독' : ((r + 1) + '회독');
    var emp = root.querySelector('.book[data-sid="' + sid + '"] .wempty');
    if (emp) {
      /* 틀린 탭이 비는 경우는 두 가지 — 틀린 문제가 아직 없을 때, 아니면 틀린 문제를 모두 Skip 했을 때 */
      var scoped = (TD.on && TD.sid === sid);
      var inTd = function (no) { return !scoped || tdIn(+no); };
      var wrongN = 0, wopen = 0, wlMap = S.wl[sid] || {};
      for (var wk in wlMap) if (wlMap[wk] && inTd(wk)) { wrongN++; if (!inSkip(sid, wk)) wopen++; }
      var starN = 0, stMap = S.star[sid] || {};
      for (var sk in stMap) if (stMap[sk] && inTd(sk)) starN++;
      var none = (S.wf === 1 && wrongN === 0);
      var allSkipped = (S.wf === 1 && wrongN > 0 && wopen === 0);
      var starNone = (S.wf === 3 && starN === 0);
      emp.innerHTML = allSkipped
        ? '틀린 문제는 모두 <b>Skip</b>해 두었어요.<br>‘Skip’ 탭에서 다시 볼 수 있어요.'
        : (S.wf === 3
          ? (scoped
            ? '오늘 범위엔 아직 <b>별표</b>한 문제가 없어요.<br>문제 위 헤더의 <b>☆</b>를 누르면 중요 문제로 표시돼요.'
            : '아직 <b>별표</b>한 문제가 없어요.<br>문제 위 헤더의 <b>☆</b>를 누르면 중요 문제로 표시돼요.')
          : (scoped ? '오늘 범위엔' : '이 과목엔') + ' 아직 틀린 문제가 없어요.<br>문제를 풀어 틀리면 자동으로 모아 둘게요.');
      emp.hidden = !(none || allSkipped || starNone);
    }
  }

  /* ── 과목 전환 ── */
  function ensureTab(btn) {
    if (!btn || ssubj.scrollWidth <= ssubj.clientWidth + 1) return;
    var r = btn.getBoundingClientRect(), br = ssubj.getBoundingClientRect();
    if (r.left < br.left + 6) ssubj.scrollLeft += r.left - br.left - 6;
    else if (r.right > br.right - 6) ssubj.scrollLeft += r.right - br.right + 6;
  }

  function showSubject(sid, scroll) {
    if (!subjectOf(sid)) sid = SUBJ[0].id;
    if (S.wr) { S.wr = 0; wview.hidden = true; root.hidden = false; }
    S.sid = sid;
    var books = root.querySelectorAll('.book');
    for (var i = 0; i < books.length; i++) books[i].classList.toggle('on', books[i].dataset.sid === sid);
    var btns = ssubj.querySelectorAll('.sb'), cur = null;
    for (var j = 0; j < btns.length; j++) {
      var on = btns[j].dataset.sid === sid;
      btns[j].classList.toggle('on', on);
      if (on) cur = btns[j];
    }
    ensureTab(cur);
    buildNav(subjectOf(sid));
    applyFilters(sid);
    updateChrome();
    if (scroll) window.scrollTo(0, S.y[sid] || 0);
  }

  function gotoQ(no) {
    var el = root.querySelector('.book.on .q[data-no="' + no + '"]');
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    var chips = snav.querySelectorAll('.sq');
    for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('cur', chips[i].dataset.no === String(no));
  }

  function remember() {
    if (!ready || !S.sid) return;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    S.y[S.sid] = Math.round(y);
    if (S.wr) return;
    var book = root.querySelector('.book.on');
    if (book) {
      var qs = book.querySelectorAll('.q'), best = null, bestD = 1e9;
      for (var i = 0; i < qs.length; i++) {
        var d = Math.abs(qs[i].getBoundingClientRect().top - 70);
        if (d < bestD) { bestD = d; best = qs[i]; }
      }
      if (best) {
        S.no[S.sid] = +best.dataset.no;
        var chips = snav.querySelectorAll('.sq');
        for (var j = 0; j < chips.length; j++) chips[j].classList.toggle('cur', chips[j].dataset.no === best.dataset.no);
      }
    }
    save();
  }

  /* ── 이벤트 ── */
  function bind() {
    ssubj.addEventListener('click', function (e) {
      var b = e.target.closest('.sb');
      if (!b) return;
      if (TD.on) exitToday(false);          /* 다른 과목으로 넘어가면 오늘 보기는 끝 */
      if (b.dataset.sid === S.sid && !S.wr) return;
      remember();
      showSubject(b.dataset.sid, true);
    });

    sall.addEventListener('click', function (e) {
      e.preventDefault();
      if (S.wr) exitWrongView(true);
      if (TD.on) exitToday(false);
      applyPart(S.sid, 'all', true);
      remember();
    });

    snav.addEventListener('click', function (e) {
      var sq = e.target.closest('.sq');
      if (sq) {
        e.preventDefault();
        if (S.wr) exitWrongView(true);
        if (TD.on) exitToday(false);
        var s = subjectOf(S.sid);
        var no = +sq.dataset.no;
        var part = null;
        s.parts.forEach(function (p) { if (no >= p.frm && no <= p.to) part = p.k; });
        if (part !== null && activePart(S.sid) !== 'all' && activePart(S.sid) !== part) applyPart(S.sid, part, false);
        if (S.wf && !inWl(S.sid, no)) { S.wf = 0; applyFilters(S.sid); }
        gotoQ(no);
        remember();
        return;
      }
      var row = e.target.closest('.srow');
      if (row) {
        e.preventDefault();
        if (S.wr) exitWrongView(true);
        if (TD.on) exitToday(false);
        applyPart(S.sid, +row.dataset.k, true);
        remember();
      }
    });

    chiprow.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a) return;
      e.preventDefault();
      if (S.wr) exitWrongView(true);
      if (TD.on) exitToday(false);
      applyPart(S.sid, a.dataset.k === 'all' ? 'all' : +a.dataset.k, true);
      remember();
    });

    /* 🎯 오늘의 공부 — 상단 배너로 진입 · 이론 카드의 '전체 보기'로 복귀 */
    if (todayCard) todayCard.addEventListener('click', function (e) {
      if (e.target.closest('#tcard')) enterToday();
    });
    root.addEventListener('click', function (e) {
      if (e.target.closest('#tback')) exitToday(true);
    });

    var rp = document.querySelector('.rpanel');
    if (rp) rp.addEventListener('click', function (e) {
      var st = e.target.closest('.rst');
      if (st) { adjRound(+st.dataset.d); return; }
      var fb = e.target.closest('.fb');
      if (fb) { setFilter(+fb.dataset.w); return; }
      if (e.target.closest('#nextbtn')) { nextRound(); return; }
      if (e.target.closest('#wbtn')) { openWrongView(); return; }
      if (e.target.closest('#rback')) { exitWrongView(false); }
    });

    document.addEventListener('click', function (e) {
      if (!APP || !APP.contains(e.target)) return;   /* CBT 모드 클릭은 건드리지 않는다 */
      var sb = e.target.closest('.starbtn');
      if (sb) {
        var qs0 = sb.closest('.q');
        if (qs0) setStar(qs0.dataset.sid, qs0.dataset.no, !starOf(qs0.dataset.sid, qs0.dataset.no));
        return;
      }
      var mb = e.target.closest('.memo-btn');
      if (mb) {
        var qm = mb.closest('.q');
        if (qm) { if (qm.querySelector('.qmemo.editing')) closeMemo(qm); else openMemo(qm); }
        return;
      }
      var mdel = e.target.closest('.qmemo-del');
      if (mdel) {
        var qd = mdel.closest('.q');
        if (qd) { setMemo(qd.dataset.sid, qd.dataset.no, ''); closeMemo(qd); }
        return;
      }
      var rs = e.target.closest('.rsb');
      if (rs) { stepClick(rs); return; }
      var ch = e.target.closest('.ch');
      if (ch) { pick(ch); return; }
      var clr = e.target.closest('.wclr');
      if (clr) {
        var qEl = clr.closest('.q');
        if (qEl) clearWrong(qEl.dataset.sid, qEl.dataset.no, qEl);
        return;
      }
      var vc = e.target.closest('.vclr');
      if (vc) {
        var q2 = vc.closest('.q');
        if (q2) clearWrong(q2.dataset.sid, q2.dataset.no, q2);
        return;
      }
      var sk = e.target.closest('.skipbtn');
      if (sk) {
        var q3 = sk.closest('.q');
        if (q3) setSkip(q3.dataset.sid, q3.dataset.no, !inSkip(q3.dataset.sid, q3.dataset.no));
        return;
      }
      var dn = e.target.closest('.wdone');
      if (dn) {
        var q4 = dn.closest('.q');
        if (q4) clearWrong(q4.dataset.sid, q4.dataset.no, q4);
        return;
      }
      var vk = e.target.closest('.vkeep');
      if (vk) {
        var va = vk.closest('.vact');
        if (va) { va.hidden = true; toast('오답 목록에 그대로 두었어요'); }
        return;
      }
      var go = e.target.closest('.wgo');
      if (go) { exitWrongView(false); }
    });

    /* 한 줄 메모 — 엔터(제출)·포커스 해제로 즉시 저장 */
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (!f || !f.classList || !f.classList.contains('qmemo-edit')) return;
      if (!APP || !APP.contains(f)) return;          /* 📝 CBT 모드의 메모는 CBT 앱이 처리 */
      e.preventDefault();
      var q = f.closest('.q');
      if (q) commitMemo(q);
    });
    document.addEventListener('focusout', function (e) {
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('qmemo-in')) return;
      if (!APP || !APP.contains(t)) return;
      if (MEMOACT) return;                 /* 삭제 버튼을 누른 순간의 포커스 해제 — 버튼이 처리한다 */
      var q = t.closest('.q');
      if (q) commitMemo(q);
    });
    function memoAct(e) {
      var t = e.target;
      if (t && t.closest && t.closest('.qmemo-del')) {
        MEMOACT = 1;
        setTimeout(function () { MEMOACT = 0; }, 600);
      }
    }
    document.addEventListener('mousedown', memoAct, true);
    document.addEventListener('touchstart', memoAct, true);

    var stn = $('sbtn');
    if (stn) stn.addEventListener('click', openStat);
    var stx = $('statx');
    if (stx) stx.addEventListener('click', closeStat);
    var statEl = $('stat');
    if (statEl) statEl.addEventListener('click', function (e) {
      if (e.target === statEl) closeStat();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && statEl && !statEl.hidden) closeStat();
    });

    var st = 0;
    window.addEventListener('scroll', function () {
      if (st) return;
      st = setTimeout(function () { st = 0; remember(); }, 300);
    }, { passive: true });
    window.addEventListener('pagehide', function () {
      if (ready) { remember(); saveNow(); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') remember();
    });
  }

  /* ══════════════════════════════════════════════════════════
     📊 과목별 현황 — 이번 회독에 고른 답 기준 정답률 · 회독 분포 · Skip · ★
     ══════════════════════════════════════════════════════════ */
  function rateCls(r) { return r >= 60 ? 'ok' : (r >= 40 ? 'warn' : 'bad'); }
  function rateLabel(r) { return r >= 60 ? '합격권' : (r >= 40 ? '보완 필요' : '과락 주의'); }

  function statData() {
    var per = [], tot = { q: 0, att: 0, ok: 0, skip: 0, star: 0 }, dist = [0, 0, 0, 0, 0, 0];
    SUBJ.forEach(function (s) {
      var qs = DATA[s.id] || [], map = S.ans[s.id] || {}, att = 0, ok = 0;
      for (var i = 0; i < qs.length; i++) {
        var q = qs[i], v = +map[q.no] || 0;
        if (v) { att++; if (v === q.ans) ok++; }
        dist[rqOf(s.id, q.no)]++;
        if (inSkip(s.id, q.no)) tot.skip++;
        if (starOf(s.id, q.no)) tot.star++;
      }
      per.push({ name: s.name, total: qs.length, att: att, ok: ok });
      tot.q += qs.length; tot.att += att; tot.ok += ok;
    });
    tot.rate = tot.att ? tot.ok / tot.att * 100 : null;
    return { per: per, tot: tot, dist: dist };
  }

  function statHTML() {
    var d = statData(), t = d.tot, dist = d.dist, h = [], i, r;
    h.push('<div class="stgrid">');
    h.push('<div class="stnum"><b>' + t.q + '</b><span>총 문제</span></div>');
    h.push('<div class="stnum"><b>' + t.att + '</b><span>푼 문제 · 전체 ' +
      (t.q ? Math.round(t.att / t.q * 100) : 0) + '%</span></div>');
    h.push('<div class="stnum"><b>' + t.skip + '</b><span>Skip</span></div>');
    h.push('<div class="stnum star"><b>' + t.star + '</b><span>★ 별표</span></div>');
    h.push('</div>');

    /* 회독 진행 분포 */
    var marked = (dist[1] || 0) + (dist[2] || 0) + (dist[3] || 0) + (dist[4] || 0) + (dist[5] || 0);
    h.push('<section class="stblock"><h3>회독 진행 <em>1회독 이상 · 최대 5회독' +
      ((t.q && marked < t.q) ? ' · 미착수 ' + (t.q - marked) : '') + '</em></h3><div class="stdist' +
      (marked ? '' : ' none') + '">');
    for (r = 1; r <= RMAX; r++) {
      var w = t.q ? (dist[r] / t.q * 100) : 0;
      h.push('<i class="d' + r + '" style="width:' + w.toFixed(2) + '%" title="' + r + '회독 ' + dist[r] + '문제"></i>');
    }
    h.push('</div><div class="stleg">');
    for (r = 1; r <= RMAX; r++) h.push('<span class="d' + r + '"><b>' + dist[r] + '</b>' + r + '회독</span>');
    h.push('</div></section>');

    /* 과목별 정답률 */
    h.push('<section class="stblock"><h3>과목별 정답률 <em>이번 회독에 고른 답 기준</em></h3>');
    for (i = 0; i < d.per.length; i++) {
      var p = d.per[i], has = p.att > 0, rate = has ? p.ok / p.att * 100 : null, cls = has ? rateCls(rate) : 'none';
      h.push('<div class="strow">');
      h.push('<div class="sthead"><span class="stsub">' + esc(p.name) + '</span>');
      if (has) {
        h.push('<span class="stval">정답 <b>' + p.ok + '</b> / 풀이 <b>' + p.att + '</b><span class="stpct">' +
          Math.round(rate) + '%</span></span>');
        h.push('<span class="stbadge ' + cls + '">' + rateLabel(rate) + '</span>');
      } else {
        h.push('<span class="stval">— 미풀이 <b>0</b> / <b>' + p.total + '</b></span>');
        h.push('<span class="stbadge none">—</span>');
      }
      h.push('</div><div class="stbar' + (has ? '' : ' none') + '">');
      if (has) h.push('<i class="' + cls + '" style="width:' + Math.max(1, rate).toFixed(1) + '%"></i>');
      h.push('<span class="tm tm40" aria-hidden="true"></span><span class="tm tm60" aria-hidden="true"></span></div></div>');
    }
    h.push('</section>');

    /* 한 줄 판정 */
    var un = [], worst = null, minR = null;
    d.per.forEach(function (p) {
      if (!p.att) { un.push(p); return; }
      var rr = p.ok / p.att * 100;
      if (minR === null || rr < minR) { minR = rr; worst = p; }
    });
    var avg = t.rate, vc = 'warn', vtext;
    if (!t.att) { vc = 'none'; vtext = '아직 푼 문제가 없어요 · 문제를 풀면 과목별 정답률이 여기에 쌓여요.'; }
    else if (minR < 40) { vc = 'bad'; vtext = '<b>' + esc(worst.name) + ' ' + Math.round(minR) + '%</b> 과락 주의 · 평균 ' + Math.round(avg) + '%'; }
    else if (un.length) { vc = 'warn'; vtext = '평균 <b>' + Math.round(avg) + '%</b> · 미풀이 ' + un.length + '과목(' +
      un.slice(0, 3).map(function (p) { return esc(p.name); }).join('·') +
      (un.length > 3 ? ' 외 ' + (un.length - 3) : '') + ') → 판정 보류'; }
    else if (avg < 60) { vc = 'warn'; vtext = '평균 <b>' + Math.round(avg) + '%</b> · 전 과목 40% 이상이나 평균 60% 미만 → 보완 필요'; }
    else { vc = 'ok'; vtext = '평균 <b>' + Math.round(avg) + '%</b> · 전 과목 40% 이상 → <b>합격권</b>'; }
    h.push('<div class="stverdict ' + vc + '">' + vtext + '</div>');
    h.push('<p class="stnote">정답률 = 이번 회독에서 고른 답이 정답인 문항 ÷ 이번 회독에서 푼 문항 · 40% 미만 과락 주의 / 40~59% 보완 필요 / 60% 이상 합격권</p>');
    return h.join('');
  }

  function openStat() {
    var el = $('stat'), body = $('statbody');
    if (!el) return;
    if (body) body.innerHTML = statHTML();
    el.hidden = false;
    document.body.style.overflow = 'hidden';
    if (body) body.scrollTop = 0;
  }
  function closeStat() {
    var el = $('stat');
    if (!el || el.hidden) return;
    el.hidden = true;
    document.body.style.overflow = '';
  }

  /* ══════════════════════════════════════════════════════════
     실시간 동기화 — Firebase Realtime Database REST
     경로: exam_sync_v1/choi_exam  (코팅반 데이터와 완전히 분리된 경로만 사용)
     아이폰·아이패드 두 기기가 같은 진행 기록(rnd·ans·tries·wcnt·wl)을 공유한다.
       · 열기/포커스/온라인 복귀 → 원격 최신본 GET, updatedAt 비교 후 반영
       · EventSource(.json 스트리밍) → 다른 기기 변경을 1~2초 내 자동 반영
       · 상태 변경 → localStorage 즉시 + 420ms 디바운스 PUT
     ══════════════════════════════════════════════════════════ */
  var SYURL = 'https://hoho-a270e-default-rtdb.firebaseio.com/exam_sync_v1/choi_exam';
  var SYKEYS = ['rnd', 'ans', 'tries', 'wcnt', 'wl', 'skip', 'star', 'memo'];
  var SYQK = { ans: 1, tries: 1, wcnt: 1, wl: 1, skip: 1, star: 1, memo: 1 };   /* 문항번호 키를 쓰는 맵만 'q' 접두어로 감싼다 */
  var SYLK = LSKEY + '.sync';
  var SY = {
    upd: 0, dev: '', ready: false, es: null, badge: null, state: '',
    pushT: 0, lastPut: 0, pending: 0, applying: false, lastPull: 0
  };
  try { window.__examsync = SY; } catch (e) { }   /* 상태 점검용(읽기 전용 디버그 훅) */

  function syLoad() {
    try {
      var o = JSON.parse(localStorage.getItem(SYLK) || '{}');
      SY.upd = +o.upd || 0;
      SY.dev = o.dev || '';
    } catch (e) { /* 저장값이 깨졌으면 새 기기로 시작 */ }
    if (!SY.dev) SY.dev = 'd' + Math.random().toString(36).slice(2, 8);
    syMeta();
  }
  function syMeta() {
    try { localStorage.setItem(SYLK, JSON.stringify({ upd: SY.upd, dev: SY.dev })); } catch (e) { }
  }

  /* ── 상태 배지(상단 브랜드 줄 오른쪽) ── */
  function syBuildBadge() {
    var host = (APP && (APP.querySelector('.brand') || APP.querySelector('.sbrand'))) || document.body;
    var b = document.createElement('div');
    b.id = 'syncbadge';
    b.className = 'syncbadge conn';
    b.setAttribute('role', 'status');
    b.setAttribute('aria-live', 'polite');
    b.title = '아이폰·아이패드 진행 기록 실시간 동기화';
    b.innerHTML = '<i></i><span class="t">연결 중…</span>';
    host.appendChild(b);
    SY.badge = b;
    SY.state = 'conn';
  }
  function syBadge(st) {
    if (st === SY.state || !SY.badge) return;
    SY.state = st;
    var lbl = { saved: '동기화됨', saving: '저장 중…', off: '오프라인', conn: '연결 중…' };
    SY.badge.className = 'syncbadge ' + st;
    SY.badge.querySelector('.t').textContent = lbl[st] || st;
  }

  /* ── 주고받을 상태 ── */
  function syHasAny() {
    for (var i = 0; i < SYKEYS.length; i++) {
      var o = S[SYKEYS[i]];
      if (!o || typeof o !== 'object') continue;
      for (var k in o) { if (o[k] !== undefined && o[k] !== null) return true; }
    }
    return false;
  }
  /* 문항 번호 키는 Firebase가 배열로 바꿔 버리므로 'q' 접두어로 감싼다 */
  function syEnc(m) {
    var o = {};
    if (!m || typeof m !== 'object') return o;
    for (var k in m) { if (m[k] !== undefined && m[k] !== null) o['q' + k] = m[k]; }
    return o;
  }
  function syDec(m) {
    var o = {};
    if (!m || typeof m !== 'object') return o;
    for (var k in m) {
      var v = m[k];
      if (v === undefined || v === null) continue;
      o[String(k).replace(/^q/, '')] = v;
    }
    return o;
  }
  function syPayload() {
    var o = { v: 1, updatedAt: SY.upd, deviceId: SY.dev };
    for (var i = 0; i < SYKEYS.length; i++) {
      var k = SYKEYS[i], src = S[k] || {}, dst = {};
      if (SYQK[k]) { for (var sid in src) dst[sid] = syEnc(src[sid]); }
      else { for (var s2 in src) { if (src[s2] !== undefined && src[s2] !== null) dst[s2] = src[s2]; } }
      o[k] = dst;
    }
    return o;
  }

  /* 원격이 더 최신일 때만 반영(같거나 오래된 값은 무시 → 루프 방지) */
  function syApply(r) {
    if (!r || typeof r !== 'object') return false;
    var up = +r.updatedAt || 0;
    if (!up || up <= SY.upd) return false;
    SY.applying = true;
    for (var i = 0; i < SYKEYS.length; i++) {
      var k = SYKEYS[i], src = (r[k] && typeof r[k] === 'object') ? r[k] : {}, dst = {};
      if (SYQK[k]) { for (var sid in src) dst[sid] = syDec(src[sid]); }
      else { for (var s2 in src) { if (src[s2] !== undefined && src[s2] !== null) dst[s2] = src[s2]; } }
      S[k] = dst;
    }
    S.mig = 1;                     // 원격 기록은 이미 마이그레이션된 상태
    SY.upd = up;
    syMeta();
    saveNow();
    clearTimeout(SY.pushT);        // 밀어둔 저장 취소(이미 원격 상태로 맞춰짐)
    SY.pending = 0;
    SY.applying = false;
    syRepaint();
    syBadge('saved');
    return true;
  }

  /* 원격 반영 후 화면 다시 그리기 */
  function syRepaintQ(sid) {
    var book = root.querySelector('.book[data-sid="' + sid + '"]');
    if (!book) return;
    var map = S.ans[sid] || {};
    var qs = book.querySelectorAll('.q');
    for (var i = 0; i < qs.length; i++) {
      var v = map[qs[i].dataset.no];
      paint(qs[i], v ? +v : 0);
      paintMeta(qs[i]);
    }
  }
  function syRepaint() {
    if (!ready) return;
    for (var i = 0; i < SUBJ.length; i++) {
      syRepaintQ(SUBJ[i].id);
      updatePartHeads(SUBJ[i].id);
    }
    if (S.wr) renderWrongView();
    updateChrome();
    applyFilters(S.sid);
  }

  /* ── 저장(디바운스 PUT) ── */
  function syPush() {
    if (!SY.ready || SY.applying) return;
    SY.upd = Math.max(Date.now(), SY.upd + 1);
    syMeta();
    SY.pending = 1;
    syBadge('saving');
    clearTimeout(SY.pushT);
    SY.pushT = setTimeout(syFlush, 420);
  }
  function syFlush() {
    clearTimeout(SY.pushT);
    if (!navigator.onLine) { SY.pending = 1; syBadge('off'); return; }
    var up = SY.upd, body = JSON.stringify(syPayload());
    SY.lastPut = up;
    fetch(SYURL + '.json', {
      method: 'PUT', cache: 'no-store', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body: body
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function () {
      if (SY.upd === up) { SY.pending = 0; syBadge('saved'); }
    }).catch(function () {
      SY.pending = 1; syBadge('off');
    });
  }

  /* ── 원격 최신본 받아오기 ── */
  function syPull(force) {
    if (!navigator.onLine) { SY.ready = true; syBadge('off'); return; }
    var t = Date.now();
    if (!force && t - SY.lastPull < 4000) return;
    SY.lastPull = t;
    fetch(SYURL + '.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (r) {
        SY.ready = true;
        if (r && typeof r === 'object') {
          if (!syApply(r) && SY.upd > (+r.updatedAt || 0)) { clearTimeout(SY.pushT); syFlush(); }
          else syBadge('saved');
        } else if (syHasAny()) {
          clearTimeout(SY.pushT); syFlush();       // 원격이 비어 있고 로컬에 기록이 있으면 올린다
        } else {
          syBadge('saved');
        }
        syConnect();
      })
      .catch(function () {
        SY.ready = true; syBadge('off'); syConnect();
      });
  }

  /* ── 실시간 수신(REST Streaming) ── */
  function syConnect() {
    if (SY.es || !window.EventSource || !navigator.onLine) return;
    try {
      var es = new EventSource(SYURL + '.json');
      es.addEventListener('put', function (ev) {
        var p;
        try { p = JSON.parse(ev.data); } catch (e) { return; }
        if (!p || p.path !== '/' || !p.data || typeof p.data !== 'object') return;
        if (p.data.deviceId === SY.dev) return;    // 내가 보낸 이벤트는 무시
        syApply(p.data);
      });
      es.addEventListener('error', function () { /* EventSource가 자동 재연결 */ });
      SY.es = es;
    } catch (e) { }
  }

  function syBind() {
    window.addEventListener('online', function () { syBadge('conn'); syPull(1); });
    window.addEventListener('offline', function () { syBadge('off'); });
    window.addEventListener('focus', function () { syPull(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') syPull();
    });
    window.addEventListener('pagehide', function () {
      if (SY.pending && SY.ready) { clearTimeout(SY.pushT); syFlush(); }
    });
  }

  function syStart() {
    syLoad();
    syBuildBadge();
    syBind();
    if (!navigator.onLine) syBadge('off');
    syPull(true);
  }

  function fail(err) {
    root.innerHTML = '<div class="lderr"><b>문제 데이터를 불러오지 못했습니다.</b><br>' +
      '인터넷 연결을 확인한 뒤 새로 고쳐 주세요.<br><span style="color:#9a9a9a">' + esc(err && err.message || err) + '</span></div>';
  }

  function migrate() {
    if (S.mig) return;
    SUBJ.forEach(function (s) {
      var map = S.ans[s.id] || {}, byNo = {};
      (DATA[s.id] || []).forEach(function (q) { byNo[q.no] = q; });
      for (var no in map) {
        var v = map[no], q = byNo[no];
        if (!v || !q) continue;
        if (!S.tries[s.id]) S.tries[s.id] = {};
        if (!S.tries[s.id][no]) S.tries[s.id][no] = 1;
        if (v !== q.ans) {
          if (!S.wcnt[s.id]) S.wcnt[s.id] = {};
          if (!S.wcnt[s.id][no]) S.wcnt[s.id][no] = 1;
          if (!S.wl[s.id]) S.wl[s.id] = {};
          S.wl[s.id][no] = 1;
        }
      }
    });
    S.mig = 1;
    saveNow();
  }

  function init() {
    buildSubjbar();
    root.innerHTML = SUBJ.map(bookHTML).join('');
    cntEl.textContent = SUBJ.reduce(function (a, s) { return a + s.count; }, 0);
    bind();
    migrate();
    var sid = S.sid && subjectOf(S.sid) ? S.sid : SUBJ[0].id;
    SUBJ.forEach(function (s) { if (s.id !== sid) applyPart(s.id, activePart(s.id), false); });
    showSubject(sid, false);
    SUBJ.forEach(function (s) { paintAll(s.id); });
    ready = true;
    updateChrome();
    applyFilters(sid);
    buildTodayHead();
    renderTodayCard();
    var y = S.y[sid] || 0;
    if (y > 0) requestAnimationFrame(function () { window.scrollTo(0, y); });
  }

  load();
  root.innerHTML = '<div class="loading">문제 데이터를 불러오는 중…</div>';
  fetchJSON('subjects.json?v=' + DVER)
    .then(function (meta) {
      SUBJ = meta.subjects || [];
      if (!SUBJ.length) throw new Error('과목 목록이 비어 있습니다');
      return Promise.all(SUBJ.map(function (s) {
        return fetchJSON(s.file + '?v=' + DVER).then(function (d) {
          DATA[s.id] = d.qs || [];
          IDX[s.id] = {};
          DATA[s.id].forEach(function (q) { IDX[s.id][q.no] = q; });
        });
      }));
    })
    .then(function () { return loadToday(); })
    .then(function () { init(); syStart(); })
    .catch(fail);
})();
