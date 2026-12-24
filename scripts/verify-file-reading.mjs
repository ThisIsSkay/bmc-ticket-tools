// Browser check (audit batch 4): the three tabs read one export by the same rules, and say so when
// something in it cannot be read. B06, B15, B17, B18, B19, B25, B26, B31 and dates such as 10/11/2026.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-file-reading.mjs
// The rules themselves are in src/test/reading-rules.test.ts. Fictional data only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { withDimension } from './fixtures/dimension-a1.mjs';
import { workbook } from './fixtures/make-xlsx.mjs';
import { inParallel, openSite } from './lib/site.mjs';

const XLSX = createRequire(import.meta.url)('xlsx');
const NOW = '2026-12-22T10:00:00+08:00';
const HEAD = ['Ticket ID', 'Submit Date', 'Resolved Date', 'Last Modified Date', 'Status', 'Assigned Engineer', 'Description', 'Assigned Group', 'Customer Name'];
const ticket = (id, status = 'Assigned', submitted = '2026-12-22', resolved = '', modified = '', text = 'Fictional ticket') => [id, submitted, resolved, modified, status, 'Alex Example', text, 'NCC_EUC', 'Jamie Example'];
const tickets = (count) => Array.from({ length: count }, (_, i) => ticket(`INC9000000${String(i + 1).padStart(2, '0')}`));
const csv = (...rows) => rows.map((r) => r.join(',')).join('\n') + '\n';
const xlsx = (sheets) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
};
const serial = (h, m, s) => (Date.UTC(2026, 11, 22, h, m, s) - Date.UTC(1899, 11, 30)) / 86400000;

const STORAGE = {
  'bmc-report:config:v2': { teams: { EUC: ['Alex Example'], System: [], Network: [] }, statuses: null, categories: null },
  'bmc-report:column-mapping:v2': { ticketId: 'Ticket ID', assignedTo: 'Assigned Engineer', status: 'Status', ticketType: '', summary: 'Description', createdDate: 'Submit Date', closedDate: 'Resolved Date', supportGroup: 'Assigned Group', contract: '' },
};
const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };
const noMatch = (text, pattern, message) => { assert.doesNotMatch(text, pattern, message); checks += 1; };

const jobs = [];
const job = (name, targets, action, storage = {}) => { for (const target of targets) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: { ...STORAGE, ...storage }, viewport: { width: 1500, height: 1000 } });
  await action({ profile, target, open: async (section) => { const tab = await profile.open(section, target, { now: NOW }); return { ...tab, ...tools(tab) }; } });
  await profile.close();
}]); };
const BOTH = ['standalone', 'app'];
let uploads = 0;
const tools = ({ L, F }) => {
  const put = async (selector, body) => {
    const name = `fictional-${uploads += 1}.${typeof body === 'string' ? 'csv' : 'xlsx'}`;
    await L(selector).first().setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(body) });
    return name;
  };
  return {
    whatsapp: async (body) => { const upload = L('.sidebar-nav').getByRole('button', { name: 'Upload Data' }); if (!await L('.app-content input[type="file"]').count()) await upload.click(); const name = await put('.app-content input[type="file"]', body); await L('.status-source .status-value').getByText(name, { exact: true }).waitFor(); },
    notices: async () => (await L('.report-notice').allInnerTexts()).join('\n'),
    /** [EUC on/offboarding, pending, closed, System …] */
    counts: async () => (await L('.excel-pending-table tbody td').allTextContents()).map(Number),
    email: async (body) => { const name = await put('#fileInput', body); await F().waitForFunction((n) => document.getElementById('fileLabel').textContent === n || document.getElementById('fileWarning').textContent.includes(n), name); },
    warning: async () => (await L('#fileWarning').isVisible() ? L('#fileWarning').innerText() : ''),
    survey: async (body) => { const name = await put('#ticketFile', body); await F().waitForFunction((n) => document.getElementById('ticketInfo').textContent.startsWith(n), name); },
  };
};

