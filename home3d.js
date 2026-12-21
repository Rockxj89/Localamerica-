// 3D home page (Dec 20, 2026). Home only. Real 3D drawn with WebGL (the phone's graphics chip):
// 1. Hero: the top photo becomes a real 3D scene using a depth picture of it (/depth, made with an AI depth
//    model by tools/make-depth.py), so near and far parts move apart as the camera pushes in on scroll.
//    The flag is real waving cloth floating in front, lit by the sun and casting a shadow on the photo.
//    Specks of light drift in the air between. The title is normal text on top, always sharp.
// 2. Each group of place types is a curved wall of photo tiles that wraps toward you, on a glossy floor
//    that reflects it. Swipe to spin; the middle tile slides forward; photos shift with depth as they turn.
//    The tiles you tap are still the normal links, laid invisibly over the drawn tiles.
// 3. The Towns card, saved places and walls tilt up and settle in as they scroll onto the screen.
// Phones without WebGL 2 get a lighter CSS version. Motion turned off on the phone = still version.
// Nothing here sends data anywhere.
(function () {
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let ctl = null;      // AbortController for the current Home page
  let again = false;   // Home redrawn while already showing: no replay of the entrance effects
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- small math (column-major 4x4) ----------
  const M = {
    persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), r = new Float32Array(16); r[0] = t / asp; r[5] = t; r[10] = (f + n) / (n - f); r[11] = -1; r[14] = 2 * f * n / (n - f); return r; },
    look(e, c, u) {
      let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
    },
    mul(a, b) { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; },
    trans(x, y, z) { const r = new Float32Array(16); r[0] = r[5] = r[10] = r[15] = 1; r[12] = x; r[13] = y; r[14] = z; return r; },
    rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
    rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
    // move the picture up or down on screen (+1 = a full half-screen up)
    shiftY(p, s) { const r = p.slice(); for (let k = 0; k < 4; k++) r[k * 4 + 1] += s * r[k * 4 + 3]; return r; },
    proj(m, x, y, z) { const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], W = m[3] * x + m[7] * y + m[11] * z + m[15]; return [X / W, Y / W, W]; }
  };

  // ---------- WebGL helpers ----------
  function makeGL(canvas) {
    try { return canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); } catch (_) { return null; }
  }
  function program(gl, vs, fs) {
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  // grid of (u, v) points, v = 0 at the top
  function grid(gl, nx, ny) {
    const v = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v.push(i / nx, j / ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: idx.length };
  }
  function texture(gl, src, opts = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!opts.premul);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  function loadImage(src, ms = 8000) {
    return new Promise((res) => {
      if (!src) return res(null);
      const im = new Image(); let done = false;
      const fin = (v) => { if (!done) { done = true; res(v); } };
      im.crossOrigin = 'anonymous'; im.decoding = 'async';
      im.onload = () => fin(im.naturalWidth ? im : null); im.onerror = () => fin(null);
      setTimeout(() => fin(null), ms);
      im.src = src;
    });
  }
  // Depth pictures made ahead of time for the current photos (/depth/index.json: photo key -> file name)
  let depthIndex = null;
  function depthFor(key) {
    if (!depthIndex) depthIndex = fetch('/depth/index.json').then((r) => r.ok ? r.json() : {}).catch(() => ({}));
    return depthIndex.then((m) => m && key && m[key] ? loadImage(`/depth/${m[key]}.png`) : null).catch(() => null);
  }
  const loseGL = (gl) => { try { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (_) {} };

  // Phone tilt, shared by every 3D part (Android gives it without asking; iPhone would need a prompt, so it stays still there)
  const tilt = { x: 0, y: 0, ax: 0, ay: 0, at: 0, subs: new Set() };
  window.addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || e.beta == null || reduce) return;
    tilt.ax = clamp(e.gamma / 25, -1, 1); tilt.ay = clamp((e.beta - 50) / 25, -1, 1);
    tilt.subs.forEach((f) => f());
  }, { passive: true });
  // eases toward the phone's angle (once per frame, however many parts ask); true while still moving
  const stepTilt = (now) => {
    if (now !== tilt.at) { tilt.at = now; tilt.x += (tilt.ax - tilt.x) * 0.08; tilt.y += (tilt.ay - tilt.y) * 0.08; }
    return Math.abs(tilt.ax - tilt.x) + Math.abs(tilt.ay - tilt.y) > 0.002;
  };

  // The faded flag picture (same colors as flag.js), with a light woven-cloth texture
  function flagCanvas() {
    const w = 1024, h = 540, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), sh = h / 13;
    for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 === 0 ? 'rgba(176,52,52,.9)' : 'rgba(242,236,223,.16)'; g.fillRect(0, Math.floor(i * sh), w, Math.ceil(sh) + 1); }
    const cw = w * 0.4, ch = sh * 7; g.clearRect(0, 0, cw, ch); g.fillStyle = '#26385C'; g.fillRect(0, 0, cw, ch);
    const sx = cw / 988, sy = ch / 700, R = 40, r = R * 0.382; g.fillStyle = 'rgba(255,255,255,.92)';
    for (let row = 0; row < 9; row++) {
      const y = 70.2 * (row + 1), long = row % 2 === 0;
      for (let k = 0; k < (long ? 6 : 5); k++) {
        const cx = (long ? 81.9 : 163.8) + k * 163.8; g.beginPath();
        for (let i = 0; i < 10; i++) { const rad = i % 2 === 0 ? R : r, a = (-90 + i * 36) * Math.PI / 180; const px = (cx + rad * Math.cos(a)) * sx, py = (y + rad * Math.sin(a)) * sy; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
        g.closePath(); g.fill();
      }
    }
    g.globalCompositeOperation = 'source-atop';
    for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(0,0,0,${(0.05 + 0.04 * Math.sin(y * 1.7)).toFixed(3)})`; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 3) { g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(x, 0, 1, h); }
    return c;
  }

  // =====================================================================================
  // 1. HERO
  // =====================================================================================
  const HERO_PHOTO_VS = `
    layout(location=0) in vec2 aUV;
    uniform mat4 uVP; uniform sampler2D uDepth; uniform float uHasDepth; uniform vec2 uSize; uniform float uZ, uDZ;
    out vec2 vUV; out float vD;
    void main(){
      float d = uHasDepth > 0.5 ? texture(uDepth, aUV).r : mix(0.15, 0.95, aUV.y);
      vec3 p = vec3((aUV.x - 0.5) * uSize.x, (0.5 - aUV.y) * uSize.y, -uZ - (1.0 - d) * uDZ);
      vUV = aUV; vD = d; gl_Position = uVP * vec4(p, 1.0);
    }`;
  const HERO_PHOTO_FS = `
    uniform sampler2D uPhoto; in vec2 vUV; in float vD; out vec4 o;
    void main(){
      vec3 c = texture(uPhoto, vUV).rgb;
      c = mix(c, vec3(0.30, 0.34, 0.33), (1.0 - vD) * 0.14);   // a little haze on the far hills
      c *= 0.94 + vD * 0.1;
      o = vec4(c, 1.0);
    }`;
  const FLAG_VS = `
    layout(location=0) in vec2 aUV;
    uniform mat4 uVP, uModel; uniform float uT, uW, uH, uShadow, uShadowZ; uniform vec3 uLightDir;
    out vec2 vUV; out vec3 vN; out vec3 vPos;
    float wave(vec2 q){
      float reach = 0.12 + 0.88 * q.x;
      return reach * (0.20 * sin(q.x * 7.2 - uT * 2.3 + q.y * 1.4) + 0.08 * sin(q.x * 15.0 - uT * 3.6 + q.y * 3.1) + 0.04 * sin(q.y * 6.0 + uT * 1.3 + q.x * 4.0));
    }
    vec3 pos(vec2 q){
      float sag = q.x * q.x * 0.06 * (0.4 + 0.6 * q.y);
      return vec3((q.x - 0.5) * uW, (0.5 - q.y - sag) * uH, wave(q) * uW * 0.22);
    }
    void main(){
      vec3 p = pos(aUV);
      vec3 du = pos(aUV + vec2(0.01, 0.0)) - p, dv = pos(aUV + vec2(0.0, 0.01)) - p;
      vec3 n = normalize(cross(dv, du));
      vec4 w = uModel * vec4(p, 1.0);
      if (uShadow > 0.5) { float t = (uShadowZ - w.z) / uLightDir.z; w.xyz += uLightDir * t; }
      vUV = aUV; vN = mat3(uModel) * n; vPos = w.xyz; gl_Position = uVP * w;
    }`;
  const FLAG_FS = `
    uniform sampler2D uTex; uniform float uShadow, uFade; uniform vec3 uEye; in vec2 vUV; in vec3 vN; in vec3 vPos; out vec4 o;
    void main(){
      vec4 t = texture(uTex, vUV);
      float fade = (1.0 - smoothstep(0.3, 1.0, vUV.y)) * smoothstep(0.0, 0.04, vUV.x);
      if (uShadow > 0.5) { float a = t.a * fade * 0.22 * uFade; o = vec4(0.0, 0.0, 0.0, a); return; }
      vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
      vec3 L = normalize(vec3(-0.45, 0.65, 0.65)), V = normalize(uEye - vPos);
      float dif = 0.42 + 0.75 * max(dot(n, L), 0.0);
      float spec = pow(max(dot(reflect(-L, n), V), 0.0), 22.0) * 0.32;
      vec3 c = t.rgb * dif + spec * vec3(1.0, 0.95, 0.85);
      float a = t.a * fade * 0.62 * uFade;
      o = vec4(c * a, a);
    }`;
  const DUST_VS = `
    layout(location=0) in vec4 aSeed;
    uniform mat4 uVP; uniform float uT, uDpr;
    out float vA;
    void main(){
      vec3 p = aSeed.xyz;
      p.y = mod(p.y + uT * (0.05 + aSeed.w * 0.08) + 3.5, 7.0) - 3.5;
      p.x += sin(uT * 0.3 + aSeed.w * 30.0) * 0.25;
      vec4 c = uVP * vec4(p, 1.0);
      gl_Position = c;
      gl_PointSize = (1.2 + aSeed.w * 2.6) * uDpr * 6.0 / max(c.w, 0.5);
      vA = (0.25 + 0.6 * aSeed.w) * (0.6 + 0.4 * sin(uT * (1.0 + aSeed.w * 2.0) + aSeed.w * 50.0));
    }`;
  const DUST_FS = `
    in float vA; uniform float uFade; out vec4 o;
    void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = exp(-r * 3.0) * vA * uFade; o = vec4(vec3(1.0, 0.88, 0.62) * a, a * 0.6); }`;

  function heroGL(el, signal) {
    const img = el.querySelector('.hero-img');
    const cam = el.querySelector('.hero-cam');
    const content = el.querySelector('.hero-content');
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-gl'; canvas.setAttribute('aria-hidden', 'true');
    const gl = makeGL(canvas);
    if (!gl) return false;
    let photo, flag, dust, photoMesh, flagMesh, dustVao, flagTex, photoTex = null, depthTex = null, aspect = 1, ready = false, dead = false;
    const DUST_N = 170;
    try {
      photo = program(gl, HERO_PHOTO_VS, HERO_PHOTO_FS);
      flag = program(gl, FLAG_VS, FLAG_FS);
      dust = program(gl, DUST_VS, DUST_FS);
      photoMesh = grid(gl, 160, 160);
      flagMesh = grid(gl, 80, 44);
      flagTex = texture(gl, flagCanvas());
      const seeds = new Float32Array(DUST_N * 4);
      for (let i = 0; i < DUST_N; i++) seeds.set([(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 7, -1.5 - Math.random() * 8.5, Math.random()], i * 4);
      dustVao = gl.createVertexArray(); gl.bindVertexArray(dustVao);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    } catch (_) { loseGL(gl); return false; }

    el.insertBefore(canvas, el.querySelector('.hero-shade'));
    signal.addEventListener('abort', () => { dead = true; loseGL(gl); canvas.remove(); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; el.classList.remove('gl'); if (cam) cam.style.opacity = ''; canvas.remove(); }, { signal });

    let raf = 0, visible = true, start = 0, W = 0, H = 0, dpr = 1;
    const src = img ? (img.currentSrc || img.src) : '';
    Promise.all([loadImage(src), depthFor(el.dataset.key || '')]).then(([im, dm]) => {
      if (dead || signal.aborted) return;
      if (!im) { canvas.remove(); loseGL(gl); heroCSS(el, signal); return; }
      try { photoTex = texture(gl, im); if (dm) depthTex = texture(gl, dm); } catch (_) { canvas.remove(); heroCSS(el, signal); return; }
      aspect = im.naturalWidth / im.naturalHeight;
      ready = true; el.classList.add('gl'); start = performance.now(); kick();
    });

    const io = new IntersectionObserver((l) => { visible = l[0].isIntersecting; kick(); });
    io.observe(el); signal.addEventListener('abort', () => io.disconnect());

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(el.clientWidth * dpr), h = Math.round(el.clientHeight * dpr);
      if (w && h && (w !== W || h !== H)) { W = w; H = h; canvas.width = w; canvas.height = h; }
    }
    function frame(now) {
      raf = 0;
      if (dead || !ready || signal.aborted || !visible || document.hidden) return;
      size(); if (!W || !H) return;
      stepTilt(now);
      const t = reduce ? 2 : (now - start) / 1000;
      const fade = reduce ? 1 : smooth(0, 900, now - start);
      const hh = el.offsetHeight || 1;
      const p = clamp(window.scrollY / hh, 0, 1);
      const asp = W / H;
      // Camera: drifts gently on its own, follows the phone's tilt, and pushes forward as you scroll
      const sw = reduce ? [0, 0] : [Math.sin(t * 0.23) * 0.32, Math.sin(t * 0.17 + 1) * 0.16];
      const eye = [sw[0] + tilt.x * 0.55, sw[1] - tilt.y * 0.3 + p * 0.5, 0.3 - p * 6.2];
      const target = [eye[0] * 0.35, -0.35 - p * 1.1, -14];
      const fov = 46 * Math.PI / 180;
      const VP = M.mul(M.persp(fov, asp, 0.1, 60), M.look(eye, target, [0, 1, 0]));

      gl.viewport(0, 0, W, H);
      gl.clearColor(0.047, 0.078, 0.059, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // Photo as a 3D surface (near parts closer, far hills pushed back)
      const Z = 10, DZ = 5.5;
      const vh = 2 * Math.tan(fov / 2) * (Z + DZ * 0.5), vw = vh * asp;
      let pw = vw * 1.42, ph = pw / aspect; if (ph < vh * 1.42) { ph = vh * 1.42; pw = ph * aspect; }
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(photo.p);
      gl.uniformMatrix4fv(photo.u.uVP, false, VP);
      gl.uniform2f(photo.u.uSize, pw, ph); gl.uniform1f(photo.u.uZ, Z); gl.uniform1f(photo.u.uDZ, DZ);
      gl.uniform1f(photo.u.uHasDepth, depthTex ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, photoTex); gl.uniform1i(photo.u.uPhoto, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex || photoTex); gl.uniform1i(photo.u.uDepth, 1);
      gl.bindVertexArray(photoMesh.vao); gl.drawElements(gl.TRIANGLES, photoMesh.count, gl.UNSIGNED_INT, 0);
      gl.disable(gl.DEPTH_TEST);

      // Flag: cloth hanging across the top, in front of the photo, with its shadow on the photo
      const fz = -5.2, vhf = 2 * Math.tan(fov / 2) * (-fz), fw = Math.max(vhf * asp * 1.12, vhf * 0.9), fh = fw * 10 / 19;
      const model = M.mul(M.trans(fw * 0.06, vhf * 0.5 - fh * 0.36 + 0.1, fz), M.mul(M.rotY(-0.22), M.rotX(0.14)));
      const L = [0.12, -0.22, -1], ll = Math.hypot(L[0], L[1], L[2]);
      gl.useProgram(flag.p);
      gl.uniformMatrix4fv(flag.u.uVP, false, VP); gl.uniformMatrix4fv(flag.u.uModel, false, model);
      gl.uniform1f(flag.u.uT, t); gl.uniform1f(flag.u.uW, fw); gl.uniform1f(flag.u.uH, fh);
      gl.uniform3f(flag.u.uLightDir, L[0] / ll, L[1] / ll, L[2] / ll); gl.uniform1f(flag.u.uShadowZ, -Z - 0.4);
      gl.uniform3f(flag.u.uEye, eye[0], eye[1], eye[2]); gl.uniform1f(flag.u.uFade, fade);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, flagTex); gl.uniform1i(flag.u.uTex, 0);
      gl.bindVertexArray(flagMesh.vao);
      gl.uniform1f(flag.u.uShadow, 1); gl.drawElements(gl.TRIANGLES, flagMesh.count, gl.UNSIGNED_INT, 0);
      gl.uniform1f(flag.u.uShadow, 0); gl.drawElements(gl.TRIANGLES, flagMesh.count, gl.UNSIGNED_INT, 0);

      // Specks of light drifting in the air
      if (!reduce) {
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(dust.p);
        gl.uniformMatrix4fv(dust.u.uVP, false, VP); gl.uniform1f(dust.u.uT, t); gl.uniform1f(dust.u.uDpr, dpr); gl.uniform1f(dust.u.uFade, fade);
        gl.bindVertexArray(dustVao); gl.drawArrays(gl.POINTS, 0, DUST_N);
      }
      gl.bindVertexArray(null);

      // Title: stays sharp, just lags behind the scroll a little
      if (content) { content.style.transform = `translate3d(0, ${(p * hh * 0.3).toFixed(1)}px, 0)`; content.style.opacity = (1 - p * 0.55).toFixed(3); }
      if (cam && fade >= 1) cam.style.opacity = '0';
      if (!reduce) raf = requestAnimationFrame(frame);
    }
    function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    window.addEventListener('scroll', kick, { passive: true, signal });
    window.addEventListener('resize', kick, { signal });
    document.addEventListener('visibilitychange', kick, { signal });
    signal.addEventListener('abort', () => { if (raf) cancelAnimationFrame(raf); });
    return true;
  }

  // Light CSS version of the hero (phones without WebGL 2)
  function heroCSS(el, signal) {
    const cam = el.querySelector('.hero-cam'), flag = el.querySelector('.hero-flag'), content = el.querySelector('.hero-content');
    let raf = 0;
    const draw = (now) => {
      raf = 0; if (!el.isConnected || reduce) return;
      const h = el.offsetHeight || 1, p = clamp(window.scrollY / h, 0, 1);
      const moving = stepTilt(now);
      if (cam) cam.style.transform = `translate3d(${(-tilt.x * 10).toFixed(1)}px, ${(p * h * 0.32 + tilt.y * 8).toFixed(1)}px, 0) scale(${(1 + p * 0.55).toFixed(4)})`;
      if (flag) flag.style.transform = `translate3d(${(tilt.x * 16).toFixed(1)}px, ${(-p * h * 0.22 - tilt.y * 10).toFixed(1)}px, ${(40 + p * 260).toFixed(0)}px) rotateX(${(10 + p * 18).toFixed(2)}deg) rotateY(${(-6 + tilt.x * 6).toFixed(2)}deg)`;
      if (content) { content.style.transform = `translate3d(0, ${(p * h * 0.28).toFixed(1)}px, 0)`; content.style.opacity = (1 - p * 0.5).toFixed(3); }
      if (moving) raf = requestAnimationFrame(draw);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    window.addEventListener('scroll', kick, { passive: true, signal });
    window.addEventListener('resize', kick, { signal });
    tilt.subs.add(kick); signal.addEventListener('abort', () => tilt.subs.delete(kick));
    kick();
  }

  // =====================================================================================
  // 2. CURVED PHOTO WALLS
  // =====================================================================================
  const TILE_VS = `
    layout(location=0) in vec2 aUV;
    uniform mat4 uVP; uniform float uA, uR, uW, uH, uMirror, uFloor;
    out vec2 vUV; out float vTh;
    void main(){
      float th = uA + (aUV.x - 0.5) * uW;
      float y = (0.5 - aUV.y) * uH;
      if (uMirror > 0.5) y = 2.0 * uFloor - y;
      vUV = aUV; vTh = th;
      gl_Position = uVP * vec4(uR * sin(th), y, -uR * cos(th), 1.0);
    }`;
  const TILE_FS = `
    uniform sampler2D uPhoto, uDepth, uLabel; uniform float uPA, uHasPhoto, uHasDepth, uShade, uMirror, uGlint, uCorner; uniform vec2 uSize, uTilt;
    in vec2 vUV; in float vTh; out vec4 o;
    float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    void main(){
      vec2 p = (vUV - 0.5) * uSize;
      float d = sdBox(p, uSize * 0.5, uCorner), aa = fwidth(d);
      float mask = 1.0 - smoothstep(-aa, aa, d);
      if (mask <= 0.0) discard;
      // photo cropped to fill the tile, like the normal tiles
      vec2 uv = vUV - 0.5; float ta = uSize.x / uSize.y;
      if (uPA > ta) uv.x *= ta / uPA; else uv.y *= uPA / ta;
      uv = uv / 1.1 + 0.5;
      // depth: near parts shift more than far parts as the tile turns or the phone tilts
      vec2 par = vec2(vTh * 0.16 + uTilt.x * 0.03, -uTilt.y * 0.025);
      float dep = uHasDepth > 0.5 ? texture(uDepth, uv).r : vUV.y;
      vec2 uv2 = uv + (dep - 0.5) * par;
      if (uHasDepth > 0.5) { dep = texture(uDepth, uv2).r; uv2 = uv + (dep - 0.5) * par; }
      vec3 c;
      if (uMirror > 0.5) {
        vec2 px = vec2(0.012, 0.0), py = vec2(0.0, 0.012);
        c = (texture(uPhoto, uv2).rgb * 2.0 + texture(uPhoto, uv2 + px).rgb + texture(uPhoto, uv2 - px).rgb + texture(uPhoto, uv2 + py).rgb + texture(uPhoto, uv2 - py).rgb) / 6.0;
      } else c = texture(uPhoto, uv2).rgb;
      if (uHasPhoto < 0.5) c = mix(vec3(0.11, 0.16, 0.13), vec3(0.16, 0.22, 0.18), vUV.y);
      vec4 lab = texture(uLabel, vUV) * (uMirror > 0.5 ? 0.5 : 1.0);
      c = c * (1.0 - lab.a) + lab.rgb;
      // light sweeping across the front tile
      float band = (vUV.x * 0.9 - vUV.y * 0.5) - (uGlint * 2.2 - 0.8);
      c += uGlint > 0.0 ? exp(-band * band * 90.0) * 0.20 : 0.0;
      // a thin bright rim, like glass edges catching light
      c += (1.0 - smoothstep(0.0, 0.035, -d)) * 0.10;
      c *= uShade;
      float a = mask;
      if (uMirror > 0.5) { a *= 0.32 * smoothstep(0.66, 1.0, vUV.y); c *= 0.85; }
      o = vec4(c * a, a);
    }`;

  function wrapLines(g, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean), out = []; let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (g.measureText(t).width <= maxW || !line) line = t; else { out.push(line); line = w; }
    }
    if (line) out.push(line);
    if (out.length > maxLines) { out.length = maxLines; let l = out[maxLines - 1]; while (l && g.measureText(l + '…').width > maxW) l = l.slice(0, -1); out[maxLines - 1] = l.replace(/\s+$/, '') + '…'; }
    return out;
  }
  // The words on a tile, drawn as the normal tile shows them (read from the tile itself, so wording never differs)
  function labelCanvas(a, cssW) {
    const s = 2.2, w = Math.round(cssW * s), h = Math.round(cssW * 1.25 * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, h, 0, 0);
    gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.5, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const ps = a ? a.querySelectorAll('p') : [], count = (ps[0] && ps[0].textContent.trim()) || '', desc = (ps[1] && ps[1].textContent.trim()) || '';
    const h3 = a && a.querySelector('h3'), title = (h3 && h3.textContent.trim()) || '';
    const pad = 16 * s, maxW = w - pad * 2;
    g.textBaseline = 'alphabetic';
    g.font = `400 ${15 * s}px Inter, system-ui, sans-serif`;
    const dl = desc ? wrapLines(g, desc, maxW, 2) : [];
    g.font = `600 ${22.4 * s}px Fraunces, Georgia, serif`;
    const tl = wrapLines(g, title, maxW, 2);
    let y = h - pad;
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `400 ${15 * s}px Inter, system-ui, sans-serif`;
    for (let i = dl.length - 1; i >= 0; i--) { g.fillText(dl[i], pad, y); y -= 15 * 1.3 * s; }
    if (dl.length) y -= 2 * s;
    g.fillStyle = '#fff'; g.font = `600 ${22.4 * s}px Fraunces, Georgia, serif`;
    for (let i = tl.length - 1; i >= 0; i--) { g.fillText(tl[i], pad, y); y -= 22.4 * 1.1 * s; }
    y -= 4 * s;
    g.fillStyle = '#D9C397'; g.font = `600 ${12 * s}px Inter, system-ui, sans-serif`;
    try { g.letterSpacing = `${(0.14 * 12 * s).toFixed(1)}px`; } catch (_) {}
    g.beginPath(); g.arc(pad + 5 * s, y - 4.5 * s, 3.2 * s, 0, Math.PI * 2); g.lineWidth = 1.6 * s; g.strokeStyle = '#D9C397'; g.stroke();
    g.fillText(count.toUpperCase(), pad + 14 * s, y);
    return c;
  }

  // Swipe, spring and snapping (shared by the 3D and CSS versions)
  function carousel(root, signal, still) {
    const slots = [...root.querySelectorAll('.c3d-slot')];
    const dots = [...root.querySelectorAll('.c3d-dot')];
    const n = slots.length;
    if (!n) return;
    const home = n >= 3 ? 1 : 0;
    const st = { pos: reduce || still ? home : home + 1.7, target: home, vel: 0, glint: 0 };
    let raf = 0, drag = null, moved = false, lastDot = -1, woke = reduce || still, view = cssView(slots), visible = true, glintStart = 0;

    const draw = () => {
      view.draw(st);
      const on = clamp(Math.round(st.pos), 0, n - 1);
      if (on !== lastDot) { dots.forEach((d, i) => d.classList.toggle('on', i === on)); lastDot = on; }
    };
    function tick(now) {
      raf = 0;
      if (!root.isConnected || signal.aborted) return;
      let more = false;
      if (!drag) {
        st.vel += (st.target - st.pos) * 0.07; st.vel *= 0.8; st.pos += st.vel;
        if (Math.abs(st.vel) < 0.0004 && Math.abs(st.target - st.pos) < 0.0008) {
          if (st.pos !== st.target || st.vel) { st.pos = st.target; st.vel = 0; if (!reduce && view.gl) glintStart = now; }
        } else more = true;
      }
      if (view.gl && stepTilt(now)) more = true;
      if (glintStart) { st.glint = (now - glintStart) / 1100; if (st.glint > 1) { st.glint = 0; glintStart = 0; } else more = true; }
      if (visible) draw();
      if (more && visible) raf = requestAnimationFrame(tick);
    }
    const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const band = (p) => p < 0 ? p * 0.3 : p > n - 1 ? (n - 1) + (p - (n - 1)) * 0.3 : p;

    root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      moved = false;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: st.pos, axis: null, tw: view.unit(), hist: [[e.timeStamp, st.pos]] };
      st.vel = 0;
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
      st.pos = band(drag.start - dx / drag.tw);
      drag.hist.push([e.timeStamp, st.pos]); if (drag.hist.length > 6) drag.hist.shift();
      glintStart = 0; st.glint = 0;
      draw();
    }, { signal });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const h = drag.hist, a = h[0], b = h[h.length - 1], v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]);
      const wasX = drag.axis === 'x'; drag = null;
      if (wasX) { st.target = clamp(Math.round(st.pos + v * 260), 0, n - 1); st.vel = clamp(v * 16, -0.5, 0.5); }
      go();
    };
    root.addEventListener('pointerup', end, { signal });
    root.addEventListener('pointercancel', end, { signal });
    // A swipe is not a tap: don't open the tile the finger lifted on
    root.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, { capture: true, signal });
    root.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
    // Keyboard (Tab) brings the focused tile to the middle
    root.addEventListener('focusin', (e) => { const i = slots.findIndex((s) => s.contains(e.target)); if (i >= 0) { st.target = i; go(); } }, { signal });
    // Trackpads: sideways two-finger scroll spins it
    root.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      st.pos = band(st.pos + e.deltaX / 400); st.target = clamp(Math.round(st.pos), 0, n - 1); draw();
      clearTimeout(root.__w); root.__w = setTimeout(go, 120);
    }, { passive: false, signal });
    window.addEventListener('resize', () => { if (view.resize) view.resize(); draw(); }, { signal });
    const io = new IntersectionObserver((l) => { visible = l[0].isIntersecting; if (visible) { draw(); go(); } }, { rootMargin: '120px 0px' });
    io.observe(root); signal.addEventListener('abort', () => io.disconnect());
    const onTilt = () => { if (visible && view.gl) go(); };
    tilt.subs.add(onTilt); signal.addEventListener('abort', () => tilt.subs.delete(onTilt));

    draw();
    root.__wake = () => { if (woke) return; woke = true; st.target = home; go(); };
    // Switch to the real 3D wall once its photos are ready
    glView(root, slots, signal).then((v) => {
      if (!v || signal.aborted) return;
      slots.forEach((s) => { s.style.transform = ''; s.style.visibility = ''; });
      view = v; root.classList.add('gl'); draw(); go();
    }).catch(() => {});
  }

  // CSS version (also what shows until the 3D version is ready)
  function cssView(slots) {
    const shades = slots.map((s) => s.querySelector('.c3d-shade'));
    const STEP = 0.66;
    return {
      gl: false,
      unit: () => (slots[0].offsetWidth || 240) * 0.9,
      draw(st) {
        const tw = slots[0].offsetWidth || 240, R = tw * 1.22;
        slots.forEach((s, i) => {
          const d = i - st.pos, ad = Math.abs(d), a = d * STEP, near = Math.max(0, 1 - ad);
          const z = R * (Math.cos(a) - 1) + near * tw * 0.3;
          s.style.transform = `translate3d(${(R * Math.sin(a)).toFixed(2)}px, ${(near * -6).toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${a.toFixed(4)}rad) scale(${(1 + near * 0.05).toFixed(4)})`;
          s.style.zIndex = String(100 - Math.round(ad * 10));
          s.style.visibility = Math.abs(a) > 1.7 ? 'hidden' : '';
          if (shades[i]) shades[i].style.opacity = Math.min(0.62, ad * 0.4).toFixed(3);
        });
      }
    };
  }

  // 3D version: a wall of curved tiles wrapping toward you, on a reflective floor
  async function glView(root, slots, signal) {
    const stage = root.querySelector('.c3d-stage');
    const canvas = document.createElement('canvas'); canvas.className = 'c3d-gl'; canvas.setAttribute('aria-hidden', 'true');
    const gl = makeGL(canvas);
    if (!gl) return null;
    let prog, mesh;
    try { prog = program(gl, TILE_VS, TILE_FS); mesh = grid(gl, 36, 2); } catch (_) { loseGL(gl); return null; }
    signal.addEventListener('abort', () => { loseGL(gl); canvas.remove(); });

    // fonts first, so the words on the tiles use the app's fonts
    try { await Promise.race([Promise.all([document.fonts.load('600 40px Fraunces'), document.fonts.load('400 20px Inter'), document.fonts.load('600 20px Inter')]), new Promise((r) => setTimeout(r, 2000))]); } catch (_) {}
    if (signal.aborted) return null;
    const cssW = slots[0].offsetWidth || 240;
    const tiles = await Promise.all(slots.map(async (s) => {
      const a = s.querySelector('a'), im = a && a.querySelector('img');
      const [photo, depth] = await Promise.all([loadImage(im ? (im.currentSrc || im.src) : ''), depthFor(s.dataset.key)]);
      return { photo, depth, label: labelCanvas(a, cssW) };
    }));
    if (signal.aborted || gl.isContextLost()) return null;
    const c2 = document.createElement('canvas'); c2.width = c2.height = 2;
    const blank = texture(gl, c2);
    const tex = tiles.map((t) => ({
      photo: t.photo ? texture(gl, t.photo) : blank, depth: t.depth ? texture(gl, t.depth) : blank,
      label: texture(gl, t.label, { premul: true }), pa: t.photo ? t.photo.naturalWidth / t.photo.naturalHeight : 0.8,
      hasPhoto: t.photo ? 1 : 0, hasDepth: t.depth ? 1 : 0
    }));
    stage.appendChild(canvas);
    let lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; root.classList.remove('gl'); canvas.remove(); }, { signal });

    const R = 10, TW = 0.46, GAP = 0.09, STEP = TW + GAP, TH = R * TW * 1.25, CAMZ = R * 0.2, FLOOR = -TH / 2 - 0.18, POP = 1.4;
    let W = 0, H = 0, cw = 0, ch = 0, VP = null;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cw = stage.clientWidth || 1; ch = stage.clientHeight || 1;
      const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
      if (w !== W || h !== H) { W = w; H = h; canvas.width = w; canvas.height = h; }
      // the front tile shows as big as a normal tile, near the top of the wall, with the floor below it
      const th = (slots[0].offsetWidth || cssW) * 1.25 * 1.04;
      const eye = [0, 0.5, CAMZ], V = M.look(eye, [0, 0.5, -R], [0, 1, 0]), zf = -(R - POP);
      let fov = 2 * Math.atan((TH / 2) / (R + CAMZ - POP) * (ch / th));
      for (let k = 0; k < 2; k++) { // fine-tune so the front tile is exactly as tall as a normal tile
        const P = M.mul(M.persp(fov, cw / ch, 0.5, 80), V);
        const hp = (M.proj(P, 0, TH / 2, zf)[1] - M.proj(P, 0, -TH / 2, zf)[1]) * ch / 2;
        fov = 2 * Math.atan(Math.tan(fov / 2) * hp / th);
      }
      const P0 = M.mul(M.persp(fov, cw / ch, 0.5, 80), V);
      const shift = (1 - 2 * 16 / ch) - M.proj(P0, 0, TH / 2, zf)[1]; // front tile's top edge 16px below the top
      VP = M.mul(M.shiftY(M.persp(fov, cw / ch, 0.5, 80), shift), V);
    }
    resize();

    const layout = (st) => tiles.map((_, i) => {
      const d = i - st.pos, ad = Math.abs(d), near = Math.max(0, 1 - ad);
      const a = d * STEP, r = R - near * POP;
      return { i, a, r, ad, dist: Math.hypot(r * Math.sin(a), -r * Math.cos(a) - CAMZ) };
    });
    // the real links sit exactly over the drawn tiles, so taps work as before
    function overlays(L) {
      for (const t of L) {
        const s = slots[t.i].style;
        if (Math.abs(t.a) > 1.25) { s.visibility = 'hidden'; continue; }
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = false;
        for (const u of [0, 0.25, 0.5, 0.75, 1]) for (const v of [0, 1]) {
          const th = t.a + (u - 0.5) * TW, q = M.proj(VP, t.r * Math.sin(th), (0.5 - v) * TH, -t.r * Math.cos(th));
          if (q[2] <= 0) behind = true;
          const px = (q[0] * 0.5 + 0.5) * cw, py = (0.5 - q[1] * 0.5) * ch;
          x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        }
        if (behind) { s.visibility = 'hidden'; continue; }
        s.visibility = '';
        s.width = `${Math.max(0, x1 - x0).toFixed(1)}px`; s.height = `${Math.max(0, y1 - y0).toFixed(1)}px`;
        s.transform = `translate(${x0.toFixed(1)}px, ${y0.toFixed(1)}px)`;
        s.zIndex = String(100 - Math.round(t.ad * 10));
      }
    }
    function draw(st) {
      if (lost) return;
      const L = layout(st);
      overlays(L);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog.p); gl.bindVertexArray(mesh.vao);
      const u = prog.u;
      gl.uniformMatrix4fv(u.uVP, false, VP);
      gl.uniform1f(u.uW, TW); gl.uniform1f(u.uH, TH); gl.uniform1f(u.uFloor, FLOOR);
      gl.uniform2f(u.uSize, R * TW, TH); gl.uniform1f(u.uCorner, 0.42);
      gl.uniform2f(u.uTilt, tilt.x, tilt.y);
      gl.uniform1i(u.uPhoto, 0); gl.uniform1i(u.uDepth, 1); gl.uniform1i(u.uLabel, 2);
      const order = L.filter((t) => Math.abs(t.a) < 1.6).sort((a, b) => b.dist - a.dist);
      for (const mirror of [1, 0]) {
        for (const t of order) {
          const x = tex[t.i];
          gl.uniform1f(u.uA, t.a); gl.uniform1f(u.uR, t.r); gl.uniform1f(u.uMirror, mirror);
          gl.uniform1f(u.uShade, 1 - Math.min(0.45, t.ad * 0.32));
          gl.uniform1f(u.uGlint, t.ad < 0.05 && st.glint > 0 ? st.glint : 0);
          gl.uniform1f(u.uPA, x.pa); gl.uniform1f(u.uHasPhoto, x.hasPhoto); gl.uniform1f(u.uHasDepth, x.hasDepth);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.photo);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, x.depth);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, x.label);
          gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
        }
      }
      gl.bindVertexArray(null);
    }
    return { gl: true, draw, resize, unit: () => Math.max(120, cw * 0.42) };
  }

  // =====================================================================================
  // 3. TILT UP AND SETTLE IN
  // =====================================================================================
  function rise(signal) {
    const els = [...document.querySelectorAll('#view [data-rise]')];
    document.querySelectorAll('#home-saved .grid > *').forEach((el) => { el.setAttribute('data-rise', ''); els.push(el); });
    const wake = (el) => { if (el.__wake) el.__wake(); };
    if (again || reduce || !('IntersectionObserver' in window)) { els.forEach(wake); return; }
    const io = new IntersectionObserver((list) => {
      let k = 0;
      list.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target; io.unobserve(el);
        el.style.transitionDelay = `${Math.min(k++, 3) * 90}ms`;
        requestAnimationFrame(() => { el.classList.remove('rise-pre'); setTimeout(() => wake(el), 150); setTimeout(() => { el.style.transitionDelay = ''; }, 1600); });
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    els.forEach((el) => { el.classList.add('rise-pre'); io.observe(el); });
    signal.addEventListener('abort', () => io.disconnect());
  }

  function mount(isHome) {
    again = !!ctl && isHome;
    if (ctl) { ctl.abort(); ctl = null; }
    if (!isHome) return;
    ctl = new AbortController();
    const signal = ctl.signal;
    const hero = document.querySelector('#view .hero');
    if (hero) { let ok = false; try { ok = heroGL(hero, signal); } catch (_) { ok = false; } if (!ok) heroCSS(hero, signal); }
    document.querySelectorAll('#view [data-c3d]').forEach((r) => { try { carousel(r, signal, again); } catch (_) {} });
    rise(signal);
  }

  window.LA3D = { mount };
  const now = () => { const v = document.getElementById('view'); if (v && v.dataset.page === 'home' && v.querySelector('[data-c3d], .hero')) mount(true); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', now); else now();
})();
