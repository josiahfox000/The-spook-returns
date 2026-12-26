// AJR mode, alone: the song swells as they close in, then the scare. A TV sees none of the band.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lab, enter, state, SHOT } from './helpers.js';
test('AJR mode, solo, with a TV on', { timeout: 80000 }, async () => {
  const L = await lab();
  try {
    const p = await L.phone('p', 'net=local&headStart=4&reveal=2&score=3', { own: false });
    await p.context().unrouteAll();
    await p.context().route('https://itunes.apple.com/**', (r) => { const u = new URL(r.request().url()), aj = u.searchParams.get('term').startsWith('AJR'); const s = (artistName, trackName, f) => ({ artistName, trackName, previewUrl: L.base + 'audio/' + f }); r.fulfill({ contentType: 'text/javascript', body: `${u.searchParams.get('callback')}(${JSON.stringify({ results: aj ? [s('AJRO', 'Thirsty', 'wind.mp3'), s('AJR', 'Thirsty (Live)', 'wind.mp3'), s('AJR', 'Thirsty', 'waltz.mp3')] : [] })})` }); });
    await enter(p, 'Solo');
    assert.ok(await p.isDisabled('#start'));
    await p.click('[data-mode=ajr]'); await p.waitForFunction(() => !document.querySelector('#start').disabled);
    await p.setViewportSize({ width: 390, height: 844 }); await p.screenshot({ path: SHOT + 'ajr-lobby.png' }); await p.setViewportSize({ width: 844, height: 390 });
    const t = await L.phone('tv', 'net=local&tv=' + (await state(p)).code, { w: 1280, h: 720 });
    await t.waitForFunction(() => !document.querySelector('#tvlobby').hidden && __spook.room);
    await p.click('#start');
    await p.waitForFunction(() => __spook.ph === 'reveal' && __spook.P.debug.me); await p.waitForTimeout(700); await p.screenshot({ path: SHOT + 'ajr-card.png' });
    await p.waitForFunction(() => __spook.ph === 'head'); await p.waitForTimeout(500); await p.screenshot({ path: SHOT + 'ajr-stage.png' });
    await p.waitForFunction(() => __spook.ph === 'hunt');
    // hold the band where we want them
    const put = (x, room, stun = 1e9) => p.evaluate(([x, room, stun]) => { const g = __spook.S.game, me = g.p[__spook.S.me]; Object.assign(me, { room: 0, x: 120, y: 190, h: [], safe: 0, lit: true, bat: 1, d: 0 }); g.band.forEach((b, k) => Object.assign(b, { room: k ? 8 : room, x, y: 190, d: 3.14, stun, h: [] })); }, [x, room, stun]);
    const vol = async () => (await p.waitForTimeout(1500), p.evaluate(() => __spook.gram));
    await put(240, 8); const far = await vol(); await put(240, 1); const next = await vol(); await put(190, 0); const near = await vol();
    console.log('volume across the house', far.vol.toFixed(2), 'next door', next.vol.toFixed(2), 'right there', near.vol.toFixed(2));
    assert.equal(near.song, 'ajr'); assert.ok(near.real && near.seconds > 15, 'the song itself, not a live take or a different band');
    assert.ok(far.vol < next.vol && next.vol < near.vol && near.vol > 0.6 && next.vol < 0.08);
    await p.evaluate(() => { const g = __spook.S.game; Object.assign(g.band[1], { room: 0, x: 260, y: 170 }); Object.assign(g.band[2], { room: 0, x: 300, y: 200 }); }); await p.waitForTimeout(600);
    await p.screenshot({ path: SHOT + 'ajr-chase.png' });
    assert.ok(!(await t.evaluate(() => JSON.stringify(__spook.V.debug.v))).includes('band')); assert.ok(!(await t.evaluate(() => __spook.gram.playing)));
    await put(126, 0, 0);
    await p.waitForFunction(() => document.querySelector('#scare').className !== 'off', null, { timeout: 5000 });
    assert.match(await p.getAttribute('#scare img', 'src'), /face_jack/); assert.equal(await p.evaluate(() => __spook.gram.playing), false);
    await p.waitForTimeout(350); await p.screenshot({ path: SHOT + 'ajr-scare.png' });
    await p.waitForFunction(() => __spook.ph === 'score' && !document.querySelector('#score').hidden, null, { timeout: 6000 }); assert.match(await p.textContent('#ssub'), /The band caught 1/);
    await p.waitForFunction(() => __spook.room.round === 2, null, { timeout: 8000 });
    assert.deepEqual(L.errs, []);
  } finally { await L.close(); }
});