job('B06 B18 one file in three tabs', ['app'], async ({ open }) => {
  const { page, errors } = await open('whatsapp');
  // The ticket sheet is neither the first nor the longest, and it claims to end at row 6.
  const file = withDimension(XLSX, xlsx({ Small: [HEAD, ticket('INC900000099')], List: [['Name', 'Site'], ...Array.from({ length: 40 }, (_, i) => [`Item ${i}`, 'Example'])], Tickets: [HEAD, ...tickets(20)] }), 'A1:E6', 3);
  await page.locator('.shared-file input[type="file"]').setInputFiles({ name: 'fictional.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(file) });
  const badges = () => page.locator('.tool-tab-badge').evaluateAll((list) => list.map((b) => `${b.textContent} ${b.title}`));
  const settled = (marks) => page.waitForFunction((want) => [...document.querySelectorAll('.tool-tab-badge')].map((b) => b.textContent).join('') === want, marks);
  const status = page.locator('.shared-file-status');
  await settled('✓✓✓');
  // The Survey names the sheet, because Small has ticket columns too (release review of 2026-12-24, finding 5).
  const read = '✓ fictional.xlsx · 20 rows';
  ok(await badges(), [read, read, `${read} from sheet “Tickets”. “Small” (1 row) also has ticket columns; choose the sheet in File settings and columns.`], 'every tab reads all 20 tickets');
  match(await status.innerText(), /^Loaded in all three tabs/, 'and the bar says so');
  const survey = page.frameLocator('iframe[title="Customer Survey"]');
  await page.locator('.tool-tab', { hasText: 'Customer Survey' }).click();
  ok(await survey.locator('#ticketSheet').inputValue(), 'Tickets', 'the Survey shows the sheet it uses');
  await survey.locator('#ticketSettings, details:has(#ticketSheet)').first().evaluate((d) => { d.open = true; });
  await survey.locator('#ticketSheet').selectOption('Small');
  await settled('✓✓!');
  match((await badges())[2], /1 row read, 20 in another tab/, 'a tab with fewer rows is marked');
  match(await status.innerText(), /^Check Survey: 1 row read, 20 in another tab/, 'the bar names it');
  await survey.locator('#ticketSheet').selectOption('Tickets');
  await settled('✓✓✓');
  match(await status.innerText(), /^Loaded in all three tabs/, 'and is satisfied again');
  // The same in the WhatsApp section: another worksheet can be chosen there, and the badge says so.
  await page.locator('.tool-tab', { hasText: 'WhatsApp Report' }).click();
  await page.locator('.sidebar-nav').getByRole('button', { name: 'Upload Data' }).click();
  await page.locator('.app-content select').selectOption('Small');
  await page.locator('.app-content button').getByText('Continue to Dashboard').click();
  await settled('!✓✓');
  match((await badges())[0], /1 row read, 20 in another tab/, 'a WhatsApp section with fewer rows is marked too');
  ok(errors, [], 'page errors');
});

job('the sheet in use', BOTH, async ({ open, target }) => {
  const { page, L, whatsapp, counts, notices, errors } = await open('whatsapp');
  const menu = (name) => L('.sidebar-nav').getByRole('button', { name }).click();
  const list = L('.app-content select');
  await whatsapp(xlsx({ 'Todays list': [HEAD, ...tickets(2)], November: [HEAD, ...tickets(9)], Notes: [HEAD] }));
  await L('.excel-pending-table').waitFor();
  ok((await counts())[1], 9, 'the sheet with the most rows is used');
  match(await notices(), /uses the sheet “November” \(9 rows\)\. “Todays list” \(2 rows\) also has ticket columns/, 'and named, because another one has tickets too');
  await menu('Upload Data');
  await list.selectOption('Todays list');
  ok(await L('.status-group').nth(2).locator('.status-value').textContent(), '2', 'a sheet picked in the list is loaded at once');
  match(await L('.app-content h2').first().textContent(), /Upload Data/, 'without leaving the screen');
  await menu('Dashboard');
  ok((await counts())[1], 2, 'the report shows it');
  match(await notices(), /uses the sheet “Todays list” \(2 rows\)/, 'and says so');
  await menu('Upload Data');
  await list.selectOption('Notes');
  await L('.app-content').getByText(/no data rows/).waitFor();
  ok(await list.inputValue(), 'Todays list', 'a sheet that cannot be used is not taken');
  await L('button').getByText('Continue').click();
  ok((await counts())[1], 2, 'the report stays');
  match(await notices(), /Could not read the sheet “Notes” in fictional-\d+\.xlsx: [^]*no data rows\. This report still uses the sheet “Todays list”\./, 'with the same notice as for a file');
  await menu('Upload Data');
  await list.selectOption('November');
  await L('button').getByText('Continue').click();
  noMatch(await notices(), /Could not read/, 'which goes away when another sheet is loaded');
  await whatsapp(xlsx({ Tickets: [HEAD, ...tickets(3)] }));
  await L('.excel-pending-table').waitFor();
  noMatch(await notices(), /sheet/, 'one sheet with tickets needs no words');
  if (target === 'app') await page.locator('.tool-tabs').waitFor();
  ok(errors, [], 'page errors');
});

// Release review of 2026-12-24, finding 5. The Survey says the same: verify-survey-recipients.mjs.
job('the sheet in use, in Email', BOTH, async ({ open }) => {
  const { L, email, warning, errors } = await open('email');
  await email(workbook({ 'Old tickets': [HEAD, ...tickets(9)], Tickets: [HEAD, ...tickets(2)] }, { hidden: ['Old tickets'] }));
  await L('#result').waitFor();
  match(await warning(), /This report uses the sheet “Old tickets” \(9 rows\), which is hidden in the file\. “Tickets” \(2 rows\) also has ticket columns\. To use another sheet, save it as a file of its own and load that\./, 'a hidden sheet, and another one with tickets');
  await email(workbook({ Tickets: [HEAD, ...tickets(2)] }, { hidden: ['Tickets'] }));
  match(await warning(), /This report uses the sheet “Tickets” \(2 rows\), which is hidden in the file\.(?! “| To use)/, 'the only sheet is hidden');
  await email(workbook({ Tickets: [HEAD, ...tickets(2)], Teams: [['Team', 'Status'], ['EUC', 'Active'], ['System', 'Active'], ['Network', 'Active']] }));
  noMatch(await warning(), /sheet/, 'one sheet with tickets needs no words');
  await email(csv(HEAD, ticket('INC900000001')));
  noMatch(await warning(), /sheet/, 'nor does a CSV file');
  ok(errors, [], 'page errors');
});

job('B15 B17 duplicates and plain-number dates', BOTH, async ({ open }) => {
  const { L, whatsapp, counts, notices, errors } = await open('whatsapp');
  await whatsapp(csv(HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-22', '22/12/2026 09:00'), ticket('inc900000001', 'Pending', '2026-12-01', '', '20/12/2026 09:00'), ticket('INC900000002', 'Pending')));
  await L('.excel-pending-table').waitFor();
  ok((await counts()).slice(0, 3), [0, 1, 1], 'the row changed last counts');
  await L('.filter-control:has(label:text-is("Status")) select').selectOption('Pending');
  ok((await counts())[1], 1, 'filtering by Pending does not bring the older row back');
  await whatsapp(xlsx({ Tickets: [HEAD, ticket('INC900000003', 'Resolved', serial(23, 59, 59), serial(23, 30, 0))] }));
  await L('.excel-pending-table').waitFor();
  ok((await counts()).slice(0, 3), [0, 0, 1], 'late-evening tickets stay on their day');
  noMatch(await notices(), /submitted or resolved today/, 'so there is no "no activity" notice');
  ok(errors, [], 'page errors');
});

job('dates and times of other programs', BOTH, async ({ open }) => {
  // All on 22 December in Singapore, whatever the program made of the date.
  const text = csv(HEAD, ...['22/12/2026 9:15PM', '22/12/2026 21.15', '22/12/2026-09:15', '46378', '46378.375', '2026-12-21T17:30:00Z', '22 Dec 2026 9:15 p.m.'].map((date, i) => ticket(`INC90000000${i}`, 'Resolved', date, date)));
  const a = await open('whatsapp');
  await a.whatsapp(text);
  await a.L('.excel-pending-table').waitFor();
  ok([await a.L('.excel-input-table').first().locator('tbody td').first().textContent(), (await a.counts())[2]], ['7', 7], 'WhatsApp counts them as new and closed today');
  ok(await a.notices(), '', 'and has nothing to say about them');
  const b = await open('email');
  await b.email(text);
  ok([await b.L('#dateInput').inputValue(), await b.L('#createdCount').textContent(), await b.L('#closedCount').textContent()], ['2026-12-22', '7', '7'], 'and so does Email');
  ok([...a.errors, ...b.errors], [], 'page errors');
});

const UNPROVEN = /Dates such as 10\/11\/2026 can be read two ways\. This file does not prove which, so the day was read first\./;
job('dates such as 10/11/2026', BOTH, async ({ open }) => {
  const unproven = csv(HEAD, ticket('INC900000001', 'Assigned', '10/11/2026')), proven = csv(HEAD, ticket('INC900000001', 'Assigned', '10/11/2026'), ticket('INC900000002', 'Assigned', '25/11/2026'));
  const a = await open('whatsapp');
  await a.whatsapp(unproven);
  match(await a.notices(), UNPROVEN, 'WhatsApp says how it read them');
  await a.whatsapp(proven);
  noMatch(await a.notices(), /two ways/, 'WhatsApp: nothing to say when the file proves it');
  const b = await open('email');
  await b.email(unproven);
  match(await b.warning(), UNPROVEN, 'Email says how it read them');
  ok(await b.L('#dateInput').inputValue(), '2026-11-10', 'Email opens on 10 November');
  await b.email(proven);
  noMatch(await b.warning(), /two ways/, 'Email: nothing to say when the file proves it');
  ok([...a.errors, ...b.errors], [], 'page errors');
});

job('B19 B25 B31 Email notices', BOTH, async ({ open }) => {
  const { L, F, email, warning, errors } = await open('email');
  await email(csv(HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-22'), ticket('INC900000002', 'Closed', '2026-12-01', 'soon'), ticket('INC900000003', 'Resolved', '2026-12-01')));
  match(await warning(), /2 completed tickets have no readable Resolved Date, so they are not in any Closed figure\./, 'B19');
  await email(csv(HEAD, ticket('INC900000001'), ticket('INC900000002', 'Assigned', 'soon')));
  match(await warning(), /1 ticket has no readable Submit Date, so it is not in any Created figure\./, 'B19: Created');
  await email(csv(HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-22'), ticket('INC900000002', 'Closed', '2026-12-01', 'soon'), ticket('INC900000003', 'Resolved', '2026-12-01')));
  await L('#reportContent').selectOption('pending');
  noMatch(await warning(), /Resolved Date/, 'B19: only where Closed is reported');
  await L('#reportContent').selectOption('daily');
  await email(csv(HEAD, ...tickets(12).map((row, i) => row.map((v, n) => (n === 6 && i % 4 === 1 ? 'Fictional 24" monitor' : v)))));
  match(await L('#sourceMeta').innerText(), /\b12 rows/, 'B25: an inch mark does not swallow rows');
  await email(csv(HEAD, ticket('INC900000001', 'Assigned', '2026-12-22', '', '', '"never closed'), ticket('INC900000002')));
  match(await warning(), /quotation mark in this CSV never closes/, 'B25: a damaged file is refused');
  await email(csv([...HEAD, 'Status'], [...ticket('INC900000001'), 'Closed']));
  match(await warning(), /The heading Status appears more than once\. Keep one column with that name/, 'B31: which Status is right is not guessed');
  match(await warning(), /The report below still uses fictional-\d+\.csv\./, 'B31: the report of the file before stays, and says so (F18, 2026-12-24)');
  ok([await L('#result').isVisible(), await L('#uniqueCount').innerText()], [true, '12'], 'B31: with its own figures');
  await email(xlsx({ Tickets: [HEAD, ticket('INC900000001', 'Assigned', '2026-12-22', '', '', 'First line_x000D_\nSecond line')] }));
  const preview = await F().evaluate(() => document.getElementById('emailFrame').srcdoc);
  match(preview, /First line\s+Second line/, 'B31: the text is there');
  noMatch(preview, /_x000D_/i, 'B31: without the Excel code');
  ok(errors, [], 'page errors');
});

job('CSV files of other programs', BOTH, async ({ open }) => {
  const a = await open('whatsapp'), b = await open('email');
  const lines = [HEAD, ...tickets(12)], damaged = csv(HEAD, ...tickets(12).map((row, i) => row.map((v, n) => (n !== 6 ? v : i === 2 ? '"Urgent printer issue' : i === 9 ? 'Replace 24" monitor' : v))));
  for (const [name, text] of [['semicolons', lines.map((r) => r.join(';')).join('\r\n')], ['tabs', lines.map((r) => r.join('\t')).join('\r\n')], ['the line sep=;', 'sep=;\r\n' + lines.map((r) => r.join(';')).join('\r\n')]]) {
    await a.whatsapp(text);
    await a.L('.excel-pending-table').waitFor();
    ok((await a.counts())[1], 12, `WhatsApp reads a file with ${name}`);
    await b.email(text);
    ok([await b.L('#result').isVisible(), await b.L('#createdCount').textContent()], [true, '12'], `Email reads a file with ${name}`);
  }
  const REFUSED = /text follows a closing quotation mark in this CSV, so rows could be lost\. Export it again, or save it as \.xlsx\./;
  await a.L('.sidebar-nav').getByRole('button', { name: 'Upload Data' }).click();
  await a.L('.app-content input[accept*=".xlsx"]').setInputFiles({ name: 'damaged.csv', mimeType: 'text/csv', buffer: Buffer.from(damaged) });
  await a.L('.app-content').getByText(REFUSED).waitFor();
  await a.L('.sidebar-nav').getByRole('button', { name: 'Dashboard' }).click();
  match(await a.notices(), REFUSED, 'WhatsApp refuses a file whose rows would be lost, and says so above the earlier report');
  ok((await a.counts())[1], 12, 'which stays');
  await b.L('#fileInput').setInputFiles({ name: 'damaged.csv', mimeType: 'text/csv', buffer: Buffer.from(damaged) });
  await b.L('#fileWarning').getByText(/damaged\.csv/).waitFor();
  match(await b.warning(), REFUSED, 'Email refuses it with the same words');
  ok([await b.L('#result').isVisible(), await b.L('#createdCount').textContent()], [true, '12'], 'and keeps the earlier report');
  ok([...a.errors, ...b.errors], [], 'page errors');
});

job('WhatsApp names tickets whose date cannot be read', BOTH, async ({ open }) => {
  const { L, whatsapp, counts, notices, errors } = await open('whatsapp');
  await whatsapp(csv(HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-22'), ticket('INC900000002', 'Closed', '2026-12-01', 'soon'), ticket('INC900000003', 'Resolved', '2026-12-01'), ticket('INC900000004', 'Assigned', '30/02/2026')));
  await L('.excel-pending-table').waitFor();
  ok((await counts()).slice(1, 3), [1, 1], 'one of the three completed tickets can be counted');
  match(await notices(), /2 completed tickets have no readable Resolved Date, so they are not in any Closed figure\./, 'the others are named');
  match(await notices(), /1 ticket has no readable Submit Date, so it is not in any New figure\./, 'and so is one that cannot be New');
  await whatsapp(csv(HEAD, ...tickets(3)));
  await L('.excel-pending-table').waitFor();
  noMatch(await notices(), /readable/, 'nothing to say when all dates can be read');
  ok(errors, [], 'page errors');
});

job('the Excel library did not load', ['standalone'], async ({ profile, open }) => {
  await profile.context.route('**/vendor/xlsx.mini.min.js', (route) => route.abort());
  const email = await open('email'), survey = await open('survey'), file = xlsx({ Tickets: [HEAD, ...tickets(2)] });
  await email.email(file); await survey.survey(file);
  for (const [tool, text] of [['Email', await email.warning()], ['Survey', await survey.L('#ticketInfo').innerText()]]) match(text, /Excel reader unavailable\. Reload the page or save as CSV UTF-8\./, `${tool} does not blame the file`);
  await email.email(csv(HEAD, ...tickets(2)));
  noMatch(await email.warning(), /Could not read|Excel reader/, 'a CSV needs no library');
});

job('B31 a repeated heading in WhatsApp', BOTH, async ({ open }) => {
  const { L, whatsapp, errors } = await open('whatsapp');
  await whatsapp(csv([...HEAD, 'Status'], [...ticket('INC900000001'), 'Closed']));
  match(await L('.app-content h2').first().innerText(), /Column Mapping/, 'the choice is left to a person');
  ok(await L('.app-content select').evaluateAll((list) => list.filter((s) => [...s.options].some((o) => o.text === 'Status (2)')).map((s) => s.value).filter((v) => v.startsWith('Status'))), [], 'and nothing is chosen for Status');
  ok(errors, [], 'page errors');
});

job('B26 the date order of the file', BOTH, async ({ open }) => {
  const { L, survey, errors } = await open('survey');
  await survey(csv(HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '05/12/2026'), ticket('INC900000002', 'Resolved', '2026-12-01', '25/11/2026')));
  ok(await L('#scopeDay').inputValue(), '2026-12-05', 'dates that prove their order win over the remembered one');
  ok(await L('#dateOrderRow').isVisible(), false, 'so there is nothing to choose');
  await survey(csv(HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '05/12/2026')));
  ok([await L('#scopeDay').inputValue(), await L('#dateOrder').inputValue()], ['2026-05-12', 'mdy'], 'a file that proves nothing uses the remembered order, and shows it');
  await L('#directorySample').click(); await L('[data-group="NCC_EUC"]').check(); await L('#match').click(); await L('#review').waitFor({ state: 'visible' });
  await L('#dateOrder').selectOption('dmy');
  ok([await L('#scopeDay').inputValue(), await L('#review').isVisible()], ['2026-12-05', false], 'another date order means another day, so the review is cleared');
  ok(errors, [], 'page errors');
}, { 'bmc-customer-survey:settings:v1': { dateOrder: 'mdy' } });

job('dates on the screen, whatever the language of the browser', BOTH, async ({ target }) => {
  // One ticket with real Excel dates, one with a date as text.
  const at = (h, m) => serial(h, m, 0), sheet = XLSX.utils.aoa_to_sheet([HEAD, ticket('INC900000001', 'Resolved', at(9, 5), at(21, 15)), ticket('INC900000002', 'Assigned', '22/12/2026 9:05 PM')]);
  for (const cell of Object.values(sheet)) if (cell?.t === 'n') cell.z = 'dd/mm/yyyy hh:mm';
  const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, 'Tickets');
  const file = { name: 'dates.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(XLSX.write(book, { type: 'array', bookType: 'xlsx' })) };
  const seen = [];
  for (const locale of ['en-US', 'de-DE', 'en-SG']) {
    const profile = await site.profile({ storage: STORAGE, locale, viewport: { width: 1500, height: 1000 } });
    const { L, errors } = await profile.open('whatsapp', target, { now: NOW });
    const menu = (name) => L('.sidebar-nav').getByRole('button', { name }).click();
    await L('.app-content input[accept*=".xlsx"]').setInputFiles(file);
    await L('.excel-pending-table').waitFor();
    const closed = await L('.diagnostic-card').nth(1).locator('tbody tr').first().locator('td').nth(5).textContent();
    await menu('Ticket Data');
    const cells = await L('.app-content tbody tr').evaluateAll((rows) => rows.map((r) => [...r.cells].map((c) => c.textContent).filter((t) => /2026/.test(t))));
    await menu('Column Mapping');
    const preview = await L('.app-content tbody tr').first().locator('td').evaluateAll((list) => list.map((c) => c.textContent).filter((t) => /2026/.test(t)));
    seen.push({ closed, cells, preview });
    ok(errors, [], 'page errors');
    await profile.close();
  }
  const [day, late] = ['22 Dec 2026, 09:05:00', '22 Dec 2026, 21:15:00'];
  ok(seen[0], { closed: late, cells: [[day, late, day, late], ['22 Dec 2026, 21:05:00', '22/12/2026 9:05 PM']], preview: [day, late] }, 'the app shows its own format');
  ok([seen[1], seen[2]], [seen[0], seen[0]], 'in every language');
});

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs); } finally { await site.close(); }
console.log(`PASS file reading: ${checks} checks`);
