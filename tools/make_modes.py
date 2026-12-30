"""Builds modes.bin: the relief of tools/terrain.png as a sum of layers (singular value decomposition), strongest first.
Same calculation as my lab project on an image: subtract the mean of each row, then keep the strongest directions.
File: mean of each row (h float32), scale of each layer (R float32), then for each layer h + w signed bytes.
Run: uv run --with numpy --with pillow python make_modes.py"""
import numpy as np
from PIL import Image
R = 60
M = np.asarray(Image.open('terrain.png').convert('RGB'))[..., 0].astype(np.float64)
h, w = M.shape
mean = M.mean(1, keepdims=True)
U, S, V = np.linalg.svd(M - mean, full_matrices=False)
rows, cols, scale = [], [], []
for k in range(R):
    a, b = np.abs(U[:, k]).max(), np.abs(V[k]).max()
    rows.append(np.round(U[:, k] / a * 127)); cols.append(np.round(V[k] / b * 127)); scale.append(S[k] * a * b / 127 ** 2)
with open('../modes.bin', 'wb') as f:
    f.write(mean[:, 0].astype('<f4').tobytes()); f.write(np.array(scale, '<f4').tobytes())
    for u, v in zip(rows, cols): f.write(u.astype(np.int8).tobytes()); f.write(v.astype(np.int8).tobytes())
A, B = np.array(rows), np.array(cols)
for r in (1, 3, 10, 30, 60):
    exact = mean + (U[:, :r] * S[:r]) @ V[:r]; small = mean + (A[:r].T * np.array(scale[:r])) @ B[:r]
    print(f'{r:2d} layers: {100 * (r * (h + w) + h) / (h * w):4.1f} % of the numbers | error of the layers {np.abs(M - exact).mean():.2f}/255 | added by the small file {np.abs(exact - small).mean():.3f}/255')
