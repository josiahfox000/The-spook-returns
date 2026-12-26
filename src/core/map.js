// The mansion: nine rooms in a 3x3 grid, their doors and furniture, and what you can walk through.
// A position is where the feet touch the floor. Floor runs from the back wall (small y) to the camera (big y).
import { C } from './config.js';
export const W = 480,
  H = 222,
  WALL = 86;
export const FLOOR = { x0: 34, x1: 446, y0: 94, y1: 213 };
const SIDE_Y = 150, // where the left and right doors sit
  SOUTH_X = 240;
// w: footprint width, d: footprint depth (back from the front edge), h: how tall it stands
export const KINDS = {
  plant: { w: 18, d: 7, h: 40 },
  armchair: { w: 42, d: 14, h: 50 },
  clock: { w: 20, d: 7, h: 78 },
  armor: { w: 20, d: 8, h: 58 },
  lamp: { w: 12, d: 6, h: 56 },
  sidetable: { w: 26, d: 9, h: 28 },
  shelf: { w: 54, d: 6, h: 80 },
  desk: { w: 122, d: 15, h: 32 },
  sofa: { w: 70, d: 14, h: 38 },
  piano: { w: 84, d: 24, h: 50 },
  harp: { w: 30, d: 8, h: 62 },
  candles: { w: 12, d: 5, h: 50 },
  planter: { w: 62, d: 12, h: 40 },
  fountain: { w: 66, d: 20, h: 46 },
  globe: { w: 20, d: 8, h: 34 },
  statue: { w: 22, d: 9, h: 66 },
  case: { w: 48, d: 10, h: 62 },
  stove: { w: 44, d: 12, h: 60 },
  counter: { w: 92, d: 14, h: 32 },
  crate: { w: 24, d: 11, h: 24 },
  barrel: { w: 20, d: 8, h: 28 },
  table: { w: 152, d: 24, h: 34 },
  gramophone: { w: 26, d: 9, h: 50 },
  chair: { w: 16, d: 6, h: 36 },
};
export const DISGUISES = ['plant', 'armchair', 'clock', 'armor', 'lamp', 'sidetable'];
const room = (name, items, o = {}) => ({
  name,
  items: items
    .trim()
    .split(/\s*,\s*/)
    .map((t) => {
      const [k, x, y] = t.split(' ');
      return { k, x: +x, y: +y };
    }),
  north: 240,
  windows: [],
  ...o,
});
export const ROOMS = [
  room('Library', 'shelf 66 93, shelf 124 93, clock 260 95, plant 160 103, armchair 66 138, armchair 384 134, plant 424 103, desk 352 202, globe 330 98', { windows: [205], trap: { x: 120, y: 186 } }),
  room('Music Room', 'piano 330 148, harp 122 102, lamp 176 97, sidetable 300 97, plant 424 103, armchair 402 200, sofa 112 200, candles 62 102', { windows: [240] }),
  room('Greenhouse', 'planter 128 106, planter 310 106, fountain 240 150, plant 60 104, plant 212 100, plant 424 106, sidetable 380 99, plant 100 196, armchair 384 200, planter 160 204', { windows: [110, 200, 290, 380], trap: { x: 390, y: 136 } }),
  room('Study', 'desk 122 142, shelf 68 93, clock 128 95, lamp 326 97, sidetable 370 98, plant 424 104, armchair 360 198, globe 178 192, sofa 98 206, candles 180 98', { windows: [300] }),
  room('Grand Hall', 'armor 196 98, armor 284 98, plant 60 104, plant 424 104, statue 124 146, statue 356 146, clock 110 95, sidetable 366 98, candles 140 200, candles 340 200, armchair 404 202, lamp 70 200'),
  room('Ballroom', 'candles 64 101, sofa 128 101, plant 190 100, plant 290 100, sofa 367 101, armor 420 101, armchair 72 202, lamp 420 200, statue 340 170, clock 316 95, gramophone 150 164', { windows: [85, 175] }),
  room('Trophy Room', 'case 68 98, case 128 98, armor 180 98, clock 238 95, lamp 356 97, armor 420 100, sofa 226 156, armchair 336 200, sidetable 178 202, candles 392 99', { north: 300, windows: [208], trap: { x: 84, y: 176 } }),
  room('Kitchen', 'stove 72 99, counter 160 99, counter 336 99, counter 240 164, crate 66 202, barrel 92 208, sidetable 420 104, plant 400 200, crate 350 208', { windows: [160] }),
  room('Dining Room', 'table 250 168, chair 200 138, chair 250 138, chair 300 138, armor 216 98, sidetable 258 98, clock 336 95, candles 392 100, plant 62 103, lamp 424 104, armchair 80 204', { north: 150, windows: [295], trap: { x: 404, y: 188 } }),
];
/** The front door, on the back wall of the Grand Hall. */
export const FRONT = { room: 4, x: 320, y: FLOOR.y0 };
export const atFront = (r, x, y) => r === FRONT.room && Math.abs(x - FRONT.x) < 24 && y < FRONT.y + 7;
const PASSAGE = { 0: 8, 8: 0, 2: 6, 6: 2 };
const mk = (r) => {
  const c = r % 3,
    w = (r / 3) | 0,
    out = [];
  if (w > 0) out.push({ to: r - 3, side: 'n', x: ROOMS[r].north, y: FLOOR.y0 });
  if (w < 2) out.push({ to: r + 3, side: 's', x: SOUTH_X, y: FLOOR.y1 });
  if (c > 0) out.push({ to: r - 1, side: 'w', x: FLOOR.x0, y: SIDE_Y });
  if (c < 2) out.push({ to: r + 1, side: 'e', x: FLOOR.x1, y: SIDE_Y });
  if (r in PASSAGE) out.push({ to: PASSAGE[r], side: 'trap', ...ROOMS[r].trap });
  return out;
};
const DOORS = ROOMS.map((_, r) => mk(r));
export const doorsOf = (r) => DOORS[r];
const BACK = { n: 's', s: 'n', e: 'w', w: 'e', trap: 'trap' };
/** The door whose mouth these feet are standing in, or null. */
export function doorAt(r, x, y) {
  for (const d of DOORS[r]) {
    const dx = Math.abs(x - d.x),
      dy = Math.abs(y - d.y);
    if (d.side === 'trap' ? dx < 18 && y > d.y - 16 && y < d.y + 8 : d.side === 'n' || d.side === 's' ? dx < 24 && dy < 5 : dy < 20 && dx < 5) return d;
  }
  return null;
}
export const OUT = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
/** The door you go through when pushing ax,ay from x,y. Running along a wall past a door doesn't count. */
export function through(r, x, y, ax, ay) {
  const d = doorAt(r, x, y);
  return d && (d.side === 'trap' || ax * OUT[d.side][0] + ay * OUT[d.side][1] > 0.3) ? d : null;
}
/** Walk like move(), but pushing at a wall just beside a door slides you into it. */
export function stride(r, x, y, dx, dy, extra) {
  for (const d of DOORS[r]) {
    if (d.side === 'trap') continue;
    const up = d.side === 'n' || d.side === 's',
      out = dx * OUT[d.side][0] + dy * OUT[d.side][1],
      side = up ? dx : dy,
      off = up ? d.x - x : d.y - y,
      deep = up ? Math.abs(d.y - y) : Math.abs(d.x - x);
    if (out <= 0 || deep > 26 || Math.abs(off) > 44 || Math.abs(side) > out || side * off < -0.3 * out * Math.abs(off)) continue;
    const pull = Math.sign(off) * Math.min(Math.abs(off), out * 0.9);
    if (Math.abs(pull) > Math.abs(side)) up ? (dx = pull) : (dy = pull);
  }
  return move(r, x, y, dx, dy, extra);
}
/** Where you stand after going through door d. */
export function arrive(d) {
  const b = DOORS[d.to].find((e) => e.side === BACK[d.side]);
  const [ox, oy] = { n: [0, 13], s: [0, -13], w: [15, 0], e: [-15, 0], trap: [b.x < W / 2 ? 24 : -24, 2] }[b.side];
  return { room: d.to, x: b.x + ox, y: b.y + oy, back: b };
}
const RX = 5,
  RY = 3; // half-size of a pair of feet
