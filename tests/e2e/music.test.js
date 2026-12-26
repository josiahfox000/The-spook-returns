// The gramophone: finds the right record, plays it louder up close, stops with the round, and has a tune of its own if Apple can't be reached.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, SHOT } from './helpers.js';
const gram = (p) => p.evaluate(() => __spook.gram);
for (const online of [true, false]) test(online ? 'real record' : 'no Apple: plays ours', { timeout: 60000 }, async () => {
  const L = await lab();
  try {
    const p = await L.phone('p', 'net=local&hunt=60&headStart=25&reveal=1');
    if (!online) await p.context().unrouteAll(), await p.context().route('https://itunes.apple.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: `${new URL(r.request().url()).searchParams.get('callback')}({"results":[]})` }));
    await enter(p, 'Solo');
    await p.click('#cpu'); await p.click('#cpu');
    await p.waitForTimeout(800);
    await p.click('#start');
    await p.waitForFunction(() => __spook.ph === 'head' && __spook.P.debug.me, null, { timeout: 10000 });
    await p.waitForTimeout(1500);
    const far = await gram(p);
    assert.equal(far.playing, true); assert.equal(far.real, online); assert.ok(far.seconds > 15, 'the full song, not another artist or remix');
    if ((await p.evaluate(() => __spook.P.debug.v.role)) === 'live') {
      await p.evaluate(async () => {
        const key = (t, k) => dispatchEvent(new KeyboardEvent(t, { key: k })), m = () => __spook.P.debug.me, go = async (k, f) => { key('keydown', k); for (let i = 0; i < 700 && !f(); i++) await new Promise((r) => setTimeout(r, 10)); key('keyup', k); };
        await go(m().y > 170 ? 'w' : 's', () => Math.abs(m().y - 172) < 3);
        await go('d', () => m().room === 5);
        await go('d', () => m().x > 95);
      });
      await p.waitForTimeout(900);
      const near = await gram(p);
      assert.ok(near.vol > far.vol * 2, `${near.vol} vs ${far.vol}`);
      await p.screenshot({ path: SHOT + 'gramophone.png' });
      console.log('volume next door', far.vol.toFixed(2), 'beside it', near.vol.toFixed(2));
    }
    await p.evaluate(() => __spook.P.show(false));
    assert.equal((await gram(p)).playing, false);
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
