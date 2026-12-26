import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOMS, KINDS, DISGUISES, FLOOR, doorsOf, doorAt, arrive, move, free, spots, fit, route, stride, through } from '../../src/core/map.js';
const all = ROOMS.map((_, i) => i);
function flood(r, x, y) {
  // walks with the real mover, 4 px at a time
  const seen = new Map(), q = [[x, y]], k = (a, b) => Math.round(a) + ',' + Math.round(b);
  seen.set(k(x, y), [x, y]);
  while (q.length) {
    const [a, b] = q.pop();
    for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
      const m = move(r, a, b, dx, dy), key = k(m.x, m.y);
      if (!seen.has(key)) seen.set(key, [m.x, m.y]), q.push([m.x, m.y]);
    }
  }
  return [...seen.values()];
}
test('nine rooms, all known furniture, inside the floor', () => {
  assert.equal(ROOMS.length, 9);
  assert.equal(DISGUISES.length, 6);
  for (const r of ROOMS) for (const i of r.items) {
    assert.ok(KINDS[i.k], i.k);
    assert.ok(i.x > FLOOR.x0 - 10 && i.x < FLOOR.x1 + 10 && i.y <= FLOOR.y1, r.name + i.k);
  }
});
test('furniture in a room never overlaps', () => {
  for (const r of ROOMS) r.items.forEach((a, n) => r.items.slice(n + 1).forEach((b) => {
    const A = KINDS[a.k], B = KINDS[b.k];
    assert.ok(Math.abs(a.x - b.x) >= (A.w + B.w) / 2 - 1 || a.y - A.d >= b.y || b.y - B.d >= a.y, `${r.name}: ${a.k} ${a.x} / ${b.k} ${b.x}`);
  }));
});
test('every kind of disguise is a piece people really see, in several rooms', () => {
  for (const k of DISGUISES) assert.ok(ROOMS.filter((r) => r.items.some((i) => i.k === k)).length >= 3, k);
});
test('doors go both ways and passages join opposite corners', () => {
  for (const r of all) for (const d of doorsOf(r)) assert.ok(doorsOf(d.to).some((e) => e.to === r && (e.side === 'trap') === (d.side === 'trap')));
  const trap = (r) => doorsOf(r).find((d) => d.side === 'trap')?.to;
  assert.equal(ROOMS[trap(0)].name, 'Dining Room');
  assert.equal(ROOMS[trap(2)].name, 'Trophy Room');
});
test('every door and battery spot can be walked to from every door', () => {
  for (const r of all) for (const d of doorsOf(r)) {
    const back = doorsOf(d.to).find((e) => e.to === r && (e.side === 'trap') === (d.side === 'trap'));
    const a = arrive(back);
    assert.equal(a.room, r);
    assert.ok(free(r, a.x, a.y), ROOMS[r].name + ' arrival ' + d.side);
    assert.equal(doorAt(r, a.x, a.y), null, 'arrival is clear of the door');
    const pts = flood(r, a.x, a.y);
    for (const e of doorsOf(r)) assert.ok(pts.some(([x, y]) => doorAt(r, x, y) === e), `${ROOMS[r].name}: ${d.side} to ${e.side}`);
    assert.ok(spots(r).length > 20, ROOMS[r].name + ' ' + spots(r).length);
    for (const s of spots(r)) assert.ok(pts.some(([x, y]) => Math.abs(x - s.x) < 5 && Math.abs(y - s.y) < 5), ROOMS[r].name + JSON.stringify(s));
  }
});
test('a sloppy push at a door still goes through', () => {
  const OUT = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
  for (const r of all) for (const d of doorsOf(r).filter((e) => e.side !== 'trap')) for (const off of [-34, -20, 0, 20, 34]) {
    const [ox, oy] = OUT[d.side];
    let p = { x: d.x + (oy ? off : -ox * 12), y: d.y + (oy ? -oy * 8 : off) };
    if (!free(r, p.x, p.y)) continue;
    let n = 0;
    while (n < 30 && !through(r, p.x, p.y, ox, oy)) (p = stride(r, p.x, p.y, ox * 2.6, oy * 1.87)), n++;
    assert.ok(n < 30, `${ROOMS[r].name} ${d.side} from ${off}`);
  }
});
test('running past a door along the wall does not take it, and trapdoors work all over the picture', () => {
  const n = doorsOf(4).find((d) => d.side === 'n');
  assert.equal(through(4, n.x, n.y, 1, 0), null);
  assert.equal(through(4, n.x, n.y, 0, -1), n);
  const t = doorsOf(0).find((d) => d.side === 'trap');
  for (const [x, y] of [[-15, 0], [15, 5], [0, -13]]) assert.equal(through(0, t.x + x, t.y + y, 1, 0), t);
});
test('walking never ends in furniture or outside', () => {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const r of all) {
    let { x, y } = spots(r)[0];
    for (let i = 0; i < 3000; i++) {
      ({ x, y } = move(r, x, y, (rnd() - 0.5) * 30, (rnd() - 0.5) * 30));
      assert.ok(free(r, x, y) && x >= FLOOR.x0 && x <= FLOOR.x1 && y >= FLOOR.y0 && y <= FLOOR.y1);
    }
  }
});
test('a disguise fits somewhere near most places, never over a door', () => {
  for (const r of all) for (const k of DISGUISES) {
    const S = spots(r), got = S.filter((p) => fit(r, k, p.x, p.y));
    assert.ok(got.length / S.length > 0.7, `${ROOMS[r].name} ${k} ${got.length}/${S.length}`);
  }
  const d = doorsOf(4)[0], f = fit(4, 'plant', d.x, d.y + 3);
  if (f) assert.ok(Math.hypot(f.x - d.x, f.y - d.y) > 14);
});
test('route finds the next door', () => {
  assert.equal(route(0, 1).to, 1);
  assert.equal(route(0, 8).side, 'trap');
  assert.equal(route(3, 3), null);
});
