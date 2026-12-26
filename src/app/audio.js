// Plays web/audio/*.mp3. Everything here also has something on screen, for phones on silent.
const NAMES = 'shriek scream thunder wind creak0 creak1 stomp step knock flicker pick click sniff morph boo bell reveal sunrise tick heart'.split(' ');
let ac = null,
  bus,
  muted = false,
  windGain = null;
const buf = {};
export function unlock() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ac = new A();
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -8;
    lim.ratio.value = 12;
    bus = ac.createGain();
    bus.gain.value = muted ? 0 : 0.9;
    bus.connect(lim).connect(ac.destination);
    for (const n of NAMES)
      fetch(`audio/${n}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then((b) => ac.decodeAudioData(b))
        .then((b) => {
          buf[n] = b;
          if (n === 'wind') startWind();
        })
        .catch(() => {}); // a missing sound never stops the game
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, () => ac && ac.state !== 'running' && ac.resume().catch(() => {}));
function startWind() {
  const s = ac.createBufferSource();
  s.buffer = buf.wind;
  s.loop = true;
  s.loopStart = 0.06; // mp3 pads the ends with silence
  s.loopEnd = s.buffer.duration - 0.08;
  windGain = ac.createGain();
  windGain.gain.value = 0;
  s.connect(windGain).connect(bus);
  s.start();
  setWind(wind);
}
let wind = 0;
export function setWind(v) {
  wind = v;
  windGain?.gain.setTargetAtTime(v, ac.currentTime, 1.2);
}
export function play(n, vol = 1, pan = 0, rate = 1) {
  if (!ac || !buf[n] || ac.state !== 'running') return;
  const s = ac.createBufferSource(),
    g = ac.createGain();
  s.buffer = buf[n];
  s.playbackRate.value = rate;
  g.gain.value = vol;
  if (pan && ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = pan;
    s.connect(g).connect(p).connect(bus);
  } else s.connect(g).connect(bus);
  s.start();
}
export function mute(m) {
  muted = m;
  if (bus) bus.gain.value = m ? 0 : 0.9;
}
export const silence = (yes) => ac && (yes ? ac.suspend() : ac.resume()).catch(() => {});
