import requests, json, os
os.makedirs('out', exist_ok=True)
log = open('out/discover.txt', 'w')
def p(*a):
    s = ' '.join(str(x) for x in a); print(s); log.write(s + '\n'); log.flush()
def get(u, **kw):
    try:
        r = requests.get(u, timeout=60, **kw); return r
    except Exception as e:
        p('ERR', u, e); return None
for u in ['https://apps.fs.usda.gov/arcx/rest/services/EDW?f=json',
          'https://apps.fs.usda.gov/arcgis/rest/services/EDW?f=json']:
    r = get(u)
    if r is not None:
        p(u, r.status_code)
        try:
            j = r.json(); p([s['name'] for s in j.get('services', []) if 'wner' in s['name'] or 'Bound' in s['name'] or 'Surface' in s['name']])
        except Exception as e: p('nojson', r.text[:200])
for name in ['EDW_BasicOwnership_01','EDW_BasicOwnership_02','EDW_SurfaceOwnership_01','EDW_ForestSystemBoundaries_01','EDW_AdministrativeForest_01']:
    for base in ['https://apps.fs.usda.gov/arcx/rest/services/EDW/']:
        r = get(base + name + '/MapServer?f=json')
        if r is not None and r.ok:
            try:
                j = r.json(); p(name, 'layers', [(l['id'], l['name']) for l in j.get('layers', [])], j.get('maxRecordCount'), j.get('error'))
            except Exception: p(name, 'bad')
# PAD-US
for u in ['https://www.arcgis.com/sharing/rest/search?q=PADUS4_1%20Fee%20owner:USGS_PADUS&f=json&num=20',
          'https://www.arcgis.com/sharing/rest/search?q=title:PAD-US%204.1&f=json&num=20']:
    r = get(u)
    if r is not None:
        try:
            for it in r.json().get('results', []): p('ITEM', it.get('title'), it.get('type'), it.get('owner'), it.get('url'))
        except Exception: p('bad', u)
