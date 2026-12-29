// Town pages for Google: localamerica.us/near/ava
// The 3 closest places of each type within the town's reach (35 estimated driving miles, farther for the towns that are farther from the forest;
// see TOWNS and ROAD_FACTOR in _site.js), closest types first (4x4 types first in winter).
// Built fresh from the database (cached), so new places show up by themselves.
// SAFETY: no coordinates on these pages at all; distances are rounded to the nearest 5 miles
// (see roundMiles in _site.js). Photos and names only, same as the free part of a place page.
const S = require('./_site');
const P = require('./place')._shared;
const { esc, icon } = P;

function tile(p, miles, town, photo) {
  const road = P.roadInfo(p);
  const access = `<span class="inline-flex items-center gap-1 whitespace-nowrap t-xs font-semibold ${p.free ? 'text-freeblue' : 'text-paid'}">${icon(p.free ? 'unlock' : 'lock', 'ico-xs')}<span>${p.free ? 'Free access' : `GPS ${P.PRICE}`}</span></span>`;
  const roadLabel = `<span class="inline-flex items-center gap-1 whitespace-nowrap t-xs font-semibold ${road.tone}">${icon(road.icon, 'ico-sm')}<span>${road.label}</span></span>`;
  return `
  <article class="lift flex min-w-0 flex-col overflow-hidden rounded-tile bg-raised shadow-card">
    <a href="/places/${esc(p.slug)}" aria-label="Open ${esc(p.name)}" class="relative block aspect-[4/5] min-w-0 overflow-hidden bg-inset md:aspect-[3/2]">
      ${photo
        ? `<img loading="lazy" src="${esc(S.sizedUrl(photo, 640))}" alt="${esc(S.photoLabel(p, town))}" class="img-zoom absolute inset-0 h-full w-full object-cover">`
        : `<div class="absolute inset-0 flex items-center justify-center text-tertiary">${icon('pin')}</div>`}
      <div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
      <h3 class="absolute inset-x-0 bottom-0 line-clamp-2 p-3 font-display text-lg font-semibold leading-tight tracking-[-0.01em] text-white md:p-4 md:text-xl">${esc(p.name)}</h3>
    </a>
    <div class="flex min-w-0 flex-1 flex-col gap-2 p-3 md:p-4">
      <div class="flex flex-col items-start gap-1.5">${access}${roadLabel}</div>
      <p class="t-sm text-secondary">About ${miles} miles from ${esc(town)}</p>
    </div>
  </article>`;
}

