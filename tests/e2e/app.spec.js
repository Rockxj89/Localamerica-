// The app in a real (phone-sized) browser: GPS shown or hidden, the $4.99 unlock, the unlock being saved in
// the buyer's browser, Near me, and no caves. Uses the live public place data (read only).
// Checkout is answered by a pretend checkout inside the test, so no Stripe checkout is ever opened, and
// guard() stops every visit from reaching Traffic, the Meta pixel or anything else outside the app.
const { test, expect } = require('@playwright/test');
const S = require('../lib/site');

const FAKE_GPS = { latitude: 36.00001, longitude: -92.00001 }; // made up; only ever shown inside the test
const ALLOWED_HOSTS = new Set(['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com']);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

let places, free, paid, freePlaces, roads;
test.beforeAll(async () => {
  places = await S.publicPlaces();
  roads = await S.roadMarks();
  freePlaces = places.filter(S.isFree);
  free = freePlaces.find((p) => p.latitude != null && p.category !== 'Popular locations') || freePlaces[0];
  paid = places.find((p) => !S.isFree(p) && p.category === 'Established campsites') || places.find((p) => !S.isFree(p));
  expect(free, 'a free place with GPS').toBeTruthy();
  expect(paid, 'a paid place').toBeTruthy();
});

// Sends test traffic only where it's harmless, and answers checkout calls with a pretend checkout.
async function guard(context, baseURL) {
  const base = new URL(baseURL).origin;
  const state = { calls: [], unlocked: {}, sessionId: 'cs_test_pretend123', placeId: null, stopped: [], errors: [], leaked: [], traffic: [] };
  // Any script error on a page fails the test, and so does any visit-counting or pixel request that
  // got through (both checked by noErrors at the end of each test)
  const watch = (pg) => pg.on('pageerror', (e) => state.errors.push(String(e.message || e)));
  context.pages().forEach(watch);
  context.on('page', watch);
  context.on('requestfinished', (r) => { if (/poi_traffic_events|facebook\.(com|net)/.test(r.url())) state.leaked.push(r.method() + ' ' + new URL(r.url()).hostname); });
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    if (url.href.split('?')[0] === S.CHECKOUT_URL) {
      if (method === 'OPTIONS') return route.fulfill({ status: 200, headers: CORS, body: 'ok' });
      const body = JSON.parse(req.postData() || '{}');
      state.calls.push(body);
      let answer = { ok: false, error: 'Unknown action.' };
      if (body.action === 'unlocked') answer = { ok: true, places: state.unlocked[body.token] || [] };
      if (body.action === 'start') answer = { ok: true, url: `https://checkout.stripe.com/c/pay/${state.sessionId}` };
      if (body.action === 'complete' && body.sessionId === state.sessionId && state.placeId != null) {
        state.unlocked[body.token] = [{ id: state.placeId, ...FAKE_GPS }];
        answer = { ok: true, locationId: state.placeId };
      }
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(answer) });
    }
    if (url.hostname === 'checkout.stripe.com') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Pretend Stripe page (test)</p>' });
    }
    if (url.hostname === new URL(S.SUPABASE_URL).hostname) {
      if (url.pathname.startsWith('/storage/')) return route.abort(); // photos aren't needed; saves bandwidth
      const read = method === 'GET' || method === 'HEAD' || (method === 'POST' && (url.pathname === '/rest/v1/rpc/poi_distances' || url.pathname === '/functions/v1/road-miles'));
      if (read) return route.continue();
      if (method === 'POST' && url.pathname === '/rest/v1/poi_traffic_events') {
        try { state.traffic.push(...[].concat(JSON.parse(req.postData() || '[]'))); } catch (e) { /* not JSON */ }
      }
      state.stopped.push(`${method} ${url.pathname}`); // visit counting and anything else that writes
      return route.abort();
    }
    if (url.hostname === 'route.localamerica.us') return route.continue(); // road miles for Near me
    // Offline copies, only for runs on a computer that can't reach the script sites (not used on GitHub)
    if (process.env.LA_LOCAL_CDN_DIR && url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('supabase-js')) {
      return route.fulfill({ path: require('path').join(process.env.LA_LOCAL_CDN_DIR, 'supabase.js'), contentType: 'text/javascript' });
    }
    if (process.env.LA_LOCAL_CDN_DIR && (url.hostname === 'cdn.tailwindcss.com' || url.hostname.startsWith('fonts.'))) {
      // tailwind.js in that folder (optional): the built styles as a script, so taps land where they do for real
      const tw = require('path').join(process.env.LA_LOCAL_CDN_DIR, 'tailwind.js');
      if (url.hostname === 'cdn.tailwindcss.com' && require('fs').existsSync(tw)) return route.fulfill({ path: tw, contentType: 'text/javascript' });
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.tailwind = window.tailwind || {};' });
    }
    if (url.origin === base || ALLOWED_HOSTS.has(url.hostname)) {
      if (req.resourceType() === 'image' || url.pathname.startsWith('/_vercel/image')) return route.abort();
      return route.continue();
    }
    state.stopped.push(url.hostname); // the Meta pixel and anything else
    return route.abort();
  });
  return state;
}

