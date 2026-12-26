import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { memoryHub } from '../../src/net/hub.js';
import { createSession, lookup, roomKey } from '../../src/net/session.js';
const times = { silent: 600, turn: 400, away: 900, publish: 150, gap: 600 };
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, ms = 6000) => { for (let t = 0; t < ms; t += 20) { if (f()) return; await zz(20); } assert.fail('timed out: ' + what); };
const all = [];
after(() => all.forEach((x) => x.close()));
async function phone(hub, id, code) {
  const T = hub.phone(id), S = createSession({ T, name: 'P' + id, times });
  Object.assign(S, { T, views: 0, errs: [], state: '' });
  S.on('view', (v) => { S.views++; S.v = v; }); S.on('error', (e) => S.errs.push(e)); S.on('status', (t) => (S.state = t));
  let seq = 1; S.beat = setInterval(() => S.input(`${seq++}|0|0|0|0|0`), 60);
  const c0 = S.close; S.close = () => (clearInterval(S.beat), c0()); S.die = () => (clearInterval(S.beat), S.T.setOnline(false), S.T.online = () => false, S.sleep(true));
  all.push(S);
  code ? await S.enter(code) : await S.create();
  return S;
}
async function table(n) {
  const hub = memoryHub(), a = await phone(hub, 'a'), P = [a];
  for (const id of 'bcdefgh'.slice(0, n - 1)) P.push(await phone(hub, id, a.code));
  await until(() => P.every((p) => p.room?.seats.length === n), 'everyone seated');
  return { hub, P };
}
const settled = (P, ref) => until(() => P.every((p) => p.n === ref.n && p.room.n === ref.n && p.state === 'ok') && ref.ref && P.filter((p) => p.ref).length === 1, 'settled');
test('join, start, everyone gets their own view', async () => {
  const { P } = await table(4); P[1].send({ t: 'start' }); await until(() => P[1].errs.includes('owner'), 'told no');
  P[0].send({ t: 'start' }); await until(() => P.every((p) => p.v?.ph === 'reveal'), 'reveal');
  assert.equal(P.filter((p) => p.v.role === 'mon').length, 1);
  const v = P[2].views; await zz(500); assert.ok(P[2].views - v >= 5);
});
test('same character: first wins, second is told', async () => {
  const { P } = await table(3); P[1].send({ t: 'ch', ch: 'mort' }); P[2].send({ t: 'ch', ch: 'mort' });
  await until(() => P[2].errs.includes('taken'), 'told'); assert.equal(P[0].room.p.b.ch, 'mort');
});
test('referee vanishes mid-round: the first backup carries on where it was', async () => {
  const { P } = await table(4); P[0].send({ t: 'start' }); await until(() => P[3].v?.ph === 'reveal', 'started'); await zz(500);
  const mon = P[1].room.mon, clock = P[1].room.clock; P[0].die();
  await settled(P.slice(1), P[1]); assert.equal(P[1].n, 2);
  assert.equal(P[1].room.mon, mon); assert.ok(P[1].room.clock >= clock); await until(() => P[2].v.pause === undefined, 'unpaused', 5000);
});
test('referee says it is leaving: handoff without waiting for silence', async () => {
  const { P } = await table(3), t = Date.now(); P[0].sleep(true);
  await until(() => P[1].ref, 'took over'); assert.ok(Date.now() - t < times.silent);
});
test('first backup is gone too: the second takes it', async () => {
  const { P } = await table(4); P[1].die(); P[0].die(); await settled(P.slice(2), P[2]);
});
test('old referee comes back as a normal player and is still the owner', async () => {
  const { P } = await table(3); P[0].sleep(true); await until(() => P[1].ref, 'took over'); await zz(300);
  P[0].sleep(false); await settled(P, P[1]); await until(() => P[1].room.p.a.on, 'back'); assert.equal(P[1].room.owner, 'a'); assert.equal(P[1].room.seats.length, 3);
});
test('creator alone in the lobby hides the page: a friend can still get in', async () => {
  const hub = memoryHub(), a = await phone(hub, 'a'); a.sleep(true); await zz(300);
  assert.equal(await lookup(hub.phone('q'), a.code), null);
  const b = await phone(hub, 'b', a.code); await until(() => b.ref && b.room.p.b?.on, 'friend is in');
  a.sleep(false); await settled([a, b], b); await until(() => b.room.p.a.on && b.room.seats.length === 2, 'both');
});
test('creator hides the page alone and comes back: still running', async () => {
  const hub = memoryHub(), a = await phone(hub, 'a'); a.sleep(true); await zz(900); a.sleep(false); await zz(100); assert.ok(a.ref && a.n === 1);
  const b = await phone(hub, 'b', a.code); await until(() => a.room.seats.length === 2, 'joined'); assert.ok(!b.ref);
});
test('a phone that lost Wi-Fi does not steal the job when it returns', async () => {
  const { P } = await table(3); P[1].T.setOnline(false); await zz(1600); assert.equal(P[1].state, 'offline'); P[1].T.setOnline(true); await zz(1500);
  assert.ok(P[0].ref && !P[1].ref && P[0].n === 1); await until(() => P[0].room.p.b.on && P[1].state === 'ok', 'back');
});
test('a frozen phone that wakes up does not steal the job', async () => {
  const { P } = await table(3), t = Date.now(); while (Date.now() - t < 900); await zz(1200); assert.ok(P[0].ref); assert.equal(P[0].n, 1);
});
test('referee reloads the page and keeps the game', async () => {
  const { hub, P } = await table(3); P[0].die(); const a2 = await phone(hub, 'a', P[1].code);
  await until(() => [a2, P[1], P[2]].filter((p) => p.ref).length === 1 && a2.room.seats.length === 3 && P[1].n === a2.n, 'one referee');
});
test('typing a code: unknown, old, or after handoffs', async () => {
  const { hub, P } = await table(3); assert.equal(await lookup(hub.phone('q'), 'ZZZZ'), 'nogame');
  hub.store.set(roomKey('OLDD', 1) + '/host', 'x'); hub.store.set(roomKey('OLDD', 1) + '/public', JSON.stringify({ v: 1, at: 5 })); assert.equal(await lookup(hub.phone('q'), 'OLDD'), 'ended');
  P[0].die(); await until(() => P[1].ref, 'moved'); const z = await phone(hub, 'z', P[0].code); assert.equal(z.n, 2); await until(() => P[1].room.p.z, 'in');
});
