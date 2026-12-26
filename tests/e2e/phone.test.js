// Small things on a phone: a taken name keeps the code, help gets out of the way, a scare is silent, and leaving clears the "offline" bar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, state } from './helpers.js';
test('joining, help, the scare and leaving', { timeout: 60000 }, async () => {
  const L = await lab(), Q = 'net=local&headStart=1&reveal=1&score=9', size = { w: 360, h: 640 };
  try {
    const h = await L.phone('host', Q, size);
    await enter(h, 'Dad');
    const code = (await state(h)).code, g = await L.phone('guest', `${Q}&r=${code}`, size);
    await g.fill('#name', 'Dad'); await g.click('#join');
    await g.waitForFunction(() => /already has that name/.test(document.querySelector('#toast').textContent));
    assert.equal(await g.inputValue('#code'), code, 'only the name needs typing again');
    await g.waitForFunction(() => !document.body.classList.contains('busy'));
    await enter(g, 'Kid', code);
    await h.click('#cpu');
    await h.waitForFunction(() => __spook.room.seats.length === 3);
    assert.ok(await h.evaluate(() => [...document.querySelectorAll('#people b')].every((b) => b.scrollWidth <= b.clientWidth)), 'names fit on a small phone');
    await g.click('#lobby .how');
    await h.click('#start');
    await g.waitForFunction(() => __spook.ph === 'reveal');
    assert.equal(await g.evaluate(() => document.querySelector('#help').open), false, 'help is not in front of the game');
    // the Spook catches the host right beside the gramophone
    await h.evaluate(() => { const g = __spook.S.game; if (g.mon === __spook.S.me) g.mon = g.seats[1]; });
    await h.waitForFunction(() => __spook.ph === 'hunt');
    await h.evaluate(() => { const g = __spook.S.game, me = __spook.S.me; g.stun = 0; Object.assign(g.p[me], { alive: true, room: 5, x: 200, y: 180, safe: 0, h: [] }); Object.assign(g.p[g.mon], { room: 5, x: 204, y: 180 }); });
    await h.waitForFunction(() => document.querySelector('#scare').className === 'hard');
    await h.waitForTimeout(400);
    assert.equal(await h.evaluate(() => __spook.gram.playing), false, 'no music over the shriek');
    await g.evaluate(() => { document.querySelector('#net').hidden = false; document.querySelector('.leave').click(); });
    assert.equal(await g.evaluate(() => document.querySelector('#net').hidden), true);
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
