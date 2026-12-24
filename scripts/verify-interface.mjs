// Browser check (audit batch 5): what the page shows matches what it exports and which file it uses.
// B27 deleted signature, B28 a section that does not load, B29 the file button on narrow windows,
// B32 a late, failed sample, B35 exports while a new file is being read.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-interface.mjs
// Fictional data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inParallel, openSite } from './lib/site.mjs';

const NOW = '2026-12-22T10:00:00+08:00';
const HEAD = ['Ticket ID', 'Submit Date', 'Resolved Date', 'Status', 'Assigned Engineer', 'Description', 'Assigned Group', 'Customer Name'];
const csv = (...ids) => [HEAD, ...ids.map((id) => [id, '2026-12-22', '', 'Assigned', 'Alex Example', 'Fictional ticket', 'NCC_EUC', 'Jamie Example'])].map((r) => r.join(',')).join('\n') + '\n';
const STORAGE = {
  'bmc-report:config:v2': { teams: { EUC: ['Alex Example'], System: [], Network: [] }, statuses: null, categories: null },
  'bmc-report:column-mapping:v2': { ticketId: 'Ticket ID', assignedTo: 'Assigned Engineer', status: 'Status', ticketType: '', summary: 'Description', createdDate: 'Submit Date', closedDate: 'Resolved Date', supportGroup: 'Assigned Group', contract: '' },
};
const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const file = (name, ...ids) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(csv(...ids)) });
const share = (page, chosen) => page.locator('.shared-file input[type="file"]').setInputFiles(chosen);
const settled = (page, marks) => page.waitForFunction((want) => [...document.querySelectorAll('.tool-tab-badge')].map((b) => b.textContent).join('') === want, marks);
/** Every file chosen from now on is read only after release(). */
const slowReads = async (frame) => {
  await frame.evaluate(() => {
    const read = Blob.prototype.arrayBuffer, waiting = [];
    let slow = true;
    Blob.prototype.arrayBuffer = function () { return slow ? new Promise((go) => waiting.push(go)).then(() => read.call(this)) : read.call(this); };
    window.releaseReads = () => { slow = false; for (const go of waiting.splice(0)) go(); };
  });
  return () => frame.evaluate(() => window.releaseReads());
};

const jobs = [];
const job = (name, targets, action) => { for (const target of targets) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: STORAGE, viewport: { width: 1500, height: 1000 } });
  await action({ profile, target, open: (section) => profile.open(section, target, { now: NOW }) });
  await profile.close();
}]); };
const BOTH = ['standalone', 'app'];

job('B27 a deleted signature', BOTH, async ({ open }) => {
  const { page, L, F, errors, reload } = await open('email');
  await L('#fileInput').setInputFiles(file('fictional.csv', 'INC900000001'));
  await L('#result').waitFor({ state: 'visible' });
  const preview = () => F().evaluate(() => document.getElementById('emailFrame').srcdoc);
  await L('#settingsBtn').click();
  await L('#addSignature').click();
  await L('#profileName').fill('Second signature');
  await L('#profileEditor').click();
  await page.keyboard.type('Fictional closing line');
  await L('#modalClose').click();
  await L('#signatureChoice').selectOption({ label: 'Second signature' });
  match(await preview(), /Fictional closing line/, 'the chosen signature is in the preview');
  await L('#settingsBtn').click();
  await L('#profileList').selectOption({ label: 'Second signature' });
  await L('#removeSignature').click();
  ok((await preview()).includes('Fictional closing line'), false, 'deleting it takes it out of the preview');
  await L('#modalClose').click();
  const [download] = await Promise.all([page.waitForEvent('download'), L('#downloadHtml').click().then(() => L('#scopeOk').click())]);
  ok(readFileSync(await download.path(), 'utf8'), await preview(), 'the download equals the preview');
  await reload();
  ok(await L('#signatureChoice option').allTextContents().then((names) => names.includes('Second signature')), false, 'and it stays deleted');
  ok(errors, [], 'page errors');
});

job('B28 a section whose program is missing', ['app'], async ({ profile, open }) => {
  let broken = true;
  await profile.context.route('**/daily-email/lib/mail.mjs', (route) => (broken ? route.fulfill({ status: 404, body: '' }) : route.continue()));
  const { page } = await open('whatsapp');
  await page.clock.install({ time: new Date(NOW) });
  await share(page, file('fictional.csv', 'INC900000001'));
  await settled(page, '✓!✓');
  match(await page.locator('.shared-file-status').innerText(), /^Check Email: Email Reports could not be loaded/, 'the bar says which section failed');
  await page.clock.fastForward(25_000);
  match(await page.locator('.shared-file-status').innerText(), /^Check Email: Email Reports could not be loaded/, 'and still says so after the time limit for slow sections');
  await page.locator('.tool-tab', { hasText: 'Email Reports' }).click();
  match(await page.locator('.tool-error').innerText(), /Email Reports could not be loaded/, 'the section says so too');
  broken = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await settled(page, '✓✓✓');
  ok(await page.frameLocator('iframe[title="Email Reports"]').locator('#fileLabel').textContent(), 'fictional.csv', 'after Try again it has the file');
  ok(await page.locator('.tool-error').count(), 0, 'and the message is gone');
});

