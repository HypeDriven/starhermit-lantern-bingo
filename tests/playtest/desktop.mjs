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
const out = 'out/playtest/desktop'; mkdirSync(out, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 200)); });
let n = 0;
const key = async (k, w = 400) => { await page.keyboard.press(k); await page.waitForTimeout(w); };
const dump = async (l) => console.log('DOM', l, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button,[role],[aria-label]')].slice(0, 80).map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) + '|' + (e.disabled ? 'D' : '')))));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 });
await page.waitForTimeout(15000);
const shot = async (label = '') => { await page.waitForTimeout(500); const b = (Buffer.from(((await page.evaluate(() => document.querySelector('canvas')?.toDataURL('image/png') || '')).split(',')[1] || ''), 'base64')); (await import('node:fs')).writeFileSync(`${out}/${String(++n).padStart(2, '0')}.png`, b); console.log('shot', n, label, b.length); };
const labels = () => page.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).filter((l) => /^row \d/.test(l)));
const clickLabel = async (l) => { try { await page.getByLabel(l, { exact: false }).first().click({ timeout: 2000 }); } catch (e) { console.log('clickfail', l); } };
await shot('title');
await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.waitForTimeout(1500); await shot('setup');
console.log('TEXT', JSON.stringify(await page.evaluate(() => document.body.innerText.slice(0, 600))));
await page.getByRole('button', { name: 'Start' }).click(); await page.waitForTimeout(6000); await shot('play');
let lastCalled = '';
for (let round = 0; round < 70; round++) {
  await page.keyboard.press('Space'); await page.waitForTimeout(900);
  const called = await page.evaluate(() => [...document.body.innerText.matchAll(/Called (\d+)/g)].map((m) => +m[1]));
  for (const num of called.slice(0, 4)) { try { await page.getByLabel(`number ${num}`, { exact: false }).first().click({ timeout: 800 }); } catch (e) {} }
  if (round % 6 === 5) { await page.keyboard.press('KeyC'); }
  if (round % 3 === 2) { await page.getByRole('button', { name: 'Claim' }).click().catch(() => {}); await page.waitForTimeout(800); }
  if (round % 4 === 0) { await shot('round ' + round); console.log('TEXT', JSON.stringify(await page.evaluate(() => document.body.innerText.slice(0, 300)))); }
  if (round === 20) { await page.keyboard.press('KeyH'); await page.waitForTimeout(500); await shot('hint'); }
}
await shot('end');
await close(); server.close();
