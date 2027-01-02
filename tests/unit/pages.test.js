// The Google-facing pages (place pages, town pages, category pages, page list) built from pretend data,
// including a paid place whose GPS "leaks" out of the database, as if the public view were broken one day.
// The pages must still never show it. Run from the repo root: node --test tests/unit/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../lib/site');

const ROOT = path.join(__dirname, '..', '..');
const FREE = { id: 1, name: 'Dead End #1', category: 'Dead end trails', access: 'Free', latitude: 37.58007, longitude: -92.31136, description: 'Two dead end trails off a forest road.' };
const SAMPLE = { id: 2, name: 'Popular Location #2', category: 'Popular locations', access: 'Free', latitude: 36.81234, longitude: -92.45678, description: 'A popular spot.' };
const PAID = { id: 3, name: 'Campsite #8', category: 'Established campsites', access: 'Paid', latitude: 37.11111, longitude: -92.22222, description: 'A good spot to set up camp.' };
const PAID2 = { id: 4, name: 'Wheeling #2', category: 'Wheeling', access: 'Paid', latitude: 36.99999, longitude: -91.88888, description: 'Good rocks to crawl.' };
const ROWS = [FREE, SAMPLE, PAID, PAID2];
const FREE_ROWS = [FREE, SAMPLE];

// Pretend database: answers the same calls the pages make to the live one
let factsDown = false;
let roads = [{ location_id: 3, road: 'stock' }, { location_id: 1, road: 'stock' }];
global.fetch = async (url, init = {}) => {
  const u = String(url);
  const json = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.includes('/rest/v1/poi_public_locations')) return json(ROWS);
  if (u.includes('/rest/v1/poi_public_photos')) return json([]);
  if (u.includes('/rest/v1/poi_place_facts')) {
    if (factsDown) return new Response('{}', { status: 500 });
    return json(u.includes('road=not.is.null') ? roads : []);
  }
  if (u.includes('/rest/v1/rpc/poi_distances')) {
    const at = JSON.parse(init.body || '{}');
    return json(ROWS.map((r) => ({ id: r.id, miles: Math.round(S.milesBetween({ latitude: at.user_lat, longitude: at.user_lng }, r)) })));
  }
  throw new Error('Unexpected call in the test: ' + u);
};

// Runs one of the api/ pages the way Vercel does
function call(name, query) {
  const handler = require(path.join(ROOT, 'api', name + '.js'));
  return new Promise((resolve, reject) => {
    const headers = {};
    const res = {
      statusCode: 200, headersSent: false,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      getHeader(k) { return headers[k.toLowerCase()]; },
      end(body) { resolve({ status: this.statusCode, headers, body: body == null ? '' : String(body) }); }
    };
    Promise.resolve(handler({ query, headers: {}, method: 'GET', url: '/' }, res)).catch(reject);
  });
}

test('a paid place page shows no GPS, even if the database sent it', async () => {
  const r = await call('place', { s: 'campsite-8' });
  assert.equal(r.status, 200);
  assert.ok(!r.body.includes('37.111') && !r.body.includes('92.222'), 'the paid GPS is on the page');
  assert.deepEqual(S.strayCoordinates(r.body, FREE_ROWS), [], 'GPS that is not a free place is on the page');
  assert.ok(r.body.includes(`Unlock GPS for ${S.PRICE}`), 'the $4.99 unlock button is missing');
  assert.ok(r.body.includes('Secure checkout by Stripe'), 'the secure checkout line is missing');
});

test('a paid place page says what you get, and never says "exact GPS"', async () => {
  const r = (await call('place', { s: 'campsite-8' })).body;
  assert.ok(r.includes(`What you get for ${S.PRICE}`) && r.includes('On public land'), 'the page does not say what you get');
  assert.ok(!/exact GPS/i.test(r), 'the page says "exact GPS"');
  assert.ok(r.indexOf('data-testid="top-notes"') < r.indexOf('data-act="unlock"'), 'the button comes before what the place is like');
  const app = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/exact GPS coordinates/i.test(app), 'the app\'s place page says "exact GPS"');
});

