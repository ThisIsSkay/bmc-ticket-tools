// Browser check for the unified app and the unchanged standalone pages.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-unified.mjs
// Serves dist/ itself, blocks every outside request, uses fictional data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { visualFixtures } from './golden/groups/whatsapp-data.mjs';
import { clickExport } from './scope-dialog.mjs';
import { IMAGES_COMPARED, matchesGolden } from './image-golden.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = resolve(root, 'dist');
import { SITE_BASE as BASE } from './site-base.mjs'; // the site's path on GitHub Pages
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.csv': 'text/csv', '.xlsx': 'application/octet-stream' };
const req = createRequire(resolve(root, 'package.json'));
let playwright;
for (const base of [root, process.env.NODE_PATH, '/opt/node22/lib/node_modules'].filter(Boolean)) { try { playwright = createRequire(resolve(base, 'x.js'))('playwright'); break; } catch { /* next */ } }
if (!playwright) throw new Error('Playwright not found; set NODE_PATH.');
void req;

const server = createServer((q, r) => {
  let url = decodeURIComponent((q.url || '/').split('?')[0]);
  if (!url.startsWith(BASE)) { r.writeHead(404); r.end(); return; }
  url = url.slice(BASE.length);
  if (url === '' || url.endsWith('/')) url += 'index.html';
  const file = resolve(dist, url);
  if (!(file.startsWith(dist + sep))) { r.writeHead(403); r.end(); return; }
  try { r.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }); r.end(readFileSync(file)); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const origin = `http://127.0.0.1:${server.address().port}`;
const site = origin + BASE;

const browser = await playwright.chromium.launch({ args: ['--no-sandbox', '--font-render-hinting=none'] });
const checks = [];
const ok = (name) => { checks.push(name); };
// A FICTIONAL export shaped like the BMC one (its column names, data on the 4th sheet, real Excel dates).
  const XLSX = req('xlsx');
  const H = ['Submit Date', 'Submitter', 'Resolved Date', 'Last Modified Date', 'Customer Company', 'Department', 'Customer Name', 'Priority', 'Status', 'Incident Type', 'Contract Number', 'Ticket ID', 'Description ', 'Assigned Group', 'Assigned Engineer'];
  const exportFile = (name, count) => {
    const rows = Array.from({ length: count }, (_, i) => {
      const submit = new Date(Date.UTC(2026, 11, 1 + (i % 9), 2 + (i % 7), 10));
      const resolved = i % 3 === 2 ? null : new Date(submit.getTime() + 3 * 3600e3);
      return [submit, 'svc_example', resolved, resolved || submit, 'Example Pte Ltd', 'IT', ['Alex Example', 'Jamie Example', 'Chris Example'][i % 3], 'Medium', resolved ? 'Resolved' : 'Assigned', 'User Service Request', 'CN-EXAMPLE-1', `INC${String(900000000 + i).padStart(12, '0')}`, `Fictional ticket ${i}`, ['NCC_EUC', 'NCCS_EUC'][i % 2], ['Eng One', 'Eng Two'][i % 2]];
    });
    const book = XLSX.utils.book_new();
    for (let k = 1; k <= 3; k++) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[]]), `${k}-AsiaPac All Tickets Report - `);
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([H, ...rows], { cellDates: true, dateNF: 'dd/mm/yyyy hh:mm:ss' }), '4-AsiaPac All Tickets Report - ');
    return { name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx', cellDates: true }) };
  };

