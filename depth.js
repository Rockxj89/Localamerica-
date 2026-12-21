// Moving photos (Dec 20, 2026). Photos marked data-depth="<photo key>" get real depth: as you scroll or tilt
// the phone, the near parts of the photo (rocks, water, trail) shift against the far trees and sky, like looking
// through a window. Layouts don't change: a canvas sits exactly on top of the normal photo, which stays
// underneath (so if anything here fails, the normal photo simply shows).
// Depth pictures come from /depth (made by tools/depth-sync.py with an AI depth model; new places get one daily).
// One shared WebGL drawing context does all the work and only draws while something is moving.
// Off for people who turned motion off on their phone. Nothing here sends data anywhere.
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { window.LADepth = { scan() {} }; return; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- shared WebGL ----------
  let gl = null, glc = null, prog = null, U = {}, dead = false, GW = 0, GH = 0;
  function setup() {
    if (gl || dead) return !!gl;
    try {
      glc = document.createElement('canvas'); glc.width = GW = 1024; glc.height = GH = 1024;
      gl = glc.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
      if (!gl) throw new Error('no webgl2');
      const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, `
        out vec2 vUV;
        void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vUV = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `
        uniform sampler2D uPhoto, uDepth; uniform vec2 uScale, uOff; uniform float uFocus;
        in vec2 vUV; out vec4 o;
        void main(){
          // same crop as the photo's object-fit: cover, zoomed a little so the edges never show
          vec2 base = (vUV - 0.5) * uScale + 0.5;
          vec2 uv = base;
          for (int i = 0; i < 3; i++) { float d = texture(uDepth, uv).r; uv = base + (d - uFocus) * uOff; }
          o = vec4(texture(uPhoto, clamp(uv, 0.001, 0.999)).rgb, 1.0);
        }`));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      ['uPhoto', 'uDepth', 'uScale', 'uOff', 'uFocus'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
      gl.useProgram(prog); gl.uniform1i(U.uPhoto, 0); gl.uniform1i(U.uDepth, 1);
      gl.bindVertexArray(gl.createVertexArray());
      glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; gl = null; targets.forEach(drop); targets.clear(); });
      return true;
    } catch (_) { dead = true; gl = null; return false; }
  }
  function texture(src) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function loadImage(src) {
    return new Promise((res) => {
      if (!src) return res(null);
      const im = new Image(); let done = false;
      const fin = (v) => { if (!done) { done = true; res(v); } };
      im.crossOrigin = 'anonymous'; im.decoding = 'async';
      im.onload = () => fin(im.naturalWidth ? im : null); im.onerror = () => fin(null);
      setTimeout(() => fin(null), 12000);
      im.src = src;
    });
  }
  let index = null;
  const depthIndex = () => index || (index = fetch('/depth/index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

  // ---------- phone tilt and scroll ----------
  const tilt = { x: 0, y: 0, ax: 0, ay: 0, base: null };
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || e.beta == null) return;
    if (!tilt.base) tilt.base = e.beta; // however the phone is held when the page opens counts as "level"
    tilt.base += (e.beta - tilt.base) * 0.01; // and slowly follows a new holding angle
    tilt.ax = clamp(e.gamma / 20, -1, 1); tilt.ay = clamp((e.beta - tilt.base) / 20, -1, 1);
    kick();
  }, { passive: true });

  // ---------- photos ----------
  const targets = new Map(); // img -> target
  // how far near parts move (share of the photo width at full scroll or tilt): big photos more, tiles less
  const strength = (img) => img.classList.contains('hero-img') ? 0.075 : img.dataset.depthBig ? 0.07 : 0.055;

  function drop(t) {
    if (t.canvas) t.canvas.remove();
    if (gl && t.tex) { gl.deleteTexture(t.tex); gl.deleteTexture(t.dtex); }
    if (t.io) t.io.disconnect();
  }

  async function attach(img) {
    const key = img.dataset.depth;
    const t = { img, key, visible: false, ready: false, off: [9, 9], phase: Math.random() * 6.28 };
    targets.set(img, t);
    t.io = new IntersectionObserver((l) => { t.visible = l[0].isIntersecting; if (t.visible) { if (!t.started) start(t); else kick(); } }, { rootMargin: '0px' });
    t.io.observe(img);
  }
  async function start(t) {
    t.started = true;
    const m = await depthIndex();
    const file = m && m[t.key];
    if (!file || !setup()) return;
    const sameOrigin = (() => { try { return new URL(t.img.currentSrc || t.img.src, location.href).origin === location.origin; } catch (_) { return false; } })();
    const photoP = sameOrigin && t.img.complete && t.img.naturalWidth ? Promise.resolve(t.img) : loadImage(t.img.currentSrc || t.img.src);
    const [photo, dmap] = await Promise.all([photoP, loadImage(`/depth/${file}.png`)]);
    if (!photo || !dmap || !t.img.isConnected || !gl) return;
    try { t.tex = texture(photo); t.dtex = texture(dmap); } catch (_) { return; }
    t.pa = photo.naturalWidth / photo.naturalHeight;
    const c = document.createElement('canvas');
    c.className = t.img.className; c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .5s ease';
    const parent = t.img.parentElement;
    if (parent && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    t.img.after(c);
    t.canvas = c; t.ctx = c.getContext('2d');
    t.ready = true;
    draw(t, true);
    requestAnimationFrame(() => { c.style.opacity = '1'; });
    kick();
  }

  // one photo: offset from tilt plus where it sits on the screen (scrolling moves it)
  // each photo slowly drifts on its own (like a camera gently moving), so the depth always shows
  function drift(t, now) {
    const s = now / 1000;
    return [Math.sin(s * 0.55 + t.phase) * 0.75, Math.sin(s * 0.41 + t.phase * 1.7) * 0.4];
  }
  function draw(t, force, now = performance.now()) {
    const img = t.img, w0 = img.offsetWidth, h0 = img.offsetHeight;
    if (!w0 || !h0) return;
    const r = img.getBoundingClientRect(), vh = window.innerHeight || 800;
    const sy = clamp(((r.top + r.height / 2) - vh / 2) / (vh / 2), -1.3, 1.3);
    const k = strength(img);
    const dr = drift(t, now);
    const ox = (dr[0] + tilt.x * 0.9) * k, oy = (dr[1] + sy * 0.8 + tilt.y * 0.6) * k;
    if (!force && Math.abs(ox - t.off[0]) < 0.0006 && Math.abs(oy - t.off[1]) < 0.0006) return;
    t.off = [ox, oy];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = Math.round(w0 * dpr), h = Math.round(h0 * dpr);
    const fit = Math.min(1, 2048 / Math.max(w, h)); w = Math.round(w * fit); h = Math.round(h * fit);
    if (w > GW || h > GH) { GW = Math.max(GW, w); GH = Math.max(GH, h); glc.width = GW; glc.height = GH; }
    if (t.canvas.width !== w || t.canvas.height !== h) { t.canvas.width = w; t.canvas.height = h; }
    // object-fit: cover, then zoom in a little so shifting never shows an edge
    const ea = w0 / h0, zoom = 1 / (1 + k * 1.6);
    const sx = ea < t.pa ? ea / t.pa : 1, syc = ea < t.pa ? 1 : t.pa / ea;
    gl.viewport(0, GH - h, w, h);
    gl.uniform2f(U.uScale, sx * zoom, syc * zoom);
    gl.uniform2f(U.uOff, ox * sx, oy * syc);
    gl.uniform1f(U.uFocus, 0.35);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.dtex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    t.ctx.drawImage(glc, 0, 0, w, h, 0, 0, w, h);
  }

  let raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    if (!gl || document.hidden) return;
    tilt.x += (tilt.ax - tilt.x) * 0.12; tilt.y += (tilt.ay - tilt.y) * 0.12;
    let any = false;
    if (now - last >= 30) { // about 30 times a second is plenty for slow motion and easy on the battery
      last = now;
      targets.forEach((t) => { if (t.ready && t.visible) { any = true; draw(t, false, now); } });
    } else targets.forEach((t) => { if (t.ready && t.visible) any = true; });
    if (any) raf = requestAnimationFrame(frame); // keeps going only while a 3D photo is on screen
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', () => { targets.forEach((t) => { if (t.ready) draw(t, true); }); }, { passive: true });
  document.addEventListener('visibilitychange', kick);

  // Called after each screen is drawn: let go of photos that are gone, pick up new ones
  function scan() {
    targets.forEach((t, img) => { if (!img.isConnected) { drop(t); targets.delete(img); } });
    if (dead) return;
    document.querySelectorAll('img[data-depth]').forEach((img) => { if (!targets.has(img) && img.dataset.depth) attach(img); });
  }
  window.LADepth = { scan };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
