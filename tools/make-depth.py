# Depth pictures for the 3D home page (home3d.js). White = near, black = far.
# Model: MiDaS small (https://github.com/isl-org/MiDaS/releases/download/v2_1/model-small.onnx, not kept in the repo).
# Use: pip install onnxruntime pillow numpy opencv-python-headless
#      python3 tools/make-depth.py model-small.onnx <folder of photos> depth/
# Name each photo file after its depth file name, then add "photo key": "file name" to depth/index.json
# (the photo key is the place photo's object_key, or the app's own path like /towns-home.jpg).
# A photo without a depth picture still works; it just gets a simple top-far, bottom-near depth.
# Makes a small depth picture (white = near, black = far) for each photo, with the MiDaS small model.
import sys, os, numpy as np, onnxruntime as ort, cv2
from PIL import Image, ImageOps
model, src_dir, out_dir = sys.argv[1:4]
s = ort.InferenceSession(model)
mean = np.array([0.485,0.456,0.406],np.float32); std=np.array([0.229,0.224,0.225],np.float32)
for f in sorted(os.listdir(src_dir)):
    im = ImageOps.exif_transpose(Image.open(os.path.join(src_dir,f))).convert('RGB')
    W,H = im.size
    x = (np.asarray(im.resize((256,256),Image.BICUBIC),np.float32)/255 - mean)/std
    d = s.run(None,{'0': x.transpose(2,0,1)[None]})[0][0]
    lo,hi = np.percentile(d,2),np.percentile(d,98)
    d = np.clip((d-lo)/(hi-lo+1e-6),0,1)
    sc = 256/max(W,H); w,h = max(8,round(W*sc)),max(8,round(H*sc))
    d = cv2.resize(d,(w,h),interpolation=cv2.INTER_CUBIC)
    d = cv2.GaussianBlur(d,(0,0),1.6)
    name = os.path.splitext(f)[0]
    cv2.imwrite(os.path.join(out_dir,name+'.png'),(np.clip(d,0,1)*255).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,9])
    print(name,W,H,w,h)
