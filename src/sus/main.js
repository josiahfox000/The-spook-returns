// Sus House: screens and taps. The host's phone also runs the Engine; everybody else just draws what it sends.
import QR from 'qrcode';
import { Engine, MIN, MAXROOMS, autoImps } from './engine.js';
import { open } from './net.js';
import { GAMES, INFO } from './minis.js';
import { wake, play, log } from './sound.js';
const $ = (q) => document.querySelector(q), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ROOMS = ['Living room', 'Kitchen', 'Dining room', 'Entryway', 'Hallway', 'Bathroom 1', 'Bathroom 2', 'Bathroom 3', 'Bedroom 1', 'Bedroom 2', 'Bedroom 3', 'Bedroom 4', 'Bedroom 5', 'Bunk room', 'Loft', 'Office', 'Game room', 'Laundry room', 'Basement', 'Garage', 'Patio', 'Backyard'];
const COLORS = ['#ff5d5d', '#4fc3ff', '#ffd23f', '#7dea7a', '#e79bff', '#ff9a3d', '#f4f1e8', '#3fe0c5', '#ff8fb8', '#9aa7ff', '#c8a06a', '#b6e34a', '#8fa3b0', '#d44f8e', '#4f8f6a', '#b0793f'];
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem('sus-' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('sus-' + k, JSON.stringify(v)); } catch { /* private tab */ } }, del: (k) => { try { localStorage.removeItem('sus-' + k); } catch { /* fine */ } } };
let net, eng, room, line, code = '', pub = null, me = null, sheet = null, mini = null, beat = 0, joinedAt = 0, seenNote = 0, was = {}, toastT, loading = false, sentDone = new Set();
const q = new URLSearchParams(location.search), now = () => (net ? net.now() : Date.now());
const send = (m) => { if (eng) { eng.msg(net.uid, m); sync(); } else line?.send(m); };
const toast = (t) => { $('#toast').textContent = t; $('#toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => ($('#toast').hidden = true), 3500); };
const P = (id) => pub.players.find((p) => p.id === id);
const chip = (p, extra = '') => `<i class="chip" style="--c:${COLORS[p.color % COLORS.length]}">${esc([...p.name][0]?.toUpperCase() || '?')}</i>${esc(p.name)}${extra}`;
// --- connecting ---
async function connect() { if (!net) net = await open(); return net; }
async function create(playing) {
  await connect(); const name = $('#name').value.trim(); if (playing && !name) return toast('Type your name first.');
  let c; for (let i = 0; i < 8; i++) { c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join(''); if (await net.claim(c)) break; c = null; }
  if (!c) throw new Error('no free code');
  startHost(c, null, playing ? name : '');
}
function startHost(c, saved, name) {
  code = c; eng = new Engine(net.now, saved);
  if (!saved) { const old = store.get('rooms'); if (old) eng.config(old); else eng.config({ rooms: ['Living room', 'Kitchen', 'Bathroom 1', 'Bedroom 1', 'Bedroom 2'] }); }
  if (saved) eng.s.players.forEach((p) => p.uid !== net.uid && (p.on = false));
  room = net.host(c, { onMsg: (u, m) => { eng.msg(u, m); sync(); }, onPresence: (u, on) => { eng.online(u, on); sync(); } });
  if (name) eng.msg(net.uid, { t: 'join', name });
  const mine = eng.by(net.uid); if (mine) mine.on = true;
  seat(); sync();
}
function seat() { joinedAt = Date.now(); store.set('seat', { code, host: !!eng, at: Date.now() }); history.replaceState(null, '', location.pathname + (q.has('emu') ? '?emu=1' : '')); QR.toCanvas($('#qr'), link(), { width: 176, margin: 2, color: { dark: '#0b1a2a', light: '#f4f1e8' } }).catch(() => {}); awake(); }
const link = () => `${location.origin}${location.pathname}?${q.has('emu') ? 'emu=1&' : ''}r=${code}`;
function sync() {
  if (!eng) return; const s = eng.s, p = eng.pub(); room.pub(p); for (const x of s.players) if (x.uid !== net.uid) room.priv(x.uid, eng.priv(x));
  store.set('host', { code, at: Date.now(), s }); const mine = eng.by(net.uid); pub = p; me = mine ? JSON.parse(JSON.stringify(eng.priv(mine))) : { id: null }; draw();
}
async function join(c, name) {
  c = c.toUpperCase().replace(/[^A-Z]/g, ''); if (!name) return toast('Type your name first.'); if (c.length !== 4) return toast('The game code is 4 letters.');
  await connect(); if (!(await net.exists(c))) return toast(`No game with the code ${c}.`);
  code = c; const hi = () => line?.send({ t: 'join', name });
  line = net.join(c, { onPub: (v) => { pub = v; if (!v && Date.now() - joinedAt > 3000) { quit(); return toast('The host closed the game.'); } draw(); }, onPriv: (v) => { me = v; draw(); }, onBeat: (t) => (beat = t), onUp: hi });
  seat(); draw();
}
function quit() { if (eng) { room.close(true); store.del('host'); } else line?.close(); store.del('seat'); eng = room = line = pub = me = sheet = null; code = ''; closeMini(); was = {}; draw(); }
let lock; async function awake() { try { if (document.visibilityState === 'visible' && code) lock = await navigator.wakeLock?.request('screen'); } catch { /* the phone said no */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { awake(); if (eng) { eng.tick(); sync(); } } });
// --- drawing ---
const clock = (t) => `<span data-until="${t}"></span>`;
const phase = () => (!code ? 'home' : !pub || (!me && !eng) ? 'wait' : pub.phase);
const imp = () => me?.role === 'imp';
const V = {
  wait: () => '<div class="mid"><h2>Docking…</h2><p>Connecting to the ship.</p><button data-act="quit" class="quiet">Cancel</button></div>',
  lobby() {
    const n = pub.players.length, mine = pub.players.map((p) => `<li class="${p.on ? '' : 'off'}">${chip(p)}${p.on ? '' : ' <small>offline</small>'}${eng && p.id !== me?.id ? `<button class="x" data-act="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`).join('');
    const all = [...new Set([...ROOMS, ...pub.rooms])], set = pub.set, opt = (k, v, t) => `<button data-act="set" data-k="${k}" data-v="${v}" aria-pressed="${set[k] === v}">${t}</button>`;
    const why = n < MIN ? `Need ${MIN - n} more to start` : pub.rooms.length < 2 ? 'Pick at least 2 rooms' : '';
    return `<section><h2>Crew, ${n} aboard</h2><ul class="crew">${mine || '<li>Nobody yet</li>'}</ul></section>
    <section class="sound"><p><b>Everyone:</b> ringer on, volume up, and keep this page open. You need to hear the bell.</p><button data-act="bell">Test the bell</button></section>
    ${eng ? `<section><h2>Rooms in play, ${pub.rooms.length} of ${MAXROOMS}</h2><div class="rooms">${all.map((r) => `<button data-act="room" data-r="${esc(r)}" aria-pressed="${pub.rooms.includes(r)}">${esc(r)}</button>`).join('')}</div>
      <div class="row"><input id="newroom" maxlength="20" placeholder="Add your own room" aria-label="Add your own room"><button data-act="addroom">Add</button></div>
      <label for="spot">Meeting spot</label><select id="spot">${all.map((r) => `<option ${r === pub.spot ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></section>
    <section><h2>Game settings</h2><p>Round length</p><div class="seg">${[5, 10, 15, 20].map((v) => opt('mins', v, v + ' min')).join('')}</div><p>Tasks each</p><div class="seg">${[3, 4, 5, 6, 8].map((v) => opt('tasks', v, v)).join('')}</div><p>Imposters</p><div class="seg">${opt('imps', 0, `Auto (${autoImps(n)})`)}${[1, 2, 3].map((v) => opt('imps', v, v)).join('')}</div></section>
    <footer><button class="big" data-act="start" ${why ? 'disabled' : ''}>${why || 'Launch'}</button></footer>` : `<section><h2>Rooms in play</h2><p>${pub.rooms.map(esc).join(', ')}</p><p>Meet in: <b>${esc(pub.spot)}</b></p></section><p class="dim">Waiting for the host to launch.</p>`}
    <div class="row"><button class="quiet" data-act="help">How to play</button><button class="quiet" data-act="quit">${eng ? 'Close the game' : 'Leave'}</button></div>`;
  },
  reveal() { if (!me?.role) return `<div class="mid"><h1>Roles going out</h1><p>Hide your screens.</p><b class="huge">${clock(pub.until)}</b></div>`; return `<div class="mid role ${me.role}"><p>Hide your screen. You are</p><h1>${imp() ? 'An imposter' : 'Crew'}</h1><p>${imp() ? `${me.mates.length ? `Working with <b>${me.mates.map(esc).join(' and ')}</b>. ` : ''}Tap shoulders. Blend in. Don't get caught.` : `Do your tasks. Find the ${pub.imps > 1 ? pub.imps + ' imposters' : 'imposter'}.`}</p><b class="huge">${clock(pub.until)}</b></div>`; },
  play() {
    const [d, n] = pub.prog, top = `<div class="top"><b class="time">${clock(pub.clockEnd)}</b><div class="prog"><label>Ship tasks</label><div class="meter"><i style="width:${n ? (d / n) * 100 : 0}%"></i></div></div></div>${curse()}`;
    if (!me?.role) return `${top}<div class="mid"><h2>${me?.wait ? "You're in the next round" : "Ship's computer"}</h2><p>${me?.wait ? 'This one already launched.' : 'Alarms and the bell will play here too.'}</p></div>${crew()}${admin()}`;
    if (me.st === 'dead') return `${top}<div class="mid down"><h1>You're down</h1><p>Sit right where you are and stay quiet until somebody finds you. No hints.</p></div>${admin()}`;
    const ghost = me.st === 'ghost', tasks = me.tasks.map((t) => `<li><button class="task" data-act="task" data-id="${t.id}" ${t.done ? 'disabled' : ''}><b>${esc(t.room)}</b><span>${INFO[t.mini][0]}</span><em>${t.done ? 'Done' : 'Go'}</em></button></li>`).join('');
    return `${top}${ghost ? `<p class="ghosty">You're a ghost. Hang out in ${esc(pub.spot)} and don't tell the living anything.${imp() ? '' : ' You can finish your tasks from the couch.'}</p>${poll()}` : ''}<h2>${ghost ? 'Tasks left' : 'Your tasks'}</h2><ul class="tasks">${tasks}</ul>
    ${ghost ? '' : `<div class="acts"><button class="warn" data-act="ask" data-s="report">Report a body</button><button data-act="ask" data-s="emergency" ${me.emerg ? '' : 'disabled'}>Emergency meeting</button><button data-act="ask" data-s="dead">I got tapped</button><button data-act="ask" data-s="role">My role</button></div>`}${admin()}`;
  },
  gather() { const m = pub.meet, by = P(m.by); return `<div class="mid alert"><h1>${m.body ? 'Body reported' : 'Emergency meeting'}</h1><p>${by ? esc(by.name) : 'Somebody'} called it. Everybody to</p><b class="where">${esc(pub.spot)}</b>${lost()}<p>No talking until everyone's here. ${clock(pub.until)}</p>${me?.st === 'alive' || (eng && !me?.role) ? '<button class="big" data-act="here">Everyone\'s here</button>' : ''}</div>${curse()}${me?.st === 'ghost' ? poll() : ''}${admin()}`; },
  talk() {
    const m = pub.meet, can = me?.st === 'alive' && me.vote === null, live = pub.players.filter((p) => !p.gone && !p.wait);
    return `<div class="top"><b class="time">${clock(pub.until)}</b><h2>Who's the imposter?</h2></div>${curse()}${lost()}${me?.st === 'ghost' ? poll() : ''}<ul class="votes">${live.map((p) => `<li><button data-act="pick" data-id="${p.id}" aria-pressed="${sheet?.pick === p.id}" ${can ? '' : 'disabled'}>${chip(p)}${m.voted.includes(p.id) ? '<em>voted</em>' : ''}</button></li>`).join('')}<li><button data-act="pick" data-id="skip" aria-pressed="${sheet?.pick === 'skip'}" ${can ? '' : 'disabled'}>Skip the vote</button></li></ul>
    ${can ? `<footer><button class="big" data-act="vote" ${sheet?.pick ? '' : 'disabled'}>${sheet?.pick ? `Vote: ${sheet.pick === 'skip' ? 'skip' : esc(P(sheet.pick)?.name || '')}` : 'Talk it out, then pick'}</button></footer>` : `<p class="dim">${me?.st === 'alive' ? `Vote locked in. ${m.voted.length} of ${live.length} voted.` : `${m.voted.length} of ${live.length} voted. Ghosts stay quiet.`}</p>`}${admin()}`;
  },
  result() { const m = pub.meet, o = m.out && P(m.out.id); return `<div class="mid alert"><h1>${o ? `${esc(o.name)} got ejected` : 'Nobody got ejected'}</h1><p>${o ? (m.out.imp ? 'They <b>were</b> an imposter.' : 'They were <b>not</b> an imposter.') : m.tie ? 'The vote was tied.' : 'The crew skipped.'}</p><ul class="tally">${Object.entries(m.tally).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li>${k === 'skip' ? 'Skip' : chip(P(k) || { name: '?', color: 0 })}<b>${v}</b></li>`).join('')}</ul><p>Back to work in ${clock(pub.until)}</p></div>`; },
  over() { const w = pub.win; return `<div class="mid role ${w.side}"><p>${esc(w.why)}</p><h1>${w.side === 'crew' ? 'Crew wins' : 'Imposters win'}</h1></div><ul class="crew">${pub.players.filter((p) => !p.wait).map((p) => `<li>${chip(p)}<em class="${p.role}">${p.role === 'imp' ? 'Imposter' : 'Crew'}${p.how === 'out' ? ', ejected' : p.how === 'dead' ? ', tapped out' : ''}</em></li>`).join('')}</ul>${eng ? '<footer><button class="big" data-act="again">Back to the lobby</button></footer>' : '<p class="dim">Waiting for the host.</p>'}`; },
};
const curse = () => (pub.curse ? `<p class="curse"><small>The ghosts have cursed the living</small><b>${esc(pub.curse.text)}</b>${clock(pub.curse.until)}</p>` : '');
const lost = () => (pub.meet.found.length ? `<p class="lost">Lost: ${pub.meet.found.map((i) => esc(P(i)?.name || '?')).join(', ')}</p>` : '');
const crew = () => `<ul class="crew">${pub.players.filter((p) => !p.wait).map((p) => `<li class="${p.gone ? 'off' : ''}">${chip(p)}${p.gone ? ' <small>gone</small>' : ''}</li>`).join('')}</ul>`;
const poll = () => { const p = me.poll; if (!p) return '<p class="dim">Your next curse vote opens in a bit.</p>'; return `<section class="poll"><h2>Curse the living ${clock(p.until)}</h2>${p.opts.map((o, i) => `<button data-act="curse" data-i="${i}" aria-pressed="${p.mine === i}">${esc(o)}</button>`).join('')}</section>`; };
const admin = () => (eng ? '<button class="quiet" data-act="ask" data-s="admin">Host controls</button>' : '');
const SHEETS = {
  report: () => '<h2>Found a body?</h2><p>Only if somebody is sitting there tapped out. This calls everyone to a meeting.</p><button class="big warn" data-act="report">Report it</button>',
  emergency: () => `<h2>Call an emergency meeting?</h2><p>Go stand in <b>${esc(pub.spot)}</b> first. You only get one per game.</p><button class="big" data-act="emergency">Call it</button>`,
  dead: () => '<h2>Did an imposter tap your shoulder?</h2><p>If so you\'re out. Mark it, sit down right there, and don\'t say who did it.</p><button class="big warn" data-act="dead">Yes, I\'m down</button>',
  role: () => (imp() ? `<h2 class="imp">You're an imposter</h2>${me.mates.length ? `<p>With ${me.mates.map(esc).join(' and ')}</p>` : ''}<p>Next kill: <b data-until="${me.killCool}" data-zero="ready"></b></p><p>Sabotage: <b data-until="${me.sabCool}" data-zero="ready"></b></p><div class="row"><button data-act="sab" data-k="lights" data-gate="${me.sabCool}">Lights out</button><button data-act="sab" data-k="oxy" data-gate="${me.sabCool}">Cut the oxygen</button></div><p class="dim">To kill, touch a shoulder. Lights out gives you 10 seconds to move while everyone's frozen with their eyes shut.</p>` : '<h2>You\'re crew</h2><p>Do your tasks, stay in pairs, trust nobody.</p>'),
  admin: () => `<h2>Host controls</h2><p>Somebody had to go? Take them out so the game can finish.</p><ul class="crew">${pub.players.map((p) => `<li>${chip(p)}<button class="x" data-act="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button></li>`).join('')}</ul><button data-act="again">End this game</button>`,
  help: () => `<h2>How to play</h2><p><b>Crew:</b> walk to each room on your list and do its phone task there. You win by finishing everyone's tasks or ejecting every imposter.</p><p><b>Imposters:</b> touch a shoulder to kill. Your task list is fake, so act busy. You win if you match the crew's numbers, the clock runs out, or the oxygen does.</p><p><b>Tapped?</b> Hit "I got tapped", sit down right there, and keep quiet.</p><p><b>Found somebody?</b> Report it. Everyone meets, talks and votes.</p><p><b>Lights out:</b> freeze and close your eyes until the bell. Only imposters move. No running.</p><p><b>Oxygen:</b> get 3 people to the room on your screen and all hold the button together.</p><p><b>Ghosts:</b> vote on curses the living have to obey.</p>`,
};
function put(box, html) {
  if (box.was === html) return; box.was = html; const a = document.activeElement, id = box.contains(a) && a.id, keep = [...box.querySelectorAll('input[id]')].map((i) => [i.id, i.value]), sel = id && a.selectionStart, y = box.scrollTop;
  box.innerHTML = html; for (const [i, v] of keep) { const e = box.querySelector('#' + i); if (e) e.value = v; } if (id) { const e = box.querySelector('#' + id); e?.focus(); try { if (sel != null) e.setSelectionRange(sel, sel); } catch { /* not a text box */ } } box.scrollTop = y;
}
function draw() {
  const ph = phase(); document.body.dataset.phase = ph; $('#home').hidden = ph !== 'home'; $('#game').hidden = ph === 'home'; $('#invite').hidden = ph !== 'lobby';
  if (ph === 'home') { was = {}; $('#sheet').hidden = $('#oxy').hidden = $('#dark').hidden = true; return; }
  if (pub && me?.id && !P(me.id)) { quit(); return toast('The host removed you from the game.'); }
  $('#lcode').textContent = code;
  if (was.ph !== ph) { sheet = null; if (ph !== 'play' && !(was.ph !== 'play' && me?.st === 'ghost' && ph !== 'over' && ph !== 'lobby')) closeMini(); scrollTo(0, 0); if (was.ph && ph === 'gather') play('meet'); if (was.ph && ph === 'over') play(pub.win.side === (me?.role || 'crew') ? 'win' : 'lose'); if (ph === 'reveal') { sentDone.clear(); play('ok'); } }
  was.ph = ph;
  if (mini && me?.st === 'dead') closeMini();
  put($('#view'), V[ph]());
  const sh = sheet?.s && !(sheet.s !== 'help' && sheet.s !== 'admin' && (ph !== 'play' || me?.st !== 'alive')) ? SHEETS[sheet.s]() : ''; $('#sheet').hidden = !sh; if (sh) put($('#sheetin'), sh + '<button class="quiet" data-act="close">Close</button>');
  const c = pub?.curse?.n; if (c && c !== was.curse) play('curse'); was.curse = c;
  if (me?.note && me.note.n !== seenNote) { seenNote = me.note.n; toast(me.note.text); }
  tick();
}
function tick() {
  const t = now(), s = pub?.sab;
  document.querySelectorAll('[data-until]').forEach((e) => { const x = Math.max(0, Math.ceil((e.dataset.until - t) / 1000)), v = !x && e.dataset.zero ? e.dataset.zero : x >= 60 || e.closest('.time') ? `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}` : x + (e.closest('.huge') ? '' : 's'); if (e.textContent !== v) e.textContent = v; });
  document.querySelectorAll('[data-gate]').forEach((e) => (e.disabled = t < e.dataset.gate || !!s));
  // lights out: black until the bell
  const dark = s?.kind === 'lights' && t < s.until;
  if (dark && !was.dark) { play('dark'); sheet = null; $('#sheet').hidden = true; const sneaky = imp() && me.st === 'alive'; $('#darkin').innerHTML = sneaky ? '<p>Lights are out</p><b data-until></b><p>Move. Quietly.</p>' : '<h1>Freeze</h1><p>Close your eyes until you hear the bell.</p><p>Tapped? Wait for the bell, then mark it.</p>'; $('#darkin').className = sneaky ? 'sneak' : ''; }
  if (dark) { const b = $('#darkin [data-until]'); if (b) b.dataset.until = s.until; }
  if (!dark && was.dark) play('bell'); was.dark = dark; $('#dark').hidden = !dark;
  // oxygen: one panel that is never rebuilt, so a held finger stays held
  const ox = pub?.phase === 'play' && s?.kind === 'oxy'; if (ox) { if (was.ox !== s.n) { play('alarm'); closeMini(); was.alarm = t; } else if (t - was.alarm > 6000) { was.alarm = t; play('alarm'); } $('#oxroom').textContent = s.room; $('#oxleft').dataset.until = s.until; $('#oxn').textContent = `${s.holds} of ${s.need} holding`; $('#oxhold').hidden = me?.st !== 'alive'; } else if (was.ox) { play('ok'); letGo(); } was.ox = ox ? s.n : 0; $('#oxy').hidden = !ox;
  const slow = !eng && code && pub && beat && t - beat > 12000; $('#net').hidden = !slow; 
}
// --- tasks ---
function openMini(t) {
  closeMini(); wake(); $('#mini').hidden = false; $('#mtitle').textContent = INFO[t.mini][0]; $('#mroom').textContent = me.st === 'ghost' ? 'From the couch' : t.room; $('#mhint').textContent = INFO[t.mini][1]; const box = $('#mbox'); box.textContent = ''; const g = pub.g; let end = false;
  mini = { off: GAMES[t.mini](box, () => { if (end) return; end = true; play('ok'); $('#mhint').textContent = 'Task done'; const my = mini; setTimeout(() => { if (mini === my && my) closeMini(); }, 700); send({ t: 'task', id: t.id, g }); }) };
}
function closeMini() { mini?.off?.(); mini = null; $('#mini').hidden = true; $('#mbox').textContent = ''; }
let holding = 0; const letGo = () => { if (!holding) return; const n = holding; holding = 0; $('#oxhold').classList.remove('on'); send({ t: 'hold', n, on: false }); };
$('#oxhold').addEventListener('pointerdown', (e) => { e.preventDefault(); if (!pub?.sab) return; holding = pub.sab.n; $('#oxhold').classList.add('on'); send({ t: 'hold', n: holding, on: true }); });
for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, letGo);
addEventListener('contextmenu', (e) => e.target.closest('button') && e.preventDefault());
// --- taps ---
const cfg = (c) => { eng.config(c); store.set('rooms', { rooms: eng.s.rooms, spot: eng.s.spot, set: eng.s.set }); sync(); };
const A = {
  start: () => { eng.start(); sync(); }, again: () => { if (sheet?.s === 'admin' && !confirm('End this game for everyone?')) return; eng.again(); sheet = null; sync(); },
  room: (d) => { const r = pub.rooms; if (!r.includes(d.r) && r.length >= MAXROOMS) return toast(`${MAXROOMS} rooms is the max.`); cfg({ rooms: r.includes(d.r) ? r.filter((x) => x !== d.r) : [...r, d.r] }); },
  addroom: () => { const v = $('#newroom').value.trim(); if (!v) return; $('#newroom').value = ''; if (pub.rooms.length >= MAXROOMS) return toast(`${MAXROOMS} rooms is the max.`); cfg({ rooms: [...pub.rooms, v] }); },
  set: (d) => cfg({ set: { [d.k]: +d.v } }), kick: (d) => { const p = P(d.id); if (p && confirm(`Remove ${p.name}?`)) { eng.kick(d.id); sync(); } },
  quit: () => { if (!pub || confirm(eng ? 'Close the game for everyone?' : 'Leave the game?')) { if (!eng) line?.send({ t: 'leave' }); setTimeout(quit, eng ? 0 : 250); } },
  bell: () => play('bell'), help: () => { sheet = { s: 'help' }; draw(); }, ask: (d) => { sheet = { s: d.s }; draw(); }, close: () => { sheet = null; draw(); },
  task: (d) => { const t = me.tasks.find((x) => x.id === +d.id); if (t && !t.done) openMini(t); }, pick: (d) => { sheet = { pick: d.id }; draw(); },
  vote: () => { send({ t: 'vote', m: pub.m, to: sheet.pick }); sheet = null; draw(); }, here: () => { if (eng && !me?.role) { eng.talk(); sync(); } else send({ t: 'here', m: pub.m }); },
  sab: (d) => { send({ t: 'sab', kind: d.k }); sheet = null; draw(); }, curse: (d) => send({ t: 'curse', n: me.poll.n, i: +d.i }),
};
for (const k of ['report', 'emergency', 'dead']) A[k] = () => { send({ t: k, m: pub.m }); sheet = null; draw(); };
const busy = async (f) => { if (loading) return; loading = true; document.body.classList.add('busy'); try { await f(); } catch (e) { console.info(e); toast("Couldn't connect. Check your internet and try again."); } loading = false; document.body.classList.remove('busy'); };
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (e.target.id === 'sheet') return A.close(); if (b && !b.disabled) { wake(); play('tap'); A[b.dataset.act](b.dataset); } });
addEventListener('pointerdown', wake, true); addEventListener('touchend', wake, true);
document.addEventListener('change', (e) => { if (e.target.id === 'spot') cfg({ spot: e.target.value }); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter') { if (e.target.id === 'newroom') A.addroom(); if (e.target.id === 'code') $('#join').click(); } if (e.key === 'Escape' && sheet) A.close(); });
const remember = () => store.set('name', $('#name').value.trim());
$('#new').onclick = () => { remember(); busy(() => create(true)); }; $('#screen').onclick = () => busy(() => create(false)); $('#join').onclick = () => { remember(); busy(() => join($('#code').value, $('#name').value.trim())); };
$('#mclose').onclick = closeMini; $('#howhome').onclick = () => $('#helpbox').showModal(); $('#helpin').innerHTML = SHEETS.help(); $('#helpclose').onclick = () => $('#helpbox').close();
$('#share').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Sus House', text: `Join my Sus House game: ${code}`, url: link() }); else { await navigator.clipboard.writeText(link()); toast('Link copied.'); } } catch { /* they changed their mind */ } };
setInterval(() => { if (eng) { eng.tick(); sync(); } else tick(); }, 250);
window.__sus = { get pub() { return pub; }, get me() { return me; }, get eng() { return eng; }, get code() { return code; }, log };
// come back after a refresh
$('#name').value = store.get('name') || ''; const old = store.get('seat'), saved = store.get('host'), invited = (q.get('r') || '').toUpperCase(); draw();
if (invited) $('#code').value = invited;
if (old && Date.now() - old.at < 6 * 36e5 && (!invited || invited === old.code)) busy(async () => { await connect(); if (old.host) { if (saved?.code === old.code && (await net.exists(old.code)) === net.uid) startHost(old.code, saved.s); else store.del('seat'); } else if ($('#name').value) await join(old.code, $('#name').value); });