const noErrors = (state) => {
  expect(state.errors, 'script errors on the page').toEqual([]);
  expect(state.leaked, 'visit counting or the pixel got through').toEqual([]);
};
// The run log is public: these checks report counts and yes/no, never the page's numbers or text
const strayCount = async (page) => S.strayCoordinates(await page.content(), freePlaces).length;
const mentionsCaves = async (page) => S.CAVE_WORD.test(await bodyText(page)) || S.CAVE_WORD.test(await page.content());
const bodyText = (page) => page.evaluate(() => document.body.innerText);
const token = (page) => page.evaluate(() => localStorage.getItem('la_access_token'));
const gpsText = (p) => `${Number(p.latitude).toFixed(5)}, ${Number(p.longitude).toFixed(5)}`;

// A locked paid place has two Unlock buttons with the same words: one on the first screen, one in the box that says what you get
const boxUnlock = (page) => page.getByTestId('unlock-box').getByRole('button', { name: `Unlock GPS for ${S.PRICE}` });

test('a free place shows its GPS', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/#/p/${free.id}`);
  await expect(page.locator('h1', { hasText: free.name })).toBeVisible();
  await expect(page.getByText(gpsText(free)).first()).toBeVisible();
  await expect(page.getByText('Free access').first()).toBeVisible();
  await expect(page.getByText(`Unlock GPS for ${S.PRICE}`)).toHaveCount(0);
  noErrors(state);
});

test('a paid place shows no GPS, only the $4.99 unlock', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/#/p/${paid.id}`);
  await expect(page.locator('h1', { hasText: paid.name })).toBeVisible();
  await expect(boxUnlock(page)).toBeVisible();
  await expect(page.getByText('Secure checkout by Stripe')).toBeVisible();
  expect(await strayCount(page), 'GPS-looking numbers that are not a free place').toBe(0);
  noErrors(state);
});

test('the unlock button opens a Stripe checkout for that place, tied to this browser', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/#/p/${paid.id}`);
  await boxUnlock(page).click();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
  const start = state.calls.find((c) => c.action === 'start');
  expect(start, 'the app asked checkout to start').toBeTruthy();
  expect(Number(start.locationId)).toBe(Number(paid.id));
  expect(start.token).toMatch(/^[a-f0-9]{64}$/);
  expect(start.returnUrl.startsWith(new URL(baseURL).origin)).toBe(true);
  noErrors(state);
});

test('after paying, the GPS shows, stays after a reload, and only in that browser', async ({ browser, baseURL }) => {
  const buyer = await browser.newContext();
  const state = await guard(buyer, baseURL);
  state.placeId = paid.id;
  const page = await buyer.newPage();
  // Stripe sends the buyer back here after paying
  await page.goto(`/?checkout=success&session_id=${state.sessionId}#/p/${paid.id}`);
  await expect(page.getByTestId('place-hero').getByText('GPS unlocked', { exact: true })).toBeVisible();
  await expect(page.getByText('Payment confirmed.')).toBeVisible();
  await expect(page.getByText(gpsText(FAKE_GPS)).first()).toBeVisible();
  const t = await token(page);
  const complete = state.calls.find((c) => c.action === 'complete');
  expect(complete.token).toBe(t);
  // Later visit in the same browser: the saved purchase brings the GPS back
  state.calls.length = 0;
  await page.goto('/');
  await page.goto(`/#/p/${paid.id}`);
  await page.reload();
  await expect(page.locator('h1', { hasText: paid.name })).toBeVisible();
  await expect(page.getByText(gpsText(FAKE_GPS)).first()).toBeVisible();
  expect(await token(page)).toBe(t);
  expect(state.calls.some((c) => c.action === 'unlocked' && c.token === t)).toBe(true);
  // A different browser (or a cleared one) doesn't get it
  const other = await browser.newContext();
  const otherState = await guard(other, baseURL);
  otherState.unlocked = state.unlocked;
  const page2 = await other.newPage();
  await page2.goto(`/#/p/${paid.id}`);
  await expect(boxUnlock(page2)).toBeVisible();
  expect((await bodyText(page2)).includes(gpsText(FAKE_GPS)), 'the other browser shows the GPS').toBe(false);
  expect(await token(page2)).not.toBe(t);
  noErrors(state);
  noErrors(otherState);
  await buyer.close();
  await other.close();
});

