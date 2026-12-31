import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../../src/core/config.js';
import { doorsOf, DISGUISES, spots, ROOMS, FRONT } from '../../src/core/map.js';
import * as G from '../../src/core/sim.js';
import { advance } from '../../src/core/bot.js';
import { viewFor, tvFor } from '../../src/core/view.js';
const N = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
let q = 1;
const act = (s, id, o = {}) => {
  const p = s.p[id];
  G.input(s, id, [p.seq + 1, o.x || 0, o.y || 0, p.ca + (o.a || 0), p.cb + (o.b || 0), o.k ?? 0].join('|'));
};
const run = (s, t) => { for (let i = Math.round(t * 30); i > 0; i--) G.step(s, 1 / 30); };
function game(n = 4, ph = 'hunt') {
  const s = G.newGame('ABCD', 'a', q++);
  for (const id of N.slice(0, n)) assert.equal(G.join(s, id, { name: 'P' + id }), null);
  assert.equal(G.start(s, 'a'), null);
  if (ph !== 'reveal') run(s, C.reveal + 0.05);
  if (ph === 'hunt') { run(s, C.headStart); assert.equal(s.ph, 'hunt'); part(s); }
  return s;
}
const prey = (s) => G.living(s);
const put = (s, id, room, x, y) => Object.assign(s.p[id], { room, x, y, h: [], safe: 0 });
function part(s) { // everyone far from the monster
  put(s, s.mon, 0, 240, 170);
  prey(s).forEach((id, i) => put(s, id, 8, 60 + i * 20, 190));
}
test('three to eight players, one of each name and character', () => {
  const s = G.newGame('X', 'a');
  assert.equal(G.join(s, 'a', { name: ' Jo ', ch: 'percy' }), null);
  assert.equal(s.p.a.name, 'Jo');
  assert.equal(G.join(s, 'b', { name: 'jo' }), 'name-taken');
  assert.equal(G.join(s, 'b', { name: '  ' }), 'name');
  assert.equal(G.join(s, 'b', { name: 'Bo', ch: 'percy' }), null);
  assert.notEqual(s.p.b.ch, 'percy', 'a remembered character that is taken becomes a free one');
  assert.equal(G.choose(s, 'b', 'percy'), 'taken');
  assert.equal(G.start(s, 'a'), 'few');
  G.join(s, 'c', { name: 'Cy' });
  assert.equal(G.start(s, 'b'), 'owner');
  G.presence(s, 'a', false);
  assert.equal(G.start(s, 'b'), 'few');
  for (const id of 'defgh') G.join(s, id, { name: id });
  assert.equal(G.join(s, 'z', { name: 'z' }), 'full');
  assert.equal(new Set(s.seats.map((i) => s.p[i].ch)).size, 8);
  assert.equal(G.start(s, 'b'), null, 'anyone may start once the owner is gone');
});
/** Rounds that nobody plays need an end. */
const brief = (f) => () => { C.hunt = 20; try { f(); } finally { C.hunt = 0; } };
test('everyone is the monster exactly once, then the game ends', brief(() => {
  const s = game(5, 'reveal'), mons = [];
  while (s.ph !== 'over') { if (s.ph === 'reveal' && mons.length < s.round) mons.push(s.mon); G.step(s, 0.1); }
  assert.deepEqual([...mons].sort(), N.slice(0, 5));
  assert.equal(s.round, 5);
  assert.equal(G.again(s, 'b'), null);
  assert.equal(s.ph, 'lobby');
}));
test('the monster waits out the head start; players do not', () => {
  const s = game(4, 'head'), m = { ...s.p[s.mon] }, id = prey(s)[0], x = s.p[id].x;
  act(s, s.mon, { x: 1 }); act(s, id, { x: x > 240 ? -1 : 1 }); run(s, 1);
  assert.equal(s.p[s.mon].x, m.x);
  assert.ok(s.p[id].x !== x || s.p[id].room !== 4);
  assert.equal(viewFor(s, id).mon, undefined);
});
test('monster is 15% faster', () => {
  const s = game(), id = prey(s)[0];
  put(s, id, 5, 100, 140); put(s, s.mon, 3, 220, 170); const a = 100, b = 220;
  act(s, id, { x: 1 }); act(s, s.mon, { x: 1 }); run(s, 1);
  assert.ok(Math.abs((s.p[s.mon].x - b) / (s.p[id].x - a) - 1.15) < 0.01);
});
test('a touch catches, scores 100, and holds the monster for 2 seconds', () => {
  const s = game(), [id, id2] = prey(s);
  put(s, id, 0, 246, 170); run(s, 0.2);
  assert.equal(s.p[id].alive, false);
  assert.equal(s.p[s.mon].score, 100);
  assert.ok(viewFor(s, id2).ev.some((e) => e.k === 'caught'));
  put(s, id2, 0, 246, 170); act(s, s.mon, { x: 1 }); run(s, 1.6);
  assert.equal(s.p[id2].alive, true); assert.equal(s.p[s.mon].x, 240);
  run(s, 0.6); assert.equal(s.p[id2].alive, false);
});
test('out of reach is out of reach, and a brush of one frame does not count', () => {
  const s = game(), id = prey(s)[0];
  put(s, id, 0, 240 + C.catchDist + 3, 170); run(s, 0.5); assert.ok(s.p[id].alive);
  put(s, id, 0, 246, 170); run(s, 1 / 30); assert.ok(s.p[id].alive);
  put(s, id, 1, 246, 170); run(s, 0.5); assert.ok(s.p[id].alive, 'next room');
});
test('door: safe 1 s, not renewed for 5 s after, no going back for 3 s', () => {
  const s = game(), id = prey(s)[0], p = s.p[id];
  put(s, id, 0, 440, 150); act(s, id, { x: 1 }); run(s, 0.2);
  assert.equal(p.room, 1); act(s, id, {});
  const t = s.clock; assert.ok(Math.abs(p.safe - t) <= 1.01 && p.safe > t + 0.8);
  put(s, s.mon, 1, p.x, p.y); run(s, 0.6); assert.ok(p.alive); run(s, 0.6); assert.ok(!p.alive);
  const s2 = game(), i2 = prey(s2)[0], p2 = s2.p[i2];
  put(s2, i2, 0, 440, 150); act(s2, i2, { x: 1 }); run(s2, 0.2); act(s2, i2, { x: -1 }); run(s2, 2);
  assert.equal(p2.room, 1, 'cannot go straight back'); run(s2, 1.5); assert.equal(p2.room, 0);
  assert.ok(p2.safe < s2.clock, 'and the return is not protected');
});
test('secret passage joins library and dining room', () => {
  const s = game(), id = prey(s)[0], t = ROOMS[0].trap;
  put(s, id, 0, t.x + 12, t.y); act(s, id, { x: -1 }); run(s, 0.3);
  assert.equal(s.p[id].room, 8);
});
test('battery: 45 s lit, 90 s dark, zero only turns the light off', () => {
  const s = game(), [a, b] = prey(s);
  s.batts = []; s.p[a].bat = s.p[b].bat = 1; s.p[a].lit = true; s.p[b].lit = false;
  run(s, 44.5); assert.ok(s.p[a].lit); assert.ok(Math.abs(s.p[b].bat - (1 - 44.5 / 90)) < 0.01);
  run(s, 1); assert.equal(s.p[a].lit, false); assert.equal(s.p[a].bat, 0);
  act(s, a, { a: 1 }); assert.equal(s.p[a].lit, false);
  const x = s.p[a].x; act(s, a, { x: 1 }); run(s, 0.5); assert.ok(s.p[a].x - x > 35, 'no slowdown');
});
test('pickup adds half, relights a dead light, and comes back in another room after 10 s', () => {
  const s = game(), a = prey(s)[0], sp = spots(3)[5];
  assert.equal(s.batts.length, 5); s.batts[0] = { room: 3, ...sp };
  s.p[a].bat = 0; s.p[a].lit = false; put(s, a, 3, sp.x, sp.y); act(s, a, {}); run(s, 0.1);
  assert.ok(Math.abs(s.p[a].bat - 0.5) < 0.01); assert.ok(s.p[a].lit); assert.equal(s.batts.length, 4);
  run(s, 9.5); assert.equal(s.batts.length, 4); run(s, 1); assert.equal(s.batts.length, 5);
  assert.notEqual(s.batts[4].room, 3);
});
test('sniff shows 15 s of footprints in this room for 5 s, then a 20 s wait', () => {
  const s = game(), a = prey(s)[0];
  put(s, a, 0, 300, 180); act(s, a, { x: -1 }); run(s, 1); put(s, a, 8, 60, 190); act(s, a, {});
  act(s, s.mon, { a: 1 }); let v = viewFor(s, s.mon);
  assert.ok(v.sniff.length >= 3); assert.ok(Math.abs(Math.abs(v.sniff[0][2]) - Math.PI) < 0.02);
  run(s, 5.1); assert.equal(viewFor(s, s.mon).sniff, undefined);
  act(s, s.mon, { a: 1 }); assert.equal(viewFor(s, s.mon).sniff, undefined);
  run(s, 20); act(s, s.mon, { a: 1 }); v = viewFor(s, s.mon); assert.equal(v.sniff.length, 0, 'old prints are gone');
});
test('disguise: still, harmless, 30 s, pops in a third of a second, 15 s wait', () => {
  const s = game(), a = prey(s)[0], m = s.p[s.mon];
  act(s, s.mon, { b: 1, k: DISGUISES.indexOf('clock') });
  assert.equal(s.fake.k, 'clock'); const x = m.x;
  put(s, a, 0, m.x + 11, m.y); act(s, s.mon, { x: 1 }); run(s, 1);
  assert.equal(m.x, x); assert.ok(s.p[a].alive);
  act(s, s.mon, { b: 1 }); run(s, 0.25); assert.ok(s.fake && s.p[a].alive); run(s, 0.4);
  assert.equal(s.fake, null); assert.ok(!s.p[a].alive);
  act(s, s.mon, { b: 1 }); assert.equal(s.fake, null); run(s, 15);
  act(s, s.mon, { b: 1, k: 0 }); assert.ok(s.fake); run(s, 29.5); assert.ok(s.fake); run(s, 0.6); assert.equal(s.fake, null);
});
test('a disguise gives nothing away: solid, silent, plain to players and ghosts', () => {
  const s = game(), [a, g] = prey(s);
  G.presence(s, g, true); s.p[g].alive = false;
  put(s, a, 0, 280, 170); put(s, g, 0, 280, 170); run(s, 0.05);
  assert.equal(viewFor(s, a).near, 2); assert.ok(viewFor(s, a).mon);
  act(s, s.mon, { b: 1, k: 1 });
  for (const id of [a, g]) { const v = viewFor(s, id); assert.equal(v.mon, undefined); assert.ok(!v.near); assert.equal(v.fake[0], 'armchair'); assert.equal(v.hid, undefined); assert.equal(v.pop, undefined); }
  act(s, a, { x: -1 }); run(s, 1); assert.ok(s.p[a].x > s.fake.x + 20, 'cannot walk through it');
});
test('no disguise on top of a person', () => {
  const s = game(), a = prey(s)[0]; put(s, a, 0, 262, 170);
  act(s, s.mon, { b: 1, k: 1 });
  if (s.fake) assert.ok(Math.abs(s.fake.x - 262) >= 26 || s.fake.y < 167 || s.fake.y - 14 > 173);
});
test('ghosts drift through walls and share one 10 s wait', () => {
  const s = game(), [g, b] = prey(s);
  s.p[g].alive = false; put(s, g, 8, 30, 150); act(s, g, { x: -1, a: 1 }); assert.ok(s.flick[8]);
  put(s, b, 8, 200, 190); assert.equal(viewFor(s, b).flick, 1); assert.ok(!viewFor(s, b).who.some((w) => w[0] === s.seats.indexOf(g)), 'ghost unseen');
  act(s, g, { x: -1, b: 1 }); assert.ok(!s.ev.some((e) => e.k === 'knock'));
  run(s, 2.1); assert.equal(viewFor(s, b).flick, undefined); assert.equal(s.p[g].room, 7);
  run(s, 8); act(s, g, { b: 1 }); assert.ok(viewFor(s, s.mon).ev.some((e) => e.k === 'knock'));
});
const lamp = (s, room, x, y) => (s.lamps = [{ room, x, y, p: 0, by: [] }]);
const face = (s, id, d, lit = true) => Object.assign(s.p[id], { d, lit });
test('a lantern takes 4 s of light, keeps its progress, stays lit, and pays who helped', () => {
  const s = game(5), [a, b, c] = prey(s), l = lamp(s, 5, 240, 180)[0];
  put(s, a, 5, 200, 180); face(s, a, 0); run(s, 2); assert.ok(Math.abs(l.p - 0.5) < 0.02);
  face(s, a, Math.PI); run(s, 1); assert.ok(Math.abs(l.p - 0.5) < 0.02, 'looking away');
  face(s, a, 0, false); run(s, 1); assert.ok(Math.abs(l.p - 0.5) < 0.02, 'light off');
  face(s, a, 0); put(s, b, 5, 280, 180); face(s, b, Math.PI); run(s, 1.1); assert.equal(l.p, 1, 'two beams are twice as fast');
  assert.deepEqual([a, b, c].map((i) => s.p[i].score), [50, 50, 0]);
  assert.ok(viewFor(s, s.mon).ev.some((e) => e.k === 'lamp' && e.room === 5), 'the Spook hears where');
  const n = s.lamps.length; run(s, 11); assert.equal(s.lamps.length, n); run(s, 1.5); assert.equal(s.lamps.length, n + 1); assert.equal(l.p, 1);
});
test('light does not reach a lantern through furniture, from too far, or before the Spook wakes', () => {
  const s = game(), a = prey(s)[0], l = lamp(s, 3, 122, 120)[0];
  put(s, a, 3, 122, 160); face(s, a, -Math.PI / 2); run(s, 1); assert.equal(l.p, 0, 'desk in the way');
  const m = lamp(s, 5, 400, 185)[0]; put(s, a, 5, 200, 185); face(s, a, 0); run(s, 1); assert.equal(m.p, 0);
  const h = game(4, 'head'), i = prey(h)[0], k = lamp(h, 5, 240, 180)[0]; put(h, i, 5, 200, 180); face(h, i, 0); run(h, 2); assert.equal(k.p, 0);
});
test('two lanterns are out, in different rooms, never in the Grand Hall; more people need more', () => {
  for (const [n, need] of [[3, 4], [4, 5], [6, 6], [8, 7]]) for (let i = 0; i < 20; i++) {
    const s = game(n); assert.equal(s.need, need); assert.equal(s.lamps.length, 2);
    assert.notEqual(s.lamps[0].room, s.lamps[1].room); assert.ok(s.lamps.every((l) => l.room !== 4));
  }
});
test('the front door: shut until the last lantern, then each person gets out for 100', () => {
  const s = game(3), [a, b] = prey(s), out = () => (put(s, a, FRONT.room, FRONT.x, 108), act(s, a, { y: -1 }), run(s, 0.6));
  out(); assert.ok(s.p[a].alive && !s.p[a].esc, 'locked');
  s.need = 1; lamp(s, 8, 240, 200); put(s, b, 8, 270, 200); face(s, b, Math.PI); s.lamps.push({ room: 1, x: 200, y: 160, p: 0, by: [] }); run(s, 4.2);
  assert.equal(s.open, 1); assert.equal(s.lamps.length, 1, 'spares go away'); assert.ok(viewFor(s, a).open);
  out(); assert.ok(s.p[a].esc && !s.p[a].alive); assert.equal(s.p[a].score, 100); assert.equal(s.ph, 'hunt');
  const v = viewFor(s, a); assert.equal(v.role, 'ghost'); assert.equal(v.out, 1);
  put(s, s.mon, 4, FRONT.x, 100); act(s, s.mon, { y: -1 }); run(s, 0.5); assert.equal(s.p[s.mon].esc, 0, 'the Spook stays');
  put(s, b, 4, s.p[s.mon].x, s.p[s.mon].y + 3); act(s, b, {}); run(s, 0.3);
  assert.ok(s.p[b].caught); assert.equal(s.p[b].score, 50, 'keeps lantern points'); run(s, C.lastBeat); assert.equal(s.ph, 'score'); assert.equal(s.note, 'escaped');
});
test('no timer: a round goes on until everybody is out or caught', () => {
  const s = game(); for (const id of prey(s)) act(s, id, {}); run(s, 600); assert.equal(s.ph, 'hunt');
});
test('a new referee keeps the lanterns and the open door', () => {
  const s = game(); s.lamps[0].p = 0.6; let r = G.resume(G.checkpoint(s), prey(s)[0]); assert.equal(r.lamps[0].p, 0.6); assert.equal(r.need, s.need);
  s.open = 1; assert.equal(G.resume(G.checkpoint(s), prey(s)[0]).open, 1);
});
test('a round ends early when all are caught', () => {
  const s = game(3); for (const id of prey(s)) { put(s, id, 0, s.p[s.mon].x + 5, 170); run(s, 2.3); }
  assert.equal(s.ph, 'score'); assert.equal(s.note, 'all'); run(s, C.score + 0.1); assert.equal(s.ph, 'reveal');
});
test('player drop: 15 s to come back, then a ghost', () => {
  const s = game(), [a, b] = prey(s);
  G.presence(s, a, false); run(s, 14); assert.ok(s.p[a].alive); const x = s.p[a].x;
  G.join(s, a, { name: 'whatever' }); assert.ok(s.p[a].alive && s.p[a].x === x);
  G.presence(s, b, false); run(s, 15.2); assert.ok(!s.p[b].alive); G.presence(s, b, true); assert.equal(viewFor(s, b).role, 'ghost');
});
test('monster drop: cancelled, no points, one more turn, then skipped', brief(() => {
  const s = game(4), m = s.mon, a = prey(s)[0];
  put(s, a, 0, 246, 170); run(s, 0.2); assert.equal(s.p[m].score, 100);
  G.presence(s, m, false); run(s, 15.2);
  assert.equal(s.note, 'cancelled'); assert.ok(s.seats.every((i) => s.p[i].score === 0)); assert.equal(s.order.at(-1), m);
  const mons = []; while (s.ph !== 'over') { if (s.ph === 'reveal') mons.push(s.mon); G.step(s, 0.1); }
  assert.ok(!mons.includes(m)); assert.equal(new Set(mons).size, 3); assert.equal(s.round, s.rounds);
}));
test('latecomer haunts now and gets a turn', () => {
  const s = game(4); assert.equal(G.join(s, 'z', { name: 'Zed' }), null);
  assert.equal(viewFor(s, 'z').role, 'ghost'); assert.equal(s.order.at(-1), 'z'); assert.equal(s.rounds, 5);
});
test('checkpoint and resume carry everything over', () => {
  const s = game(5), a = prey(s)[0]; run(s, 7); act(s, s.mon, { b: 1, k: 2 }); s.p[a].score = 40;
  const json = G.checkpoint(s); assert.ok(json.length < 6000, String(json.length));
  const r = G.resume(json, a);
  assert.equal(r.ref, a); assert.deepEqual(r.fake, s.fake); assert.deepEqual(r.order, s.order); assert.equal(r.p[a].score, 40);
  assert.ok(Math.abs(r.p[a].x - s.p[a].x) < 0.1); const pt = r.pt; run(r, 2.9); assert.equal(r.pt, pt);
  for (const i of r.seats) G.presence(r, i, true); run(r, 1); assert.ok(r.pt > pt + 0.8); assert.equal(r.mon, s.mon);
});
test('stale, silly and hostile input is ignored', () => {
  const s = game(), a = prey(s)[0], p = s.p[a];
  act(s, a, { x: 1 }); const seq = p.seq;
  for (const bad of ['', 'x', '1|2', `${seq}|0|0|0|0|0`, `${seq + 1}|NaN|0|0|0|0`, `${seq + 1}|Infinity|0|0|0|0`, null, 5, 'z'.repeat(999)]) G.input(s, a, bad);
  assert.deepEqual(p.in, [1, 0]);
  G.input(s, a, `${seq + 1}|900|0|0|0|0`); assert.deepEqual(p.in, [1, 0], 'no speed hack');
  G.input(s, a, `${seq + 2}|0|0|999999|0|0`); run(s, 0.1); assert.ok(p.alive);
  G.input(s, 'nobody', '1|0|0|0|0|0');
});
test('a phone that blinks at the wrong moment still plays and still gets its turn', () => {
  const s = G.newGame('X', 'a', 3); for (const i of 'abcd') G.join(s, i, { name: i });
  run(s, 1); G.presence(s, 'd', false); assert.equal(G.start(s, 'a'), null);
  assert.equal(s.rounds, 4); assert.ok(s.p.d.alive);
});
test('handoff at the very end of the score screen does not end the game', () => {
  const s = game(4); for (const id of prey(s)) s.p[id].alive = false; run(s, C.lastBeat + 0.1); run(s, 14.7); assert.equal(s.ph, 'score');
  const r = G.resume(G.checkpoint(s), prey(s)[0]); run(r, 3.6); assert.equal(r.ph, 'reveal'); assert.equal(r.round, 2);
});
test('lobby forgets people who left', () => {
  const s = G.newGame('X', 'a'); G.join(s, 'a', { name: 'a' }); G.join(s, 'b', { name: 'b' });
  G.presence(s, 'b', false); run(s, 16); assert.deepEqual(s.seats, ['a']);
});

