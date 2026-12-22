// Place pages: slides the bottom menu out of the way whenever an Unlock button would be behind it,
// so the menu never covers one. It only looks at where things are on the screen: no clicks, no counting.
(function () {
  var queued = false;
  function check() {
    queued = false;
    var nav = document.querySelector('.bottom-nav');
    if (!nav || !nav.offsetHeight) return;
    // Where the menu sits when it's showing (not where it slid to)
    var bottom = window.innerHeight - (parseFloat(getComputedStyle(nav).bottom) || 0);
    var top = bottom - nav.offsetHeight - 8;
    var behind = Array.prototype.some.call(document.querySelectorAll('[data-act="unlock"], [data-act="unlock-here"]'), function (b) {
      var r = b.getBoundingClientRect();
      return r.height > 0 && r.bottom > top && r.top < window.innerHeight;
    });
    nav.classList.toggle('nav-away', behind);
    nav.inert = behind;
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(check); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  window.addEventListener('hashchange', queue);
  // The app redraws its pages, so look again when the page changes
  var view = document.getElementById('view');
  if (view && 'MutationObserver' in window) new MutationObserver(queue).observe(view, { childList: true, subtree: true });
  if (view && 'ResizeObserver' in window) new ResizeObserver(queue).observe(view);
  queue();
})();
