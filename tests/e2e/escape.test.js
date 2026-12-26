// A person lights the last lantern with their thumbs, sees the front door open, and walks out of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, SHOT } from './helpers.js';
const text = (p, s) => p.textContent(s);
test('light a lantern, open the front door, get out', { timeout: 60000 }, async () => {
  const L = await lab();
  try {
    const p = await L.phone('p', 'net=local&headStart=2&reveal=2.5&score=6');
    await enter(p, 'Solo');
    await p.click('#cpu'); await p.click('#cpu');
    await p.click('#start');
    // make a CPU the Spook if it's my turn
    await p.waitForFunction(() => __spook.S.game?.ph === 'reveal');
    await p.evaluate(() => { const g = __spook.S.game, me = __spook.S.me; if (g.mon === me) { const o = g.seats.find((i) => i !== me); g.order = g.order.map((i) => (i === o ? me : i)); g.mon = o; g.p[me].lit = true; } });
    await p.waitForTimeout(700);
    await p.screenshot({ path: SHOT + 'escape-card.png' });
    await p.waitForFunction(() => __spook.ph === 'hunt', null, { timeout: 10000 });
    const set = (room, x, y, lamp) => p.evaluate(([room, x, y, lamp]) => {
      const g = __spook.S.game, me = __spook.S.me;
      g.stun = g.clock + 99; Object.assign(g.p[g.mon], { room: 6, x: 100, y: 150 });
      for (const i of g.seats) if (i !== g.mon) Object.assign(g.p[i], i === me ? { room, x, y, h: [], bat: 1, lit: true } : { room: 8, x: 60, y: 190, h: [] });
      if (lamp) g.need = 2, g.lamps = [{ room: 3, x: 250, y: 172, p: 0, by: [] }, { room: 1, x: 200, y: 160, p: 1, by: [] }];
    }, [room, x, y, lamp]);
    const key = (t, k) => p.evaluate(([t, k]) => dispatchEvent(new KeyboardEvent(t, { key: k })), [t, k]);
    await set(4, 300, 150); await p.waitForTimeout(500); await p.screenshot({ path: SHOT + 'escape-shut.png' });
    await set(3, 185, 172, 1); await p.waitForTimeout(400);
    assert.equal(await text(p, '#clock'), '1 / 2');
    await key('keydown', 'd'); await p.waitForTimeout(150); await key('keyup', 'd');
    await p.waitForTimeout(1500);
    assert.match(await text(p, '#hid'), /^Lighting the lantern/);
    await p.screenshot({ path: SHOT + 'escape-lighting.png' });
    await p.waitForFunction(() => __spook.S.game.open === 1, null, { timeout: 8000 });
    await p.waitForTimeout(500);
    assert.equal(await text(p, '#clock'), 'RUN!'); assert.equal(await text(p, '#clockwhat'), 'GRAND HALL: RIGHT DOOR');
    await p.screenshot({ path: SHOT + 'escape-lit.png' });
    await set(4, 318, 160); await p.waitForTimeout(500);
    await p.screenshot({ path: SHOT + 'escape-open.png' });
    await key('keydown', 'w'); await p.waitForFunction(() => __spook.S.game.p[__spook.S.me].esc === 1, null, { timeout: 5000 }); await key('keyup', 'w');
    await p.waitForTimeout(400);
    assert.equal(await text(p, '#role'), 'YOU GOT OUT');
    await p.screenshot({ path: SHOT + 'escape-out.png' });
    await p.waitForFunction(() => __spook.ph === 'score', null, { timeout: 20000 });
    await p.waitForTimeout(400);
    assert.equal(await text(p, '#shead'), 'They got out');
    await p.screenshot({ path: SHOT + 'escape-score.png' });
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