// Opens the app where a phone would be, with its location switched on
async function appAt(browser, baseURL, spot, hash) {
  const context = await browser.newContext({ geolocation: spot, permissions: ['geolocation'] });
  const state = await guard(context, baseURL);
  const page = await context.newPage();
  await page.goto('/' + hash);
  return { context, state, page };
}
const placeCards = (page) => page.locator('article:has(a[data-go^="#/p/"])');
const milesOf = async (loc) => (await loc.locator('[data-miles]').allTextContents()).map((l) => Number(/^([\d.]+) miles$/.exec(l)[1]));

for (const [town, spot, list, name] of [
  ['Ava', S.AVA, 'camp', 'campsites'],
  // About an hour out, where Near me used to stop at 75 miles and come up short
  ['Springfield', S.SPRINGFIELD, 'bluffs', 'rappelling bluffs'],
  ['Springfield', S.SPRINGFIELD, 'dead-ends', 'dead-end trails'] // free places, measured from the phone
]) {
  test(`Near me shows only the closest 5, nearest first (${name} from ${town})`, async ({ browser, baseURL }) => {
    const { context, state, page } = await appAt(browser, baseURL, spot, `#/c/${list}`);
    const lookups = [];
    page.on('request', (r) => { if (/road-miles$/.test(r.url()) && r.method() === 'POST') lookups.push(JSON.parse(r.postData())); });
    let routes = 0;
    page.on('request', (r) => { if (r.url() === 'https://route.localamerica.us/route' && r.method() === 'POST') routes++; });
    await page.getByRole('button', { name: 'Near me' }).click();
    await expect(page.getByText(`Showing the closest ${S.NEAR_COUNT} ${name}.`)).toBeVisible();
    await expect(placeCards(page)).toHaveCount(S.NEAR_COUNT);
    await expect(page.getByRole('button', { name: 'Show more places' })).toHaveCount(0);
    const miles = await milesOf(placeCards(page));
    expect(miles.length).toBe(S.NEAR_COUNT);
    expect(miles, 'nearest first').toEqual([...miles].sort((a, b) => a - b));
    // (Road miles come from the route server, so the test checks order and count, not the exact list.)
    expect(lookups.length + routes, 'nothing was looked up').toBeGreaterThan(0);
    expect(lookups.length, 'the server was asked more than once').toBeLessThanOrEqual(1);
    expect(routes, 'too many lookups from the phone').toBeLessThanOrEqual(15);
    for (const l of lookups) expect(l.closest).toBeLessThanOrEqual(15);
    expect(await bodyText(page)).not.toMatch(/75-mile/);
    noErrors(state);
    await context.close();
  });
}

test('Near me still shows the closest 5 when the route server has no answer', async ({ browser, baseURL }) => {
  const { context, state, page } = await appAt(browser, baseURL, S.SPRINGFIELD, '#/c/swimming');
  await context.route(/route\.localamerica\.us|\/functions\/v1\/road-miles/, (r) => r.abort());
  await page.getByRole('button', { name: 'Near me' }).click();
  await expect(placeCards(page).locator('[data-miles]')).toHaveCount(S.NEAR_COUNT);
  const miles = await milesOf(placeCards(page));
  expect(miles).toEqual([...miles].sort((a, b) => a - b));
  noErrors(state);
  await context.close();
});

test('Distance: the tapped card gets its miles, then the rest of the screen fills in', async ({ browser, baseURL }) => {
  const { context, state, page } = await appAt(browser, baseURL, S.AVA, '#/c/swimming');
  const cards = placeCards(page);
  await expect(cards.nth(5)).toBeVisible();
  const n = await cards.count();
  await cards.nth(3).getByRole('button', { name: /^Show distance to/ }).click();
  await expect(cards.nth(3).locator('[data-miles]')).toBeVisible();
  await expect(cards.nth(3).getByRole('button', { name: /^Buy now/ })).toBeVisible();
  await expect(cards.locator('[data-miles]')).toHaveCount(n);
  // One visit counts as one Near me tap, like before
  expect(state.traffic.filter((e) => e.event_type === 'near_me_click').length).toBe(1);
  await expect.poll(() => state.traffic.filter((e) => e.event_type === 'near_me_results').length).toBe(1);
  // Near me right after that uses the same location and still shows 5
  await page.getByRole('button', { name: 'Near me' }).click();
  await expect(cards).toHaveCount(S.NEAR_COUNT);
  expect(state.traffic.filter((e) => e.event_type === 'near_me_click').length).toBe(1);
  noErrors(state);
  await context.close();
});

