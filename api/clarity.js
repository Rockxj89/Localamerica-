// Daily Clarity copy: saves yesterday's Microsoft Clarity numbers (visits, scroll depth, time on
// page, rage clicks, quick backs...) into the private table poi_clarity_daily, so Claude can read
// them for the owner. Clarity's own export only goes back 3 days, so this builds the history.
// Vercel's timer calls it once a day (see "crons" in vercel.json).
//
// SAFETY: this address is public, so it does nothing unless the request carries the timer's secret
// (CRON_SECRET) or the save key (CLARITY_SAVE_KEY). Both live only in the Vercel project's settings,
// never in this repo. Everyone else gets 401 and Clarity is never asked. The Clarity token
// (CLARITY_TOKEN) never leaves this function. The numbers are saved through clarity_save(), which
// only accepts the save key, and nobody but the owner's database can read them back.
// Clarity allows 10 export calls a day per project; one run uses 4 (or 1 with ?only=<kind>).
const crypto = require('crypto');

const SUPABASE_URL = 'https://ycdlxdijrlfsxvxksyrq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_2ExdXbNtW9HpuOGAq1Oa7g_gPdONH_s'; // public key, same one the app uses
const CLARITY = 'https://www.clarity.ms/export-data/api/v1/project-live-insights';
const KINDS = { total: null, url: 'URL', source: 'Source', device: 'Device' };
const TIMEOUT_MS = 20000;

function matches(req, secret) {
  if (!secret || secret.length < 16) return false;
  const got = Buffer.from(String(req.headers.authorization || ''));
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

async function call(url, opts) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function reply(res, code, body) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.end(JSON.stringify(body));
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') return reply(res, 405, { ok: false });
  const saveKey = process.env.CLARITY_SAVE_KEY || '';
  if (!matches(req, process.env.CRON_SECRET) && !matches(req, saveKey)) return reply(res, 401, { ok: false });
  const token = process.env.CLARITY_TOKEN || '';
  if (!token || saveKey.length < 16) return reply(res, 500, { ok: false, step: 'settings missing' });

  const only = new URL(req.url, 'https://x').searchParams.get('only');
  const kinds = only ? [only].filter((k) => Object.hasOwn(KINDS, k)) : Object.keys(KINDS);
  if (!kinds.length) return reply(res, 400, { ok: false, step: 'unknown kind' });

  const saved = [];
  const failed = [];
  for (const kind of kinds) {
    try {
      const q = new URLSearchParams({ numOfDays: '1' });
      if (KINDS[kind]) q.set('dimension1', KINDS[kind]);
      const c = await call(`${CLARITY}?${q}`, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      });
      if (!c.ok) { failed.push({ kind, step: 'clarity', status: c.status }); continue; }
      const data = await c.json();
      const s = await call(`${SUPABASE_URL}/rest/v1/rpc/clarity_save`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: saveKey, p_kind: kind, p_data: data })
      });
      if (!s.ok) { failed.push({ kind, step: 'save', status: s.status }); continue; }
      saved.push(kind);
    } catch (e) {
      failed.push({ kind, step: 'error' });
    }
  }
  console.log(`Clarity copy: saved ${saved.join(', ') || 'nothing'}; failed ${failed.length}`);
  return reply(res, failed.length ? 502 : 200, { ok: failed.length === 0, saved, failed });
};