try {
  // ---------- 1. WhatsApp section inside the app exports exactly the golden image ----------
  const fx = visualFixtures().hostile;
  const ctx = await browser.newContext({ viewport: { width: 2000, height: 1300 }, timezoneId: 'Asia/Singapore', locale: 'en-SG', acceptDownloads: true });
  const blocked = [];
  await ctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => { blocked.push(route.request().url()); return route.abort(); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-11-10T10:00:00+08:00'));
  // Seed storage from the top page only (init scripts also run in frames, including the sandboxed email preview).
  await page.addInitScript((entries) => { if (window === window.top && !sessionStorage.getItem('seeded')) { localStorage.clear(); for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, {
    'bmc-report:config:v2': JSON.stringify({ teams: fx.teams, statuses: null, categories: null }),
    'bmc-report:column-mapping:v2': JSON.stringify(fx.mapping),
    'bmc-report:feedback:v1': JSON.stringify({ EUC: 2, System: 0, Network: 1, date: '2026-11-10' }),
    'bmc-report:theme:v1': 'light',
  });
  await page.goto(site);
  const tabs = page.locator('.tool-tab');
  assert.deepEqual(await tabs.allInnerTexts(), ['WhatsApp Report', 'Email Reports', 'Customer Survey']);
  assert.equal(await page.locator('.tool-tab-active').innerText(), 'WhatsApp Report');
  assert.equal(await page.locator('.status-strip .theme-toggle').count(), 0, 'one theme toggle only (in the tool bar)');
  ok('tool bar: three sections, WhatsApp first, single theme toggle');

  // CX-19: the WhatsApp section's own upload, not the tool bar's shared one.
  await page.locator('.tool-pane-native input[type="file"]').setInputFiles({ name: fx.fileName, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fx.bytes });
  await page.locator('.report-canvas').waitFor({ state: 'visible', timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  const exportVia = async (label) => { const d = page.waitForEvent('download'); await page.getByRole('button', { name: label }).click(); const dl = await d; return readFileSync(await dl.path()); };
  const png = await exportVia(/Save as PNG/);
  const jpg = await exportVia(/Save as JPEG/);
  const golden = (kind) => resolve(root, `docs/merge/golden/whatsapp/visual/hostile-light.export.${kind}`);
  assert.ok(matchesGolden(png, golden('png')), 'PNG exported inside the app must equal the standalone golden');
  assert.ok(matchesGolden(jpg, golden('jpg')), 'JPEG exported inside the app must equal the standalone golden');
  ok(IMAGES_COMPARED ? 'WhatsApp export inside the app is byte-identical to the standalone golden (PNG and JPEG)' : 'WhatsApp export inside the app gives a PNG and a JPEG of the recorded size (pixels not compared here)');

  // ---------- 2. Email section: themed frame, working tool, preview untouched ----------
  await page.locator('.tool-tab', { hasText: 'Email Reports' }).click();
  assert.match(page.url(), /#\/email$/);
  const emailFrameEl = page.locator('iframe[title="Email Reports"]');
  await emailFrameEl.waitFor({ state: 'visible' });
  const email = page.frameLocator('iframe[title="Email Reports"]');
  await email.locator('#demoBtn').waitFor();
  const emailFrame = page.frames().find((f) => f.url().includes('/daily-email/'));
  await emailFrame.waitForFunction(() => document.documentElement.classList.contains('bmc-embedded'));
  // First visit: the email page opens its settings window after 250 ms.
  await email.locator('#modal').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await email.locator('#modalClose').isVisible()) await email.locator('#modalClose').click();
  const bg = () => emailFrame.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(await bg(), 'rgb(243, 241, 238)', 'email page uses the WhatsApp app light background');
  await email.locator('#demoBtn').click();
  await email.locator('#result').waitFor({ state: 'visible' });
  const preview = await emailFrame.evaluate(() => document.getElementById('emailFrame').srcdoc);
  assert.match(preview, /<html/i);
  assert.ok(!preview.includes('bmc-embedded'), 'theme never enters the email HTML');
  // The demo covers All contracts, so the customer-scope check asks first (RD-01).
  const htmlDl = page.waitForEvent('download');
  const scopeDialog = await clickExport((s) => email.locator(s), '#downloadHtml');
  const htmlFile = readFileSync(await (await htmlDl).path(), 'utf8');
  assert.match(scopeDialog, /Check the customer scope before exporting/, 'All contracts export asks for confirmation');
  assert.equal(htmlFile, preview, 'downloaded .html equals the preview HTML');
  ok('Email section: themed, demo report renders, scope check asks, .html download equals preview, no theme in email HTML');

  // ---------- 3. Survey section ----------
  await page.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
  const survey = page.frameLocator('iframe[title="Customer Survey"]');
  await survey.locator('#ticketSample').waitFor();
  const surveyFrame = page.frames().find((f) => f.url().includes('/customer-survey/'));
  await surveyFrame.waitForFunction(() => document.documentElement.classList.contains('bmc-embedded'));
  await survey.locator('#ticketSample').click();
  await survey.locator('#directorySample').click();
  await survey.locator('[data-group="NCC_EUC"]').check();
  await survey.locator('#match').click();
  await survey.locator('#reviewRows tr').first().waitFor();
  const rows = await survey.locator('#reviewRows tr').count();
  assert.equal(rows, 2);
  assert.equal(await survey.locator('footer').isVisible(), false, 'footer links to separate pages are hidden inside the app');
  ok('Survey section: themed, only two selected EUC tickets reach review');

  // ---------- 4. Switching keeps state; theme follows everywhere ----------
  await page.locator('.tool-tab', { hasText: 'WhatsApp Report' }).click();
  await page.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
  assert.equal(await survey.locator('#reviewRows tr').count(), 2, 'survey review survives switching');
  await page.locator('.tool-tab', { hasText: 'Email Reports' }).click();
  await email.locator('#result').waitFor({ state: 'visible', timeout: 5000 }); // the section shows after the hash change
  assert.equal(await emailFrame.evaluate(() => document.getElementById('emailFrame').srcdoc.length > 0), true, 'email report survives switching');
  ok('switching sections keeps each section\'s state');

  await page.locator('.tool-bar .theme-toggle').click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await emailFrame.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await surveyFrame.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.equal(await bg(), 'rgb(11, 17, 23)', 'email page uses the dark background');
  assert.equal(await emailFrame.evaluate(() => getComputedStyle(document.getElementById('emailFrame')).backgroundColor), 'rgb(255, 255, 255)', 'email preview stays white in dark theme');
  assert.equal(await page.evaluate(() => localStorage.getItem('bmc-report:theme:v1')), 'dark');
  ok('one toggle switches the shell, WhatsApp section and both frames to dark; email preview stays white');

  // ---------- 5. Reload, deep link and lazy loading ----------
  await page.goto(site + '#/survey');
  await page.reload();
  assert.equal(await page.locator('.tool-tab-active').innerText(), 'Customer Survey');
  assert.equal(await page.locator('.app-shell').count(), 0, 'WhatsApp section is not loaded until opened');
  const survey2 = page.frames().find((f) => f.url().includes('/customer-survey/'));
  await survey2.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  ok('deep link #/survey opens that section, theme remembered, WhatsApp loaded on demand');

  // ---------- 6. Legacy standalone pages are unchanged ----------
  for (const [path, color] of [['legacy/daily-email/', 'rgb(243, 245, 248)'], ['legacy/customer-survey/', 'rgb(243, 246, 250)']]) {
    const p = await ctx.newPage();
    await p.goto(site + path);
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('bmc-embedded') || !!document.getElementById('bmc-unified-embed-theme')), false);
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), color);
    await p.close();
  }
  const rootPage = await ctx.newPage();
  rootPage.on('pageerror', (e) => errors.push(e.message));
  await rootPage.clock.setFixedTime(new Date('2026-11-10T10:00:00+08:00'));
  await rootPage.goto(site + 'legacy/whatsapp/');
  assert.equal(await rootPage.locator('.tool-bar').count(), 0, 'live WhatsApp page has no unified tool bar');
  assert.equal(await rootPage.locator('.status-strip .theme-toggle').count(), 1, 'live WhatsApp page keeps its own theme toggle');
  ok('legacy standalone pages (/legacy/whatsapp/, /legacy/daily-email/, /legacy/customer-survey/) keep their original look');

  // P0-1 (2026-12-15): Figtree is bundled with the site; the report image is unchanged.
  assert.ok(await rootPage.evaluate(async () => { await document.fonts.ready; return document.fonts.check('600 16px Figtree') && [...document.fonts].some((f) => f.family.replace(/"/g, '') === 'Figtree' && f.status === 'loaded'); }), 'bundled Figtree loads on /');
  await rootPage.locator('input[type="file"]').setInputFiles({ name: fx.fileName, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fx.bytes });
  await rootPage.locator('.report-canvas').waitFor({ state: 'visible', timeout: 20000 });
  await rootPage.evaluate(() => document.fonts.ready);
  const rootExport = async (label) => { const d = rootPage.waitForEvent('download'); await rootPage.getByRole('button', { name: label }).click(); return readFileSync(await (await d).path()); };
  assert.ok(matchesGolden(await rootExport(/Save as PNG/), golden('png')), 'PNG exported on /legacy/whatsapp/ must equal the golden');
  assert.ok(matchesGolden(await rootExport(/Save as JPEG/), golden('jpg')), 'JPEG exported on /legacy/whatsapp/ must equal the golden');
  await rootPage.close();
  ok('legacy /legacy/whatsapp/ loads the bundled Figtree and still exports the golden image (PNG and JPEG)');

  assert.deepEqual(blocked, [], 'no outside requests from the app or the standalone pages (P0-1: no Google Fonts)');
  assert.deepEqual(errors, []);
  ok('no outside requests from the app and no page errors');
  await ctx.close();

  // ---------- 7. Full or blocked browser storage must not blank the app (B-3) ----------
  for (const mode of ['full', 'blocked']) {
    const sctx = await browser.newContext();
    await sctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    const sp = await sctx.newPage();
    const serrors = [];
    sp.on('pageerror', (e) => serrors.push(e.message));
    await sp.addInitScript((m) => { if (window !== window.top) return; const fail = () => { throw new DOMException('test ' + m, m === 'full' ? 'QuotaExceededError' : 'SecurityError'); }; Storage.prototype.setItem = fail; if (m === 'blocked') Storage.prototype.getItem = fail; }, mode);
    await sp.goto(site);
    await sp.locator('.app-shell').waitFor({ timeout: 10000 });
    assert.equal(await sp.locator('.tool-bar').count(), 1);
    await sp.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
    await sp.locator('iframe[title="Customer Survey"]').waitFor({ state: 'visible' });
    assert.deepEqual(serrors, [], `no page errors with storage ${mode}`);
    await sctx.close();
  }
  ok('full or blocked browser storage: tool bar, WhatsApp section and frames still work');

  // ---------- 8. A file dropped outside a file input must not replace the page ----------
  {
    const dctx = await browser.newContext();
    await dctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    const dp = await dctx.newPage();
    await dp.goto(site + '#/survey');
    const frame = dp.frameLocator('iframe[title="Customer Survey"]');
    await frame.locator('#ticketSample').waitFor();
    const sf = dp.frames().find((f) => f.url().includes('/customer-survey/'));
    await sf.waitForFunction(() => window.__bmcDropGuard === true);
    const drop = (selector) => sf.evaluate((sel) => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'fictional.csv', { type: 'text/csv' })); const el = document.querySelector(sel); const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }); const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }); el.dispatchEvent(over); el.dispatchEvent(drop); return [over.defaultPrevented, drop.defaultPrevented]; }, selector);
    assert.deepEqual(await drop('main'), [true, true], 'drop on the page is ignored');
    // 2026-12-14: the BMC export panel is a drop zone too, so the survey page takes that drop.
    assert.deepEqual(await drop('#tickets'), [true, true], 'drop on the BMC panel is handled by the survey page');
    const top = await dp.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'fictional.csv')); const e = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }); document.querySelector('.tool-bar').dispatchEvent(e); return e.defaultPrevented; });
    assert.equal(top, true, 'drop on the tool bar is ignored');
    await dctx.close();
  }
  ok('files dropped outside a file input or drop zone are ignored (no page replaced)');

  // ---------- 9. Survey: a rejected file keeps what is loaded (2026-12-14 bug check) ----------
  {
    const rctx = await browser.newContext();
    await rctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    const rp = await rctx.newPage();
    const rerr = [];
    rp.on('pageerror', (e) => rerr.push(e.message));
    await rp.goto(site + '#/survey');
    const sv = rp.frameLocator('iframe[title="Customer Survey"]');
    await sv.locator('#ticketSample').waitFor();
    await rp.waitForFunction(() => document.querySelector('iframe[title="Customer Survey"]')?.contentDocument?.getElementById('ticketSample')?.onclick);
    const rf = rp.frames().find((f) => f.url().includes('/customer-survey/'));
    const dropOnDirectory = (name, text) => rf.evaluate(([n, t]) => { const dt = new DataTransfer(); dt.items.add(new File([t], n)); const el = document.getElementById('directory'); for (const type of ['dragover', 'drop']) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt })); }, [name, text]);
    await sv.locator('#ticketSample').click();
    await sv.locator('#directorySample').click();
    await sv.locator('[data-group="NCC_EUC"]').check();
    await sv.locator('#match').click();
    await sv.locator('#review').waitFor({ state: 'visible' });
    const row = sv.locator('#reviewRows tr').first();
    await row.locator('[data-search]').fill('alex');
    await row.locator('[data-choice]').selectOption('0');
    await row.locator('[data-action=confirm]').click();
    const counts = await sv.locator('#counts').innerText();
    for (const [name, text, why] of [['notes.pdf', '%PDF', /Choose a CSV, TXT or Excel/], ['locked.xlsx', 'not a workbook', /unencrypted Excel Workbook/]]) {
      await dropOnDirectory(name, text);
      await rp.waitForTimeout(200);
      const info = await sv.locator('#directoryInfo').innerText();
      assert.match(info, why, name);
      assert.match(info, /Still using Fictional directory\.$/, `${name}: the loaded directory is kept`);
      assert.equal(await sv.locator('#counts').innerText(), counts, `${name}: review and confirmations kept`);
    }
    await sv.locator('#ticketFile').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
    await rp.waitForTimeout(200);
    assert.match(await sv.locator('#ticketInfo').innerText(), /Still using Fictional tickets\.$/);
    assert.equal(await sv.locator('#counts').innerText(), counts, 'a rejected BMC export keeps the review');
    assert.ok(await sv.locator('#draft').isVisible(), 'draft section still there');
    await dropOnDirectory('people.csv', 'Name,Email\nAlex Example,alex@example.com\n');
    await rp.waitForFunction(() => /people\.csv · 1 rows/.test(document.querySelector('iframe[title="Customer Survey"]').contentDocument.getElementById('directoryInfo').textContent));
    assert.ok(await sv.locator('#review').isHidden(), 'an accepted directory replaces the old one and clears the review');
    assert.deepEqual(rerr, []);
    await rctx.close();
  }
  ok('Survey: a rejected file (wrong type, locked .xlsx) keeps the loaded file, review and confirmations; a good drop replaces it');

  // ---------- 10. Phones: Email and Survey fit the screen (2026-12-14 bug check) ----------
  {
    const pctx = await browser.newContext({ viewport: { width: 400, height: 820 } });
    await pctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    const pp = await pctx.newPage();
    for (const route of ['survey', 'email']) {
      await pp.goto(site + '#/' + route);
      await pp.locator('iframe.tool-frame-ready').first().waitFor({ timeout: 10000 });
      const m = await pp.evaluate(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.offsetParent); const r = f.getBoundingClientRect(); return { page: document.documentElement.scrollWidth, frameDoc: f.contentDocument.documentElement.scrollWidth, top: r.top, bottom: r.bottom, bar: document.querySelector('.tool-bar').getBoundingClientRect().height, vh: innerHeight }; });
      assert.equal(m.page, 400, `${route}: no sideways scroll on a phone (${JSON.stringify(m)})`);
      assert.ok(m.frameDoc <= 400, `${route}: page inside the frame fits (${m.frameDoc})`);
      assert.equal(m.top, m.bar, `${route}: frame starts under the tool bar`);
      assert.equal(m.bottom, m.vh, `${route}: frame fills the rest of the screen`);
      assert.deepEqual(await pp.locator('.tool-tab').allInnerTexts(), ['WhatsApp', 'Email', 'Survey'], 'short tab labels');
    }
    await pctx.close();
  }
  ok('phones: Email and Survey sections fit 400px with a two-row tool bar and short tab labels');

  // ---------- 11. "Leave this page?" only while a file is loaded (owner, 2026-12-15) ----------
  {
    const lctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await lctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    // Closing with runBeforeUnload asks the page; returns true if it asked (and stays open after Cancel).
    const asksOnClose = async (lp) => {
      let asked = false;
      const onDialog = (d) => { if (d.type() === 'beforeunload') { asked = true; d.dismiss().catch(() => {}); } else d.accept().catch(() => {}); };
      lp.on('dialog', onDialog);
      await lp.close({ runBeforeUnload: true });
      await new Promise((done) => setTimeout(done, 500));
      lp.off('dialog', onDialog);
      return asked && !lp.isClosed();
    };
    const open = async (route) => { const lp = await lctx.newPage(); lp.on('dialog', (d) => { if (d.type() !== 'beforeunload') d.accept().catch(() => {}); }); await lp.goto(site + '#/' + route); return lp; };
    // Nothing loaded: clicking around (tabs, theme) never asks.
    let lp = await open('survey');
    await lp.frameLocator('iframe[title="Customer Survey"]').locator('#ticketSample').waitFor();
    await lp.locator('.tool-tab', { hasText: 'Email Reports' }).click();
    await lp.locator('.theme-toggle').click();
    assert.equal(await asksOnClose(lp), false, 'no question when nothing is loaded');
    // Survey file loaded.
    lp = await open('survey');
    const sv = lp.frameLocator('iframe[title="Customer Survey"]');
    await sv.locator('#ticketSample').click();
    await sv.locator('#ticketInfo').filter({ hasText: /rows/ }).waitFor();
    assert.equal(await asksOnClose(lp), true, 'Survey: asks before closing with a loaded file');
    assert.match(await sv.locator('#ticketInfo').innerText(), /rows/, 'Survey: Cancel keeps the loaded file');
    await sv.locator('#clear').click();
    assert.equal(await asksOnClose(lp), false, 'Survey: no question after Clear all data');
    // Email file loaded.
    lp = await open('email');
    const em = lp.frameLocator('iframe[title="Email Reports"]');
    await em.locator('#demoBtn').waitFor();
    if (await em.locator('#modal').isVisible()) await em.locator('#modalClose').click();
    await em.locator('#demoBtn').click();
    await em.locator('#result').waitFor({ state: 'visible' });
    assert.equal(await asksOnClose(lp), true, 'Email: asks before closing with a loaded file');
    assert.ok(await em.locator('#result').isVisible(), 'Email: Cancel keeps the report');
    await lp.close();
    // WhatsApp workbook loaded.
    lp = await open('whatsapp');
    await lp.locator('.tool-pane-native input[type="file"]').setInputFiles({ name: fx.fileName, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fx.bytes });
    // No saved setup here, so a workbook that has been read opens Column Mapping.
    await lp.locator('.tool-pane-native h2', { hasText: 'Column Mapping' }).waitFor({ state: 'visible', timeout: 20000 });
    assert.equal(await asksOnClose(lp), true, 'WhatsApp: asks before closing with a loaded workbook');
    await lp.close();
    await lctx.close();
  }
  ok('"Leave this page?" appears only while a file is loaded in any section; Cancel keeps the work; Clear all data removes the question');

  // ---------- 12. One BMC export for all three tabs (owner, 2026-12-15) ----------
  {
    // A FICTIONAL export shaped like the BMC one: its column names, data on the 4th sheet, real Excel dates.
    const uctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const outside = [];
    await uctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => { outside.push(route.request().url()); return route.abort(); });
    const up = await uctx.newPage();
    const uerr = [];
    up.on('pageerror', (e) => uerr.push(e.message));
    up.on('dialog', (d) => d.accept().catch(() => {}));
    await up.goto(site + '#/survey'); // Email and WhatsApp are not opened yet: they must load it in the background
    await up.frameLocator('iframe[title="Customer Survey"]').locator('#ticketSample').waitFor();
    assert.match(await up.locator('.shared-file-status').innerText(), /Once for all three tabs/);
    // Settled = the bar shows this file and no tab is still reading it.
    const settled = (name) => up.waitForFunction((n) => document.querySelector('.shared-file-name')?.textContent === n && document.querySelectorAll('.tool-tab-badge').length === 3 && !document.querySelector('.tool-tab-badge-busy'), name, { timeout: 30000 });
    const badges = () => up.locator('.tool-tab-badge').evaluateAll((list) => list.map((b) => b.textContent));
    const sv = up.frameLocator('iframe[title="Customer Survey"]');
    const em = up.frameLocator('iframe[title="Email Reports"]');
    // setFiles is awaited: the tool bar marks every tab busy in the same event, so a re-chosen file
    // with the same name cannot look settled on the old badges.
    const choose = async (file) => { const fc = up.waitForEvent('filechooser'); await up.locator('.shared-file-button').click(); await (await fc).setFiles(file); await settled(file.name); };
    await choose(exportFile('Fictional_Export_A.xlsx', 24));
    assert.deepEqual(await badges(), ['✓', '✓', '✓'], 'all three tabs loaded the shared file');
    assert.match(await up.locator('.shared-file-status').innerText(), /^Loaded in all three tabs/);
    assert.match(await sv.locator('#ticketInfo').innerText(), /^Fictional_Export_A\.xlsx · 24 rows/);
    assert.match(await em.locator('#importInfo').innerText(), /Fictional_Export_A\.xlsx · 24 rows/);
    await up.locator('.tool-tab', { hasText: 'WhatsApp Report' }).click();
    assert.match(await up.locator('.status-strip, header').first().innerText(), /Fictional_Export_A\.xlsx/);
    assert.doesNotMatch(await up.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage)), /INC0009|Fictional ticket|Alex Example/, 'no ticket data in the browser storage');
    // A new file replaces the old one everywhere.
    await choose(exportFile('Fictional_Export_B.xlsx', 30));
    assert.deepEqual(await badges(), ['✓', '✓', '✓']);
    assert.match(await sv.locator('#ticketInfo').innerText(), /^Fictional_Export_B\.xlsx · 30 rows/);
    assert.match(await em.locator('#importInfo').innerText(), /Fictional_Export_B\.xlsx · 30 rows/);
    // The same file again (a re-downloaded export keeps its name): every tab reports back again.
    await choose(exportFile('Fictional_Export_B.xlsx', 30));
    assert.deepEqual(await badges(), ['✓', '✓', '✓'], 'loading the same file again settles in every tab');
    // A different file loaded in one tab's own upload is flagged on that tab.
    await up.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
    await sv.locator('#ticketSample').click();
    await up.waitForFunction(() => document.querySelectorAll('.tool-tab-badge-warn').length === 1);
    assert.deepEqual(await badges(), ['✓', '✓', '!']);
    assert.match(await up.locator('.tool-tab-badge-warn').getAttribute('title'), /This tab now uses .+, not Fictional_Export_B\.xlsx/);
    assert.match(await up.locator('.shared-file-status').innerText(), /^Check Survey:/);
    // A file no tab can read is reported, not hidden.
    await choose({ name: 'not-an-export.csv', mimeType: 'text/csv', buffer: Buffer.from('just one column\nx\n') });
    assert.ok((await badges()).includes('!'), 'an unreadable file is flagged');
    assert.deepEqual(outside, [], 'no outside requests');
    assert.deepEqual(uerr, []);
    await uctx.close();
  }
  ok('one BMC export for all three tabs: loaded in the background, replaced by a new file, a tab with another file flagged, an unreadable file reported');

  // ---------- 13. Email: Open in Outlook + paste report, no script (owner, 2026-12-15) ----------
  {
    const octx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await octx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    await octx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    await octx.addInitScript(() => {
      if (window === window.top) localStorage.setItem('bmc-daily-email-report:settings:v1', JSON.stringify({ emailVariant: 'A', reportContent: 'daily', signatures: [], to: 'team@example.com', cc: 'lead@example.com', client: 'classic' }));
      // Capture the mailto launch instead of opening a mail app.
      window.__mailto = [];
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.__mailto.push(this.href); else click.call(this); };
    });
    const op = await octx.newPage();
    op.on('dialog', (d) => d.accept().catch(() => {}));
    await op.goto(site + '#/email');
    const em = op.frameLocator('iframe[title="Email Reports"]');
    await em.locator('#demoBtn').waitFor();
    if (await em.locator('#modal').isVisible()) await em.locator('#modalClose').click();
    await em.locator('#demoBtn').click();
    await em.locator('#result').waitFor({ state: 'visible' });
    assert.ok(await em.locator('#openOutlook').isVisible(), 'Open in Outlook shown for Classic Outlook');
    const classicNote = await em.locator('#clientNote').innerText();
    assert.match(classicNote, /press Ctrl\+V/);
    assert.match(classicNote, /attach the downloaded Excel details yourself/);
    assert.doesNotMatch(classicNote, /PowerShell|\.ps1|script/i, 'no script mentioned (the .ps1 helper was removed on 2026-12-17)');
    assert.match(await clickExport((s) => em.locator(s), '#openOutlook'), /To: team@example\.com/, 'asks first, and names the recipients');
    const frame = op.frames().find((f) => f.url().includes('/daily-email/'));
    await frame.waitForFunction(() => window.__mailto.length === 1);
    const mailto = await frame.evaluate(() => window.__mailto[0]);
    const q = new URLSearchParams(mailto.slice(mailto.indexOf('?') + 1));
    assert.match(mailto, /^mailto:team%40example\.com\?/);
    assert.equal(q.get('cc'), 'lead@example.com');
    assert.equal(q.get('subject'), await em.locator('#previewSubject').textContent(), 'subject matches the preview');
    await frame.waitForFunction(() => /press Ctrl\+V/.test(document.getElementById('toast').textContent));
    const clip = await frame.evaluate(async () => { const items = await navigator.clipboard.read(); return Promise.all(items[0].types.map(async (t) => [t, await (await items[0].getType(t)).text()])); });
    const html = Object.fromEntries(clip)['text/html'] || '';
    assert.ok(html.length > 5000 && html.includes('width="800"'), 'the formatted report is on the clipboard');
    // Same clipboard content as the existing "Copy formatted email" button.
    await clickExport((s) => em.locator(s), '#copyHtml');
    await op.waitForTimeout(300);
    const copied = await frame.evaluate(async () => { const items = await navigator.clipboard.read(); return (await items[0].getType('text/html')).text(); });
    assert.equal(html, copied, 'identical to Copy formatted email');
    // The other reports have their own subject.
    await em.locator('#reportContent').selectOption('monthly');
    await clickExport((s) => em.locator(s), '#openOutlook');
    await frame.waitForFunction(() => window.__mailto.length === 2);
    assert.equal(new URLSearchParams((await frame.evaluate(() => window.__mailto[1])).split('?')[1]).get('subject'), await em.locator('#previewSubject').textContent(), 'the monthly report opens with its own subject');
    // Gmail hides it (no Outlook involved).
    await em.locator('#clientChoice').selectOption('gmail');
    assert.ok(await em.locator('#openOutlook').isHidden());
    await octx.close();
  }
  ok('Email: Open in Outlook + paste report copies the formatted report and opens a new message with To, Cc and the preview subject (no script)');

  // ---------- 14. Codex bug check findings (2026-12-15): CX-2, CX-4, CX-5, CX-6, CX-9, CX-11, CX-12 ----------
  {
    const cctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await cctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    await cctx.addInitScript(() => {
      // Files whose name starts with "slow" take 1.5 s to read (CX-6); mailto launches are captured (CX-2).
      for (const method of ['arrayBuffer', 'text']) {
        const original = Blob.prototype[method];
        Blob.prototype[method] = function () { const p = original.call(this); if (!String(this.name || '').startsWith('slow')) return p; window.top.__slowReads = (window.top.__slowReads || 0) + 1; return p.then((v) => new Promise((done) => setTimeout(() => { window.top.__slowReads -= 1; done(v); }, 1500))); };
      }
      window.__mailto = [];
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.__mailto.push(this.href); else click.call(this); };
      // Codex round 3: Gmail tabs are captured (CX-14); a file containing "slowsig" takes 1.5 s to fingerprint (CX-20).
      window.__opened = [];
      window.open = function (url) { window.__opened.push(String(url)); return null; };
      const digest = crypto.subtle.digest.bind(crypto.subtle);
      crypto.subtle.digest = function (algorithm, data) { const p = digest(algorithm, data); const text = new TextDecoder('latin1').decode(new Uint8Array(data.buffer || data, data.byteOffset || 0, Math.min(data.byteLength, 4096))); if (!text.includes('slowsig')) return p; window.top.__slowSigs = (window.top.__slowSigs || 0) + 1; return p.then((v) => new Promise((done) => setTimeout(() => { window.top.__slowSigs -= 1; done(v); }, 1500))); };
      // CX-17: the fictional demo download can be made slow.
      const realFetch = window.fetch;
      window.fetch = function (url, ...rest) { const p = realFetch.call(this, url, ...rest); return window.__slowDemo && String(url).includes('fictional-tickets.csv') ? p.then((r) => new Promise((done) => setTimeout(() => done(r), 1500))) : p; };
    });
    const cp = await cctx.newPage();
    const cerr = [];
    cp.on('pageerror', (e) => cerr.push(e.message));
    cp.on('dialog', (d) => d.accept().catch(() => {}));
    await cp.goto(site + '#/survey');
    const sv = cp.frameLocator('iframe[title="Customer Survey"]');
    const em = cp.frameLocator('iframe[title="Email Reports"]');
    await sv.locator('#ticketSample').waitFor();
    const badges = () => cp.locator('.tool-tab-badge').evaluateAll((list) => list.map((b) => b.textContent));
    const settle = (name) => cp.waitForFunction((n) => document.querySelector('.shared-file-name')?.textContent === n && document.querySelectorAll('.tool-tab-badge').length === 3 && !document.querySelector('.tool-tab-badge-busy'), name, { timeout: 30000 });
    const pick = async (file) => { const fc = cp.waitForEvent('filechooser'); await cp.locator('.shared-file-button').click(); await (await fc).setFiles(file); };
    const csv = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

    // CX-9: an unrelated file is not "loaded" anywhere.
    await pick(csv('colours.csv', 'Colour,Size\nBlue,Large\n'));
    await settle('colours.csv');
    assert.deepEqual(await badges(), ['!', '!', '!'], 'CX-9: an unrelated CSV is flagged in every tab');
    assert.match(await cp.locator('.tool-tab-badge').first().getAttribute('title'), /choose the required columns/);

    // CX-11: a file whose name starts with "Reading " still settles.
    await pick(exportFile('Reading December.xlsx', 12));
    await settle('Reading December.xlsx');
    assert.deepEqual(await badges(), ['✓', '✓', '✓'], 'CX-11');

    // CX-6: a slow, older read never overwrites the newer file.
    await pick(exportFile('slow.xlsx', 15));
    await pick(exportFile('quick.xlsx', 9));
    await settle('quick.xlsx');
    // Until the slow reads have finished everywhere; Email reads the file twice, one after the other.
    await cp.waitForFunction(() => { window.__quietSince = window.__slowReads ? 0 : window.__quietSince || performance.now(); return window.__quietSince && performance.now() - window.__quietSince > 500; });
    assert.deepEqual(await badges(), ['✓', '✓', '✓'], 'CX-6: every tab keeps the newest file');
    assert.match(await em.locator('#importInfo').innerText(), /quick\.xlsx · 9 rows/, 'CX-6: Email keeps quick.xlsx');
    assert.match(await sv.locator('#ticketInfo').innerText(), /^quick\.xlsx · 9 rows/);
    assert.match(await cp.locator('.tool-tab-badge').first().getAttribute('title'), /quick\.xlsx · 9 rows/, 'CX-6: WhatsApp keeps quick.xlsx');

    // CX-5: a different file with the same name inside one tab is flagged.
    await cp.locator('.tool-tab', { hasText: 'Email Reports' }).click();
    await cp.waitForTimeout(400);
    if (await em.locator('#modal').isVisible()) await em.locator('#modalClose').click();
    await em.locator('#fileInput').setInputFiles(exportFile('quick.xlsx', 4));
    await cp.waitForFunction(() => document.querySelectorAll('.tool-tab-badge-warn').length === 1);
    assert.deepEqual(await badges(), ['✓', '!', '✓'], 'CX-5');
    assert.match(await cp.locator('.tool-tab-badge-warn').getAttribute('title'), /different file also named quick\.xlsx/);

    // CX-4: a broken replacement keeps the last good report and says so, even after a scope change.
    await em.locator('#fileInput').setInputFiles({ name: 'bad.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3]) });
    await em.locator('#fileWarning').filter({ hasText: 'Could not read bad.xlsx' }).waitFor();
    assert.match(await em.locator('#fileWarning').innerText(), /The report below still uses quick\.xlsx\./);
    await em.locator('#eventFilter').selectOption('include');
    assert.match(await em.locator('#fileWarning').innerText(), /Could not read bad\.xlsx[\s\S]*still uses quick\.xlsx/, 'CX-4: the warning stays after a scope change');
    assert.ok(await em.locator('#result').isVisible());

    // CX-2: a pending Gmail/Outlook confirmation is cancelled when the tickets change.
    await cp.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
    await pick(exportFile('survey.xlsx', 9));
    await settle('survey.xlsx');
    await sv.locator('#directorySample').click();
    await sv.locator('#editDraft').click();
    await sv.locator('#draftLink').fill('https://forms.example.com/r/x');
    await sv.locator('#draftDone').click();
    for (const g of await sv.locator('[data-group]').all()) if (!(await g.isChecked())) await g.check();
    await sv.locator('#match').click();
    await sv.locator('#review').waitFor();
    await sv.locator('#confirmUnique:not([disabled])').click();
    await sv.locator('#openOutlook').click();
    assert.ok(await sv.locator('#sendDialog').evaluate((d) => d.open));
    await pick(exportFile('newer.xlsx', 6));
    await settle('newer.xlsx');
    assert.ok(await sv.locator('#sendDialog').evaluate((d) => !d.open), 'CX-2: the old confirmation is closed');
    const frame = cp.frames().find((f) => f.url().includes('/customer-survey/'));
    assert.deepEqual(await frame.evaluate(() => window.__mailto), [], 'CX-2: nothing was opened for the old recipients');

    // CX-14: a replacement the Survey rejects (old Windows encoding) still cancels the open confirmation.
    for (const g of await sv.locator('[data-group]').all()) if (!(await g.isChecked())) await g.check();
    await sv.locator('#match').click();
    await sv.locator('#review').waitFor();
    await sv.locator('#confirmUnique:not([disabled])').click();
    await sv.locator('#openOutlook').click();
    assert.ok(await sv.locator('#sendDialog').evaluate((d) => d.open));
    const latin = 'Ticket ID,Customer Name,Status,Resolved Date,Assigned Group,Submit Date,Assigned Engineer,Description\nINC900000077,Jamie Example,Resolved,2026-12-01 10:00,NCC_EUC,2026-12-01 09:00,Eng One,Example café\n';
    await pick({ name: 'cafe.csv', mimeType: 'text/csv', buffer: Buffer.from(latin, 'latin1') });
    await settle('cafe.csv');
    assert.ok(await sv.locator('#sendDialog').evaluate((d) => !d.open), 'CX-14: the confirmation is cancelled when a replacement starts');
    assert.deepEqual(await frame.evaluate(() => window.__mailto), [], 'CX-14: nothing opened');
    assert.match(await sv.locator('#ticketInfo').innerText(), /cafe\.csv — .*Still using newer\.xlsx/, 'the Survey rejected the encoding');
    // CX-16: retrying with Windows-1252 loads the same file, so the badge turns ✓.
    await sv.locator('#ticketSettings').evaluate((d) => { d.open = true; });
    await sv.locator('#ticketEncoding').selectOption('windows-1252');
    await cp.waitForFunction(() => document.querySelectorAll('.tool-tab-badge')[2]?.textContent === '✓', null, { timeout: 10000 });
    assert.match(await sv.locator('#ticketInfo').innerText(), /^cafe\.csv · 1 rows/);

    // CX-18: the Survey badge says which column is missing.
    await sv.locator('#ticket-name').selectOption('');
    await cp.waitForFunction(() => /choose 1 required column/.test(document.querySelectorAll('.tool-tab-badge')[2]?.title || ''));

    // CX-15: same name, size and modified time, different contents: flagged.
    const stamp = Date.UTC(2026, 11, 1);
    const sameA = 'Ticket ID,Customer Name,Status,Resolved Date,Assigned Group,Submit Date,Assigned Engineer,Description\nINC-0,Alex Example,Resolved,2026-12-01 10:00,NCC_EUC,2026-12-01 09:00,Eng One,Example\n';
    const sameB = sameA.replace('INC-0', 'INC-9');
    await cp.evaluate(({ text, stamp }) => { const dt = new DataTransfer(); dt.items.add(new File([text], 'same.csv', { type: 'text/csv', lastModified: stamp })); const zone = document.querySelector('.shared-file'); zone.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); zone.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, { text: sameA, stamp });
    await settle('same.csv');
    const emailFrame = cp.frames().find((f) => f.url().includes('/daily-email/'));
    await emailFrame.evaluate(({ text, stamp }) => window.bmcLoadTicketFile(new File([text], 'same.csv', { type: 'text/csv', lastModified: stamp })), { text: sameB, stamp });
    await cp.waitForFunction(() => /different file also named same\.csv/.test(document.querySelectorAll('.tool-tab-badge')[1]?.title || ''), null, { timeout: 10000 });

    // CX-17: a slow demo download never replaces a newer file in Email.
    await cp.locator('.tool-tab', { hasText: 'Email Reports' }).click();
    await emailFrame.evaluate(() => { window.__slowDemo = true; });
    await em.locator('#demoBtn').click();
    await pick(exportFile('fresh.xlsx', 7));
    await settle('fresh.xlsx');
    await cp.waitForTimeout(2200);
    assert.match(await em.locator('#importInfo').innerText(), /fresh\.xlsx · 7 rows/, 'CX-17: Email keeps the newer file');

    // CX-14 (round 3): while a replacement is read, the old recipients cannot be sent or copied.
    await cp.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
    await sv.locator('#ticketSettings').evaluate((d) => { d.open = true; });
    await sv.locator('#ticketEncoding').selectOption('auto'); // CX-16 above left it on Windows-1252
    for (const g of await sv.locator('[data-group]').all()) if (!(await g.isChecked())) await g.check();
    await sv.locator('#match').click();
    await sv.locator('#review').waitFor();
    await sv.locator('#confirmUnique:not([disabled])').click();
    await sv.locator('#editDraft').click();
    await sv.locator('#draftTo').fill('');
    await sv.locator('#draftDone').click();
    const delivery = ['downloadEml', 'openOutlook', 'openGmail', 'copyBcc'];
    const disabled = () => sv.locator('#draft .actions button').evaluateAll((list, ids) => ids.map((id) => list.find((b) => b.id === id).disabled), delivery);
    assert.deepEqual(await disabled(), delivery.map(() => false));
    const surveyFrame = cp.frames().find((f) => f.url().includes('/customer-survey/'));
    let downloads = 0;
    const onDownload = () => downloads++;
    cp.on('download', onDownload);
    for (const [name, text, accepted] of [
      ['slow-rejected.csv', Buffer.from('Ticket ID,Customer Name\nINC-1,Jamie Exampl\xe9\n', 'latin1'), false],
      ['slow-replacement.csv', Buffer.from('Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\nINC-R-1,Jamie Example,Resolved,2026-12-01 10:00,NCC_EUC\n'), true],
    ]) {
      await sv.locator('#ticketFile').setInputFiles({ name, mimeType: 'text/csv', buffer: text });
      await sv.locator('#ticketInfo').filter({ hasText: 'Reading ' + name }).waitFor();
      assert.deepEqual(await disabled(), delivery.map(() => true), 'CX-14: every delivery button is off while ' + name + ' is read');
      assert.match(await sv.locator('#draftStatus').innerText(), /A new file is loading/);
      // Even a button switched back on by hand refuses.
      for (const id of delivery) await sv.locator('#' + id).evaluate((b) => { b.disabled = false; b.click(); });
      assert.ok(await sv.locator('#sendDialog').evaluate((d) => !d.open), 'CX-14: no confirmation opened');
      assert.match(await sv.locator('#draftStatus').innerText(), /A new file is loading/);
      await cp.waitForFunction((n) => !document.querySelector('iframe[title="Customer Survey"]').contentDocument.getElementById('ticketInfo').textContent.startsWith('Reading ' + n), name, { timeout: 10000 });
      assert.deepEqual(await disabled(), delivery.map(() => false), 'the buttons come back after ' + name);
      if (!accepted) {
        assert.match(await sv.locator('#ticketInfo').innerText(), /slow-rejected\.csv — .*Still using fresh\.xlsx/);
        assert.ok(await sv.locator('#preview').isVisible(), 'a rejected file keeps the reviewed recipients');
        assert.doesNotMatch(await sv.locator('#draftStatus').innerText(), /send buttons come back/);
      } else assert.ok(await sv.locator('#preview').isHidden(), 'an accepted file replaces the old recipients');
    }
    cp.off('download', onDownload);
    assert.equal(downloads, 0, 'CX-14: no draft file was downloaded');
    assert.deepEqual(await surveyFrame.evaluate(() => [window.__opened, window.__mailto]), [[], []], 'CX-14: no Gmail tab or Outlook message opened');

    // CX-20: a file chosen while an older one is still being read stays, whether that one can be read or not, and the
    // encoding retry uses the newer file.
    const survey = (row, encoding) => ({ mimeType: 'text/csv', buffer: Buffer.from(`Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\n${row}\n`, encoding) });
    for (const [name, older] of [['older-valid.csv', survey('INC-O-1,Alex Example,Resolved,2026-12-01 10:00,NCC_EUC slowsig')], ['older-1252.csv', survey('INC-O-1,Alex Example,Resolved,2026-12-01 10:00,NCC_EUC slowsig caf\xe9', 'latin1')]]) {
      await sv.locator('#ticketFile').setInputFiles({ name, ...older });
      await cp.waitForFunction(() => window.__slowSigs === 1); // the older file is in the middle of its fingerprint
      await sv.locator('#ticketFile').setInputFiles({ name: 'newer-utf8.csv', ...survey('INC-N-1,Jamie Example,Resolved,2026-12-01 10:00,NCC_EUC') });
      await cp.waitForFunction(() => window.__slowSigs === 0);
      await cp.waitForTimeout(500); // whatever the older file still does
      assert.match(await sv.locator('#ticketInfo').innerText(), /^newer-utf8\.csv · 1 rows/, `CX-20: ${name} does not come back`);
      await sv.locator('#ticketSettings').evaluate((d) => { d.open = true; });
      await sv.locator('#ticketEncoding').selectOption('windows-1252');
      await cp.waitForTimeout(300);
      assert.match(await sv.locator('#ticketInfo').innerText(), /^newer-utf8\.csv · 1 rows/, `CX-20: the encoding retry uses the newer file, not ${name}`);
      await sv.locator('#ticketEncoding').selectOption('auto');
    }
    // The same in Email, which reads a file twice: for its rows, then for its fingerprint.
    const daily = (row) => ({ mimeType: 'text/csv', buffer: Buffer.from(`Ticket ID,Submit Date,Status,Resolved Date,Description\n${row}\n`) });
    await em.locator('#fileInput').setInputFiles({ name: 'older-email.csv', ...daily('INC900000001,2026-12-01,Pending,,slowsig') });
    await cp.waitForFunction(() => window.__slowSigs === 1);
    await em.locator('#fileInput').setInputFiles({ name: 'newer-email.csv', ...daily('INC900000002,2026-12-01,Pending,,Fictional') });
    await cp.waitForFunction(() => window.__slowSigs === 0);
    await cp.waitForTimeout(500);
    assert.match(await em.locator('#importInfo').innerText(), /^Source: newer-email\.csv · 1 rows/, 'Email keeps the newer file');
    assert.deepEqual(cerr, []);
    await cctx.close();

    // CX-12: an unreadable workbook is not "loaded data": no leave-page question.
    const lctx = await browser.newContext();
    await lctx.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    const lp = await lctx.newPage();
    let asked = false;
    lp.on('dialog', (d) => { if (d.type() === 'beforeunload') { asked = true; d.dismiss().catch(() => {}); } else d.accept().catch(() => {}); });
    await lp.goto(site + '#/survey');
    await lp.frameLocator('iframe[title="Customer Survey"]').locator('#ticketSample').waitFor();
    const empty = req('xlsx');
    const emptyBook = empty.utils.book_new();
    empty.utils.book_append_sheet(emptyBook, empty.utils.aoa_to_sheet([[]]), 'Sheet1');
    const fc = lp.waitForEvent('filechooser');
    await lp.locator('.shared-file-button').click();
    (await fc).setFiles({ name: 'empty.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: empty.write(emptyBook, { type: 'buffer', bookType: 'xlsx' }) });
    await lp.waitForFunction(() => document.querySelectorAll('.tool-tab-badge').length === 3 && !document.querySelector('.tool-tab-badge-busy'), null, { timeout: 30000 });
    await lp.close({ runBeforeUnload: true });
    await new Promise((done) => setTimeout(done, 500));
    assert.equal(asked, false, 'CX-12: no leave-page question for an unreadable workbook');
    await lctx.close();
  }
  ok('Codex findings: unrelated file flagged (CX-9), "Reading …" name settles (CX-11), newest file wins (CX-6, CX-17), same-name different file flagged (CX-5, CX-15), broken Email upload keeps and names the last good file (CX-4), Survey confirmation cancelled by new or rejected data (CX-2, CX-14), no Survey delivery while a replacement is read (CX-14), encoding retry turns ✓ (CX-16) and stays with the newest file (CX-20), missing column named (CX-18), unreadable workbook asks nothing on leave (CX-12)');
} finally {
  await browser.close();
  server.close();
}
console.log(`PASS: ${checks.length} unified-app checks\n- ` + checks.join('\n- '));