test('a place with no road miles still shows if it is one of the closest', async ({ browser, baseURL }) => {
  const { context, state, page } = await appAt(browser, baseURL, S.AVA, '#/c/swimming');
  const straight = Object.fromEntries((await S.distancesFrom(S.AVA)).map((r) => [r.id, Number(r.miles)]));
  // The route server has no answer for the 3 closest places, and answers for the rest
  await context.route(/\/functions\/v1\/road-miles/, async (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ status: 200, headers: CORS });
    const ids = JSON.parse(r.request().postData()).ids.sort((a, b) => straight[a] - straight[b]);
    return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json',
      body: JSON.stringify({ miles: Object.fromEntries(ids.slice(3, 15).map((id) => [id, Math.round(straight[id] * 1.6)])) }) });
  });
  await page.getByRole('button', { name: 'Near me' }).click();
  await expect(placeCards(page).locator('[data-miles]')).toHaveCount(S.NEAR_COUNT);
  const closest = Math.min(...places.filter((p) => p.category === 'Swimming holes').map((p) => straight[p.id]));
  expect((await milesOf(placeCards(page)))[0], 'the closest place was skipped').toBe(Math.max(1, Math.round(closest * 1.4)));
  noErrors(state);
  await context.close();
});

test('moving on while Near me is still looking never leaves its button stuck', async ({ browser, baseURL }) => {
  const { context, state, page } = await appAt(browser, baseURL, S.AVA, '#/c/camp');
  await context.route(/\/functions\/v1\/road-miles/, async (r) => { await new Promise((done) => setTimeout(done, 1500)); return r.fallback(); });
  const near = page.getByRole('button', { name: 'Near me' });
  await near.click();
  await page.evaluate(() => { location.hash = '#/c/swimming'; });
  await expect(page.locator('h1', { hasText: 'Swimming holes' })).toBeVisible();
  await expect(near).toBeEnabled();
  await near.click();
  await expect(page.getByText(`Showing the closest ${S.NEAR_COUNT} swimming holes.`)).toBeVisible();
  // Distance on a card, then another list straight away
  await page.getByRole('button', { name: 'Show all swimming holes' }).click();
  await page.evaluate(() => { location.hash = '#/c/views'; });
  await placeCards(page).nth(1).getByRole('button', { name: /^Show distance to/ }).click();
  await page.evaluate(() => { location.hash = '#/c/mud'; });
  await expect(page.locator('h1', { hasText: 'Mud holes' })).toBeVisible();
  await expect(near).toBeEnabled();
  noErrors(state);
  await context.close();
});

test('Distance with no signal says Unavailable, and one tap later fixes every card', async ({ browser, baseURL }) => {
  const { context, state, page } = await appAt(browser, baseURL, S.AVA, '#/c/views');
  const cards = placeCards(page);
  await expect(cards.nth(5)).toBeVisible();
  const n = await cards.count();
  const dead = /route\.localamerica\.us|\/functions\/v1\/road-miles|\/rpc\/poi_distances/;
  await context.route(dead, (r) => r.abort());
  await cards.nth(0).getByRole('button', { name: /^Show distance to/ }).click();
  await expect(cards.getByText('Unavailable')).toHaveCount(n);
  await context.unroute(dead);
  await cards.nth(2).getByRole('button', { name: /^Show distance to/ }).click();
  await expect(cards.locator('[data-miles]')).toHaveCount(n);
  noErrors(state);
  await context.close();
});

test('Near me with location switched off says so, and offers another try', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ permissions: [] });
  const state = await guard(context, baseURL);
  const page = await context.newPage();
  await page.goto('/#/c/swimming');
  await page.getByRole('button', { name: 'Near me' }).click();
  await expect(page.getByText('Location access was blocked. Allow it in your browser, then try again.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled();
  noErrors(state);
  await context.close();
});

