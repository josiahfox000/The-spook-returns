// What one phone is allowed to see right now. Kept small: it goes out 15 times a second.
import { C } from './config.js';
import { doorsOf } from './map.js';
import { isGhost, living, skipping, lampsLit } from './sim.js';
const R = (n) => Math.round(n * 10) / 10;
export function viewFor(s, id) {
  const me = s.p[id];
  if (!me) return null;
  const mon = id === s.mon,
    ghost = isGhost(s, id);
  const v = { c: +s.clock.toFixed(3), ph: s.ph, pt: R(s.pt), role: mon ? 'mon' : ghost ? 'ghost' : 'live', left: living(s).length, seq: me.seq };
  if (s.pause > 0) v.pause = R(s.pause);
  if (skipping(s)) v.skip = 1;
  v.ev = s.ev.filter((e) => !e.to || e.to === id).map(({ at, to, ...e }) => e);
  if (s.ph !== 'head' && s.ph !== 'hunt' && s.ph !== 'reveal') return v;
  v.me = [me.room, R(me.x), R(me.y), me.d, me.mv];
  const room = me.room,
    m = s.p[s.mon];
  // seat, x, y, facing, walking, light on, ghost
  v.who = s.seats
    .filter((i) => i !== id && i !== s.mon && s.p[i].room === room && (s.p[i].alive || (ghost && s.p[i].on)))
    .map((i) => {
      const p = s.p[i];
      return [s.seats.indexOf(i), R(p.x), R(p.y), p.d, p.mv, p.lit ? 1 : 0, p.alive ? 0 : 1];
    });
  if (s.ph === 'hunt' && m && m.room === room && !s.fake) v.mon = [R(m.x), R(m.y), m.d, m.mv, s.clock < s.stun ? 1 : 0];
  if (s.fake && s.fake.room === room) {
    v.fake = [s.fake.k, s.fake.x, s.fake.y];
    if (s.pop) v.pop = 1;
  }
  v.bt = s.batts.filter((b) => b.room === room).map((b) => [b.x, b.y]);
  v.lan = [lampsLit(s), s.need];
  if (s.open) v.open = 1;
  if (me.esc) v.out = 1;
  v.lt = s.lamps.filter((l) => l.room === room).map((l) => [l.x, l.y, +l.p.toFixed(2)]);
  if (s.flick[room] > s.clock) v.flick = 1;
  if (mon) {
    v.cd = [R(Math.max(0, s.sniffOk - s.clock)), R(Math.max(0, s.hideOk - s.clock))];
    if (s.fake) v.hid = R(Math.max(0, C.hideMax - (s.clock - s.hideAt)));
    if (s.clock < s.stun) v.stun = 1;
    if (s.clock - s.sniffAt < C.sniffShow) v.sniff = s.trail.filter((t) => t.room === room).slice(-90).map((t) => [t.x, t.y, t.d, R(s.clock - t.at)]);
  } else {
    if (ghost) v.cd = [R(Math.max(0, me.wait - s.clock))];
    else {
      v.bat = +me.bat.toFixed(3);
      v.lit = me.lit ? 1 : 0;
      if (s.clock < me.safe) v.safe = 1;
    }
    // footsteps carry one room, and stop when it hides
    if (s.ph === 'hunt' && m && !s.fake) v.near = m.room === room ? 2 : doorsOf(room).some((d) => d.side !== 'trap' && d.to === m.room) ? 1 : 0;
  }
  return v;
}

const PUBLIC = ['caught', 'knock', 'lamp', 'open', 'escaped'];
/** What a TV in the room may show. Never anything that places the Spook: no Spook, no disguise, and no ghosts, who like to hang around it. Unlit lanterns stay secret too. */
export function tvFor(s) {
  const v = { c: +s.clock.toFixed(3), ph: s.ph, pt: R(s.pt), left: living(s).length };
  if (s.pause > 0) v.pause = R(s.pause);
  v.ev = s.ev.filter((e) => PUBLIC.includes(e.k)).map(({ at, to, ...e }) => e);
  if (s.ph !== 'head' && s.ph !== 'hunt' && s.ph !== 'reveal') return v;
  // seat, room, x, y, facing, walking, light on
  v.w = living(s).map((i) => {
    const p = s.p[i];
    return [s.seats.indexOf(i), p.room, R(p.x), R(p.y), p.d, p.mv, p.lit ? 1 : 0];
  });
  v.lt = s.lamps.filter((l) => l.p >= 1).map((l) => [l.room, l.x, l.y]);
  v.lan = [lampsLit(s), s.need];
  if (s.open) v.open = 1;
  return v;
}
