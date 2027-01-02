// Shared bits for the tests. Only public values: the key is the same publishable key the app uses.
const SUPABASE_URL = 'https://ycdlxdijrlfsxvxksyrq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_2ExdXbNtW9HpuOGAq1Oa7g_gPdONH_s';
const CHECKOUT_URL = SUPABASE_URL + '/functions/v1/checkout';
const LIVE_URL = 'https://localamerica.us';

// Ava's town center (public, it's in api/_site.js). Used as "where the phone is" for Near me.
const AVA = { latitude: 36.952, longitude: -92.6605 };
// Springfield's town center: the farthest-out town, about an hour from most places (also in api/_site.js)
const SPRINGFIELD = { latitude: 37.209, longitude: -93.2923 };
// Owner's rule: Near me inside a place type shows only the closest 5, however far away they are
// (it stopped at 75 miles until Dec 22, 2026).
const NEAR_COUNT = 5;
// Paid places a stock 4WD can make say so, in the owner's words (Dec 22, 2026)
const STOCK_LINE = 'On public land, and a stock 4WD can make it. Roads change with the weather, so check conditions before you go.';
// Paid places any vehicle can make say so too (Dec 25, 2026)
// The one-line version at the top of a locked paid place (Jan 2027), from the same road marks. '' = not marked.
const TOP_LINE = { stock: 'Rough roads. A stock 4WD can make it.', easy: 'Easy access. Any vehicle can make it.', '': 'Rough roads likely. High clearance or 4WD recommended.' };
const EASY_LINE = 'On public land, and any vehicle can make it. Roads change with the weather, so check conditions before you go.';
const PRICE = '$4.99';

// Owner's rule (Nov 21 and Nov 23, 2026): no caves in the app, not as places and not in the wording
// ("caving" added Nov 23, when it came out of Safety & Terms section 2).
const CAVE_WORD = /\bcav(e|es|ern|erns|ing)\b/i;

// Numbers that look like GPS in Missouri: a latitude like 36.952 or a longitude like -92.6605 or 92.6605
// (3 or more decimals). Every one found on a public page must be a FREE place's GPS.
const LAT_RE = /(?<![\d.])(?:3[5-9]|40)\.\d{3,}/g;
const LNG_RE = /(?<![\d.])-?\s?(?:8[89]|9[0-6])\.\d{3,}/g;

const toSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const isFree = (p) => String(p.access || '').toLowerCase() === 'free';
// Place types that say "Rough roads likely" unless the place is marked easy (same list as ROAD_BY_CATEGORY in index.html)
const NOT_ROUGH = ['Buildings and stores', 'Open Stores', 'Popular locations', 'Legends/lore', 'Hiking Trails', 'Non-vehicle trails'];
const isRoughType = (p) => !NOT_ROUGH.includes(p.category);

// GPS-looking numbers on a page that don't belong to any free place (should always be empty)
// (A number shown with fewer decimals still matches the free place it was rounded from.)
function strayCoordinates(text, freePlaces) {
  const lats = freePlaces.map((p) => Math.abs(Number(p.latitude)));
  const lngs = freePlaces.map((p) => Math.abs(Number(p.longitude)));
  const near = (list, raw) => {
    const v = Math.abs(Number(raw.replace(/\s/g, '')));
    const tol = 0.5 * 10 ** -raw.split('.')[1].length + 1e-9;
    return list.some((x) => Math.abs(x - v) <= tol);
  };
  const out = [];
  for (const m of String(text).matchAll(LAT_RE)) if (!near(lats, m[0])) out.push(m[0]);
  for (const m of String(text).matchAll(LNG_RE)) if (!near(lngs, m[0])) out.push(m[0]);
  return out;
}
// Any GPS-looking number at all (town pages and the page list should have none)
function hasAnyCoordinates(text) {
  const s = String(text);
  return [...s.matchAll(LAT_RE)].length > 0 || [...s.matchAll(LNG_RE)].length > 0;
}

// Straight-line miles, same formula as the database
function milesBetween(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(r(a.latitude)) * Math.cos(r(b.latitude)) * Math.sin(r(b.longitude - a.longitude) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

const HEADERS = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Accept: 'application/json' };

// Read-only calls to the live public data, the same ones anyone visiting the app makes
async function rest(pathAndQuery) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`Database answered ${res.status} for ${pathAndQuery.split('?')[0]}`);
  return res.json();
}
const publicPlaces = () => rest('poi_public_locations?select=id,name,category,access,latitude,longitude,description&limit=2000');
// What each place's road is marked as: { place id: 'stock' (a stock 4WD can make it) or 'easy' (any vehicle) }
const roadMarks = async () => Object.fromEntries((await rest('poi_place_facts?select=location_id,road&road=not.is.null')).map((r) => [r.location_id, r.road]));

async function distancesFrom(spot) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/poi_distances`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_lat: spot.latitude, user_lng: spot.longitude })
  });
  if (!res.ok) throw new Error(`Distances answered ${res.status}`);
  return res.json();
}

// The road miles Near me gets for locked paid places (extra = { ids, closest }, like the app sends)
async function roadMilesFrom(spot, extra = {}) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/road-miles`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ lat: spot.latitude, lng: spot.longitude, ...extra })
  });
  if (!res.ok) throw new Error(`Road miles answered ${res.status}`);
  return (await res.json()).miles;
}

// A random browser token like the app makes (never used to buy anything)
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

module.exports = {
  SUPABASE_URL, SUPABASE_KEY, CHECKOUT_URL, LIVE_URL, AVA, SPRINGFIELD, NEAR_COUNT, STOCK_LINE, EASY_LINE, TOP_LINE, PRICE, CAVE_WORD,
  toSlug, isFree, isRoughType, strayCoordinates, hasAnyCoordinates, milesBetween, rest, publicPlaces, roadMarks, distancesFrom, roadMilesFrom, randomToken
};
