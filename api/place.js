// One page per place for Google: localamerica.us/places/campsite-8
// Built fresh from the database (cached 5 minutes), so new places and edits show up by themselves.
// Same look as the app's place page. Paid places never include GPS: see the SAFETY note in _site.js.
const S = require('./_site');
const fs = require('fs');
const path = require('path');

// Videos on a place's page (videos.json): its own ("place") plus any with the place in "also", by "rank", then in list order.
// "site": true means the file is in this site's /place-videos/ folder. Read once per server start.
// Videos are served from Cloudflare R2 (bucket localamerica-videos, public r2.dev address) since Nov 26, 2026; new videos go there too.
const VIDEO_BASE = 'https://pub-f39873f66a624c2eb2db5902308387b0.r2.dev/';
let videoRows = null;
function placeVideos(id) {
  if (!videoRows) {
    videoRows = [];
    try {
      const list = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'videos.json'), 'utf8'));
      videoRows = (Array.isArray(list) ? list : []).filter((v) => v && /^[A-Za-z0-9_-]{5,80}\.mp4$/.test(v.file || ''));
    } catch (e) { console.error(e); }
  }
  return videoRows.filter((v) => v.place === Number(id) || (Array.isArray(v.also) && v.also.includes(Number(id))))
    .sort((a, b) => (a.rank || 99) - (b.rank || 99)).map((v) => (v.site === true ? '/place-videos/' : VIDEO_BASE) + v.file + '#t=' + (typeof v.still === 'number' && v.still > 0 ? v.still : 0.1));
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PRICE = '$4.99';
const LOGO = '/Notes_261110_202947_da0.jpg';