const hits = (i, x, y, rx = RX, ry = RY) => {
  const k = KINDS[i.k];
  return Math.abs(x - i.x) < k.w / 2 + rx && y > i.y - k.d - ry && y < i.y + ry;
};
/** Slide from x,y by dx,dy around furniture and walls. Anything you already overlap lets you walk out. */
export function move(r, x, y, dx, dy, extra = []) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2.5));
  const near = (extra.length ? ROOMS[r].items.concat(extra) : ROOMS[r].items).filter((i) => !hits(i, x, y));
  for (let s = 0; s < n; s++) {
    const nx = Math.min(FLOOR.x1, Math.max(FLOOR.x0, x + dx / n));
    if (!near.some((i) => hits(i, nx, y))) x = nx;
    const ny = Math.min(FLOOR.y1, Math.max(FLOOR.y0, y + dy / n));
    if (!near.some((i) => hits(i, x, ny))) y = ny;
  }
  return { x, y };
}
/** Nothing standing between two points on the floor. */
export function sees(r, x, y, tx, ty) {
  const n = Math.ceil(Math.hypot(tx - x, ty - y) / 3);
  for (let i = 1; i < n; i++) if (ROOMS[r].items.some((f) => hits(f, x + ((tx - x) * i) / n, y + ((ty - y) * i) / n, 0, 0))) return false;
  return true;
}
export const free = (r, x, y) => !ROOMS[r].items.some((i) => hits(i, x, y));
/** Floor points on foot from the doors, clear of door mouths and not hidden behind tall things. */
const cache = [];
export function spots(r) {
  if (cache[r]) return cache[r];
  const seen = new Set(),
    q = [],
    out = [],
    G = 6;
  const add = (x, y) => {
    const k = x + ',' + y;
    if (!seen.has(k) && x >= FLOOR.x0 && x <= FLOOR.x1 && y >= FLOOR.y0 && y <= FLOOR.y1 && free(r, x, y)) {
      seen.add(k);
      q.push([x, y]);
    }
  };
  const a = arrive({ to: r, side: BACK[DOORS[r][0].side] });
  add(Math.round(a.x / G) * G, Math.round(a.y / G) * G);
  while (q.length) {
    const [x, y] = q.pop();
    const door = DOORS[r].some((d) => Math.hypot(d.x - x, (d.y - y) * 1.4) < 38);
    const covered = ROOMS[r].items.some((i) => Math.abs(x - i.x) < KINDS[i.k].w / 2 + 7 && i.y > y - 4 && i.y - KINDS[i.k].h < y + 4);
    if (!door && !covered && x > 48 && x < 432 && y > 102 && y < 206) out.push({ x, y });
    add(x + G, y), add(x - G, y), add(x, y + G), add(x, y - G);
  }
  return (cache[r] = out);
}
/** Nearest place to x,y where a fake piece of furniture fits, or null. */
export function fit(r, k, x, y, people = []) {
  const { w, d } = KINDS[k];
  const ok = (px, py) =>
    px - w / 2 >= FLOOR.x0 - 4 &&
    px + w / 2 <= FLOOR.x1 + 4 &&
    py - d >= FLOOR.y0 - 8 &&
    py <= FLOOR.y1 &&
    !ROOMS[r].items.some((i) => Math.abs(px - i.x) < (w + KINDS[i.k].w) / 2 && py > i.y - KINDS[i.k].d && py - d < i.y) &&
    !(r === FRONT.room ? [...DOORS[r], FRONT] : DOORS[r]).some((e) => Math.abs(px - e.x) < w / 2 + 24 && Math.abs(py - d / 2 - e.y) < d / 2 + 18) &&
    !people.some((p) => hits({ k, x: px, y: py }, p.x, p.y));
  for (let rad = 0; rad <= 30; rad += 3)
    for (let a = 0; a < (rad ? 16 : 1); a++) {
      const px = x + Math.cos((a * Math.PI) / 8) * rad,
        py = y + 2 + Math.sin((a * Math.PI) / 8) * rad * C.depth;
      if (ok(px, py)) return { x: Math.round(px), y: Math.round(py) };
    }
  return null;
}
/** First step of the shortest way from room a to room b: the door to take. */
export function route(a, b) {
  const from = { [a]: null },
    q = [a];
  while (q.length) {
    const r = q.shift();
    if (r === b) break;
    for (const d of DOORS[r]) if (!(d.to in from)) (from[d.to] = { r, d }), q.push(d.to);
  }
  let r = b,
    d = null;
  while (from[r]) (d = from[r].d), (r = from[r].r);
  return d;
}