// In winter (November through March, Central time) the 4x4 types come first on town pages; the rest of the year it's
// closest first. Attention follows the season (owner's rule).
const FOUR_BY_FOUR = ['wheeling', 'mud', 'unmarked', 'dead-ends'];
const isWinter = (d = new Date()) => [11, 12, 1, 2, 3].includes(Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric' }).format(d)));

// Groups: [{ category, items: [{ place, miles }] }], closest group first (in winter: Wheeling, then the other 4x4 types, then the rest)
function buildGroups(places, miles, reach = S.NEAR_MILES, winter = false) {
  const rank = (g) => { const i = winter ? FOUR_BY_FOUR.indexOf(S.typeSlug(g.category)) : -1; return i < 0 ? FOUR_BY_FOUR.length : i; };
  const byCat = {};
  places.forEach((p) => {
    const m = miles[p.id];
    if (m == null || m > reach) return;
    (byCat[p.category] = byCat[p.category] || []).push({ place: p, raw: m });
  });
  return Object.entries(byCat).map(([category, list]) => {
    list.sort((a, b) => a.raw - b.raw || a.place.name.localeCompare(b.place.name));
    const items = list.slice(0, S.PER_TYPE).map((x) => ({ place: x.place, miles: S.roundMiles(x.raw) }));
    return { category, items, closest: list[0].raw };
  }).sort((a, b) => rank(a) - rank(b) || a.closest - b.closest || a.category.localeCompare(b.category));
}

function townBody(town, groups, photos, typeLinks = {}) {
  return `
  <article class="space-y-8">
    <div class="space-y-4">
      <nav class="flex flex-wrap items-center gap-2 t-sm text-secondary" aria-label="Breadcrumb">
        <a href="/" class="hover:text-primary">Home</a><span aria-hidden="true">/</span>
        <span class="truncate" aria-current="page">Places near ${esc(town.name)}</span>
      </nav>
      <header class="space-y-4">
        <h1 class="font-display text-[length:var(--fs-h1)] font-semibold leading-[1.1] tracking-[-0.02em] text-primary">Places near ${esc(town.name)}, Missouri</h1>
        <p class="t-base leading-7 text-secondary">${esc(town.intro)}</p>
      </header>
    </div>
    ${groups.map((g) => `
    <section class="space-y-4">
      <h2 class="font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary"><a href="${esc(typeLinks[S.typeSlug(g.category)] || S.catUrl(g.category))}" class="hover:underline">${esc(S.catLabel(g.category))}</a></h2>
      <div class="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        ${g.items.map((x) => tile(x.place, x.miles, town.name, (photos[x.place.id] || [])[0])).join('')}
      </div>
    </section>`).join('')}
  </article>`;
}

function send(res, status, html, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(html);
}

const errorBody = `
  <div class="py-10 text-center">
    <p class="t-sm text-errink">We couldn’t load the field records.</p>
    <a href="/#/places" class="mt-3 inline-block t-sm font-medium text-errink underline">Browse all places</a>
  </div>`;

// Town + type page: localamerica.us/near/west-plains/swimming
// Every place of one type within the town's reach, closest first. Only exists when the town has
// at least 2 of that type (S.TYPE_PAGE_MIN). Same safety as the town page: no coordinates, miles rounded to 5.
function typeBody(town, g, photos) {
  const label = S.catPlural(g.category);
  const n = g.items.length;
  return `
  <article class="space-y-8">
    <div class="space-y-4">
      <nav class="flex flex-wrap items-center gap-2 t-sm text-secondary" aria-label="Breadcrumb">
        <a href="/" class="hover:text-primary">Home</a><span aria-hidden="true">/</span>
        <a href="/near/${esc(town.slug)}" class="hover:text-primary">Places near ${esc(town.name)}</a><span aria-hidden="true">/</span>
        <span class="truncate" aria-current="page">${esc(label)}</span>
      </nav>
      <header class="space-y-4">
        <h1 class="font-display text-[length:var(--fs-h1)] font-semibold leading-[1.1] tracking-[-0.02em] text-primary">${esc(label)} near ${esc(town.name)}, Missouri</h1>
        <p class="t-base leading-7 text-secondary">${n} ${esc(label.toLowerCase())} on public land within about ${town.reach} driving miles of ${esc(town.name)}, closest first.</p>
      </header>
    </div>
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
      ${g.items.map((x) => tile(x.place, S.roundMiles(x.raw), town.name, (photos[x.place.id] || [])[0])).join('')}
    </div>
    <p class="t-sm text-secondary"><a href="${esc(S.catUrl(g.category))}" class="underline hover:text-primary">All ${esc(label.toLowerCase())}</a> · <a href="/near/${esc(town.slug)}" class="underline hover:text-primary">All places near ${esc(town.name)}</a></p>
  </article>`;
}

function typePage(res, town, wantType, types, photos, plain) {
  const g = types.find((x) => x.slug === wantType);
  if (!g) return plain(404);
  const label = S.catPlural(g.category);
  const canonical = `${S.SITE}/near/${town.slug}/${g.slug}`;
  const description = `${g.items.length} ${label.toLowerCase()} on public land within about ${town.reach} driving miles of ${town.name}, Missouri, closest first.`;
  const firstPhoto = g.items.map((x) => (photos[x.place.id] || [])[0]).find(Boolean);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: S.SITE + '/' },
        { '@type': 'ListItem', position: 2, name: `Places near ${town.name}`, item: `${S.SITE}/near/${town.slug}` },
        { '@type': 'ListItem', position: 3, name: label, item: canonical }
      ] },
      { '@type': 'CollectionPage', name: `${label} near ${town.name}, Missouri`, url: canonical, description,
        about: { '@type': 'City', name: town.name, containedInPlace: { '@type': 'State', name: 'Missouri' } },
        mainEntity: { '@type': 'ItemList', itemListElement: g.items.map((x, i) => ({
          '@type': 'ListItem', position: i + 1, url: `${S.SITE}/places/${x.place.slug}`, name: x.place.name,
          item: { '@type': 'Place', name: x.place.name, url: `${S.SITE}/places/${x.place.slug}`,
            description: `${S.catSingular(x.place.category)} on public land about ${S.roundMiles(x.raw)} miles from ${town.name}, Missouri`,
            containedInPlace: { '@type': 'Place', name: 'Mark Twain National Forest' } }
        })) } }
    ]
  };
  const html = P.frame({
    title: `${label} near ${town.name}, Missouri | Local America`, description, canonical,
    image: firstPhoto ? S.SITE + S.sizedUrl(firstPhoto, 1080) : S.SITE + P.LOGO,
    jsonLd, body: typeBody(town, g, photos), signup: town.name
  });
  send(res, 200, html, 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
}

// Towns list: localamerica.us/near (the Towns tile's address for Google). Each town links to its town page and its
// town + type pages, so every one of them is two links from Home. No coordinates, no miles.
function townsBody(typesByTown) {
  return `
  <article class="space-y-8">
    <div class="space-y-4">
      <nav class="flex flex-wrap items-center gap-2 t-sm text-secondary" aria-label="Breadcrumb">
        <a href="/" class="hover:text-primary">Home</a><span aria-hidden="true">/</span>
        <span class="truncate" aria-current="page">Towns</span>
      </nav>
      <header class="space-y-4">
        <h1 class="font-display text-[length:var(--fs-h1)] font-semibold leading-[1.1] tracking-[-0.02em] text-primary">Places near your town</h1>
      </header>
    </div>
    ${S.TOWNS.map((t) => `
    <section class="space-y-2">
      <h2 class="font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary"><a href="/near/${esc(t.slug)}" class="hover:underline">${esc(t.name)}</a></h2>
      <p class="t-base leading-7 text-secondary">${esc(t.intro)}</p>
      ${(typesByTown[t.slug] || []).length ? `<p class="t-sm leading-7 text-secondary">${typesByTown[t.slug].map((g) => `<a href="/near/${esc(t.slug)}/${esc(g.slug)}" class="underline hover:text-primary">${esc(S.catPlural(g.category))}</a>`).join(' · ')}</p>` : ''}
    </section>`).join('')}
  </article>`;
}

