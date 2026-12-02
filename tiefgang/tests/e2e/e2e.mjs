// End-to-end browser test. Usage: BASE=http://localhost:8787 node tests/e2e/e2e.mjs  (needs Playwright + a running server, non-production ADMIN_TOKEN=dev-admin)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'); // resolves a globally installed Playwright via NODE_PATH or a local install
const BASE = process.env.BASE ?? 'http://localhost:8787';
const OUT = new URL('../../docs/testing/screens/', import.meta.url).pathname; mkdirSync(OUT, { recursive: true });
const ADMIN = { 'content-type': 'application/json', 'x-admin-token': process.env.ADMIN_TOKEN ?? 'dev-admin' };
const etToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// deterministic daily set: 7 geography/animals questions so answers are known
const ids = ['geo-13', 'geo-05', 'geo-08', 'ani-02', 'ani-08', 'foo-01', 'cul-04'];
await fetch(`${BASE}/api/admin/daily/${etToday}`, { method: 'PUT', headers: ADMIN, body: JSON.stringify({ questionIds: ids }) }).then(r => ok(r.ok, 'admin pinned daily question set'));
const guesses = ['Guyana', 'Tonga', 'Sinai', 'xyzzy nonsense', 'Goblin Shark', 'Gnochi', 'Edward III'];
// expected points come from the server's own validation endpoint (unit tests pin the tier values themselves)
const plan = [];
for (let i = 0; i < 7; i++) { const r = await fetch(`${BASE}/api/admin/test-answer`, { method: 'POST', headers: ADMIN, body: JSON.stringify({ questionId: ids[i], answer: guesses[i] }) }).then(r => r.json()); plan.push([guesses[i], r.tier, r.points, r.canonical]); }
console.log('plan', JSON.stringify(plan.map(p => [p[0], p[1], p[2]])));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage(); const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => localStorage.setItem('tg.settings', JSON.stringify({ lang: 'de', sound: false, reducedMotion: true })));
await page.goto(BASE, { waitUntil: 'networkidle' });
ok((await page.innerText('body')).includes('ABTAUCHEN'), 'home renders in German');
await page.screenshot({ path: OUT + 'e2e-home-de.png' });
await page.locator('.btn.primary').click({ force: true });
let total = 0;
for (let i = 0; i < 7; i++) {
  await page.waitForSelector('.answer-form input', { timeout: 15000 });
  const prompt = await page.locator('.prompt-card .q').innerText();
  ok(prompt.length > 8, `prompt ${i + 1} shown: ${prompt.slice(0, 50)}`);
  await page.fill('.answer-form input', plan[i][0]);
  if (i === 5) { await page.waitForTimeout(700); ok((await page.locator('.preview').innerText()).includes('gnocchi'), 'autocorrect preview shows matched name only'); }
  await page.keyboard.press('Enter');
  await page.waitForSelector('.reveal', { timeout: 8000 }).catch(async e => { await page.screenshot({ path: OUT + `e2e-fail-${i}.png` }); throw e; });
  const txt = await page.locator('.reveal').innerText(); total += plan[i][2];
  ok(plan[i][2] === 0 ? txt.includes('keine Tiefe') : txt.includes(`+${plan[i][2]}`), `reveal ${i + 1}: +${plan[i][2]} (${plan[i][0]})`);
  if (i === 1) await page.screenshot({ path: OUT + 'e2e-reveal-de.png' });
  await page.locator('.reveal .btn.primary').click();
}
await page.waitForSelector('.big-depth', { timeout: 8000 });
await page.waitForTimeout(2200);
const res = await page.innerText('body');
ok(res.includes(`${total * 10}m`.replace(/(\d)(\d{3})m/, '$1.$2m')), `results show depth ${total * 10}m (score ${total})`);
await page.screenshot({ path: OUT + 'e2e-results-de.png' });
// reload: finished daily goes straight to results; second start does not create a second attempt
await page.goto(BASE, { waitUntil: 'networkidle' });
ok((await page.innerText('body')).includes('HEUTIGER TAUCHGANG ERLEDIGT'), 'daily marked complete after reload');
// navigation sweep, 0 console errors
for (const path of ['/archive', '/packs', '/packs/geography', '/unlimited', '/account', '/friends', '/faq', '/privacy', '/party']) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.waitForTimeout(200);
  ok((await page.innerText('body')).length > 40, `route ${path} renders`);
}
await page.screenshot({ path: OUT + 'e2e-party-lobby.png' });
// multiplayer: two browser contexts
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } }); const p2 = await ctx2.newPage();
await page.goto(BASE + '/party', { waitUntil: 'networkidle' }); await p2.goto(BASE + '/party', { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /RAUM ERÖFFNEN/ }).last().click();
await page.waitForSelector('text=RAUMCODE'); const roomCode = (await page.locator('.panel.row b').first().innerText()).trim();
ok(/^[A-Z0-9X]{4}$/.test(roomCode), `room created: ${roomCode}`);
await p2.fill('input[placeholder="ABCD"]', roomCode); await p2.getByRole('button', { name: /JOIN|BEITRETEN/ }).first().click();
await page.waitForSelector('.pl >> nth=1'); ok(await page.locator('.pl').count() === 2, 'second player joined, lobby shows 2 players');
await page.getByRole('button', { name: /LUNTE/ }).click();
await page.waitForSelector('.puffer-stage'); await p2.waitForSelector('.puffer-stage');
ok(true, 'game started on both clients');
await page.screenshot({ path: OUT + 'e2e-party-playing.png' });
await ctx2.close();
ok(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
await browser.close();
console.log(fails ? `\n${fails} FAILED` : '\nALL E2E CHECKS PASSED'); process.exit(fails ? 1 : 0);
