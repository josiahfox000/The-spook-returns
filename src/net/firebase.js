// Firebase transport. Uses Deep Spot's project and its published rules, unchanged. Everything lives under rooms/SP-CODE-n:
//   host             uid of the referee, set once and for good
//   public           {json} checkpoint, once a second
//   private/{uid}    {a: answer to a direct-link offer, s: what that phone sees, only when its direct link is down}
//   intents/{push}   {pid, json} join / pick / start
//   presence/{uid}   {on, at, rtc: direct-link offer, in: controls, only when the direct link is down}
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, ref, set, get, push, remove, update, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, serverTimestamp } from 'firebase/database';
import { dialer, switchboard } from './rtc.js';
const R = (key) => `rooms/${key}`;
const oops = (what) => (e) => console.info(`Firebase refused ${what}:`, e.message);
const soon = (p, ms = 6000) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, new Error('no answer from Firebase')))]);
export async function open(config) {
  const app = initializeApp(config),
    auth = getAuth(app),
    db = getDatabase(app);
  if (new URLSearchParams(location.search).has('emu') && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectDatabaseEmulator(db, '127.0.0.1', 9000);
  }
  const user = await soon(
    new Promise((resolve, reject) => {
      let tried = false;
      const off = onAuthStateChanged(auth, (u) => {
        if (u) return off(), resolve(u);
        if (!tried) (tried = true), signInAnonymously(auth).catch(reject);
      });
    }),
    12000,
  );
  const uid = user.uid;
  let up = false,
    skew = 0;
  onValue(ref(db, '.info/connected'), (s) => (up = s.val() === true));
  onValue(ref(db, '.info/serverTimeOffset'), (s) => (skew = s.val() || 0));
  // get() may answer from memory while offline, so insist on a live line first
  const online = async () => {
    for (let i = 0; i < 60 && !up; i++) await new Promise((r) => setTimeout(r, 100));
    if (!up) throw new Error('offline');
  };
  const read = async (path) => {
    await online();
    return (await soon(get(ref(db, path)))).val();
  };
  return {
    uid,
    now: () => Date.now() + skew,
    online: () => up,
    hostOf: (key) => read(`${R(key)}/host`),
    async readPublic(key) {
      // While we listen to a room get() answers from memory, and a stalled line still looks live. So make the server answer something first.
      await online();
      await soon(onDisconnect(ref(db, `${R(key)}/presence/${uid}/ping`)).cancel());
      return (await read(`${R(key)}/public`))?.json ?? null;
    },
    async claim(key) {
      if (!up) throw new Error('offline');
      try {
        await soon(set(ref(db, `${R(key)}/host`), uid));
      } catch (e) {
        if (!/PERMISSION/i.test(e.message)) throw e;
        return false; // somebody was quicker
      }
      set(ref(db, `${R(key)}/created`), serverTimestamp()).catch(oops('the date'));
      return true;
    },
    watchHost: (key, cb) => onValue(ref(db, `${R(key)}/host`), (s) => cb(s.val()), oops('watching the next room')),
    host(key) {
      const room = R(key),
        offs = [],
        sentAt = {},
        lastIn = {};
      let msg = () => {},
        pres = () => {},
        inp = () => {},
        shut = false;
      const board = switchboard({
        sendAnswer: (pid, a) => update(ref(db, `${room}/private/${pid}`), { a: JSON.stringify(a) }).catch(oops('an answer')),
        onData: (pid, s) => inp(pid, s),
      });
      const seen = (snap) => {
        const v = snap.val() || {};
        pres(snap.key, true);
        if (typeof v.in === 'string' && v.in !== lastIn[snap.key]) inp(snap.key, (lastIn[snap.key] = v.in));
        if (v.rtc) board.offer(snap.key, v.rtc);
      };
      const P = ref(db, `${room}/presence`);
      // let the caller hook up its listeners first
      setTimeout(() => {
        if (shut) return;
        offs.push(
          onChildAdded(P, seen, oops('reading phones')),
          onChildChanged(P, seen),
          onChildRemoved(P, (s) => pres(s.key, false)),
          onChildAdded(ref(db, `${room}/intents`), (s) => {
            const v = s.val();
            remove(s.ref).catch(oops('a tidy-up'));
            try {
              msg(v.pid, JSON.parse(v.json));
            } catch {
              /* not one of ours */
            }
          }),
        );
      });
      return {
        publish: (json) => shut || set(ref(db, `${room}/public`), { json }).catch(oops('the room update')),
        send(pid, str, must) {
          if (board.send(pid, str) || !must) return;
          const t = performance.now();
          if (t - (sentAt[pid] || 0) < 120) return;
          sentAt[pid] = t;
          update(ref(db, `${room}/private/${pid}`), { s: str }).catch(oops('a view'));
        },
        direct: (pid) => board.live(pid),
        onMsg: (f) => (msg = f),
        onPresence: (f) => (pres = f),
        onInput: (f) => (inp = f),
        close() {
          shut = true;
          offs.forEach((f) => f());
          board.close();
        },
      };
    },
    join(key) {
      const room = R(key),
        me = ref(db, `${room}/presence/${uid}`),
        offs = [];
      let snap = () => {},
        offer = null,
        lastState = '',
        lastAt = 0,
        shut = false;
      const hello = () => shut || set(me, { on: true, at: Date.now(), ...(offer && { rtc: offer }) }).catch(oops('this phone'));
      const line = dialer({ sendOffer: (o) => ((offer = o), shut || update(me, { on: true, rtc: o }).catch(oops('an offer'))), onData: (s) => snap(s) });
      offs.push(
        onValue(ref(db, '.info/connected'), (s) => s.val() && !shut && onDisconnect(me).remove().then(hello).catch(oops('this phone'))),
        onValue(ref(db, `${room}/private/${uid}/a`), (s) => s.val() && line.answer(JSON.parse(s.val()))),
        onValue(ref(db, `${room}/private/${uid}/s`), (s) => s.val() && !line.live() && snap(s.val())),
      );
      return {
        msg: (m) => push(ref(db, `${room}/intents`), { pid: uid, json: JSON.stringify(m) }).catch(oops('a tap')),
        input(str) {
          const t = performance.now(),
            state = str.slice(str.indexOf('|'));
          // even with a good direct link, check in through Firebase now and then
          const due = line.send(str) ? 20000 : state !== lastState ? 120 : 1500;
          if (!up || t - lastAt < due) return;
          lastAt = t;
          lastState = state;
          update(me, { on: true, in: str }).catch(oops('the controls'));
        },
        onPublic: (f) => offs.push(onValue(ref(db, `${room}/public`), (s) => s.val()?.json && f(s.val().json), oops('reading the room'))),
        onSnap: (f) => (snap = f),
        direct: () => line.live(),
        close() {
          shut = true;
          offs.forEach((f) => f());
          line.close();
          remove(me).catch(() => {});
          onDisconnect(me).cancel().catch(() => {});
        },
      };
    },
  };
}