test('CPUs: only the host adds them, and people come first', () => {
  const s = G.newGame('X', 'a'); G.join(s, 'a', { name: 'A', ch: 'percy' }); G.join(s, 'b', { name: 'B' });
  assert.equal(G.addCpu(s, 'b'), 'owner');
  for (let i = 0; i < 6; i++) assert.equal(G.addCpu(s, 'a'), null);
  assert.equal(G.addCpu(s, 'a'), 'full'); assert.equal(new Set(s.seats.map((i) => s.p[i].ch)).size, 8);
  const theirs = s.p.cpu1.ch; assert.equal(G.choose(s, 'a', theirs), null); assert.equal(s.p.a.ch, theirs); assert.equal(s.p.cpu1.ch, 'percy'); assert.equal(s.p.cpu1.name, 'CPU Percy');
  assert.equal(G.join(s, 'c', { name: 'C', ch: 'percy' }), null); assert.equal(s.p.c.ch, 'percy');
  assert.equal(s.seats.length, 8); assert.equal(s.p.cpu6, undefined); assert.equal(new Set(s.seats.map((i) => s.p[i].ch)).size, 8);
  assert.equal(G.dropCpu(s, 'b', 'cpu2'), 'owner'); assert.equal(G.dropCpu(s, 'a', 'b'), 'no'); assert.equal(G.dropCpu(s, 'a', 'cpu2'), null); assert.equal(s.seats.length, 7);
});
test('one person and two CPUs play a whole game, and nobody watches CPUs for long', () => {
  for (let g = 0; g < 6; g++) {
    const s = G.newGame('X', 'a', g + 1), brain = {}, mons = new Set(); let watch = 0, moved = 0, t = 0;
    G.join(s, 'a', { name: 'A' }); G.addCpu(s, 'a'); assert.equal(G.start(s, 'a'), 'few'); G.addCpu(s, 'a'); assert.equal(G.start(s, 'a'), null);
    while (s.ph !== 'over') {
      const x = s.p.cpu1.x; advance(s, brain, 1 / 30); if (s.p.cpu1.x !== x) moved++; if (s.mon) mons.add(s.mon);
      if (s.ph === 'hunt' && s.mon !== 'a' && !s.p.a.alive) watch++; else watch = 0;
      assert.ok(watch < 30 * 8, 'skips ahead'); assert.ok(t++ < 30 * 800);
    }
    assert.equal(mons.size, 3); assert.equal(s.round, 3); assert.ok(moved > 300);
  }
});
test('a new referee keeps the CPUs playing', () => {
  const s = G.newGame('X', 'a', 4); for (const i of 'ab') G.join(s, i, { name: i }); G.addCpu(s, 'a'); G.addCpu(s, 'a'); G.start(s, 'a');
  const b = {}; for (let i = 0; i < 300; i++) advance(s, b, 1 / 30);
  const r = G.resume(G.checkpoint(s), 'b'); assert.ok(r.p.cpu1.on && r.p.cpu2.on && !r.p.a.on);
  const at = r.p.cpu1.x + r.p.cpu2.x + r.p.cpu1.y; const b2 = {}; for (let i = 0; i < 300; i++) advance(r, b2, 1 / 30); assert.notEqual(r.p.cpu1.x + r.p.cpu2.x + r.p.cpu1.y, at);
});

