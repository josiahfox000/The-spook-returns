import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, join, start, step, input, setMode } from '../../src/core/sim.js';
import { botInput, bandThink } from '../../src/core/bot.js';
function lcg(s) { return () => ((s = (s * 48271) % 2147483647) / 2147483647); }
export function play(n, games, seed = 5) {
  const rnd = lcg(seed), catches = [], notes = {};
  for (let g = 0; g < games; g++) {
    const s = newGame('BOTS', 'p0', g + seed), mem = {};
    for (let i = 0; i < n; i++) join(s, 'p' + i, { name: 'Bot' + i }), (mem['p' + i] = {});
    start(s, 'p0');
    let t = 0, was = '';
    while (s.ph !== 'over') {
      if (t++ % 4 === 0) for (const id of s.seats) input(s, id, botInput(s, id, mem[id], rnd));
      step(s, 1 / 30);
      if (s.ph === 'score' && was !== 'score') { catches.push(s.p[s.mon].gain / 100); notes[s.note] = (notes[s.note] || 0) + 1; }
      was = s.ph;
      assert.ok(t < 60 * 60 * 30, 'game ends');
    }
  }
  return { mean: catches.reduce((a, b) => a + b, 0) / catches.length, rounds: catches.length, notes, catches };
}
test('CPUs never get stuck on furniture or doorways', () => {
  const rnd = lcg(11), H = {};
  let walking = 0, stuck = 0, turns = 0;
  for (let g = 0; g < 3; g++) {
    const s = newGame('BOTS', 'p0', g + 50), mem = {};
    for (let i = 0; i < 8; i++) join(s, 'p' + i, { name: 'Bot' + i }), (mem['p' + i] = {}), (H['p' + i] = []);
    start(s, 'p0');
    for (let t = 0; s.ph !== 'over'; t++) {
      if (t % 4 === 0) for (const id of s.seats) input(s, id, botInput(s, id, mem[id], rnd));
      step(s, 1 / 30);
      for (const id of s.seats) {
        const p = s.p[id], h = H[id], l = h.at(-1);
        if (s.ph !== 'hunt' || !p.mv || (id !== s.mon && !p.alive) || (l && l.room !== p.room)) { h.length = 0; continue; }
        if (l && Math.abs(((p.d - l.d + 9.42478) % 6.28318) - 3.14159) > 2) turns++;
        h.push({ room: p.room, x: p.x, y: p.y, d: p.d });
        walking++;
        if (h.length > 24) h.shift(), Math.hypot(p.x - h[0].x, p.y - h[0].y) < 7 && stuck++;
      }
    }
  }
  assert.ok(stuck / walking < 0.015, `stuck ${((100 * stuck) / walking).toFixed(2)}% of the time`);
  assert.ok(turns / (walking / 1800) < 12, `${turns} turn-arounds`);
});
test('64 bot rounds with 8 players: about half get caught, half get out', () => {
  const r = play(8, 8);
  console.log(JSON.stringify({ ...r, catches: r.catches.join('') }));
  assert.equal(r.rounds, 64);
  assert.ok(r.mean >= 2.3 && r.mean <= 4.5, String(r.mean));
});
test('small groups finish too', () => { const r = play(3, 5); assert.equal(r.rounds, 15); console.log(r.mean); });
test('AJR mode: the band is beatable but dangerous, and never gets stuck', () => {
  const rnd = lcg(9); let caught = 0, seats = 0, rounds = 0, walking = 0, still = 0;
  for (let g = 0; g < 7; g++) {
    const s = newGame('AJRB', 'p0', g + 3), mem = {}, bm = [{}, {}, {}], n = [1, 3, 5][g % 3];
    for (let i = 0; i < n; i++) join(s, 'p' + i, { name: 'Bot' + i }), (mem['p' + i] = {});
    setMode(s, 'p0', 'ajr'); start(s, 'p0');
    let was = '', at = [];
    for (let t = 0; s.ph !== 'over'; t++) {
      if (t % 4 === 0) { for (const id of s.seats) input(s, id, botInput(s, id, mem[id], rnd)); s.band.forEach((b, k) => bandThink(s, k, bm[k], rnd)); }
      step(s, 1 / 30);
      if (s.ph === 'hunt' && t % 24 === 0) { s.band.forEach((b, k) => { const o = at[k]; if (o && o.mv && b.mv && o.room === b.room) { walking++; if (Math.hypot(b.x - o.x, b.y - o.y) < 5) still++; } }); at = s.band.map((b) => ({ ...b })); }
      if (s.ph === 'score' && was !== 'score') { rounds++; seats += n; caught += s.seats.filter((i) => s.p[i].caught).length; }
      was = s.ph; assert.ok(t < 60 * 60 * 30, 'game ends');
    }
  }
  console.log(`caught ${caught} of ${seats}, stuck ${still} of ${walking}`);
  assert.equal(rounds, 21); assert.ok(caught / seats > 0.35 && caught / seats < 0.85); assert.ok(still / walking < 0.05);
});
