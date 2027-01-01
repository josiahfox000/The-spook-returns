import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine, T, MINIS, CURSES } from '../../src/sus/engine.js';
import { readFileSync } from 'node:fs';
function game(n = 12, set = {}) {
  const c = { t: 1e6 }, e = new Engine(() => c.t); e.config({ rooms: ['Kitchen', 'Garage', 'Loft'], spot: 'Kitchen', set });
  for (let i = 0; i < n; i++) e.msg('u' + i, { t: 'join', name: 'P' + i });
  const run = (ms) => { for (let x = 0; x < ms; x += 250) { c.t += 250; e.tick(); } };
  assert.ok(e.start()); run(T.reveal); assert.equal(e.s.phase, 'play');
  const crew = () => e.alive().filter((p) => p.role === 'crew'), imps = () => e.alive().filter((p) => p.role === 'imp');
  const say = (p, m) => e.msg(p.uid, { m: e.s.m, g: e.s.game, ...m });
  return { c, e, run, crew, imps, say };
}
test('12 players: 2 imposters, full task lists, secrets stay private', () => {
  const { e, imps, crew } = game(); assert.equal(imps().length, 2); assert.equal(crew()[0].tasks.length, 5);
  assert.ok(!JSON.stringify(e.pub()).includes('role')); assert.ok(!JSON.stringify(e.priv(crew()[0])).includes('mates')); assert.equal(e.priv(imps()[0]).mates[0], imps()[1].name);
  for (const p of e.in()) for (let i = 1; i < 5; i++) assert.notEqual(p.tasks[i].room, p.tasks[i - 1].room);
});
test('a death stays secret until reported, then the ghost can curse', () => {
  const { e, crew, say, run } = game(); const v = crew()[0]; say(v, { t: 'dead' }); assert.equal(v.st, 'dead'); assert.ok(e.pub().players.every((p) => !p.gone));
  say(crew()[1], { t: 'report' }); assert.equal(e.s.phase, 'gather'); assert.equal(crew()[1].emerg, 1); assert.deepEqual(e.pub().meet.found, [v.id]);
  say(crew()[1], { t: 'here' }); run(500); const poll = e.priv(v).poll; assert.equal(poll.opts.length, 3); assert.ok(!e.priv(crew()[0]).poll);
  e.msg(v.uid, { t: 'curse', n: poll.n, i: 1 }); run(T.poll); assert.equal(e.pub().curse.text, poll.opts[1]);
});
test('votes: majority ejects, tie does not, clock pauses, nobody votes twice', () => {
  const { e, crew, imps, say, run } = game(); run(60e3); const bad = imps()[0], all = e.alive();
  say(crew()[0], { t: 'emergency' }); const left = e.s.left; assert.equal(crew()[0].emerg, 0); say(crew()[0], { t: 'here' });
  all.forEach((p) => { say(p, { t: 'vote', to: bad.id }); say(p, { t: 'vote', to: 'skip' }); }); assert.equal(e.s.phase, 'result'); assert.equal(e.pub().meet.out.imp, true); run(T.result);
  assert.equal(e.s.phase, 'play'); assert.ok(Math.abs(e.s.clockEnd - e.now() - left) < 300);
  say(crew()[1], { t: 'emergency' }); say(crew()[1], { t: 'here' }); const a = e.alive(); say(a[0], { t: 'vote', to: a[1].id }); say(a[1], { t: 'vote', to: a[0].id }); run(T.talk); assert.equal(e.s.meet.out, null); assert.ok(e.s.meet.tie);
});
test('every way to win', () => {
  let g = game(4); g.say(g.crew()[0], { t: 'dead' }); assert.equal(g.e.s.phase, 'play'); g.say(g.crew()[0], { t: 'dead' }); assert.equal(g.e.s.win.side, 'imp');
  g = game(); for (const p of g.crew()) for (const t of p.tasks) g.say(p, { t: 'task', id: t.id }); assert.equal(g.e.s.win.side, 'crew');
  g = game(); g.run(600e3); assert.equal(g.e.s.win.side, 'imp'); assert.match(g.e.s.win.why, /Time/);
  g = game(5); g.say(g.crew()[0], { t: 'emergency' }); g.say(g.crew()[0], { t: 'here' }); const b = g.imps()[0]; g.e.alive().forEach((p) => g.say(p, { t: 'vote', to: b.id })); g.run(T.result); assert.equal(g.e.s.win.side, 'crew');
});
test('imposters cannot fake progress, and fake tasks still tick off', () => { const { e, imps, say } = game(); say(imps()[0], { t: 'task', id: 0 }); assert.equal(e.progress()[0], 0); assert.ok(imps()[0].tasks[0].done); });
test('ghosts finish tasks from the couch', () => { const { e, crew, say, run } = game(); const v = crew()[0]; say(v, { t: 'dead' }); say(v, { t: 'task', id: 0 }); assert.equal(e.progress()[0], 0); say(crew()[0], { t: 'report' }); say(v, { t: 'task', id: 0 }); assert.equal(e.progress()[0], 1); });
test('sabotage: cooldown, lights, oxygen needs three at once', () => {
  const { e, crew, imps, say, run } = game(); say(imps()[0], { t: 'sab', kind: 'lights' }); assert.equal(e.s.sab, null); run(T.firstSab); say(crew()[0], { t: 'sab', kind: 'lights' }); assert.equal(e.s.sab, null);
  say(imps()[0], { t: 'sab', kind: 'lights' }); assert.equal(e.pub().sab.kind, 'lights'); say(crew()[0], { t: 'emergency' }); assert.equal(e.s.phase, 'play'); run(T.lights); assert.equal(e.s.sab, null);
  run(T.sabCool); say(imps()[0], { t: 'sab', kind: 'oxy' }); const n = e.s.sab.n, [a, b, c] = crew(); for (const p of [a, b]) say(p, { t: 'hold', n, on: true }); say(a, { t: 'hold', n, on: true }); run(5000); assert.ok(e.s.sab, 'two is not enough'); say(c, { t: 'hold', n, on: true }); run(1000); say(c, { t: 'hold', n, on: false }); run(3000); assert.ok(e.s.sab); say(c, { t: 'hold', n, on: true }); run(2500); assert.equal(e.s.sab, null);
  run(T.sabCool); say(imps()[0], { t: 'sab', kind: 'oxy' }); run(T.oxy); assert.match(e.s.win.why, /oxygen/);
});
test('host phone asleep for 2 minutes costs nobody any time; refresh keeps the game', () => {
  const { c, e, imps, say, run } = game(); run(T.firstSab); say(imps()[0], { t: 'sab', kind: 'oxy' }); const left = e.s.clockEnd - c.t; c.t += 120e3; const f = new Engine(() => c.t, JSON.parse(JSON.stringify(e.s))); f.tick(); assert.equal(f.s.phase, 'play'); assert.ok(f.s.sab); assert.ok(Math.abs(f.s.clockEnd - c.t - left) < 300);
});
test('joining: same name gets a number, offline friend gets their seat back, latecomers wait, leaving does not stall a vote', () => {
  const { e, crew, say, run } = game(6); e.msg('x', { t: 'join', name: 'P1' }); assert.equal(e.by('x').name, 'P1 2'); assert.ok(e.by('x').wait); assert.equal(e.alive().length, 6);
  e.online('u2', false); const id = e.by('u2').id; e.msg('new', { t: 'join', name: 'p2' }); assert.equal(e.by('new').id, id);
  const k = crew()[0]; say(k, { t: 'emergency' }); say(k, { t: 'here' }); const a = e.alive(), gone = a.find((p) => p.role === 'crew' && p !== k); a.filter((p) => p !== gone).forEach((p) => say(p, { t: 'vote', to: 'skip' })); assert.equal(e.s.phase, 'talk'); e.kick(gone.id); assert.equal(e.s.phase, 'result');
  e.again(); assert.equal(e.s.players.length, 6); assert.ok(e.start());
});
test('every task has instructions and a game', () => { const src = readFileSync('src/sus/minis.js', 'utf8'); for (const m of MINIS) { assert.match(src, new RegExp(`\\b${m}: \\['`)); assert.match(src, new RegExp(`\\n  ${m}\\(box`)); } assert.ok(CURSES.length >= 12); });
