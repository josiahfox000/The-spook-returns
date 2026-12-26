import { test } from 'node:test';
import assert from 'node:assert/strict';
import { steer, exit } from '../../src/core/nav.js';
import { ROOMS, FLOOR, doorsOf, doorAt, spots, move, free, arrive } from '../../src/core/map.js';
import { C } from '../../src/core/config.js';
import { newGame, join, addCpu, setMode, start, step as tick, input, checkpoint, resume } from '../../src/core/sim.js';
import { bandThink, botInput, advance } from '../../src/core/bot.js';
const step = C.playerSpeed * 4 / 30; // a CPU thinks this often
/** Seconds to get there, or null if it never does. */
function walk(r, x, y, aim, there) {
  for (let n = 0; n < 300; n++) {
    if (there(x, y)) return (n * 4) / 30;
    const d = aim(x, y);
    if (!d) return null;
    const l = Math.hypot(...d) || 1;
    for (let k = 0; k < 4; k++) ({ x, y } = { x, y, ...move(r, x, y, ((d[0] / l) * step) / 4, ((d[1] / l) * step * C.depth) / 4) });
  }
  return null;
}
test('from anywhere, a CPU reaches any battery and any door', () => {
  let seed = 3; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, bad = []; let n = 0;
  const go = (r, x, y, t) => { n++; if (walk(r, x, y, (a, b) => steer(r, a, b, t.x, t.y), (a, b) => Math.abs(a - t.x) < 12 && Math.abs(b - t.y) < 8) === null) bad.push([r, x, y, t.x, t.y].map(Math.round).join()); };
  go(3, 382.1, 178.4, { x: 390, y: 204 }); go(6, 268.5, 142.5, { x: 180, y: 126 }); // both froze a real game
  for (let r = 0; r < ROOMS.length; r++) for (let i = 0; i < 260; i++) {
    const x = 34 + rnd() * 412, y = 94 + rnd() * 119; if (!free(r, x, y)) continue;
    const S = spots(r); go(r, x, y, S[Math.floor(rnd() * S.length)]);
    for (const d of doorsOf(r)) { n++; if (walk(r, x, y, (a, b) => exit(r, a, b, d), (a, b) => (d.side === 'trap' ? Math.hypot(a - d.x, b - d.y) < 14 : doorAt(r, a, b) === d)) === null) bad.push(`${r}${d.side} ${x.toFixed(1)},${y.toFixed(1)}`); }
  }
  assert.ok(n > 5000); assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${n}`);
});
/** A round with one person, h, and one CPU hunter: a band member, or a CPU Spook. */
function duel(mode) {
  const s = newGame('DUEL', 'h', 3); join(s, 'h', { name: 'H' });
  if (mode) setMode(s, 'h', 'ajr'); else addCpu(s, 'h'), addCpu(s, 'h');
  start(s, 'h');
  if (mode) s.band.length = 1; else (s.mon = 'cpu1'), (s.p.cpu2.alive = false);
  s.ph = 'hunt'; s.p.h.alive = true;
  return JSON.stringify(s);
}
test('nowhere to stand is out of reach of a CPU hunter', () => {
  let seed = 7, n = 0; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, never = [];
  for (const mode of ['ajr', '']) {
    const base = duel(mode);
    const go = (r, x, y, push) => {
      n++;
      for (const d of doorsOf(r)) {
        const s = JSON.parse(base), b = mode ? s.band[0] : s.p.cpu1, m = {}, a = arrive(doorsOf(d.to).find((e) => e.to === r && (e.side === 'trap') === (d.side === 'trap')));
        Object.assign(s.p.h, { room: r, x, y, in: push || null }); Object.assign(b, { room: r, x: a.x, y: a.y, noBack: { room: r, side: d.side, until: s.clock + C.doorNoReturn } });
        for (let t = 0; t < 450 && b.room === r && s.p.h.alive; t++) { if (t % 4 === 0) mode ? bandThink(s, 0, m, rnd) : input(s, 'cpu1', botInput(s, 'cpu1', m, rnd)); s.idle = 0; tick(s, 1 / 30); }
        if (!s.p.h.alive) return;
      }
      never.push([mode, ROOMS[r].name, x, y, push].join(' '));
    };
    go(3, 98, 211); // in front of the sofa, at the very front of the room
    for (const [r, x, y] of [[0, 120, 180], [0, 102, 186], [2, 390, 126], [6, 78, 174], [8, 420, 192]]) go(r, x, y); // on or beside a trapdoor
    for (const [r, x, y, ...push] of [[0, 354, 205, 0, -1], [3, 120, 145, 0, -1]]) go(r, x, y, push); // leaning on a desk
    for (let r = 0; r < ROOMS.length; r++) for (let x = FLOOR.x0; x <= FLOOR.x1; x += 24) for (let y = FLOOR.y0; y <= FLOOR.y1; y += 17) if (free(r, x, y)) go(r, x, y);
  }
  assert.ok(n > 1500, String(n)); assert.deepEqual(never, []);
});
test('a CPU Spook still jumps out at somebody after another phone takes over', () => {
  let s = JSON.parse(duel('')); const p = s.p.cpu1;
  Object.assign(p, { room: 1, x: 240, y: 170 }); Object.assign(s.p.h, { room: 1, x: 262, y: 172 });
  s.fake = { room: 1, k: 'plant', x: 240, y: 170 }; s.hideAt = s.clock;
  s = resume(checkpoint(s), 'h'); const brain = {};
  for (let t = 0; t < 5; t += 0.034) (s.p.h.on = true), advance(s, brain, 0.034);
  assert.equal(s.fake, null);
});
