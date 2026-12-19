// Questions and answers page for Google and AI tools: localamerica.us/faq
// Plain text, built on the server, so readers that don't run the app can read the price and how Local America works.
// Wording approved by the owner Dec 19, 2026. Counts come from the database. No coordinates anywhere.
const S = require('./_site');
const P = require('./place')._shared;
const { esc } = P;

const PRICE = '$4.99';
const EMAIL = 'Localamerica25@gmail.com';
const FACEBOOK = 'https://www.facebook.com/share/1QRkXzhmJo/';
const TOWN_LINKS = ['West Plains', 'Ava', 'Willow Springs', 'Lebanon', 'Houston'];

const link = (href, text) => `<a href="${esc(href)}" class="font-medium text-primary underline decoration-white/25 underline-offset-4 hover:decoration-current">${esc(text)}</a>`;

// Each answer: plain text (for the hidden FAQ labels) and the same text as HTML (with links)
function questions(counts) {
  const townText = TOWN_LINKS.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const townHtml = TOWN_LINKS.map((n) => link('/near/' + S.toSlug(n), n)).join(', ').replace(/, (<a[^,]*)$/, ' and $1');
  const howMany = counts ? `${counts.places} places in ${counts.types} place types, and new ones are added as they're scouted.` : 'New places are added as they\'re scouted.';
  const freeLine = counts ? `${counts.free} places are free and show their GPS to everyone.` : 'Some places are free and show their GPS to everyone.';
  const cost = `Browsing is free. ${freeLine} For the other places, you can unlock one place's GPS for ${PRICE}. It's a one-time payment with no subscription, and it never expires.`;
  return [
    ['What is Local America?', 'Local America is an app of outdoor places on public land in the Missouri Ozarks: swimming holes, campsites, mud holes, trails, bluffs, scenic views and old homesites. It\'s built for locals who want somewhere close to go today, not for planning a big trip.'],
    ['What area does it cover?', `The Mark Twain National Forest region of southern Missouri, with places near towns like ${townText}. More areas will be added over time.`,
      `The Mark Twain National Forest region of southern Missouri, with places near towns like ${townHtml}. More areas will be added over time.`],
    ['How many places are there?', howMany],
    ['How much does it cost?', cost],
    ['Do I need an account or an email?', 'No. There\'s no sign-up. Payment goes through Stripe, and the unlock is saved in the browser you paid in.'],
    ['What if I get a new phone or clear my browser?', 'The unlock stays in the browser you paid in. If you switch phones or clear your browser data, it doesn\'t carry over. Because the GPS shows right away, all sales are final.'],
    ['I opened Local America from Facebook or Instagram. Anything I should know?', 'Open the page in your phone\'s regular browser before you buy, so your unlock stays on your phone.'],
    ['Is every place on public land?', 'Yes. Every place in Local America is on public land. Conditions, closures and access can change, so check current rules before you go.'],
    ['Can I ride an ATV or side-by-side there?', 'On the Mark Twain National Forest, Chadwick (Christian County) and Sutton Bluff (Reynolds County) are the only designated off-road trail systems. ATVs and side-by-sides can use Forest Service roads only in counties that issue ATV/UTV permits, and only by state vehicle rules. Check with the county and the Forest Service before you ride.'],
    ['How do I find places near me?', 'Tap Near me in the app to see the 5 closest places. You can also browse by town or by place type.',
      `Tap Near me in the ${link('/', 'app')} to see the 5 closest places. You can also browse ${link('/near', 'by town')} or by place type.`],
    ['How do I contact you or suggest a spot?', `Email ${EMAIL} or message Local America on Facebook.`,
      `Email ${link('mailto:' + EMAIL, EMAIL)} or message Local America ${link(FACEBOOK, 'on Facebook')}.`]
  ].map(([q, text, html]) => ({ q, text, html: html || esc(text) }));
}

function body(qs) {
  const h2 = 'font-display text-[length:var(--fs-h2)] font-semibold leading-[1.2] tracking-[-0.015em] text-primary';
  return `
  <article class="space-y-10">
    <div class="space-y-4">
      <nav class="flex flex-wrap items-center gap-2 t-sm text-secondary" aria-label="Breadcrumb">
        <a href="/" class="hover:text-primary">Home</a><span aria-hidden="true">/</span>
        <span class="truncate" aria-current="page">Questions and answers</span>
      </nav>
      <h1 class="font-display text-[length:var(--fs-h1)] font-semibold leading-[1.1] tracking-[-0.02em] text-primary">Local America: Questions and Answers</h1>
    </div>
    ${qs.map((x) => `
    <section class="space-y-3">
      <h2 class="${h2}">${esc(x.q)}</h2>
      <p class="t-base leading-8 text-secondary">${x.html}</p>
    </section>`).join('')}
  </article>`;
}

async function loadCounts() {
  const places = await S.loadPlaces();
  if (!places.length) return null;
  return { places: places.length, free: places.filter((p) => p.free).length, types: new Set(places.map((p) => p.category)).size };
}

module.exports = async (req, res) => {
  let counts = null;
  try { counts = await loadCounts(); } catch (e) { console.error(e); }
  const qs = questions(counts);
  const canonical = `${S.SITE}/faq`;
  const description = `Questions and answers about Local America: public-land places in the Missouri Ozarks, free places, and ${PRICE} one-time GPS unlocks with no account.`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: S.SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Questions and answers', item: canonical }
      ] },
      { '@type': 'FAQPage', name: 'Local America: Questions and Answers', url: canonical,
        mainEntity: qs.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.text } })) }
    ]
  };
  const html = P.frame({ title: 'Questions and answers | Local America', description, canonical, image: S.SITE + '/share-home-dec18.jpg', jsonLd, body: body(qs) });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // Short cache when the counts didn't load, so the full page comes back soon
  res.setHeader('Cache-Control', counts ? 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400' : 'public, max-age=0, s-maxage=60');
  res.end(html);
};

module.exports._test = { questions };
