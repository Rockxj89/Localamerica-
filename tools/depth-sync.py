# Depth pictures for the moving photos (depth.js). White = near, black = far.
# Makes one for the main photo of every live place (plus the app's own Home photos) that doesn't have one yet,
# and lists them in depth/index.json ("photo key": "file name"). Run by .github/workflows/depth.yml every day,
# so new places get one by themselves. A photo without one simply stays still.
#
# By hand: pip install onnxruntime pillow numpy opencv-python-headless
#          curl -L -o model-small.onnx https://github.com/isl-org/MiDaS/releases/download/v2_1/model-small.onnx
#          python3 tools/depth-sync.py model-small.onnx
# Only public data is read (the same public address and key every visitor's browser uses). Nothing is written to the database.
import hashlib, io, json, os, sys, urllib.parse, urllib.request
import cv2, numpy as np, onnxruntime as ort
from PIL import Image, ImageOps

SUPABASE = 'https://ycdlxdijrlfsxvxksyrq.supabase.co'
KEY = 'sb_publishable_2ExdXbNtW9HpuOGAq1Oa7g_gPdONH_s'  # public key, already in index.html
BUCKET = 'poi-photos'
OWN = ['/unmarked-home.jpg', '/towns-home.jpg']  # the app's own Home photos (files in this repo)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'depth')


def get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def rest(path):
    return json.loads(get(f'{SUPABASE}/rest/v1/{path}', {'apikey': KEY, 'Authorization': f'Bearer {KEY}'}))


def main_photo_keys():
    live = {r['id'] for r in rest('poi_public_locations?select=id')}
    first = {}
    for r in rest('poi_public_photos?select=id,location_id,object_key&order=id.asc&limit=5000'):
        if r['location_id'] in live and r['location_id'] not in first:
            first[r['location_id']] = r['object_key']
    return sorted(set(first.values()))


def name_for(key):
    return os.path.splitext(os.path.basename(key))[0] if key in OWN else hashlib.sha1(key.encode()).hexdigest()[:12]


def load(key):
    if key in OWN:
        return Image.open(os.path.join(ROOT, key.lstrip('/')))
    url = f'{SUPABASE}/storage/v1/object/public/{BUCKET}/' + '/'.join(urllib.parse.quote(p, safe='') for p in key.split('/'))
    return Image.open(io.BytesIO(get(url)))


def depth(sess, im):
    im = ImageOps.exif_transpose(im).convert('RGB')
    W, H = im.size
    mean = np.array([0.485, 0.456, 0.406], np.float32); std = np.array([0.229, 0.224, 0.225], np.float32)
    x = (np.asarray(im.resize((256, 256), Image.BICUBIC), np.float32) / 255 - mean) / std
    d = sess.run(None, {sess.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0][0]
    lo, hi = np.percentile(d, 2), np.percentile(d, 98)
    d = np.clip((d - lo) / (hi - lo + 1e-6), 0, 1)
    s = 256 / max(W, H); w, h = max(8, round(W * s)), max(8, round(H * s))
    d = cv2.GaussianBlur(cv2.resize(d, (w, h), interpolation=cv2.INTER_CUBIC), (0, 0), 1.6)
    return (np.clip(d, 0, 1) * 255).astype(np.uint8)


def run(model):
    os.makedirs(OUT, exist_ok=True)
    ip = os.path.join(OUT, 'index.json')
    index = json.load(open(ip)) if os.path.exists(ip) else {}
    keys = OWN + main_photo_keys()
    todo = [k for k in keys if k not in index or not os.path.exists(os.path.join(OUT, index[k] + '.png'))]
    print(f'{len(keys)} photos, {len(todo)} need a depth picture')
    sess = ort.InferenceSession(model) if todo else None
    for k in todo:
        try:
            n = name_for(k)
            cv2.imwrite(os.path.join(OUT, n + '.png'), depth(sess, load(k)), [cv2.IMWRITE_PNG_COMPRESSION, 9])
            index[k] = n
            print('made', n)
        except Exception as e:  # one bad photo never stops the rest
            print('skipped', k, e)
    json.dump(dict(sorted(index.items())), open(ip, 'w'), separators=(',', ':'))


if __name__ == '__main__':
    run(sys.argv[1] if len(sys.argv) > 1 else 'model-small.onnx')
