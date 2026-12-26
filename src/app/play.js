// The part you hold sideways: draws the room, moves you at once, smooths everybody else, and reads your thumbs.
import { C, BAND } from '../core/config.js';
import { ROOMS, DISGUISES, FRONT, stride, through, arrive, doorsOf, route } from '../core/map.js';
import { float, shines } from '../core/sim.js';
import { createRenderer, sprite, VH } from '../gfx/gl.js';
import { build, lightning } from '../gfx/scene.js';
import { play, setWind, gramophone, gramStop, fetchSong } from './audio.js';
const $ = (s) => document.querySelector(s);
const angle = (a, b, k) => a + (((((b - a) % 6.283185) + 9.424778) % 6.283185) - 3.141593) * k;
const buzz = (p) => navigator.vibrate?.(p);
const G_ROOM = ROOMS.findIndex((r) => r.items.some((i) => i.k === 'gramophone')),
  G_AT = ROOMS[G_ROOM].items.find((i) => i.k === 'gramophone');
const NAMES = { plant: 'Plant', armchair: 'Armchair', clock: 'Clock', armor: 'Armor', lamp: 'Lamp', sidetable: 'Table' };
const WAY = { n: 'TOP DOOR', s: 'BOTTOM DOOR', w: 'LEFT DOOR', e: 'RIGHT DOOR', trap: 'TRAPDOOR' };
export async function createPlay({ stage, send, soft, fps = 0 }) {
  const cv = $('#view'),
    gfx = await createRenderer(cv);
  let on = false,
    room = null, // latest checkpoint: names, characters
    v = null, // latest view
    me = null, // where I think I am
    hist = [],
    shut = null, // the door behind me, closed for a moment
    crossed = { from: -1, at: -1e9, dir: [0, 0] }, // a doorway I took before the referee said so
    buf = [],
    skew = null,
    gap = 70,
    lastAt = 0,
    evn = -1,
    myPid = null,
    seq = 0,
    taps = [0, 0],
    pick = 0,
    raf = 0,
    last = 0,
    acc = 0,
    stepT = 0,
    zapped = 0,
    creakAt = 0,
    scareT = 0,
    portrait = false,
    secs = -1,
    was = {};
  const faces = { spook: 'art/face.png' };
  // ---- layout. If the phone is upright we lay the stage on its side, so rotation lock doesn't matter.
  function fit() {
    const w = innerWidth,
      h = innerHeight;
    portrait = h > w;
    const L = Math.max(w, h),
      S = Math.min(w, h);
    stage.style.width = L + 'px';
    stage.style.height = S + 'px';
    stage.style.transform = portrait ? `translate(${w}px,0) rotate(90deg)` : '';
    stage.classList.toggle('turned', portrait);
    const k = Math.min(S / VH, L / 480),
      vw = Math.min(640, Math.max(480, Math.round(L / k / 2) * 2));
    gfx.size(vw);
    cv.style.width = vw * k + 'px';
    cv.style.height = VH * k + 'px';
  }
  addEventListener('resize', fit);
  screen.orientation?.addEventListener?.('change', () => setTimeout(fit, 100));
  const at = (e) => (portrait ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]);
  // ---- thumbs
  const stick = { id: null, x: 0, y: 0, ax: 0, ay: 0 },
    keys = new Set(),
    base = $('#stick'),
    nub = $('#nub');
  const aim = () => {
    let x = stick.ax,
      y = stick.ay;
    if (keys.size) (x = keys.has('d') - keys.has('a')), (y = keys.has('s') - keys.has('w'));
    const m = Math.hypot(x, y);
    return m < 0.2 ? [0, 0] : [x / m, y / m];
  };
  const drop = () => {
    stick.id = null;
    stick.ax = stick.ay = 0;
    base.classList.remove('on');
    base.style.cssText = '';
    nub.style.transform = '';
  };
  stage.addEventListener('pointerdown', (e) => {
    if (!on || e.target.closest('button') || stick.id !== null) return;
    const [x, y] = at(e);
    if (x > stage.offsetWidth * 0.55) return;
    stick.id = e.pointerId;
    stick.x = Math.max(62, x);
    stick.y = Math.min(stage.offsetHeight - 58, Math.max(58, y));
    base.style.left = stick.x + 'px';
    base.style.top = stick.y + 'px';
    base.style.bottom = 'auto';
    base.classList.add('on');
    drag(e);
  });
  const drag = (e) => {
    if (e.pointerId !== stick.id) return;
    const [x, y] = at(e);
    let dx = (x - stick.x) / 44,
      dy = (y - stick.y) / 44;
    const m = Math.hypot(dx, dy);
    if (m > 1) (dx /= m), (dy /= m);
    stick.ax = dx;
    stick.ay = dy;
    nub.style.transform = `translate(${dx * 30}px,${dy * 30}px)`;
  };
  addEventListener('pointermove', drag);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => e.pointerId === stick.id && drop());
  addEventListener('blur', () => (drop(), keys.clear()));
  const tap = (i) => {
    taps[i]++;
    buzz(12);
    push(true);
  };
  const press = (el, f) => el.addEventListener('pointerdown', (e) => (e.preventDefault(), on && !el.disabled && f()));
  press($('#a'), () => tap(0));
  press($('#b'), () => {
    if (v?.role !== 'mon' || v.hid !== undefined) return tap(1);
    $('#picks').hidden = !$('#picks').hidden;
  });
  DISGUISES.forEach((k, i) => {
    const b = document.createElement('button'),
      [x, y, w, h] = sprite(k),
      s = Math.min(52 / w, 52 / h);
    b.innerHTML = `<i style="width:${w}px;height:${h}px;background-position:-${x}px -${y}px;transform:translate(-50%,-50%) scale(${s})"></i><span>${NAMES[k]}</span>`;
    b.dataset.k = k;
    press(b, () => ((pick = i), ($('#picks').hidden = true), tap(1)));
    $('#picks').append(b);
  });
  const KEY = { ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'a', ArrowRight: 'd', w: 'w', a: 'a', s: 's', d: 'd' };
  addEventListener('keydown', (e) => {
    if (!on) return;
    if (KEY[e.key]) keys.add(KEY[e.key]), e.preventDefault();
    else if (!e.repeat && (e.key === 'j' || e.key === ' ')) e.preventDefault(), tap(0);
    else if (!e.repeat && e.key === 'k') $('#b').dispatchEvent(new PointerEvent('pointerdown'));
  });
  addEventListener('keyup', (e) => keys.delete(KEY[e.key]));
  let sentAt = 0;
  function push(now) {
    const t = performance.now();
    if (!now && t - sentAt < 33) return;
    sentAt = t;
    // keep stepping through a doorway for a moment, so letting go of the stick right there can't strand the referee's copy of me
    const [x, y] = t - crossed.at < 160 ? crossed.dir : aim();
    seq = Math.max(seq + 1, Math.floor(Date.now() / 10) % 1e10);
    if (me) hist.push([seq, me.room, me.x, me.y]);
    if (hist.length > 60) hist.shift();
    send(`${seq}|${x.toFixed(2)}|${y.toFixed(2)}|${taps[0]}|${taps[1]}|${pick}`);
  }
  // ---- what the referee tells us
  const seat = (i) => room?.p[room.seats[i]];
  function caption(t, big) {
    const c = $('#cap');
    c.textContent = t;
    c.className = big ? 'big' : '';
    void c.offsetWidth;
    c.classList.add('go');
  }
  const side = (r) => {
    const a = (r % 3) - ((me?.room ?? 4) % 3);
    return Math.max(-0.8, Math.min(0.8, a * 0.7));
  };
  function events(list) {
    if (evn < 0) evn = Math.max(0, ...list.map((e) => e.n)); // joined just now: old news stays old
    for (const e of list) {
      if (e.n <= evn) continue;
      evn = e.n;
      const p = e.i !== undefined && seat(e.i);
      if (e.k === 'caught') {
        if (room.seats[e.i] === myPid) scare(e.by);
        else {
          play('scream', e.room === me?.room ? 0.9 : 0.5, side(e.room));
          caption(v.role === 'mon' ? `You got ${p.name}!` : `${e.by === undefined ? 'The Spook' : BAND[e.by].name} got ${p.name}`);
          buzz(80);
        }
      } else if (e.k === 'knock') play('knock', e.room === me?.room ? 1 : 0.6, side(e.room)), caption(`KNOCK KNOCK... ${ROOMS[e.room].name}`);
      else if (e.k === 'flick' && e.room === me?.room) play('flicker', 0.7), caption('The lights flicker');
      else if (e.k === 'boo' && e.room === me?.room) play('boo', 1), v.role !== 'mon' && (caption('IT WAS THE SPOOK!', 1), buzz([60, 40, 120]));
      else if (e.k === 'pick') play('pick', 0.7), caption('Fresh batteries');
      else if (e.k === 'lamp') play('bell', 0.45), e.lit < v.lan?.[1] && caption(`${ROOMS[e.room].name} lantern lit. ${v.lan[1] - e.lit} to go`);
      else if (e.k === 'open') play('sunrise', 0.9), buzz([80, 60, 80]), caption(v.role === 'mon' ? 'THE FRONT DOOR IS OPEN! Stop them!' : v.role === 'live' ? 'THE FRONT DOOR IS OPEN! RUN!' : 'THE FRONT DOOR IS OPEN!');
      else if (e.k === 'escaped') {
        const mine = room.seats[e.i] === myPid;
        play(mine ? 'sunrise' : 'pick', 0.8);
        caption(mine ? 'YOU GOT OUT!' : `${p.name} got out!`);
      } else if (e.k === 'nofit') caption('No room to hide here');
    }
  }
  const FACE = $('#scare img');
  function scare(by) {
    scareT = performance.now();
    FACE.src = faces[by] || faces.spook;
    gramStop(); // dead silence, then the shriek
    const f = $('#scare');
    f.className = soft() ? 'soft' : 'hard';
    play('shriek', soft() ? 0.25 : 1);
    buzz([200, 60, 300]);
    setTimeout(() => (f.className = 'off'), 1500);
  }
  function onView(n) {
    if (v && n.c < v.c - 0.001 && v.c - n.c < 3) return; // arrived out of order
    const t = performance.now(),
      old = v;
    v = n;
    if (!on) return;
    if (old && n.c - old.c > 0) gap += (Math.min(400, (n.c - old.c) * 1000) - gap) * 0.1;
    const off = t - n.c * 1000;
    skew = skew === null || Math.abs(off - skew) > 1500 ? off : off < skew ? skew + (off - skew) * 0.3 : skew + (off - skew) * 0.02;
    lastAt = t;
    events(n.ev || []);
    if (!n.me) return;
    const [r, x, y, d] = n.me;
    if (!me || old?.role !== n.role) (me = { room: r, x, y, d, mv: 0 }), (hist = []);
    const h = hist.findLast((q) => q[0] <= n.seq);
    if (h) hist = hist.filter((q) => q[0] >= h[0]);
    if (h && h[1] === r) {
      const ex = x - h[2],
        ey = y - h[3],
        k = Math.hypot(ex, ey) > 26 ? 1 : 0.18;
      if (me.room === r) (me.x += ex * k), (me.y += ey * k);
      for (const q of hist) (q[2] += ex * k), (q[3] += ey * k);
    } else if (h && r === crossed.from && t - crossed.at < 900) {
      // the referee is a step behind me at a doorway; it will catch up
    } else if (me.room !== r || Math.hypot(me.x - x, me.y - y) > 26) {
      if (me.room !== r) {
        const b = n.role !== 'ghost' && doorsOf(r).find((e) => e.to === me.room);
        shut = b ? { room: r, side: b.side, until: t + C.doorNoReturn * 1000 } : null;
        crossed.from = -1;
        entered(r);
      }
      Object.assign(me, { room: r, x, y });
      hist = [];
    }
    if (buf.length && buf.at(-1).me[0] !== r) buf = [];
    buf.push(n);
    if (buf.length > 12) buf.shift();
  }
  function entered(r) {
    $('#where').textContent = ROOMS[r].name;
    if (r === G_ROOM && !v.band && v.role !== 'ghost') caption('The gramophone is playing...');
    const w = $('#where');
    w.classList.remove('go');
    void w.offsetWidth;
    w.classList.add('go');
    stage.classList.remove('cut');
    void stage.offsetWidth;
    stage.classList.add('cut');
    if (v.role !== 'ghost') play('creak' + (Math.random() < 0.5 ? 0 : 1), 0.4);
  }
  // ---- every frame
  function smooth() {
    if (!buf.length) return { who: [], mon: null, band: [] };
    const t = (performance.now() - skew) / 1000 - Math.min(0.3, Math.max(0.09, (gap * 1.5) / 1000));
    let b = buf.length - 1;
    while (b > 0 && buf[b - 1].c >= t) b--;
    const B = buf[b],
      A = buf[b - 1] || B,
      k = B === A ? 1 : Math.min(1, Math.max(0, (t - A.c) / (B.c - A.c)));
    const mix = (p, q) => (!p || Math.hypot(p[0] - q[0], p[1] - q[1]) > 60 ? { x: q[0], y: q[1], d: q[2], mv: q[3] } : { x: p[0] + (q[0] - p[0]) * k, y: p[1] + (q[1] - p[1]) * k, d: angle(p[2], q[2], k), mv: q[3] });
    const N = buf.at(-1);
    return {
      who: B.who.map((q) => ({ ...mix(A.who.find((p) => p[0] === q[0])?.slice(1), q.slice(1)), lit: q[5], ghost: q[6], ch: seat(q[0])?.ch || 'percy' })),
      band: (B.band || []).map((q) => ({ ...mix(A.band?.find((p) => p[0] === q[0])?.slice(1), q.slice(1)), k: q[0], stun: q[5] })),
      mon: N.fake ? null : B.mon && { ...mix(A.mon, B.mon), stun: B.mon[4] },
    };
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (fps && t - last < 1000 / fps) return void push();
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    push();
    if (!v?.me || !me) return;
    const [ax, ay] = aim(),
      free = !v.pause && performance.now() - lastAt < 1200 && (v.role === 'mon' ? v.ph === 'hunt' && v.hid === undefined && !v.stun : v.ph === 'head' || v.ph === 'hunt');
    me.mv = 0;
    if (free && (ax || ay)) {
      me.d = Math.atan2(ay, ax);
      me.mv = 1;
      const s = v.role === 'ghost' ? C.ghostSpeed : C.playerSpeed * (v.role === 'mon' ? C.monsterEdge : 1);
      if (v.role === 'ghost') {
        const r = me.room;
        float(me, ax * s * dt, ay * s * dt * C.depth);
        if (me.room !== r) buf = [];
      } else {
        Object.assign(me, stride(me.room, me.x, me.y, ax * s * dt, ay * s * dt * C.depth, v.fake ? [{ k: v.fake[0], x: v.fake[1], y: v.fake[2] }] : []));
        const d = through(me.room, me.x, me.y, ax, ay);
        if (d && shut && t < shut.until && shut.room === me.room && shut.side === d.side) {
          if (!shut.told && t > shut.until - C.doorNoReturn * 1000 + 500) (shut.told = 1), caption('It jammed behind you. Give it a second.');
        } else if (d) {
          const a = arrive(d);
          crossed = { from: me.room, at: t, dir: [ax, ay] };
          Object.assign(me, { room: a.room, x: a.x, y: a.y });
          shut = { room: a.room, side: a.back.side, until: t + C.doorNoReturn * 1000 + 300 };
          buf = [];
          entered(a.room);
        }
      }
      if ((stepT += dt) > 0.32) (stepT = 0), v.role === 'live' && play('step', 0.25, 0, 0.9 + Math.random() * 0.3), v.role === 'mon' && play('stomp', 0.35);
    }
    const same = v.me[0] === me.room;
    const o = smooth();
    gfx.draw(
      build({ room: me.room, role: v.role, c: v.c, me: { ...me, ch: room?.p[myPid]?.ch || 'percy', lit: v.lit && v.role === 'live', low: v.bat < 0.15 }, who: same ? o.who : [], mon: same ? o.mon : null, band: v.band && (same ? o.band : []), fake: same ? v.fake : null, pop: v.pop, bt: same ? v.bt : [], lt: same ? v.lt : [], open: v.open, flick: same && v.flick, sniff: same ? v.sniff : null, stun: v.stun }, t / 1000),
    );
    const z = lightning(v.c);
    if (z > 0 && !zapped) (zapped = 1), setTimeout(() => on && play('thunder', 0.55), 500);
    if (!z) zapped = 0;
    if ((acc += dt) > 0.1) (acc = 0), hud(t), music();
  }
  const set = (el, k, x) => {
    const key = el.id + k;
    if (was[key] === x) return;
    was[key] = x;
    k === 'text' ? (el.textContent = x) : k === 'hidden' ? (el.hidden = x) : k === 'cls' ? (el.className = x) : k === 'off' ? (el.disabled = x) : el.style.setProperty(k, x);
  };
  let stompAt = 0;
  // The Ballroom gramophone: loud beside it, muffled through the walls, gone three rooms away.
  function music() {
    if (performance.now() - scareT < 1500) return;
    if (v.th) {
      // AJR mode: a muffled thump through the walls, then clear and louder the closer they are in here
      const [k, pan] = v.th;
      return gramophone(v.c, k * (v.role === 'live' ? 1 : 0.45), k < 0.2 ? 320 : 3000 + 14000 * (k - 0.35), pan, 'ajr');
    }
    const far = Math.abs((me.room % 3) - (G_ROOM % 3)) + Math.abs(((me.room / 3) | 0) - ((G_ROOM / 3) | 0)),
      d = Math.hypot(me.x - G_AT.x, (me.y - G_AT.y) * 1.4);
    gramophone(v.c, far ? [0, 0.16, 0.06, 0.015][Math.min(3, far)] : 0.75 - 0.35 * Math.min(1, d / 300), far ? 1100 / far : 5200, far ? side(G_ROOM) : Math.max(-0.7, Math.min(0.7, (G_AT.x - me.x) / 300)));
  }
  function hud(t) {
    const hunt = v.ph === 'hunt',
      left = hunt ? 0 : Math.max(0, Math.ceil((v.ph === 'reveal' ? C.reveal : C.headStart) - v.pt)),
      mon = v.role === 'mon',
      live = v.role === 'live';
    const way = v.open && route(me.room, FRONT.room);
    set($('#clock'), 'text', !hunt ? `0:${String(left).padStart(2, '0')}` : v.open ? (live ? 'RUN!' : 'DOOR OPEN') : `${v.lan[0]} / ${v.lan[1]}`);
    set($('#clockwhat'), 'text', hunt ? (!v.open ? 'LANTERNS LIT' : way ? `GRAND HALL: ${WAY[way.side]}` : 'FRONT DOOR IS RIGHT HERE') : v.ph === 'head' ? (mon ? 'UNTIL YOU WAKE' : v.band ? 'UNTIL THE BAND STARTS' : 'UNTIL IT WAKES') : 'GET READY');
    set($('#top'), 'cls', hunt && v.open ? 'soon' : '');
    set($('#alive'), 'text', `${v.left} ALIVE`);
    if (left !== secs) {
      secs = left;
      if (v.ph === 'head' && left <= 3 && left > 0) play('tick', 0.6);
    }
    set($('#bat'), 'hidden', !live);
    if (live) {
      set($('#batfill'), 'width', Math.round(v.bat * 100) + '%');
      set($('#bat'), 'cls', v.bat <= 0 ? 'dead' : v.bat < 0.25 ? 'low' : '');
    }
    set($('#role'), 'hidden', live);
    if (!live) set($('#role'), 'text', mon ? 'THE SPOOK' : v.out ? 'YOU GOT OUT' : 'GHOST');
    // reveal card
    const card = v.ph === 'reveal';
    set($('#card'), 'hidden', !card);
    if (card) set($('#card'), 'cls', mon ? 'mon' : live ? 'live' : 'ghost'), set($('#cardhead'), 'text', mon ? 'YOU ARE THE SPOOK' : live ? (v.band ? 'ESCAPE THE BAND' : 'ESCAPE') : 'YOU ARE A GHOST'), set($('#cardtext'), 'text', mon ? 'Touch them before they light the lanterns and get out. Hide as furniture when they get careful.' : live ? `${v.band ? 'Jack, Adam and Ryan are coming for you. If you hear their song clearly, one is in the room. ' : ''}Find lanterns and hold your light on them. Light ${v.lan[1]} to unlock the front door, then run.` : 'You came in late. Haunt this round, play the next one.');
    set($('#sleep'), 'hidden', !(mon && v.ph === 'head'));
    if (mon && v.ph === 'head') set($('#sleepn'), 'text', String(left));
    set($('#wait'), 'hidden', v.pause === undefined && !v.skip && t - lastAt < 2500);
    if (v.pause !== undefined) set($('#wait'), 'text', 'The lights went out... hang on');
    else if (v.skip) set($('#wait'), 'text', 'Only CPUs left. Skipping ahead...');
    else set($('#wait'), 'text', 'Finding the others...');
    // buttons
    const A = $('#a'),
      B = $('#b'),
      cd = v.cd || [0, 0];
    set(A, 'text', live ? (v.lit ? 'LIGHT OFF' : 'LIGHT ON') : mon ? (v.sniff ? 'SNIFFING' : cd[0] > 0 ? Math.ceil(cd[0]) : 'SNIFF') : cd[0] > 0 ? Math.ceil(cd[0]) : 'FLICKER');
    set(A, 'off', live ? v.bat <= 0 : cd[0] > 0 || !hunt || v.hid !== undefined);
    set(A, 'cls', 'act ' + (live ? 'light' + (v.lit ? ' lit' : '') : mon ? 'mon' : 'ghost'));
    set(B, 'hidden', live);
    if (!live) {
      const w = mon ? cd[1] : cd[0];
      set(B, 'text', mon ? (v.hid !== undefined ? 'POP OUT' : w > 0 ? Math.ceil(w) : 'HIDE AS') : w > 0 ? Math.ceil(w) : 'KNOCK');
      set(B, 'off', !hunt || (mon ? w > 0 && v.hid === undefined : w > 0));
      set(B, 'cls', 'act ' + (mon ? 'mon' : 'ghost') + (v.hid !== undefined ? ' hot' : ''));
    }
    if (!mon || !hunt || cd[1] > 0 || v.hid !== undefined) $('#picks').hidden = true;
    const wick = live && hunt && !v.open && v.me[0] === me.room && v.lt.find((l) => l[2] < 1 && shines({ ...me, lit: v.lit }, { room: me.room, x: l[0], y: l[1] }));
    set($('#hid'), 'hidden', v.hid === undefined && !wick);
    if (wick) set($('#hid'), 'text', `Lighting the lantern... ${Math.round(wick[2] * 100)}%`);
    if (v.hid !== undefined && v.fake) set($('#hid'), 'text', `You are ${v.fake[0] === 'armchair' || v.fake[0] === 'armor' ? 'an' : 'a'} ${NAMES[v.fake[0]].toLowerCase()}. ${Math.ceil(v.hid)}`);
    set($('#edge'), 'cls', !mon && hunt && v.near ? 'near' + v.near : '');
    if (hunt && !mon && v.near && t > stompAt) (stompAt = t + (v.near === 2 ? 520 : 760)), v.band || play('stomp', v.near === 2 ? 0.9 : 0.35), v.near === 2 && live && play('heart', 0.5);
    if (hunt && t > creakAt) (creakAt = t + 9000 + Math.random() * 12000), play('creak' + (Math.random() < 0.5 ? 0 : 1), 0.25, Math.random() * 1.4 - 0.7);
  }
  return {
    onView,
    setRoom(r, pid) {
      room = r;
      myPid = pid;
      if (r.mode && !faces[0]) BAND.forEach((b, k) => ((faces[k] = `art/face_${b.id}.png`), (new Image().src = faces[k])));
      if (r.mode) fetchSong('ajr');
    },
    get scaring() {
      return performance.now() - scareT < 1500;
    },
    get debug() {
      return { v, me, taps, gap };
    },
    show(yes) {
      if (yes === on) return;
      on = yes;
      stage.hidden = !yes;
      if (yes) {
        was = {};
        buf = [];
        hist = [];
        me = null;
        skew = null;
        fit();
        last = performance.now();
        raf = requestAnimationFrame(frame);
        setWind(0.55);
      } else cancelAnimationFrame(raf), drop(), setWind(0.3), gramStop(), ($('#picks').hidden = true);
    },
    /** A different game: forget the last one's clock and event numbers. */
    reset() {
      evn = -1;
      v = null;
      skew = null;
      this.newRound();
    },
    newRound() {
      me = null;
      shut = null;
      crossed.from = -1;
      crossed.at = -1e9;
      buf = [];
      hist = [];
      $('#cap').className = $('#where').className = '';
      $('#scare').className = 'off';
    },
  };
}
