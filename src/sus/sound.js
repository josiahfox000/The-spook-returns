// Every sound is made on the spot, so there is nothing to download.
let ctx;
export function wake() { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch { /* no sound here */ } }
function tone(f, at, len, vol = 0.3, type = 'sine', to = f) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.05); }
const S = {
  tap: () => tone(520, 0, 0.06, 0.12, 'triangle'),
  ok: () => { tone(660, 0, 0.12, 0.25, 'triangle'); tone(990, 0.1, 0.22, 0.25, 'triangle'); },
  no: () => tone(190, 0, 0.2, 0.2, 'square', 120),
  bell: () => { for (const d of [0, 0.7, 1.4]) { tone(1046, d, 1.5, 0.5); tone(2093, d, 0.9, 0.25); tone(2810, d, 0.5, 0.15); } },
  dark: () => { tone(420, 0, 1.3, 0.35, 'sawtooth', 40); tone(210, 0, 1.4, 0.35, 'square', 30); },
  alarm: () => { for (let i = 0; i < 4; i++) { tone(740, i * 0.5, 0.24, 0.35, 'square'); tone(520, i * 0.5 + 0.25, 0.24, 0.35, 'square'); } },
  meet: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 880 : 660, i * 0.16, 0.15, 0.4, 'sawtooth'); tone(330, 1, 1.2, 0.4, 'sawtooth', 320); },
  curse: () => { tone(300, 0, 0.9, 0.3, 'triangle', 140); tone(318, 0.05, 0.9, 0.3, 'triangle', 150); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.15, 0.4, 0.35, 'triangle')),
  lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, i * 0.25, 0.5, 0.35, 'sawtooth')),
};
const BUZZ = { bell: [200, 100, 200, 100, 400], dark: [600], alarm: [300, 150, 300, 150, 300], meet: [500, 150, 500], curse: [120, 80, 120] };
export const log = [];
export function play(k) { log.push(k); try { if (ctx?.state === 'running') S[k](); } catch { /* fine */ } if (BUZZ[k]) navigator.vibrate?.(BUZZ[k]); }