test('searching a town shows its page first, the towns around Springfield included', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto('/');
  const box = page.getByRole('searchbox');
  for (const [typed, slug] of [['Springfield', 'springfield'], ['fordland mo', 'fordland'], ['near ava', 'ava'], ['spring', 'springfield'], ['nixa', 'nixa'], ['ozark mo', 'ozark'], ['Marshfield', 'marshfield']]) {
    await box.fill(typed);
    const tiles = page.getByTestId('town-results').locator('a[href^="/near/"]');
    await expect(tiles).toHaveCount(1);
    await expect(tiles).toHaveAttribute('href', '/near/' + slug);
    await expect(page.getByText('No places match.')).toHaveCount(0);
  }
  await box.fill('zzzz');
  await expect(page.getByText('No places match.')).toBeVisible();
  await box.fill('swim');
  await expect(page.getByTestId('town-results')).toHaveCount(0);
  noErrors(state);
  for (const slug of ['springfield', 'fordland', 'nixa', 'ozark', 'marshfield']) {
    await page.goto('/near/' + slug);
    await expect(page.locator('a[href^="/places/"]').nth(4)).toBeVisible();
    await expect(page.locator('select[name="town"]')).toHaveValue(slug[0].toUpperCase() + slug.slice(1));
  }
  noErrors(state);
});

// Owner's rule since Dec 27, 2026: no flag over a location's picture (Home keeps its flag)
test('no flag over the photo at the top of a place page', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/#/p/${paid.id}`);
  const top = page.getByTestId('place-hero');
  await expect(top.locator('.hero-img')).toHaveCount(1);
  await expect(page.locator('canvas[data-flag]:visible')).toHaveCount(0);

  await page.goto(`/places/${S.toSlug(paid.name)}`);
  await expect(top.locator('.hero-img')).toHaveCount(1);
  await expect(page.locator('canvas[data-flag]:visible')).toHaveCount(0);

  await page.goto('/');
  await expect(page.locator('.hero canvas[data-flag]')).toBeVisible();
  noErrors(state);
});

// Examples are picked by their mark in the database, so the owner can switch any place without breaking this test
for (const mark of ['stock', 'easy', '']) {
  const says = { stock: 'a stock 4WD can make it', easy: 'any vehicle, in green', '': 'not marked: the old line' }[mark];
  test(`the road label and line (${says})`, async ({ page, context, baseURL }) => {
    const p = places.find((x) => !S.isFree(x) && S.isRoughType(x) && (roads[x.id] || '') === mark);
    test.skip(!p, 'no paid place has this mark right now');
    const state = await guard(context, baseURL);
    const label = mark === 'easy' ? 'Easy access' : 'Rough roads likely';
    const line = { stock: S.STOCK_LINE, easy: S.EASY_LINE, '': 'Road not verified.' }[mark];

    for (const at of [`/#/p/${p.id}`, `/places/${S.toSlug(p.name)}`]) {
      await page.goto(at);
      const top = page.getByTestId('place-hero');
      await expect(top.locator('h1', { hasText: p.name })).toBeVisible();
      await expect(top.getByText('On public land')).toBeVisible();
      await expect(page.getByTestId('top-road-line')).toHaveText(S.TOP_LINE[mark]);
      await expect(page.getByText(label, { exact: true })).toBeVisible(); // under "Getting there"
      await expect(page.getByTestId('road-line')).toContainText(line);
      await expect(page.getByText(S.STOCK_LINE)).toHaveCount(mark === 'stock' ? 1 : 0);
      await expect(page.getByText(S.EASY_LINE)).toHaveCount(mark === 'easy' ? 1 : 0);
      await expect(page.getByText('Road not verified.')).toHaveCount(mark === '' ? 1 : 0);
    }
    noErrors(state);
  });
}

