// One phone's seat at the table. Any phone can be the referee: it runs the rules and tells the others what they see.
// The room for a code is SP-CODE-1, then -2, -3... The highest number that exists is the live one, so a handoff is just opening the next room.
import * as G from '../core/sim.js';
import { advance } from '../core/bot.js';
import { viewFor, tvFor } from '../core/view.js';
export const roomKey = (code, n) => `SP-${code}-${n}`;
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const randomCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const TIMES = { tick: 33, publish: 1000, silent: 3000, turn: 2000, away: 5000, stale: 30 * 60000, gap: 1000 };
const parse = (j) => {
  try {
    const s = JSON.parse(j);
    return s?.v === G.VERSION ? s : null;
  } catch {
    return null;
  }
};
export async function latestRoom(T, code) {
  let n = 0;
  while (n < 200 && (await T.hostOf(roomKey(code, n + 1)))) n++;
  return n;
}
// A phone can die between opening a room and writing in it, so fall back to the room before.
const newest = async (T, code, n) => (await T.readPublic(roomKey(code, n))) ?? (n > 1 ? await T.readPublic(roomKey(code, n - 1)) : null);
/** Is there a game to join? Returns null, or why not. */
export async function lookup(T, code, times = TIMES) {
  const n = await latestRoom(T, code);
  if (!n) return 'nogame';
  const raw = await newest(T, code, n),
    s = parse(raw);
  if (raw && !s) return 'version';
  if (!s || T.now() - s.at > times.stale) return 'ended';
  return null;
}
export function createSession({ T, name, ch, watch = false, times = {} }) {
  const X = { ...TIMES, ...times },
    me = T.uid;
  let code,
    n = 0,
    game = null, // the live game, only on the referee
    last = null, // newest checkpoint seen
    link = null,
    offWatch = null,
    heardRef = 0,
    moving = false,
    closed = false,
    asleep = false,
    sentJoin = 0,
    lastTick = 0,
    lastPub = 0,
    lastJson = '',
    dirty = false,
    beat = 0,
    errN = 0,
    spoke = 0,
    brain = {};
  const tvs = new Set(), // screens that only watch
    hello = () => link.msg(watch ? { t: 'watch' } : { t: 'join', name, ch });
  const heard = {},
    errs = {},
    cb = { room() {}, view() {}, status() {}, error() {} };
  const now = () => performance.now();
  const iAmRef = () => !!game;
  const status = (t) => cb.status(t);
  function tell(s) {
    last = s;
    if (s.p[me]) ch = s.p[me].ch;
    cb.room(s);
    const e = s.errs?.[me];
    if (e && e.n > errN) (errN = e.n), cb.error(e.why);
  }
  // ---- being the referee
  function fail(id, why) {
    if (!why) return void delete errs[id];
    if (id === me) return cb.error(why);
    errs[id] = { n: Date.now(), why };
  }
  function order(id, m) {
    if (!game || !m) return;
    heard[id] = now();
    if (m.t === 'watch') return void tvs.add(id);
    if (m.t === 'join') tvs.delete(id), fail(id, G.join(game, id, m));
    else if (m.t === 'ch') fail(id, G.choose(game, id, m.ch));
    else if (m.t === 'start') fail(id, G.start(game, id));
    else if (m.t === 'mode') fail(id, G.setMode(game, id, m.mode));
    else if (m.t === 'cpu') fail(id, G.addCpu(game, id));
    else if (m.t === 'nocpu') fail(id, G.dropCpu(game, id, m.id));
    else if (m.t === 'again') G.again(game, id);
    dirty = true;
  }
  function publish(extra) {
    lastPub = now();
    dirty = false;
    lastJson = G.checkpoint(game, { at: T.now(), n, errs, ...extra });
    link.publish(lastJson);
    tell(JSON.parse(lastJson));
  }
  function openAsRef(num, g) {
    n = num;
    game = g;
    brain = {};
    link = T.host(roomKey(code, n));
    for (const id in heard) delete heard[id];
    tvs.clear();
    link.onMsg((id, m) => order(id, m));
    link.onInput((id, str) => {
      if (!game) return;
      heard[id] = now();
      if (str.startsWith('tv')) tvs.add(id);
      else if (game.p[id]) G.input(game, id, str);
    });
    link.onPresence((id, on) => (on ? (heard[id] = now()) : link.direct?.(id) || delete heard[id]));
    const no = G.join(game, me, { name, ch });
    watchNext();
    lastTick = now();
    beat = 0;
    moving = false;
    status('ok');
    publish();
    if (no && !game.p[me]) cb.error(no); // last, because it may close us
  }
  function tick() {
    if (closed || !game || asleep) return;
    const t = now();
    const dt = Math.min(0.25, (t - lastTick) / 1000);
    lastTick = t;
    for (const id of game.seats) {
      if (game.p[id].cpu) continue;
      const on = id === me || !tvs.has(id) && t - (heard[id] ?? -1e9) < X.away;
      if (on !== game.p[id].on) G.presence(game, id, on), (dirty = true);
    }
    const ph = game.ph;
    advance(game, brain, dt);
    if (game.ph !== ph) dirty = true;
    if (beat++ % 2 === 0) {
      for (const id of tvs) {
        if (t - (heard[id] ?? -1e9) > X.away) tvs.delete(id);
        else link.send(id, JSON.stringify(tvFor(game)), ph !== 'lobby' && ph !== 'over');
      }
      for (const id of game.seats) {
        const v = viewFor(game, id);
        if (id === me) cb.view(v);
        else if (game.p[id].on && !game.p[id].cpu) link.send(id, JSON.stringify(v), ph !== 'lobby' && ph !== 'over');
      }
    }
    if (t - lastPub > X.publish || (dirty && t - lastPub > 150)) publish();
  }
  // ---- being everybody else
  function openAsPeer(num) {
    n = num;
    game = null;
    heardRef = now();
    sentJoin = 0;
    link = T.join(roomKey(code, n));
    const L = link;
    link.onPublic((j) => {
      if (L !== link) return;
      const s = parse(j);
      if (!s) return;
      if (!last || s.n !== last.n || s.clock !== last.clock || s.at !== last.at) heardRef = now();
      tell(s);
      moving = moving && !!s.leaving;
      if (s.leaving) takeOver();
      else status('ok');
    });
    link.onSnap((j) => {
      if (L !== link) return;
      try {
        const v = JSON.parse(j);
        if (last?.n === n && v.c < last.clock - 1.5) return; // left over in Firebase from before we went away
        heardRef = now();
        cb.view(v);
      } catch {
        /* a torn message; the next one is 60 ms away */
      }
    });
    hello();
    sentJoin = now();
    watchNext();
  }
  function watchNext() {
    offWatch?.();
    offWatch = T.watchHost(roomKey(code, n + 1), (uid) => uid && uid !== me && follow());
  }
  function shut() {
    offWatch?.();
    offWatch = null;
    link?.close();
    link = null;
    game = null;
  }
  async function follow() {
    if (closed) return;
    const from = n;
    status('moving');
    const m = Math.max(await latestRoom(T, code).catch(() => 0), from + 1);
    if (closed || n !== from) return;
    shut();
    moving = false;
    openAsPeer(m);
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function takeOver() {
    if (watch) return void status('moving'); // a TV never referees; it waits for a phone to
    if (moving || game || closed || asleep) return;
    moving = true;
    status('moving');
    const from = n,
      ref = last?.ref,
      line = (last?.seats || []).filter((id) => last.p[id].on && !last.p[id].cpu && id !== ref);
    let place = line.indexOf(me);
    if (place < 0) place = line.length + Math.random();
    await wait(place * X.turn);
    const over = () => closed || n !== from || game || !moving || asleep;
    try {
      if (over()) return void (moving = false);
      // Ask the server, not our memory: this proves we're online and that the referee really has stopped.
      const raw = await T.readPublic(roomKey(code, from)),
        s = raw ? parse(raw) : last; // an empty room means its referee died while opening it
      if (over()) return void (moving = false);
      if (!s || (raw && !s.leaving && (s.clock !== last?.clock || s.at !== last?.at))) {
        moving = false;
        heardRef = now();
        return status('ok');
      }
      const h = await T.hostOf(roomKey(code, from + 1));
      if (h && h !== me) return void (moving = false, follow());
      if (over()) return void (moving = false);
      if (!(await T.claim(roomKey(code, from + 1)))) return void (moving = false, follow());
      if (closed || n !== from) return;
      shut();
      openAsRef(from + 1, G.resume(JSON.stringify(s), me));
    } catch {
      moving = false; // we're the one who is offline
      heardRef = now();
    }
  }
  let lastWatch = 0;
  function watchdog() {
    if (closed || game || !link || asleep) return;
    const t = now();
    if (t - spoke > 700) (spoke = t), link.input(`${watch ? 'tv' : 'hi'} ${Date.now()}|`); // on screens with no controls, silence would look like leaving, and like a dead direct link after 1.2 s
    if (t - lastWatch > X.gap || !T.online()) heardRef = Math.max(heardRef, t - X.silent / 2); // this phone was asleep or offline: that silence proves nothing
    lastWatch = t;
    if (!T.online() && t - heardRef > X.silent / 3) status('offline');
    else if (t - heardRef > X.silent) takeOver();
    else if (last && !moving && (watch || !last.p[me] || !last.p[me].on) && t - sentJoin > (watch ? 4000 : 2000)) (sentJoin = t), hello();
  }
  const timers = [setInterval(tick, X.tick), setInterval(watchdog, 250)];
  return {
    me,
    watch,
    get code() {
      return code;
    },
    get ref() {
      return iAmRef();
    },
    get room() {
      return last;
    },
    /** The live game, on the referee's phone only. For tests. */
    get game() {
      return game;
    },
    get direct() {
      return !game && !!link?.direct?.();
    },
    get n() {
      return n;
    },
    on(k, f) {
      cb[k] = f;
    },
    async create() {
      for (let i = 0; i < 20; i++) {
        code = randomCode();
        if ((await T.hostOf(roomKey(code, 1))) || !(await T.claim(roomKey(code, 1)))) continue;
        if (closed) return;
        openAsRef(1, G.newGame(code, me, (Math.random() * 2 ** 32) >>> 0));
        return code;
      }
      throw new Error('no free code');
    },
    async enter(c) {
      code = c;
      const num = await latestRoom(T, c);
      if (!num) throw new Error('nogame');
      const s = parse(await newest(T, c, num));
      if (s) (last = s), (errN = s.errs?.[me]?.n || 0); // old complaints are not about this visit
      if (s?.p[me]) ch = s.p[me].ch; // we're already dressed
      const host = s && (await T.hostOf(roomKey(c, num)));
      if (closed) return;
      if (host === me) {
        if (watch) throw new Error('wasplaying');
        return openAsRef(num, G.resume(JSON.stringify(s), me)); // the referee reloaded the page
      }
      openAsPeer(num);
    },
    send(m) {
      if (game) return void (order(me, m), publish());
      if (m.t === 'ch') ch = m.ch;
      link?.msg(m);
    },
    input(str) {
      if (game) G.input(game, me, str);
      else if (link) (spoke = now()), link.input(str);
    },
    /** The page is being hidden (or came back). A sleeping phone can't referee. */
    sleep(yes) {
      if (yes === asleep) return;
      asleep = yes;
      if (!yes) (heardRef = now()), (sentJoin = 0);
      if (!game) return;
      if (yes) publish({ leaving: 1 });
      else (lastTick = now()), publish();
    },
    close() {
      if (game && !asleep) publish({ leaving: 1 });
      closed = true;
      timers.forEach(clearInterval);
      shut();
    },
  };
}