async function townsPage(res, plain) {
  let typesByTown = {};
  try {
    const [places, dist] = await Promise.all([S.loadPlaces(), S.loadTownDistances()]);
    S.TOWNS.forEach((t) => { typesByTown[t.slug] = S.townTypes(places, dist[t.slug] || {}, t.reach); });
  } catch (e) { console.error(e); typesByTown = {}; }
  const canonical = `${S.SITE}/near`;
  const description = `Public-land places near ${S.TOWNS.length} Ozarks towns in the Mark Twain National Forest area: campsites, swimming holes, mud holes, trails and more.`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: S.SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Towns', item: canonical }
      ] },
      { '@type': 'CollectionPage', name: 'Places near your town', url: canonical, description,
        mainEntity: { '@type': 'ItemList', itemListElement: S.TOWNS.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: `Places near ${t.name}, Missouri`, url: `${S.SITE}/near/${t.slug}` })) } }
    ]
  };
  const html = P.frame({ title: 'Places near your town | Local America', description, canonical, image: S.SITE + '/towns-home.jpg', jsonLd, body: townsBody(typesByTown) });
  send(res, 200, html, 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
}

module.exports = async (req, res) => {
  const want = String((req.query && req.query.t) || '');
  const town = S.TOWNS.find((t) => t.slug === S.toSlug(want));
  const plain = (status) => send(res, status, P.frame({ title: 'Local America', description: 'Local America', canonical: '', image: S.SITE + P.LOGO, body: errorBody, robots: 'noindex' }), status === 404 ? 'public, max-age=0, s-maxage=300' : 'no-store');
  if (!want) return townsPage(res, plain);
  if (!town) return plain(404);
  const wantType = String((req.query && req.query.ty) || '');
  if (want !== town.slug || (wantType && wantType !== S.toSlug(wantType))) {
    res.statusCode = 301; res.setHeader('Location', '/near/' + town.slug + (wantType ? '/' + S.toSlug(wantType) : '')); return res.end();
  }

  let places, dist, photos;
  try {
    // Photos are a nice-to-have: if they fail, the page still shows (with plain tiles)
    [places, dist, photos] = await Promise.all([S.loadPlaces(), S.loadTownDistances(), S.loadAllPhotos().catch((e) => { console.error(e); return {}; })]);
  } catch (e) { console.error(e); return plain(503); }

  const types = S.townTypes(places, dist[town.slug] || {}, town.reach);
  if (wantType) return typePage(res, town, wantType, types, photos, plain);

  const typeLinks = Object.fromEntries(types.map((g) => [g.slug, `/near/${town.slug}/${g.slug}`]));
  const groups = buildGroups(places, dist[town.slug] || {}, town.reach, isWinter());
  const canonical = `${S.SITE}/near/${town.slug}`;
  const firstPhoto = groups.map((g) => (photos[g.items[0].place.id] || [])[0]).find(Boolean);
  const title = `Places near ${town.name}, Missouri | Local America`;

  // Hidden labels for Google and AI answers: a list of public-land places near this town. No coordinates.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: S.SITE + '/' },
        { '@type': 'ListItem', position: 2, name: `Places near ${town.name}`, item: canonical }
      ] },
      { '@type': 'CollectionPage', name: `Places near ${town.name}, Missouri`, url: canonical, description: town.intro,
        about: { '@type': 'City', name: town.name, containedInPlace: { '@type': 'State', name: 'Missouri' } },
        mainEntity: { '@type': 'ItemList', itemListElement: groups.flatMap((g) => g.items).map((x, i) => ({
          '@type': 'ListItem', position: i + 1, url: `${S.SITE}/places/${x.place.slug}`, name: x.place.name,
          item: { '@type': 'Place', name: x.place.name, url: `${S.SITE}/places/${x.place.slug}`,
            description: `${S.catSingular(x.place.category)} on public land about ${x.miles} miles from ${town.name}, Missouri`,
            containedInPlace: { '@type': 'Place', name: 'Mark Twain National Forest' } }
        })) } }
    ]
  };

  const html = P.frame({
    title, description: town.intro, canonical,
    image: firstPhoto ? S.SITE + S.sizedUrl(firstPhoto, 1080) : S.SITE + P.LOGO,
    ...(groups.length ? {} : { robots: 'noindex, follow' }),
    jsonLd, body: townBody(town, groups, photos, typeLinks), signup: town.name
  });
  send(res, 200, html, 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400');
};

module.exports._test = { buildGroups, isWinter, townBody, typeBody, townsBody };