job('B28 a section that never finishes loading', ['app'], async ({ profile, open }) => {
  let release;
  const held = new Promise((go) => { release = go; });
  await profile.context.route('**/customer-survey/lib/scope.mjs', async (route) => { await held; await route.continue(); });
  const { page } = await open('whatsapp');
  await page.clock.install({ time: new Date(NOW) });
  await share(page, file('fictional.csv', 'INC900000001'));
  await settled(page, '✓✓…');
  await page.clock.fastForward(20_500); // the limit is 20 seconds
  await page.waitForFunction(() => [...document.querySelectorAll('.tool-tab-badge')].map((b) => b.textContent).join('') === '✓✓!', null, { timeout: 2000 });
  match(await page.locator('.shared-file-status').innerText(), /^Check Survey: Customer Survey is taking too long to load/, 'a time limit ends the waiting');
  release();
  await settled(page, '✓✓✓');
  checks += 1;
});

job('B28 the WhatsApp section', ['app'], async ({ profile, open }) => {
  await profile.context.route('**/assets/App-*.js', (route) => route.fulfill({ status: 404, body: '' }));
  const { page } = await open('survey');
  await share(page, file('fictional.csv', 'INC900000001'));
  await settled(page, '!✓✓');
  match(await page.locator('.shared-file-status').innerText(), /^Check WhatsApp: WhatsApp Report could not be loaded/, 'its failure is shown as well');
});

job('B29 the file button on narrow windows', ['app'], async ({ open }) => {
  const { page } = await open('survey');
  await share(page, file('A_long_but_ordinary_export_name_2026-12-22.csv', 'INC900000001'));
  await settled(page, '✓✓✓');
  for (const tab of ['Customer Survey', 'Email Reports']) {
    await page.locator('.tool-tab', { hasText: tab }).click();
    for (const width of [320, 390, 761, 768, 834, 911, 960, 1024, 1100, 1180, 1280, 1500]) {
      await page.setViewportSize({ width, height: 900 });
      const size = await page.evaluate(() => ({ label: Math.round(document.querySelector('.shared-file-text').getBoundingClientRect().width), sideways: document.documentElement.scrollWidth - window.innerWidth }));
      assert.ok(size.label >= 100, `${tab} at ${width} px: the label is ${size.label} px wide`);
      assert.ok(size.sideways <= 0, `${tab} at ${width} px: ${size.sideways} px of sideways scrolling`);
      checks += 2;
    }
  }
});

job('B32 a late, failed sample', BOTH, async ({ profile, open }) => {
  let release;
  const held = new Promise((go) => { release = go; });
  await profile.context.route('**/sample-bmc-export.xlsx', async (route) => { await held; await route.fulfill({ status: 404, body: '' }); });
  const { page, L, errors } = await open('whatsapp');
  await page.getByRole('button', { name: 'Load bundled sample workbook' }).click();
  await L('.app-content input[type="file"]').first().setInputFiles(file('fictional.csv', 'INC900000001'));
  await L('.report-canvas').waitFor();
  const answered = page.waitForResponse('**/sample-bmc-export.xlsx');
  release();
  await answered;
  await page.waitForTimeout(300);
  match(await L('.app-content h2').first().innerText(), /Report Dashboard/, 'the report chosen later stays');
  ok(await L('.report-notice').count(), 0, 'without a warning about the sample');
  ok(errors, [], 'page errors');
});

job('B32 a late sample that does arrive', ['standalone'], async ({ profile, open }) => {
  let release;
  const held = new Promise((go) => { release = go; });
  await profile.context.route('**/sample-bmc-export.xlsx', async (route) => { await held; await route.continue(); });
  const { page, L } = await open('whatsapp');
  await page.getByRole('button', { name: 'Load bundled sample workbook' }).click();
  await L('.app-content input[type="file"]').first().setInputFiles(file('fictional.csv', 'INC900000001'));
  await L('.report-canvas').waitFor();
  const answered = page.waitForResponse('**/sample-bmc-export.xlsx');
  release();
  await answered;
  await page.waitForTimeout(1000);
  match(await L('.status-source .status-value').innerText(), /^fictional\.csv$/, 'the file chosen later stays');
});