test('tiles have real addresses for Google, but a tap stays inside the app', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto('/');
  const tile = page.locator('a[data-go="#/c/swimming"]');
  await expect(tile).toHaveAttribute('href', '/swimming');
  await expect(page.locator('a[data-go="#/towns"]')).toHaveAttribute('href', '/near');
  await tile.click();
  await expect(page).toHaveURL(/\/#\/c\/swimming$/);
  const card = page.locator('a[data-go^="#/p/"]').first();
  await expect(card).toHaveAttribute('href', /^\/places\/[a-z0-9-]+$/);
  const go = await card.getAttribute('data-go');
  await card.click();
  await expect(page).toHaveURL(new RegExp('/' + go.replace(/[#/]/g, (c) => '\\' + c) + '$'));
  noErrors(state);
});

test('no caves: not on Home, not on About, and /caves goes to Home', async ({ page, context, baseURL, request }) => {
  const state = await guard(context, baseURL);
  await page.goto('/');
  await expect(page.locator('a[data-go^="#/c/"]').first()).toBeVisible();
  expect(await mentionsCaves(page), 'Home mentions caves').toBe(false);
  await page.goto('/#/about');
  await expect(page.getByText('Our mission')).toBeVisible();
  expect(await mentionsCaves(page), 'About mentions caves').toBe(false);
  await page.goto('/#/c/caves');
  await page.waitForTimeout(1000);
  expect(S.CAVE_WORD.test(await bodyText(page)), '#/c/caves mentions caves').toBe(false);
  const r = await request.get('/caves', { maxRedirects: 0 });
  expect([301, 302, 307, 308]).toContain(r.status());
  expect(new URL(r.headers().location, baseURL).pathname).toBe('/');
  noErrors(state);
});

test('a paid place page for Google shows no GPS, and its unlock opens checkout for that place', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/places/${S.toSlug(paid.name)}`);
  await expect(page.locator('h1', { hasText: paid.name })).toBeVisible();
  expect(await strayCount(page), 'GPS-looking numbers that are not a free place').toBe(0);
  await boxUnlock(page).click();
  await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
  const start = state.calls.find((c) => c.action === 'start');
  expect(Number(start.locationId)).toBe(Number(paid.id));
  noErrors(state);
});

test('a free place page for Google shows its GPS', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/places/${S.toSlug(free.name)}`);
  await expect(page.locator('h1', { hasText: free.name })).toBeVisible();
  expect((await page.content()).includes(String(free.latitude)), 'the free GPS is missing').toBe(true);
  noErrors(state);
});


test('a link tag (?from=) goes with every visit event, and a place type link with Facebook\'s ?fbclid still opens', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  // Facebook adds ?fbclid=... to links; the place type page used to send that visitor to Home
  await page.goto('/camp?from=Test-Tag_1&fbclid=test123');
  await expect.poll(() => state.traffic.some((r) => r.event_type === 'category_view' && r.event_metadata && r.event_metadata.category),
    { message: 'the place type list did not open' }).toBe(true);
  expect(new URL(page.url()).hash, 'the page moved away from the place type list').toMatch(/^#\/c\/[a-z-]+$/);
  expect(state.traffic.every((r) => r.event_metadata && r.event_metadata.src === 'test-tag-1'), 'an event is missing the link tag').toBe(true);
  // The place pages for Google keep the tag too (a new tab, so the visit starts fresh)
  const other = await context.newPage();
  await other.goto(`/places/${S.toSlug(free.name)}?from=place-test`);
  await expect(other.locator('h1', { hasText: free.name })).toBeVisible();
  await expect.poll(() => state.traffic.some((r) => r.event_metadata && r.event_metadata.src === 'place-test'),
    { message: 'the place page did not send the link tag' }).toBe(true);
  noErrors(state);
});

// Facebook's built-in browser on Android has no Google Pay and keeps its own saved data, so Unlock
// first tries to open the page in the phone's real browser (which then starts checkout by itself).
const FB_ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; SM-S721U Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/494.0.0.48.71;]';
const intentTries = async (page) => {
  const tries = [];
  await page.exposeFunction('__laTestOpenOutside', (u) => { tries.push(u); });
  return tries;
};

for (const where of ['app', 'place page']) {
  test(`Facebook on Android (${where}): Unlock opens the phone's browser, with a pay-here fallback`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ userAgent: FB_ANDROID_UA, viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const state = await guard(context, baseURL);
    const page = await context.newPage();
    const tries = await intentTries(page);
    await page.goto(where === 'app' ? `/?from=ad-test#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}?from=ad-test`);
    await expect(page.getByTestId('inapp-unlock-tip').first()).toBeVisible();
    await boxUnlock(page).click();
    // The browser didn't open (no Android here), so the help shows and no checkout was started
    await expect(page.getByTestId('inapp-handoff-help')).toBeVisible({ timeout: 8000 });
    expect(state.calls.some((c) => c.action === 'start'), 'checkout started inside Facebook').toBe(false);
    expect(tries.length, 'asked Android to open the phone\'s browser').toBe(1);
    {
      expect(tries[0]).toMatch(/^intent:\/\//);
      expect(tries[0]).toContain('buy=');
      expect(tries[0]).toContain('from=ad-test');
      expect(tries[0]).toContain('scheme=https');
    }
    // Pay here instead: the normal checkout, inside Facebook
    await page.getByRole('button', { name: 'Pay here in Facebook instead' }).click();
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
    const start = state.calls.find((c) => c.action === 'start');
    expect(Number(start.locationId)).toBe(Number(paid.id));
    expect(state.traffic.filter((e) => e.event_type === 'unlock_gps_click').length, 'Unlock tap counted once').toBe(1);
    noErrors(state);
    await context.close();
  });

  test(`opened in the real browser from Facebook (${where}, ?buy=): checkout starts by itself`, async ({ page, context, baseURL }) => {
    const state = await guard(context, baseURL);
    await page.goto(where === 'app' ? `/?from=ad-test&buy=${paid.id}#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}?from=ad-test&buy=1`);
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
    const start = state.calls.find((c) => c.action === 'start');
    expect(Number(start.locationId)).toBe(Number(paid.id));
    expect(state.traffic.filter((e) => e.event_type === 'unlock_gps_click').length, 'the Facebook tap is not counted twice').toBe(0);
    noErrors(state);
  });
}

for (const where of ['app', 'place page']) {
  test(`Facebook opened the ?buy= link itself (${where}): the help shows right away, no checkout`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ userAgent: FB_ANDROID_UA, viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    const state = await guard(context, baseURL);
    const page = await context.newPage();
    await page.goto(where === 'app' ? `/?buy=${paid.id}#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}?buy=1`);
    await expect(page.getByTestId('inapp-handoff-help')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay here in Facebook instead' })).toBeVisible();
    expect(state.calls.some((c) => c.action === 'start')).toBe(false);
    noErrors(state);
    await context.close();
  });
}

for (const where of ['app', 'place page']) {
  test(`a paid place (${where}) has a second Unlock button at the top, which opens checkout`, async ({ page, context, baseURL }) => {
    const state = await guard(context, baseURL);
    await page.goto(where === 'app' ? `/#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}`);
    const top = page.getByTestId('top-unlock');
    await expect(top).toContainText('You get the GPS, a map pin and directions.');
    await top.getByRole('button', { name: `Unlock GPS for ${S.PRICE}` }).click();
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
    expect(Number(state.calls.find((c) => c.action === 'start').locationId)).toBe(Number(paid.id));
    noErrors(state);
  });
}

// Jan 2027: someone who just tapped an ad sees what the place is, that it's public land and what $4.99 buys, without scrolling
for (const where of ['app', 'place page']) {
  test(`a stranger's first screen on a paid place says what it is and what $4.99 buys (${where})`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 412, height: 732 }, isMobile: true, hasTouch: true });
    const state = await guard(context, baseURL);
    const page = await context.newPage();
    await page.goto(where === 'app' ? `/#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}`);
    await expect(page.getByTestId('top-notes')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('place-hero').getByText('On public land')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('top-unlock').getByRole('button')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('unlock-box')).toContainText(`What you get for ${S.PRICE}`);
    await expect(page.getByTestId('free-example')).toContainText('Popular Location #2');
    expect(await page.locator('#view').innerText()).not.toMatch(/exact GPS/i);
    noErrors(state);
    await context.close();
  });
}

