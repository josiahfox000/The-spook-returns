// A real page walks room to room through a door with sloppy aim and a slow connection to the referee.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, state } from './helpers.js';
test('doorways: quick, and no bouncing back', { timeout: 60000 }, async () => {
  const L = await lab(), Q = 'net=local&hunt=60&headStart=30&reveal=1';
  try {
    const a = await L.phone('a', Q + '&fps=10');
    await enter(a, 'A');
    const code = (await state(a)).code, P = [];
    for (const n of ['B', 'C']) { const p = await L.phone(n, `${Q}&r=${code}`); await enter(p, n, code); P.push(p); }
    await a.click('#start');
    for (const p of P) await p.waitForFunction(() => __spook.ph === 'head' && __spook.P.debug.me, null, { timeout: 15000 });
    const p = (await state(P[0])).v.role === 'live' ? P[0] : P[1];
    await p.bringToFront();
    // 150 ms late in each direction
    const trip = await p.evaluate(async () => {
      const { P, S } = __spook, late = P.onView, inp = S.input;
      P.onView = (v) => setTimeout(() => late(v), 150);
      S.input = (x) => setTimeout(() => inp(x), 150);
      const key = (t, k) => dispatchEvent(new KeyboardEvent(t, { key: k })), out = [], rooms = [P.debug.me.room];
      const watch = setInterval(() => rooms.at(-1) !== P.debug.me.room && rooms.push(P.debug.me.room), 10);
      const hold = async (k, done, ms = 6000) => {
        const t = performance.now(); key('keydown', k);
        while (!done() && performance.now() - t < ms) await new Promise((r) => setTimeout(r, 10));
        key('keyup', k); out.push([k, Math.round(performance.now() - t)]);
      };
      const m = () => P.debug.me;
      await hold(m().y > 178 ? 'w' : 's', () => Math.abs(m().y - 178) < 3); // well below the middle of the side doors
      await hold('a', () => m().room === 3);
      await new Promise((r) => setTimeout(r, 1200));
      clearInterval(watch);
      return { out, rooms, ref: P.debug.v.me[0] };
    });
    console.log(JSON.stringify(trip));
    assert.deepEqual(trip.rooms, [4, 3], 'one clean cut');
    assert.equal(trip.ref, 3, 'the referee agrees');
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
