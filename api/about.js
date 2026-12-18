// About page for Google and AI answers: localamerica.us/about
// The app's own About tab (#/about) only exists after the app's code runs, and most AI readers
// (ChatGPT, Google AI answers, Perplexity) don't run it. This is a plain page they can read.
// Counts (places, types) come from the database so they stay true by themselves.
// SAFETY: no coordinates on this page at all.
const S = require('./_site');
const P = require('./place')._shared;
const { esc } = P;

const PRICE = '$4.99';
const CONTACT_EMAIL = 'Localamerica25@gmail.com';
const FACEBOOK_URL = 'https://www.facebook.com/share/1QRkXzhmJo/';

const h2 = 'font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary';
const p = (t) => `<p class="t-base leading-8 text-secondary">${t}</p>`;
const link = 'font-medium text-primary underline decoration-white/25 underline-offset-4 hover:decoration-current';

function aboutBody({ count, types }) {
  const towns = S.TOWNS.map((t) => `<a href="/near/${t.slug}" class="${link}">${esc(t.name)}</a>`).join(', ');
  const typeList = types.map((c) => `<a href="${esc(S.catUrl(c))}" class="${link}">${esc(S.catLabel(c).toLowerCase())}</a>`).join(', ');
  return `
  <article class="mx-auto max-w-3xl space-y-10">
    <nav class="flex flex-wrap items-center gap-2 t-sm text-secondary" aria-label="Breadcrumb">
      <a href="/" class="hover:text-primary">Home</a><span aria-hidden="true">/</span>
      <span aria-current="page">About</span>
    </nav>
    <header class="space-y-4">
      <h1 class="font-display text-[length:var(--fs-h1)] font-semibold leading-[1.1] tracking-[-0.02em] text-primary">About Local America</h1>
      ${p('Local America is an app of places to get outside on public land in the Missouri Ozarks, in and around the Mark Twain National Forest. Swimming holes, campsites, bluffs, mud holes, dead-end trails, frog ponds and more, each with photos and field notes.')}
    </header>

    <section class="space-y-3">
      <h2 class="${h2}">How it started</h2>
      ${p('It started with a Jeep. Driving my first one around the forest, I kept passing trails and wondering what was down each one. There was no easy way to find out without driving it. I sat on the idea for about three years, then built the app.')}
      ${p('Every place in it is one I scouted myself, and every one is on public land.')}
    </section>

    <section class="space-y-3">
      <h2 class="${h2}">Who it’s for</h2>
      ${p('Locals. People in the Ozarks who want somewhere close to go this weekend, or today: a creek to fish, a mud hole for the four-wheeler, a spot to set up camp. It isn’t built for planning a vacation. It’s built for “let’s go.”')}
      ${p('Near me shows the 5 closest places to where you are, so you can pick one and head out.')}
    </section>

    <section class="space-y-3">
      <h2 class="${h2}">What’s in it</h2>
      ${count ? p(`Right now Local America has ${count} places on public land${types.length ? `, grouped into ${types.length} types: ${typeList}` : ''}.`) : ''}
      ${p(`It covers the country around ${towns}, Missouri. New places are added as I scout them.`)}
    </section>

    <section class="space-y-3">
      <h2 class="${h2}">Price</h2>
      ${p('The app is free to use, with no account and no sign-up. Photos and field notes are free for every place, and free places show their GPS coordinates.')}
      ${p(`Paid places show their exact GPS for ${PRICE}, a one-time payment per place, paid through Stripe. No subscription, and it never expires. The unlock is saved in the browser you paid in. Because the coordinates show right away, all sales are final.`)}
    </section>

    <section class="space-y-3">
      <h2 class="${h2}">What we ask</h2>
      ${p('Leave no trash, don’t make new trails, obey posted signs, and check current conditions before you go. Roads, access and closures change.')}
      ${p(`<a href="/#/safety" class="${link}">Read the full Safety &amp; Terms</a>`)}
    </section>

    <section class="space-y-3">
      <h2 class="${h2}">Contact</h2>
      ${p(`Questions, corrections, or a spot I should know about? Email <a href="mailto:${CONTACT_EMAIL}" class="${link}">${CONTACT_EMAIL}</a> or <a href="${FACEBOOK_URL}" target="_blank" rel="noopener noreferrer" class="${link}">message Local America on Facebook</a>.`)}
    </section>

    <a href="/" class="inline-flex min-h-11 items-center gap-2 t-base font-semibold text-primary underline decoration-white/25 underline-offset-4">Open the app</a>
  </article>`;
}

module.exports = async (req, res) => {
  // Counts are nice-to-have: if the database is slow, the page still shows without them.
  // Open stores are a map helper (where to get supplies), not public-land places, so they aren't counted.
  let places = [];
  try { places = (await S.loadPlaces()).filter((x) => x.category !== 'Open Stores'); } catch (e) { console.error(e); }
  const types = [...new Set(places.map((x) => x.category).filter(Boolean))]
    .filter((c, i, all) => all.findIndex((d) => S.catLabel(d) === S.catLabel(c)) === i)
    .sort((a, b) => S.catLabel(a).localeCompare(S.catLabel(b)));
  const canonical = `${S.SITE}/about`;
  const title = 'About Local America';
  const description = 'Local America is an app of places on public land in the Missouri Ozarks and Mark Twain National Forest: swimming holes, campsites, bluffs, mud holes and trails, scouted by a local.';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: S.SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'About', item: canonical }
      ] },
      { '@type': 'AboutPage', name: title, url: canonical, description,
        mainEntity: { '@id': S.SITE + '/#org' } },
      { '@type': 'Organization', '@id': S.SITE + '/#org', name: 'Local America', url: S.SITE + '/',
        logo: S.SITE + P.LOGO, email: CONTACT_EMAIL, sameAs: [FACEBOOK_URL],
        areaServed: { '@type': 'Place', name: 'Mark Twain National Forest, Missouri' } },
      { '@type': 'WebApplication', name: 'Local America', url: S.SITE + '/', applicationCategory: 'TravelApplication',
        operatingSystem: 'Any (web browser)', offers: [
          { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free places, photos and field notes' },
          { '@type': 'Offer', price: '4.99', priceCurrency: 'USD', description: 'One-time GPS unlock for one paid place' }
        ] }
    ]
  };
  const html = P.frame({ title, description, canonical, image: S.SITE + P.LOGO, jsonLd, body: aboutBody({ count: places.length, types }) });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
  res.end(html);
};

module.exports._test = { aboutBody };