test('a free place has no top Unlock button', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/#/p/${free.id}`);
  await expect(page.getByText(gpsText(free)).first()).toBeVisible();
  await expect(page.getByTestId('top-unlock')).toHaveCount(0);
  noErrors(state);
});

test('?buy= on a free place does nothing', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.goto(`/?buy=${free.id}#/p/${free.id}`);
  await expect(page.getByText(gpsText(free)).first()).toBeVisible();
  await page.waitForTimeout(1500);
  expect(state.calls.some((c) => c.action === 'start')).toBe(false);
  expect(page.url()).not.toContain('buy=');
  noErrors(state);
});

// Dec 21, 2026: place pages open with a full-width photo, and the bottom menu must never cover an Unlock button
for (const where of ['app', 'place page']) {
  test(`the bottom menu never covers an Unlock button (${where})`, async ({ page, context, baseURL }) => {
    const state = await guard(context, baseURL);
    await page.goto(where === 'app' ? `/#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}`);
    await expect(page.getByTestId('place-hero').locator('h1', { hasText: paid.name })).toBeVisible();
    const nav = page.locator('.bottom-nav');
    await expect(nav.getByRole('link', { name: 'Home' })).toHaveCount(1);
    await expect(page.getByText('Rough roads likely', { exact: true })).toHaveCount(S.isRoughType(paid) && roads[paid.id] !== 'easy' ? 1 : 0);
    // Put each Unlock button right where the menu sits: the menu has to get out of the way
    for (const b of await page.locator('[data-act="unlock"]').all()) {
      await b.evaluate((el) => { document.body.style.paddingTop = '100vh'; document.body.style.paddingBottom = '100vh'; window.scrollTo(0, window.scrollY + el.getBoundingClientRect().bottom - window.innerHeight + 20); });
      await expect(nav).toHaveClass(/nav-away/);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(nav).not.toHaveClass(/nav-away/);
    noErrors(state);
  });
}

// Dec 21, 2026: photo-shaped placeholders show while things load, then get out of the way
for (const where of ['/', '/#/c/wheeling', 'place page']) {
  test(`loading placeholders go away once the page is drawn (${where})`, async ({ page, context, baseURL }) => {
    const state = await guard(context, baseURL);
    await page.goto(where === 'place page' ? `/places/${S.toSlug(paid.name)}` : where);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('#boot')).toHaveCount(0);
    if (where.includes('wheeling')) await expect(page.getByRole('button', { name: `closest ${S.NEAR_COUNT} wheeling spots` })).toBeVisible();
    noErrors(state);
  });
}

