// Finding a way around the furniture, for CPU players.
import { C } from './config.js';
import { FLOOR, KINDS, ROOMS, OUT, doorAt, free } from './map.js';
const G = 6,
  NX = Math.floor((FLOOR.x1 - FLOOR.x0) / G) + 1,
  NY = Math.ceil((FLOOR.y1 - FLOOR.y0) / G) + 1;
const px = (i) => FLOOR.x0 + (i % NX) * G,
  py = (i) => Math.min(FLOOR.y1, FLOOR.y0 + ((i / NX) | 0) * G); // the last row is the very front edge: there's room to stand in front of a sofa
const len = (dx, dy) => Math.hypot(dx, dy / C.depth); // up and down is slower
const hit = (f, x, y) => Math.abs(x - f.x) < KINDS[f.k].w / 2 + 5 && y > f.y - KINDS[f.k].d - 3 && y < f.y + 3;
const ok = (r, x, y, f) => free(r, x, y) && !(f && hit(f, x, y));
/** Can you walk straight from one point to the other? `f` is an extra piece of furniture. */
export function clear(r, x, y, tx, ty, f) {
  const n = Math.ceil(Math.hypot(tx - x, ty - y) / 2.5);
  for (let i = 1; i <= n; i++) if (!ok(r, x + ((tx - x) * i) / n, y + ((ty - y) * i) / n, f)) return false;
  return true;
}
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const near = (r, x, y, f) => {
  const c = Math.min(NX - 1, Math.max(0, Math.round((x - FLOOR.x0) / G))) + NX * Math.min(NY - 1, Math.max(0, Math.round((y - FLOOR.y0) / G)));
  if (ok(r, px(c), py(c), f)) return c;
  let b = -1,
    m = 1e9;
  for (let i = 0; i < NX * NY; i++) {
    const d = Math.hypot(px(i) - x, py(i) - y);
    if (d < m && ok(r, px(i), py(i), f)) (m = d), (b = i);
  }
  return b;
};
// For each cell, the eight neighbours you can step to (-1: blocked) and what each step costs.
const COST = STEP.map(([a, b]) => len(a * G, b * G));
const links = [];
function graph(r) {
  if (links[r]) return links[r];
  const g = new Int16Array(NX * NY * 8).fill(-1);
  for (let i = 0; i < NX * NY; i++) {
    if (!free(r, px(i), py(i))) continue;
    STEP.forEach(([a, b], k) => {
      const cx = (i % NX) + a,
        cy = ((i / NX) | 0) + b;
      if (cx < 0 || cy < 0 || cx >= NX || cy >= NY) return;
      const j = cx + cy * NX;
      if (clear(r, px(i), py(i), px(j), py(j))) g[i * 8 + k] = j;
    });
  }
  return (links[r] = g);
}
/** Work a room out ahead of time, so nobody's phone hitches when a CPU first walks in. */
export const warm = (r) => void graph(r);
const memo = new Map();
/** Walking distance to one point from everywhere in the room. */
export function field(r, tx, ty, f) {
  const at = near(r, tx, ty, f),
    key = r * 10000 + at;
  if (!f && memo.has(key)) return memo.get(key);
  const g = graph(r),
    D = new Float32Array(NX * NY).fill(1e9),
    Q = [[at]]; // buckets by distance
  D[at] = 0;
  for (let b = 0; b < Q.length; b++) {
    const row = Q[b];
    if (!row) continue;
    for (let n = 0; n < row.length; n++) {
      const i = row[n],
        di = D[i];
      if (di < b - 0.001) continue;
      for (let k = 0; k < 8; k++) {
        const j = g[i * 8 + k];
        if (j < 0) continue;
        const d = di + COST[k];
        if (d >= D[j] - 0.01 || (f && !clear(r, px(i), py(i), px(j), py(j), f))) continue;
        D[j] = d;
        const c = Math.floor(d);
        while (Q.length <= c) Q.push(null);
        (Q[c] ??= []).push(j);
      }
    }
  }
  if (!f) memo.size > 1500 && memo.clear(), memo.set(key, D);
  return D;
}
const start = (r, D, x, y, f) => {
  const cx = Math.round((x - FLOOR.x0) / G),
    cy = Math.round((y - FLOOR.y0) / G);
  let b = -1,
    m = 1e9;
  for (let a = -2; a <= 2; a++)
    for (let c = -2; c <= 2; c++) {
      const X = cx + a,
        Y = cy + c;
      if (X < 0 || Y < 0 || X >= NX || Y >= NY) continue;
      const i = X + Y * NX,
        d = D[i] + len(px(i) - x, py(i) - y);
      if (d < m && clear(r, x, y, px(i), py(i), f)) (m = d), (b = i);
    }
  return [b, m];
};
// Measured outward from x,y, so asking about many places costs one search.
export const distance = (r, x, y, tx, ty) => start(r, field(r, x, y), tx, ty)[1];
/** Which way to push to get from x,y to tx,ty, cutting corners like a person would. */
export function steer(r, x, y, tx, ty, f) {
  if (clear(r, x, y, tx, ty, f)) return [tx - x, (ty - y) / C.depth];
  const D = field(r, tx, ty, f);
  let [i] = start(r, D, x, y, f);
  if (i < 0) return [tx - x, (ty - y) / C.depth];
  const g = graph(r);
  let go = i,
    next = -1; // the step after the last one I can walk straight to
  for (let n = 0; n < 40 && D[i] > 0; n++) {
    let b = i;
    for (let k = 0; k < 8; k++) {
      const j = g[i * 8 + k];
      if (j >= 0 && D[j] < D[b]) b = j;
    }
    if (b === i) break;
    if (!clear(r, x, y, px(b), py(b), f)) {
      next = b;
      break;
    }
    go = i = b;
  }
  // Already standing there: push on and slide past the corner. Stopping, or turning back for it, could last forever.
  if (Math.hypot(px(go) - x, py(go) - y) < 5) {
    if (next < 0) return [tx - x, (ty - y) / C.depth];
    go = next;
  }
  return [px(go) - x, (py(go) - y) / C.depth];
}
/** Which way to push to leave by door d. */
export function exit(r, x, y, d, f) {
  if (d.side !== 'trap' && doorAt(r, x, y) === d) return OUT[d.side];
  return steer(r, x, y, d.x, d.y, f) || [d.x - x, d.y - y];
}
