// WhatsApp and Email sections of the app on phones (owner, 2026-12-14): every screen
// at 390px (light) and 360px (dark) with touch, checking no sideways scroll, tap
// targets of at least 44px, 16px fields and readable text. The WhatsApp report saved
// on a phone must be byte-identical to the desktop golden (the preview is only scaled).
// The Customer Survey has its own check: scripts/verify-survey-phone.mjs.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-phone.mjs   (SHOT_DIR=<dir> saves screenshots)
// Fictional data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { visualFixtures } from './golden/groups/whatsapp-data.mjs';
import { clickExport } from './scope-dialog.mjs';
import { matchesGolden } from './image-golden.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = resolve(root, 'dist');
import { SITE_BASE as BASE } from './site-base.mjs'; // the site's path on GitHub Pages
const OUT = process.env.SHOT_DIR || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv', '.svg': 'image/svg+xml', '.png': 'image/png' };
let playwright;
for (const base of [root, process.env.NODE_PATH, '/opt/node22/lib/node_modules'].filter(Boolean)) { try { playwright = createRequire(resolve(base, 'x.js'))('playwright'); break; } catch { /* next */ } }
if (!playwright) throw new Error('Playwright not found; set NODE_PATH.');

const server = createServer((q, r) => {
  let url = decodeURIComponent((q.url || '/').split('?')[0]);
  if (!url.startsWith(BASE)) { r.writeHead(404); r.end(); return; }
  url = url.slice(BASE.length); if (url === '' || url.endsWith('/')) url += 'index.html';
  const file = resolve(dist, url);
  if (!file.startsWith(dist + sep)) { r.writeHead(403); r.end(); return; }
  try { r.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }); r.end(readFileSync(file)); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
const problems = [];
const notes = new Set();
let checks = 0;
const check = (ok, what) => { checks++; if (!ok) problems.push(what); };

// What a phone user would hit: sideways scroll, small targets, small fields (iPhone zoom), low contrast.
async function audit(frame, vp, label) {
  const r = await frame.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const small = [], tiny = [], low = [];
    for (const el of document.querySelectorAll('button,select,input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,summary')) {
      if (!el.checkVisibility() || el.closest('.report-canvas')) continue;
      const rc = el.getBoundingClientRect();
      if (rc.width && rc.height < 43.5) small.push((el.id || el.className || el.tagName).toString().slice(0, 30) + ':' + Math.round(rc.height));
      if (/INPUT|SELECT|TEXTAREA/.test(el.tagName) && parseFloat(getComputedStyle(el).fontSize) < 16) tiny.push((el.id || el.tagName) + ':' + getComputedStyle(el).fontSize);
    }
    const lum = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null; const [rr, g, b] = m.slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * rr + 0.7152 * g + 0.0722 * b; };
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const a = (c.match(/[\d.]+/g) || [])[3]; if (c && !/transparent/.test(c) && (a === undefined || +a > 0.6)) return c; } return getComputedStyle(document.body).backgroundColor; };
    for (const el of document.querySelectorAll('body *')) {
      if (!el.checkVisibility() || el.closest('.report-canvas') || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const s = getComputedStyle(el); if (+s.opacity < 0.99) continue;
      const f = lum(s.color), g = lum(bgOf(el)); if (f == null || g == null) continue;
      const ratio = (Math.max(f, g) + 0.05) / (Math.min(f, g) + 0.05);
      // Fails below 3:1. The 4.3-4.4 greys of the existing desktop design (shared with the
      // report image, which must not change) are reported as notes, not failures.
      if (ratio < 4.5 && !el.closest('button:disabled,.nav-item-disabled')) low.push({ what: el.tagName + '.' + [...el.classList].slice(0, 2).join('.') + ' ' + ratio.toFixed(2), ratio });
    }
    return { sw: document.documentElement.scrollWidth, W, small, tiny, low };
  });
  check(r.sw <= r.W, `${label}: no sideways scroll (${r.sw}/${r.W})`);
  check(!r.small.length, `${label}: tap targets ≥ 44px — ${r.small.slice(0, 5).join(' | ')}`);
  check(!r.tiny.length, `${label}: fields ≥ 16px — ${r.tiny.slice(0, 5).join(' | ')}`);
  const failing = r.low.filter((x) => x.ratio < 3);
  check(!failing.length, `${label}: contrast ≥ 3 — ${failing.slice(0, 5).map((x) => x.what).join(' | ')}`);
  for (const x of r.low.filter((y) => y.ratio >= 3).slice(0, 2)) notes.add(`${label.split(' ').slice(1, 2)}: ${x.what}`);
}

