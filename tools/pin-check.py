#!/usr/bin/env python3
"""Pin helper land check (Dec 5, 2026).

Says whether a GPS spot sits on public land, using the same land file as the trails map
(trails-data/public-land-v2.json: Forest Service ownership for Mark Twain, USGS PAD-US for the rest).
That file is a lighter copy of the exact lines, so a spot close to an edge gets "CHECK ON onX".

Usage:  python3 tools/pin-check.py LAT LON
Prints one line per result. Never commit or post the output for a paid place (it holds GPS).
"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
LAND = os.path.join(HERE, "..", "trails-data", "public-land-v2.json")
EDGE_MILES = 0.1  # closer than this to a line: the lighter file may be off, so check on onX


def inside(x, y, ring):
    c = False
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def seg_miles(lat, lon, a, b):
    # flat-earth distance in miles from the point to segment a-b (fine at this scale)
    k = math.cos(math.radians(lat))
    px, py = lon * k * 69.17, lat * 69.0
    ax, ay = a[0] * k * 69.17, a[1] * 69.0
    bx, by = b[0] * k * 69.17, b[1] * 69.0
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def check(lat, lon):
    areas = json.load(open(LAND))["areas"]
    hits, near = [], None
    for a in areas:
        rings = a["r"]
        xs = [p[0] for r in rings for p in r]
        ys = [p[1] for r in rings for p in r]
        if not (min(xs) - 0.02 <= lon <= max(xs) + 0.02 and min(ys) - 0.02 <= lat <= max(ys) + 0.02):
            continue
        # rings nest (holes are private land inside the forest), so an odd count means inside
        count = sum(1 for r in rings if inside(lon, lat, r))
        d = min(seg_miles(lat, lon, r[i], r[(i + 1) % len(r)]) for r in rings for i in range(len(r)))
        if count % 2:
            hits.append((a, d))
        elif near is None or d < near[1]:
            near = (a, d)
    if hits:
        a, d = min(hits, key=lambda h: -h[1])
        limits = "" if a.get("o") else " (open with some limits)"
        if d < EDGE_MILES:
            print(f"CHECK ON onX: on {a['k']} - {a['n']}{limits}, but only {d:.2f} mi from the line")
        else:
            print(f"PUBLIC: {a['k']} - {a['n']}{limits}, {d:.2f} mi inside the line")
    elif near and near[1] < EDGE_MILES:
        print(f"CHECK ON onX: just outside {near[0]['k']} - {near[0]['n']} ({near[1]:.2f} mi)")
    else:
        print("NOT PUBLIC: not on any public land in the file" + (f" (nearest: {near[0]['n']}, {near[1]:.1f} mi)" if near else ""))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    check(float(sys.argv[1]), float(sys.argv[2]))
