// Tests for the road-miles function exactly as it is deployed (supabase/functions/road-miles/index.ts), which gives
// Near me and the Distance buttons their miles to locked paid places. It runs here against a pretend database and a
// pretend route server. All places and numbers are made up.
// Run from the repo root: deno test --allow-env tests/unit/road-miles.test.ts
import nodeAssert from "node:assert/strict";

const assert = (cond: unknown, msg?: string) => nodeAssert.ok(cond, msg);
const assertEquals = (actual: unknown, expected: unknown, msg?: string) => nodeAssert.deepStrictEqual(actual, expected, msg);

type Row = Record<string, any>;
const DB_URL = "http://pretend-database.test";
const HERE = { lat: 37, lng: -92 };

// Pretend places going north from HERE, about 7 miles apart. Each paid one has a hidden point 1.5 miles further north.
const place = (id: number, step: number, change: Row = {}): Row => ({
  id, latitude: 37 + step * 0.1, longitude: -92, access: "Paid", status: "Draft",
  distance_offset_north_miles: 1.5, distance_offset_east_miles: 0, ...change,
});
let rows: Row[] = [];
let dbDown = false;
let routes: { lat: number; lon: number }[] = []; // every spot the route server was asked about
let routeAnswer: (to: { lat: number; lon: number }) => Response = () => new Response("", { status: 500 });
const roadOf = (to: { lat: number }) => (to.lat - 37) * 69.1 * 1.4; // pretend roads wind by 1.4
const okRoute = (to: { lat: number }) => new Response(JSON.stringify({ trip: { summary: { length: roadOf(to) } } }), { status: 200 });

function reset() {
  rows = [
    place(1, 1), place(2, 2), place(3, 3),
    place(4, 1, { access: "Free" }),
    place(5, 1, { status: "Archived" }), place(6, 1, { status: "archived" }),
    place(7, 1, { distance_offset_north_miles: null }),
    place(8, 1, { status: null }),
  ];
  dbDown = false; routes = []; routeAnswer = okRoute;
}

// Every outside call the function makes lands in the pretend world. Nothing reaches the internet.
globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin === DB_URL) {
    assertEquals(url.pathname, "/rest/v1/poi_locations");
    if (dbDown) return Promise.resolve(new Response(JSON.stringify({ message: "down" }), { status: 500 }));
    const cols = url.searchParams.get("select")!.split(",");
    const out = rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]])));
    return Promise.resolve(new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } }));
  }
  if (url.href === "https://route.localamerica.us/route") {
    const to = JSON.parse(String(init!.body)).locations[1];
    routes.push(to);
    return Promise.resolve(routeAnswer(to));
  }
  throw new Error("The road-miles function tried to reach " + url.href);
};

Deno.env.set("SUPABASE_URL", DB_URL);
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "pretend-service-key");
let handler: (req: Request) => Promise<Response>;
// The function starts its own web server when loaded; here we just keep its request handler.
Object.defineProperty(Deno, "serve", {
  configurable: true, writable: true,
  value: (h: any) => { handler = typeof h === "function" ? h : h.handler; return { finished: Promise.resolve(), shutdown() {}, ref() {}, unref() {} }; },
});
await import("../../supabase/functions/road-miles/index.ts");

async function ask(body: unknown, method = "POST") {
  const res = await handler(new Request("http://localhost/road-miles", {
    method, headers: { "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  }));
  return { status: res.status, json: await res.json() };
}
const test = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, async fn() { reset(); await fn(); } });

// ---------- tests ----------
test("answers only for live paid places: never ones off the public list, free ones or ones without a hidden point", async () => {
  const all = rows.map((r) => r.id);
  for (const body of [{ ...HERE, ids: all }, HERE]) { // the app today, and a page opened before the change
    const r = await ask(body);
    assertEquals(r.status, 200);
    assertEquals(Object.keys(r.json.miles).sort(), ["1", "2", "3"]);
  }
  assertEquals((await ask({ ...HERE, ids: [5, 6, 8] })).json, { miles: {} }, "asked straight out for places off the public list");
});

test("measures to the hidden point, never the real spot, and gives whole miles only", async () => {
  const r = await ask({ ...HERE, ids: [1, 2, 3] });
  assertEquals(routes.length, 3);
  for (const to of routes) {
    for (const p of rows) assert(Math.abs(to.lat - p.latitude) > 0.02, "a route went to a real spot");
  }
  for (const m of Object.values(r.json.miles)) assert(Number.isInteger(m), "miles are not whole");
  assertEquals(Object.keys(r.json), ["miles"], "the answer holds more than miles");
});

test("looks up only the closest few, 15 at most", async () => {
  rows = Array.from({ length: 40 }, (_, i) => place(100 + i, 40 - i)); // the highest id is the closest
  let r = await ask({ ...HERE, ids: rows.map((p) => p.id), closest: 5 });
  assertEquals(Object.keys(r.json.miles).sort(), ["135", "136", "137", "138", "139"]);
  assertEquals(routes.length, 5);
  for (const closest of [undefined, 500, -3, "many", null]) {
    routes = [];
    r = await ask({ ...HERE, ids: rows.map((p) => p.id), closest });
    assert(routes.length >= 1 && routes.length <= 15, `closest ${closest} looked up ${routes.length} routes`);
  }
});

test("no places asked for means no lookups", async () => {
  for (const ids of [[], ["x", null, -1, 1.5], "all", {}, null]) {
    assertEquals((await ask({ ...HERE, ids })).json, { miles: {} });
  }
  assertEquals(routes.length, 0);
});

test("a place the route server can't reach is left out, and the rest still come back", async () => {
  routeAnswer = (to) => (to.lat < 37.15 ? new Response("{}", { status: 400 }) : okRoute(to));
  assertEquals(Object.keys((await ask({ ...HERE, ids: [1, 2, 3] })).json.miles).sort(), ["2", "3"]);
  routeAnswer = () => new Response("not json", { status: 200 });
  assertEquals((await ask({ ...HERE, ids: [1, 2, 3] })).json, { miles: {} });
});

test("bad locations and other kinds of requests are refused", async () => {
  for (const body of [null, {}, { lat: "x", lng: 1 }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: null, lng: null }]) {
    assertEquals((await ask(body)).status, 400);
  }
  assertEquals((await ask(null, "GET")).status, 405);
  dbDown = true;
  assertEquals((await ask({ ...HERE, ids: [1] })).status, 500);
  assertEquals(routes.length, 0);
});