job('the image on the clipboard, and Print', BOTH, async ({ profile, open }) => {
  await profile.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { page, L, errors } = await open('whatsapp');
  await L('.app-content input[type="file"]').first().setInputFiles(file('fictional.csv', 'INC900000001'));
  await L('.report-canvas').waitFor();
  await page.getByRole('button', { name: 'Copy image' }).click();
  await L('.dashboard-message').getByText('Clipboard copy completed.').waitFor();
  ok(await page.evaluate(async () => (await navigator.clipboard.read())[0].types), ['image/png'], 'Copy image puts the image on the clipboard');
  await page.evaluate(() => { Clipboard.prototype.write = () => Promise.reject(new Error('Fictional refusal')); });
  await page.getByRole('button', { name: 'Copy image' }).click();
  await L('.dashboard-message').getByText('Fictional refusal').waitFor();
  const [print] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Print / PDF' }).click()]);
  await print.locator('img[src^="data:image/png"]').waitFor();
  checks += 2;
  ok(errors, [], 'page errors');
});

job('Email: the lists follow their ticks', BOTH, async ({ open }) => {
  const { L, F } = await open('email');
  await L('#fileInput').setInputFiles(file('fictional.csv', 'INC900000001'));
  await L('#result').waitFor({ state: 'visible' });
  const headings = () => F().evaluate(() => [...document.getElementById('emailFrame').srcdoc.matchAll(/>(Tickets created|Tickets closed|Outstanding tickets)[^<]*<\/h2>/g)].map((m) => m[1]));
  ok(await headings(), ['Tickets created'], 'at first only the created tickets');
  await L('#dailyClosed').check();
  ok(await headings(), ['Tickets created', 'Tickets closed'], 'closed');
  await L('#dailyCreated').uncheck(); await L('#dailyPending').check();
  ok(await headings(), ['Tickets closed', 'Outstanding tickets'], 'outstanding');
});

job('B35 WhatsApp while a new file is being read', BOTH, async ({ open, target }) => {
  const { page, L, errors, setNow } = await open('whatsapp');
  const input = target === 'app' ? '.shared-file input[type="file"]' : '.app-content input[type="file"]';
  await L(input).first().setInputFiles(file('first.csv', 'INC900000001'));
  await L('.report-canvas').waitFor();
  const release = await slowReads(page.mainFrame());
  await setNow('2026-12-22T10:01:00+08:00'); // the app tells two uploads apart by their time
  if (target === 'standalone') await page.locator('.sidebar-nav').getByRole('button', { name: 'Upload Data' }).click();
  await L(input).first().setInputFiles(file('second.csv', 'INC900000001', 'INC900000002'));
  if (target === 'standalone') await page.locator('.sidebar-nav').getByRole('button', { name: 'Dashboard' }).click();
  const disabled = () => page.locator('.dashboard-actions button').evaluateAll((list) => list.map((b) => b.disabled));
  match(await L('.dashboard-message').innerText(), /Reading second\.csv/, 'the page says a file is being read');
  ok(await disabled(), [true, true, true, true], 'and does not export the earlier one');
  await release();
  await L('.status-source .status-value').getByText('second.csv', { exact: true }).waitFor();
  ok(await disabled(), [false, false, false, false], 'exports are back with the new file');
  ok(await L('.dashboard-message').count(), 0, 'without the message');
  ok(errors, [], 'page errors');
});

job('B35 Email while a new file is being read', BOTH, async ({ open }) => {
  const { L, F, errors } = await open('email');
  await L('#fileInput').setInputFiles(file('first.csv', 'INC900000001'));
  await L('#result').waitFor({ state: 'visible' });
  const buttons = ['copyHtml', 'openOutlook', 'downloadHtml', 'downloadEml', 'downloadWorkbook'];
  const disabled = () => F().evaluate((ids) => ids.map((id) => document.getElementById(id).disabled), buttons);
  let release = await slowReads(F());
  await L('#downloadHtml').click();
  ok(await L('#scopeDialog').evaluate((d) => d.open), true, 'a question about the first file is open');
  await L('#fileInput').setInputFiles(file('second.csv', 'INC900000002'));
  await F().waitForFunction(() => /Reading second\.csv/.test(document.getElementById('sourceMeta').textContent));
  ok(await disabled(), Array(5).fill(true), 'no export of the earlier file');
  ok(await L('#scopeDialog').evaluate((d) => d.open), false, 'and its open question is gone');
  await release();
  await F().waitForFunction(() => document.getElementById('fileLabel').textContent === 'second.csv');
  ok(await disabled(), Array(5).fill(false), 'exports are back with the new file');
  match(await F().evaluate(() => document.getElementById('emailFrame').srcdoc), /900000002/, 'which is the one shown');
  release = await slowReads(F());
  await L('#fileInput').setInputFiles({ name: 'damaged.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a workbook') });
  await F().waitForFunction(() => /Reading damaged\.xlsx/.test(document.getElementById('sourceMeta').textContent));
  await release();
  await L('#fileWarning').getByText(/Could not read damaged\.xlsx/).waitFor();
  ok(await disabled(), Array(5).fill(false), 'a file that cannot be read gives the earlier report back');
  match(await L('#sourceMeta').innerText(), /^1 rows/, 'with its own description');
  ok(errors, [], 'page errors');
});

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs); } finally { await site.close(); }
console.log(`PASS interface: ${checks} checks`);