test('the road line: the owner\'s words on paid places a stock 4WD can make, the old line on the rest', async () => {
  const OLD = 'Road not verified.';
  const stock = (await call('place', { s: 'campsite-8' })).body;
  assert.ok(stock.includes(S.STOCK_LINE) && !stock.includes(OLD), 'a place marked stock has the wrong line');
  assert.ok(stock.includes('Rough roads likely'), 'the road label changed too');
  const other = (await call('place', { s: 'wheeling-2' })).body;
  assert.ok(other.includes(OLD) && !other.includes(S.STOCK_LINE), 'a place that is not marked has the wrong line');
  assert.ok(!(await call('place', { s: 'dead-end-1' })).body.includes(S.STOCK_LINE), 'a free place has the line');
  // The app says exactly the same, and only through the same mark
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(html.split(S.STOCK_LINE).length, 2, 'the app has a different line');
  assert.equal(html.split(S.EASY_LINE).length, 2, 'the app has a different line for easy places');
  assert.match(html, /const roadLine = \(l\) => \(isFree\(l\) \? '' : \(\{ stock: STOCK_LINE, easy: EASY_LINE \}\)\[roadFact\(l\)\] \|\| ''\);/);
});

test('the app and the Google pages bring their own look, fonts and scripts (nothing slow from other sites)', async () => {
  const pages = { home: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), place: (await call('place', { s: 'campsite-8' })).body, town: (await call('near', { t: 'ava' })).body, faq: (await call('faq', {})).body };
  const v = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'la.css'), 'utf8')).digest('hex').slice(0, 10);
  for (const [name, html] of Object.entries(pages)) {
    assert.ok(!/cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html), name + ' loads something from another site');
    assert.equal(html.split(`/la.css?v=${v}"`).length, 2, name + ' does not load the newest la.css (run node tools/build-css/build.js)');
    assert.ok(html.lastIndexOf('</style>', html.indexOf('/la.css?v=')) > 0, name + ': la.css has to come after the page\'s own styles');
    for (const m of html.matchAll(/["(](\/(?:fonts|vendor)\/[^")]+)[")]/g)) assert.ok(fs.existsSync(path.join(ROOT, m[1])), m[1] + ' is missing');
  }
});

test('a place page still works when the road notes don\'t load', async () => {
  const file = path.join(ROOT, 'api', '_site.js'), placeFile = path.join(ROOT, 'api', 'place.js');
  factsDown = true;
  delete require.cache[file]; delete require.cache[placeFile]; // start fresh, without the remembered places
  try {
    const r = await call('place', { s: 'campsite-8' });
    assert.equal(r.status, 200);
    assert.ok(r.body.includes('Road not verified.') && r.body.includes(`Unlock GPS for ${S.PRICE}`));
  } finally {
    factsDown = false;
    delete require.cache[file]; delete require.cache[placeFile];
  }
});

test('a paid place marked easy is green on its page and on the town page, and still costs $4.99 with no GPS', async () => {
  const files = ['_site.js', 'place.js', 'near.js'].map((f) => path.join(ROOT, 'api', f));
  const fresh = () => files.forEach((f) => { delete require.cache[f]; }); // forget the remembered places
  const usual = roads;
  roads = [{ location_id: 3, road: 'easy' }];
  fresh();
  try {
    const page = (await call('place', { s: 'campsite-8' })).body;
    assert.ok(page.includes('Easy access') && page.includes(S.EASY_LINE), 'the place page is not green');
    assert.ok(!page.includes('Rough roads likely') && !page.includes('Road not verified.') && !page.includes(S.STOCK_LINE), 'an old road line is still there');
    assert.ok(page.includes(`Unlock GPS for ${S.PRICE}`) && !page.includes('37.111') && !page.includes('92.222'), 'the unlock or the GPS changed');
    const tile = /<article(?:(?!<\/article>)[\s\S])*campsite-8(?:(?!<\/article>)[\s\S])*<\/article>/.exec((await call('near', { t: 'mountain-grove' })).body);
    assert.ok(tile && tile[0].includes('Easy access') && !tile[0].includes('Rough roads likely'), 'the town page tile is not green');
  } finally {
    roads = usual;
    fresh();
  }
});

