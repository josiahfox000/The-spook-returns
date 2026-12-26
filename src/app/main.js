// Screens: home, lobby, the game, scores.
import QR from 'qrcode';
import { C, CHARS } from '../core/config.js';
import { cleanName, fewest } from '../core/sim.js';
import { openTransport } from '../net/index.js';
import { createSession, lookup } from '../net/session.js';
import { createPlay } from './play.js';
import { createTv } from './tv.js';
import { unlock, play, mute, setWind, silence, gramState } from './audio.js';
import atlas from '../gfx/atlas.json';
const $ = (s) => document.querySelector(s),
  q = new URLSearchParams(location.search);
const store = {
  get: (k, d = '') => {
    try {
      return localStorage.getItem('spook-' + k) ?? d;
    } catch {
      return d;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem('spook-' + k, v);
    } catch {
      /* private browsing */
    }
  },
};
const WHY = {
  nogame: "There's no game with that code. Check the letters.",
  ended: 'That game is over. Ask for a new code.',
  version: 'Your page is out of date. Close it and open the link again.',
  full: 'That game is full. It holds 8 people.',
  'name-taken': 'Somebody already has that name. Pick another.',
  taken: 'Somebody just took that character.',
  few: `You need at least ${C.minPlayers} people to start.`,
  owner: 'Only the person who made the game can start it.',
  name: 'Type your name first.',
  offline: "You're not online. Check your Wi-Fi or signal.",
  wasplaying: 'This screen was just playing in that game. Give it 10 seconds and try again.',
  webgl: "This phone's browser can't draw the game. Update it, or try another phone.",
};
// Short rounds for testing: ?net=local&hunt=20
if (q.get('net') === 'local' || q.has('emu')) for (const k of ['hunt', 'score', 'headStart', 'reveal']) if (q.has(k)) C[k] = Number(q.get(k));
let T = null,
  S = null,
  P = null,
  V = null, // the map, when this screen is a TV
  room = null,
  ph = '',
  round = 0,
  busy = false,
  toastT = 0,
  seen = { n: 0, c: 0 }; // newest view, to spot checkpoints that arrive late
