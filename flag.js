// Waving flag: draws the faded flag on every <canvas data-flag> and ripples it like it's flying.
// The left edge is held (like a pole) and the wave grows toward the right, with light and shadow
// rolling across the folds. Runs about 30 times a second, pauses when the tab is hidden or the flag
// is scrolled away, and holds still (one wavy frame) for people who turned motion off on their phone.
(function () {
  const flags = new Set();
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, last = 0;

  // One flat flag picture (stripes, navy box, 50 stars), drawn once per size
  function makeSource(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const sh = h / 13;
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(160,46,46,.62)' : 'rgba(242,236,223,.06)';
      g.fillRect(0, Math.floor(i * sh), w, Math.ceil(sh) + 1);
    }
    const cw = w * 0.4, ch = sh * 7;
    g.clearRect(0, 0, cw, ch);
    g.fillStyle = '#243556';
    g.fillRect(0, 0, cw, ch);
    const sx = cw / 988, sy = ch / 700, R = 40, r = R * 0.382;
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (let row = 0; row < 9; row++) {
      const y = 70.2 * (row + 1), long = row % 2 === 0;
      for (let k = 0; k < (long ? 6 : 5); k++) {
        const cx = (long ? 81.9 : 163.8) + k * 163.8;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? R : r, a = (-90 + i * 36) * Math.PI / 180;
          const px = (cx + rad * Math.cos(a)) * sx, py = (y + rad * Math.sin(a)) * sy;
          if (i) g.lineTo(px, py); else g.moveTo(px, py);
        }
        g.closePath(); g.fill();
      }
    }
    return c;
  }

  function fit(f) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(f.el.clientWidth * dpr), h = Math.round(f.el.clientHeight * dpr);
    if (!w || !h || (w === f.w && h === f.h)) return;
    f.w = w; f.h = h; f.el.width = w; f.el.height = h;
    f.amp = h * 0.045;
    f.src = makeSource(w, Math.max(1, Math.round(h - f.amp * 2)));
  }

  function draw(f, t) {
    if (!f.src) return;
    const g = f.g, w = f.w, A = f.amp, sh = f.src.height;
    const strip = Math.max(2, Math.round(w / 180));
    g.clearRect(0, 0, w, f.h);
    for (let x = 0; x < w; x += strip) {
      const p = x / w;
      const ph = p * Math.PI * 2.4 - t * 1.9 + Math.sin(t * 0.37) * 0.6;
      const reach = 0.2 + 0.8 * p;
      const dy = Math.sin(ph) * A * reach;
      g.globalCompositeOperation = 'source-over';
      g.drawImage(f.src, x, 0, strip, sh, x, A + dy, strip, sh);
      // light on the folds facing up, shadow in the folds facing down (only on the flag itself)
      const s = Math.cos(ph) * reach;
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = s > 0 ? `rgba(255,255,255,${(s * 0.12).toFixed(3)})` : `rgba(0,0,0,${(-s * 0.32).toFixed(3)})`;
      g.fillRect(x, 0, strip, f.h);
    }
    g.globalCompositeOperation = 'source-over';
  }

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    if (now - last >= 32) {
      last = now;
      const t = now / 1000;
      flags.forEach((f) => {
        if (!f.el.isConnected) { flags.delete(f); return; }
        if (f.visible) { fit(f); draw(f, t); }
      });
    }
    if (flags.size && !reduce) raf = requestAnimationFrame(loop);
  }

  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((list) => list.forEach((e) => { if (e.target.__flag) e.target.__flag.visible = e.isIntersecting; }))
    : null;

  function scan() {
    document.querySelectorAll('canvas[data-flag]').forEach((el) => {
      if (el.__flag) return;
      const g = el.getContext && el.getContext('2d');
      if (!g) return;
      const f = { el, g, w: 0, h: 0, visible: true };
      el.__flag = f; flags.add(f);
      if (io) io.observe(el);
      fit(f); draw(f, performance.now() / 1000);
    });
    const app = document.getElementById('app');
    if (app) app.classList.add('flag-live');
    if (!raf && !reduce) raf = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', () => flags.forEach((f) => { fit(f); draw(f, performance.now() / 1000); }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !raf && !reduce) raf = requestAnimationFrame(loop); });
  window.LAFlag = { scan };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
