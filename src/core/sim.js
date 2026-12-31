// The rules. `s` is plain data, so a checkpoint is just JSON and any phone can pick the game up.
import { C, CHARS, BAND } from './config.js';
import { ROOMS, DISGUISES, FRONT, through, arrive, stride, spots, fit, sees, atFront } from './map.js';
export const VERSION = 4;
export function newGame(code, owner, seed = 1) {
  return { v: VERSION, code, owner, ref: owner, rng: seed >>> 0 || 1, clock: 0, ph: 'lobby', pt: 0, pause: 0, seats: [], p: {}, order: [], defer: {}, round: 0, rounds: 0, mode: '', band: [], mon: null, note: '', fake: null, pop: 0, batts: [], pend: [], lamps: [], lampPend: [], need: 0, open: 0, flick: {}, trail: [], ev: [], evn: 0 };
}
function rnd(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
const emit = (s, k, o = {}) => s.ev.push({ n: ++s.evn, at: s.clock, k, ...o });
const active = (s) => s.ph === 'reveal' || s.ph === 'head' || s.ph === 'hunt';
export const online = (s) => s.seats.filter((id) => s.p[id].on);
/** Here, or gone so briefly that we act as if they were. */
const around = (s, id) => !!s.p[id] && (s.p[id].on || s.clock - s.p[id].off <= C.dropGrace);
export const living = (s) => s.seats.filter((id) => s.p[id].alive && id !== s.mon);
export const isGhost = (s, id) => id !== s.mon && !s.p[id].alive;
export const cleanName = (n) =>
  String(n ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12)
    .trim();

const NEW = { on: true, off: 0, score: 0, gain: 0, caught: 0, alive: false, room: 4, x: 240, y: 180, d: 0, mv: 0, lit: false, bat: 1, safe: 0, safeOk: 0, noBack: null, wait: 0, seq: 0, in: null, ca: 0, cb: 0, h: [] };
const spare = (s) => CHARS.find((c) => !s.seats.some((i) => s.p[i].ch === c.id))?.id;
const dress = (p, ch) => Object.assign(p, { ch, name: 'CPU ' + CHARS.find((c) => c.id === ch).short });
/** People come first: a CPU wearing this character changes into another. */
function yieldTo(s, ch, other) {
  const c = s.seats.find((i) => s.p[i].cpu && s.p[i].ch === ch);
  if (c && other) dress(s.p[c], other);
}
/** The host adds a computer player in the lobby. */
export function addCpu(s, by) {
  if (s.ph !== 'lobby' || !s.p[by]) return 'no';
  if (!mayStart(s, by)) return 'owner';
  if (s.seats.length >= C.maxPlayers) return 'full';
  let k = 1;
  while (s.p['cpu' + k]) k++;
  s.p['cpu' + k] = dress({ ...NEW, h: [], cpu: 1 }, spare(s));
  s.seats.push('cpu' + k);
  return null;
}
export function dropCpu(s, by, id) {
  if (s.ph !== 'lobby' || !s.p[by] || !s.p[id]?.cpu) return 'no';
  if (!mayStart(s, by)) return 'owner';
  removeSeat(s, id);
  return null;
}
function removeSeat(s, id) {
  delete s.p[id];
  s.seats = s.seats.filter((i) => i !== id);
}
/** The host picks who does the hunting: one of us ('') or the band ('ajr'). */
export function setMode(s, by, mode) {
  if (s.ph !== 'lobby' || !s.p[by]) return 'no';
  if (!mayStart(s, by)) return 'owner';
  s.mode = mode === 'ajr' ? 'ajr' : '';
  return null;
}
/** The band are CPUs, so even one person can play. */
export const fewest = (s) => (s.mode ? 1 : C.minPlayers);
/** Every person is out and only CPUs are still playing. */
export const skipping = (s) => s.ph === 'hunt' && s.idle > C.skipAfter;
/** Add a player, or bring one back. Returns why not, or null. */
export function join(s, id, { name, ch } = {}) {
  const old = s.p[id];
  if (old) {
    presence(s, id, true);
    return ch && ch !== old.ch ? choose(s, id, ch) : null;
  }
  name = cleanName(name);
  if (!name) return 'name';
  const extra = s.ph === 'lobby' && s.seats.length >= C.maxPlayers && s.seats.findLast((i) => s.p[i].cpu);
  if (s.seats.length >= C.maxPlayers && !extra) return 'full';
  if (s.seats.some((i) => s.p[i].name.toLowerCase() === name.toLowerCase())) return 'name-taken';
  if (extra) removeSeat(s, extra);
  if (s.ph === 'lobby') yieldTo(s, ch, spare(s));
  const used = s.seats.map((i) => s.p[i].ch);
  if (used.includes(ch) || !CHARS.some((c) => c.id === ch)) ch = CHARS.find((c) => !used.includes(c.id)).id;
  s.seats.push(id);
  s.p[id] = { ...NEW, name, ch, h: [] };
  if (!s.mode && s.ph !== 'lobby' && s.ph !== 'over') s.order.push(id), s.rounds++; // came late: haunts this round, plays the next
  return null;
}
export function choose(s, id, ch) {
  if (s.ph !== 'lobby' || !s.p[id] || !CHARS.some((c) => c.id === ch)) return 'no';
  yieldTo(s, ch, s.p[id].ch);
  if (s.seats.some((i) => i !== id && s.p[i].ch === ch)) return 'taken';
  s.p[id].ch = ch;
  return null;
}
export function presence(s, id, on) {
  const p = s.p[id];
  if (!p || p.on === on) return;
  p.on = on;
  p.off = s.clock;
  if (!on) p.in = null;
}
const mayStart = (s, id) => id === s.owner || !s.p[s.owner]?.on;
/** Begin a game. Returns why not, or null. */
export function start(s, id) {
  if (s.ph !== 'lobby' || !s.p[id]) return 'no';
  if (!mayStart(s, id)) return 'owner';
  const on = online(s);
  if (on.length < fewest(s)) return 'few';
  for (const i of s.seats) s.p[i].score = s.p[i].caught = s.p[i].gain = 0;
  s.order = s.seats.filter((i) => around(s, i));
  for (let i = s.order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd(s) * (i + 1));
    [s.order[i], s.order[j]] = [s.order[j], s.order[i]];
  }
  if (s.mode) s.order = Array.from({ length: C.bandRounds }, (_, i) => i); // nobody takes turns, so just count rounds
  s.defer = {};
  s.round = 0;
  s.rounds = s.order.length;
  nextRound(s);
  return null;
}
export function again(s, id) {
  if (s.ph !== 'over' || !s.p[id]) return 'no';
  phase(s, 'lobby');
  s.mon = null;
  return null;
}
function phase(s, ph) {
  s.ph = ph;
  s.pt = 0;
}
function nextRound(s) {
  s.mon = null;
  s.note = '';
  s.band = [];
  const more = s.mode && s.order.length > 0;
  if (s.mode) s.order.shift();
  else while (s.order.length) {
    const id = s.order.shift();
    if (around(s, id)) {
      s.mon = id;
      break;
    }
    if (s.p[id] && !s.defer[id] && s.order.some((o) => around(s, o))) (s.defer[id] = 1), s.order.push(id);
    else s.rounds--;
  }
  if (s.mode ? !more || !s.seats.some((id) => around(s, id) && !s.p[id].cpu) : !s.mon || s.seats.filter((id) => around(s, id)).length < 2) {
    s.mon = null;
    return phase(s, 'over');
  }
  s.round++;
  Object.assign(s, { fake: null, pop: 0, hideAt: 0, hideOk: 0, sniffAt: -99, sniffOk: 0, stun: 0, idle: 0, beat: 0, flick: {}, trail: [], pend: [], lamps: [], lampPend: [], open: 0, ev: [], swing: 0 });
  const S = spots(4),
    used = [];
  for (const id of s.seats) {
    const p = s.p[id];
    p.gain = 0;
    p.caught = 0;
    p.esc = 0;
    p.alive = around(s, id);
    let at = { x: 240, y: 170 };
    if (id !== s.mon)
      for (let n = 0; n < 40; n++) {
        at = pick(s, S);
        if (used.every((u) => Math.hypot(u.x - at.x, u.y - at.y) > 28)) break;
      }
    used.push(at);
    Object.assign(p, { room: 4, x: at.x, y: at.y, d: Math.PI / 2, mv: 0, lit: p.alive && id !== s.mon, bat: 1, safe: 0, safeOk: 0, noBack: null, wait: 0, h: [] });
  }
  // on stage in the middle of the hall until the music starts
  if (s.mode) s.band = BAND.map((_, k) => ({ room: 4, x: 200 + k * 40, y: 172, d: 1.57, mv: 0, stun: 0, noBack: null, safe: 0, safeOk: 0, h: [], in: null }));
  s.batts = [];
  const rooms = ROOMS.map((_, i) => i).filter((i) => i !== 4);
  for (let i = 0; i < C.batteries; i++) addBattery(s, rooms.splice(Math.floor(rnd(s) * rooms.length), 1)[0]);
  const need = s.mode ? C.bandNeed : C.lampNeed;
  s.need = need[Math.min(living(s).length, need.length - 1)];
  for (let i = 0; i < C.lampsOut; i++) addLamp(s);
  phase(s, 'reveal');
}
/** A lantern turns up in a room that has none. Never the Grand Hall: that's where the way out is. */
function addLamp(s) {
  const rooms = ROOMS.map((_, i) => i).filter((i) => i !== FRONT.room && !s.lamps.some((l) => l.room === i));
  if (!rooms.length) return;
  const room = pick(s, rooms);
  s.lamps.push({ room, ...pick(s, spots(room)), p: 0, by: [] });
}
export const lampsLit = (s) => s.lamps.filter((l) => l.p >= 1).length;
/** Is this flashlight on this lantern? */
export function shines(p, l) {
  if (!p.lit || p.room !== l.room) return false;
  const dx = l.x - p.x,
    dy = (l.y - p.y) * 1.39,
    far = Math.hypot(dx, dy);
  if (far > C.lampReach) return false;
  const off = Math.abs(((((Math.atan2(dy, dx) - p.d) % 6.283185) + 9.424778) % 6.283185) - 3.141593);
  return (far < 16 || off < 0.4) && sees(p.room, p.x, p.y, l.x, l.y);
}
function lanterns(s, dt) {
  if (s.open) return;
  for (const l of s.lamps) {
    if (l.p >= 1) continue;
    const by = living(s).filter((id) => shines(s.p[id], l));
    if (!by.length) continue;
    l.p = Math.min(1, l.p + (dt * Math.min(2, by.length)) / C.lampHold);
    for (const id of by) if (!l.by.includes(id)) l.by.push(id);
    if (l.p < 1) continue;
    for (const id of l.by) if (s.p[id]) (s.p[id].gain += C.perLamp), (s.p[id].score += C.perLamp);
    emit(s, 'lamp', { room: l.room, lit: lampsLit(s) });
    if (lampsLit(s) >= s.need) {
      s.open = 1;
      s.lamps = s.lamps.filter((q) => q.p >= 1);
      s.lampPend = [];
      emit(s, 'open');
      return;
    }
    s.lampPend.push(s.clock + C.lampBack);
  }
  for (const at of s.lampPend) if (s.clock >= at) addLamp(s);
  s.lampPend = s.lampPend.filter((at) => s.clock < at);
}
/** Out of the front door and away. */
function escape(s, id) {
  const p = s.p[id];
  Object.assign(p, { alive: false, esc: 1, lit: false, wait: 0 });
  p.gain += C.escape;
  p.score += C.escape;
  emit(s, 'escaped', { i: s.seats.indexOf(id) });
}
const addBattery = (s, room) => s.batts.push({ room, ...pick(s, spots(room)) });

