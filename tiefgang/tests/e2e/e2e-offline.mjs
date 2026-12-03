// Offline single-file test: opens tiefgang.html from file:// (no server) and plays through.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const FILE = fileURLToPath(new URL('../../tiefgang.html', import.meta.url));
const OUT = fileURLToPath(new URL('../../docs/testing/screens/', import.meta.url)); mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
const errors = []; const requests = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) requests.push(r.url()); });
await page.addInitScript(() => { localStorage.setItem('tg.settings', JSON.stringify({ lang: 'en', sound: false, reducedMotion: true })); localStorage.setItem('tg.intro', '400'); });
await page.goto('file://' + FILE); await page.waitForSelector('.btn.primary');
ok((await page.innerText('body')).includes('BEGIN DESCENT'), 'home renders from file://');
await page.screenshot({ path: OUT + 'offline-home.png' });
await page.locator('.btn.primary').click({ force: true });
let seen = 0;
for (let i = 0; i < 7; i++) {
  await page.waitForSelector('.answer-form input', { timeout: 15000 });
  for (let k = 0; k < 6; k++) { await page.fill('.answer-form input', 'zzz-nonsense-' + k); await page.keyboard.press('Enter'); const r = await Promise.race([page.waitForSelector('.reveal', { timeout: 4000 }).then(() => 'reveal'), page.waitForSelector('.miss', { timeout: 4000 }).then(() => 'miss')]).catch(() => 'none'); if (r === 'reveal') break; await page.waitForTimeout(120); }
  await page.waitForSelector('.reveal', { timeout: 8000 }); seen++;
  await page.locator('.reveal .btn.primary').click();
}
ok(seen === 7, 'played 7 prompts offline');
await page.waitForSelector('.big-depth'); await page.waitForTimeout(500);
await page.screenshot({ path: OUT + 'offline-results.png' });
await page.goto('file://' + FILE); await page.waitForSelector('.btn.primary');
ok(await page.waitForSelector('text=TODAY’S DIVE COMPLETE', { timeout: 5000 }).then(() => true, () => false), 'state persists after reload (localStorage)');
// routes need a path under file://, so use in-app navigation through the menu
await page.goto('file://' + FILE); await page.waitForSelector('.btn.primary');
await page.getByRole('button', { name: 'UNLIMITED ∞' }).click(); await page.waitForSelector('text=THE ENDLESS DIVE'); ok(true, 'unlimited page opens');
await page.getByRole('button', { name: /BEGIN DESCENT/ }).click(); await page.waitForSelector('.prompt-card'); ok(true, 'unlimited dive starts');
ok(requests.length === 0, `no network requests at all${requests.length ? ': ' + requests.slice(0, 3).join(', ') : ''}`);
ok(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
await browser.close(); console.log(fails ? `\n${fails} FAILED` : '\nOFFLINE E2E PASSED'); process.exit(fails ? 1 : 0);
