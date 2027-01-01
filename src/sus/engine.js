// Sus House rules. Runs only on the host's phone; no screen or network code. Every time is a server-clock millisecond.
export const T = { reveal: 9e3, lights: 10e3, oxy: 60e3, oxyHold: 2e3, sabCool: 40e3, firstSab: 25e3, killCool: 25e3, gather: 90e3, talk: 120e3, result: 9e3, poll: 20e3, curse: 100e3 };
export const MINIS = ['wires', 'numbers', 'echo', 'swipe', 'rocks', 'upload', 'align', 'code', 'valve', 'trash', 'needle', 'odd'];
export const CURSES = ['Only speak in questions', 'Nobody can say anyone\'s name', 'Whisper everything', 'Talk like a pirate', 'Sing everything you say', 'No using the word "I"', 'Talk in slow motion', 'Keep one hand on your head', 'Three words at a time, max', 'Talk like a robot', 'End every sentence with "over and out"', 'Talk like a news anchor', 'Hands behind your back unless you\'re on your phone', 'Compliment someone before you speak', 'Talk in your best movie-trailer voice'];
export const MAX = 16, MIN = 4, MAXROOMS = 20;
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const autoImps = (n) => (n >= 7 ? 2 : 1);
export class Engine {
  constructor(now, saved, rnd = Math.random) {
    this.now = now; this.r = rnd;
    this.s = saved || { phase: 'lobby', players: [], rooms: [], spot: 'Living room', set: { imps: 0, tasks: 5, mins: 10 }, m: 0, game: 0, seq: 0, left: 0, clockEnd: 0, sab: null, sabCool: 0, killCool: 0, meet: null, poll: null, curse: null, nextPoll: 0, win: null, until: 0 };
    this.last = this.s.beat || now();
  }
  by(uid) { return this.s.players.find((p) => p.uid === uid); }
  id(id) { return this.s.players.find((p) => p.id === id); }
  in() { return this.s.players.filter((p) => !p.wait); }
  alive() { return this.in().filter((p) => p.st === 'alive'); }
  ghosts() { return this.in().filter((p) => p.st === 'ghost'); }
  imps() { const n = this.s.players.length, most = Math.max(1, Math.ceil(n / 2) - 1); return Math.min(this.s.set.imps || autoImps(n), most); }
  note(p, text) { p.note = { n: ++this.s.seq, text }; }
  // --- host buttons ---
  config(c) { if (this.s.phase !== 'lobby') return; const s = this.s; if (c.rooms) s.rooms = [...new Set(c.rooms)].slice(0, MAXROOMS); if (c.spot) s.spot = c.spot; if (c.set) s.set = { ...s.set, ...c.set }; }
  start() {
    const s = this.s, now = this.now();
    if (s.phase !== 'lobby' || s.players.length < MIN || s.rooms.length < 2) return false;
    const bad = new Set(shuffle(s.players, this.r).slice(0, this.imps()).map((p) => p.id));
    for (const p of s.players) {
      let rooms = []; while (rooms.length < s.set.tasks) { const more = shuffle(s.rooms, this.r); if (rooms.at(-1) === more[0]) more.push(more.shift()); rooms.push(...more); }
      let minis = []; while (minis.length < s.set.tasks) minis.push(...shuffle(MINIS, this.r));
      Object.assign(p, { wait: false, role: bad.has(p.id) ? 'imp' : 'crew', st: 'alive', how: '', emerg: 1, note: null, tasks: rooms.slice(0, s.set.tasks).map((room, i) => ({ id: i, room, mini: minis[i], done: false })) });
    }
    Object.assign(s, { phase: 'reveal', until: now + T.reveal, left: s.set.mins * 60e3, sab: null, meet: null, poll: null, curse: null, nextPoll: 0, win: null, m: s.m + 1, game: s.game + 1 });
    return true;
  }
  again() { const s = this.s; s.phase = 'lobby'; s.win = s.sab = s.meet = s.poll = s.curse = null; for (const p of s.players) { p.wait = false; p.role = p.st = undefined; p.tasks = []; p.note = null; } }
  kick(id) {
    const s = this.s, p = this.id(id); if (!p) return;
    s.players = s.players.filter((x) => x !== p);
    if (s.sab?.holds) s.sab.holds = s.sab.holds.filter((x) => x !== id);
    if (s.meet) { delete s.meet.votes[id]; for (const k in s.meet.votes) if (s.meet.votes[k] === id) s.meet.votes[k] = 'skip'; this.allVoted(); }
    this.check();
  }
  online(uid, on) { const p = this.by(uid); if (!p) return; p.on = on; if (!on && this.s.sab?.holds) this.s.sab.holds = this.s.sab.holds.filter((x) => x !== p.id); }
  // --- everybody's taps ---
  msg(uid, m) {
    const s = this.s, now = this.now();
    if (m.t === 'join') return this.join(uid, String(m.name || '').trim().slice(0, 12));
    const p = this.by(uid); if (!p) return;
    if (m.t === 'leave') { if (s.phase === 'lobby' || p.wait) this.kick(p.id); else p.on = false; return; }
    if (p.wait) return;
    const live = p.st === 'alive', play = s.phase === 'play';
    if (m.t === 'task') { const t = p.tasks.find((x) => x.id === m.id); if (t && m.g === s.game && ((play && live) || (p.st === 'ghost' && ['play', 'gather', 'talk', 'result'].includes(s.phase)))) { t.done = true; this.check(); } }
    else if (m.t === 'dead') { if (play && live && m.m === s.m) { if (p.role === 'imp') return this.note(p, "You're an imposter. Nobody can tap you out."); p.st = 'dead'; p.how = 'dead'; s.killCool = now + T.killCool; if (s.sab?.holds) s.sab.holds = s.sab.holds.filter((x) => x !== p.id); this.check(); } }
    else if (m.t === 'report' || m.t === 'emergency') {
      if (!play || !live || m.m !== s.m || s.sab?.kind === 'lights') return;
      const body = m.t === 'report' && this.in().some((x) => x.st === 'dead');
      if (!body) { if (s.sab) return this.note(p, 'Fix the oxygen first.'); if (!p.emerg) return this.note(p, "You've used your emergency meeting."); p.emerg--; }
      this.meeting(p, body);
    }
    else if (m.t === 'here') { if (s.phase === 'gather' && m.m === s.m && live) this.talk(); }
    else if (m.t === 'vote') { if (s.phase === 'talk' && m.m === s.m && live && !(p.id in s.meet.votes) && (m.to === 'skip' || this.id(m.to)?.st === 'alive')) { s.meet.votes[p.id] = m.to; this.allVoted(); } }
    else if (m.t === 'sab') {
      if (!play || !live || p.role !== 'imp' || s.sab || now < s.sabCool) return;
      if (m.kind === 'lights') s.sab = { kind: 'lights', n: ++s.seq, until: now + T.lights };
      if (m.kind === 'oxy') s.sab = { kind: 'oxy', n: ++s.seq, until: now + T.oxy, room: s.rooms[Math.floor(this.r() * s.rooms.length)], holds: [], full: 0 };
    }
    else if (m.t === 'hold') { const o = s.sab; if (play && live && o?.kind === 'oxy' && o.n === m.n) { o.holds = o.holds.filter((x) => x !== p.id); if (m.on) o.holds.push(p.id); } }
    else if (m.t === 'curse') { if (p.st === 'ghost' && s.poll?.n === m.n && s.poll.opts[m.i]) s.poll.votes[p.id] = m.i; }
  }
  join(uid, name) {
    const s = this.s; let p = this.by(uid);
    if (p) { p.on = true; if (name && s.phase === 'lobby') p.name = this.free(name, p); return; }
    if (!name) return;
    p = s.players.find((x) => !x.on && x.name.toLowerCase() === name.toLowerCase()); // same person, different browser
    if (p) { p.uid = uid; p.on = true; return; }
    if (s.players.length >= MAX) return;
    const used = new Set(s.players.map((x) => x.color)); let color = 0; while (used.has(color)) color++;
    s.players.push({ id: 'p' + ++s.seq, uid, name: this.free(name), color, on: true, wait: s.phase !== 'lobby', tasks: [] });
  }
  free(name, me) { let n = name, i = 2; while (this.s.players.some((x) => x !== me && x.name.toLowerCase() === n.toLowerCase())) n = name.slice(0, 10) + ' ' + i++; return n; }
  // --- meetings ---
  meeting(p, body) {
    const s = this.s, now = this.now(), found = this.in().filter((x) => x.st === 'dead');
    found.forEach((x) => (x.st = 'ghost'));
    s.left = Math.max(0, s.clockEnd - now); s.sab = null; s.m++;
    s.phase = 'gather'; s.until = now + T.gather; s.meet = { by: p.id, body, found: found.map((x) => x.id), votes: {} };
  }
  talk() { this.s.phase = 'talk'; this.s.until = this.now() + T.talk; }
  allVoted() { if (this.s.phase === 'talk' && this.alive().every((p) => p.id in this.s.meet.votes)) this.count(); }
  count() {
    const s = this.s, n = {}; for (const v of Object.values(s.meet.votes)) n[v] = (n[v] || 0) + 1;
    const top = Math.max(0, ...Object.values(n)), lead = Object.keys(n).filter((k) => n[k] === top), out = lead.length === 1 && lead[0] !== 'skip' ? this.id(lead[0]) : null;
    if (out) { out.st = 'ghost'; out.how = 'out'; }
    s.meet.tally = n; s.meet.out = out ? { id: out.id, imp: out.role === 'imp' } : null; s.meet.tie = lead.length > 1;
    s.phase = 'result'; s.until = this.now() + T.result;
  }
  resume() { const s = this.s, now = this.now(); s.phase = 'play'; s.meet = null; s.clockEnd = now + s.left; s.sabCool = now + T.firstSab; s.killCool = now + T.killCool; this.check(); }
  // --- winning ---
  progress() { const all = this.in().filter((p) => p.role === 'crew').flatMap((p) => p.tasks); return [all.filter((t) => t.done).length, all.length]; }
  check() {
    const s = this.s; if (['lobby', 'over', 'result', 'reveal'].includes(s.phase)) return;
    const a = this.alive(), bad = a.filter((p) => p.role === 'imp').length, [d, n] = this.progress();
    if (!bad) this.end('crew', 'Every imposter is gone.');
    else if (bad >= a.length - bad) this.end('imp', 'The imposters took over the ship.');
    else if (n && d >= n) this.end('crew', 'Every task is done.');
  }
  end(side, why) { Object.assign(this.s, { phase: 'over', win: { side, why }, sab: null, poll: null, curse: null }); }
  tick() {
    const s = this.s, now = this.now(), gap = now - this.last; this.last = s.beat = now;
    // the host's phone was asleep: give everybody that time back
    if (gap > 4000) { for (const k of ['until', 'clockEnd', 'sabCool', 'killCool', 'nextPoll']) if (s[k]) s[k] += gap; for (const o of [s.sab, s.poll, s.curse]) if (o) o.until += gap; if (s.sab?.full) s.sab.full = now; }
    if (s.phase === 'reveal' && now >= s.until) this.resume();
    else if (s.phase === 'gather' && now >= s.until) this.talk();
    else if (s.phase === 'talk' && now >= s.until) this.count();
    else if (s.phase === 'result' && now >= s.until) this.resume();
    if (s.phase === 'play') {
      const o = s.sab;
      if (o?.kind === 'lights' && now >= o.until) { s.sab = null; s.sabCool = now + T.sabCool; }
      if (o?.kind === 'oxy') {
        if (o.holds.length >= this.need()) { o.full ||= now; if (now - o.full >= T.oxyHold) { s.sab = null; s.sabCool = now + T.sabCool; } } else o.full = 0;
        if (s.sab && now >= o.until && !o.full) return this.end('imp', 'The oxygen ran out.');
      }
      if (now >= s.clockEnd && !s.sab) return this.end('imp', 'Time ran out before the tasks were done.');
    }
    if (s.curse && now >= s.curse.until) s.curse = null;
    if (['play', 'talk'].includes(s.phase)) {
      if (!s.poll && now >= s.nextPoll && this.ghosts().length) { const old = s.curse?.text; s.poll = { n: ++s.seq, until: now + T.poll, opts: shuffle(CURSES.filter((c) => c !== old), this.r).slice(0, 3), votes: {} }; }
      else if (s.poll && now >= s.poll.until) {
        const n = [0, 0, 0]; Object.values(s.poll.votes).forEach((i) => n[i]++); const top = Math.max(...n);
        if (top) s.curse = { n: ++s.seq, text: shuffle(s.poll.opts.filter((_, i) => n[i] === top), this.r)[0], until: now + T.curse };
        s.poll = null; s.nextPoll = now + T.curse;
      }
    }
  }
  need() { return Math.min(3, Math.max(1, this.alive().length - 1)); }
  // --- what phones may see ---
  pub() {
    const s = this.s, over = s.phase === 'over', o = s.sab;
    return {
      phase: s.phase, m: s.m, g: s.game, rooms: s.rooms, spot: s.spot, set: s.set, imps: this.imps(), until: s.until, clockEnd: s.clockEnd, prog: s.phase === 'lobby' ? [0, 0] : this.progress(),
      players: s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, on: p.on, wait: p.wait, gone: p.st === 'ghost' ? p.how : '', ...(over && { role: p.role, how: p.how }) })),
      sab: o && { kind: o.kind, n: o.n, until: o.until, room: o.room, holds: o.holds?.length, need: this.need() },
      curse: s.curse, win: s.win,
      meet: s.meet && { by: s.meet.by, body: s.meet.body, found: s.meet.found, voted: Object.keys(s.meet.votes), tally: s.meet.tally, out: s.meet.out, tie: s.meet.tie },
    };
  }
  priv(p) {
    const s = this.s; if (s.phase === 'lobby' || p.wait) return { id: p.id, wait: p.wait };
    const imp = p.role === 'imp';
    return {
      id: p.id, role: p.role, st: p.st, tasks: p.tasks, emerg: p.emerg, note: p.note || null,
      ...(imp && { mates: this.in().filter((x) => x.role === 'imp' && x !== p).map((x) => x.name), sabCool: s.sabCool, killCool: s.killCool }),
      ...(p.st === 'ghost' && s.poll && { poll: { n: s.poll.n, until: s.poll.until, opts: s.poll.opts, mine: s.poll.votes[p.id] ?? null } }),
      ...(s.meet && { vote: s.meet.votes[p.id] ?? null }),
    };
  }
}
