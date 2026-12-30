"""Pictures for the text version: img/relief-couches.webp (the relief from 3, 10 and 60 layers) and img/trajet-40.svg (40 cities,
visited at random, then after relocation). Run after make_modes.py: uv run --with numpy --with pillow python make_pictures.py"""
import json, math, random, re
import numpy as np
from PIL import Image
T = np.asarray(Image.open('terrain.png').convert('RGB')).astype(np.float64); h, w = T.shape[:2]
raw = open('../modes.bin', 'rb').read(); R = (len(raw) - 4 * h) // (4 + h + w)
mean = np.frombuffer(raw, '<f4', h); scale = np.frombuffer(raw, '<f4', R, 4 * h); code = np.frombuffer(raw, np.int8, R * (h + w), 4 * (h + R)).reshape(R, h + w).astype(float)
land = np.clip((T[..., 1] / 255 - 0.35) / 0.3, 0, 1)[..., None]
paper, low, high = np.array([9, 20, 41.]), np.array([38, 66, 98.]), np.array([196, 202, 214.])
tiles = []
for r in (3, 10, 60):
    e = np.clip(mean[:, None] + (code[:r, :h].T * scale[:r]) @ code[:r, h:], 0, 255) / 255; y = e * e
    gy, gx = np.gradient(y * 24); n = np.dstack([-gx, np.ones_like(y), -gy]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    lam = np.clip(n @ (np.array([-.55, .75, -.35]) / math.sqrt(.55**2 + .75**2 + .35**2)), 0, 1)[..., None]
    c = (low + (high - low) * np.clip((e[..., None] - .08) / .77, 0, 1)) * (.3 + .95 * lam)
    img = Image.fromarray(np.clip(paper * (1 - land) + c * land, 0, 255).astype(np.uint8))
    tiles.append(img.resize((400, 420), Image.LANCZOS))
out = Image.new('RGB', (1200, 420)); [out.paste(t, (400 * i, 0)) for i, t in enumerate(tiles)]; out.save('../img/relief-couches.webp', quality=82, method=6)

V = json.loads(re.search(r'const MANY = (\[\[.*?\]\]);', open('../main.js').read()).group(1).replace("'", '"'))
rad = math.radians
d = lambda a, b: 12742 * math.asin(math.sqrt(math.sin(rad(b[2] - a[2]) / 2)**2 + math.cos(rad(a[2])) * math.cos(rad(b[2])) * math.sin(rad(b[1] - a[1]) / 2)**2))
L = lambda t: sum(d(V[a], V[b]) for a, b in zip(t, t[1:]))
random.seed(3); o = list(range(1, 40)); random.shuffle(o); start = t = [0, *o, 0]
while True:
    best = min(((L(q), q) for i in range(1, 40) for p in [t[:i] + t[i + 1:]] for j in range(1, 40) for q in [p[:j] + [t[i]] + p[j:]]), key=lambda x: x[0])
    if best[0] > L(t) - 1e-6: break
    t = best[1]
X = lambda v: 45 + (v[1] + 9.85) / 8 * 510; Y = lambda v: 60 + (35.85 - v[2]) / 5.5 * 395
def draw(t, dx): return f'<g transform="translate({dx} 0)"><path d="M' + 'L'.join(f'{X(V[c]):.0f} {Y(V[c]):.0f}' for c in t) + '" fill="none" stroke="#ffa64b" stroke-width="3" stroke-linejoin="round"/>' + ''.join(f'<circle cx="{X(v):.0f}" cy="{Y(v):.0f}" r="5"/>' for v in V) + f'<text x="45" y="42">{L(t):,.0f} km</text></g>'.replace(',', ' ')
open('../img/trajet-40.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 480"><rect width="1200" height="480" fill="#091429"/><g fill="#eef2f6" font-family="Georgia,serif" font-size="32">' + draw(start, 0) + draw(t, 600) + '</g></svg>')
print(round(L(start)), '->', round(L(t)))
