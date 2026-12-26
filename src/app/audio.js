// Plays web/audio/*.mp3. Everything here also has something on screen, for phones on silent.
const NAMES = 'shriek scream thunder wind creak0 creak1 stomp step knock flicker pick click sniff morph boo bell reveal sunrise tick heart waltz crackle stage'.split(' ');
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

// ---- the gramophone in the Ballroom.
// The record is Apple's own 30-second preview, streamed from Apple to each phone. It is never stored on this site.
// If it can't be reached, the gramophone plays a waltz of ours.
// AJR mode gets its song the same way, at normal speed, with no gramophone in between.
const SONGS = {
  gram: { title: 'The Spook Returns', artist: 'KSHMR', speed: 0.74, ours: 'waltz', oursSpeed: 0.8, old: true }, // slower also means lower: 0.74 is about 5 notes down
  ajr: { title: 'Thirsty', artist: 'AJR', speed: 1, ours: 'stage', oursSpeed: 1 },
};
let gram = null, // what's playing now
  calls = 0;
const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
function apple(url) {
  // Apple's search doesn't allow a normal request from a web page, only this older script way
  return new Promise((res, rej) => {
    const cb = '__spookSong' + ++calls,
      s = document.createElement('script'),
      done = (f, x) => (clearTimeout(t), delete window[cb], s.remove(), f(x)),
      t = setTimeout(() => done(rej, new Error('slow')), 12000);
    window[cb] = (d) => done(res, d);
    s.onerror = () => done(rej, new Error('blocked'));
    s.src = `${url}&callback=${cb}`;
    document.head.append(s);
  });
}
/** Fetch a song before it's needed. */
export async function fetchSong(key) {
  const SONG = SONGS[key];
  if (!ac || SONG.asked) return;
  SONG.asked = true;
  try {
    const d = await apple(`https://itunes.apple.com/search?term=${encodeURIComponent(`${SONG.artist} ${SONG.title}`)}&entity=song&limit=15&country=US`);
    const hit = (d.results || []).filter((r) => r.previewUrl && (key === 'ajr' ? flat(r.artistName) === 'ajr' : flat(r.artistName + r.trackName).includes(flat(SONG.artist))) && flat(r.trackName).startsWith(flat(SONG.title))).sort((a, b) => a.trackName.length - b.trackName.length)[0];
    if (!hit) return;
    const r = await fetch(hit.previewUrl);
    if (!r.ok) return;
    SONG.record = await ac.decodeAudioData(await r.arrayBuffer());
    if (gram?.key === key) gramStop(); // the next moment puts the needle down on the real one
  } catch {
    /* our own tune it is */
  }
}
export function gramStop() {
  if (!gram) return;
  for (const s of gram.stop) s.stop();
  gram.out.disconnect();
  gram = null;
}
/** Keep the music going. `clock` is the shared game clock, so phones side by side play the same part. */
export function gramophone(clock, vol, tone, pan, key = 'gram') {
  const SONG = SONGS[key],
    record = SONG.record || buf[SONG.ours];
  fetchSong(key);
  if (gram && gram.key !== key) gramStop();
  if (!ac || !record || ac.state !== 'running') return;
  if (!gram) {
    const speed = SONG.record ? SONG.speed : SONG.oursSpeed,
      s = ac.createBufferSource(),
      hi = ac.createBiquadFilter(),
      mid = ac.createBiquadFilter(),
      wall = ac.createBiquadFilter(),
      out = ac.createGain(),
      p = ac.createStereoPanner?.(),
      wow = ac.createOscillator(),
      depth = ac.createGain();
    s.buffer = record;
    s.loop = true;
    s.playbackRate.value = speed;
    wow.frequency.value = 0.6; // a slightly bent record
    depth.gain.value = SONG.old ? 0.006 : 0;
    wow.connect(depth).connect(s.playbackRate);
    hi.type = 'highpass';
    hi.frequency.value = SONG.old ? 260 : 30;
    mid.type = 'peaking';
    mid.frequency.value = 1100;
    mid.gain.value = SONG.old ? 5 : 0;
    wall.type = 'lowpass';
    wall.frequency.value = tone;
    out.gain.value = 0;
    s.connect(hi).connect(mid).connect(wall).connect(out);
    p ? out.connect(p).connect(bus) : out.connect(bus);
    const stop = [s, wow];
    if (SONG.old && buf.crackle) {
      const c = ac.createBufferSource(),
        g = ac.createGain();
      c.buffer = buf.crackle;
      c.loop = true;
      g.gain.value = 0.35;
      c.connect(g).connect(wall);
      c.start();
      stop.push(c);
    }
    s.start(0, (clock * speed) % record.duration);
    wow.start();
    gram = { key, stop, out, wall, p, real: !!SONG.record, seconds: record.duration };
  }
  const t = ac.currentTime;
  gram.out.gain.setTargetAtTime(vol, t, 0.25);
  gram.wall.frequency.setTargetAtTime(tone, t, 0.25);
  gram.p?.pan.setTargetAtTime(pan, t, 0.25);
}
export const gramState = () => ({ playing: !!gram, song: gram?.key, real: !!gram?.real, vol: gram?.out.gain.value ?? 0, seconds: gram?.seconds });