for (const where of ['app', 'place page']) {
  test(`a second tap on the top Unlock button never opens the photo (${where})`, async ({ page, context, baseURL }) => {
    const state = await guard(context, baseURL);
    await page.goto(where === 'app' ? `/#/p/${paid.id}` : `/places/${S.toSlug(paid.name)}`);
    const btn = page.getByTestId('top-unlock').getByRole('button');
    await btn.click();
    // What a second tap would land on while the button is switched off (the offline test copy may have no Tailwind, so set its rule here)
    const hit = await page.evaluate(() => { const st = document.createElement('style'); st.textContent = 'button:disabled{pointer-events:none}'; document.head.prepend(st);
      const r = document.querySelector('[data-testid="top-unlock"] button').getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!el && !!el.closest('.hero-open'); });
    expect(hit, 'the second tap would open the photo').toBe(false);
    await page.waitForURL(/^https:\/\/checkout\.stripe\.com\//);
    expect(state.calls.filter((c) => c.action === 'start').length).toBe(1);
    expect(context.pages().length, 'a photo tab opened').toBe(1);
    noErrors(state);
  });
}

test('a stuck side script never leaves the placeholder over the Unlock button', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await context.route('**/signup.js', () => {}); // never answers
  await page.goto(`/places/${S.toSlug(paid.name)}`, { waitUntil: 'commit' });
  await page.getByTestId('top-unlock').getByRole('button').click({ trial: true, timeout: 6000 });
  await expect(page.locator('#boot')).toHaveCount(0);
  noErrors(state);
});

for (const where of ['app', 'place page']) {
  test(`a place's video loads once you get to it (${where})`, async ({ page, context, baseURL }) => {
    const list = require('../../videos.json').filter((v) => v.place);
    const p = places.find((x) => list.some((v) => v.place === x.id));
    test.skip(!p, 'no place has a video');
    const state = await guard(context, baseURL);
    await page.goto(where === 'app' ? `/#/p/${p.id}` : `/places/${S.toSlug(p.name)}`);
    const video = page.locator('#view video').first();
    await video.scrollIntoViewIfNeeded();
    await expect(video).toHaveAttribute('src', /\.mp4#t=0\.1$/);
    noErrors(state);
  });
}

test('a place with several videos shows them all, and each one opens alone', async ({ page, context, baseURL }) => {
  const list = require('../../videos.json');
  const on = (id) => list.filter((v) => v.place === id || (v.also || []).includes(id)).sort((a, b) => (a.rank || 99) - (b.rank || 99));
  const p = places.find((x) => on(x.id).length > 1);
  test.skip(!p, 'no place has several videos');
  const state = await guard(context, baseURL);
  await page.goto(`/#/p/${p.id}`);
  const tiles = page.locator('#view [data-act="vv-open"]');
  await expect(tiles).toHaveCount(on(p.id).length);
  expect(await tiles.evaluateAll((l) => l.map((x) => x.dataset.f))).toEqual(on(p.id).map((v) => v.file));
  await tiles.nth(1).click();
  await expect(page.locator('#vv')).toBeVisible();
  await expect(page.locator('#vvNext')).toBeHidden();
  await page.goto('/#/videos');
  await expect(page.locator('#videoGrid')).toBeVisible();
  while (await page.locator('[data-act="more-videos"]').count()) await page.locator('[data-act="more-videos"]').click();
  await expect(page.locator('#videoGrid [data-act="vv-open"]')).toHaveCount(list.filter((v) => !v.pageOnly).length);
  noErrors(state);
});

test('opening Home draws it once, so phones don\'t download every photo twice', async ({ page, context, baseURL }) => {
  const state = await guard(context, baseURL);
  await page.addInitScript(() => {
    window.__heroes = 0;
    new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.querySelector && n.querySelector('.hero-img')) window.__heroes++; }))).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  await expect.poll(() => state.calls.filter((c) => c.action === 'unlocked').length).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__heroes)).toBe(1);
  noErrors(state);
});
