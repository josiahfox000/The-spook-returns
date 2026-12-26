// A TV joins with the code and watches a whole CPU game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, state, SHOT } from './helpers.js';
test('watch on a TV', { timeout: 90000 }, async () => {
  const L = await lab();
  try {
    const p = await L.phone('p', 'net=local&headStart=3&reveal=1.5&score=4&hunt=14');
    await enter(p, 'Solo');
    for (let i = 0; i < 6; i++) await p.click('#cpu');
    const code = (await state(p)).code, t = await L.phone('tv', 'net=local', { w: 1920, h: 1080 });
    await t.click('#tvgo'); await t.screenshot({ path: SHOT + 'tv-home.png' });
    assert.ok(!(await t.isVisible('#name')) && !(await t.isVisible('#new')));
    await t.fill('#code', code); await t.click('#join');
    await t.waitForFunction(() => document.querySelectorAll('#tvpeople li').length === 7, null, { timeout: 10000 });
    assert.equal(await t.textContent('#tvcode'), code); assert.match(await t.evaluate(() => location.search), new RegExp('tv=' + code));
    await t.screenshot({ path: SHOT + 'tv-lobby.png' });
    await p.click('#start');
    await t.waitForFunction(() => __spook.ph === 'hunt', null, { timeout: 15000 });
    await p.evaluate(() => { const g = __spook.S.game; g.lamps[0].p = 0.999; g.lamps[0].room = 0; Object.assign(g.p[g.seats.find((i) => i !== g.mon)], { room: 0, x: g.lamps[0].x - 30, y: g.lamps[0].y, d: 0, lit: true, h: [] }); });
    await t.waitForTimeout(2500);
    await t.screenshot({ path: SHOT + 'tv-hunt.png' });
    const same = await p.evaluate(() => { const g = __spook.S.game; return g.seats.indexOf(g.mon); });
    assert.ok(!(await t.evaluate(() => __spook.V.debug.v.w.map((w) => w[0]))).includes(same), 'the Spook is not on the TV');
    await t.waitForFunction(() => __spook.ph === 'score', null, { timeout: 30000 });
    await t.waitForTimeout(400); await t.screenshot({ path: SHOT + 'tv-score.png' });
    assert.equal(await p.evaluate(() => __spook.room.seats.length), 7);
    // a reload goes straight back to watching
    await t.goto(L.base + `?net=local&tv=${code}`);
    await t.waitForFunction(() => __spook.V?.debug.v?.w, null, { timeout: 15000 });
    await t.evaluate(() => document.querySelector('#tvlobby .leave').click());
    assert.ok(await t.isVisible('#home')); assert.ok(!(await t.evaluate(() => location.search)).includes('tv='));
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
