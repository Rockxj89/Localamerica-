// Local America road miles for locked paid places (Near me).
// Paid places are measured from their hidden point (real spot + secret offset, see
// supabase/sql/2026-11-22-paid-distance-hidden-points.sql), never from the real GPS, and the answer
// is whole road miles, from the route server (route.localamerica.us, Valhalla, Missouri).
// Only paid places within 80 straight-line miles of the caller are measured; the rest are left out.
// Input: POST {"lat": number, "lng": number}. Output: {"miles": {"<place id>": whole road miles}}.
import { createClient } from "npm:@supabase/supabase-js@2";

const ROUTER = "https://route.localamerica.us/route";
const MAX_STRAIGHT_MILES = 80; // road miles are never shorter than straight-line miles

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function straightMiles(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => null);
  const lat = Number(body?.lat), lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ error: "bad location" }, 400);
  }

  const { data, error } = await db
    .from("poi_locations")
    .select("id,latitude,longitude,access,status,distance_offset_north_miles,distance_offset_east_miles")
    .neq("status", "archived");
  if (error) return json({ error: "lookup failed" }, 500);

  // Paid places only, each at its hidden point, and only those close enough to matter.
  const targets: { id: number; lat: number; lng: number }[] = [];
  for (const l of data ?? []) {
    if (String(l.access).toLowerCase() === "free") continue;
    if (l.distance_offset_north_miles == null || l.distance_offset_east_miles == null) continue;
    const hLat = l.latitude + (l.distance_offset_north_miles / 3958.8) * (180 / Math.PI);
    const hLng = l.longitude + (l.distance_offset_east_miles / (3958.8 * Math.cos(l.latitude * Math.PI / 180))) * (180 / Math.PI);
    if (straightMiles(lat, lng, hLat, hLng) > MAX_STRAIGHT_MILES) continue;
    targets.push({ id: l.id, lat: hLat, lng: hLng });
  }

  // One driving route per place (the route server exposes /route, not the matrix call), 10 at a time.
  const miles: Record<string, number> = {};
  for (let i = 0; i < targets.length; i += 10) {
    const batch = targets.slice(i, i + 10);
    const results = await Promise.all(batch.map(async (t) => {
      try {
        const res = await fetch(ROUTER, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locations: [{ lat, lon: lng }, { lat: t.lat, lon: t.lng }],
            costing: "auto",
            units: "miles",
          }),
        });
        if (!res.ok) return null;
        const j = await res.json().catch(() => null);
        const len = j?.trip?.summary?.length;
        return typeof len === "number" ? { id: t.id, miles: Math.round(len) } : null;
      } catch {
        return null;
      }
    }));
    for (const r of results) if (r) miles[String(r.id)] = r.miles;
  }
  return json({ miles });
});
