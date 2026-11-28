// Microsoft Clarity for Local America: anonymous screen recordings and heatmaps,
// so the owner can see where visitors get stuck. The Project ID below is the only
// thing to change. While it is empty, nothing loads.
// Privacy: every GPS number on the page carries data-clarity-mask="true", so
// Clarity blanks it in the visitor's browser before anything is sent. Clarity
// sends the address of any tapped link, so the app's Open in Maps is a button
// with no address in the page (the place pages' Maps link shows for free places only). Typed text is masked by Clarity
// itself, and Stripe's checkout runs on Stripe's own site, so it is never recorded.
(function () {
  var CLARITY_ID = 'zks9kku8wf'; // Clarity: Settings > Overview > Project ID

  if (!CLARITY_ID) return;

  // Only the real site, not previews or test runs
  if (!/^(www\.)?localamerica\.us$/.test(location.hostname)) return;

  // Only real visits, not previews shown inside another page
  var inFrame = false;
  try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
  if (inFrame) return;

  // The owner's own browser (marked when signing in on the Traffic page) is never recorded
  try { if (localStorage.getItem('la_owner') === '1') return; } catch (e) { /* keep going */ }

  try {
    /* Standard Clarity code */
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CLARITY_ID);
  } catch (e) { /* tracking must never break the app */ }
})();
