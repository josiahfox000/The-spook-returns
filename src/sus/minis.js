// Twelve quick tasks. Each gets an empty box and a done() to call; it returns a tidy-up if it needs one.
import { play } from './sound.js';
const el = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls || '', textContent: txt ?? '', ...(tag === 'button' && { type: 'button' }) });
const rnd = (n) => Math.floor(Math.random() * n), mix = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const press = (b, f) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); f(e); });
const loop = (f) => { let id, t0 = performance.now(); const go = (t) => { const d = Math.min(0.05, (t - t0) / 1000); t0 = t; if (f(d, t / 1000) !== false) id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id); };
const shake = (b) => { play('no'); b.animate?.([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 160, iterations: 2 }); };
export const INFO = {
  wires: ['Patch the wires', 'Tap a wire on the left, then its match on the right.'], numbers: ['Boot sequence', 'Tap 1 to 10 in order.'], echo: ['Repeat the signal', 'Watch the pads light up, then copy them.'],
  swipe: ['Badge in', 'Slide the card all the way across. Not too fast, not too slow.'], rocks: ['Clear the asteroids', 'Tap 12 rocks.'], upload: ['Upload the logs', 'Hold the button until it finishes. Let go and it drains.'],
  align: ['Line up the thrusters', 'Move all three sliders onto their marks.'], code: ['Airlock code', 'Memorize the code, then type it in.'], valve: ['Open the valve', 'Spin the wheel around 4 times.'],
  trash: ['Empty the trash chute', 'Mash the lever.'], needle: ['Calibrate the reactor', 'Stop the needle in the yellow, 3 times.'], odd: ['Spot the fake star', 'One star is different. Find it 4 times.'],
};
export const GAMES = {
  wires(box, done) {
    const W = [['#ff5d5d', '●'], ['#ffd23f', '▲'], ['#4fc3ff', '■'], ['#7dea7a', '◆'], ['#e79bff', '✚']], g = el('div', 'wires'); let pick = null, n = 0; box.append(g);
    const a = mix([0, 1, 2, 3, 4]), b = mix([0, 1, 2, 3, 4]);
    for (let i = 0; i < 5; i++) for (const [side, k] of [['l', a[i]], ['r', b[i]]]) {
      const w = el('button', 'wire ' + side, W[k][1]); w.style.setProperty('--c', W[k][0]); w.dataset.k = k; w.ariaLabel = `${side === 'l' ? 'left' : 'right'} wire ${k + 1}`; g.append(w);
      press(w, () => { if (w.disabled) return; if (side === 'l') { g.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); w.classList.add('on'); pick = w; play('tap'); } else if (pick?.dataset.k === w.dataset.k) { for (const x of [pick, w]) { x.disabled = true; x.classList.remove('on'); x.classList.add('ok'); } pick = null; play('tap'); if (++n === 5) done(); } else if (pick) shake(w); });
    }
  },
  numbers(box, done) { const g = el('div', 'grid5'); let at = 1; box.append(g); for (const n of mix([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])) { const b = el('button', 'pad', n); g.append(b); press(b, () => { if (b.disabled) return; if (n === at) { b.disabled = true; b.classList.add('ok'); play('tap'); if (at++ === 10) done(); } else { shake(g); at = 1; g.querySelectorAll('button').forEach((x) => { x.disabled = false; x.classList.remove('ok'); }); } }); } },
  echo(box, done) {
    const g = el('div', 'grid3'), pads = Array.from({ length: 9 }, () => g.appendChild(el('button', 'pad'))), seq = Array.from({ length: 5 }, () => rnd(9)); let at = 0, busy = true, ts = []; box.append(g);
    const show = () => { ts.forEach(clearTimeout); ts = []; busy = true; at = 0; seq.forEach((k, i) => { ts.push(setTimeout(() => { pads[k].classList.add('lit'); play('tap'); }, 500 + i * 550), setTimeout(() => pads[k].classList.remove('lit'), 850 + i * 550)); }); ts.push(setTimeout(() => (busy = false), 500 + seq.length * 550)); };
    pads.forEach((b, k) => press(b, () => { if (busy) return; if (seq[at] === k) { b.classList.add('lit'); ts.push(setTimeout(() => b.classList.remove('lit'), 150)); play('tap'); if (++at === seq.length) { busy = true; done(); } } else { shake(g); show(); } })); g.dataset.seq = seq.join(''); show(); return () => ts.forEach(clearTimeout);
  },
  swipe(box, done) {
    const t = el('div', 'track'), c = el('div', 'badge', 'CREW'), p = el('p', 'say', 'Slide me'); t.append(c); box.append(t, p); let x0 = null, t0, x = 0;
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); x0 = e.clientX; t0 = performance.now(); });
    c.addEventListener('pointermove', (e) => { if (x0 === null) return; x = Math.max(0, Math.min(t.clientWidth - c.offsetWidth, e.clientX - x0)); c.style.transform = `translateX(${x}px)`; });
    const up = () => { if (x0 === null) return; x0 = null; const s = (performance.now() - t0) / 1000, full = x >= t.clientWidth - c.offsetWidth - 4; if (full && s > 0.5 && s < 2.2) { p.textContent = 'Accepted'; return done(); } p.textContent = !full ? 'All the way across' : s <= 0.5 ? 'Too fast' : 'Too slow'; play('no'); c.style.transform = ''; x = 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  },
  rocks(box, done) {
    const f = el('div', 'sky'), p = el('p', 'say', '0 of 12'); box.append(f, p); let n = 0, wait = 0; const R = [];
    return loop((d) => { if ((wait -= d) < 0 && R.length < 5) { wait = 0.45; const b = el('button', 'rock'); b.ariaLabel = 'asteroid'; f.append(b); const r = { b, x: Math.random() * 80, y: -14, v: 18 + Math.random() * 20 }; R.push(r); press(b, () => { if (r.dead) return; r.dead = true; b.remove(); R.splice(R.indexOf(r), 1); play('tap'); p.textContent = `${++n} of 12`; if (n === 12) done(); }); } for (const r of [...R]) { r.y += r.v * d; r.b.style.left = r.x + '%'; r.b.style.top = r.y + '%'; if (r.y > 105) { r.b.remove(); R.splice(R.indexOf(r), 1); } } });
  },
  upload(box, done) { const m = el('div', 'meter'), i = m.appendChild(el('i')), b = el('button', 'big', 'Hold to upload'); box.append(m, b); let on = false, v = 0, end = false; press(b, (e) => { on = true; b.setPointerCapture?.(e.pointerId); }); for (const k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => (on = false)); return loop((d) => { if (end) return false; v = Math.max(0, v + (on ? d / 7 : -d / 3)); i.style.width = v * 100 + '%'; if (v >= 1) { end = true; done(); return false; } }); },
  align(box, done) { const S = [0, 1, 2].map(() => { const w = el('div', 'slide'), want = 15 + rnd(70), m = el('i'), r = el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = want > 50 ? 0 : 100; r.ariaLabel = 'thruster'; m.style.left = `calc(${want}% + ${(0.5 - want / 100) * 44}px)`; w.dataset.want = want; w.append(m, r); box.append(w); const s = { ok: false }; r.addEventListener('input', () => { s.ok = Math.abs(r.value - want) < 3; w.classList.toggle('ok', s.ok); }); r.addEventListener('change', () => { if (S.every((x) => x.ok)) done(); else if (s.ok) play('tap'); }); return s; }); },
  code(box, done) {
    const c = String(10000 + rnd(90000)), d = el('div', 'screen', c), g = el('div', 'grid3'); let typed = '', ready = false; box.append(d, g); d.dataset.code = c; const id = setTimeout(() => { ready = true; d.textContent = '_____'; }, 2500);
    for (const k of [1, 2, 3, 4, 5, 6, 7, 8, 9, '?', 0]) { const b = el('button', 'pad', k); if (k === '?') b.ariaLabel = 'show the code again'; g.append(b); press(b, () => { if (!ready) return; if (k === '?') { typed = ''; ready = false; d.textContent = c; setTimeout(() => { ready = true; d.textContent = '_____'; }, 2000); return; } typed += k; play('tap'); d.textContent = typed.padEnd(5, '_'); if (typed.length === 5) { if (typed === c) { ready = false; done(); } else { shake(d); typed = ''; d.textContent = '_____'; } } }); } return () => clearTimeout(id);
  },
  valve(box, done) {
    const w = el('div', 'wheel'), p = el('p', 'say', '0 of 4'); w.append(el('i'), el('i'), el('b')); box.append(w, p); let last = null, sum = 0, end = false; const ang = (e) => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    w.addEventListener('pointerdown', (e) => { w.setPointerCapture(e.pointerId); last = ang(e); }); w.addEventListener('pointermove', (e) => { if (last === null || end) return; const a = ang(e); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; last = a; sum += d; w.style.transform = `rotate(${sum}rad)`; const n = Math.floor(Math.abs(sum) / (2 * Math.PI)); p.textContent = `${Math.min(4, n)} of 4`; if (n >= 4) { end = true; done(); } }); for (const k of ['pointerup', 'pointercancel']) w.addEventListener(k, () => (last = null));
  },
  trash(box, done) { const m = el('div', 'meter'), i = m.appendChild(el('i')), b = el('button', 'big', 'Pull!'); box.append(m, b); let v = 0, end = false; press(b, () => { if (end) return; v += 0.045; play('tap'); if (v >= 1) { end = true; i.style.width = '100%'; done(); } }); return loop((d) => { if (end) return false; v = Math.max(0, v - d * 0.08); i.style.width = v * 100 + '%'; }); },
  needle(box, done) { const m = el('div', 'gauge'), z = m.appendChild(el('u')), i = m.appendChild(el('i')), p = el('p', 'say', '0 of 3'), b = el('button', 'big', 'Stop'); box.append(m, p, b); let n = 0, x = 0, t = 0, at = 20 + rnd(50), end = false; const place = () => { z.style.left = at + '%'; }; place(); press(b, () => { if (end) return; if (x >= at - 1 && x <= at + 15) { p.textContent = `${++n} of 3`; play('tap'); if (n === 3) { end = true; return done(); } at = 5 + rnd(75); place(); } else shake(m); }); return loop((d) => { if (end) return false; t += d * (1.5 + n * 0.35); x = (Math.sin(t) + 1) * 50; i.style.left = x + '%'; m.dataset.hit = x >= at + 1 && x <= at + 13 ? 1 : ''; }); },
  odd(box, done) { const g = el('div', 'grid5'), p = el('p', 'say', '0 of 4'); box.append(g, p); let n = 0; const deal = () => { g.textContent = ''; const k = rnd(20); for (let i = 0; i < 20; i++) { const b = el('button', 'star' + (i === k ? ' fake' : ''), i === k ? '✦' : '★'); b.ariaLabel = i === k ? 'four-point star' : 'star'; b.style.rotate = rnd(4) * 18 - 27 + 'deg'; g.append(b); press(b, () => { if (i !== k) return shake(g); play('tap'); p.textContent = `${++n} of 4`; if (n === 4) { g.textContent = ''; done(); } else deal(); }); } }; deal(); },
};
