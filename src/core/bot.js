// The CPU players, also used for tuning and tests. They only know what a phone would be shown, plus what they remember.
import { C } from './config.js';
import { doorsOf, spots, DISGUISES, FRONT, atFront, route, sees } from './map.js';
import { clear, distance, exit, steer, warm } from './nav.js';
import { viewFor, bandView } from './view.js';
import { step, input, skipping, shines } from './sim.js';
// How sharp a CPU Spook is: seconds to notice you in a new room, how often it follows you out, seconds to gloat after a catch, seconds to poke around an empty room, how often it goes to look at a freshly lit lantern, how often it heads for the open front door.
export const SPOOK = { look: 0.7, follow: 0.4, gloat: 2, search: 2.5, lure: 0.8, guard: 0.8 };
/** The same for one of the band. There are three, so each is easier to shake off. */
export const BANDMATE = { look: 1.8, follow: 0.1, gloat: 0.5, search: 3, lure: 0.2, guard: 0.2 };
const any = (a, rnd) => a[Math.floor(rnd() * a.length)];
const best = (a, f) => a.map((e) => [f(e), e]).sort((p, q) => q[0] - p[0])[0]?.[1];
/** What one CPU's thumbs do now, in the same form a phone sends. `m` is its memory. */
export function botInput(s, id, m, rnd = Math.random) {
  const v = viewFor(s, id),
    p = s.p[id];
  m.a ??= p.ca;
  m.b ??= p.cb;
  m.k ??= 0;
  const d = decide(v, m, s.round, rnd);
  const l = d ? Math.hypot(...d) || 1 : 1;
  return [(m.seq = Math.max(m.seq || 0, p.seq) + 1), ((d?.[0] || 0) / l).toFixed(2), ((d?.[1] || 0) / l).toFixed(2), m.a, m.b, m.k].join('|');
}
/** AJR mode: point each of the band somewhere. `mem` holds one memory each. */
export function bandThink(s, k, m, rnd = Math.random) {
  if (!s.band[k].pace) m.mark = null; // stopping to twitch isn't being stuck
  const d = decide(bandView(s, k), m, s.round, rnd),
    l = d ? Math.hypot(...d) || 1 : 1;
  s.band[k].in = d ? [d[0] / l, d[1] / l] : null;
}
/** Which way to walk, or null to stand still. */
function decide(v, m, round, rnd) {
  let d = null;
  if (v?.me && (v.ph === 'head' || v.ph === 'hunt')) {
    const [r, x, y] = v.me,
      now = v.c;
    if (m.round !== round || m.role !== v.role) Object.assign(m, { round, role: v.role, room: null, been: {}, spook: null, hot: 0, gloat: 0, seen: 0, lost: null, trail: null, lure: null, heard: 0 });
    if (m.room !== r) {
      const back = m.room !== null && doorsOf(r).find((e) => e.to === m.room);
      Object.assign(m, { room: r, since: now, back: back || null, door: null, goal: null, rest: now + rnd() * 0.5, slow: (v.mates ? BANDMATE : SPOOK).look * (1 + rnd()), strolls: Math.floor(rnd() * 3), think: 0, plan: 0 });
      m.been[r] = now;
    }
    const open = doorsOf(r).filter((e) => e !== m.back || now - m.since > C.doorNoReturn + 0.1),
      f = v.fake && v.role === 'live' ? { k: v.fake[0], x: v.fake[1], y: v.fake[2] } : null;
    if (v.role === 'mon') d = hunt(v, m, r, x, y, now, open, rnd);
    else if (v.role === 'live') d = survive(v, m, r, x, y, now, open, f, rnd);
    else {
      if (!m.goal || Math.hypot(m.goal[0] - x, m.goal[1] - y) < 12 || rnd() < 0.005) m.goal = [rnd() * 560 - 40, 60 + rnd() * 190];
      d = [m.goal[0] - x, m.goal[1] - y];
      if (v.ph === 'hunt' && v.cd?.[0] === 0 && rnd() < 0.01) rnd() < 0.5 ? m.a++ : m.b++;
    }
    // Pushing but going nowhere: whatever the plan was, it isn't working.
    if (d && v.role !== 'ghost') {
      if (!m.mark || m.mark[0] !== r || Math.hypot(m.mark[1] - x, m.mark[2] - y) > 6) m.mark = [r, x, y, now];
      else if (now - m.mark[3] > 0.6) (m.mark = null), (m.door = null), (m.jolt = now + 0.35), (m.way = rnd() * 6.283);
      // Or shuffling about on one spot for ages.
      if (!m.camp || m.camp[0] !== r || Math.hypot(m.camp[1] - x, m.camp[2] - y) > 18) m.camp = [r, x, y, now];
      else if (now - m.camp[3] > 4) (m.camp = null), (m.door = null), (m.goal = null), (m.jolt = now + 0.5), (m.way = rnd() * 6.283);
      if (now < m.jolt) d = [Math.cos(m.way), Math.sin(m.way)];
    } else m.mark = m.camp = null;
  }
  return d;
}
/** Out through the front door. */
const flee = (r, x, y, f) => (atFront(r, x, y) ? [0, -1] : steer(r, x, y, FRONT.x, FRONT.y + 2, f) || [FRONT.x - x, FRONT.y - y]);
function survive(v, m, r, x, y, now, open, f, rnd) {
  // everybody in the room who is after me, nearest first
  const foes = v.band ? v.band.map((b) => b.slice(1)).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)) : v.mon ? [v.mon] : [],
    mon = foes[0],
    speed = C.playerSpeed * (v.band ? C.bandEdge : C.monsterEdge),
    its = (q) => Math.min(...foes.map((f) => distance(r, f[0], f[1], q.x, q.y))) / speed;
  if (v.open && r === FRONT.room) {
    const to = distance(r, x, y, FRONT.x, FRONT.y + 2) / C.playerSpeed;
    if (!mon || v.safe || mon[4] || to < its({ x: FRONT.x, y: FRONT.y + 2 })) return flee(r, x, y, f);
  }
  if (mon) {
    m.seen ||= now + 0.2 + rnd() * 0.35; // takes a moment to react
    m.spook = { room: r, at: now };
    if (now >= m.seen) {
      m.hot = now + 3;
      if (!m.door || now > m.plan) {
        m.plan = now + 0.4;
        const mine = (q) => distance(r, x, y, q.x, q.y) / C.playerSpeed,
          jam = Math.max(0, C.doorNoReturn + 0.1 - (now - m.since));
        // Seconds to spare at each door, counting the wait for the one that jammed behind me.
        const spare = (e) => its(e) - Math.max(mine(e), e === m.back ? jam : 0);
        const d = best(doorsOf(r), (e) => Math.min(spare(e), 1) - mine(e) * 0.3 + (e === m.door ? 0.2 : 0));
        m.goal = null;
        m.door = d;
        if (spare(d) < 0.1 || (d === m.back && jam > mine(d) + 0.1)) {
          // Not yet: back off to wherever it needs longest to reach, as long as I get there first.
          const g = best(Array.from({ length: 16 }, () => any(spots(r), rnd)), (q) => {
            const a = its(q),
              b = mine(q);
            return (a - b > 0.15 ? 5 : 0) + a - b * 0.2;
          });
          m.goal = [g.x, g.y];
        }
      }
      return m.goal ? steer(r, x, y, ...m.goal, f) : exit(r, x, y, m.door, f);
    }
  } else {
    if (m.seen) (m.seen = 0), (m.goal = null);
    if (v.fake && v.pop) m.hot = now + 3;
  }
  const calm = open.filter((e) => !(m.spook && now - m.spook.at < 12 && e.to === m.spook.room)),
    leave = () => (m.door = best(calm.length ? calm : open, (e) => Math.min(40, now - (m.been[e.to] ?? -40)) + rnd() * 30)); // somewhere I haven't looked lately
  if (now < m.hot) return exit(r, x, y, m.door && open.includes(m.door) ? m.door : (m.door = best(calm.length ? calm : open, (e) => -distance(r, x, y, e.x, e.y) - rnd() * 90)), f); // it's right behind me
  if (v.bt.length && v.bat < 0.75) {
    const b = best(v.bt, (q) => -distance(r, x, y, ...q));
    return steer(r, x, y, ...b, f);
  }
  if (v.open) {
    const d = route(r, FRONT.room);
    if (d && calm.includes(d)) return exit(r, x, y, (m.door = d), f);
  }
  const l = v.lt.find((q) => q[2] < 1);
  if (l && v.lit && v.ph === 'hunt') {
    // stand off a little and hold the light on it
    const me = { room: r, x, y, d: v.me[3], lit: 1 },
      at = { room: r, x: l[0], y: l[1] };
    if (Math.hypot(l[0] - x, (l[1] - y) * 1.39) < 70 && sees(r, x, y, l[0], l[1])) return shines(me, at) ? null : [l[0] - x, (l[1] - y) * 1.39];
    return steer(r, x, y, l[0], l[1], f);
  }
  if (m.door) return exit(r, x, y, m.door, f);
  if (m.goal) {
    if (Math.hypot(m.goal[0] - x, m.goal[1] - y) > 6) return steer(r, x, y, ...m.goal, f);
    m.goal = null;
    m.rest = now + (v.near ? 0.2 : 0.3 + rnd() * 1.8);
  }
  if (now < m.rest) return null;
  // It's next door, and I can't tell which side. Usually better to sit tight.
  if (v.near === 1 && rnd() < 0.7) return (m.rest = now + 0.6 + rnd()), null;
  if (m.strolls-- <= 0 || v.bat < 0.35) return exit(r, x, y, leave(), f);
  const g = best([0, 1, 2].map(() => any(spots(r), rnd)), (q) => Math.min(...doorsOf(r).map((e) => Math.hypot(e.x - q.x, e.y - q.y)))); // not right by a door
  m.goal = [g.x, g.y];
  return steer(r, x, y, ...m.goal, f);
}
function hunt(v, m, r, x, y, now, open, rnd) {
  if (v.ph !== 'hunt') return null;
  const skill = v.mates ? BANDMATE : SPOOK;
  const prey = v.who.filter((w) => !w[6]);
  for (const e of v.ev) if (e.k === 'lamp' && e.n > m.heard) (m.heard = e.n), rnd() < skill.lure && e.room !== r && (m.lure = e.room);
  if (m.lure === r) m.lure = null;
  if (v.hid !== undefined) {
    const close = prey.some((w) => Math.hypot(w[1] - x, (w[2] - y) * 1.4) < 42);
    m.until ??= now + 8 + rnd() * 12;
    if (!m.popped && (close || now > m.until)) m.b++, (m.popped = 1);
    return null;
  }
  m.until = undefined;
  m.popped = 0;
  if (v.stun) return (m.gloat = now + skill.gloat), null;
  if (now < m.gloat) return null;
  if (prey.length) {
    const t = best(prey, (w) => -distance(r, x, y, w[1], w[2]) + (w[0] === m.prey ? 40 : 0)),
      far = Math.hypot(t[1] - x, t[2] - y),
      lead = t[4] ? Math.min(16, far * 0.25) : 0,
      to = [t[1] + Math.cos(t[3]) * lead, t[2] + Math.sin(t[3]) * lead * C.depth]; // a little ahead of it
    m.prey = t[0];
    m.lost = [t[1], t[2], t[3]];
    m.door = null;
    if (now - m.since < m.slow) return null;
    // Somebody pushing at the furniture isn't about to come out the other side.
    return steer(r, x, y, ...(clear(r, t[1], t[2], ...to) ? to : [t[1], t[2]]));
  }
  if (m.lost) {
    // it was just here: follow it out of the nearest door
    if (rnd() < skill.follow) m.door = best(open, (e) => -Math.hypot(e.x - m.lost[0], (e.y - m.lost[1]) * 1.4));
    else m.think = 0;
    m.lost = null;
  }
  if (v.sniff?.length) {
    const t = v.sniff.reduce((a, b) => (b[3] < a[3] ? b : a));
    m.door = best(open, (e) => -Math.hypot(e.x - t[0] - Math.cos(t[2]) * 12, (e.y - t[1] - Math.sin(t[2]) * 9) * 1.4));
  }
  if (m.door) return exit(r, x, y, m.door);
  if (!m.think) {
    // a look around before moving on
    m.think = 1;
    m.goal = null;
    m.poke = now + skill.search * (0.5 + rnd());
    const roll = rnd();
    if (v.cd[0] === 0 && roll < 0.5) return m.a++, null;
    if (v.cd[1] === 0 && roll < 0.68) {
      const g = any(spots(r), rnd);
      m.goal = [g.x, g.y];
      m.pose = 1;
    }
  }
  if (m.goal) {
    if (Math.hypot(m.goal[0] - x, m.goal[1] - y) > 6) return steer(r, x, y, ...m.goal);
    m.goal = null;
    if (m.pose) return (m.pose = 0), (m.k = Math.floor(rnd() * DISGUISES.length)), m.b++, null;
  }
  if (now < m.poke) {
    const g = any(spots(r), rnd);
    m.goal = [g.x, g.y];
    return steer(r, x, y, ...m.goal);
  }
  const to = v.open && r !== FRONT.room && rnd() < skill.guard ? FRONT.room : m.lure,
    way = to !== null && to !== undefined && route(r, to);
  m.door = way && open.includes(way) ? way : best(open, (e) => Math.min(40, now - (m.been[e.to] ?? -40)) + rnd() * 25 - (v.mates?.includes(e.to) ? 30 : 0)); // the band spreads out
  return exit(r, x, y, m.door);
}
/** Move the whole game on by dt, CPUs included. `brain` is a plain object the referee keeps; a new referee can start with an empty one. */
export function advance(s, brain, dt) {
  const one = (d) => {
    brain.n = (brain.n || 0) + 1;
    if (brain.n <= 9) warm(brain.n - 1);
    if (s.pause > 0) return step(s, d); // nothing they press counts until the lights come back
    // each thinks 7 times a second, taking turns
    for (const [i, id] of s.seats.entries()) if (s.p[id].cpu && (brain.n + i) % 4 === 0) input(s, id, botInput(s, id, (brain[id] ??= {})));
    for (let k = 0; k < s.band.length; k++) if ((brain.n + k) % 4 === 0) bandThink(s, k, (brain['band' + k] ??= {}));
    step(s, d);
  };
  for (; dt > 0; dt -= 0.034) one(Math.min(dt, 0.034));
  for (let i = 0; i < 120 && skipping(s); i++) one(0.033);
}
