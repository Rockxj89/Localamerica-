# Builds the precise public land files for the trails map.
#  public-land-mo.bin : full detail, cut into 0.1 degree squares (loaded when zoomed in)
#  public-land-v2.json: lighter whole-state copy for zoomed out views (same shape as public-land.json)
import json, gzip, sys
from shapely.geometry import shape, box, mapping, Polygon, MultiPolygon, LineString, MultiLineString
from shapely.ops import unary_union
from shapely import make_valid
SRC = sys.argv[1]
MO = box(-95.8, 35.95, -89.05, 40.65)
CELL = 0.1
def load(n): return json.load(gzip.open(f'{SRC}/{n}.geojson.gz'))['features']
areas = []  # (kind, name, open, geometry)
for f in load('fs-own'):
    p = f['properties']
    if p.get('forestname') == 'Mark Twain National Forest' and p.get('ownerclassification') == 'USDA FOREST SERVICE':
        areas.append(('National forest', 'Mark Twain National Forest', 1, make_valid(shape(f['geometry']))))
CITY = {'CITY', 'UNKL', 'REG'}
def kind(p):
    d, m = p['Des_Tp'], p['Mang_Name']
    if m == 'FWS' or d == 'NWR': return 'Wildlife refuge'
    if m == 'USACE': return 'Corps of Engineers land'
    if m == 'NPS': return 'National park land'
    if d == 'SP': return 'State park'
    if d == 'SHCA': return 'State historic site'
    if d in ('LP', 'LREC', 'LOTH', 'LCA', 'LHCA', 'PPRK'):
        return 'County park' if m == 'CNTY' else 'City park' if m in CITY else 'Public land'
    if m in ('UNK', 'SDC', 'OTHS') and d in ('SCA', 'SREC', 'SOTH', 'REA', 'POTH', 'PREC', 'SRMA', 'UNK'): return 'Conservation area'
    if m in ('UNK', 'SDC', 'OTHS', 'SPR'): return 'State land'
    return 'Public land'
skipped = {}
for f in load('padus-fee'):
    p = f['properties']
    why = 'forest service (exact copy used)' if p['Mang_Name'] == 'USFS' else 'closed to public' if p['Pub_Access'] == 'XA' else 'military' if p['Mang_Name'] == 'DOD' else None
    if why: skipped[why] = skipped.get(why, 0) + 1; continue
    n = (p['Unit_Nm'] or '').strip()
    if n.lower().startswith('unknown'): n = ''
    areas.append((kind(p), n, 1 if p['Pub_Access'] == 'OA' else 0, make_valid(shape(f['geometry']))))
print('skipped', skipped, 'areas', len(areas))
def polys(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g]
    if isinstance(g, MultiPolygon): return list(g.geoms)
    return [x for h in getattr(g, 'geoms', []) for x in polys(h)]
def lines(g):
    if g.is_empty: return []
    if isinstance(g, LineString): return [g]
    return [x for h in getattr(g, 'geoms', []) for x in lines(h)]
R = lambda v, d: round(v, d)
def ring(cs, d): 
    out = []
    for x, y in cs:
        q = [R(x, d), R(y, d)]
        if not out or out[-1] != q: out.append(q)
    return out
KINDS = sorted({a[0] for a in areas})
# ---- detail tiles ----
tiles = {}
import math
for aid, (k, n, o, g) in enumerate(areas):
    g = unary_union(polys(g.intersection(MO)))
    if g.is_empty: continue
    edge = g.boundary
    x0, y0, x1, y1 = g.bounds
    for i in range(math.floor(x0 / CELL), math.floor(x1 / CELL) + 1):
        for j in range(math.floor(y0 / CELL), math.floor(y1 / CELL) + 1):
            c = box(i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL)
            ps = [p for p in polys(g.intersection(c)) if p.area > 1e-10]
            if not ps: continue
            ls = [l for l in lines(edge.intersection(c)) if l.length > 0]
            fill = [[ring(p.exterior.coords, 5)] + [ring(h.coords, 5) for h in p.interiors] for p in ps]
            eg = [ring(l.coords, 5) for l in ls]
            tiles.setdefault(f'{i}_{j}', []).append([KINDS.index(k), n, o, aid, fill, eg])
blob = bytearray(); index = {}
for key in sorted(tiles):
    b = gzip.compress(json.dumps(tiles[key], separators=(',', ':')).encode(), 9)
    index[key] = [len(blob), len(b)]; blob += b
head = json.dumps({'cell': CELL, 'kinds': KINDS, 'tiles': index, 'source': 'USDA Forest Service ownership (Mark Twain) and USGS PAD-US 4.1', 'saved': '2026-11-29'}, separators=(',', ':')).encode()
open('public-land-mo.bin', 'wb').write(str(len(head)).rjust(10, '0').encode() + head + blob)
print('tiles', len(tiles), 'bin MB', round((len(blob) + len(head)) / 1e6, 2), 'biggest tile KB', round(max(v[1] for v in index.values()) / 1e3, 1))
# ---- overview ----
ov = []
for k, n, o, g in areas:
    g = unary_union(polys(g.intersection(MO))).simplify(0.0004, preserve_topology=True)
    rs = []
    for p in polys(g):
        if p.area < 2e-7: continue
        rs.append(ring(p.exterior.coords, 4))
        rs += [ring(h.coords, 4) for h in p.interiors if Polygon(h).area > 2e-7]
    if rs: ov.append({'k': k, 'n': n, 'o': o, 'r': rs})
s = json.dumps({'saved': '2026-11-29', 'source': 'USDA Forest Service ownership (Mark Twain) and USGS PAD-US 4.1', 'areas': ov}, separators=(',', ':'))
open('public-land-v2.json', 'w').write(s)
print('overview areas', len(ov), 'MB', round(len(s) / 1e6, 2), 'gz MB', round(len(gzip.compress(s.encode())) / 1e6, 2))
