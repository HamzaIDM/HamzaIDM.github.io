// Where does the water go? From a grid of heights (whole metres, one per cell) to the way of any drop, and to the rivers.
// Plain numbers, no 3D here: fes.js draws the result. The three steps are the usual ones in hydrology:
//   1. a hollow in the grid is most often a gorge too narrow for the grid to see, so it is filled up to its way out
//      ("priority flood": Barnes, Lehman, Mulla, Computers & Geosciences 62, 2014);
//   2. from each cell the water goes to the neighbour with the steepest slope down, one of eight
//      (O'Callaghan, Mark, Computer Vision, Graphics, and Image Processing 28, 1984);
//   3. counting how many cells send their water through each one shows the rivers.
const DX = [-1, 0, 1, -1, 1, -1, 0, 1], DY = [-1, -1, -1, 0, 0, 1, 1, 1], FAR = DX.map((x, k) => Math.hypot(x, DY[k]));

export function flow(H, w, h) {
  const n = w * h; let top = 0;
  for (let c = 0; c < n; c++) if (H[c] > top) top = H[c];
  // 1. one waiting line per metre of altitude, emptied from the lowest to the highest, starting from the border of the grid
  const first = new Int32Array(top + 1).fill(-1), last = new Int32Array(top + 1), next = new Int32Array(n).fill(-1);
  const level = new Int32Array(n).fill(-1), exit = new Int32Array(n).fill(-1), order = new Int32Array(n);
  const wait = (c, z, from) => { level[c] = z; exit[c] = from; if (first[z] < 0) first[z] = c; else next[last[z]] = c; last[z] = c; };
  for (let c = 0; c < n; c++) if (c < w || c >= n - w || c % w === 0 || c % w === w - 1) wait(c, H[c], -1);
  let m = 0;
  for (let z = 0; z <= top; z++) for (let c = first[z]; c >= 0; c = next[c]) {
    order[m++] = c;
    const x = c % w, y = (c / w) | 0;
    for (let k = 0; k < 8; k++) {
      const i = x + DX[k], j = y + DY[k], b = j * w + i;
      if (i >= 0 && j >= 0 && i < w && j < h && level[b] < 0) wait(b, Math.max(H[b], z), c);
    }
  }
  // 2. the steepest way down; on flat ground, the way the filling came from (-1: the water leaves the grid)
  const to = new Int32Array(n).fill(-1);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const c = y * w + x; let best = 0; to[c] = exit[c];
    for (let k = 0; k < 8; k++) { const b = c + DY[k] * w + DX[k], s = (level[c] - level[b]) / FAR[k]; if (s > best) { best = s; to[c] = b; } }
  }
  // 3. from the highest cell to the lowest: how much water passes (sum), and how far it has come at most (up)
  const sum = new Int32Array(n).fill(1), up = new Int32Array(n), down = new Int32Array(n);
  for (let i = n - 1; i >= 0; i--) { const c = order[i], b = to[c]; if (b >= 0) { sum[b] += sum[c]; up[b] = Math.max(up[b], up[c] + 1); } }
  for (let i = 0; i < n; i++) { const c = order[i]; if (to[c] >= 0) down[c] = down[to[c]] + 1; } // steps left to the border
  return { w, h, to, sum, up, down };
}

// every cell a drop passes through, from the one where it falls
export function wayDown({ to }, c) { const cells = [c]; while (to[c] >= 0) { c = to[c]; cells.push(c); } return cells; }

// the centres of the cells, with the stairs of the grid rounded off (a weighted mean of the neighbours; both ends stay)
export function smoothLine(cells, w, join) {
  const xy = cells.map((c) => [c % w + 0.5, ((c / w) | 0) + 0.5]), e = xy.length - 1;
  if (join) xy[e] = join;
  const s = xy.map((p, i) => {
    if (i === 0 || i === e) return p;
    let X = 0, Y = 0, S = 0;
    for (let j = -5; j <= 5; j++) { const q = xy[Math.min(e, Math.max(0, i + j))], g = Math.exp(-j * j / 5.8); X += q[0] * g; Y += q[1] * g; S += g; }
    return [X / S, Y / S];
  });
  if (join && e > 3) s[e - 1] = [(s[e - 2][0] + join[0]) / 2, (s[e - 2][1] + join[1]) / 2];
  return s;
}

// the rivers: lines of [x, y, sum, up], for every cell that receives the water of more than `limit` cells
export function rivers(f, limit) {
  const { w, to, sum, up, down } = f, n = to.length, fed = new Uint8Array(n), springs = [], at = new Map(), lines = [];
  for (let c = 0; c < n; c++) if (sum[c] > limit && to[c] >= 0) fed[to[c]] = 1;
  for (let c = 0; c < n; c++) if (sum[c] > limit && !fed[c]) springs.push(c);
  springs.sort((a, b) => down[b] - down[a]); // the longest first: each of the others stops where it joins one already drawn
  for (const spring of springs) {
    const cells = []; let c = spring, join = null;
    while (c >= 0 && !join) { cells.push(c); join = at.get(c); c = to[c]; }
    if (cells.length < 6) continue;
    const xy = smoothLine(cells, w, join);
    cells.forEach((k, i) => { if (!at.has(k)) at.set(k, xy[i]); });
    lines.push(cells.map((k, i) => [xy[i][0], xy[i][1], sum[k], up[k]]));
  }
  return lines;
}
