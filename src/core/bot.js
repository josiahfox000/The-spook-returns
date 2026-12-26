// The CPU players, also used for tuning and tests. They only know what a phone would be shown.
import { FLOOR, doorsOf, move, spots, DISGUISES } from './map.js';
import { viewFor } from './view.js';
import { step, input, skipping } from './sim.js';
const G = 8,
  NX = Math.floor((FLOOR.x1 - FLOOR.x0) / G) + 1,
  NY = Math.floor((FLOOR.y1 - FLOOR.y0) / G) + 1;
const at = (i) => [FLOOR.x0 + (i % NX) * G, FLOOR.y0 + ((i / NX) | 0) * G];
const cell = (x, y) => Math.min(NX - 1, Math.max(0, Math.round((x - FLOOR.x0) / G))) + NX * Math.min(NY - 1, Math.max(0, Math.round((y - FLOOR.y0) / G)));
const links = [];
function graph(r) {
  if (links[r]) return links[r];
  const g = [];
  for (let i = 0; i < NX * NY; i++) {
    const [x, y] = at(i);
    g[i] = [];
    for (const [dx, dy] of [[G, 0], [-G, 0], [0, G], [0, -G]]) {
      const m = move(r, x, y, dx, dy);
      if (Math.abs(m.x - x - dx) + Math.abs(m.y - y - dy) < 0.1) g[i].push(cell(x + dx, y + dy));
    }
  }
  return (links[r] = g);
}
/** Direction to walk from x,y to reach tx,ty around the furniture. */
export function steer(r, x, y, tx, ty) {
  const g = graph(r),
    a = cell(x, y),
    b = cell(tx, ty);
  if (a === b) return [tx - x, ty - y];
  const next = new Int32Array(g.length).fill(-1),
    q = [b];
  next[b] = b;
  for (let h = 0; h < q.length && next[a] < 0; h++) for (const n of g[q[h]]) if (next[n] < 0) (next[n] = q[h]), q.push(n);
  if (next[a] < 0) return [tx - x, ty - y];
  let c = next[a];
  if (next[c] >= 0 && c !== b) c = next[c];
  const [px, py] = at(c);
  return [px - x, (py - y) / 0.72];
}
export function botInput(s, id, mem, rnd = Math.random) {
  const v = viewFor(s, id),
    p = s.p[id];
  mem.a ??= p.ca;
  mem.b ??= p.cb;
  mem.k ??= 0;
  let d = [0, 0];
  if (v?.me) {
    const [room, x, y] = v.me;
    if (mem.room !== room) (mem.room = room), (mem.goal = null), (mem.stay = rnd() * (v.role === 'mon' ? 0.4 : 5)), (mem.since = s.clock);
    const doors = doorsOf(room),
      far = (m) => [...doors].sort((a, b) => Math.hypot(b.x - m[0], b.y - m[1]) - Math.hypot(b.x - x, b.y - y) - (Math.hypot(a.x - m[0], a.y - m[1]) - Math.hypot(a.x - x, a.y - y)))[0];
    if (v.role === 'mon') {
      const near = v.who.filter((w) => !w[6]).sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y))[0];
      if (v.hid) {
        if (near && Math.hypot(near[1] - x, near[2] - y) < 34 && s.clock - (mem.hidAt || 0) > 1.5) (mem.b++, (mem.hidAt = 1e9));
      } else if (near) mem.goal = [near[1], near[2]];
      else {
        if (v.sniff?.length) mem.goal = (([a, b]) => [a, b])(v.sniff.reduce((m, t) => (t[3] < m[3] ? t : m)));
        else if (!mem.goal) {
          if (v.ph === 'hunt' && v.cd?.[0] === 0 && rnd() < 0.5) mem.a++;
          if (v.ph === 'hunt' && v.cd?.[1] === 0 && rnd() < 0.12) (mem.b++, (mem.k = Math.floor(rnd() * DISGUISES.length)), (mem.hidAt = s.clock));
          const e = doors[Math.floor(rnd() * doors.length)];
          mem.goal = [e.x, e.y];
        }
      }
    } else if (v.role === 'live') {
      const m = v.mon;
      if (m && !m[4]) {
        mem.seen ??= s.clock;
        if (s.clock - mem.seen > 0.35) (mem.goal = ((e) => [e.x, e.y])(mem.run && s.clock - mem.runAt < 1 ? mem.run : ((mem.runAt = s.clock), (mem.run = far(m))))), (mem.stay = 0);
      } else mem.seen = null;
      if (!m && v.bt.length && v.bat < 0.6) mem.goal = v.bt[0];
      else if (!m && s.clock - mem.since > mem.stay && !mem.goal) {
        const e = doors[Math.floor(rnd() * doors.length)];
        mem.goal = [e.x, e.y];
      } else if (!mem.goal && s.clock - mem.since < 1.5) mem.goal = ((q) => [q.x, q.y])(spots(room)[Math.floor(rnd() * spots(room).length)]);
      if (mem.goal && !m && Math.hypot(mem.goal[0] - x, mem.goal[1] - y) < 5) mem.goal = null;
    } else {
      if (!mem.goal || rnd() < 0.01) mem.goal = [rnd() * 560 - 40, 60 + rnd() * 190];
      d = [mem.goal[0] - x, mem.goal[1] - y];
      if (v.cd?.[0] === 0 && rnd() < 0.01) rnd() < 0.5 ? mem.a++ : mem.b++;
    }
    if (mem.goal && v.role !== 'ghost') {
      if (Math.hypot(mem.goal[0] - x, mem.goal[1] - y) < 3 && v.role === 'mon') mem.goal = null;
      else d = steer(room, x, y, ...mem.goal);
    }
  }
  const l = Math.hypot(...d) || 1;
  return [(mem.seq = Math.max(mem.seq || 0, p.seq) + 1), (d[0] / l).toFixed(2), (d[1] / l).toFixed(2), mem.a, mem.b, mem.k].join('|');
}
/** Move the whole game on by dt, CPUs included. `brain` is a plain object the referee keeps; a new referee can start with an empty one. */
export function advance(s, brain, dt) {
  const one = (d) => {
    brain.n = (brain.n || 0) + 1;
    if (brain.n % 4 === 0) for (const id of s.seats) if (s.p[id].cpu) input(s, id, botInput(s, id, (brain[id] ??= {})));
    step(s, d);
  };
  for (; dt > 0; dt -= 0.034) one(Math.min(dt, 0.034));
  for (let i = 0; i < 120 && skipping(s); i++) one(0.033);
}