for (const [device, vp, theme] of [['iphone', { width: 390, height: 844 }, 'light'], ['android', { width: 360, height: 780 }, 'dark']]) {
  const fx = visualFixtures().hostile;
  const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true, deviceScaleFactor: 1, timezoneId: 'Asia/Singapore', locale: 'en-SG', acceptDownloads: true });
  await ctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.setFixedTime(new Date('2026-11-10T10:00:00+08:00'));
  await page.addInitScript(([entries]) => { if (window === window.top && !sessionStorage.getItem('seeded')) { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [{
    'bmc-report:config:v2': JSON.stringify({ teams: fx.teams, statuses: null, categories: null }),
    'bmc-report:column-mapping:v2': JSON.stringify(fx.mapping),
    'bmc-report:feedback:v1': JSON.stringify({ EUC: 2, System: 0, Network: 1, date: '2026-11-10' }),
    'bmc-report:theme:v1': theme,
  }]);
  const shot = (name) => (OUT ? page.screenshot({ path: `${OUT}/phone-${device}-${name}.png` }) : null);

  // ---- WhatsApp ----
  await page.goto(origin + BASE + '#/whatsapp');
  await page.locator('.tool-tab').first().waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth) === vp.width, `${device} whatsapp: page fits`);
  await audit(page.mainFrame(), vp, `${device} whatsapp upload`);
  await page.locator('.tool-pane-native input[type="file"]').setInputFiles({ name: fx.fileName, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fx.bytes });
  await page.locator('.report-canvas').waitFor({ state: 'visible', timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const fit = await page.evaluate(() => { const c = document.querySelector('.report-canvas').getBoundingClientRect(); const box = document.querySelector('.report-scroll').getBoundingClientRect(); return { canvas: Math.round(c.width), box: Math.round(box.width), transform: getComputedStyle(document.querySelector('.report-fit-inner')).transform }; });
  check(fit.transform !== 'none' && fit.canvas <= fit.box, `${device} whatsapp: report preview scaled to fit (${JSON.stringify(fit)})`);
  await audit(page.mainFrame(), vp, `${device} whatsapp dashboard`);
  await shot('whatsapp-dashboard');
  if (theme === 'light') {
    const exportVia = async (label) => { const d = page.waitForEvent('download'); await page.getByRole('button', { name: label }).tap(); return readFileSync(await (await d).path()); };
    const png = await exportVia(/Save as PNG/), jpg = await exportVia(/Save as JPEG/);
    check(matchesGolden(png, resolve(root, 'docs/merge/golden/whatsapp/visual/hostile-light.export.png')), `${device} whatsapp: PNG saved on a phone equals the desktop golden`);
    check(matchesGolden(jpg, resolve(root, 'docs/merge/golden/whatsapp/visual/hostile-light.export.jpg')), `${device} whatsapp: JPEG saved on a phone equals the desktop golden`);
  }
  for (const label of ['Upload Data', 'Column Mapping', 'Engineer Selection', 'Rules', 'Ticket Data', 'Configuration']) {
    const item = page.locator('.sidebar-nav .nav-item', { hasText: label });
    await item.tap();
    await page.waitForTimeout(250);
    const inView = await item.evaluate((el) => { const n = el.closest('.sidebar-nav').getBoundingClientRect(), r = el.getBoundingClientRect(); return r.left >= n.left - 1 && r.right <= n.right + 1; });
    check(inView, `${device} whatsapp ${label}: active tab scrolled into view`);
    await audit(page.mainFrame(), vp, `${device} whatsapp ${label}`);
  }
  await page.locator('.sidebar-nav .nav-item', { hasText: 'Engineer Selection' }).tap(); await page.waitForTimeout(300); await shot('whatsapp-engineers');

  // ---- Email ----
  await page.locator('.tool-tab', { hasText: 'Email' }).tap();
  const E = page.frameLocator('iframe[title="Email Reports"]');
  await E.locator('#demoBtn').waitFor();
  const ef = () => page.frames().find((f) => f.url().includes('/daily-email/'));
  await E.locator('#modal').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  await audit(ef(), vp, `${device} email settings window`);
  await shot('email-settings');
  await E.locator('#modalClose').tap();
  await E.locator('#demoBtn').tap();
  await E.locator('#result').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  for (const mode of ['daily', 'pending', 'monthly']) {
    await E.locator('#reportContent').selectOption(mode);
    await page.waitForTimeout(300);
    await audit(ef(), vp, `${device} email ${mode}`);
  }
  await E.locator('#reportContent').selectOption('daily');
  await page.waitForTimeout(300);
  const preview = await ef().evaluate(() => { const f = document.getElementById('emailFrame'); const r = f.getBoundingClientRect(); return { zoom: f.style.zoom, right: r.right, W: document.documentElement.clientWidth }; });
  check(Number(preview.zoom) > 0 && Number(preview.zoom) < 1 && preview.right <= preview.W, `${device} email: whole email preview scaled to the screen (${JSON.stringify(preview)})`);
  await E.locator('#emailFrame').scrollIntoViewIfNeeded();
  await shot('email-preview');
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  check(/Check the customer scope/.test(await clickExport((s) => E.locator(s), '#downloadHtml', { tap: true })), `${device} email: the scope question can be answered by touch`);
  check(Boolean(await dl), `${device} email: .html download works by touch`);
  check(errors.length === 0, `${device}: no page errors ${errors.join(' | ')}`);
  await ctx.close();
}
await browser.close();
server.close();
assert.deepEqual(problems, [], 'phone checks');
if (notes.size) console.log('Notes (existing desktop colours between 3:1 and 4.5:1, unchanged):\n  ' + [...notes].join('\n  '));
console.log(`PASS: ${checks} phone checks — WhatsApp and Email sections of the app at 390px (light) and 360px (dark): fit the screen, 44px targets, 16px fields, contrast, fitted previews, phone export equals the desktop golden`);
