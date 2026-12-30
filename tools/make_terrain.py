"""Builds terrain.png and terrain.webp (the same picture; R = elevation, G = Morocco incl. Sahara, B = land) from AWS Terrarium tiles + Natural Earth 50m.
Projection: Web Mercator, bbox lon [-18, 0], lat [20.5, 37]. Run: python3 make_terrain.py"""
import json, math, os, urllib.request, io
import numpy as np
from PIL import Image, ImageDraw
Z = 6; LON0, LON1, LAT0, LAT1 = -18.0, 0.0, 20.5, 37.0
def tx(lon): return (lon + 180) / 360 * 2**Z
def ty(lat): r = math.radians(lat); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2**Z
x0, x1, y0, y1 = int(tx(LON0)), int(tx(LON1)), int(ty(LAT1)), int(ty(LAT0))
os.makedirs('raw/tiles', exist_ok=True)
H = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
for X in range(x0, x1 + 1):
    for Y in range(y0, y1 + 1):
        p = f'raw/tiles/{Z}_{X}_{Y}.png'
        if not os.path.exists(p):
            urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{X}/{Y}.png', p)
        a = np.asarray(Image.open(p).convert('RGB'), np.float32)
        H[(Y - y0) * 256:(Y - y0 + 1) * 256, (X - x0) * 256:(X - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
# crop to bbox in global pixel coords
px = lambda lon: (tx(lon) - x0) * 256; py = lambda lat: (ty(lat) - y0) * 256
cx0, cx1, cy0, cy1 = int(px(LON0)), int(px(LON1)), int(py(LAT1)), int(py(LAT0))
H = H[cy0:cy1, cx0:cx1]
h, w = H.shape
def to_img(lon, lat): return (px(lon) - cx0, py(lat) - cy0)
gj = json.load(open('raw/ne50.geojson'))
mar = Image.new('L', (w, h), 0); d = ImageDraw.Draw(mar)
for f in gj['features']:
    if f['properties'].get('ADM0_A3') in ('MAR', 'SAH'):
        g = f['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            d.polygon([to_img(*c) for c in poly[0]], fill=255)
land = (H > 0).astype(np.uint8) * 255
elev = np.clip(H, 0, 4200) / 4200.0
R = (np.sqrt(elev) * 255).astype(np.uint8)
img = np.stack([R, np.asarray(mar), land], -1)
out = Image.fromarray(img, 'RGB')
W2 = 640; out = out.resize((W2, round(h * W2 / w)), Image.LANCZOS)
out.save('terrain.png', optimize=True); out.save('../terrain.webp', lossless=True, exact=True, method=6)
meta = {'w': out.width, 'h': out.height, 'lon': [LON0, LON1], 'lat': [LAT0, LAT1],
        'maxElev': 4200, 'encoding': 'R = sqrt(elev/4200)'}
json.dump(meta, open('../terrain.json', 'w'))
print(meta, 'tiles', (x1 - x0 + 1) * (y1 - y0 + 1), 'max elev', H.max())
