// Casual 2-minute player: plays through real keys/clicks, screenshots to out/playtest/casual.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { homedir } from 'node:os';
const dir = resolve('.');
const out = join(dir, 'out/playtest/casual'); mkdirSync(out, { recursive: true });
const roots = [dir, resolve(dir, '..'), ...readdirSync(resolve(dir, '..')).map((d) => resolve(dir, '..', d))];
let chromium; for (const r of roots) { const p = join(r, 'node_modules', 'playwright-core'); if (existsSync(p)) { chromium = createRequire(join(r, 'package.json'))('playwright-core').chromium; break; } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  if (path === 'api/v1/time') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ serverTime: Date.now(), serverTimeIso: new Date().toISOString() })); return; }
  const parts = path.split('/');
  if (parts.some((p) => p.startsWith('.') || p === '..') || ['tests', 'tools', 'node_modules', 'out'].includes(parts[0])) { res.writeHead(404).end(); return; }
  const file = join(dir, path);
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const gpu = existsSync(join(dir, '..', 'tools', 'gpu-chrome.mjs')) ? join(dir, '..', 'tools', 'gpu-chrome.mjs') : join(homedir(), 'games/tools/gpu-chrome.mjs');
const { launchChrome } = await import(gpu);
const { browser, close } = await launchChrome(chromium);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => console.log('[c]', m.type(), m.text().slice(0, 200)));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/No available adapters|GL Driver/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push('pageerror ' + e.message));
let n = 0;
const key = async (k, w = 400) => { await page.keyboard.down(k); await page.waitForTimeout(80); await page.keyboard.up(k); await page.waitForTimeout(w); };
const click = async (x, y, w = 600) => { await page.mouse.move(x, y); await page.waitForTimeout(100); await page.mouse.click(x, y); await page.waitForTimeout(w); };
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
const ok = await page.waitForFunction(() => ['running', 'error'].includes(document.documentElement.dataset.starhermit), null, { timeout: 90000 }).then(() => true, () => false);
console.log('started', ok, await page.evaluate(() => document.documentElement.dataset.starhermit + ' | ' + (document.getElementById('starhermit-status')?.innerText || '')));
await page.waitForTimeout(20000);
const shot = async (label = '') => { await page.waitForTimeout(800); const b = (Buffer.from(((await page.evaluate(() => document.querySelector('canvas')?.toDataURL('image/png') || '')).split(',')[1] || ''), 'base64')); writeFileSync(join(out, String(++n).padStart(2, '0') + '.png'), b); console.log('shot', n, label, b.length); };
const text = async () => JSON.stringify(await page.evaluate(() => document.body.innerText.slice(0, 400)));
const labels = () => page.evaluate(() => [...document.querySelectorAll('button,[aria-label]')].map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 50)).filter(Boolean));
const press = async (name) => page.getByRole('button', { name, exact: false }).first().click({ timeout: 3000 }).then(() => true, () => false);
await shot('title'); console.log('TEXT', await text()); console.log('LABELS', JSON.stringify((await labels()).slice(0, 40)));
console.log('play', await press('Play')); await page.waitForTimeout(2000); await shot('setup'); console.log('TEXT', await text());
console.log('start', await press('Start')); await page.waitForTimeout(7000); await shot('round start'); console.log('TEXT', await text());
for (let round = 0; round < 70; round++) {
  await page.keyboard.press('Space'); await page.waitForTimeout(1000);
  const ls = await labels();
  if (round < 3) console.log('LABELS', JSON.stringify(ls.slice(0, 50)));
  for (const l of ls.filter((l) => /^(row|cell|square)|\d/i.test(l) && !/mark(ed)?\b|daubed/i.test(l) && /row \d/i.test(l))) await page.getByLabel(l, { exact: true }).first().click({ timeout: 1500 }).catch(() => {});
  if (round % 4 === 3) { await press('Claim'); await page.waitForTimeout(700); }
  if (round === 20) { await page.keyboard.press('KeyH'); await page.waitForTimeout(500); }
  if (round % 5 === 0) { await shot('play ' + round); console.log('TEXT', await text()); }
}
await shot('end');
console.log('state', await page.evaluate(() => document.documentElement.dataset.starhermit));
console.log('problems', JSON.stringify(problems.slice(0, 10)));
await close(); server.close();