test('the TV shows every living player and nothing that places the Spook', () => {
  const s = game(5), [a, b, g] = prey(s); s.p[g].alive = false;
  put(s, s.mon, 2, 123.4, 187.6); put(s, a, 2, 300, 180); put(s, g, 2, 125, 185); s.lamps[0].p = 0.5;
  act(s, s.mon, { b: 1, k: 1 }); assert.ok(s.fake); act(s, s.mon, { b: 1 }); run(s, 0.5); assert.ok(s.ev.some((e) => e.k === 'boo'));
  const v = tvFor(s), seats = v.w.map((w) => w[0]);
  assert.equal(v.w.length, 3); assert.ok(!seats.includes(s.seats.indexOf(s.mon)) && !seats.includes(s.seats.indexOf(g)));
  assert.deepEqual(v.w.find((w) => w[0] === s.seats.indexOf(a)).slice(1, 4), [2, 300, 180]);
  assert.deepEqual(Object.keys(v).sort(), ['c', 'ev', 'lan', 'left', 'lt', 'ph', 'pt', 'w']); assert.deepEqual(v.lt, []); assert.ok(!v.ev.some((e) => e.k === 'boo'));
  s.lamps[0].p = 1; assert.equal(tvFor(s).lt.length, 1);
});

test('AJR mode: one person can play, nobody is the Spook, three rounds, and a checkpoint carries the band', async () => {
  const { newGame, join, start, step, setMode, checkpoint, resume } = G, { loudness } = await import('../../src/core/view.js'), { bandThink } = await import('../../src/core/bot.js');
  const s = newGame('AJRX', 'a', 4); join(s, 'a', { name: 'Ann' }); assert.equal(start(s, 'a'), 'few');
  join(s, 'b', { name: 'Bo' }); assert.equal(setMode(s, 'b', 'ajr'), 'owner'); assert.equal(setMode(s, 'a', 'ajr'), null);
  s.p.b.on = false; s.p.b.off = -99; assert.equal(start(s, 'a'), null);
  assert.equal(s.mon, null); assert.equal(s.band.length, 3); assert.equal(s.rounds, 3);
  for (const o of s.band) o.room = 8;
  run(s, C.reveal + C.headStart + 0.2); assert.equal(s.ph, 'hunt');
  const p = s.p.a, b = s.band[1]; for (const o of s.band) Object.assign(o, { room: 8, x: 240, y: 180, in: null });
  Object.assign(p, { room: 0, x: 100, y: 150, h: [], safe: 0 }); const far = loudness(s, p)[0];
  Object.assign(b, { room: 1, x: 240, y: 180 }); const next = loudness(s, p)[0]; Object.assign(b, { room: 0, x: 200, y: 150 }); const near = loudness(s, p)[0];
  assert.ok(far < next && next < near && near > 0.65, [far, next, near].join()); assert.ok(next < 0.08, 'only faint from the next room');
  const v = viewFor(s, 'a'); assert.equal(v.band.length, 1); assert.equal(v.band[0][0], 1); assert.ok(!JSON.stringify(tvFor(s)).includes('band'));
  const r = resume(checkpoint(s), 'a'); r.pause = 0; assert.equal(r.band.length, 3); assert.equal(r.band[1].room, 0); bandThink(r, 1, {}); step(r, 1 / 30);
  Object.assign(b, { x: 104, y: 150 }); run(s, 0.3); assert.ok(p.caught); const e = s.ev.find((e) => e.k === 'caught'); assert.equal(e.by, 1);
  assert.equal(s.ph, 'hunt', 'the scare gets its moment'); run(s, C.lastBeat); assert.equal(s.ph, 'score'); assert.equal(s.note, 'all');
  run(s, C.score + 0.2); assert.equal(s.round, 2); assert.ok(p.alive); join(s, 'c', { name: 'Cy' }); assert.equal(s.rounds, 3);
  s.order = []; for (const i of s.seats) s.p[i].alive = false; run(s, 0.2); run(s, C.reveal + C.headStart + C.score + 1); assert.equal(s.ph, 'over');
});

