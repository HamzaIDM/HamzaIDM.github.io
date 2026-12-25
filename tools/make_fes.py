"""Builds fes.webp: the heights around Fès for the step where a drop of water runs down the relief (see fes.js, flow.js).
Source: Terrarium elevation tiles (AWS Open Data), zoom 10, about 125 m per pixel, averaged to 480 x 471 cells of 460 m.
Projection: Web Mercator, bbox lon [-6.15, -3.75], lat [33.05, 35.0]. Heights are whole metres, 6 bits in red and 6 bits in
green (value * 4 + 2): the page reads them back exactly, even in browsers that change the last bit of the images they show.
Run: python3 make_fes.py  (needs numpy and Pillow)"""
import concurrent.futures as cf, io, math, os, urllib.request
import numpy as np
from PIL import Image
Z, N = 10, 480; LON, LAT = (-6.15, -3.75), (33.05, 35.0)
tx = lambda lon: (lon + 180) / 360 * 2**Z
ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**Z
x0, x1, y0, y1 = tx(LON[0]), tx(LON[1]), ty(LAT[1]), ty(LAT[0])
xs, ys = range(int(x0), int(x1) + 1), range(int(y0), int(y1) + 1)

def tile(t):
    r = urllib.request.Request('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png' % (Z, *t), headers={'User-Agent': 'terrain-tool'})
    a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(r, timeout=30).read())).convert('RGB'), np.float32)
    return t, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

big = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
with cf.ThreadPoolExecutor(8) as ex:
    for (x, y), h in ex.map(tile, [(x, y) for x in xs for y in ys]):
        big[(y - ys[0]) * 256:(y - ys[0] + 1) * 256, (x - xs[0]) * 256:(x - xs[0] + 1) * 256] = h
crop = np.maximum(big[int((y0 - ys[0]) * 256):int((y1 - ys[0]) * 256), int((x0 - xs[0]) * 256):int((x1 - xs[0]) * 256)], 0)
M = round(N * crop.shape[0] / crop.shape[1])
h = np.rint(np.asarray(Image.fromarray(crop).resize((N, M), Image.BOX))).astype(int)
assert h.max() < 4096
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fes.webp')
rgb = np.stack([(h >> 6) * 4 + 2, (h & 63) * 4 + 2, np.zeros_like(h)], -1).astype(np.uint8)
Image.fromarray(rgb).save(out, lossless=True, quality=100, method=6, exact=True)
assert (np.asarray(Image.open(out).convert('RGB')) == rgb).all()
print(f'fes.webp: {N} x {M} cells, {h.min()} to {h.max()} m, {os.path.getsize(out) // 1024} KB')
