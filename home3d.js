// 3D home page (Dec 20, 2026). Three effects, Home only:
// 1. Hero: as you scroll, the photo pushes in like a camera moving forward, the waving flag floats in
//    front of it at its own depth, and the title stays sharp on top. A phone's tilt shifts the layers a little.
// 2. Each group of place types is a curved 3D carousel (a bent wall of photo tiles). Swipe sideways to spin it;
//    the middle tile comes forward. Up-and-down scrolling, taps and links work exactly as before.
// 3. The Towns card, saved places and carousels tilt up and settle in as they scroll onto the screen.
// Nothing here sends data anywhere. People who turned motion off on their phone get the still version.
(function () {
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ctl = null; // AbortController for the current Home page; cleared when leaving Home
  let again = false; // Home was redrawn while already showing (no replay of the entrance effects)

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- 1. Hero ----------
  function hero(signal) {
    const el = document.querySelector('.hero');
    if (!el || reduce) return;
    const cam = el.querySelector('.hero-cam');
    const flag = el.querySelector('.hero-flag');
    const content = el.querySelector('.hero-content');
    let raf = 0, tiltX = 0, tiltY = 0, aimX = 0, aimY = 0;

    function draw() {
      raf = 0;
      if (!el.isConnected) return;
      const h = el.offsetHeight || 1;
      const p = clamp(window.scrollY / h, 0, 1);
      // ease the tilt toward where the phone is pointing
      tiltX += (aimX - tiltX) * 0.12; tiltY += (aimY - tiltY) * 0.12;
      // Photo: far away, so it moves slowly and grows (camera moving forward)
      if (cam) cam.style.transform = `translate3d(${(-tiltX * 10).toFixed(2)}px, ${(p * h * 0.32 - tiltY * 8).toFixed(2)}px, 0) scale(${(1 + p * 0.55).toFixed(4)})`;
      // Flag: close to the camera, so it leans in 3D, rises faster and grows more, passing overhead
      if (flag) flag.style.transform = `translate3d(${(tiltX * 16).toFixed(2)}px, ${(-p * h * 0.22 + tiltY * 10).toFixed(2)}px, ${(40 + p * 260).toFixed(1)}px) rotateX(${(10 + p * 18 + tiltY * 3).toFixed(2)}deg) rotateY(${(-6 + tiltX * 6).toFixed(2)}deg)`;
      // Title: stays sharp and readable, just lags behind the scroll a little
      if (content) { content.style.transform = `translate3d(0, ${(p * h * 0.28).toFixed(2)}px, 0)`; content.style.opacity = (1 - p * 0.5).toFixed(3); }
      if (Math.abs(aimX - tiltX) > 0.002 || Math.abs(aimY - tiltY) > 0.002) raf = requestAnimationFrame(draw);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    window.addEventListener('scroll', kick, { passive: true, signal });
    window.addEventListener('resize', kick, { signal });
    // Phone tilt (Android gives it without asking; iPhone needs a permission prompt, so it simply stays still there)
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null || e.beta == null) return;
      aimX = clamp(e.gamma / 30, -1, 1);
      aimY = clamp((e.beta - 45) / 30, -1, 1);
      if (window.scrollY < (el.offsetHeight || 0)) kick();
    }, { passive: true, signal });
    draw();
  }

  // ---------- 2. Curved carousels ----------
  function carousel(root, signal, still) {
    const slots = [...root.querySelectorAll('.c3d-slot')];
    const shades = slots.map((s) => s.querySelector('.c3d-shade'));
    const dots = [...root.querySelectorAll('.c3d-dot')];
    const n = slots.length;
    if (!n) return;
    const STEP = 0.66; // radians between tiles (about 38 degrees)
    const home = n >= 3 ? 1 : 0; // rests on the second tile so the wall curves away on both sides
    let pos = reduce || still ? home : home + 1.6, target = home, vel = 0, raf = 0, drag = null, moved = false, lastDot = -1, woke = reduce || still;

    function layout() {
      const tw = slots[0].offsetWidth || 240;
      const R = tw * 1.22;
      for (let i = 0; i < n; i++) {
        const d = i - pos, ad = Math.abs(d), a = d * STEP;
        const near = Math.max(0, 1 - ad);
        const x = R * Math.sin(a);
        const z = R * (Math.cos(a) - 1) + near * tw * 0.3;
        const s = slots[i].style;
        s.transform = `translate3d(${x.toFixed(2)}px, ${(near * -6).toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${a.toFixed(4)}rad) scale(${(1 + near * 0.05).toFixed(4)})`;
        s.zIndex = String(100 - Math.round(ad * 10));
        s.visibility = Math.abs(a) > 1.7 ? 'hidden' : '';
        if (shades[i]) shades[i].style.opacity = Math.min(0.62, ad * 0.4).toFixed(3);
      }
      const on = clamp(Math.round(pos), 0, n - 1);
      if (on !== lastDot) { dots.forEach((d, i) => d.classList.toggle('on', i === on)); lastDot = on; }
    }

    // Spring toward the target tile
    function tick() {
      raf = 0;
      if (!root.isConnected || drag) return;
      vel += (target - pos) * 0.07;
      vel *= 0.8;
      pos += vel;
      if (Math.abs(vel) < 0.0004 && Math.abs(target - pos) < 0.0008) { pos = target; vel = 0; layout(); return; }
      layout();
      raf = requestAnimationFrame(tick);
    }
    const go = () => { if (!raf) raf = requestAnimationFrame(tick); };

    // Rubber band past either end, so it feels like a wall that stops
    const band = (p) => p < 0 ? p * 0.3 : p > n - 1 ? (n - 1) + (p - (n - 1)) * 0.3 : p;

    root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      moved = false;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: pos, axis: null, tw: slots[0].offsetWidth || 240, hist: [[e.timeStamp, pos]] };
      vel = 0;
    }, { signal });
    root.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.axis) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (drag.axis === 'y') { drag = null; go(); return; }
        moved = true;
        try { root.setPointerCapture(e.pointerId); } catch (_) {}
      }
      pos = band(drag.start - dx / (drag.tw * 0.9));
      drag.hist.push([e.timeStamp, pos]);
      if (drag.hist.length > 6) drag.hist.shift();
      layout();
    }, { signal });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const h = drag.hist, a = h[0], b = h[h.length - 1];
      const dt = Math.max(1, b[0] - a[0]);
      const v = (b[1] - a[1]) / dt; // tiles per millisecond
      const wasX = drag.axis === 'x';
      drag = null;
      if (wasX) { target = clamp(Math.round(pos + v * 260), 0, n - 1); vel = clamp(v * 16, -0.5, 0.5); }
      go();
    };
    root.addEventListener('pointerup', end, { signal });
    root.addEventListener('pointercancel', end, { signal });
    // A swipe is not a tap: don't open the tile the finger lifted on
    root.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, { capture: true, signal });
    root.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
    // Keyboard (Tab) brings the focused tile to the middle
    root.addEventListener('focusin', (e) => { const i = slots.findIndex((s) => s.contains(e.target)); if (i >= 0) { target = i; go(); } }, { signal });
    // Trackpads: sideways two-finger scroll spins it
    root.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      pos = band(pos + e.deltaX / 400); target = clamp(Math.round(pos), 0, n - 1); layout(); clearTimeout(root.__w); root.__w = setTimeout(go, 120);
    }, { passive: false, signal });
    window.addEventListener('resize', layout, { signal });

    layout();
    // First time it comes on screen it swings into place
    root.__wake = () => { if (woke) return; woke = true; target = home; go(); };
  }

  // ---------- 3. Tilt up and settle in ----------
  function rise(signal) {
    const els = [...document.querySelectorAll('#view [data-rise]')];
    document.querySelectorAll('#home-saved .grid > *').forEach((el) => { el.setAttribute('data-rise', ''); els.push(el); });
    const wake = (el) => { if (el.__wake) el.__wake(); };
    if (again || reduce || !('IntersectionObserver' in window)) { els.forEach(wake); return; }
    const io = new IntersectionObserver((list) => {
      let k = 0;
      list.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        io.unobserve(el);
        el.style.transitionDelay = `${Math.min(k++, 3) * 90}ms`;
        requestAnimationFrame(() => { el.classList.remove('rise-pre'); setTimeout(() => wake(el), 120); setTimeout(() => { el.style.transitionDelay = ''; }, 1400); });
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    els.forEach((el) => { el.classList.add('rise-pre'); io.observe(el); });
    signal.addEventListener('abort', () => io.disconnect());
  }

  function mount(isHome) {
    again = !!ctl && isHome;
    if (ctl) { ctl.abort(); ctl = null; }
    if (!isHome) return;
    ctl = new AbortController();
    const signal = ctl.signal;
    hero(signal);
    document.querySelectorAll('#view [data-c3d]').forEach((r) => carousel(r, signal, again));
    rise(signal);
  }

  window.LA3D = { mount };
  // In case Home was drawn before this file loaded
  const now = () => { const v = document.getElementById('view'); if (v && v.dataset.page === 'home' && v.querySelector('[data-c3d], .hero')) mount(true); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', now); else now();
})();
