// Real Firebase code against the emulators with the published rules. Run with: npm run test:fb
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, state, SHOT } from '../e2e/helpers.js';
const Q = 'emu=1&hunt=60&headStart=2&reveal=1.5&score=3&fps=8';
const noRtc = () => { delete window.RTCPeerConnection; };
const views = (p) => p.evaluate(() => __spook.P.debug.v?.c);
test('four separate phones over Firebase: direct links, one without, and a handoff', { timeout: 100000 }, async () => {
  const L = await lab();
  try {
    const a = await L.phone('a', Q, { own: true });
    await enter(a, 'Josiah');
    const code = (await state(a)).code;
    const rest = await Promise.all([['b'], ['c', noRtc], ['d']].map(async ([n, init]) => { const p = await L.phone(n, `${Q}&r=${code}`, { own: true, init }); await enter(p, 'Pal ' + n, code); return p; }));
    const [b, c, d] = rest, P = [a, ...rest];
    await a.waitForFunction(() => __spook.room.seats.length === 4);
    const tv = await L.phone('tv', `${Q}&tv=${code}`, { own: true, w: 1280, h: 720 });
    await c.click('#chars button:not(:disabled) >> nth=-1');
    await a.click('#start');
    for (const p of P) await p.waitForFunction(() => __spook.ph === 'hunt', null, { timeout: 15000 });
    await a.waitForTimeout(2500);
    const t0 = await Promise.all([b, c, d].map(views));
    await a.waitForTimeout(1500);
    const t1 = await Promise.all([b, c, d].map(views));
    assert.equal(await tv.evaluate(() => __spook.V.debug.v.w.length), 3, 'the TV sees everybody but the Spook'); assert.equal(await a.evaluate(() => __spook.room.seats.length), 4);
    t1.forEach((t, i) => assert.ok(t - t0[i] > 1, 'views keep flowing to ' + 'bcd'[i]));
    assert.deepEqual(await Promise.all([b, c, d].map((p) => p.evaluate(() => __spook.S.direct))), [true, false, true], 'who has a direct link');
    // the phone with no direct link can still walk
    const who = (await state(c)).v;
    const x0 = who.me[1];
    {
      await c.evaluate((k) => dispatchEvent(new KeyboardEvent('keydown', { key: k })), x0 > 240 ? 'a' : 'd');
      await c.waitForTimeout(1200);
      const after = (await state(c)).v;
      assert.ok(Math.abs(after.me[1] - x0) > 15 || after.me[0] !== who.me[0] || after.role === 'ghost', 'it moved for the referee too');
    }
    await b.screenshot({ path: SHOT + 'fb.png' });
    const before = await state(b);
    await a.context().close();
    for (const p of rest) await p.waitForFunction(() => __spook.S.n === 2 && __spook.P.debug.v.c > 0 && !__spook.P.debug.v.pause, null, { timeout: 20000 });
    const k = await tv.waitForFunction(() => __spook.S.n === 2 && __spook.V.debug.v.c, null, { timeout: 15000 }).then((h) => h.jsonValue()); await tv.waitForFunction((k) => __spook.V.debug.v.c > k + 0.5, k, { timeout: 10000 });
    const now = await Promise.all(rest.map(state));
    assert.equal(now.filter((s) => s.ref).length, 1);
    assert.equal(now[0].mon, before.mon);
    assert.ok(now.every((s) => s.clock >= before.clock - 1));
    const e = await L.phone('e', `${Q}&r=${code}`, { own: true });
    await e.fill('#name', 'Late'); await e.click('#join');
    await e.waitForFunction(() => __spook.S?.n === 2 && __spook.P.debug.v?.role === 'ghost', null, { timeout: 15000 });
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
