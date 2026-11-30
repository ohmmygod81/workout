/* 전기기사 기출CBT — 2019~2026 기출 22회차 2,200문제
   통합 사이트(/exam/, /exam-ipad/)의 📝 CBT 모드 — index.html의 window.CBT_CONF로 경로만 바꾼다.
   데이터: ../exam/cbt-data · 이미지: ../exam/cbt-img (아이패드는 상위 폴더 참조로 중복 없음)
   v3: 회독 체크 시 보기 선택 리셋 · Skip(쉬운 문제 제외) · 오답 모아보기에서 바로 해결 */
(function () {
  'use strict';

  var CONF = window.CBT_CONF || { dataBase: 'cbt-data/', imgPrefix: 'cbt-img/', lsKey: 'cbt.v1', layout: 'mobile' };
  var ROOT = document.getElementById('cbt-root');
  var RMAX = 5;
  var DV = 4;                                 /* 해설·꿀팁 병합 데이터 버전 — 데이터가 바뀌면 올린다 */
  var SUBJ = [
    { k: 1, n: '1 전기자기학', s: '전기자기학' },
    { k: 2, n: '2 전력공학', s: '전력공학' },
    { k: 3, n: '3 전기기기', s: '전기기기' },
    { k: 4, n: '4 회로이론·제어', s: '회로이론 및 제어공학' },
    { k: 5, n: '5 전기설비', s: '전기설비기술기준' }
  ];
  var SUBJNAME = { 1: '전기자기학', 2: '전력공학', 3: '전기기기', 4: '회로이론 및 제어공학', 5: '전기설비기술기준' };
  var CHK = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.8 12.6l4.6 4.6L19.2 7.4"/></svg>';
  var ROUND = ['①', '②', '③', '④'];

  /* ── 상태 ── */
  var LSKEY = CONF.lsKey;
  var S = { v: 1, ex: '', subj: 0, filt: 0, mark: {}, sel: {}, wrong: {}, skip: {}, wv: 0 };
  (function loadState() {
    try {
      var o = JSON.parse(localStorage.getItem(LSKEY) || '{}');
      if (o && typeof o === 'object') {
        S.ex = o.ex || '';
        S.subj = +o.subj || 0;
        S.filt = +o.filt || 0;
        S.mark = o.mark || {};
        S.sel = o.sel || {};
        S.wrong = o.wrong || {};
        S.skip = o.skip || {};
      }
    } catch (e) { }
  })();
  function saveNow() { try { localStorage.setItem(LSKEY, JSON.stringify(S)); } catch (e) { } }
  var saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 160); }

  function key(ex, no) { return ex + '_' + no; }
  /* 문항의 과목 번호 — 새 데이터는 '1 전기자기학' 같은 문자열, 옛 데이터는 숫자 */
  function subjK(q) {
    var s = q.subj;
    if (typeof s === 'number') return s;
    var m = String(s == null ? '' : s).match(/\d+/);
    return m ? +m[0] : 0;
  }
  function inSkip(ex, no) { return !!S.skip[key(ex, no)]; }
  function mget(ex, no) { var a = S.mark[key(ex, no)]; return a && a.length ? a : [0, 0, 0, 0, 0]; }
  function level(ex, no) { var a = mget(ex, no), r = 0; for (var i = 0; i < RMAX; i++) if (a[i]) r = i + 1; return r; }

  /* ── 데이터 ── */
  var INDEX = [], DATA = {}, ready = false;
  var main = document.getElementById('c-main');

  function fixImg(o) {
    var pre = CONF.imgPrefix;
    function rep(s) { return String(s).replace(/src="(?:cbt-img|img)\//g, 'src="' + pre); }
    for (var i = 0; i < o.qs.length; i++) {
      var q = o.qs[i];
      q.q = rep(q.q);
      for (var c = 0; c < q.ch.length; c++) q.ch[c] = rep(q.ch[c]);
      if (q.e) q.e = rep(q.e);
      if (q.tip) q.tip = rep(q.tip);
    }
    return o;
  }
  function loadExam(id, tryn) {
    if (DATA[id]) return Promise.resolve(DATA[id]);
    tryn = tryn || 0;
    return fetch(CONF.dataBase + id + '.json?v=' + DV, { cache: 'force-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (o) { DATA[id] = fixImg(o); return DATA[id]; })
      .catch(function (e) {
        if (tryn < 2) {                       /* 깃허브 페이지 503 등 일시 오류는 한두 번 더 */
          return new Promise(function (res) { setTimeout(res, 700 * (tryn + 1)); })
            .then(function () { return loadExam(id, tryn + 1); });
        }
        throw e;
      });
  }
  function loadAll() {
    return Promise.all(INDEX.map(function (e) { return loadExam(e.id); }));
  }

  /* ── 상단 UI ── */
  function renderExbar() {
    var h = [];
    for (var i = 0; i < INDEX.length; i++) {
      var e = INDEX[i], lab = e.round === 12 ? '1·2' : e.round;
      var n = 0;
      for (var k in S.sel) if (k.indexOf(e.id + '_') === 0) n++;
      h.push('<button type="button" class="ex' + (e.id === S.ex ? ' on' : '') + (n ? ' has' : '') +
        '" data-ex="' + e.id + '"><span class="y">' + String(e.year).slice(2) + '년</span>' + lab + '회<span class="dot"></span></button>');
    }
    document.getElementById('c-exbar').innerHTML = h.join('');
  }
  function renderSubbar() {
    var h = ['<button type="button" class="sb' + (S.subj === 0 ? ' on' : '') + '" data-subj="0">전체</button>'];
    for (var i = 0; i < SUBJ.length; i++)
      h.push('<button type="button" class="sb' + (S.subj === SUBJ[i].k ? ' on' : '') + '" data-subj="' + SUBJ[i].k + '">' + SUBJ[i].n + '</button>');
    document.getElementById('c-subbar').innerHTML = h.join('');
  }
  function examWrong(id) {
    var n = 0;
    for (var k in S.wrong) if (k.indexOf(id + '_') === 0) n++;
    return n;
  }
  function answered(id) {
    var n = 0;
    for (var k in S.sel) if (k.indexOf(id + '_') === 0) n++;
    return n;
  }
  function totalWrong() { var n = 0; for (var k in S.wrong) if (S.wrong[k]) n++; return n; }
  function examSkip(id) {
    var n = 0;
    for (var k in S.skip) if (k.indexOf(id + '_') === 0 && S.skip[k]) n++;
    return n;
  }

  function chrome() {
    document.getElementById('c-wn').textContent = totalWrong();
    document.getElementById('c-fwc').textContent = examWrong(S.ex);
    var fsc = document.getElementById('c-fsc');
    if (fsc) fsc.textContent = examSkip(S.ex);
    var fb = document.querySelectorAll('.fbar .fb');
    for (var i = 0; i < fb.length; i++) fb[i].classList.toggle('on', +fb[i].dataset.f === S.filt);
    var a = answered(S.ex), tot = (DATA[S.ex] ? DATA[S.ex].qs.length : 100);
    document.getElementById('c-pfill').style.width = Math.round(a / tot * 100) + '%';
    var pt = document.getElementById('c-ptext'); if (pt) pt.textContent = a + '/' + tot;
    var en = document.getElementById('c-exnow');
    if (en) {
      var d0 = DATA[S.ex];
      en.textContent = d0 ? (String(d0.year).slice(2) + '년 ' + (d0.round === 12 ? '1·2회' : d0.round + '회')) : '';
    }
    document.getElementById('c-hcnt').textContent = (INDEX.length ? INDEX.length * 100 : 2200).toLocaleString();
  }

  /* ── 문제 카드 ── */
  function stepsHTML(ex, no) {
    var r = level(ex, no), h = ['<span class="rsteps" data-r="' + r + '" role="group" aria-label="문제 회독 표시, 최대 5회독"><span class="rlab">회독</span>'];
    for (var i = 1; i <= RMAX; i++) {
      var on = i <= r;
      h.push('<button type="button" class="rsb' + (on ? ' on' : '') + '" data-r="' + i + '" aria-pressed="' +
        (on ? 'true' : 'false') + '" aria-label="' + i + '회독">' + CHK + '</button>');
    }
    h.push('<span class="rmax" aria-hidden="true">★</span></span>');
    return h.join('');
  }

  function qHTML(ex, q, pre) {
    var k = key(ex, q.no), sel = +S.sel[k] || 0, isW = !!S.wrong[k];
    var hasE = !!(q.e && q.e.trim()), hasT = !!(q.tip && q.tip.trim());
    var cls = 'q' + (level(ex, q.no) >= RMAX ? ' master' : '');
    var h = ['<article class="' + cls + '" id="' + (pre || '') + ex + '-q' + String(q.no).padStart(3, '0') +
      '" data-ex="' + ex + '" data-no="' + q.no + '" data-ans="' + q.ans + '">'];
    h.push('<div class="qhead"><span class="pnum">' + String(q.no).padStart(3, '0') + '</span>');
    h.push('<span class="qtag">' + (SUBJNAME[subjK(q)] || '') + '</span>');
    h.push(stepsHTML(ex, q.no));
    if (sel) h.push('<span class="badge' + (sel === q.ans ? ' ok' : ' no') + '">' + (sel === q.ans ? '정답' : '오답') + '</span>');
    h.push('</div>');
    h.push('<div class="qtext">' + q.q + '</div>');
    h.push('<ul class="chs">');
    for (var i = 0; i < 4; i++) {
      var c = i + 1, cc = '';
      if (sel) {
        if (c === q.ans) cc = ' ok';
        else if (c === sel) cc = ' no';
        else cc = ' dim';
      }
      h.push('<li><button type="button" class="ch' + cc + '" data-c="' + c + '"><span class="cn">' + ROUND[i] +
        '</span><span class="ct">' + (q.ch[i] || '') + '</span></button></li>');
    }
    h.push('</ul>');
    h.push('<div class="qfoot">');
    h.push('<span class="res' + (sel ? (sel === q.ans ? ' ok' : ' no') : '') + '">' +
      (sel ? (sel === q.ans ? '정답 ' + ROUND[q.ans - 1] : '내 답 ' + ROUND[sel - 1] + ' · 정답 ' + ROUND[q.ans - 1]) : '') + '</span>');
    h.push('<span class="sp"></span>');
    if (hasE || hasT) h.push('<button type="button" class="tbtn expbtn' + (sel ? ' on' : '') + '" data-act="exp">해설</button>');
    if (pre === 'w-') h.push('<button type="button" class="tbtn wdone" data-act="resolve">✓ 해결</button>');
    else if (isW) h.push('<button type="button" class="tbtn wclr" data-act="wclr">오답 해제</button>');
    if (pre !== 'w-') {
      if (inSkip(ex, q.no)) h.push('<button type="button" class="tbtn skipbtn on" data-act="unskip">Skip 해제</button>');
      else h.push('<button type="button" class="tbtn skipbtn" data-act="skip">Skip</button>');
    }
    h.push('</div>');
    if (hasE || hasT) {
      var long = hasE && q.e.replace(/<[^>]+>/g, '').length > 420;
      h.push('<div class="xwrap"' + (sel ? '' : ' hidden') + '>');
      if (hasE) h.push('<div class="expl' + (long ? ' long' : '') + '"><span class="eh">해설</span>' + q.e +
        (long ? '<button type="button" class="more" data-act="more">해설 더 보기</button>' : '') + '</div>');
      if (hasT) h.push('<div class="tipbox"><span class="th">💡 문제 푸는 꿀팁</span>' + q.tip + '</div>');
      h.push('</div>');
    }
    h.push('</article>');
    return h.join('');
  }

  /* ── 회차 화면 ── */
  function renderExam() {
    var d = DATA[S.ex];
    if (!d) { main.innerHTML = '<div class="loading">문제 데이터를 불러오는 중…</div>'; return; }
    var exw = examWrong(S.ex);
    var h = [];
    h.push('<div class="exhead"><div class="k">' + d.year + '년 ' + (d.round === 12 ? '1·2회 통합' : d.round + '회') +
      ' · 필기 기출</div><h2>' + q100(d) + '</h2>');
    h.push('<div class="meta">풀이 <b>' + answered(S.ex) + '</b>/' + d.qs.length + ' · 틀린 <b>' + exw + '</b> · Skip <b>' +
      examSkip(S.ex) + '</b> · 5회독 <b>' + cntMaster(S.ex) + '</b></div></div>');
    var subs = S.subj ? [S.subj] : [1, 2, 3, 4, 5];
    var shown = 0;
    for (var si = 0; si < subs.length; si++) {
      var sk = subs[si], list = [];
      for (var i = 0; i < d.qs.length; i++) {
        var q = d.qs[i];
        if (subjK(q) !== sk) continue;
        if (S.filt === 1 && !S.wrong[key(S.ex, q.no)]) continue;
        if (S.filt === 2 && !inSkip(S.ex, q.no)) continue;
        if (S.filt !== 2 && inSkip(S.ex, q.no)) continue;   /* Skip한 문제는 전체·틀린 목록에서 숨김 */
        list.push(q);
      }
      if (!list.length) continue;
      shown += list.length;
      h.push('<div class="subhead"><span class="sn">' + sk + '과목</span><span class="st">' + SUBJNAME[sk] +
        '</span><span class="sc">' + list.length + '문제</span></div>');
      for (var j = 0; j < list.length; j++) h.push(qHTML(S.ex, list[j]));
    }
    if (!shown) h.push('<div class="qempty">' + (S.filt === 1 ? (exw ? '틀린 문제는 모두 <b>Skip</b>해 두었어요.<br>‘Skip’ 탭에서 다시 볼 수 있고, 틀린 개수에는 그대로 잡힙니다.' : '이 회차에 틀린 문제가 없어요.') : S.filt === 2 ? 'Skip한 문제가 없어요.<br>문제 아래 <b>Skip</b>을 누르면 쉬운 문제를 여기로 모아 둘 수 있어요.' : '표시할 문제가 없어요.') + '</div>');
    main.innerHTML = h.join('');
    chrome();
  }
  function q100(d) { return d.year + '년 ' + (d.round === 12 ? '1·2회 통합' : d.round + '회') + ' 기출 100문제'; }
  function cntMaster(ex) {
    var n = 0;
    for (var k in S.mark) if (k.indexOf(ex + '_') === 0) { var a = S.mark[k], r = 0; for (var i = 0; i < 5; i++) if (a[i]) r = i + 1; if (r >= 5) n++; }
    return n;
  }

  /* ── 오답 모아보기 ── */
  var wbody = document.getElementById('c-wbody');
  function renderWrong() {
    var keys = [];
    for (var k in S.wrong) if (S.wrong[k]) keys.push(k);
    keys.sort(function (a, b) {
      var ea = a.split('_')[0], eb = b.split('_')[0];
      var ia = idxOf(ea), ib = idxOf(eb);
      if (ia !== ib) return ia - ib;
      return (+a.split('_')[1]) - (+b.split('_')[1]);
    });
    document.getElementById('c-scnt').textContent = keys.length + '문제';
    if (!keys.length) { wbody.innerHTML = '<div class="qempty">아직 틀린 문제가 없어요.<br>문제를 풀면 틀린 문제가 여기에 모입니다.</div>'; return; }
    var byEx = {}, order = [];
    for (var i = 0; i < keys.length; i++) {
      var ex = keys[i].split('_')[0];
      if (!byEx[ex]) { byEx[ex] = []; order.push(ex); }
      byEx[ex].push(+keys[i].split('_')[1]);
    }
    var h = [];
    for (var oi = 0; oi < order.length; oi++) {
      var ex = order[oi], d = DATA[ex];
      if (!d) continue;
      h.push('<section class="wgroup"><h3>' + d.year + '년 ' + (d.round === 12 ? '1·2회 통합' : d.round + '회') +
        '<span class="wc">' + byEx[ex].length + '</span></h3>');
      for (var j = 0; j < byEx[ex].length; j++) {
        var q = null;
        for (var t = 0; t < d.qs.length; t++) if (d.qs[t].no === byEx[ex][j]) { q = d.qs[t]; break; }
        if (q) h.push(qHTML(ex, q, 'w-'));
      }
      h.push('</section>');
    }
    wbody.innerHTML = h.join('');
  }
  function idxOf(id) { for (var i = 0; i < INDEX.length; i++) if (INDEX[i].id === id) return i; return 99; }

  /* 카드 조작 */
  function onChoice(btn) {
    var art = btn.closest('.q'); if (!art) return;
    var ex = art.dataset.ex, no = +art.dataset.no, c = +btn.dataset.c;
    var k = key(ex, no), ans = +art.dataset.ans;
    S.sel[k] = c;
    if (c !== ans) S.wrong[k] = 1;
    save(); syPush();
    repaintCard(ex, no);
  }
  function repaintCard(ex, no) {
    var cards = document.querySelectorAll('.q[data-ex="' + ex + '"][data-no="' + no + '"]');
    for (var i = 0; i < cards.length; i++) {
      var art = cards[i], q = findQ(ex, no);
      if (!q) continue;
      var tmp = document.createElement('div');
      tmp.innerHTML = qHTML(ex, q, art.id.indexOf('w-') === 0 ? 'w-' : '');
      var nu = tmp.firstChild;
      cardState(nu);
      art.parentNode.replaceChild(nu, art);
    }
    chrome();
  }
  function cardState(el) {
    var k = key(el.dataset.ex, +el.dataset.no), sel = +S.sel[k] || 0, ans = +el.dataset.ans;
    var chs = el.querySelectorAll('.ch');
    for (var i = 0; i < chs.length; i++) {
      var c = +chs[i].dataset.c;
      chs[i].classList.remove('ok', 'no', 'dim', 'sel');
      if (sel) { if (c === ans) chs[i].classList.add('ok'); else if (c === sel) chs[i].classList.add('no'); else chs[i].classList.add('dim'); }
    }
    var badge = el.querySelector('.badge');
    if (badge) { badge.className = 'badge' + (sel ? (sel === ans ? ' ok' : ' no') : ''); badge.textContent = sel ? (sel === ans ? '정답' : '오답') : ''; }
    var res = el.querySelector('.res');
    if (res) { res.className = 'res' + (sel ? (sel === ans ? ' ok' : ' no') : ''); res.textContent = sel ? (sel === ans ? '정답 ' + ROUND[ans - 1] : '내 답 ' + ROUND[sel - 1] + ' · 정답 ' + ROUND[ans - 1]) : ''; }
    var xw = el.querySelector('.xwrap');
    if (xw) xw.hidden = !sel;
    var eb = el.querySelector('.expbtn');
    if (eb) eb.classList.toggle('on', !!sel);
  }
  function findQ(ex, no) {
    var d = DATA[ex]; if (!d) return null;
    for (var i = 0; i < d.qs.length; i++) if (d.qs[i].no === no) return d.qs[i];
    return null;
  }
  function setLevel(ex, no, v) {
    var k = key(ex, no), prev = level(ex, no), a = mget(ex, no), b = [];
    for (var i = 0; i < RMAX; i++) b.push(i < v ? 1 : 0);
    if (v) S.mark[k] = b; else delete S.mark[k];
    /* 회독을 새로 체크하면 그 문제의 '이번 회독' 보기 선택을 지운다 → 정답·채점 색 즉시 리셋
       (누적 오답 기록 S.wrong 은 그대로 남긴다) */
    var reset = v > prev;
    if (reset) delete S.sel[k];
    saveNow(); syPush();
    var cards = document.querySelectorAll('.q[data-ex="' + ex + '"][data-no="' + no + '"]');
    for (var c = 0; c < cards.length; c++) {
      var box = cards[c].querySelector('.rsteps');
      if (!box) continue;
      box.dataset.r = v;
      var bs = box.querySelectorAll('.rsb');
      for (var j = 0; j < bs.length; j++) {
        var on = (+bs[j].dataset.r) <= v;
        bs[j].classList.toggle('on', on);
        bs[j].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      cards[c].classList.toggle('master', v >= RMAX);
      if (reset) cardState(cards[c]);
    }
    chrome();
    return reset;
  }

  /* Skip: 쉬운 문제는 기본 목록(전체·틀린)에서 빼고 Skip 탭에만 모아 둔다 */
  function setSkip(ex, no, on) {
    var k = key(ex, no);
    if (on) S.skip[k] = 1; else delete S.skip[k];
    saveNow(); syPush();
    renderExam();
    if (S.wv) renderWrong();
    chrome();
  }

  /* ── 클릭 위임 (CBT 루트 안에서만 반응 — 525 앱과 클래스가 겹쳐도 서로 침범하지 않게) ── */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!ROOT || !ROOT.contains(t)) return;
    var exb = t.closest('.exbar .ex');
    if (exb) {
      S.ex = exb.dataset.ex; save(); renderExbar();
      if (DATA[S.ex]) { renderExam(); window.scrollTo(0, 0); }
      else {
        main.innerHTML = '<div class="loading">문제 데이터를 불러오는 중…</div>';
        loadExam(S.ex).then(function () { renderExam(); window.scrollTo(0, 0); })
          .catch(function () { main.innerHTML = '<div class="qempty">데이터를 불러오지 못했어요.<br>잠시 뒤 다시 눌러 주세요.</div>'; });
      }
      return;
    }
    var sb = t.closest('.subbar .sb');
    if (sb) { S.subj = +sb.dataset.subj; save(); renderSubbar(); renderExam(); return; }
    var fb = t.closest('.fbar .fb');
    if (fb) { S.filt = +fb.dataset.f; save(); chrome(); renderExam(); return; }
    if (t.closest('#c-wbtn')) { openWrong(); return; }
    if (t.closest('#c-wback')) { closeWrong(); return; }
    if (t.closest('#c-wclear')) { S.wrong = {}; saveNow(); syPush(); renderExam(); renderWrong(); chrome(); return; }
    var rs = t.closest('.rsb');
    if (rs) {
      var art0 = rs.closest('.q');
      var ex0 = art0.dataset.ex, no0 = +art0.dataset.no;
      var cur = level(ex0, no0), want = +rs.dataset.r;
      /* 같은 칸을 다시 누르면 한 칸 줄이고, 다른 칸을 누르면 그 회독수로 맞춘다(525 앱과 동일) */
      var checked = setLevel(ex0, no0, want === cur ? cur - 1 : want);
      /* 오답 모아보기에서 회독을 체크하면 그 문제를 오답 목록에서 바로 뺀다 */
      if (checked && S.wv) {
        delete S.wrong[key(ex0, no0)];
        saveNow(); syPush(); renderWrong(); renderExam(); chrome();
      }
      return;
    }
    var ch = t.closest('.ch');
    if (ch) { onChoice(ch); return; }
    var act = t.closest('[data-act]');
    if (act) {
      var art = act.closest('.q');
      if (act.dataset.act === 'exp') {
        var e = art.querySelector('.xwrap') || art.querySelector('.expl');
        if (e) { e.hidden = !e.hidden; act.classList.toggle('on', !e.hidden); }
      } else if (act.dataset.act === 'more') {
        var box = act.closest('.expl');
        if (box) { box.classList.toggle('open'); act.textContent = box.classList.contains('open') ? '접기' : '해설 더 보기'; }
      } else if (act.dataset.act === 'wclr') {
        delete S.wrong[key(art.dataset.ex, +art.dataset.no)];
        saveNow(); syPush(); renderExam(); if (S.wv) renderWrong(); chrome();
      } else if (act.dataset.act === 'resolve') {
        delete S.wrong[key(art.dataset.ex, +art.dataset.no)];
        saveNow(); syPush(); renderWrong(); renderExam(); chrome();
      } else if (act.dataset.act === 'skip') {
        setSkip(art.dataset.ex, +art.dataset.no, true);
      } else if (act.dataset.act === 'unskip') {
        setSkip(art.dataset.ex, +art.dataset.no, false);
      }
      return;
    }
  });

  function openWrong() {
    S.wv = 1;
    document.getElementById('c-sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    wbody.innerHTML = '<div class="loading">오답을 모으는 중…</div>';
    loadAll().then(renderWrong).catch(function () { wbody.innerHTML = '<div class="qempty">데이터를 불러오지 못했어요.</div>'; });
  }
  function closeWrong() {
    S.wv = 0;
    document.getElementById('c-sheet').hidden = true;
    document.body.style.overflow = '';
    renderExam();
  }

  /* ══════════════════════════════════════════════════════════
     실시간 동기화 — Firebase Realtime Database REST
     경로: exam_sync_v1/choi_cbt  (코팅반·choi_exam과 분리된 경로만 사용)
     ══════════════════════════════════════════════════════════ */
  var SYURL = 'https://hoho-a270e-default-rtdb.firebaseio.com/exam_sync_v1/choi_cbt';
  var SYKEYS = ['mark', 'sel', 'wrong', 'skip'];
  var SYLK = LSKEY + '.sync';
  var SY = { upd: 0, dev: '', ready: false, es: null, badge: null, state: '', pushT: 0, lastPut: 0, pending: 0, applying: false, lastPull: 0 };
  try { window.__cbtsync = SY; } catch (e) { }

  function syLoad() {
    try { var o = JSON.parse(localStorage.getItem(SYLK) || '{}'); SY.upd = +o.upd || 0; SY.dev = o.dev || ''; } catch (e) { }
    if (!SY.dev) SY.dev = 'd' + Math.random().toString(36).slice(2, 8);
    syMeta();
  }
  function syMeta() { try { localStorage.setItem(SYLK, JSON.stringify({ upd: SY.upd, dev: SY.dev })); } catch (e) { } }
  function syBuildBadge() {
    var host = (ROOT && ROOT.querySelector('.brand')) || document.body;
    var b = document.createElement('div');
    b.id = 'syncbadge'; b.className = 'syncbadge conn';
    b.setAttribute('role', 'status'); b.setAttribute('aria-live', 'polite');
    b.title = '아이폰·아이패드 진행 기록 실시간 동기화';
    b.innerHTML = '<i></i><span class="t">연결 중…</span>';
    host.appendChild(b); SY.badge = b; SY.state = 'conn';
  }
  function syBadge(st) {
    if (st === SY.state || !SY.badge) return;
    SY.state = st;
    var lbl = { saved: '동기화됨', saving: '저장 중…', off: '오프라인', conn: '연결 중…' };
    SY.badge.className = 'syncbadge ' + st;
    SY.badge.querySelector('.t').textContent = lbl[st] || st;
  }
  function syHasAny() {
    for (var i = 0; i < SYKEYS.length; i++) {
      var o = S[SYKEYS[i]];
      if (!o || typeof o !== 'object') continue;
      for (var k in o) if (o[k] !== undefined && o[k] !== null) return true;
    }
    return false;
  }
  function syEnc(m) { var o = {}; if (!m || typeof m !== 'object') return o; for (var k in m) if (m[k] !== undefined && m[k] !== null) o['k' + k] = m[k]; return o; }
  function syDec(m) { var o = {}; if (!m || typeof m !== 'object') return o; for (var k in m) { var v = m[k]; if (v === undefined || v === null) continue; o[String(k).replace(/^k/, '')] = v; } return o; }
  function syPayload() {
    var o = { v: 1, updatedAt: SY.upd, deviceId: SY.dev };
    for (var i = 0; i < SYKEYS.length; i++) {
      var k = SYKEYS[i], src = S[k] || {}, dst = {};
      for (var kk in src) if (src[kk] !== undefined && src[kk] !== null) dst['k' + kk] = src[kk];
      o[k] = dst;
    }
    return o;
  }
  function syApply(r) {
    if (!r || typeof r !== 'object') return false;
    var up = +r.updatedAt || 0;
    if (!up || up <= SY.upd) return false;
    SY.applying = true;
    for (var i = 0; i < SYKEYS.length; i++) {
      var k = SYKEYS[i], src = (r[k] && typeof r[k] === 'object') ? r[k] : {}, dst = {};
      for (var kk in src) { var v = src[kk]; if (v === undefined || v === null) continue; dst[String(kk).replace(/^k/, '')] = v; }
      S[k] = dst;
    }
    SY.upd = up; syMeta(); saveNow();
    clearTimeout(SY.pushT); SY.pending = 0; SY.applying = false;
    syBadge('saved');
    try { renderExbar(); renderExam(); if (S.wv) renderWrong(); } catch (e) { }
    return true;
  }
  function syPush() {
    if (!SY.ready || SY.applying) return;
    SY.upd = Math.max(Date.now(), SY.upd + 1); syMeta();
    SY.pending = 1; syBadge('saving');
    clearTimeout(SY.pushT); SY.pushT = setTimeout(syFlush, 420);
  }
  function syFlush() {
    clearTimeout(SY.pushT);
    if (!navigator.onLine) { SY.pending = 1; syBadge('off'); return; }
    var up = SY.upd, body = JSON.stringify(syPayload());
    SY.lastPut = up;
    fetch(SYURL + '.json', { method: 'PUT', cache: 'no-store', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: body })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function () { if (SY.upd === up) { SY.pending = 0; syBadge('saved'); } })
      .catch(function () { SY.pending = 1; syBadge('off'); });
  }
  function syPull(force) {
    if (!navigator.onLine) { SY.ready = true; syBadge('off'); return; }
    var t = Date.now();
    if (!force && t - SY.lastPull < 4000) return;
    SY.lastPull = t;
    fetch(SYURL + '.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (r) {
        SY.ready = true;
        if (r && typeof r === 'object') {
          if (!syApply(r) && SY.upd > (+r.updatedAt || 0)) { clearTimeout(SY.pushT); syFlush(); }
          else syBadge('saved');
        } else if (syHasAny()) { clearTimeout(SY.pushT); syFlush(); }
        else syBadge('saved');
        syConnect();
      })
      .catch(function () { SY.ready = true; syBadge('off'); syConnect(); });
  }
  function syConnect() {
    if (SY.es || !window.EventSource || !navigator.onLine) return;
    try {
      var es = new EventSource(SYURL + '.json');
      es.addEventListener('put', function (ev) {
        var p; try { p = JSON.parse(ev.data); } catch (e) { return; }
        if (!p || p.path !== '/' || !p.data || typeof p.data !== 'object') return;
        if (p.data.deviceId === SY.dev) return;
        syApply(p.data);
      });
      es.addEventListener('error', function () { });
      SY.es = es;
    } catch (e) { }
  }
  function syStart() {
    syLoad(); syBuildBadge();
    window.addEventListener('online', function () { syBadge('conn'); syPull(1); });
    window.addEventListener('offline', function () { syBadge('off'); });
    window.addEventListener('focus', function () { syPull(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') syPull(); });
    window.addEventListener('pagehide', function () { if (SY.pending && SY.ready) { clearTimeout(SY.pushT); syFlush(); } });
    if (!navigator.onLine) syBadge('off');
    syPull(true);
  }

  /* ── 시작 (모드 탭에서 CBT를 처음 열 때 한 번만 부팅) ── */
  var started = false;
  function start() {
    if (started) return;
    started = true;
    boot();
  }
  window.__cbtStart = start;

  function boot() {
    renderSubbar();
    syStart();
    fetch(CONF.dataBase + 'index.json?v=' + DV, { cache: 'force-cache' })
      .then(function (r) { return r.json(); })
      .then(function (list) {
        INDEX = list;
        var ids = list.map(function (e) { return e.id; });
        if (!S.ex || ids.indexOf(S.ex) < 0) S.ex = list[0].id;
        renderExbar();
        return loadExam(S.ex);
      })
      .then(function () { ready = true; renderExam(); })
      .catch(function () { main.innerHTML = '<div class="loading">문제 데이터를 불러오지 못했어요. 새로고침해 주세요.</div>'; });
  }
})();
