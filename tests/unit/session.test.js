import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { VERSION } from '../../src/core/sim.js';
import { memoryHub } from '../../src/net/hub.js';
import { createSession, lookup, roomKey } from '../../src/net/session.js';
const times = { silent: 600, turn: 400, away: 900, publish: 150, gap: 600 };
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what, ms = 6000) => { for (let t = 0; t < ms; t += 20) { if (f()) return; await zz(20); } assert.fail('timed out: ' + what); };
const all = [];
after(() => all.forEach((x) => x.close()));
async function phone(hub, id, code, o = {}) {
  const T = hub.phone(id), S = createSession({ T, name: o.name || 'P' + id, ch: o.ch, watch: o.watch, times: o.times || times });
  Object.assign(S, { T, views: 0, errs: [], state: '' });
  S.on('view', (v) => { S.views++; S.v = v; }); S.on('error', (e) => S.errs.push(e)); S.on('status', (t) => (S.state = t));
  let seq = 1; S.beat = !o.quiet && setInterval(() => S.input(`${seq++}|0|0|0|0|0`), 60);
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
  hub.store.set(roomKey('OLDD', 1) + '/host', 'x'); hub.store.set(roomKey('OLDD', 1) + '/public', JSON.stringify({ v: VERSION, at: 5 })); assert.equal(await lookup(hub.phone('q'), 'OLDD'), 'ended');
  P[0].die(); await until(() => P[1].ref, 'moved'); const z = await phone(hub, 'z', P[0].code); assert.equal(z.n, 2); await until(() => P[1].room.p.z, 'in');
});
test('phones that just sit in the lobby stay online', async () => {
  const hub = memoryHub(), o = { quiet: 1, times: { away: 2500 } }, a = await phone(hub, 'a', null, o); await phone(hub, 'b', a.code, o); await phone(hub, 'c', a.code, o);
  await until(() => a.room.seats.length === 3, 'in'); let off = 0; for (let i = 0; i < 60; i++) { if (!a.room.p.b.on || !a.room.p.c.on) off++; await zz(100); } assert.equal(off, 0);
});
test('name taken, then a new name: in', async () => {
  const { hub, P } = await table(3), bad = await phone(hub, 'x', P[0].code, { name: 'Pb' }); await until(() => bad.errs.includes('name-taken'), 'told'); bad.close();
  const ok = await phone(hub, 'x', P[0].code, { name: 'Fresh' }); await until(() => ok.room.p.x, 'in'); await zz(400); assert.deepEqual(ok.errs, []);
});
test('remembered character already taken: seated with another', async () => {
  const { hub, P } = await table(3), x = await phone(hub, 'x', P[0].code, { ch: P[0].room.p.a.ch }); await until(() => x.room.p.x, 'in'); await zz(300); assert.deepEqual(x.errs, []); assert.notEqual(x.room.p.x.ch, x.room.p.a.ch);
});
test('a phone dies while opening the next room: the game still goes on', async () => {
  const { hub, P } = await table(3); hub.store.set(roomKey(P[0].code, 2) + '/host', 'ghost'); P[0].die();
  await until(() => P[1].ref || P[2].ref, 'somebody took over', 12000); assert.equal(await lookup(hub.phone('q'), P[0].code), null);
  await until(() => P[1].n === P[2].n && P.slice(1).filter((p) => p.ref).length === 1 && P[1].room.seats.length === 3, 'together', 8000);
});
test('a hidden phone goes away and never referees', async () => {
  const { P } = await table(3); clearInterval(P[1].beat); P[1].sleep(true); await zz(1800); assert.equal(P[0].room.p.b.on, false);
  P[0].sleep(true); await until(() => P[2].ref, 'the visible one', 4000); assert.equal(P[2].n, 2); assert.ok(!P[1].ref);
  P[1].sleep(false); P[1].beat = setInterval(() => 0, 1e6); await until(() => P[1].n === 2 && P[2].room.p.b.on, 'welcome back');
});
test('CPUs are never asked to referee', async () => {
  const hub = memoryHub(), a = await phone(hub, 'a'); a.send({ t: 'cpu' }); a.send({ t: 'cpu' }); const b = await phone(hub, 'b', a.code);
  await until(() => a.room.p.b?.on, 'in'); a.send({ t: 'start' }); await until(() => b.v?.ph === 'reveal', 'started'); const t = Date.now(); a.die();
  await until(() => b.ref, 'b takes it', 3000); assert.ok(Date.now() - t < 1500, 'no waiting on CPUs'); assert.ok(b.room.p.cpu1.on);
});
test('a TV watches without a seat, never referees, and follows a handoff', async () => {
  const { hub, P } = await table(3), tv = await phone(hub, 'tv', P[0].code, { watch: true });
  P[0].send({ t: 'start' }); await until(() => tv.v?.w?.length === 2, 'sees the two who are not the Spook');
  assert.equal(tv.v.me, undefined); assert.equal(P[0].room.seats.length, 3);
  P[0].die(); await settled(P.slice(1), P[1]);
  await until(() => tv.n === 2 && tv.state === 'ok', 'moved along'); const n = tv.views; await until(() => tv.views > n + 5, 'still watching'); assert.ok(!tv.ref);
  P[1].die(); P[2].die(); await zz(2500); assert.ok(!tv.ref, 'even when nobody is left');
});
test('a player who becomes the TV gives up their seat', async () => {
  const { hub, P } = await table(4); P[3].close(); const tv = await phone(hub, 'd', P[0].code, { watch: true });
  await until(() => !P[0].room.p.d?.on, 'seat is empty'); await zz(600); assert.ok(!P[0].room.p.d?.on); assert.ok(!tv.ref);
});
test('reloading mid-round when your saved character was taken: no complaint', async () => {
  const { hub, P } = await table(3), x = await phone(hub, 'x', P[0].code, { ch: P[0].room.p.a.ch }); await until(() => x.room.p.x, 'in');
  P[0].send({ t: 'start' }); await until(() => x.v?.ph === 'reveal', 'started'); x.close();
  const x2 = await phone(hub, 'x', P[0].code, { ch: P[0].room.p.a.ch }); await until(() => x2.v, 'back'); await zz(400); assert.deepEqual(x2.errs, []);
});
test('name taken in a game you have to take over: told why', async () => {
  const hub = memoryHub(), a = await phone(hub, 'a', null, { name: 'Jo' }); a.sleep(true);
  const b = await phone(hub, 'b', a.code, { name: 'Jo' }); await until(() => b.errs.includes('name-taken'), 'told');
});
test('a TV whose owner was playing is not dealt back in when the referee reloads', async () => {
  const hub = memoryHub(), o = { times: { publish: 150, turn: 400 } }, a = await phone(hub, 'a', null, o), b = await phone(hub, 'b', a.code, o); await until(() => b.room.p.b, 'in');
  a.send({ t: 'mode', mode: 'ajr' }); a.send({ t: 'start' }); await until(() => b.v, 'started'); b.close();
  const tv = await phone(hub, 'b', a.code, { ...o, watch: true, quiet: 1 }); await until(() => tv.v, 'watching'); a.die();
  const a2 = await phone(hub, 'a', a.code, o); let on = 0; for (let i = 0; i < 100; i++) { if (a2.game?.p.b.on) on++; await zz(50); } assert.ok(a2.ref); assert.equal(on, 0); assert.ok(tv.views);
});
test('leaving while still getting in: nobody is seated', async () => {
  const hub = memoryHub(), a = await phone(hub, 'a'), b = createSession({ T: hub.phone('b'), name: 'Pb', times }), p = b.enter(a.code); b.close(); await p; await zz(400); assert.ok(!a.room.p.b);
});
test('a view left over from before you went away is not shown', async () => {
  const { P } = await table(3); P[0].send({ t: 'start' }); await until(() => P[1].room.clock > 3, 'under way'); const seen = []; P[1].on('view', (v) => seen.push(v.c));
  P[0].T.host(roomKey(P[0].code, 1)).send('b', JSON.stringify({ c: 0.5, ph: 'reveal' })); await until(() => seen.length > 3, 'views'); assert.ok(!seen.includes(0.5));
});