/** Controls from one phone: "seq|ax|ay|taps A|taps B|disguise". Taps are running counts, so a lost packet loses nothing. */
export function input(s, id, str) {
  const p = s.p[id];
  if (!p || typeof str !== 'string' || str.length > 80) return;
  const v = str.split('|').map(Number);
  if (v.length < 6 || v.some((n) => !Number.isFinite(n)) || v[0] <= p.seq) return;
  const m = Math.hypot(v[1], v[2]);
  p.seq = v[0];
  p.in = m < 0.2 ? [0, 0] : [v[1] / m, v[2] / m];
  if (v[3] < p.ca) p.ca = v[3]; // the page was reloaded and counts from zero again
  if (v[4] < p.cb) p.cb = v[4];
  const a = Math.min(4, v[3] - p.ca),
    b = Math.min(4, v[4] - p.cb);
  p.ca = v[3];
  p.cb = v[4];
  if (s.pause > 0) return;
  for (let i = 0; i < a; i++) tapA(s, id, p);
  for (let i = 0; i < b; i++) tapB(s, id, p, v[5]);
}
function tapA(s, id, p) {
  if (isGhost(s, id)) return s.ph === 'hunt' && haunt(s, id, p, 'flick');
  if (id !== s.mon) {
    if (s.ph === 'head' || s.ph === 'hunt') p.lit = !p.lit && p.bat > 0;
  } else if (s.ph === 'hunt' && !s.fake && s.clock >= s.sniffOk) {
    s.sniffAt = s.clock;
    s.sniffOk = s.clock + C.sniffShow + C.sniffWait;
  }
}
function tapB(s, id, p, k) {
  if (s.ph !== 'hunt') return;
  if (isGhost(s, id)) return haunt(s, id, p, 'knock');
  if (id !== s.mon) return;
  if (s.fake) {
    if (!s.pop) s.pop = s.clock + C.popOut;
  } else if (s.clock >= s.hideOk && s.clock >= s.stun && DISGUISES[k]) {
    const near = living(s).map((i) => s.p[i]).filter((q) => q.room === p.room);
    const at = fit(p.room, DISGUISES[k], p.x, p.y, near.concat(s.lamps.filter((l) => l.room === p.room)));
    if (!at) return emit(s, 'nofit', { to: id });
    s.fake = { room: p.room, k: DISGUISES[k], ...at };
    s.pop = 0;
    s.hideAt = s.clock;
    s.sniffAt = -99;
    Object.assign(p, at, { mv: 0 });
  }
}
function haunt(s, id, p, k) {
  if (s.clock < p.wait) return;
  p.wait = s.clock + C.ghostWait;
  if (k === 'flick') s.flick[p.room] = s.clock + C.flicker;
  emit(s, k, { room: p.room });
}
function out(s, id, n) {
  const p = s.p[id];
  p.alive = false;
  p.lit = false;
  p.wait = 0;
  if (n) p.caught = 1;
}
function finish(s, note) {
  if (note === 'cancelled') {
    for (const id of s.seats) (s.p[id].score -= s.p[id].gain), (s.p[id].gain = 0);
    if (s.p[s.mon] && !s.defer[s.mon]) (s.defer[s.mon] = 1), s.order.push(s.mon);
    else s.rounds--;
    s.round--;
  }
  s.note = note;
  s.fake = null;
  phase(s, 'score');
}
export function step(s, dt) {
  dt = Math.min(0.1, Math.max(0, dt));
  s.clock += dt;
  s.ev = s.ev.filter((e) => s.clock - e.at < 1.5);
  if (s.ph === 'lobby') {
    for (const id of s.seats) if (!s.p[id].on && s.clock - s.p[id].off > C.dropGrace) delete s.p[id];
    s.seats = s.seats.filter((id) => s.p[id]);
    return;
  }
  if (s.pause > 0) return void (s.pause = Math.max(0, s.pause - dt));
  s.pt += dt;
  if (s.ph === 'over') return;
  if (s.ph === 'score') return void (s.pt >= C.score && nextRound(s));
  for (const id of s.seats) {
    const p = s.p[id];
    if (p.on || !p.alive || s.clock - p.off <= C.dropGrace) continue;
    if (id !== s.mon) out(s, id);
    else if (!s.beat) return finish(s, 'cancelled'); // unless the round is already decided
  }
  if (s.ph === 'reveal') return void (s.pt >= C.reveal && phase(s, 'head'));
  for (const id of s.seats) walk(s, id, s.p[id], dt);
  for (const b of s.band) prowl(s, b, dt);
  if (s.ph === 'head') {
    if (!living(s).length) return finish(s, 'empty');
    return void (s.pt >= C.headStart && phase(s, 'hunt'));
  }
  s.idle = (s.mode || s.p[s.mon].cpu) && !living(s).some((id) => !s.p[id].cpu) ? (s.idle || 0) + dt : 0;
  if (s.mode) s.band.forEach((b, k) => s.clock >= b.stun && grab(s, b, k));
  else if (s.fake) {
    if (s.pop && s.clock >= s.pop) {
      s.fake = null;
      s.pop = 0;
      s.hideOk = s.clock + C.hideWait;
      emit(s, 'boo', { room: s.p[s.mon].room });
    } else if (!s.pop && s.clock - s.hideAt >= C.hideMax - C.popOut) s.pop = s.clock + C.popOut;
  } else if (s.clock >= s.stun && s.p[s.mon].on) grab(s, s.p[s.mon]);
  for (const b of s.pend.filter((b) => s.clock >= b.at)) {
    const taken = s.batts.map((x) => x.room);
    addBattery(s, pick(s, ROOMS.map((_, i) => i).filter((i) => i !== b.from && !taken.includes(i))));
  }
  s.pend = s.pend.filter((b) => s.clock < b.at);
  lanterns(s, dt);
  s.trail = s.trail.filter((t) => s.clock - t.at < C.sniffTrail);
  s.beat = living(s).length ? 0 : (s.beat || 0) + dt;
  if (s.beat > C.lastBeat || (C.hunt && s.pt >= C.hunt)) finish(s, s.seats.some((id) => s.p[id].esc) ? 'escaped' : 'all');
}
function walk(s, id, p, dt) {
  const [ax, ay] = p.in || [0, 0],
    ghost = isGhost(s, id),
    mon = id === s.mon;
  if (!ghost && !mon) {
    p.bat = Math.max(0, p.bat - dt / (p.lit ? C.lightOn : C.lightOff));
    if (!p.bat) p.lit = false;
  }
  p.mv = 0;
  if (!ghost) p.h = [...p.h, [s.clock, p.room, p.x, p.y]].filter((h) => s.clock - h[0] <= C.catchLook + 0.05);
  if (mon && (s.ph !== 'hunt' || s.fake || s.clock < s.stun)) return;
  if (ax || ay) {
    p.d = +Math.atan2(ay, ax).toFixed(2);
    p.mv = 1;
    const v = ghost ? C.ghostSpeed : C.playerSpeed * (mon ? C.monsterEdge : 1);
    if (ghost) float(p, ax * v * dt, ay * v * dt * C.depth);
    else {
      const f = s.fake && s.fake.room === p.room ? [s.fake] : [];
      Object.assign(p, stride(p.room, p.x, p.y, ax * v * dt, ay * v * dt * C.depth, f));
      if (!mon && s.open && ay < -0.3 && atFront(p.room, p.x, p.y)) return escape(s, id);
      door(s, p, ax, ay);
      if (!mon && s.clock - (p.tr || 0) > 0.24) (p.tr = s.clock), s.trail.push({ at: s.clock, room: p.room, x: Math.round(p.x), y: Math.round(p.y), d: p.d });
    }
  }
  if (!ghost && !mon) {
    const i = s.batts.findIndex((b) => b.room === p.room && Math.abs(b.x - p.x) < 12 && Math.abs(b.y - p.y) < 8);
    if (i >= 0 && p.bat < 0.98) {
      s.pend.push({ at: s.clock + C.batteryBack, from: s.batts[i].room });
      s.batts.splice(i, 1);
      if (!p.bat) p.lit = true;
      p.bat = Math.min(1, p.bat + C.batteryGain);
      emit(s, 'pick', { to: id });
    }
  }
}
/** One of the band walks the way its brain points. */
function prowl(s, b, dt) {
  const [ax, ay] = b.in || [0, 0];
  b.mv = 0;
  b.h = [...(b.h || []), [s.clock, b.room, b.x, b.y]].filter((h) => s.clock - h[0] <= C.catchLook + 0.05);
  if (s.ph !== 'hunt' || s.clock < b.stun || !(ax || ay)) return;
  if (!(s.clock < b.fit)) {
    let r = rnd(s);
    const f = C.bandFits.find((f) => (r -= f[0]) < 0) || C.bandFits[0];
    b.pace = f[1];
    b.fit = s.clock + f[2] + rnd(s) * (f[3] - f[2]);
    b.veer = (rnd(s) - 0.5) * 1.1; // and never in quite a straight line
  }
  if (!b.pace) return;
  const v = C.playerSpeed * b.pace * dt,
    a = Math.atan2(ay, ax) + b.veer * Math.sin(s.clock * 8);
  b.d = +a.toFixed(2);
  b.mv = 1;
  Object.assign(b, stride(b.room, b.x, b.y, Math.cos(a) * v, Math.sin(a) * v * C.depth));
  door(s, b, ax, ay);
}
export function float(p, dx, dy) {
  p.x += dx;
  p.y += dy;
  const c = p.room % 3,
    r = (p.room / 3) | 0;
  if (p.x < 24) c > 0 ? (p.room--, (p.x = 452)) : (p.x = 24);
  else if (p.x > 456) c < 2 ? (p.room++, (p.x = 28)) : (p.x = 456);
  if (p.y < 90) r > 0 ? ((p.room -= 3), (p.y = 212)) : (p.y = 90);
  else if (p.y > 216) r < 2 ? ((p.room += 3), (p.y = 94)) : (p.y = 216);
}
function door(s, p, ax, ay) {
  const d = through(p.room, p.x, p.y, ax, ay);
  if (!d || (p.noBack && s.clock < p.noBack.until && p.noBack.side === d.side && p.noBack.room === p.room)) return;
  // A CPU hunter with somebody in sight steps over a trapdoor, or standing by one would keep you safe.
  if (d.side === 'trap' && (s.band.includes(p) || (p.cpu && p === s.p[s.mon])) && living(s).some((id) => s.p[id].room === p.room)) return;
  const a = arrive(d);
  Object.assign(p, { room: a.room, x: a.x, y: a.y, h: [], noBack: { room: a.room, side: a.back.side, until: s.clock + C.doorNoReturn } });
  if (s.clock >= p.safeOk) (p.safe = s.clock + C.doorSafe), (p.safeOk = p.safe + C.doorSafeAgain);
}
const touch = (m, room, x, y, reach) => m.room === room && Math.hypot(m.x - x, (m.y - y) * 1.4) < reach;
function grab(s, m, by) {
  const reach = by === undefined ? C.catchDist : C.bandCatch;
  for (const id of living(s)) {
    const p = s.p[id];
    if (s.clock < p.safe || !touch(m, p.room, p.x, p.y, reach)) continue;
    const then = p.h[0];
    if (!then || s.clock - then[0] < C.catchLook - 0.04 || !touch(m, then[1], then[2], then[3], reach)) continue;
    out(s, id, 1);
    if (by === undefined) (m.gain += C.perCatch), (m.score += C.perCatch), (s.stun = s.clock + C.catchPause);
    else m.stun = s.clock + C.bandPause;
    emit(s, 'caught', { i: s.seats.indexOf(id), room: p.room, ...(by !== undefined && { by }) });
    return;
  }
}
export const busy = (s) => active(s);
export function checkpoint(s, extra = {}) {
  const p = {};
  for (const id of s.seats) {
    const { h, in: _, ...q } = s.p[id];
    p[id] = { ...q, x: +q.x.toFixed(1), y: +q.y.toFixed(1), bat: +q.bat.toFixed(3) };
  }
  const band = s.band.map(({ h, in: _, ...b }) => ({ ...b, x: +b.x.toFixed(1), y: +b.y.toFixed(1) }));
  return JSON.stringify({ ...s, band, clock: +s.clock.toFixed(2), pt: +s.pt.toFixed(2), p, trail: [], ...extra });
}
/** Carry on from another phone's checkpoint. Everybody counts as away until they turn up. */
export function resume(json, id) {
  const s = JSON.parse(json);
  for (const i of s.seats) Object.assign(s.p[i], { h: [], in: null, on: i === id || !!s.p[i].cpu, off: s.clock });
  s.ref = id;
  delete s.leaving;
  s.evn += 99; // phones may have heard news this checkpoint missed, and they skip numbers they know
  if (active(s) || s.ph === 'score') {
    // the clock runs on during the pause, so being safe and being stunned must last longer
    const more = C.resumePause - s.pause;
    if (s.stun > s.clock) s.stun += more;
    for (const b of s.band) if (b.stun > s.clock) b.stun += more;
    for (const i of s.seats) if (s.p[i].safe > s.clock) (s.p[i].safe += more), (s.p[i].safeOk += more);
    s.pause = C.resumePause;
  }
  return s;
}
