// A pretend Firebase: a shared store plus messages. The same code backs the unit tests (one process) and ?net=local (tabs of one browser).
export function transport(uid, store, bus) {
  let on = true;
  const subs = new Set();
  const listen = (f) => (subs.add(f), () => subs.delete(f));
  bus.listen((m) => on && m.from !== uid && [...subs].forEach((f) => f(m)));
  const say = (m) => on && bus.post({ ...m, from: uid });
  const live = () => {
    if (!on) throw new Error('offline');
  };
  return {
    uid,
    now: () => Date.now(),
    online: () => on,
    setOnline: (v) => (on = v),
    async hostOf(key) {
      live();
      return store.get(key + '/host');
    },
    async readPublic(key) {
      live();
      return store.get(key + '/public');
    },
    async claim(key) {
      live();
      if (store.get(key + '/host')) return store.get(key + '/host') === uid;
      store.set(key + '/host', uid);
      say({ k: 'claim', key });
      return true;
    },
    watchHost(key, cb) {
      const poke = () => on && store.get(key + '/host') && cb(store.get(key + '/host'));
      const t = setInterval(poke, 300),
        off = listen((m) => m.k === 'claim' && m.key === key && poke());
      setTimeout(poke);
      return () => (clearInterval(t), off());
    },
    host(key) {
      let msg = () => {},
        pres = () => {},
        inp = () => {};
      const off = listen((m) => {
        if (m.key !== key) return;
        if (m.k === 'msg') pres(m.from, true), msg(m.from, m.d);
        else if (m.k === 'in') inp(m.from, m.d);
        else if (m.k === 'bye') pres(m.from, false);
      });
      return {
        publish(json) {
          if (on) store.set(key + '/public', json);
          say({ k: 'pub', key, d: json });
        },
        send: (to, d) => say({ k: 'snap', key, to, d }),
        onMsg: (f) => (msg = f),
        onPresence: (f) => (pres = f),
        onInput: (f) => (inp = f),
        close: off,
      };
    },
    join(key) {
      let snap = () => {};
      const offs = [listen((m) => m.k === 'snap' && m.key === key && m.to === uid && snap(m.d))];
      return {
        msg: (d) => say({ k: 'msg', key, d }),
        input: (d) => say({ k: 'in', key, d }),
        onPublic(f) {
          offs.push(listen((m) => m.k === 'pub' && m.key === key && f(m.d)));
          const j = store.get(key + '/public');
          if (j) setTimeout(() => f(j));
        },
        onSnap: (f) => (snap = f),
        close() {
          say({ k: 'bye', key });
          offs.forEach((f) => f());
        },
      };
    },
  };
}
export function memoryHub() {
  const data = new Map(),
    ears = [];
  const store = { get: (k) => data.get(k) ?? null, set: (k, v) => data.set(k, v) },
    bus = { listen: (f) => ears.push(f), post: (m) => setTimeout(() => ears.forEach((f) => f(m)), 2) };
  return { store, phone: (uid) => transport(uid, store, bus) };
}
export function browserTabs() {
  let uid = sessionStorage.getItem('sp-uid');
  if (!uid) sessionStorage.setItem('sp-uid', (uid = 'L' + Math.random().toString(36).slice(2, 10)));
  const ch = new BroadcastChannel('spook');
  const store = { get: (k) => localStorage.getItem('sp:' + k), set: (k, v) => localStorage.setItem('sp:' + k, v) };
  return transport(uid, store, { listen: (f) => ch.addEventListener('message', (e) => f(e.data)), post: (m) => ch.postMessage(m) });
}
