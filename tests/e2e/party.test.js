// Eight phones play a whole (shortened) game in real browser pages. The referee's phone dies in round one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, state, SHOT } from './helpers.js';
const N = 8;
test('eight phones, one of them dies while refereeing', { timeout: 170000 }, async () => {
  const L = await lab(), Q = 'net=local&hunt=9&headStart=2&reveal=1.5&score=2.5&fps=5';
  try {
    const P = [await L.phone('p0', Q)];
    await enter(P[0], 'Josiah');
    const code = (await state(P[0])).code;
    for (let i = 1; i < N; i++) P.push(await L.phone('p' + i, `${Q}&r=${code}`));
    for (let i = 1; i < N; i++) await enter(P[i], 'Pal ' + i, code);
    await P[0].waitForFunction((n) => __spook.room.seats.length === n, N);
    await P[7].screenshot({ path: SHOT + 'lobby8.png' });
    // everybody runs around on their own
    for (const p of P) await p.evaluate(() => {
      const K = ['w', 'a', 's', 'd'];
      let k = 'w';
      setInterval(() => { dispatchEvent(new KeyboardEvent('keyup', { key: k })); k = K[Math.floor(Math.random() * 4)]; dispatchEvent(new KeyboardEvent('keydown', { key: k })); if (Math.random() < 0.15) dispatchEvent(new KeyboardEvent('keydown', { key: 'j' })); }, 500);
    });
    await P[0].click('#start');
    for (const p of P) await p.waitForFunction(() => __spook.ph === 'hunt', null, { timeout: 15000 });
    const views = await Promise.all(P.map(state));
    assert.equal(views.filter((s) => s.v.role === 'mon').length, 1);
    assert.equal(views.filter((s) => s.ref).length, 1);
    await P[0].close();
    const R = P.slice(1);
    await R[0].waitForFunction(() => __spook.S.n === 2, null, { timeout: 15000 });
    for (const p of R) await p.waitForFunction(() => __spook.S.n === 2 && !__spook.P.debug.v.pause, null, { timeout: 15000 });
    const after = await Promise.all(R.map(state));
    assert.equal(after.filter((s) => s.ref).length, 1);
    assert.equal(new Set(after.map((s) => s.round)).size, 1);
    await R[3].waitForFunction(() => __spook.ph === 'score', null, { timeout: 30000 });
    await R[3].waitForTimeout(600);
    await R[3].screenshot({ path: SHOT + 'score.png' });
    for (const p of R) await p.waitForFunction(() => __spook.ph === 'over', null, { timeout: 130000 });
    await R[1].waitForTimeout(500);
    await R[1].screenshot({ path: SHOT + 'over.png' });
    const heads = await Promise.all(R.map((p) => p.textContent('#shead')));
    assert.equal(new Set(heads).size, 1, 'everybody sees the same winner');
    await R[2].click('#again');
    await R[4].waitForFunction(() => __spook.ph === 'lobby', null, { timeout: 5000 });
    assert.ok(await R[4].isVisible('#lobby'));
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
