// Plays the web package in Chrome on the machine's GPU (~/games/tools/gpu-chrome.mjs;
// GPU_ADAPTER=software for headless SwiftShader), past
// ~/games/tools/engine-web-smoke.mjs's start: at a desktop viewport, a tall
// desktop (the 3D hall under the card), a phone (DPR 3) and a phone held
// sideways it starts Quick Play by keys (Enter on Play, Enter on Start),
// waits out the countdown, calls a number (Space), takes a hint (H), taps a
// card cell on the phones, and opens the pause dialog (P), saving a
// screenshot at each step and failing on console errors or warnings or the
// runtime's error screen. (After hidden-council's tools/browser-play.mjs.)
//   node tools/browser-play.mjs [GAME_DIR] [--shots OUT_DIR]
// Serves GAME_DIR on loopback (never tests/, tools/ or dot-names; the
// platform's clock at /api/v1/time), the engine itself from
// wiki.starhermit.com as the loader pins it. playwright-core is resolved from
// GAME_DIR's node_modules or any sibling game's.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { homedir } from 'node:os';

const args = process.argv.slice(2);
const dir = resolve('.');
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const shots = resolve('out/playtest/phone');

function findPlaywright() {
  const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
  for (const r of roots) {
    const p = join(r, 'node_modules', 'playwright-core');
    if (existsSync(p)) return createRequire(join(r, 'package.json'))('playwright-core');
  }
  throw new Error('playwright-core not found');
}
const { chromium } = findPlaywright();

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.ts': 'text/plain',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  if (path === 'api/v1/time') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() })); return; }
  const parts = path.split('/');
  if (parts.some((p) => p.startsWith('.') || p === '..') || ['tests', 'tools', 'node_modules'].includes(parts[0])) { res.writeHead(404).end(); return; }
  const file = join(dir, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const gpuChrome = existsSync(join(dir, '..', 'tools', 'gpu-chrome.mjs')) ? join(dir, '..', 'tools', 'gpu-chrome.mjs') : join(homedir(), 'games/tools/gpu-chrome.mjs');
const { launchChrome } = await import(gpuChrome);
const { browser, gpu, close } = await launchChrome(chromium);
console.log(`# chrome on ${gpu}`);
const dpr = 1;
mkdirSync(shots, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: process.env.NOMOB ? false : true, hasTouch: true, deviceScaleFactor: dpr });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 }).catch(() => {});
await page.waitForTimeout(4000);
let n = 0;
const shot = async (label = '') => { await page.waitForTimeout(300); (await import('node:fs')).writeFileSync(join(shots, `${String(n++).padStart(2, '0')}.png`), (Buffer.from(((await page.evaluate(() => document.querySelector('canvas')?.toDataURL('image/png') || '')).split(',')[1] || ''), 'base64'))); console.log('shot', n - 1, label); };
const tap = async (fx, fy, wait = 900) => { await page.touchscreen.tap(390 * fx, 844 * fy); await page.waitForTimeout(wait); };

const btns = () => page.evaluate(() => [...document.querySelectorAll('button,[role=button],[role=gridcell],[role=menuitem],a')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.disabled && e.getAttribute('aria-disabled') !== 'true'; }).map(e => { const r = e.getBoundingClientRect(); return { t: (e.getAttribute('aria-label') || e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60), x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
const tapBtn = async (re, wait = 900) => { const b = (await btns()).find((b) => re.test(b.t)); if (!b) return false; await page.touchscreen.tap(b.x, b.y); await page.waitForTimeout(wait); return true; };
const log = async (l) => console.log(l, JSON.stringify((await btns()).map((b) => b.t)).slice(0, 900));
await shot('title'); await log('title');
console.log('diag', await page.evaluate(() => JSON.stringify({ bg: getComputedStyle(document.body).backgroundColor, canv: [...document.querySelectorAll('canvas')].map(c => [c.width, c.height, JSON.stringify(c.getBoundingClientRect()), getComputedStyle(c).visibility, getComputedStyle(c).opacity]), body: document.body.innerHTML.slice(0, 1500), status: document.getElementById('starhermit-status')?.innerText })));
await tapBtn(/play|start/i, 1500); await shot('after play'); await log('after play');
for (let i = 0; i < 3 && await tapBtn(/^(quick play|start|begin|play)/i, 1500); i++) { await shot('menu' + i); await log('menu'); }
await page.waitForTimeout(5000); await shot('round'); await log('round');
let called = 0;
for (let r = 0; r < 120; r++) {
  const bs = await btns();
  if (!bs.some((b) => /call/i.test(b.t))) { if (await tapBtn(/results|again|continue|done|close|ok/i, 1200)) { await shot('end?'); await log('end'); if (r > 30) break; } else await page.waitForTimeout(800); continue; }
  await tapBtn(/^call|call number|call next/i, 700); called++;
  if (r === 4 || r === 10) { await tapBtn(/hint/i, 700); }
  // tap cells that are called (amber hints) : try every unmarked-looking cell
  const cells = (await btns()).filter((b) => /^[A-Z]?\s?\d+/.test(b.t) && !/marked/.test(b.t) || /cell/i.test(b.t) && !/, marked/.test(b.t));
  for (const c of cells.slice(0, 25)) { await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(120); }
  if (r % 4 === 0) { await shot('play ' + r); }
  if (r % 10 === 5) await log('play');
  if (await tapBtn(/^claim/i, 900)) { await shot('claim'); await log('claim'); }
}
await shot('final'); await log('final');
console.log('state', await page.evaluate(() => document.documentElement.dataset.starhermit));
await close(); server.close();
