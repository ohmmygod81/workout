/* 모드 전환 셸 — ⚡전기치트키 525 / 📝CBT 기출 2,000 을 한 페이지에서 오간다.
   · 두 앱은 #exam-root · #cbt-root 로 완전히 분리(자체 CSS·localStorage·동기화 경로)
   · CBT 앱은 처음 열 때 한 번만 부팅(window.__cbtStart) → 첫 화면 로딩 부담 없음
   · 모드는 localStorage(exam.mode.v1)에 기억, 모드별 스크롤 위치도 복원 */
(function () {
  'use strict';
  var KEY = 'exam.mode.v1';
  var roots = { exam: document.getElementById('exam-root'), cbt: document.getElementById('cbt-root') };
  var ypos = { exam: 0, cbt: 0 };
  var cur = null;

  function tabs() { return document.querySelectorAll('.mt'); }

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
    document.title = (m === 'cbt' ? '전기기사 기출CBT 2,000' : '전기기사 핵심기출 525');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.mt') : null;
    if (!b) return;
    var m = b.getAttribute('data-mode');
    if (m === cur) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    apply(m, true);
  });

  var saved = 'exam';
  try { saved = localStorage.getItem(KEY) || 'exam'; } catch (e) { }
  if (saved !== 'cbt') saved = 'exam';
  apply(saved, false);
  window.__setMode = apply;
})();
