// Browser check (independent review of 2026-12-24, batch 9): the bar and the frame around the three tools.
// A section that does not arrive says so in time and can be tried again without losing work in the others, and
// the reason for a "!" can be read on every screen.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-shell.mjs
// Fictional data only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { inParallel, openSite } from './lib/site.mjs';

const XLSX = createRequire(import.meta.url)('xlsx');
const NOW = '2026-12-22T10:00:00+08:00';
const HEAD = ['Ticket ID', 'Submit Date', 'Resolved Date', 'Status', 'Assigned Engineer', 'Description', 'Assigned Group', 'Customer Name'];
const tickets = (count) => Array.from({ length: count }, (_, i) => [`INC9000000${String(i + 1).padStart(2, '0')}`, '2026-12-22', '', 'Assigned', 'Alex Example', 'Fictional ticket', 'NCC_EUC', 'Jamie Example']);
const xlsx = (sheets) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([HEAD, ...rows]), name);
  return Buffer.from(XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
};
const STORAGE = {
  'bmc-report:config:v2': { teams: { EUC: ['Alex Example'], System: [], Network: [] }, statuses: null, categories: null },
  'bmc-report:column-mapping:v2': { ticketId: 'Ticket ID', assignedTo: 'Assigned Engineer', status: 'Status', ticketType: '', summary: 'Description', createdDate: 'Submit Date', closedDate: 'Resolved Date', supportGroup: 'Assigned Group', contract: '' },
};
const site = await openSite();
let checks = 0;
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const share = (page, name, buffer) => page.locator('.shared-file input[type="file"]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
const settled = (page, marks) => page.waitForFunction((want) => [...document.querySelectorAll('.tool-tab-badge')].map((b) => b.textContent).join('') === want, marks);
const tab = (page, label) => page.locator('.tool-tab', { hasText: label }).click();
const pane = (page, label) => page.locator(`.tool-pane[aria-label="${label}"]`);
const reason = (page) => page.locator('.shared-file-status').innerText();

const jobs = [];
/** clock: the page's clock starts at NOW and can be moved or stopped by the test. */
const job = (name, { clock = false, ...options }, action) => jobs.push([name, async () => {
  const profile = await site.profile({ storage: STORAGE, viewport: { width: 1500, height: 1000 }, ...options });
  if (clock) await profile.context.clock.install({ time: new Date(NOW) });
  await action({ profile, open: (section) => profile.open(section, 'app', clock ? {} : { now: NOW }) });
  await profile.close();
}]);

job('WhatsApp never arrives', { clock: true }, async ({ profile, open }) => {
  let release;
  const held = new Promise((go) => { release = go; });
  await profile.context.route('**/assets/App-*.js', async (route) => { await held; await route.continue(); });
  const { page } = await open('whatsapp');
  match(await pane(page, 'WhatsApp Report').innerText(), /Loading WhatsApp Report/, 'at first it is loading');
  await page.clock.fastForward(21_000);
  match(await pane(page, 'WhatsApp Report').innerText(), /WhatsApp Report is taking too long to load/, 'after 20 seconds the section says so');
  same(await pane(page, 'WhatsApp Report').getByRole('button').allInnerTexts(), ['Try again', 'Reload page'], 'and what can be done');
  await pane(page, 'WhatsApp Report').getByRole('button', { name: 'Try again' }).click();
  match(await pane(page, 'WhatsApp Report').innerText(), /Loading WhatsApp Report/, 'Try again waits again');
  release();
  await page.locator('.app-sidebar').waitFor();
  same(await page.locator('.tool-error').count(), 0, 'then the report is there');
});

job('WhatsApp fails and is tried again', {}, async ({ profile, open }) => {
  let broken = true;
  await profile.context.route('**/assets/App-*.js', (route) => (broken ? route.abort() : route.continue()));
  const { page, L, errors } = await open('survey');
  await L('#ticketSample').click(); await L('#directorySample').click();
  await L('[data-group="NCC_EUC"]').check(); await L('#match').click();
  await L('#reviewRows [data-action="confirm"]').first().click();
  const confirmed = await L('#confirmed').innerText();
  await tab(page, 'WhatsApp Report');
  await page.locator('.tool-error').waitFor();
  match(await page.locator('.tool-error').innerText(), /Reloading the page .* the files and decisions in every section are then gone/, 'the text says what a reload costs');
  broken = false;
  const failed = []; page.on('requestfailed', (r) => failed.push(`${r.url().split('/').pop()} ${r.failure()?.errorText}`));
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator('.app-sidebar').waitFor().catch(async (error) => { throw new Error(`${error.message}\nThe page shows: ${(await pane(page, 'WhatsApp Report').innerText()).replace(/\n+/g, ' | ')}\nFailed requests: ${failed.join(', ') || 'none'}; page errors: ${errors.join(', ') || 'none'}`); });
  await tab(page, 'Customer Survey');
  same(await L('#confirmed').innerText(), confirmed, 'WhatsApp works again and the Survey kept its decision');
});

job('the time limit counts from the first visit', { clock: true }, async ({ profile, open }) => {
  await profile.context.route('**/daily-email/lib/mail.mjs', () => {}); // never answered
  const page = await profile.context.newPage();
  await page.goto(site.origin + site.base + '#/email');
  await page.locator('iframe[title="Email Reports"]').waitFor({ state: 'attached' });
  await page.clock.fastForward(15_000);
  await tab(page, 'Customer Survey');
  await page.clock.fastForward(6_000);
  await tab(page, 'Email Reports');
  match(await pane(page, 'Email Reports').innerText(), /Email Reports is taking too long to load/, 'opening another tab does not start the 20 seconds again');
  void open;
});

for (const width of [390, 834, 1101, 1181, 1280, 1281, 1366, 1920]) job(`the reason for a "!" can be read at ${width} px`, { viewport: { width, height: 900 } }, async ({ open }) => {
  const { page } = await open('whatsapp');
  await share(page, 'AsiaPac All Tickets Report - Dynamic Preview.xlsx', xlsx({ Small: tickets(1), Tickets: tickets(20) }));
  await settled(page, '✓✓✓');
  match(await reason(page), /^Loaded in all three tabs · 22 Dec, 10:00/, 'a good file, with the day it was loaded');
  const survey = page.frameLocator('iframe[title="Customer Survey"]');
  await tab(page, width > 760 ? 'Customer Survey' : 'Survey');
  await survey.locator('#ticketSettings').evaluate((d) => { d.open = true; });
  await survey.locator('#ticketSheet').selectOption('Small');
  await settled(page, '✓✓!');
  match(await reason(page), /^Check Survey: 1 row read, 20 in another tab\. Check the worksheet\.$/, 'the reason');
  const fits = await page.evaluate(() => { const whole = (e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight; const bar = document.querySelector('.tool-bar'), box = document.querySelector('.shared-file-button').getBoundingClientRect(), edge = bar.getBoundingClientRect(); const oneLine = [...document.querySelectorAll('.tool-tab')].every((tab) => [...tab.querySelectorAll('span')].every((e) => e.offsetHeight < 30)); return { reason: whole(document.querySelector('.shared-file-status')), tabNames: oneLine, insideBar: box.top >= edge.top && box.bottom <= edge.bottom, sideways: document.documentElement.scrollWidth > innerWidth }; });
  same(fits, { reason: true, tabNames: true, insideBar: true, sideways: false }, 'nothing of it is cut off');
  // Every computer has other fonts. 10 per cent wider letters must fit too.
  same(await page.evaluate(() => { const reason = document.querySelector('.shared-file-status'); document.querySelector('.tool-bar').style.letterSpacing = '0.55px'; return reason.scrollHeight <= reason.clientHeight; }), true, 'nor with a wider font');
});

job('two uploads in the same moment', {}, async ({ open }) => {
  const { page } = await open('email'); // the clock stands still
  await share(page, 'first.xlsx', xlsx({ Tickets: tickets(3) })); await settled(page, '✓✓✓');
  await share(page, 'second.xlsx', xlsx({ Tickets: tickets(4) }));
  await page.waitForFunction(() => [...document.querySelectorAll('.tool-tab-badge')].every((b) => /^second\.xlsx · 4 rows/.test(b.title)));
  same(await page.locator('.shared-file-name').innerText(), 'second.xlsx', 'the newer one is in every tab');
});

job('every export has the same name', {}, async ({ open }) => {
  const { page } = await open('email'), name = 'All Tickets.xlsx', frame = (part) => page.frames().find((f) => f.url().includes(part));
  const marks = () => page.locator('.tool-tab-badge').allInnerTexts(), titles = () => page.locator('.tool-tab-badge').evaluateAll((list) => list.map((mark) => mark.title));
  await share(page, name, xlsx({ Tickets: tickets(3) })); await settled(page, '✓✓✓');
  // The next one is still being read: nothing may look finished yet.
  const parts = [page.mainFrame(), frame('/daily-email/'), frame('/customer-survey/')];
  for (const part of parts) await part.evaluate(() => { const read = Blob.prototype.arrayBuffer, waiting = []; let hold = true; Blob.prototype.arrayBuffer = function () { return hold ? new Promise((go) => waiting.push(go)).then(() => read.call(this)) : read.call(this); }; window.release = () => { hold = false; waiting.forEach((go) => go()); }; });
  await share(page, name, xlsx({ Tickets: tickets(5) }));
  same(await marks(), ['…', '…', '…'], 'a new file starts without a ✓');
  for (const part of parts) await part.evaluate(() => window.release());
  await page.waitForFunction(() => [...document.querySelectorAll('.tool-tab-badge')].every((mark) => /5 rows/.test(mark.title)));
  // A tab gets another file of that name by its own upload.
  const other = { name, mimeType: 'application/octet-stream', buffer: xlsx({ Tickets: tickets(4).concat(tickets(6).slice(5)) }) };
  await page.frameLocator('iframe[title="Email Reports"]').locator('#fileInput').setInputFiles(other);
  await page.frameLocator('iframe[title="Customer Survey"]').locator('#ticketFile').setInputFiles(other);
  await tab(page, 'WhatsApp Report'); await page.locator('.sidebar-nav').getByRole('button', { name: 'Upload Data' }).click();
  await page.locator('.tool-pane-native .app-content input[type="file"]').first().setInputFiles(other);
  await settled(page, '!!!');
  same(await titles(), Array(3).fill(`This tab now uses a different file also named ${name}.`), 'the content is compared, not only the name');
});

job('the first screen', {}, async ({ profile, open }) => {
  const files = [];
  profile.context.on('response', async (response) => { if (/\/assets\/.*\.js$/.test(response.url())) files.push(response.text()); });
  const excel = async () => (await Promise.all(files)).filter((text) => text.includes('SheetJS')).length;
  const { page } = await open('survey');
  same([files.length > 0, await excel()], [true, 0], 'does not load the Excel library, which only WhatsApp needs');
  await tab(page, 'WhatsApp Report'); await page.locator('.app-sidebar').waitFor();
  same(await excel(), 1, 'WhatsApp loads it');
});

job('the colour theme, two windows', {}, async ({ profile, open }) => {
  const saved = (page) => page.evaluate(() => localStorage.getItem('bmc-report:theme:v1'));
  const shown = (page) => page.evaluate(() => document.documentElement.dataset.theme);
  const first = await open('survey'), second = await open('survey'), alone = await profile.open('whatsapp', 'standalone', { now: NOW });
  same(await saved(first.page), null, 'opening a page saves nothing');
  await first.page.getByRole('button', { name: 'Switch to dark theme' }).click();
  same([await shown(first.page), await saved(first.page)], ['dark', 'dark'], 'a choice is shown and saved');
  await tab(second.page, 'WhatsApp Report'); await second.page.locator('.app-sidebar').waitFor();
  await alone.page.reload(); await alone.page.locator('.app-sidebar').waitFor();
  same([await saved(first.page), await shown(alone.page)], ['dark', 'dark'], 'another window that only opens a tab leaves it as it is');
  await alone.page.getByRole('button', { name: 'Switch to light theme' }).click();
  same([await shown(alone.page), await saved(alone.page)], ['light', 'light'], 'the WhatsApp page of its own saves its choice too');
});

for (const [screen, options] of [['a desktop'], ['a phone, dark', { viewport: { width: 390, height: 844 }, hasTouch: true }]]) job(`who started the tool, on ${screen}`, { clock: true, ...options }, async ({ profile, open }) => {
  const { page } = await open('whatsapp'), { clock } = profile.context, mark = page.locator('.tool-brand > .brand-mark'), card = page.locator('dialog.credits');
  share(page, 'fictional.xlsx', xlsx({ Tickets: tickets(3) })); await settled(page, '✓✓✓');
  if (options) await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  const state = () => page.evaluate(() => [document.querySelector('.unified-app').dataset.tool, document.querySelector('.shared-file-name').textContent, JSON.stringify([{ ...localStorage }, { ...sessionStorage }])]), before = await state(), requests = [];
  // From here on the page's clock stands still, so the speed of this computer does not matter.
  await clock.pauseAt(new Date(Date.parse(NOW) + 3_600_000)); page.on('request', (request) => requests.push(request.url()));
  for (let i = 0; i < 6; i += 1) { await mark.click(); await clock.runFor(900); }
  same(await card.isVisible(), false, 'slow clicks do nothing');
  await clock.runFor(5000); for (let i = 0; i < 4; i += 1) await mark.click();
  same(await card.isVisible(), false, 'nor do four quick ones');
  await mark.click(); same(await card.isVisible(), true, 'the fifth one opens the card');
  match(await card.innerText(), /^B\s+BMC Ticket Tools\s+Started by\s+[A-Z]+( [A-Z]+)+\s+9 September 2026\s+Close$/, 'with a name and the day of the first version');
  const box = await card.boundingBox(), size = page.viewportSize();
  same([box.x >= 0, box.y >= 0, box.x + box.width <= size.width, box.y + box.height <= size.height, await card.evaluate((d) => d.scrollWidth <= d.clientWidth)], Array(5).fill(true), 'it fits on the screen');
  await page.keyboard.press('Escape'); same(await card.isVisible(), false, 'Esc closes it');
  await mark.click(); same(await card.isVisible(), false, 'one more click does not open it again');
  for (let i = 0; i < 4; i += 1) await mark.click();
  await card.getByRole('button', { name: 'Close' }).click(); same(await card.isVisible(), false, 'so does Close');
  same([await state(), requests], [before, []], 'the tab, the file and everything saved are as before, and nothing was requested');
});

job('the live tool is not called a preview', {}, async ({ profile }) => {
  // "Report preview" and "Email preview" are parts of the tool; these words would be about the tool itself.
  const words = (page) => page.evaluate(() => {
    const copy = document.documentElement.cloneNode(true); copy.querySelectorAll('script, style').forEach((node) => node.remove());
    const hidden = [...document.querySelectorAll('*')].flatMap((node) => ['title', 'aria-label', 'placeholder', 'alt', ...(node.matches('meta') ? ['content'] : [])].map((name) => node.getAttribute(name) ?? ''));
    return [copy.textContent, ...hidden].join('\n').match(/unified preview|\bprototype\b|\bpilot\b|\bbeta\b|proof of concept|starter project|reference project|demo version/gi) ?? [];
  });
  for (const target of ['app', 'standalone']) for (const section of ['whatsapp', 'email', 'survey']) {
    const { page, L, F } = await profile.open(section, target, { now: NOW });
    await L({ whatsapp: '.app-sidebar', email: '#emailFrame', survey: '#ticketFile' }[section]).waitFor({ state: 'attached' });
    same([await words(page), await words(F())], [[], []], `${target}: ${section}`);
    if (target === 'app') same(/preview/i.test(await page.locator('.tool-bar').textContent()), false, `${section}: nor in the bar`);
  }
});

try { await inParallel(jobs, 4); } finally { await site.close(); }
console.log(`PASS: ${checks} checks of the bar and the frame around the tools`);