test('a free place page shows its GPS', async () => {
  const r = await call('place', { s: 'dead-end-1' });
  assert.equal(r.status, 200);
  assert.ok(r.body.includes('37.58007') && r.body.includes('-92.31136'), 'the free GPS is missing');
  assert.ok(!r.body.includes(`Unlock GPS for ${S.PRICE}`), 'a free place offers an unlock');
});

test('an unknown place page answers "not found"', async () => {
  const r = await call('place', { s: 'cave-4' });
  assert.equal(r.status, 404);
});

test('town pages show no coordinates and say nothing about caves', async () => {
  const { TOWNS } = require(path.join(ROOT, 'api', '_site.js'));
  assert.ok(TOWNS.length >= 10);
  for (const t of TOWNS) {
    assert.ok(!S.CAVE_WORD.test(t.intro), `${t.name}'s intro mentions caves`);
    const r = await call('near', { t: t.slug });
    assert.equal(r.status, 200, `${t.name} page`);
    assert.ok(!S.hasAnyCoordinates(r.body), `${t.name} page shows coordinates`);
    assert.ok(!S.CAVE_WORD.test(r.body), `${t.name} page mentions caves`);
  }
});

test('town + type pages: only with 2 or more in range, closest first, no coordinates', async () => {
  const site = require(path.join(ROOT, 'api', '_site.js'));
  const near = require(path.join(ROOT, 'api', 'near.js'));
  const places = ROWS.map((r) => ({ id: r.id, name: r.name, slug: S.toSlug(r.name), category: 'Established campsites', free: r.access === 'Free',
    latitude: r.access === 'Free' ? r.latitude : null, longitude: r.access === 'Free' ? r.longitude : null }));
  const types = site.townTypes(places, { 1: 30, 2: 12, 3: 40, 4: 3 });
  assert.equal(types.length, 1);
  assert.equal(types[0].slug, 'camp');
  assert.deepEqual(types[0].items.map((x) => x.place.id), [4, 2, 1], 'closest first, and the one past 35 miles is left out');
  assert.equal(site.townTypes(places, { 1: 10 }).length, 0, 'a single place of a type makes no page');
  const town = site.TOWNS[0];
  const html = near._test.typeBody(town, types[0], {});
  assert.ok(html.includes(`Campsites near ${town.name}, Missouri`));
  assert.ok(!html.includes('37.111') && !html.includes('92.222') && !html.includes('36.999'), 'paid GPS on the page');
  assert.ok(!S.CAVE_WORD.test(html));
  const missing = await call('near', { t: town.slug, ty: 'no-such-type' });
  assert.equal(missing.status, 404);
});

test('town pages: 4x4 types first in winter, closest first the rest of the year', () => {
  const near = require(path.join(ROOT, 'api', 'near.js'))._test;
  const places = ['Swimming holes', 'Mud holes/trails', 'Wheeling'].map((category, i) => ({ id: i + 1, name: 'P' + i, slug: 'p' + i, category, free: false }));
  const order = (winter) => near.buildGroups(places, { 1: 5, 2: 10, 3: 20 }, 35, winter).map((g) => g.items[0].place.id);
  assert.deepEqual(order(true), [3, 2, 1]);
  assert.deepEqual(order(false), [1, 2, 3]);
  assert.equal(near.isWinter(new Date('2026-12-29T18:00:00Z')), true);
  assert.equal(near.isWinter(new Date('2027-04-01T03:00:00Z')), true, 'still March 31 in Missouri');
  assert.equal(near.isWinter(new Date('2027-07-01T18:00:00Z')), false);
});

