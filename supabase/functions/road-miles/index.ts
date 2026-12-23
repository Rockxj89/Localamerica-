// Local America road miles for locked paid places (Near me and the Distance buttons).
// Paid places are measured from their hidden point (real spot + secret offset, see
// supabase/sql/2026-11-22-paid-distance-hidden-points.sql), never from the real GPS, and the answer
// is whole road miles, from the route server (route.localamerica.us, Valhalla, Missouri).
//
// Input: POST {"lat": number, "lng": number, "ids": [place ids], "closest": 1 to 15 (15 if left out)}.
// Of those places, only live paid ones are measured, and only the "closest" few in a straight line, so one request
// never asks the route server for more than 15 routes.
// Output: {"miles": {"<place id>": whole road miles}}. A place the route server can't reach is left out.
//
// Pages opened before Dec 23, 2026 send no "ids": they still get every paid place within 80 straight-line miles.
import { createClient } from "npm:@supabase/supabase-js@2";

const ROUTER = "https://route.localamerica.us/route";
const MAX_ROUTES = 15; // per request
const ROUTE_WAIT = 4000; // give up on one route after 4 seconds
const OLD_PAGE_MILES = 80; // old pages only; road miles are never shorter than straight-line miles

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function straightMiles(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

type Target = { id: number; lat: number; lng: number; away: number };

// One driving route (the route server only opens /route, not the many-at-once call). No route = null.
async function roadMiles(lat: number, lng: number, t: Target) {
  try {
    const res = await fetch(ROUTER, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locations: [{ lat, lon: lng }, { lat: t.lat, lon: t.lng }],
        costing: "auto",
        units: "miles",
      }),
      signal: AbortSignal.timeout(ROUTE_WAIT),
    });
    const len = res.ok ? (await res.json())?.trip?.summary?.length : (await res.body?.cancel(), null);
    return typeof len === "number" ? Math.round(len) : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => null);
  const lat = Number(body?.lat), lng = Number(body?.lng);
  if (body?.lat == null || body?.lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ error: "bad location" }, 400);
  }
  const asked = body.ids === undefined ? null
    : new Set((Array.isArray(body.ids) ? body.ids : []).slice(0, 500).map(Number).filter((n: number) => Number.isInteger(n) && n > 0));
  if (asked && !asked.size) return json({ miles: {} });
  const closest = Math.min(MAX_ROUTES, Math.max(1, Math.trunc(Number(body.closest)) || MAX_ROUTES));

  const { data, error } = await db
    .from("poi_locations")
    .select("id,latitude,longitude,access,status,distance_offset_north_miles,distance_offset_east_miles");
  if (error) return json({ error: "lookup failed" }, 500);

  // Live paid places only (same rule as the public list, poi_public_locations), each at its hidden point.
  let targets: Target[] = [];
  for (const l of data ?? []) {
    if (asked && !asked.has(Number(l.id))) continue;
    if (String(l.status ?? "archived").toLowerCase() === "archived" || String(l.access).toLowerCase() === "free") continue;
    if (l.distance_offset_north_miles == null || l.distance_offset_east_miles == null) continue;
    const hLat = l.latitude + (l.distance_offset_north_miles / 3958.8) * (180 / Math.PI);
    const hLng = l.longitude + (l.distance_offset_east_miles / (3958.8 * Math.cos(l.latitude * Math.PI / 180))) * (180 / Math.PI);
    targets.push({ id: l.id, lat: hLat, lng: hLng, away: straightMiles(lat, lng, hLat, hLng) });
  }
  targets = asked
    ? targets.sort((a, b) => a.away - b.away).slice(0, closest)
    : targets.filter((t) => t.away <= OLD_PAGE_MILES);

  const miles: Record<string, number> = {};
  const step = asked ? MAX_ROUTES : 10;
  for (let i = 0; i < targets.length; i += step) {
    await Promise.all(targets.slice(i, i + step).map(async (t) => {
      const m = await roadMiles(lat, lng, t);
      if (m != null) miles[String(t.id)] = m;
    }));
  }
  return json({ miles });
});