const soft = () => store.get('soft') === '1';
function toast(t) {
  const el = $('#toast');
  el.textContent = t;
  el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (el.hidden = true), 3600);
}
const oops = (e) => {
  const m = typeof e === 'string' ? e : e?.message || '';
  toast(WHY[m] || (/offline|network|answer/i.test(m) ? WHY.offline : 'Something went wrong. Try again.'));
  if (!WHY[m]) console.info('problem:', m);
};
const screen_ = (n) => document.querySelectorAll('.screen').forEach((s) => (s.hidden = s.id !== n));
const pic = (id, size) => {
  const [x, y, w, h] = atlas.s[id];
  return `<i class="pic" style="width:${w}px;height:${h}px;background-position:-${x}px -${y}px;zoom:${size}"></i>`;
};
const esc = (t) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// ---- home
$('#name').value = store.get('name');
$('#code').value = (q.get('r') || '').toUpperCase().slice(0, 4);
if ($('#code').value) document.body.classList.add('invited');
$('#code').addEventListener('input', (e) => (e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)));
async function begin(code) {
  if (busy) return;
  const name = cleanName($('#name').value);
  unlock();
  if (!name) return $('#name').focus(), toast(WHY.name);
  if (code !== null && code.length !== 4) return $('#code').focus(), toast('Type the 4-letter code.');
  store.set('name', name);
  busy = true;
  document.body.classList.add('busy');
  try {
    P ||= await createPlay({ stage: $('#stage'), send: (s) => S?.input(s), soft, fps: Number(q.get('fps')) || 0 });
    T ||= await openTransport();
    if (code) {
      const no = await lookup(T, code);
      if (no) return oops(no);
    }
    S?.close();
    P.reset();
    ph = '';
    round = 0;
    seen = { n: 0, c: 0 };
    S = createSession({ T, name, ch: store.get('ch') || undefined });
    hook(S);
    code ? await S.enter(code) : await S.create();
    const mine = S;
    for (let i = 0; i < 120 && S === mine && !S.room?.p[S.me]; i++) await new Promise((r) => setTimeout(r, 100));
    if (S !== mine) return; // turned away; the reason is already on screen
    if (!S.room?.p[S.me]) throw new Error('offline');
    history.replaceState(null, '', link());
    oneTab();
    awake();
  } catch (e) {
    S?.close();
    S = null;
    oops(e);
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
}
/** Be the TV: watch a game without playing in it. */
async function tv(code) {
  if (busy) return;
  unlock();
  if (code.length !== 4) return $('#code').focus(), toast('Type the 4-letter code from your phones.');
  busy = true;
  document.body.classList.add('busy');
  try {
    V ||= await createTv();
    T ||= await openTransport();
    const no = await lookup(T, code);
    if (no) return oops(no);
    S?.close();
    V.reset();
    ph = '';
    round = 0;
    S = createSession({ T, watch: true });
    hook(S);
    await S.enter(code);
    document.body.classList.add('tv');
    const u = new URL(location.href);
    u.searchParams.delete('r');
    u.searchParams.set('tv', code);
    history.replaceState(null, '', u.href);
    if (S.room) onRoom(S.room);
    oneTab();
    awake();
  } catch (e) {
    document.body.classList.remove('tv');
    S?.close();
    S = null;
    oops(e);
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
}
const asTv = (yes) => {
  document.body.classList.toggle('astv', yes);
  $('#tvgo').textContent = yes ? 'Back to playing' : 'Show it on a TV or computer';
  $('#join').textContent = yes ? 'Show the game' : 'Join';
};
$('#tvgo').onclick = () => (asTv(!document.body.classList.contains('astv')), $('#code').focus());
const go = () => {
  if (!document.body.classList.contains('astv')) return begin($('#code').value);
  document.documentElement.requestFullscreen?.().catch(() => {});
  tv($('#code').value);
};
$('#new').onclick = () => begin(null);
$('#join').onclick = go;
$('#code').addEventListener('keydown', (e) => e.key === 'Enter' && go());
$('#name').addEventListener('keydown', (e) => e.key === 'Enter' && ($('#code').value ? begin($('#code').value) : $('#name').blur()));
const link = () => {
  const u = new URL(location.href);
  u.searchParams.delete('tv');
  u.searchParams.set('r', S.code);
  return u.href;
};
function leave() {
  S?.close();
  S = room = null;
  $('#net').hidden = true;
  ph = '';
  P?.show(false);
  V?.show(false);
  document.body.classList.remove('tv', 'playing');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  setWind(0);
  $('#net').hidden = true;
  const u = new URL(location.href);
  u.searchParams.delete('r');
  u.searchParams.delete('tv');
  history.replaceState(null, '', u.href);
  $('#code').value = '';
  document.body.classList.remove('invited');
  screen_('home');
}
// The same phone in two tabs would fight itself. The newest wins.
let tabs = null;
function oneTab() {
  if (!window.BroadcastChannel) return;
  tabs ||= new BroadcastChannel('spook-tabs');
  tabs.onmessage = ({ data }) => data === T.uid && S && (leave(), toast('You opened the game in another tab.'));
  tabs.postMessage(T.uid);
}
// ---- room
function hook(s) {
  s.on('room', (r) => s === S && onRoom(r));
  s.on('view', (v) => {
    if (s !== S || !v) return;
    seen = { n: s.n, c: v.c };
    const early = (v.ph === 'score' || v.ph === 'over') && room?.ph !== v.ph; // the points come with the checkpoint, a moment later
    if (s.watch) return void (v.ph !== ph && room && !early && tvTurn(v.ph), V.onView(v));
    if (v.ph !== ph && !early) turn(v.ph);
    P.onView(v);
  });
  s.on('error', (e) => {
    if (e === 'name-taken' || e === 'full' || e === 'name') leave();
    if (e === 'name-taken') $('#code').value = s.code; // so another name is all they have to type
    if (e === 'taken') store.set('ch', '');
    oops(e);
  });
  s.on('status', (t) => ($('#net').hidden = t === 'ok') || ($('#net').textContent = t === 'offline' ? "You're offline. Reconnecting..." : 'Switching phones...'));
}
function onRoom(r) {
  room = r;
  if (S.watch) {
    V.setRoom(r);
    if (r.round !== round) (round = r.round), V.newRound();
    if (r.ph !== ph && !(V.debug.v && performance.now() - V.debug.seen < 1500 && r.clock < V.debug.v.c)) tvTurn(r.ph);
    tvWho();
    if (r.ph === ph && (ph === 'score' || ph === 'over')) scores();
    return;
  }
  P.setRoom(r, S.me);
  if (!r.p[S.me]) return; // still being let in
  if (r.round !== round) (round = r.round), P.newRound();
  const late = r.n === seen.n && r.clock < seen.c - 0.02;
  if (r.ph !== ph && !late && (!S.ref || r.ph === 'lobby')) turn(r.ph);
  if (ph === 'lobby') lobby();
  if (r.ph === ph && (ph === 'score' || ph === 'over')) scores();
}
function turn(p) {
  if (!room?.p[S.me]) return; // not let in yet; the next update tries again
  const from = ph;
  ph = p;
  const game = p === 'reveal' || p === 'head' || p === 'hunt';
  if (p === 'reveal' && from !== 'reveal') P.newRound();
  // let the scream finish before the scoreboard covers it
  if (!game && P.scaring) return void setTimeout(() => S && ph === p && show(p, from), 1500);
  show(p, from);
}
function show(p, from) {
  const game = p === 'reveal' || p === 'head' || p === 'hunt';
  P.show(game);
  document.body.classList.toggle('playing', game);
  if (game) {
    $('#help').close(); // it would cover the game, and can't be scrolled to its button now
    screen_('');
    if (p === 'reveal') play('reveal', 0.9);
    if (p === 'hunt' && from === 'head') play('bell', 0.9);
  } else if (p === 'lobby') lobby(), screen_('lobby');
  else {
    if (from === 'hunt' || p === 'over') play(room.note === 'all' ? 'bell' : 'sunrise', 0.8);
    scores();
    screen_('score');
  }
}
// ---- the TV
function tvTurn(p) {
  const from = ph,
    game = p === 'reveal' || p === 'head' || p === 'hunt';
  ph = p;
  V.show(game);
  document.body.classList.toggle('playing', game);
  if (p === 'reveal') play('reveal', 0.9);
  if (p === 'hunt' && from === 'head') play('bell', 0.9);
  if (from === 'hunt') play(room.note === 'all' ? 'bell' : 'sunrise', 0.8);
  if (p === 'score' || p === 'over') scores(), screen_('score');
  else screen_('tv');
  $('#tvlobby').hidden = game;
  $('#tvgame').hidden = !game;
  tvWho();
}
let tvQr = '';
function tvWho() {
  if (tvQr !== S.code) (tvQr = S.code), QR.toCanvas($('#tvqr'), link(), { margin: 1, width: 320, color: { dark: '#0a070c', light: '#efe6d2' } }).catch(() => {});
  $('#tvcode').textContent = S.code;
  const lobby = ph === 'lobby',
    html = room.seats.map((i) => ({ i, ...room.p[i] })).map((p) => `<li class="${p.on ? '' : 'off'}">${pic(p.ch + '_f0', 1)}<b>${esc(p.name)}</b></li>`).join('');
  if (lobby && $('#tvpeople').innerHTML !== html) $('#tvpeople').innerHTML = html;
  $('#tvhint').textContent = room.seats.length < fewest(room) ? 'Scan to join on your phone.' : 'Scan to join, or start the night from the host\'s phone.';
}
let qrFor = '';
function lobby() {
  const r = room,
    me = r.p[S.me],
    on = r.seats.filter((i) => r.p[i].on).length,
    boss = r.owner === S.me || !r.p[r.owner]?.on;
  $('#lcode').textContent = S.code;
  if (qrFor !== S.code) (qrFor = S.code), QR.toCanvas($('#qr'), link(), { margin: 1, width: 168, color: { dark: '#0a070c', light: '#efe6d2' } }).catch(() => {});
  $('#people').innerHTML = r.seats.map((i) => `<li class="${r.p[i].on ? '' : 'off'}">${pic(r.p[i].ch + '_f0', 1)}<b>${esc(r.p[i].name)}</b>${i === r.owner ? '<small>host</small>' : ''}${boss && r.p[i].cpu ? `<button data-cpu="${i}" aria-label="Remove ${esc(r.p[i].name)}">&times;</button>` : ''}</li>`).join('');
  $('#cpu').hidden = !boss || r.seats.length >= 8;
  $('#count').textContent = `${on} of 8 here`;
  const taken = Object.fromEntries(r.seats.filter((i) => !r.p[i].cpu).map((i) => [r.p[i].ch, i]));
  document.querySelectorAll('#chars button').forEach((b) => {
    const by = taken[b.dataset.ch];
    b.classList.toggle('mine', by === S.me);
    b.disabled = !!by && by !== S.me;
  });
  const c = CHARS.find((c) => c.id === me.ch);
  $('#charname').textContent = `${c.name}, ${c.job}`;
  $('#start').hidden = !boss;
  const need = fewest(r) - on;
  $('#start').disabled = need > 0;
  $('#start').textContent = need > 0 ? `Need ${need} more` : r.mode ? 'Start the show' : 'Start the night';
  document.querySelectorAll('#modes button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.mode === (r.mode || ''));
    b.disabled = !boss;
  });
  $('#modewhat').textContent = r.mode ? 'Three crazy band members hunt all of you. Hear their song clearly? One of them is in the room. Play with friends or alone.' : 'One of you is the Spook each round. Everybody gets a turn.';
  $('#waiting').hidden = boss;
}
$('#chars').innerHTML = CHARS.map((c) => `<button data-ch="${c.id}" aria-label="${c.name}, ${c.job}">${pic(c.id + '_f0', 1.3)}</button>`).join('');
$('#chars').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || !S) return;
  store.set('ch', b.dataset.ch);
  play('click', 0.6);
  S.send({ t: 'ch', ch: b.dataset.ch });
};
$('#modes').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || !S) return;
  play('click', 0.6);
  S.send({ t: 'mode', mode: b.dataset.mode });
};
$('#cpu').onclick = () => {
  play('click', 0.6);
  S?.send({ t: 'cpu' });
};
$('#people').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) S?.send({ t: 'nocpu', id: b.dataset.cpu });
};
$('#start').onclick = () => {
  unlock();
  S.send({ t: 'start' });
};
$('#share').onclick = async () => {
  const url = link();
  try {
    if (navigator.share) return await navigator.share({ title: 'The Spook Returns', text: `Come play. The code is ${S.code}.`, url });
    await navigator.clipboard.writeText(url);
    toast('Link copied. Paste it in a text.');
  } catch (e) {
    if (e.name !== 'AbortError') toast('Tell them the code: ' + S.code);
  }
};
let tickT = 0;
function scores() {
  const r = room,
    over = ph === 'over',
    list = r.seats.map((i) => ({ i, ...r.p[i] })).sort((a, b) => b.score - a.score),
    mon = r.p[r.mon],
    n = list.filter((p) => p.caught).length;
  const top = list[0]?.score ?? 0,
    win = list.filter((p) => p.score === top);
  $('#shead').textContent = over ? (win.length > 1 ? 'A shared victory' : `${win[0].name} wins`) : { all: 'Nobody made it', escaped: 'They got out', cancelled: 'The Spook vanished', empty: 'Everybody left' }[r.note] || 'Round over';
  $('#ssub').textContent = over ? `${win.map((p) => p.name).join(' and ')} with ${top} points.` : r.note === 'cancelled' ? 'No points this round. Their turn moves to the end.' : r.mode ? `The band caught ${n}. ${list.filter((p) => p.esc).length} got out.` : mon ? `${mon.name} was the Spook and caught ${n}. ${list.filter((p) => p.esc).length} got out.` : '';
  $('#list').innerHTML = list.map((p) => `<li class="${p.i === S.me ? 'me' : ''} ${p.on ? '' : 'off'}">${pic(p.ch + '_f0', 1)}<b>${esc(p.name)}</b><span>${over ? '' : p.i === r.mon ? (r.note === 'cancelled' ? '' : `Spook +${p.gain}`) : p.alive || p.gain || p.esc ? `${p.caught ? 'Caught' : p.esc ? 'Escaped' : p.alive ? 'Survived' : 'Left'} +${p.gain}` : p.caught ? 'Caught +0' : ''}</span><strong>${p.score}</strong></li>`).join('');
  $('#snext').hidden = over;
  $('#sbtns').hidden = !over;
  clearInterval(tickT);
  const end = performance.now() + (C.score - r.pt) * 1000,
    upd = () => ($('#snext').textContent = r.order.length ? `Round ${r.round + 1} of ${r.rounds} in ${Math.max(0, Math.ceil((end - performance.now()) / 1000))} s` : 'Final scores coming up');
  if (!over) upd(), (tickT = setInterval(upd, 250));
}
$('#again').onclick = () => S.send({ t: 'again' });
for (const b of document.querySelectorAll('.leave')) b.onclick = leave;
// ---- settings
const sync = () => {
  $('#soft').checked = soft();
  $('#mute').checked = store.get('mute') === '1';
  mute($('#mute').checked);
};
$('#soft').onchange = (e) => store.set('soft', e.target.checked ? '1' : '0');
$('#mute').onchange = (e) => (store.set('mute', e.target.checked ? '1' : '0'), sync());
sync();
for (const b of document.querySelectorAll('.how')) b.onclick = () => $('#help').showModal();
$('#helpx').onclick = () => $('#help').close();
// ---- staying awake, and knowing when we're not
let lock = null;
async function awake() {
  try {
    if (S && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
  } catch {
    /* low battery mode says no */
  }
}
document.addEventListener('visibilitychange', () => {
  S?.sleep(document.hidden);
  silence(document.hidden);
  awake();
});
addEventListener('pagehide', () => S?.sleep(true));
addEventListener('pageshow', (e) => e.persisted && S?.sleep(false));
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => ph && e.preventDefault());
document.addEventListener('touchmove', (e) => document.body.classList.contains('playing') && e.preventDefault(), { passive: false });
screen_('home');
if (q.get('tv')) {
  $('#code').value = q.get('tv').toUpperCase().slice(0, 4);
  asTv(true);
  tv($('#code').value);
}
Object.defineProperty(window, '__spook', { get: () => ({ S, P, V, room, ph, T, gram: gramState() }) });
