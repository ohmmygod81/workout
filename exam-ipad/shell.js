/* 모드 전환 셸 — ⚡전기치트키 525 / 📝기출 2,200 을 한 페이지에서 오간다.
   · 두 앱은 #exam-root · #cbt-root 로 완전히 분리(자체 CSS·localStorage·동기화 경로)
   · CBT 앱은 처음 열 때 한 번만 부팅(window.__cbtStart) → 첫 화면 로딩 부담 없음
   · 모드는 localStorage(exam.mode.v1)에 기억, 모드별 스크롤 위치도 복원 */

/* ── 표시 설정 ──────────────────────────────────────────────────────────────
   SHOW_CBT = false → 지금은 ⚡ 전기치트키 525만 화면에 보여 준다.
                      📝 기출 2,200 은 화면에서만 감출 뿐, 데이터(cbt-data/·cbt-img/)·
                      코드(cbt.js·cbt.css)·동기화(choi_cbt)는 전부 그대로 살아 있다.
   다시 2,200을 보여 주려면 이 값만 true 로 바꾸면 된다(다른 수정 없음). */
var SHOW_CBT = false;

(function () {
  'use strict';
  var KEY = 'exam.mode.v1';
  var roots = { exam: document.getElementById('exam-root'), cbt: document.getElementById('cbt-root') };
  var ypos = { exam: 0, cbt: 0 };
  var cur = null;

  function tabs() { return document.querySelectorAll('.mt'); }

  /* 숨김 모드: 2,200 탭 버튼과 탭 줄 자체를 화면에서 뺀다(탭이 하나만 남으면 빈 줄만 남으므로). */
  function hideCbtUi() {
    if (SHOW_CBT) return;
    var bs = tabs();
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].getAttribute('data-mode') === 'cbt') bs[i].hidden = true;
    }
    var navs = document.querySelectorAll('.mtabs');
    for (var j = 0; j < navs.length; j++) navs[j].hidden = true;
    document.documentElement.setAttribute('data-focus', '525');
  }

  function apply(m, persist) {
    if (!roots[m]) m = 'exam';
    if (cur && cur !== m) ypos[cur] = window.pageYOffset || 0;
    cur = m;
    for (var k in roots) { if (roots[k]) roots[k].hidden = (k !== m); }
    document.documentElement.setAttribute('data-mode', m);
    var bs = tabs();
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-mode') === m;
      bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (m === 'cbt' && window.__cbtStart) window.__cbtStart();
    var to = persist ? (ypos[m] || 0) : 0;
    requestAnimationFrame(function () { window.scrollTo(0, to); });
    if (persist) { try { localStorage.setItem(KEY, m); } catch (e) { } }
    document.title = (m === 'cbt' ? '전기기사 기출 2,200' : '전기기사 핵심기출 525');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.mt') : null;
    if (!b) return;
    var m = b.getAttribute('data-mode');
    if (!SHOW_CBT && m === 'cbt') return;                 // 숨김 모드에서는 2,200으로 못 넘어간다
    if (m === cur) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    apply(m, true);
  });

  hideCbtUi();

  /* 첫 화면은 항상 525 — 저장된 모드(localStorage)와 무관하게 강제한다. */
  var saved = 'exam';
  if (SHOW_CBT) {
    try { saved = localStorage.getItem(KEY) || 'exam'; } catch (e) { }
    if (saved !== 'cbt') saved = 'exam';
  }
  apply(saved, false);
  window.__showCbt = SHOW_CBT;
  window.__setMode = apply;
})();