test('town, towns list and FAQ pages have the bottom menu, and nothing says "Paid access"', async () => {
  for (const r of [await call('near', { t: 'ava' }), await call('near', {}), await call('faq', {}), await call('place', { s: 'campsite-8' })]) {
    assert.equal(r.body.split('class="bottom-nav ').length, 2, 'the bottom menu is missing or doubled');
    assert.ok(!r.body.includes('Paid access'), 'the old label is back');
  }
  assert.ok(!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes("'Paid access'"), 'the app has the old label');
});

test('the towns farther from the forest look farther out than the others, and every list of towns matches', async () => {
  const site = require(path.join(ROOT, 'api', '_site.js'));
  const reach = Object.fromEntries(site.TOWNS.map((t) => [t.name, t.reach]));
  const FARTHER = { Springfield: 75, Fordland: 50, Nixa: 60, Ozark: 50, Marshfield: 60 };
  assert.deepEqual(Object.fromEntries(Object.entries(reach).filter(([, r]) => r !== 35)), FARTHER, 'a town\'s reach changed');
  const names = site.TOWNS.map((t) => t.name).sort();
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const list = (text) => [...text.matchAll(/'([A-Z][A-Za-z ]+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(list(/const TOWN_NAMES = \[([\s\S]*?)\];/.exec(read('index.html'))[1]), names, 'index.html');
  assert.deepEqual(list(/var TOWNS = \[([\s\S]*?)\];/.exec(read('signup.js'))[1]), names, 'signup.js');
  assert.deepEqual(list(/const TOWNS = \[([\s\S]*?)\n\];/.exec(read('towns.html'))[1]), names, 'towns.html');
  // The newest file that sets up the sign-up is what the database runs
  const dir = path.join(ROOT, 'supabase', 'sql');
  const sql = fs.readdirSync(dir).sort().filter((f) => !f.endsWith('.undo.sql') && fs.readFileSync(path.join(dir, f), 'utf8').includes('function public.signup_new_spots')).pop();
  assert.deepEqual(list(/p_town not in \(([\s\S]*?)\)/.exec(read('supabase/sql/' + sql))[1]), names, sql);
  const places = ROWS.map((r) => ({ id: r.id, name: r.name, slug: S.toSlug(r.name), category: 'Wheeling', free: false }));
  assert.equal(site.townTypes(places, { 1: 60, 2: 70 }).length, 0);
  assert.equal(site.townTypes(places, { 1: 60, 2: 70 }, 75).length, 1);
});

test('real links for Google and AI tools: towns list, place-type links, app tiles', async () => {
  const towns = await call('near', {});
  assert.equal(towns.status, 200);
  assert.ok(!S.hasAnyCoordinates(towns.body), 'the towns list shows coordinates');
  assert.ok(towns.body.includes('href="/near/willow-springs"') && towns.body.includes('href="/near/houston"'), 'towns list misses a town');
  const camp = await call('category', { c: 'camp' });
  assert.ok(camp.body.includes('<noscript>') && camp.body.includes('href="/places/campsite-8"'), '/camp has no plain link to its places');
  assert.ok(!camp.body.includes('href="/places/dead-end-1"'), '/camp lists another type');
  assert.ok(!S.hasAnyCoordinates(camp.body.split('<noscript>')[1].split('</noscript>')[0]), 'coordinates in the plain links');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('<a href="/near">Towns</a>') && html.includes('<a href="/swimming">'), 'home has no plain links');
  assert.ok(html.includes('placeLink(l)') && html.includes("closest('a[data-go]')"), 'app tiles lost their real addresses');
});

test('the page list for Google has no coordinates and no caves', async () => {
  const r = await call('sitemap', {});
  assert.equal(r.status, 200);
  assert.ok(!S.hasAnyCoordinates(r.body));
  assert.ok(!S.CAVE_WORD.test(r.body));
  for (const p of ROWS) assert.ok(r.body.includes(`/places/${S.toSlug(p.name)}<`), `${p.name} is missing`);
  for (const c of ['dead-ends', 'popular', 'camp', 'wheeling']) assert.ok(r.body.includes(`https://localamerica.us/${c}<`), `/${c} is missing`);
  assert.ok(!r.body.includes('/caves<'), 'the page list has /caves');
});

test('category pages work, and /caves is not one of them', async () => {
  const slugs = ['camp', 'swimming', 'views', 'bluffs', 'forgotten', 'frogs', 'legends', 'buildings', 'dead-ends', 'mud', 'hiking', 'popular', 'wheeling', 'unmarked', 'long-shot'];
  for (const c of slugs) {
    const r = await call('category', { c });
    assert.equal(r.status, 200, `/${c}`);
    assert.ok(!S.CAVE_WORD.test(r.body), `/${c} mentions caves`);
    assert.ok(r.body.includes(`<link rel="canonical" href="https://localamerica.us/${c}">`), `/${c} should be its own address for Google`);
  }
  const caves = await call('category', { c: 'caves' });
  assert.ok([301, 302, 307, 308].includes(caves.status) && caves.headers.location === '/', '/caves should go to Home');
});

test('the app file: Near me shows 5, the link preview matches, no caves anywhere', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /NEAR_PAGE_SIZE:\s*5\b/);
  assert.ok(html.includes('<link rel="canonical" href="https://localamerica.us/">'), 'home page has no canonical address');
  const previews = [...html.matchAll(/<meta (?:name="description"|property="og:description") content="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(previews.length, 2);
  for (const d of previews) assert.ok(d.includes(`find the ${S.NEAR_COUNT} places closest to you`), 'link preview: ' + d);
  for (const f of ['index.html', 'place-page.js', 'pixel.js', 'manifest.json', 'sw.js', 'cards.html', 'pins.html', 'towns.html', 'traffic.html']) {
    assert.ok(!S.CAVE_WORD.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f} mentions caves`);
  }
});

test('vercel.json: /caves goes to Home and is not a category link', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const r = (cfg.redirects || []).find((x) => x.source === '/caves');
  assert.ok(r && r.destination === '/', 'missing /caves redirect');
  for (const w of cfg.rewrites || []) assert.ok(!/caves/.test(w.source), 'a rewrite still serves /caves');
});

test('pin approvals: no Cave place type', () => {
  const src = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'pin-review', 'index.ts'), 'utf8');
  const list = /const CATEGORIES = \[([\s\S]*?)\];/.exec(src);
  assert.ok(list, 'CATEGORIES list not found');
  assert.ok(!/cave/i.test(list[1]), 'Caves is still a place type a pin can become');
  assert.match(src, /if \(CAVE\.test\(description\)\)/, 'approve should refuse a description about a cave');
});

test('Clarity: loaded on public pages only, with every GPS spot masked', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const place = fs.readFileSync(path.join(ROOT, 'api/place.js'), 'utf8');
  assert.ok(html.includes('<script src="clarity.js"></script>'), 'the app loads clarity.js');
  assert.ok(place.includes('<script src="/clarity.js"></script>'), 'place and town pages load clarity.js');
  for (const f of ['cards.html', 'pins.html', 'towns.html', 'traffic.html', 'trails.html', 'trails-beta.html']) {
    assert.ok(!/clarity/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f} is an owner page and must not load Clarity`);
  }
  // Every element that prints coordinates or the Open in Maps link sits under data-clarity-mask
  assert.ok(/data-clarity-mask="true" class="[^"]*"\>\$\{icon\('pin', 'ico-xs'\)\}<span>GPS:/.test(html), 'list card GPS is masked');
  assert.equal((html.match(/<section data-clarity-mask="true"[^>]*>\s*<p class="t-xs text-secondary">Coordinates<\/p>/g) || []).length, 1, 'app coordinates box is masked');
  assert.equal((place.match(/<section data-clarity-mask="true"[^>]*>\s*<p class="t-xs text-secondary">Coordinates<\/p>/g) || []).length, 1, 'place page coordinates box is masked');
  const header = /<div data-clarity-mask="true" class="flex flex-wrap items-center gap-x-5 gap-y-2 t-sm text-secondary">/;
  assert.ok(header.test(html), 'app place header GPS is masked');
  assert.ok(header.test(place), 'place page header GPS is masked');
  // Clarity sends the address of any tapped link even when masked, so the app's Maps button has no address in the page
  assert.ok(!/<a [^>]*data-act="maps"/.test(html), 'the app Open in Maps must be a button, not a link with GPS in it');
  const js = fs.readFileSync(path.join(ROOT, 'clarity.js'), 'utf8');
  assert.ok(/la_owner/.test(js), "the owner's browser is never recorded");
});

