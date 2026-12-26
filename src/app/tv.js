// The whole mansion on a TV or computer, for everybody in the room to watch. The Spook is never drawn: this screen isn't even told where it is.
import { ROOMS, FRONT, W, H } from '../core/map.js';
import { C, BAND } from '../core/config.js';
import { hand } from '../gfx/scene.js';
import atlas from '../gfx/atlas.json';
import { play, gramophone, gramStop } from './audio.js';
const $ = (s) => document.querySelector(s);
const GAP = 8,
  PAD = 80, // room pictures are wider than the room
  MW = W * 3 + GAP * 2,
  MH = H * 3 + GAP * 2;
const left = (r) => (r % 3) * (W + GAP),
  top = (r) => ((r / 3) | 0) * (H + GAP);
const load = (src) => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => no(new Error('picture ' + src));
  i.src = src;
});
const face = (d) => (Math.sin(d) < -0.75 ? 'b' : Math.sin(d) > 0.75 ? 'f' : 's');
export async function createTv() {
  const cv = $('#map'),
    g = cv.getContext('2d'),
    dark = document.createElement('canvas'),
    k = dark.getContext('2d');
  cv.width = dark.width = MW;
  cv.height = dark.height = MH;
  const [pic, ...rooms] = await Promise.all(['art/atlas.png', ...ROOMS.map((_, i) => `art/room${i}.png`)].map(load));
  let on = false,
    room = null,
    v = null,
    at = {}, // where each player is drawn, by seat
    evn = -1,
    raf = 0,
    last = 0,
    seen = 0;
  const sprite = (n, x, y, flip) => {
    const [ax, ay, w, h, cx, cy] = atlas.s[n];
    g.save();
    g.translate(Math.round(x), Math.round(y));
    if (flip) g.scale(-1, 1);
    g.drawImage(pic, ax, ay, w, h, -cx, -cy, w, h);
    g.restore();
  };
  const hole = (x, y, r, a) => {
    const q = k.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(0,0,0,${a})`);
    q.addColorStop(1, 'rgba(0,0,0,0)');
    k.fillStyle = q;
    k.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const cone = (c, x, y, d, r, fill) => {
    const q = c.createRadialGradient(x, y, 4, x, y, r);
    q.addColorStop(0, fill(1));
    q.addColorStop(1, fill(0));
    c.fillStyle = q;
    c.beginPath();
    c.moveTo(x, y);
    for (let i = -6; i <= 6; i++) c.lineTo(x + Math.cos(d + i * 0.06) * r, y + Math.sin(d + i * 0.06) * r * C.depth);
    c.fill();
  };
  const inRoom = (c, r, f) => {
    c.save();
    c.beginPath();
    c.rect(left(r), top(r), W, H);
    c.clip();
    c.translate(left(r), top(r));
    f();
    c.restore();
  };
  const word = (t, x, y, size, color) => {
    g.font = `${size}px Pix, monospace`;
    g.lineWidth = 6;
    g.lineJoin = 'round';
    g.strokeStyle = '#050305';
    g.strokeText(t, x, y);
    g.fillStyle = color;
    g.fillText(t, x, y);
  };
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 30) return;
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!v?.w || !room) return;
    const who = v.w.map(([i, r, x, y, d, mv, lit]) => {
      let p = at[i];
      if (!p || p.r !== r || Math.hypot(p.x - x, p.y - y) > 70) p = at[i] = { r, x, y };
      const f = Math.min(1, dt * 11);
      p.x += (x - p.x) * f;
      p.y += (y - p.y) * f;
      return { x: p.x, y: p.y, r, d, mv, lit, p: room.p[room.seats[i]] };
    }).filter((q) => q.p);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#050305';
    g.fillRect(0, 0, MW, MH);
    k.globalCompositeOperation = 'source-over';
    k.clearRect(0, 0, MW, MH);
    k.fillStyle = 'rgba(5,4,14,.66)';
    k.fillRect(0, 0, MW, MH);
    k.globalCompositeOperation = 'destination-out';
    ROOMS.forEach((R, r) => {
      const here = who.filter((q) => q.r === r),
        lamps = v.lt.filter((l) => l[0] === r),
        open = v.open && r === FRONT.room;
      inRoom(g, r, () => {
        g.drawImage(rooms[r], -PAD, 0);
        for (const x of R.windows) sprite('glass', x, 64);
        if (r === FRONT.room) sprite(v.open ? 'door_open' : 'door_shut', FRONT.x, 86);
        const all = [...R.items.map((i) => ({ y: i.y, f: () => sprite(i.k, i.x, i.y) })), ...lamps.map(([, x, y]) => ({ y, f: () => sprite('lantern_on', x, y) })), ...here.map((q) => ({ y: q.y, f: () => sprite(`${q.p.ch}_${face(q.d)}${q.mv ? [1, 0, 2, 0][Math.floor(t / 140) % 4] : 0}`, q.x, q.y, face(q.d) === 's' && Math.cos(q.d) < 0) }))];
        for (const o of all.sort((a, b) => a.y - b.y)) o.f();
      });
      inRoom(k, r, () => {
        for (const x of R.windows) hole(x, 40, 60, 0.6);
        for (const i of R.items) if (i.k === 'candles' || i.k === 'table' || i.k === 'desk') hole(i.x, i.y - 40, 90, 0.75);
        for (const [, x, y] of lamps) hole(x, y - 14, 330, 1), hole(x, y - 14, 330, 0.8);
        if (open) hole(FRONT.x, 70, 200, 1);
        for (const q of here) {
          hole(q.x, q.y - 20, 62, 0.95);
          if (q.lit) cone(k, ...hand(q), q.d, 210, (a) => `rgba(0,0,0,${a})`);
        }
      });
    });
    g.drawImage(dark, 0, 0);
    ROOMS.forEach((R, r) => {
      inRoom(g, r, () => {
        g.globalCompositeOperation = 'lighter';
        for (const q of who) if (q.r === r && q.lit) cone(g, ...hand(q), q.d, 190, (a) => `rgba(255,214,140,${a * 0.3})`);
        for (const l of v.lt) if (l[0] === r) (g.fillStyle = 'rgba(255,150,50,.07)'), g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
        g.textAlign = 'left';
        word(R.name, 10, 24, 24, '#a99c8c');
        g.textAlign = 'center';
        const put = [{ x: 0, y: 24, half: 140 }]; // the room's name, then everybody's, each in the nearest free line
        for (const q of who) if (q.r === r) {
          const n = q.p.name,
            half = (g.font = '26px Pix, monospace') && g.measureText(n).width / 2 + 6,
            x = Math.max(half, Math.min(W - half, q.x)),
            y0 = Math.max(24, q.y - 46),
            y = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6].map((k) => y0 + k * 21).find((y) => y >= 24 && y < H && !put.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < 20)) ?? y0;
          put.push({ x, y, half });
          word(n, x, y, 26, '#efe6d2');
        }
      });
    });
    if (v.c && !room.mode) gramophone(v.c, 0.45, 5200, 0);
  }
  function caption(t) {
    const c = $('#tvcap');
    c.textContent = t;
    c.classList.remove('go');
    void c.offsetWidth;
    c.classList.add('go');
  }
  function events(list) {
    if (evn < 0) evn = Math.max(0, ...list.map((e) => e.n));
    for (const e of list) {
      if (e.n <= evn) continue;
      evn = e.n;
      const p = e.i !== undefined && room?.p[room.seats[e.i]];
      if (e.k === 'caught') play('scream', 0.9), caption(`${e.by === undefined ? 'The Spook' : BAND[e.by].name} got ${p.name}`);
      else if (e.k === 'knock') play('knock', 0.8), caption(`KNOCK KNOCK... ${ROOMS[e.room].name}`);
      else if (e.k === 'lamp') play('bell', 0.5), e.lit < v.lan[1] && caption(`${ROOMS[e.room].name} lantern lit. ${v.lan[1] - e.lit} to go`);
      else if (e.k === 'open') play('sunrise', 0.9), caption('THE FRONT DOOR IS OPEN!');
      else if (e.k === 'escaped') play('pick', 0.9), caption(`${p.name} got out!`);
    }
  }
  function hud() {
    if (!v?.w || !room) return;
    const s = Math.max(0, Math.ceil((v.ph === 'reveal' ? C.reveal : C.headStart) - v.pt)),
      hunt = v.ph === 'hunt';
    $('#tvbig').textContent = !hunt ? String(s) : v.open ? 'RUN!' : `${v.lan[0]} / ${v.lan[1]}`;
    $('#tvwhat').textContent = v.pause ? 'HANG ON' : !hunt ? (v.ph === 'head' ? (room.mode ? 'UNTIL THE BAND STARTS' : 'UNTIL THE SPOOK WAKES') : 'GET READY') : v.open ? 'THE FRONT DOOR IS OPEN' : 'LANTERNS LIT';
    $('#tvalive').textContent = `${v.left} still inside`;
  }
  return {
    setRoom: (r) => (room = r),
    onView(n) {
      if (v && n.c < v.c - 0.001 && v.c - n.c < 3) return;
      v = n;
      seen = performance.now();
      if (on) events(n.ev || []), hud();
    },
    newRound: () => ((at = {}), (evn = -1)),
    reset: () => ((v = room = null), (at = {}), (evn = -1)),
    get debug() {
      return { v, seen };
    },
    show(yes) {
      if (yes === on) return;
      on = yes;
      cancelAnimationFrame(raf);
      $('#tvcap').className = ''; // or the last round's news would play again
      if (yes) (raf = requestAnimationFrame(frame)), hud();
      else gramStop();
    },
  };
}
