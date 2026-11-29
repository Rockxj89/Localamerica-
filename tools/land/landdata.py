# Downloads the source land files (run on GitHub Actions; the workspace cannot reach these sites).
# Forest Service EDW Basic Ownership (exact Mark Twain land) and USGS PAD-US 4.1 fee land for Missouri.
# Then: python3 tools/land/build_land.py out  ->  trails-data/public-land-mo.bin and public-land-v2.json
import requests, json, os, gzip, time
os.makedirs('out', exist_ok=True)
log = open('out/log.txt', 'w')
def p(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); log.write(s + '\n'); log.flush()
S = requests.Session()
def getj(u, params=None, tries=5):
    for t in range(tries):
        try:
            r = S.get(u, params=params, timeout=180)
            if r.ok: return r.json()
            p('HTTP', r.status_code, u)
        except Exception as e: p('ERR', e)
        time.sleep(5 * (t + 1))
    raise SystemExit('failed ' + u)
BBOX = '-95.8,35.95,-89.05,40.65'  # Missouri
def layer(url, where, name, page=None):
    info = getj(url, {'f': 'json'})
    p(name, 'fields', [(f['name'], f.get('alias')) for f in info.get('fields', [])])
    p(name, 'maxRecordCount', info.get('maxRecordCount'), 'geomType', info.get('geometryType'))
    ids = getj(url + '/query', {'where': where, 'geometry': BBOX, 'geometryType': 'esriGeometryEnvelope', 'inSR': 4326,
              'spatialRel': 'esriSpatialRelIntersects', 'returnIdsOnly': 'true', 'f': 'json'})
    oid = ids.get('objectIdFieldName'); ids = sorted(ids.get('objectIds') or [])
    p(name, 'count', len(ids))
    feats = []
    step = page or 50
    for i in range(0, len(ids), step):
        chunk = ids[i:i + step]
        j = getj(url + '/query', {'objectIds': ','.join(map(str, chunk)), 'outFields': '*', 'returnGeometry': 'true',
                 'outSR': 4326, 'geometryPrecision': 6, 'f': 'geojson'})
        feats += j.get('features', [])
        if i % (step * 20) == 0: p(name, i, len(feats))
    with gzip.open(f'out/{name}.geojson.gz', 'wt') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f)
    p(name, 'saved', len(feats), os.path.getsize(f'out/{name}.geojson.gz'))
# Forest Service land ownership (exact)
layer('https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_BasicOwnership_02/MapServer/0', '1=1', 'fs-own', 25)
# The forest's outer administrative boundary, for naming
layer('https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_ForestSystemBoundaries_01/MapServer/1', '1=1', 'fs-admin', 5)
# PAD-US fee land (who owns/manages each piece), Missouri
info = getj('https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Fee_Managers_PADUS/FeatureServer', {'f': 'json'})
p('padus layers', [(l['id'], l['name']) for l in info.get('layers', [])])
lid = info['layers'][0]['id']
layer(f'https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Fee_Managers_PADUS/FeatureServer/{lid}', "State_Nm='MO'", 'padus-fee', 100)
