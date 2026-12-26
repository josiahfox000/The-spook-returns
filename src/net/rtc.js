// Direct phone-to-phone links (WebRTC data channels). Every phone dials the referee; when that fails, Firebase carries the traffic.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const quietly = (f) => {
  try {
    f();
  } catch {
    /* already closed */
  }
};
const gathered = (pc) =>
  new Promise((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 2000);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') clearTimeout(t), res();
    });
  });
export function dialer({ sendOffer, onData }) {
  let pc,
    dc,
    id = 0,
    timer,
    tries = 0,
    dead = false,
    heard = 0;
  async function dial() {
    clearTimeout(timer);
    quietly(() => pc?.close());
    if (dead || ++tries > 6 || !globalThis.RTCPeerConnection) return;
    id = Date.now();
    let mine;
    try {
      mine = pc = new RTCPeerConnection(ICE);
      dc = pc.createDataChannel('spook', { ordered: false, maxRetransmits: 0 });
      dc.onopen = () => mine === pc && ((tries = 0), clearTimeout(timer), (heard = performance.now()));
      dc.onmessage = (e) => {
        if (mine !== pc) return;
        heard = performance.now();
        onData(e.data);
      };
      dc.onclose = () => mine === pc && !dead && (timer = setTimeout(dial, 1500));
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (mine !== pc || dead) return;
      sendOffer({ id, sdp: pc.localDescription.sdp });
      timer = setTimeout(() => mine === pc && dc.readyState !== 'open' && dial(), 8000 + tries * 4000);
    } catch {
      if (mine === pc) timer = setTimeout(dial, 5000);
    }
  }
  const live = () => dc?.readyState === 'open' && performance.now() - heard < 500; // a channel stays "open" long after Wi-Fi drops; silence is the real sign
  dial();
  const redialer = setInterval(() => dc?.readyState === 'open' && performance.now() - heard > 4000 && ((tries = 0), dial()), 2000);
  return {
    async answer(a) {
      if (a?.id === id && pc?.signalingState === 'have-local-offer') await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp }).catch(() => {});
    },
    /** True if it went out on a link that is answering. */
    send(str) {
      if (dc?.readyState === 'open') quietly(() => dc.send(str));
      return live();
    },
    live,
    close() {
      dead = true;
      clearTimeout(timer);
      clearInterval(redialer);
      quietly(() => pc?.close());
    },
  };
}
export function switchboard({ sendAnswer, onData }) {
  const lines = {};
  return {
    async offer(pid, o) {
      if (!o?.id || lines[pid]?.id === o.id || !globalThis.RTCPeerConnection) return;
      quietly(() => lines[pid]?.pc.close());
      const l = (lines[pid] = { id: o.id, pc: new RTCPeerConnection(ICE), dc: null, heard: 0 });
      l.pc.ondatachannel = ({ channel }) => {
        l.dc = channel;
        l.heard = performance.now();
        channel.onmessage = (e) => {
          l.heard = performance.now();
          onData(pid, e.data);
        };
      };
      try {
        await l.pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
        await l.pc.setLocalDescription(await l.pc.createAnswer());
        await gathered(l.pc);
        if (lines[pid] === l) sendAnswer(pid, { id: o.id, sdp: l.pc.localDescription.sdp });
      } catch (e) {
        console.info('direct link failed, using Firebase:', e.message);
      }
    },
    send(pid, str) {
      const l = lines[pid];
      if (l?.dc?.readyState !== 'open') return false;
      quietly(() => l.dc.send(str));
      return performance.now() - l.heard < 1200;
    },
    live: (pid) => lines[pid]?.dc?.readyState === 'open' && performance.now() - lines[pid].heard < 1200,
    close() {
      for (const p in lines) quietly(() => lines[p].pc.close());
    },
  };
}
