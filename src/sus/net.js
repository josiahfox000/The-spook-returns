// Firebase for Sus House. Same project and published rules as the other games; a game lives under rooms/SUS-CODE:
//   host, public {json, at}, private/{uid} {s}, intents/{push} {pid, json}, presence/{uid}
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, ref, set, get, push, remove, onValue, onChildAdded, onChildRemoved, onDisconnect, serverTimestamp } from 'firebase/database';
import config from '../firebase-config.js';
const oops = (what) => (e) => console.info(`Firebase refused ${what}:`, e.message);
const soon = (p, ms = 12000) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, new Error('offline')))]);
export async function open() {
  const app = initializeApp(config), auth = getAuth(app), db = getDatabase(app);
  if (new URLSearchParams(location.search).has('emu') && ['localhost', '127.0.0.1'].includes(location.hostname)) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectDatabaseEmulator(db, '127.0.0.1', 9000); }
  const uid = (await soon(new Promise((yes, no) => { let tried = false; const off = onAuthStateChanged(auth, (u) => { if (u) return off(), yes(u); if (!tried) (tried = true), signInAnonymously(auth).catch(no); }); }))).uid;
  let skew = 0, up = false;
  onValue(ref(db, '.info/serverTimeOffset'), (s) => (skew = s.val() || 0));
  onValue(ref(db, '.info/connected'), (s) => (up = !!s.val()));
  const R = (code, p = '') => ref(db, `rooms/SUS-${code}${p && '/' + p}`);
  return {
    uid, now: () => Date.now() + skew, up: () => up,
    exists: async (code) => (await soon(get(R(code, 'host')))).val(),
    async claim(code) { try { await soon(set(R(code, 'host'), uid)); } catch (e) { if (/PERMISSION/i.test(e.message)) return false; throw e; } set(R(code, 'created'), serverTimestamp()).catch(oops('the date')); return true; },
    host(code, { onMsg, onPresence }) {
      const was = {}, offs = [
        onChildAdded(R(code, 'presence'), (s) => onPresence(s.key, true), oops('reading phones')), onChildRemoved(R(code, 'presence'), (s) => onPresence(s.key, false)),
        onChildAdded(R(code, 'intents'), (s) => { const v = s.val(); remove(s.ref).catch(oops('a tidy-up')); try { onMsg(v.pid, JSON.parse(v.json)); } catch (e) { console.info('skipped a message', e.message); } }),
      ];
      const beat = () => set(R(code, 'public/at'), serverTimestamp()).catch(oops('a heartbeat')); beat(); const iv = setInterval(beat, 4000);
      const put = (key, path, o) => { const j = JSON.stringify(o); if (was[key] === j) return; was[key] = j; set(R(code, path), j).catch((e) => { if (was[key] === j) delete was[key]; oops('an update')(e); }); };
      return { pub: (o) => put('pub', 'public/json', o), priv: (u, o) => put(u, `private/${u}/s`, o), close(wipe) { clearInterval(iv); offs.forEach((f) => f()); if (wipe) { set(R(code, 'public'), null).catch(() => {}); Object.keys(was).forEach((u) => u !== 'pub' && remove(R(code, `private/${u}`)).catch(() => {})); } } };
    },
    join(code, { onPub, onPriv, onBeat, onUp }) {
      const me = R(code, `presence/${uid}`), offs = [
        onValue(R(code, 'public/json'), (s) => onPub(s.val() ? JSON.parse(s.val()) : null)), onValue(R(code, 'public/at'), (s) => onBeat(s.val() || 0)),
        onValue(R(code, `private/${uid}/s`), (s) => onPriv(s.val() ? JSON.parse(s.val()) : null)),
        onValue(ref(db, '.info/connected'), (s) => { if (s.val()) onDisconnect(me).remove().then(() => set(me, { on: true })).then(onUp).catch(oops('this phone')); }),
      ];
      return { send: (m) => push(R(code, 'intents'), { pid: uid, json: JSON.stringify(m) }).catch(oops('a tap')), close() { offs.forEach((f) => f()); remove(me).catch(() => {}); } };
    },
  };
}
