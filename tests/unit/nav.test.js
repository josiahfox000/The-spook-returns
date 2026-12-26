import { test } from 'node:test';
import assert from 'node:assert/strict';
import { steer, exit } from '../../src/core/nav.js';
import { ROOMS, doorsOf, doorAt, spots, move, free } from '../../src/core/map.js';
import { C } from '../../src/core/config.js';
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