test('a handoff never reuses the number of news the phones already heard', () => {
  const s = game(5), [a] = prey(s), json = G.checkpoint(s);
  put(s, a, 0, 246, 170); run(s, 0.3); const heard = s.ev.find((e) => e.k === 'caught').n; // the referee dies before saving this
  const r = G.resume(json, a); for (const i of r.seats) G.presence(r, i, true); run(r, C.resumePause + 0.1);
  put(r, a, 0, 246, 170); run(r, 0.3); assert.ok(r.ev.find((e) => e.k === 'caught').n > heard, 'or the jump scare is skipped');
});
test('the pause after a handoff does not eat the safe second at a door or the wait after a catch', () => {
  const s = game(5), [a, b] = prey(s), m = s.mon;
  put(s, a, 0, 246, 170); run(s, 0.2); assert.ok(!s.p[a].alive);
  put(s, b, 1, 38, 150); act(s, b, { x: -1 }); run(s, 0.2); act(s, b); assert.equal(s.p[b].room, 0); Object.assign(s.p[m], { x: s.p[b].x - 6, y: 150 });
  const stun = s.stun - s.clock, safe = s.p[b].safe - s.clock, r = G.resume(G.checkpoint(s), a);
  for (const i of r.seats) G.presence(r, i, true); run(r, C.resumePause); assert.ok(r.pause < 0.01);
  assert.ok(Math.abs(r.stun - r.clock - stun) < 0.1); assert.ok(Math.abs(r.p[b].safe - r.clock - safe) < 0.1);
  const t = G.resume(G.checkpoint(G.resume(G.checkpoint(s), a)), a); assert.ok(Math.abs(t.stun - t.clock - stun - C.resumePause) < 0.1, 'two handoffs in a row are one pause');
});
test('the pause after a handoff does not cut short a band member celebrating', () => {
  const s = G.newGame('X', 'a', 5); for (const i of 'ab') G.join(s, i, { name: i }); G.setMode(s, 'a', 'ajr'); G.start(s, 'a'); run(s, C.reveal + C.headStart + 0.1);
  s.band[1].stun = s.clock + 3; const r = G.resume(G.checkpoint(s), 'a'); assert.ok(Math.abs(r.band[1].stun - r.clock - 3 - C.resumePause) < 0.1); assert.equal(r.band[0].stun, 0);
});
test('a Spook who is long gone cannot cancel a round that was just won', () => {
  const s = game(3), [a, b] = prey(s), m = s.mon; s.open = 1; s.p[b].alive = false;
  G.presence(s, m, false); run(s, C.dropGrace - 0.4);
  put(s, a, FRONT.room, FRONT.x, FRONT.y + 3); act(s, a, { y: -1 }); run(s, 0.1); assert.equal(s.p[a].esc, 1); const pts = s.p[a].score;
  run(s, 1); assert.equal(s.ph, 'score'); assert.equal(s.note, 'escaped'); assert.equal(s.p[a].score, pts);
});
test('no disguise can block the front door', () => {
  const s = game(4), m = s.mon, a = prey(s)[0]; s.open = 1;
  put(s, m, 4, 320, 106); act(s, m, { b: 1, k: DISGUISES.indexOf('armchair') });
  for (let x = 298; x <= 342 && !s.p[a].esc; x += 2) put(s, a, 4, x, 125), act(s, a, { y: -1 }), run(s, 0.8);
  assert.ok(s.p[a].esc, JSON.stringify(s.fake));
});
test('the Spook grabs from an arm\'s length, the band only up close', () => {
  const near = (mode, dx) => {
    const s = G.newGame('REACH', 'a', 3); for (const i of 'abc') G.join(s, i, { name: i });
    if (mode) G.setMode(s, 'a', mode); G.start(s, 'a'); s.ph = 'hunt'; s.pt = 0;
    const m = mode ? s.band[0] : s.p[s.mon], v = s.seats.find((i) => i !== s.mon), p = s.p[v];
    for (const i of s.seats) Object.assign(s.p[i], { room: i === v ? 1 : 8, x: 240, y: 170, in: null, h: [], safe: 0 }); s.band.forEach((b) => (b.room = 7));
    Object.assign(m, { room: 1, x: 240 - dx, y: 170, stun: 0 });
    for (let t = 0; t < 10; t++) { s.idle = 0; G.step(s, 1 / 30); }
    return !p.alive;
  };
  assert.ok(near('', 25)); assert.ok(!near('', 32)); assert.ok(near('ajr', 11)); assert.ok(!near('ajr', 18));
});
