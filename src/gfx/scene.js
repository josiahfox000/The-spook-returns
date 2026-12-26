// Turns "what this phone sees" into sprites and lights.
import { BAND } from '../core/config.js';
import { ROOMS, KINDS, FRONT, doorsOf } from '../core/map.js';
const FLAMES = { candles: [[-9, 52], [0, 50], [9, 52]], table: [[-9, 50], [0, 49], [9, 50]], desk: [[39, 42]] };
const block = (i) => [i.x - KINDS[i.k].w / 2 + 1, i.y - KINDS[i.k].d + 0.5, i.x + KINDS[i.k].w / 2 - 1, i.y - 1];
const face = (d) => (Math.sin(d) < -0.75 ? 'b' : Math.sin(d) > 0.75 ? 'f' : 's');
export const hand = (p) => {
  const c = Math.cos(p.d), s = Math.sin(p.d);
  return [p.x + c * 14, p.y + s * 5];
};
/** Lightning: the same on every phone because it comes from the referee's clock. Returns 0..1, one soft flash at a time. */
export function lightning(c) {
  const k = Math.floor(c / 19),
    at = 4 + ((k * 7.3) % 11),
    t = c - k * 19 - at;
  return t > 0 && t < 0.7 ? Math.min(1, t / 0.06) * (1 - t / 0.7) : 0;
}
/** v: {room, role, me:{x,y,d,mv,ch,lit}, who:[{x,y,d,mv,lit,ghost,ch}], mon:{x,y,d,mv,stun}, fake:[k,x,y], pop, bt, flick, sniff, c, hid} */
export function build(v, t) {
  const R = ROOMS[v.room],
    sp = [],
    over = [],
    glows = [],
    beams = [],
    blocks = R.items.map(block),
    dim = v.flick ? 0.06 + 0.1 * (Math.sin(t * 9) > 0) : 1,
    zap = lightning(v.c || 0),
    walk = (p) => (p.mv ? [1, 0, 2, 0][Math.floor(t * 7 + p.x * 0) % 4] : 0);
  for (const x of R.windows) sp.push({ n: zap > 0.35 ? 'glass_flash' : 'glass', x, y: 64, g: 86, glow: 1, a: zap > 0.35 ? 0.6 + zap * 0.4 : v.role === 'mon' ? 1 : 0.85 });
  if (v.room === FRONT.room) {
    sp.push({ n: v.open ? 'door_open' : 'door_shut', x: FRONT.x, y: 86, g: 86, ...(v.open && { glow: 1 }) });
    if (v.open) glows.push([FRONT.x, 104, 20, 120, 0.72, 0.88, 1, 1.5]);
  }
  for (const [x, y, p] of v.lt || []) {
    sp.push({ n: p >= 1 ? 'lantern_on' : 'lantern_off', x, y, ...(p >= 1 && { glow: 1 }) });
    if (p >= 1) glows.push([x, y, 14, 230, 1, 0.72, 0.38, 1.9 + 0.08 * Math.sin(t * 7 + x)]);
    else if (p > 0) {
      sp.push({ n: 'flame' + (Math.floor(t * 9) % 3), x, y: y - 6, g: y + 0.1, glow: 1 });
      glows.push([x, y, 14, 20 + 50 * p, 1, 0.7, 0.35, 0.4 + 0.7 * p]);
    }
  }
  const solid = [...R.items];
  if (v.fake) {
    const f = { k: v.fake[0], x: v.fake[1], y: v.fake[2], fake: 1 };
    solid.push(f);
    blocks.push(block(f));
  }
  for (const i of solid) {
    const shake = i.fake && v.pop ? Math.sin(t * 70) * 2 : 0;
    sp.push({ n: i.k, x: i.x + shake, y: i.y });
    if (i.k === 'gramophone' && !v.band) for (const o of [0, 0.5]) {
      const u = (t * 0.45 + o) % 1; // notes drifting out of the horn
      sp.push({ n: 'note', x: i.x - 14 - u * 12 + Math.sin(u * 9 + o * 6) * 3, y: i.y - 40 - u * 26, g: i.y + 0.1, glow: 1 });
    }
    (FLAMES[i.k] || []).forEach(([dx, dy], j) => {
      if (!v.flick) sp.push({ n: 'flame' + (Math.floor(t * 8 + j * 1.7 + i.x) % 3), x: i.x + dx, y: i.y - dy, g: i.y + 0.1, glow: 1 });
    });
    if (FLAMES[i.k]) glows.push([i.x, i.y, 44, i.k === 'desk' ? 84 : 96, 1, 0.62, 0.3, (1 + 0.07 * Math.sin(t * 11 + i.x)) * dim]);
  }
  for (const [x, y] of v.bt || []) {
    sp.push({ n: 'battery', x, y });
    glows.push([x, y, 2, 20, 0.7, 1, 0.6, 1.2 + 0.3 * Math.sin(t * 3)]);
  }
  for (const d of doorsOf(v.room)) {
    const y = d.side === 's' ? 214 : d.side === 'n' ? 92 : d.y;
    glows.push([d.x, y, 0, d.side === 'trap' ? 26 : 34, 0.7, 0.72, 1, 0.55]);
  }
  const people = [...(v.who || [])];
  if (v.me && v.role !== 'mon') people.push({ ...v.me, me: 1, ghost: v.role === 'ghost' });
  for (const p of people) {
    const f = face(p.d),
      s = { n: `${p.ch}_${f}${p.ghost ? 0 : walk(p)}`, x: p.x, y: p.y, flip: f === 's' && Math.cos(p.d) < 0 };
    if (p.ghost) {
      over.push({ ...s, y: p.y - 6 + Math.sin(t * 2.4 + p.x * 0.05) * 3, a: p.me ? 0.62 : 0.42, ghost: 1 });
      glows.push([p.x, p.y, 20, 46, 0.4, 0.8, 0.9, 0.35]);
      continue;
    }
    sp.push(s);
    if (p.lit) {
      const [hx, hy] = hand(p);
      beams.push([hx, hy, p.d, dim * (p.low ? 0.72 + 0.28 * (Math.sin(t * 13) > -0.6) : 1)]);
      glows.push([p.x + Math.cos(p.d) * 6, p.y + 2, 18, 46, 1, 0.86, 0.66, 1.15 * dim]);
    }
    if (p.me) glows.push([p.x, p.y, 16, 40, 0.62, 0.74, 1, p.lit ? 0.35 : 0.62]);
  }
  const m = v.role === 'mon' ? (v.fake ? null : { ...v.me, stun: v.stun }) : v.mon;
  if (m) {
    const b = Math.sin(m.d) < -0.75,
      right = !b && Math.cos(m.d) > 0,
      x = m.x + (m.stun ? Math.sin(t * 30) * 0.8 : 0);
    sp.push({ n: `spook_${b ? 'b' : 's'}${walk(m)}`, x, y: m.y, flip: right });
    if (!b) sp.push({ n: 'eyes', x, y: m.y + 2, g: m.y + 0.1, glow: 1, flip: right });
    glows.push([m.x, m.y + 3, 55, 60, 0.7, 0.55, 0.95, v.role === 'mon' ? 0.5 : 0.4]);
  }
  for (const b of v.band || []) {
    const f = face(b.d),
      flip = f === 's' && Math.cos(b.d) < 0,
      beat = Math.abs(Math.sin(t * 5.9 + b.k)), // bobbing along, even standing still
      y = b.y - (b.mv ? 0 : beat * 2),
      // legs and arms flying; standing still, they stand there and convulse
      fr = b.mv ? [1, 0, 2, 0][Math.floor(t * 13 + b.k) % 4] : Math.sin(t * 2.3 + b.k * 2.1) > 0.2 ? 1 + (Math.floor(t * 14 + b.k) % 2) : 0,
      L = BAND[b.k].light;
    sp.push({ n: `${BAND[b.k].id}_${f}${fr}`, x: b.x + (b.stun ? Math.sin(t * 30) : 0), y, g: b.y, flip });
    if (f !== 'b') sp.push({ n: `bandeyes_${f}${fr}`, x: b.x, y, g: b.y + 0.1, glow: 1, flip });
    glows.push([b.x, b.y + 3, 30, 105, ...L, 0.75 + 0.55 * beat]);
  }
  for (const [x, y, d, age] of v.sniff || []) glows.push([x, y, 0, 15, 1, 0.25, 0.2, 1.6 * (1 - age / 18)]);
  sp.sort((a, b) => (a.g ?? a.y) - (b.g ?? b.y));
  const cold = v.role === 'mon' ? [0.36, 0.37, 0.56] : v.role === 'ghost' ? [0.2, 0.3, 0.33] : [0.085, 0.1, 0.155];
  // nearest footprints matter most when there are more lights than the shader takes
  if (glows.length > 14 && v.me) glows.sort((a, b) => Math.hypot(a[0] - v.me.x, a[1] - v.me.y) - Math.hypot(b[0] - v.me.x, b[1] - v.me.y));
  return { room: v.room, sprites: sp, over, glows, beams, blocks, amb: cold.map((q) => q + zap * 0.12), moons: R.windows, moon: [0.24, 0.34, 0.52].map((q) => q * (0.8 + zap * 2.2)) };
}