test('the FAQ page shows the price, counts and no coordinates', async () => {
  const r = await call('faq', {});
  assert.equal(r.status, 200);
  assert.ok(!S.hasAnyCoordinates(r.body), 'the FAQ page shows coordinates');
  assert.ok(r.body.includes(`unlock one place's GPS for ${S.PRICE}`), 'the price is missing');
  assert.ok(r.body.includes('2 places are free') && r.body.includes('4 places in 4 place types'), 'the counts are wrong');
  assert.ok(r.body.includes('"@type":"FAQPage"'), 'the hidden FAQ labels are missing');
  assert.ok(r.body.includes('href="/near/west-plains"'), 'the town links are missing');
  assert.ok(r.body.includes('Local America FAQ') && !r.body.includes('ATV'), 'the FAQ title or ATV removal is wrong');
  assert.ok(!/\bguide\b/i.test(r.body), 'the FAQ calls Local America a guide');
  const map = await call('sitemap', {});
  assert.ok(map.body.includes('<loc>https://localamerica.us/faq</loc>'), 'the FAQ is not in the page list');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('<a href="/faq">'), 'Home and About have no link to the FAQ');
});

test('a place can show several videos, in order, and page-only ones stay off the Videos page', async () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'videos.json'), 'utf8'));
  for (const v of list) {
    assert.match(v.file, /^[A-Za-z0-9_-]{5,80}\.mp4$/);
    if (v.also) assert.ok(v.also.every(Number.isInteger), v.file + ': "also" must be place ids');
    if (v.pageOnly) assert.ok(Number.isInteger(v.place), v.file + ' would show nowhere');
    if (v.site) assert.ok(fs.existsSync(path.join(ROOT, 'place-videos', v.file)), v.file + ' is not in place-videos/');
  }
  const want = list.filter((v) => v.place === 194 || (v.also || []).includes(194)).sort((a, b) => (a.rank || 99) - (b.rank || 99)).map((v) => v.file);
  assert.ok(want.length > 1, 'Trail #10 should have several videos');
  ROWS.push({ id: 194, name: 'Trail #10', category: 'Unmarked trails', access: 'Paid', latitude: 36.77777, longitude: -91.77777, description: 'Two trails in one.' });
  const fresh = () => { for (const f of ['place', '_site']) delete require.cache[path.join(ROOT, 'api', f + '.js')]; };
  fresh(); // the pages keep the place list for a few minutes
  try {
    const r = await call('place', { s: 'trail-10' });
    assert.equal(r.status, 200);
    assert.deepEqual([...r.body.matchAll(/data-src="[^"]*\/([^/"]+\.mp4)#t=[\d.]+"/g)].map((m) => m[1]), want);
    assert.ok(!r.body.includes('36.777') && !r.body.includes('91.777'), 'the paid GPS is on the page');
  } finally { ROWS.pop(); fresh(); }
});
