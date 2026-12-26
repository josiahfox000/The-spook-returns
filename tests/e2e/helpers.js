import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../../dist/', import.meta.url).pathname;
export const SHOT = new URL('./shots/', import.meta.url).pathname;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webmanifest': 'application/json' };
export async function lab() {
  await mkdir(SHOT, { recursive: true });
  const server = createServer(async (q, r) => {
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    try {
      const b = await readFile(join(ROOT, p));
      r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' });
      r.end(b);
    } catch {
      r.writeHead(p === 'favicon.ico' ? 204 : 404);
      r.end();
    }
  }).listen(0);
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const base = `http://localhost:${server.address().port}/`;
  // Stands in for Apple's song search
  const apple = (c) => c.route('https://itunes.apple.com/**', (r) => {
    const u = new URL(r.request().url()), song = (artistName, trackName, f) => ({ artistName, trackName, previewUrl: base + 'audio/' + f });
    r.fulfill({ contentType: 'text/javascript', body: `${u.searchParams.get('callback')}(${JSON.stringify({ results: [song('Somebody Else', 'The Spook Returns', 'wind.mp3'), song('KSHMR, B3nte & Badjack', 'The Spook Returns (Extended Mix)', 'wind.mp3'), song('KSHMR, B3nte & Badjack', 'The Spook Returns', 'waltz.mp3')] })})` });
  });
  const errs = [], shared = await browser.newContext({ hasTouch: true });
  await apple(shared);
  return {
    browser, errs, base,
    async phone(name, query, { w = 844, h = 390, own = false, init } = {}) {
      const c = own ? await browser.newContext({ hasTouch: true, viewport: { width: w, height: h } }) : shared;
      if (own) await apple(c);
      const p = await c.newPage();
      if (init) await p.addInitScript(init);
      await p.setViewportSize({ width: w, height: h });
      p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
      p.on('console', (m) => m.type() === 'error' && errs.push(`${name}: ${m.text()}`));
      p.who = name;
      await p.goto(`http://localhost:${server.address().port}/?${query}`);
      return p;
    },
    async close() { await browser.close(); server.close(); },
  };
}
export const state = (p) => p.evaluate(() => { const { S, P, room, ph } = __spook; return { ph, ref: S?.ref, n: S?.n, code: S?.code, seats: room?.seats.length, clock: room?.clock, round: room?.round, mon: room?.mon, me: S?.me, v: P?.debug.v, at: P?.debug.me }; });
export async function enter(p, name, code) {
  await p.fill('#name', name);
  if (code) { await p.fill('#code', code); await p.click('#join'); } else await p.click('#new');
  await p.waitForFunction(() => !document.querySelector('#lobby').hidden, null, { timeout: 25000 });
}
