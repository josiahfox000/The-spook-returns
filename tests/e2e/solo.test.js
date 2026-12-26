// One phone and two CPUs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, SHOT } from './helpers.js';
test('one person plays a whole game against CPUs', { timeout: 100000 }, async () => {
  const L = await lab();
  try {
    const p = await L.phone('p', 'net=local&hunt=12&headStart=2&reveal=1&score=1.5', { w: 390, h: 844 });
    await enter(p, 'Solo');
    assert.ok(await p.isDisabled('#start'));
    for (let i = 0; i < 3; i++) await p.click('#cpu');
    await p.click('#people button >> nth=0');
    await p.waitForFunction(() => __spook.room.seats.length === 3);
    await p.screenshot({ path: SHOT + 'solo-lobby.png' });
    await p.click('#start');
    await p.waitForFunction(() => __spook.ph === 'hunt', null, { timeout: 10000 });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: SHOT + 'solo-hunt.png' });
    await p.waitForFunction(() => __spook.ph === 'over', null, { timeout: 70000 });
    assert.equal(await p.evaluate(() => __spook.room.rounds), 3);
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
