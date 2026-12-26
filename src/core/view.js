// What one phone is allowed to see right now. Kept small: it goes out 15 times a second.
import { C } from './config.js';
import { doorsOf, route, arrive } from './map.js';
import { isGhost, living, skipping, lampsLit } from './sim.js';
const R = (n) => Math.round(n * 10) / 10;
/** How far on foot from me to somebody, through the doors, and which side to hear them on. */
function walkTo(me, b) {
  let { room, x, y } = me,
    far = 0,
    pan = null;
  for (let n = 0; room !== b.room && n < 6; n++) {
    const d = route(room, b.room);
    if (!d) return [1e9, 0];
    far += Math.hypot(d.x - x, (d.y - y) * 1.4) + (d.side === 'trap' ? 600 : 0); // a trapdoor is a shortcut, but it muffles the sound
    pan ??= d.x - x;
    ({ room, x, y } = arrive(d));
  }
  return [far + Math.hypot(b.x - x, (b.y - y) * 1.4), Math.max(-0.7, Math.min(0.7, (pan ?? b.x - me.x) / 240))];
}
/** AJR mode: how loud the song is for somebody standing here, 0 to 1, and from which side. A faint thump through the walls; clear only once one of them is in the room. */
export function loudness(s, me) {
  const [far, pan] = s.band.map((b) => walkTo(me, b)).sort((a, b) => a[0] - b[0])[0];
  const loud = s.band.some((b) => b.room === me.room) ? 0.35 + 0.45 * Math.max(0, 1 - far / 420) : 0.07 * Math.max(0, 1 - far / C.bandEar);
  return [+loud.toFixed(3), +pan.toFixed(2)];
}
const bandIn = (s, room) => s.band.flatMap((b, k) => (b.room === room ? [[k, R(b.x), R(b.y), b.d, b.mv, s.clock < b.stun ? 1 : 0]] : []));
const nextDoor = (room, to) => doorsOf(room).some((d) => d.side !== 'trap' && d.to === to);
/** What one of the band knows: the same things a phone would show the Spook, plus where the other two are. */
export function bandView(s, k) {
  const b = s.band[k];
  return {
    c: s.clock, ph: s.ph, role: 'mon', cd: [9, 9], me: [b.room, b.x, b.y, b.d, b.mv],
    who: living(s).filter((i) => s.p[i].room === b.room).map((i) => [s.seats.indexOf(i), s.p[i].x, s.p[i].y, s.p[i].d, s.p[i].mv, 0, 0]),
    ev: s.ev.filter((e) => !e.to), stun: s.clock < b.stun, open: s.open, mates: s.band.filter((o) => o !== b).map((o) => o.room),
  };
}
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
  if (s.mode) {
    v.band = bandIn(s, room);
    v.th = loudness(s, me);
    v.near = s.ph !== 'hunt' ? 0 : v.band.length ? 2 : s.band.some((b) => nextDoor(room, b.room)) ? 1 : 0;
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
    if (s.ph === 'hunt' && m && !s.fake) v.near = m.room === room ? 2 : nextDoor(room, m.room) ? 1 : 0;
  }
  return v;
}

const PUBLIC = ['caught', 'knock', 'lamp', 'open', 'escaped'];
/** What a TV in the room may show. Never anything that places the Spook: no Spook, no band in AJR mode, no disguise, and no ghosts, who like to hang around it. Unlit lanterns stay secret too. */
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