// Icons (same drawings as the app)
const ICON_PATHS = {
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  signal: '<path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 4v16"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  drop: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<circle cx="12" cy="16" r="1"/><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  feet: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.030-3.12 1-5.620-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  mountain: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
};
const icon = (name, cls = '') => `<svg viewBox="0 0 24 24" class="ico ${cls}" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;

// Road labels: same rules and wording as the app
const ROAD = {
  easy:  { label: 'Easy access', detail: 'Reachable by any vehicle.', tone: 'text-okink', icon: 'car' },
  walk:  { label: 'Walk-in only', detail: 'No vehicle access. Plan to hike in.', tone: 'text-warnink', icon: 'feet' },
  rough: { label: 'Rough roads likely', detail: 'Road not verified. Plan for unpaved, rough roads. High clearance or 4WD recommended.', tone: 'text-roadred', icon: 'truck' }
};
const ROAD_BY_CATEGORY = {
  'Buildings and stores': 'easy', 'Open Stores': 'easy', 'Popular locations': 'easy',
  'Legends/lore': 'easy', 'Hiking Trails': 'walk', 'Non-vehicle trails': 'walk'
};
const roadInfo = (p) => (p.road === 'easy' ? ROAD.easy : ROAD[ROAD_BY_CATEGORY[p.category] || 'rough']);
// Paid places a stock 4WD can make say so in the unlock box, in the owner's words (Dec 22, 2026). Same as the app.
const STOCK_LINE = 'On public land, and a stock 4WD can make it. Roads change with the weather, so check conditions before you go.';
// Paid places any vehicle can make (green "Easy access"): the owner's words too (Dec 25, 2026)
const EASY_LINE = 'On public land, and any vehicle can make it. Roads change with the weather, so check conditions before you go.';
const roadLine = (p) => (!p.free && ({ stock: STOCK_LINE, easy: EASY_LINE })[p.road]) || roadInfo(p).detail;

const btnBase = 'press cursor-pointer inline-flex items-center justify-center whitespace-nowrap rounded-full text-base font-semibold shrink-0 transition disabled:opacity-50 disabled:pointer-events-none';
const btnPrimaryLg = `${btnBase} h-12 gap-2 px-6 bg-accent text-accentfg shadow-btn hover:bg-accenthover`;
const btnPrimaryHero = `${btnBase.replace('text-base', 'text-lg')} h-14 gap-2 px-8 w-full sm:w-auto bg-accent text-accentfg shadow-btn hover:bg-accenthover`;
const btnSecondary = `${btnBase} h-11 gap-2 px-5 bg-white/[.08] text-primary ring-1 ring-inset ring-white/15 hover:bg-white/[.14]`;

const coordText = (p) => `${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`;
const hasGps = (p) => p.free && p.latitude != null && p.longitude != null;

function shortText(text, len) {
  const v = String(text || '').replace(/\s+/g, ' ').trim();
  if (v.length <= len) return v;
  const cut = v.slice(0, len);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), len - 20)).trim() + '…';
}

// The look: Tailwind, already built (tools/build-css). At the end of the head on most pages (it has to come after the
// page's own styles, as it always did); on place pages it comes right after the
// placeholder below, so a slow connection sees a photo-shaped placeholder instead of a blank screen.
const TAILWIND = '<link rel="stylesheet" href="/la.css?v=7bc97145f0">\n';
const BOOT = `<div id="boot" class="flag-bg" aria-hidden="true"><div>
  <div class="sk-hero sk-hero-place ph"><span class="sk ph" style="width:55%;height:1rem"></span><span class="sk ph" style="width:70%;height:2.6rem"></span><span class="sk ph" style="width:40%;height:1.1rem"></span><span class="sk ph" style="width:100%;height:3.5rem"></span></div>
</div></div>
<noscript><style>#boot { display: none; }</style></noscript>
<script>
  // Called right after the page's own HTML: the placeholder goes as soon as the page has its look (or after 1.5 seconds
  // no matter what), so it never waits on another script and never sits over a working Unlock button.
  window.laBootDone = function () {
    var b = document.getElementById('boot'), until = Date.now() + 1500;
    if (!b) return;
    (function look() {
      var v = document.getElementById('view');
      if (Date.now() > until || (v && getComputedStyle(v).position === 'relative')) b.remove(); else setTimeout(look, 30);
    })();
  };
</script>
`;

// Bottom menu on every page built here (place, town and FAQ pages; all of them since Dec 29, 2026): the same one the app shows on phones
function bottomNav() {
  const link = (href, ic, label) => `<a href="${href}" class="press flex-1 flex flex-col items-center gap-0.5 rounded-full px-2 py-1.5 text-xs font-semibold text-secondary">${icon(ic)}${label}</a>`;
  return `<nav class="bottom-nav md:hidden fixed left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#121D16]/80 p-1.5 shadow-float backdrop-blur-xl backdrop-saturate-150 w-[23rem] max-w-[calc(100%-16px)]" aria-label="Main menu"
       style="bottom: max(0.5rem, calc(env(safe-area-inset-bottom, 0px) - 13px));">
    <div class="flex items-center gap-1">
      ${link('/', 'house', 'Home')}
      ${link('/trails.html', 'map', 'Map')}
      ${link('/#/videos', 'video', 'Videos')}
      ${link('/#/about', 'book', 'About')}
    </div>
  </nav>`;
}

// ---------- the page frame (head, flag background, logo, footer) ----------
function frame({ title, description, canonical, image, jsonLd, body, bodyAttrs = '', robots = 'index, follow', signup, placePage = false, forSale = false }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0C140F">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${robots}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Local America">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" type="image/jpeg" href="${LOGO}">
<link rel="manifest" href="/manifest.json">
<link rel="preload" href="/fonts/fraunces-latin-v1.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/inter-latin-v1.woff2" as="font" type="font/woff2" crossorigin>
<script src="/pixel.js"></script>
<script src="/clarity.js"></script>
<script src="/flag.js" defer></script>
<style>
  /* The same fonts as before (Inter and Fraunces from Google Fonts), served from our own site so phones don't wait on another one */
  @font-face { font-family: 'Inter'; font-style: normal; font-weight: 400 700; font-display: swap; src: url(/fonts/inter-latin-ext-v1.woff2) format('woff2'); unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF; }
  @font-face { font-family: 'Inter'; font-style: normal; font-weight: 400 700; font-display: swap; src: url(/fonts/inter-latin-v1.woff2) format('woff2'); unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD; }
  @font-face { font-family: 'Fraunces'; font-style: normal; font-weight: 600 700; font-display: swap; src: url(/fonts/fraunces-latin-ext-v1.woff2) format('woff2'); unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF; }
  @font-face { font-family: 'Fraunces'; font-style: normal; font-weight: 600 700; font-display: swap; src: url(/fonts/fraunces-latin-v1.woff2) format('woff2'); unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD; }
  :root {
    --ease-out: cubic-bezier(.2, .8, .2, 1); --dur-fast: 150ms; --dur-base: 220ms; --dur-slow: 400ms;
    --shadow-lift: 0 0 0 1px rgb(255 255 255 / .1), 0 4px 8px rgb(0 0 0 / .35), 0 18px 44px rgb(0 0 0 / .5);
    --fs-h1: clamp(1.875rem, 1.5rem + 1.8vw, 2.75rem);
    --fs-h2: clamp(1.5rem, 1.25rem + .8vw, 1.875rem);
    --flag-clear: 47vw;
  }
  html, body { background: #0C140F; }
  body { -webkit-tap-highlight-color: transparent; color: #F2ECDF; }
  .flag-bg { position: relative; isolation: isolate; min-height: 100dvh; background: #0C140F; overflow-x: clip; }
  /* Deep, faded flag: navy canton, brick-red stripes, melting into the dark page */
  .flag-bg::before, .hero-flag {
    content: ""; position: absolute; top: 0; left: 0; right: 0; aspect-ratio: 19 / 10;
    pointer-events: none; z-index: 0; background-repeat: no-repeat;
    background-size: 40% 53.85%, 40% 53.85%, 100% 100%;
    background-position: top left, top left, top left;
    background-image:
      var(--stars),
      linear-gradient(#243556, #243556),
      repeating-linear-gradient(to bottom,
        rgba(160,46,46,.62) 0, rgba(160,46,46,.62) 7.6923%,
        rgba(242,236,223,.06) 7.6923%, rgba(242,236,223,.06) 15.3846%);
    opacity: .62;
    -webkit-mask-image: linear-gradient(to bottom, #000 25%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 25%, transparent 100%);
  }
  .big-text .t-sm { font-size: 1.125rem; line-height: 1.75rem; }
  .big-text .t-xs { font-size: 1rem; line-height: 1.5rem; }
  :where(.big-text) .t-base { font-size: 1.125rem; line-height: 1.75rem; }
  .ico { width: 1.5rem; height: 1.5rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; }
  .ico-md { width: 1.25rem; height: 1.25rem; } .ico-sm { width: 1rem; height: 1rem; } .ico-xs { width: .875rem; height: .875rem; }
  .lift { transition: transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out); }
  .img-zoom { transition: transform var(--dur-slow) var(--ease-out); }
  @media (hover: hover) { .lift:hover { transform: translateY(-2px); box-shadow: var(--shadow-lift); } .lift:hover .img-zoom { transform: scale(1.04); } }
  .press { transition: transform var(--dur-fast) var(--ease-out), background-color var(--dur-fast), box-shadow var(--dur-base); }
  .press:active { transform: scale(.98); }
  a:focus-visible, button:focus-visible { outline: 2px solid #4ADE80; outline-offset: 2px; }
  /* The title starts just below the faded flag, like the app's place page */
  #view { padding-top: var(--flag-clear); }
  /* Small logo on the flag, the same one the app shows. Tapping it goes Home. */
  .mini-logo { position: absolute; z-index: 20; top: .75rem; left: 50%; transform: translateX(-50%); width: 150px; height: 150px; border-radius: 9999px; background: radial-gradient(circle, rgba(12,20,15,.82) 52%, rgba(12,20,15,0) 71%); }
  .mini-logo.press:active { transform: translateX(-50%) scale(.96); }
  .mini-logo svg { width: 100%; height: 100%; }
  @media (min-width: 768px) { .mini-logo { width: 160px; height: 160px; } }
  /* Waving flag (flag.js draws it); the still flag above is only the fallback */
  canvas[data-flag] { background: none !important; }
  canvas.hero-flag { width: 100%; }
  .page-flag { display: none; position: absolute; top: 0; left: 0; width: 100%; aspect-ratio: 19 / 10; pointer-events: none; z-index: 0; opacity: .62;
    -webkit-mask-image: linear-gradient(to bottom, #000 25%, transparent 100%); mask-image: linear-gradient(to bottom, #000 25%, transparent 100%); }
  #app.flag-live .page-flag { display: block; }
  #app.flag-live::before { display: none; }
  #app.is-home .page-flag { display: none; }
  @media (min-width: 768px) { .page-flag { left: 50%; width: min(100%, 620px); transform: translateX(-50%); } }
${placePage ? `  /* ---- Loading: photo-shaped placeholders (plain CSS, so they show before anything else has loaded) ---- */
  .ph { background-image: linear-gradient(90deg, rgb(255 255 255 / .03) 25%, rgb(255 255 255 / .1) 37%, rgb(255 255 255 / .03) 63%); background-size: 400% 100%; animation: ph-sweep 1.6s ease 8; }
  @keyframes ph-sweep { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
  .sk { display: block; border-radius: 9999px; background-color: #1B2820; }
  .sk-hero { position: relative; left: 50%; width: 100vw; margin-left: -50vw; margin-top: -1.5rem; box-sizing: border-box; padding: 0 1.25rem .5rem; display: flex; flex-direction: column; justify-content: flex-end; gap: .9rem; background-color: #16211A; -webkit-mask-image: linear-gradient(to bottom, #000 80%, transparent); mask-image: linear-gradient(to bottom, #000 80%, transparent); }
  .sk-hero .sk { background-color: #26382D; }
  .sk-hero-home { height: min(54svh, 620px); min-height: 380px; align-items: center; padding-bottom: 5rem; }
  .sk-hero-place { height: clamp(450px, 70svh, 700px); }
  .sk-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; margin: 1.5rem -.625rem 0; }
  .sk-grid > span { aspect-ratio: 2 / 3; border-radius: 20px; background-color: #1B2820; }
  .sk-grid > .sk-wide { grid-column: span 2; aspect-ratio: 16 / 9; }
  @media (min-width: 768px) { .sk-grid { grid-template-columns: repeat(4, 1fr); gap: 1rem; margin: 1.5rem 0 0; } .sk-grid > span { aspect-ratio: 3 / 2; } }
  #boot { position: fixed; inset: 0; z-index: 40; overflow: hidden; background: #0C140F; --stars: linear-gradient(transparent, transparent); }
  #boot > div { position: relative; box-sizing: border-box; max-width: 1200px; margin: 0 auto; padding: 1.5rem 1.25rem; }
  #boot > .sk-below-flag { padding-top: 47vw; }
  @media (min-width: 768px) { #boot > .sk-below-flag { padding-top: 230px; } }` : ''}
  /* Same photo top as the app's Home (index.html) */
  .hero { position: relative; left: 50%; width: 100vw; margin-left: -50vw; display: flex; align-items: flex-end; overflow: hidden; isolation: isolate; }
  .hero-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -2; animation: hero-drift 18s var(--ease-out) both; }
  @keyframes hero-drift { from { transform: scale(1.12); } to { transform: scale(1.02); } }
  .hero .hero-flag { z-index: -1; }
  .hero-shade { position: absolute; inset: 0; z-index: -1; }
  @media (min-width: 768px) { .hero .hero-flag { aspect-ratio: auto; height: 75%; } }
  /* ---- Place page top: full-width clean photo, no flag over it (Dec 27, 2026). A place with no photo shows the waving flag there instead ---- */
  #app.has-hero::before, #app.has-hero .page-flag { display: none; }
  .hero.place-hero { height: auto; min-height: clamp(450px, 70svh, 700px); padding-top: 11rem; }
  .place-hero .hero-flag { opacity: .6; }
  .hero.place-hero.no-photo { min-height: 0; padding-top: 12rem; }
  .place-hero .hero-shade { background: linear-gradient(to bottom, rgba(12,20,15,.4) 0%, rgba(12,20,15,.05) 30%, rgba(12,20,15,.3) 50%, rgba(12,20,15,.86) 76%, #0C140F 100%); }
  .place-hero:not(.no-photo) .hero-shade { background: linear-gradient(to bottom, rgba(12,20,15,0) 0%, rgba(12,20,15,.05) 30%, rgba(12,20,15,.3) 50%, rgba(12,20,15,.86) 76%, #0C140F 100%); }
  .hero-open { position: absolute; inset: 0; z-index: 0; }
  /* ---- Paid place, still locked (Jan 2027): the picture stays clear up top, and the words sit under it, not over it ---- */
  .hero.place-hero.paid-hero:not(.no-photo) { --pic: clamp(200px, 34svh, 380px); min-height: 0; padding-top: var(--pic); background: none; animation: none; }
  .paid-hero:not(.no-photo) .hero-img { bottom: auto; height: calc(var(--pic) + 5rem); transform-origin: 50% 100%; background: #16211A; }
  .paid-hero:not(.no-photo) .hero-shade { bottom: auto; height: calc(var(--pic) + 5rem + 1px); background: linear-gradient(to bottom, rgba(12,20,15,0) 0%, rgba(12,20,15,0) 52%, rgba(12,20,15,.62) 76%, #0C140F 98%); }
  .paid-hero:not(.no-photo) .hero-open { bottom: auto; height: var(--pic); }
  /* The logo moves to the corner so it doesn't sit on top of the thing in the picture */
  #app.for-sale .mini-logo { left: .75rem; transform: none; width: 92px; height: 92px; }
  #app.for-sale .mini-logo.press:active { transform: scale(.96); }
  .hero-text { position: relative; z-index: 1; width: 100%; pointer-events: none; text-shadow: 0 1px 3px rgba(0,0,0,.8), 0 2px 18px rgba(0,0,0,.6); }
  .hero-text a, .hero-text button, .hero-text .select-text { pointer-events: auto; }
  .hero-text button { text-shadow: none; }
  /* A second tap on Unlock (button is off while checkout opens) must not fall through to the photo */
  .hero-text [data-testid="top-unlock"], .hero-text button:disabled { pointer-events: auto; }
  /* The bottom menu slides away while an Unlock button is behind it (bottom-nav.js), so it never covers one */
  .bottom-nav { transition: translate var(--dur-base) var(--ease-out), opacity var(--dur-base); }
  .bottom-nav.nav-away { translate: 0 160%; opacity: 0; pointer-events: none; }
  #app.has-hero #view { padding-top: 0; }
  h1, h2, h3 { text-wrap: balance; } p { text-wrap: pretty; }
  @media (min-width: 768px) {
    :root { --flag-clear: 230px; }
    .flag-bg::before { left: 50%; right: auto; width: min(100%, 620px); transform: translateX(-50%); }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
    .lift:hover, .press:active { transform: none; }
    .hero-img { animation: none; transform: none; }
  }
</style>
${placePage ? '' : TAILWIND}${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="font-sans"${bodyAttrs}>
${placePage ? BOOT + TAILWIND : ''}
<div id="app" class="flag-bg big-text${placePage ? ' has-hero' : ''}${forSale ? ' for-sale' : ''}">
  <canvas class="page-flag" data-flag aria-hidden="true"></canvas>
  <a href="/" class="mini-logo press" aria-label="Local America home">
    <svg viewBox="100 100 800 800" aria-hidden="true">
      <defs>
        <filter id="mini-logo-bg-off" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="1.05 0 0 0 0 0 1.05 0 0 0 0 0 1.05 0 0 6 6 6 0 -4.2"/>
        </filter>
      </defs>
      <image href="${LOGO}" x="0" y="0" width="1000" height="1000" preserveAspectRatio="xMidYMid meet" filter="url(#mini-logo-bg-off)"/>
    </svg>
  </a>

  <main id="view" class="relative z-10 mx-auto max-w-3xl px-5 pb-36 md:pb-16">
  ${body}
  ${signup === undefined ? '' : S.signupForm(signup)}
  <footer class="mt-10 space-y-3 border-t border-white/10 pt-6 t-sm text-secondary">
    <p>Coordinates get you close, not always exact. Finding the spot is part of the fun.</p>
    <p>Use this app as a starting point, never as your only navigation source.</p>
    <div class="flex flex-wrap gap-x-6 gap-y-2">
      <a href="/#/about/contact" class="font-medium text-primary underline decoration-white/25 underline-offset-4 hover:decoration-current">Contact</a>
      <a href="/#/privacy" class="font-medium text-primary underline decoration-white/25 underline-offset-4 hover:decoration-current">Privacy</a>
      <a href="/#/safety" class="inline-flex items-center gap-2 font-medium text-primary underline decoration-white/25 underline-offset-4 hover:decoration-current">Read Safety &amp; Terms ${icon('arrow', 'ico-sm')}</a>
    </div>
  </footer>
  </main>
  ${bottomNav()}
</div>
${placePage ? '<script>window.laBootDone();</script>' : ''}

<div id="toast" class="hidden fixed bottom-24 inset-x-0 z-[60] flex justify-center pointer-events-none">
  <div class="bg-primary text-white text-base rounded-full px-5 py-2.5 shadow-float"></div>
</div>

<script>
(function(){var R=40,r=R*0.382;function star(cx,cy){var p=[];for(var i=0;i<10;i++){var d=i%2===0?R:r,a=(-90+i*36)*Math.PI/180;p.push((cx+d*Math.cos(a)).toFixed(1)+','+(cy+d*Math.sin(a)).toFixed(1));}return '<polygon points="'+p.join(' ')+'"/>';}
var s='';for(var row=0;row<9;row++){var y=70.2*(row+1),l=row%2===0;for(var k=0;k<(l?6:5);k++)s+=star((l?81.9:163.8)+k*163.8,y);}
var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 988 700"><g fill="#ffffff" fill-opacity="0.85">'+s+'</g></svg>';
document.getElementById('app').style.setProperty('--stars','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")');})();
</script>
<script src="/place-page.js" defer></script>
${placePage ? '<script src="/bottom-nav.js" defer></script>' : ''}
<script src="/signup.js" defer></script>
</body>
</html>`;
}

// "Explore more": 4 photo tiles under the field notes, one each from these place types,
// picked at random (never the place you're on), then a button to Home. Owner's design, Nov 30, 2026.
// Tiles show only a photo, the name and Free/Paid: never coordinates.
const EXPLORE_TYPES = ['Swimming holes', 'Rappelling bluffs', 'Scenic views', 'Popular locations'];
function pickExplore(places, photosByPlace, currentId) {
  return EXPLORE_TYPES.map((type) => {
    const pool = places.filter((x) => x.category === type && x.id !== currentId && (photosByPlace[x.id] || []).length);
    if (!pool.length) return null;
    const x = pool[Math.floor(Math.random() * pool.length)];
    return { slug: x.slug, name: x.name, free: x.free, photo: photosByPlace[x.id][0] };
  }).filter(Boolean);
}
function exploreBox(picks) {
  if (!picks || !picks.length) return '';
  return `
    <section>
      <div class="grid grid-cols-2 gap-3">
        ${picks.map((x) => `<a href="/places/${esc(x.slug)}" class="lift press flex min-w-0 flex-col overflow-hidden rounded-tile bg-raised shadow-card">
          <div class="relative aspect-[4/5] w-full overflow-hidden bg-inset ph">
            <img loading="lazy" src="${esc(S.sizedUrl(x.photo, 640))}" alt="${esc(x.name)} field photo" class="img-zoom absolute inset-0 h-full w-full object-cover">
            <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
            <h3 class="absolute inset-x-0 bottom-0 line-clamp-2 p-3 font-display text-lg font-semibold leading-tight tracking-[-0.01em] text-white">${esc(x.name)}</h3>
          </div>
          <div class="p-3"><span class="inline-flex items-center gap-1 text-[13px] font-semibold leading-tight ${x.free ? 'text-freeblue' : 'text-paid'}">${icon(x.free ? 'unlock' : 'lock', 'ico-xs')}<span>${x.free ? 'Free access' : `GPS ${PRICE}`}</span></span></div>
        </a>`).join('')}
      </div>
      <a href="/" class="${btnSecondary} mt-4 w-full">Explore more ${icon('arrow', 'ico-sm')}</a>
    </section>`;
}

// ---------- one place ----------
// Quick facts (same as the app)
const WATER_TYPES = ['Swimming holes', 'Frog ponds', 'Water crossings'];
const CELL_FACT = { car: ['4G while driving', 'text-okink'], still: ['Weak 4G, standing still', 'text-warnink'], none: ['No 4G reported', 'text-roadred'] };
const SKY_FACT = { 'very-dark': ['Very dark', 'text-freeblue'], dark: ['Dark', 'text-freeblue'], fair: ['Some glow', 'text-secondary'], glow: ['Town glow', 'text-secondary'] };
function quickFacts(p, f) {
  const road = roadInfo(p);
  const vehicle = road === ROAD.walk ? 'On foot' : road === ROAD.easy ? 'Any vehicle' : 'High clearance or 4WD';
  const items = [[road.icon, 'Getting in', vehicle, road.tone]];
  if (f && CELL_FACT[f.cell]) items.push(['signal', 'Cell signal', CELL_FACT[f.cell][0], CELL_FACT[f.cell][1]]);
  if (f && SKY_FACT[f.sky]) items.push(['moon', 'Night sky', SKY_FACT[f.sky][0], SKY_FACT[f.sky][1]]);
  if (f && f.near_town) items.push(['pin', 'Closest town', f.near_town, 'text-primary']);
  if (WATER_TYPES.includes(p.category)) items.push(['drop', 'Water', 'On the water', 'text-freeblue']);
  return `
    <section aria-label="Quick facts">
      <div class="grid grid-cols-2 gap-x-5 gap-y-5 border-y border-white/10 py-5">
        ${items.map(([ic, k, v, tone]) => `<div class="flex min-w-0 items-start gap-3"><span class="mt-0.5 shrink-0 ${tone}">${icon(ic, 'ico-md')}</span><div class="min-w-0"><p class="text-xs font-semibold uppercase tracking-[.12em] text-tertiary">${k}</p><p class="mt-1 text-[17px] font-semibold leading-snug ${tone}">${esc(v)}</p></div></div>`).join('')}
      </div>
      ${f ? '<p class="mt-2 t-xs text-tertiary">Cell from the FCC coverage map, all carriers, as they report it. Plan for no signal anyway.</p>' : ''}
    </section>`;
}

// Plain words for what a paid place is, for someone who has never heard of it
const KIND = {
  'Established campsites': 'Campsite', 'Forgotten grounds': 'Old ruins', 'Frog ponds': 'Frog pond', 'Hiking Trails': 'Hiking trail',
  'Long Shot Fields': 'Long-range shooting field', 'Mud holes/trails': 'Mud hole', 'Rappelling bluffs': 'Rappelling bluff',
  'Scenic views': 'Scenic view', 'Swimming holes': 'Swimming hole', 'Unmarked trails': 'Unmarked trail', 'Water crossings': 'Water crossing', 'Wheeling': 'Wheeling spot'
};
// How you get in, in one line under the description. Same road marks as everywhere else.
const GETTING_IN = {
  stock: ['Rough roads.', 'A stock 4WD can make it.'], easy: ['Easy access.', 'Any vehicle can make it.'],
  walk: ['Walk-in only.', 'No vehicle access.'], rough: ['Rough roads likely.', 'High clearance or 4WD recommended.']
};
// The top of the page shows the whole write-up when it's short; a long one is cut at a sentence and the rest goes lower down
function topNotes(text) {
  const t = String(text || '').trim();
  if (t.length <= 220) return { top: t, rest: false };
  const cut = t.slice(0, 200), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return { top: end > 60 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…', rest: true };
}
// A paid place that's still locked, written for someone who just tapped an ad and has never heard of Local America:
// what it is, that it's public land, how you get in and what $4.99 buys, all before any scrolling.
// Never coordinates, road names or directions: only the closest town. Same page as lockedPlace in index.html.
function lockedPlace(p, photos, sample, near, explore, f, parts) {
  const road = roadInfo(p);
  const kind = KIND[p.category] || S.catLabel(p.category);
  const near_town = (f && f.near_town) || (near && near.town) || '';
  const label = S.catLabel(p.category);
  const notes = topNotes(p.description);
  const into = GETTING_IN[road === ROAD.walk ? 'walk' : road === ROAD.easy ? 'easy' : p.road === 'stock' ? 'stock' : 'rough'];
  const roadHead = road.label;
  const cell = f && CELL_FACT[f.cell], sky = f && SKY_FACT[f.sky];
  const row = (ic, tone, head, text, id) => `
        <div class="flex items-start gap-4 border-t border-white/10 py-4">
          <span class="mt-1 shrink-0 ${tone}">${icon(ic, 'ico-md')}</span>
          <div class="min-w-0"><p class="t-base font-semibold ${tone}">${head}</p>${text ? `<p class="mt-0.5 t-sm text-secondary"${id ? ` data-testid="${id}"` : ''}>${text}</p>` : ''}</div>
        </div>`;
  const get = (text) => `<li class="flex items-start gap-3"><span class="mt-1 shrink-0 text-okink">${icon('check', 'ico-md')}</span><span>${text}</span></li>`;
  const samplePhoto = sample && sample.photo ? S.sizedUrl(sample.photo, 640) : '', sampleFull = sample && sample.photo ? S.photoUrl(sample.photo) : '';

  return `
  <article class="space-y-8">
    <header class="hero place-hero paid-hero${photos.length ? ' ph' : ' no-photo'}" data-testid="place-hero">
      ${photos.length ? `<img src="${esc(S.sizedUrl(photos[0], 1600))}" data-full="${esc(S.photoUrl(photos[0]))}" alt="${parts.alt(0)}" class="hero-img" fetchpriority="high">` : ''}
      ${photos.length ? '' : `<canvas class="hero-flag" data-flag aria-hidden="true"></canvas>`}
      <div class="hero-shade" aria-hidden="true"></div>
      ${photos.length ? `<a href="${esc(S.photoUrl(photos[0]))}" target="_blank" rel="noopener" aria-label="Open photo 1 full size" class="hero-open"></a>` : ''}
      <div class="hero-text mx-auto max-w-3xl px-5 pb-2">
        <p class="t-sm font-semibold text-[#E9E3D4]">${esc(kind)}${near_town ? ` near ${esc(near_town)}` : ''}</p>
        <h1 class="mt-1 font-display ${p.name.length > 16 ? 'text-[clamp(1.95rem,1.4rem+3vw,3.5rem)]' : 'text-[clamp(2.25rem,1.7rem+3vw,3.75rem)]'} font-bold leading-[1.02] tracking-[-0.03em] text-[#F7F2E7]">${esc(p.name)}</h1>
        ${notes.top ? `<p class="mt-3 t-base text-[#E9E3D4]" data-testid="top-notes">${esc(notes.top)}</p>` : ''}
        <ul class="mt-3 space-y-1.5 t-sm text-primary">
          <li class="flex items-start gap-2.5"><span class="mt-1.5 shrink-0 text-okink">${icon('check', 'ico-sm')}</span><span>On public land</span></li>
          <li class="flex items-start gap-2.5"><span class="mt-1.5 shrink-0 ${road.tone}">${icon(road.icon, 'ico-sm')}</span><span data-testid="top-road-line"><span class="font-semibold ${road.tone}">${into[0]}</span> ${into[1]}</span></li>
        </ul>
        <div class="mt-5" data-testid="top-unlock">
          <button type="button" data-act="unlock" class="${btnPrimaryHero}">Unlock GPS for ${PRICE}</button>
          <p class="mt-3 t-sm text-secondary">You get the GPS, a map pin and directions. One payment, no account.</p>
        </div>
      </div>
    </header>
    <nav class="t-sm text-secondary" aria-label="Breadcrumb">
      <a href="${esc(S.catUrl(p.category))}" class="inline-flex min-h-11 items-center gap-2 hover:text-primary">${icon('back', 'ico-sm')} ${esc(label)}</a>
    </nav>
    ${parts.photoGrid}
    ${parts.videoBox}

    <section>
      <h2 class="font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary">Getting there</h2>
      <div class="mt-4 border-b border-white/10">
        ${near_town ? row('pin', 'text-primary', `Near ${esc(near_town)}`, near && near.town === near_town ? `About ${near.miles} miles from town` : '') : ''}
        ${row(road.icon, road.tone, roadHead, roadLine(p), 'road-line')}
        ${cell ? row('signal', cell[1], cell[0], 'From the FCC coverage map. Plan for no signal, and get your directions before you leave town.') : ''}
        ${sky ? row('moon', sky[1], `${sky[0]} at night`, '') : ''}
      </div>
    </section>
    ${notes.rest ? `
    <section>
      <h2 class="font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary">Field notes</h2>
      <p class="mt-4 whitespace-pre-line t-base leading-7 text-secondary">${esc(String(p.description).trim())}</p>
    </section>` : ''}

    <section class="rounded-card bg-gradient-to-b from-[#1B2D21] to-[#131D16] p-5 shadow-card ring-1 ring-inset ring-[#4ADE80]/20 sm:p-6" data-testid="unlock-box">
      <h2 class="font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary">What you get for ${PRICE}</h2>
      <p class="mt-3 t-base text-secondary">The land is public. The ${PRICE} is for showing you where this spot is.</p>
      <ul class="mt-4 space-y-3 t-base text-primary">
        ${get('The GPS for this spot')}
        ${get('A button that opens it on our trails map')}
        ${get('Directions from where you are, on Missouri roads')}
        ${get('One-time payment. No subscription, and it never expires.')}
      </ul>
      ${sample ? `
      <a href="/places/${esc(sample.slug)}" class="press mt-6 block border-t border-white/10 pt-5" data-testid="free-example">
        <p class="t-base font-semibold text-primary">See what an unlocked place looks like</p>
        <div class="mt-3 flex items-center gap-4">
          ${samplePhoto ? `<img loading="lazy" src="${esc(samplePhoto)}" data-full="${esc(sampleFull)}" alt="${esc(sample.name)} field photo" class="h-24 w-24 shrink-0 rounded-tile object-cover">` : ''}
          <div class="min-w-0">
            <p class="t-sm font-semibold text-primary">${esc(sample.name)} <span class="text-freeblue">Free</span></p>
            <p data-clarity-mask="true" class="mt-0.5 font-mono t-xs text-secondary">${coordText(sample)}</p>
            <p class="mt-1 inline-flex items-center gap-1.5 t-sm font-semibold text-freeblue">Try it out ${icon('arrow', 'ico-sm')}</p>
          </div>
        </div>
      </a>` : ''}
      
      <div class="mt-6">
        <button type="button" data-act="unlock" class="${btnPrimaryHero}">Unlock GPS for ${PRICE}</button>
        <p class="mt-3 flex items-center gap-1.5 t-sm text-secondary" data-testid="secure-checkout">${icon('lock', 'ico-xs')}<span>Secure checkout by Stripe</span></p>
        <div data-inapp-slot></div>
      </div>
      <p class="mt-4 t-sm text-secondary">All sales are final. No refunds once GPS is unlocked. See <a href="/#/safety" class="font-medium text-primary underline underline-offset-2 hover:no-underline">Safety &amp; Terms</a>.</p>
      <p class="mt-2 t-sm text-secondary">Your unlock is saved in the browser you pay in.</p>
    </section>

    <p class="t-base leading-7 text-secondary" data-testid="leave-no-trace"><span class="font-semibold text-primary">Leave No Trace.</span> Pack out everything you bring in, stay on existing roads and trails, and leave it the way you found it.</p>

    ${exploreBox(explore)}
    <a href="${esc(S.catUrl(p.category))}" class="${btnSecondary}">See all ${esc(label.toLowerCase())} ${icon('arrow', 'ico-sm')}</a>
  </article>`;
}

function placeBody(p, photos, sample, near, explore, facts = null) {
  const road = roadInfo(p);
  const label = S.catLabel(p.category);
  const gps = hasGps(p);

  const access = `<span class="inline-flex items-center gap-1 whitespace-nowrap t-xs font-semibold ${p.free ? 'text-freeblue' : 'text-paid'}">${icon(p.free ? 'unlock' : 'lock', 'ico-xs')}<span>${p.free ? 'Free access' : `GPS ${PRICE}`}</span></span>`;
  const roadLabel = `<span class="inline-flex items-center gap-1 whitespace-nowrap t-xs font-semibold ${road.tone}">${icon(road.icon, 'ico-sm')}<span>${road.label}</span></span>`;

  // The first photo is the full-width top of the page; the rest follow here
  const alt = (i) => esc(near ? S.photoLabel(p, near.town) : p.name + ' field photo') + (photos.length > 1 ? ' (' + (i + 1) + ')' : '');
  const wide = (i) => i === 1 && photos.length % 2 === 0;
  const photoGrid = photos.length > 1 ? `
    <section>
      <div class="grid grid-cols-2 gap-3">
        ${photos.map((k, i) => i === 0 ? '' : `<a href="${esc(S.photoUrl(k))}" target="_blank" rel="noopener" aria-label="Open photo ${i + 1} full size" class="lift press block overflow-hidden rounded-tile bg-inset ph shadow-card ${wide(i) ? 'col-span-2' : ''}"><div class="${wide(i) ? 'aspect-[16/10]' : 'aspect-[4/3]'} w-full"><img loading="lazy" src="${esc(S.sizedUrl(k, wide(i) ? 1080 : 640))}" data-full="${esc(S.photoUrl(k))}" alt="${alt(i)}" class="img-zoom h-full w-full object-cover"></div></a>`).join('')}
      </div>
    </section>` : '';

  const vids = placeVideos(p.id);
  const wideVid = (i) => i === 0 && vids.length % 2 === 1;
  const videoBox = vids.length ? `
    <section${vids.length > 1 ? ' data-testid="place-videos"' : ''}>
      <div class="grid grid-cols-2 gap-3">${vids.map((u, i) => `
        <div class="${wideVid(i) ? 'col-span-2 aspect-[16/10]' : 'aspect-[3/4]'} w-full overflow-hidden rounded-tile bg-black shadow-card">
          <video class="h-full w-full object-contain" data-src="${esc(u)}" controls playsinline preload="metadata" aria-label="${esc(p.name)} video${vids.length > 1 ? ' ' + (i + 1) : ''}"></video>
        </div>`).join('')}
      </div>
      <script>
        // Each video waits for the main photo and until it's on the screen: some phones download most of it just to show the first frame.
        // Starting one pauses the others.
        (function () {
          var all = [].slice.call(document.currentScript.parentNode.querySelectorAll('video'));
          var main = document.querySelector('.hero-img');
          var start = function (v) { v.src = v.getAttribute('data-src'); v.removeAttribute('data-src'); };
          var go = function () {
            if (!('IntersectionObserver' in window)) return all.forEach(start);
            var io = new IntersectionObserver(function (l) { l.forEach(function (x) { if (x.isIntersecting) { io.unobserve(x.target); start(x.target); } }); });
            all.forEach(function (v) { io.observe(v); });
          };
          // The picture can be a frame from later on; pressing play starts at the beginning
          all.forEach(function (v) { v.addEventListener('play', function () { v.currentTime = 0; }, { once: true }); });
          all.forEach(function (v) { v.addEventListener('play', function () { all.forEach(function (o) { if (o !== v) o.pause(); }); }); });
          if (!main || main.complete) return go();
          main.addEventListener('load', go, { once: true }); main.addEventListener('error', go, { once: true });
        })();
      </script>
    </section>` : '';

  const notes = p.description.trim();

  if (!gps) return lockedPlace(p, photos, sample, near, explore, facts, { alt, photoGrid, videoBox });

  const gpsBox = `
    <section data-clarity-mask="true" class="rounded-card bg-raised p-5 shadow-card sm:p-6">
      <p class="t-xs text-secondary">Coordinates</p>
      <p class="mt-2 font-mono t-sm text-primary select-text">${p.latitude}, ${p.longitude}</p>
      <button type="button" data-act="maps" class="mt-4 ${btnSecondary}">${icon('map', 'ico-sm')} Open in Maps</button>
    </section>`;

  return `
  <article class="space-y-8">
    <header class="hero place-hero${photos.length ? ' ph' : ' no-photo'}" data-testid="place-hero">
      ${photos.length ? `<img src="${esc(S.sizedUrl(photos[0], 1600))}" data-full="${esc(S.photoUrl(photos[0]))}" alt="${alt(0)}" class="hero-img" fetchpriority="high">` : ''}
      ${photos.length ? '' : `<canvas class="hero-flag" data-flag aria-hidden="true"></canvas>`}
      <div class="hero-shade" aria-hidden="true"></div>
      ${photos.length ? `<a href="${esc(S.photoUrl(photos[0]))}" target="_blank" rel="noopener" aria-label="Open photo 1 full size" class="hero-open"></a>` : ''}
      <div class="hero-text mx-auto max-w-3xl space-y-3 px-5 pb-2">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1">${access}${roadLabel}</div>
        <h1 class="font-display text-[clamp(2.4rem,1.8rem+3.2vw,4rem)] font-bold leading-[1] tracking-[-0.03em] text-[#F7F2E7]">${esc(p.name)}</h1>
        <div data-clarity-mask="true" class="flex flex-wrap items-center gap-x-5 gap-y-2 t-sm text-secondary"><span class="inline-flex items-center gap-2"><span class="text-primary">${icon('pin', 'ico-sm')}</span><span class="select-text">${coordText(p)}</span></span></div>
      </div>
    </header>
    <nav class="flex flex-wrap items-center gap-2 t-sm text-secondary" aria-label="Breadcrumb">
      <a href="/" class="hover:text-primary">Home</a><span aria-hidden="true">/</span>
      <a href="${esc(S.catUrl(p.category))}" class="hover:text-primary">${esc(label)}</a><span aria-hidden="true">/</span>
      <span class="truncate" aria-current="page">${esc(p.name)}</span>
    </nav>
    ${photoGrid}
    ${videoBox}
    ${quickFacts(p, facts)}
    <section>
      <h2 class="font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary">Field notes</h2>
      <p class="mt-4 whitespace-pre-line t-base leading-7 text-secondary">${notes ? esc(notes) : 'No field notes have been added for this location yet.'}</p>
      <p class="mt-4 t-base leading-7 text-secondary" data-testid="leave-no-trace"><span class="font-semibold text-primary">Leave No Trace.</span> Pack out everything you bring in, stay on existing roads and trails, and leave it the way you found it.</p>
    </section>
    ${exploreBox(explore)}
    ${gpsBox}
    <a href="${esc(S.catUrl(p.category))}" class="${btnSecondary}">See all ${esc(label.toLowerCase())} ${icon('arrow', 'ico-sm')}</a>
  </article>`;
}

function notFoundBody() {
  return `
  <div class="py-10 text-center">
    <p class="t-sm text-errink">We couldn’t load the field records.</p>
    <a href="/#/places" class="mt-3 inline-block t-sm font-medium text-errink underline">Browse all places</a>
  </div>`;
}

function send(res, status, html, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(html);
}

module.exports = async (req, res) => {
  const slug = S.toSlug((req.query && req.query.s) || '');
  let places;
  try {
    places = await S.loadPlaces();
  } catch (e) {
    console.error(e);
    // Short cache so a database hiccup doesn't stick
    return send(res, 503, frame({ title: 'Local America', description: 'Local America', canonical: '', image: S.SITE + LOGO, body: notFoundBody(), robots: 'noindex' }), 'no-store');
  }

  const p = places.find((x) => x.slug === slug);
  // Renamed places (Yardage #3 is now Long Shot #3, Non Vehicle #1 is now Hike #1, Flex #3 is now Wheeling #3): old links forward to the new page
  const OLD_PREFIX = { 'yardage-': 'long-shot-', 'non-vehicle-': 'hike-', 'flex-': 'wheeling-' };
  const oldMatch = !p && slug.match(/^(yardage-|non-vehicle-|flex-)(\d+)$/);
  const renamed = oldMatch && places.find((x) => x.slug === OLD_PREFIX[oldMatch[1]] + oldMatch[2]);
  if (renamed) {
    res.statusCode = 301;
    res.setHeader('Location', '/places/' + renamed.slug);
    return res.end();
  }
  if (!p) {
    return send(res, 404, frame({ title: 'Local America', description: 'Local America', canonical: '', image: S.SITE + LOGO, body: notFoundBody(), robots: 'noindex' }),
      'public, max-age=0, s-maxage=300');
  }
  // Someone typed /places/Campsite-8 or /places/campsite--8: send them to the one true address
  if ((req.query && req.query.s) !== p.slug) {
    res.statusCode = 301;
    res.setHeader('Location', '/places/' + p.slug);
    return res.end();
  }

  // All asked for at the same time, so the page is ready in the time of the slowest one. Each is a nice-to-have: if it fails, the page still shows.
  const orElse = (promise, other) => promise.catch((e) => { console.error(e); return other; });
  const [photos, towns, facts, allPhotos] = await Promise.all([
    orElse(S.loadPhotos(p.id), []),
    orElse(S.loadNearestTowns(), {}), // closest town, for photo labels and Google's hidden labels (rounded miles, no coordinates)
    orElse(S.loadFacts(p.id), null),
    orElse(S.loadAllPhotos(), null)
  ]);
  const near = towns[p.id] || null;
  const explore = allPhotos ? pickExplore(places, allPhotos, p.id) : [];

  const label = S.catLabel(p.category);
  const title = `${p.name} – ${label} in Mark Twain National Forest | Local America`;
  const description = shortText(p.description, 155) || S.CATEGORY_DESCRIPTIONS[p.category] || `${p.name} on Local America`;
  const canonical = `${S.SITE}/places/${p.slug}`;
  const image = photos.length ? S.photoUrl(photos[0]) : S.SITE + LOGO;
  const found = p.free ? null : places.find((x) => x.name === 'Popular Location #2' && hasGps(x));
  const sample = found ? { ...found, photo: ((allPhotos || {})[found.id] || [])[0] || '' } : null;
  const catAbs = S.catUrl(p.category).startsWith('/#') ? S.SITE + '/' + S.catUrl(p.category).slice(1) : S.SITE + S.catUrl(p.category);

  // Lets Google show "Home › Campsites › Campsite #8" in search results. No coordinates in here.
  // Also a hidden label for Google and AI answers: what kind of public-land place this is and which town
  // it's near. Never coordinates (not even for free places), so paid GPS can't leak through here.
  const placeLd = {
    '@type': 'Place', name: p.name, url: canonical, description,
    isAccessibleForFree: p.free,
    containedInPlace: { '@type': 'Place', name: 'Mark Twain National Forest' },
    ...(photos.length ? { image: photos.slice(0, 3).map((k) => S.SITE + S.sizedUrl(k, 1080)) } : {}),
    ...(near ? { additionalProperty: { '@type': 'PropertyValue', name: 'Near', value: `About ${near.miles} miles from ${near.town}, Missouri` } } : {})
  };
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: S.SITE + '/' },
        { '@type': 'ListItem', position: 2, name: label, item: catAbs },
        { '@type': 'ListItem', position: 3, name: p.name, item: canonical }
      ]
    }, placeLd]
  };

  const html = frame({
    title, description, canonical, image, jsonLd,
    body: placeBody(p, photos, sample, near, explore, facts),
    signup: (facts && facts.near_town) || (near && near.town) || '',
    placePage: true, forSale: !hasGps(p),
    bodyAttrs: ` data-place-id="${Number(p.id)}"`
  });
  // After 5 minutes the next visitor still gets the saved copy at once while a fresh one is made (for up to an hour)
  send(res, 200, html, 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600');
};

// For the checks run before merging
module.exports._test = { frame, placeBody, hasGps };
// Shared with the town pages (/near/ava)
module.exports._shared = { frame, esc, icon, roadInfo, LOGO, PRICE };
