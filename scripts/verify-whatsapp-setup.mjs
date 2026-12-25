// WhatsApp Report browser check (audit batch 3): settings, imports and earlier files cannot change
// the figures without a warning. B03, B04, B10 to B14, B16 and B24, on the original page and in the app.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-whatsapp-setup.mjs
import assert from 'node:assert/strict';
import { inParallel, openSite } from './lib/site.mjs';

const CONFIG = 'bmc-report:config:v2';
const STATUSES = { New: ['new', 'assigned', 'created'], Pending: ['pending', 'waiting for user'], Closed: ['closed', 'resolved'], 'Work in Progress': ['in progress'], 'Waiting User Reply': [], 'On Hold': ['on hold'], Cancelled: ['cancelled', 'canceled'], Other: [] };
const CATEGORIES = { Onboarding: ['onboarding'], Offboarding: ['offboarding'], Schedule: ['schedule'], Incident: ['incident'] };
const COLUMNS = { ticketId: 'Ticket ID', assignedTo: 'Assigned Engineer', status: 'Status', ticketType: 'Incident Type', summary: 'Description', createdDate: 'Submit Date', closedDate: 'Resolved Date', supportGroup: 'Assigned Group', contract: '' };
const saved = (extra = {}) => ({ [CONFIG]: { teams: { EUC: ['Alex Example'], System: ['Sam Example'], Network: [] }, statuses: STATUSES, categories: CATEGORIES, ...extra }, 'bmc-report:column-mapping:v2': COLUMNS });
const NOW = '2026-12-23T10:00:00+08:00';

const HEAD = ['Ticket ID', 'Assigned Engineer', 'Status', 'Incident Type', 'Description', 'Submit Date', 'Resolved Date', 'Assigned Group'];
const csv = (rows, head = HEAD) => [head, ...rows].map((r) => r.join(',')).join('\n') + '\n';
const row = (id, status, closed = '', who = 'Alex Example') => [id, who, status, 'Incident', 'Fictional ticket', '2026-12-23', closed, 'EXAMPLE_EUC'];
const GOOD = csv([row('INC900000001', 'Assigned'), row('INC900000002', 'Pending'), row('INC900000003', 'Resolved', '2026-12-23'), row('INC900000004', 'Pending', '', 'Sam Example')]);
/** The same tickets with one heading renamed. */
const renamed = (from, to) => GOOD.replace(from, to);

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const tools = ({ page, L }) => {
  let uploads = 0;
  const nav = (name) => L('.sidebar-nav').getByRole('button', { name });
  // Two other screens have a file box of their own, for settings and engineers.
  const upload = async (body, name = `fictional-${uploads += 1}.csv`) => { const input = L('.app-content input[accept*=".xlsx"]'); if (!await input.count()) await nav('Upload Data').click(); await input.setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(body) }); return name; };
  return {
    nav,
    upload,
    /** Loads a file and waits until the page shows it. */
    load: async (body) => { const name = await upload(body); await L('.status-source .status-value').getByText(name, { exact: true }).waitFor(); return name; },
    /** [EUC on/offboarding, pending, closed, System …, Network …] */
    counts: async () => { await nav('Dashboard').click(); return (await L('.excel-pending-table tbody td').allTextContents()).map(Number); },
    heading: () => L('.app-content h2').first().textContent(),
    config: () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CONFIG),
    notices: async () => (await L('.report-notice').allInnerTexts()).join('\n'),
    /** The message of the next browser question or alert; ok answers it. */
    asked: async (action, answer = true) => { const wait = page.waitForEvent('dialog'); const acting = action(); const dialog = await wait; const text = dialog.message(); await (answer ? dialog.accept() : dialog.dismiss()); await acting; return text; },
    box: (label) => L('.app-content').getByLabel(label, { exact: true }),
    /** Every file chosen from now on is read only after the returned function is called. */
    slowReads: async () => {
      await page.evaluate(() => {
        const read = Blob.prototype.arrayBuffer, waiting = [];
        let slow = true;
        Blob.prototype.arrayBuffer = function () { return slow ? new Promise((go) => waiting.push(go)).then(() => read.call(this)) : read.call(this); };
        window.releaseReads = () => { slow = false; for (const go of waiting.splice(0)) go(); };
      });
      return () => page.evaluate(() => window.releaseReads());
    },
    /** From now on, counts the reports and ticket lists that are put on the page, also those taken away again at once. */
    watchReports: async () => {
      await page.evaluate(() => {
        window.reportsShown = 0;
        new MutationObserver((changes) => { for (const node of changes.flatMap((change) => [...change.addedNodes])) if (/Report Dashboard|Detailed Ticket Data/.test(node.textContent)) window.reportsShown += 1; }).observe(document.body, { childList: true, subtree: true });
      });
      return () => page.evaluate(() => window.reportsShown);
    },
  };
};
const jobs = [];
const job = (name, action, storage = saved()) => { for (const target of ['standalone', 'app']) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage, viewport: { width: 1500, height: 1000 } });
  const tab = await profile.open('whatsapp', target, { now: NOW });
  await tab.L('.app-content h2').first().waitFor();
  await action({ ...tab, ...tools(tab), profile, target });
  assert.deepEqual(tab.errors, [], `${name}: page errors`);
  await profile.close();
}]); };

job('B03 wrong column as Ticket ID', async ({ L, page, load, counts, heading, reload, nav, target }) => {
  const option = (label) => L('.app-content .panel').filter({ hasText: label }).locator('select').inputValue();
  const renamed = (from, to) => csv(GOOD.trim().split('\n').slice(1).map((l) => l.split(',')), HEAD.map((h) => (h === from ? to : h)));
  await load(renamed('Ticket ID', 'Ticket No'));
  match(await heading(), /Column Mapping/, 'B03: an unknown layout stops at Column Mapping');
  ok(await option('Ticket ID'), '', 'B03: no guess for Ticket ID');
  ok(await nav('Dashboard').isDisabled(), true, 'B03: no report without a Ticket ID column');
  await L('.app-content .panel').filter({ hasText: 'Ticket ID' }).locator('select').selectOption('Ticket No');
  await L('button').getByText('Save Mapping').click();
  ok((await counts()).slice(0, 3), [0, 2, 1], 'B03: the chosen column is used');
  await reload();
  await load(renamed('Ticket ID', 'Ticket No'));
  ok((await counts()).slice(0, 3), [0, 2, 1], 'B03: and remembered for that layout');
  await load(renamed('Ticket ID', 'Contract ID+'));
  match(await heading(), /Column Mapping/, 'B03: a contract column is not a Ticket ID');
  await load(GOOD);
  ok((await counts()).slice(0, 3), [0, 2, 1], 'B03: the normal export is read correctly afterwards');
  // The sample must not leave its column names behind.
  await nav('Upload Data').click();
  await L('button').getByText('Load bundled sample workbook').click();
  await L('.status-source .status-value').getByText('sample-bmc-export.xlsx').waitFor();
  await load(csv(GOOD.trim().split('\n').slice(1).map((l) => [...l.split(','), '']), [...HEAD, 'Closed Date']));
  ok((await counts()).slice(0, 3), [0, 2, 1], 'B03: Closed still uses Resolved Date after the sample');
  if (target === 'app') await page.locator('.tool-tabs').waitFor();
});

job('a column picked by hand counts for files like that one, and at once', async ({ L, page, load, counts, heading, reload, nav, asked }) => {
  const choice = (label) => L('.app-content .panel').filter({ hasText: label }).locator('select');
  const closed = async () => (await counts())[2];
  // One ticket was resolved today. Two were closed earlier and edited today.
  const head = [...HEAD, 'Last Modified Date', 'Closed Date'];
  const rows = [[...row('INC900000001', 'Resolved', '2026-12-23'), '2026-12-23', ''], [...row('INC900000002', 'Closed', '2026-12-10'), '2026-12-23', '2026-12-23'], [...row('INC900000003', 'Closed', '2026-12-10'), '2026-12-23', '2026-12-23']];
  const less = (...names) => csv(rows.map((r) => r.filter((_, i) => !names.includes(head[i]))), head.filter((name) => !names.includes(name)));
  const [normal, other, both] = [less('Closed Date'), less('Resolved Date', 'Closed Date'), less()];
  await load(normal);
  ok(await closed(), 1, 'the normal export');
  await load(other);
  match(await heading(), /Column Mapping/, 'a file without Resolved Date asks for the column');
  await choice('Closed / Resolved date').selectOption('Last Modified Date');
  ok(await closed(), 3, 'the chosen column is used, opened from the menu without "Save Mapping & Continue"');
  await load(other);
  match(await heading(), /Report Dashboard/, 'and is remembered for the next file like it');
  ok(await closed(), 3, 'which is counted the same way');
  await load(normal);
  ok(await closed(), 1, 'the normal export keeps its own Resolved Date');
  await reload();
  await load(normal);
  ok(await closed(), 1, 'also after a reload');
  await load(other);
  ok(await closed(), 3, 'and so does the choice');
  // A choice between two headings the app knows.
  await load(both);
  ok(await closed(), 1, 'Resolved Date is taken before Closed Date');
  await nav('Column Mapping').click();
  await choice('Closed / Resolved date').selectOption('Closed Date');
  ok(await closed(), 2, 'a person can change it');
  await load(both);
  ok(await closed(), 2, 'which is remembered at once too');
  await nav('Column Mapping').click();
  await choice('Closed / Resolved date').selectOption('Resolved Date');
  await load(both);
  ok(await closed(), 1, 'and so is changing it back');
  // A backup brings its own choices, and only those.
  await nav('Column Mapping').click();
  await choice('Closed / Resolved date').selectOption('Closed Date');
  await nav('Configuration').click();
  const backup = { version: 1, exportedAt: '2026-12-23T01:00:00.000Z', columnMapping: COLUMNS, columnChoices: {} };
  match(await asked(() => L('.app-content input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })), /Imported: columns/, 'the backup is imported');
  ok(await closed(), 1, 'it also counts for the file that is open');
  await load(both);
  ok(await closed(), 1, 'and for the next one');
  // A first visit: nothing was confirmed yet.
  await page.evaluate(() => { for (const key of ['bmc-report:column-mapping:v2', 'bmc-report:column-choices:v1']) localStorage.removeItem(key); });
  await reload();
  await load(other);
  await choice('Closed / Resolved date').selectOption('Last Modified Date');
  await reload();
  await load(other);
  match(await heading(), /Report Dashboard/, 'a complete choice of columns is a finished setup');
});

job('Ticket Data shows every row', async ({ L, load, nav }) => {
  await load(csv(Array.from({ length: 60 }, (_, i) => row(`INC9000001${String(i).padStart(2, '0')}`, 'Assigned'))));
  await nav('Ticket Data').click();
  const ids = () => L('.app-content tbody tr td:nth-child(6)').allTextContents();
  const shown = await ids();
  await L('button').getByText('Next', { exact: true }).click();
  shown.push(...await ids());
  ok(new Set(shown).size, 60, '50 on the first page, 10 on the second');
});

job('B04 typing in the rules and alias boxes', async ({ L, load, box, config, nav, counts, asked }) => {
  await load(GOOD);
  await nav('Rules').click();
  await box('Pending').focus();
  await box('Pending').press('Control+End');
  await box('Pending').pressSequentially('\nawaiting vendor');
  ok(await box('Pending').inputValue(), 'pending\nwaiting for user\nawaiting vendor', 'B04: the box holds what was typed');
  await box('Closed').focus();
  await box('Closed').press('Control+End');
  await box('Closed').pressSequentially(', completed');
  await box('Closed').blur();
  const { statuses } = await config();
  ok([statuses.Pending, statuses.Closed], [['pending', 'waiting for user', 'awaiting vendor'], ['closed', 'resolved', 'completed']], 'B04: and is saved as separate entries');
  ok(await box('Closed').inputValue(), 'closed\nresolved\ncompleted', 'B04: then shown one per line');
  match(await asked(() => L('button').getByText('Reset rules to defaults').click(), false), /default/i, 'B04: the reset asks first');
  ok((await config()).statuses.Closed.includes('completed'), true, 'B04: Cancel keeps the rules');
  await asked(() => L('button').getByText('Reset rules to defaults').click());
  await L('textarea').first().waitFor();
  ok([(await config()).statuses.Closed, (await config()).teams.EUC], [['closed', 'resolved'], ['Alex Example']], 'B04: reset changes the rules, not the engineers');
  await nav('Engineer Selection').click();
  await L('summary').getByText('Advanced').click();
  await box('EUC aliases').focus();
  await box('EUC aliases').press('Control+End');
  await box('EUC aliases').pressSequentially('\nNew Person');
  await box('EUC aliases').blur();
  ok((await config()).teams.EUC, ['Alex Example', 'New Person'], 'B04: aliases');
  ok((await counts()).slice(0, 3), [0, 2, 1], 'B04: the team keeps its tickets');
});

job('a word that stands in two boxes of the Rules screen', async ({ L, load, nav, box, counts }) => {
  await load(csv([row('INC900000001', 'Completed', '2026-12-23'), row('INC900000002', 'Assigned', '', 'Sam Example')]));
  const warnings = () => L('.rule-warning').allInnerTexts();
  await nav('Rules').click();
  await box('Pending').fill('pending\ncompleted');
  await box('Pending').blur();
  ok([(await counts())[2], (await counts())[1]], [0, 1], 'completed was added to Pending');
  await nav('Rules').click();
  ok(await warnings(), [], 'nothing to say yet');
  await box('Closed').fill('closed\nresolved\ncompleted');
  await box('Closed').blur();
  match((await warnings()).join(), /“completed” in Pending counts as Closed\./, 'then to Closed as well: the screen names the word and what counts');
  ok([(await counts())[2], (await counts())[1]], [1, 0], 'and it counts as Closed');
});

job('text typed in a box is kept and saved, whatever happens to the box', async ({ L, page, load, upload, slowReads, box, config, nav, reload, profile, target }) => {
  const type = async (label, text) => { await box(label).focus(); await box(label).press('Control+End'); await box(label).pressSequentially(text); };
  // What a browser does when another window or program comes to the front: the box gets blur and focusout, and keeps the cursor.
  // (A page in a headless browser never loses the focus. Compared with a visible Chromium on 2026-12-24.)
  const away = () => page.evaluate(() => { for (const bubbles of [false, true]) document.activeElement.dispatchEvent(new FocusEvent(bubbles ? 'focusout' : 'blur', { bubbles })); });
  await load(GOOD);
  await nav('Rules').click();
  await type('Closed', '\ncompleted\n');
  await away();
  ok(await box('Closed').inputValue(), 'closed\nresolved\ncompleted\n', 'back from another window, the box holds what was typed');
  ok((await config()).statuses.Closed, ['closed', 'resolved', 'completed'], 'which is saved already');
  await box('Closed').pressSequentially('fulfilled');
  await box('Closed').blur();
  ok((await config()).statuses.Closed, ['closed', 'resolved', 'completed', 'fulfilled'], 'and typing goes on in the new line');
  // A file that was still being read opens the report while the cursor is in a box.
  const release = await slowReads();
  const slow = await upload(GOOD);
  await nav('Rules').click();
  await type('Pending', '\nparked');
  await release();
  await L('.status-source .status-value').getByText(slow, { exact: true }).waitFor();
  ok((await config()).statuses.Pending, ['pending', 'waiting for user', 'parked'], 'a box that disappears is saved');
  await nav('Rules').click();
  await type('On Hold', '\nwaiting for parts');
  await reload();
  ok((await config()).statuses['On Hold'], ['on hold', 'waiting for parts'], 'also when the page is loaded again');
  // Names with a comma.
  await load(csv([['INC900000001', '"Example, Jamie"', 'Assigned', 'Incident', 'Fictional ticket', '2026-12-23', '', 'EXAMPLE_EUC']]));
  await nav('Engineer Selection').click();
  await L('summary').getByText('Advanced').click();
  await type('EUC aliases', '\nExample, Jamie');
  await box('EUC aliases').blur();
  ok((await config()).teams.EUC, ['Alex Example', 'Example, Jamie'], 'a comma does not split a name');
  // The same box in two windows.
  const tab = await profile.open('whatsapp', target, { now: NOW });
  const second = { ...tab, ...tools(tab) };
  await nav('Rules').click();
  await second.nav('Rules').click();
  await type('Waiting User Reply', 'awaiting vendor');
  await second.box('Waiting User Reply').fill('awaiting user');
  await second.box('Waiting User Reply').blur();
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).statuses['Waiting User Reply'].length === 1, CONFIG);
  ok(await box('Waiting User Reply').inputValue(), 'awaiting vendor', 'another window does not change the text under the cursor');
  await box('Waiting User Reply').blur();
  ok((await config()).statuses['Waiting User Reply'], ['awaiting user', 'awaiting vendor'], 'both words are kept');
  ok(await box('Waiting User Reply').inputValue(), 'awaiting user\nawaiting vendor', 'and shown');
  assert.deepEqual(second.errors, []);
});

job('B10 a file that cannot be read', async ({ L, load, upload, counts, notices, nav, page, target }) => {
  const good = await load(GOOD);
  await counts();
  ok(await notices(), '', 'B10: nothing to report at first');
  await upload('PK\u0003\u0004 damaged', 'damaged.xlsx');
  await L('.app-content').getByText(/could not be read/i).first().waitFor();
  await counts();
  match(await notices(), new RegExp(`damaged\\.xlsx[^]*still uses ${good}`), 'B10: the dashboard names both files');
  await nav('Ticket Data').click();
  match(await notices(), /damaged\.xlsx/, 'B10: and so does Ticket Data');
  if (target === 'app') ok(await page.locator('.app-shell').count(), 1, 'B10: the section still works');
  await load(GOOD);
  await counts();
  ok(await notices(), '', 'B10: gone once a file loads');
});

job('B11 imported settings', async ({ L, load, nav, asked, config, counts, page }) => {
  await load(GOOD);
  const teams = (await config()).teams;
  const choose = (name, body) => () => L('.app-content input[type="file"]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)) });
  await nav('Configuration').click();
  match(await asked(choose('rules.json', { statuses: { ...STATUSES, Pending: ['pending', 'from the file'] }, categories: CATEGORIES })), /Imported: status rules, category rules/, 'B11: a rules file says what it changed');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).statuses.Pending.includes('from the file'), CONFIG);
  ok((await config()).teams, teams, 'B11: and keeps the engineers');
  const { Cancelled, ...older } = STATUSES; assert.ok(Cancelled);
  await asked(choose('old.json', { version: 1, config: { teams, statuses: older, categories: CATEGORIES } }));
  ok((await counts()).slice(0, 3), [0, 2, 1], 'B11: an old backup does not break the section');
  await nav('Configuration').click();
  match(await asked(choose('teams.json', { EUC: ['Alex Example'], System: [], Network: [] })), /Imported: engineers \(1\)/, 'B11: a teams file');
  match(await asked(choose('other.json', { anything: 1 })), /nothing was changed/i, 'B11: another file is refused');
  await nav('Engineer Selection').click();
  match(await asked(choose('export.csv', 'Ticket ID,Status\nINC900000001,Assigned\n')), /nothing was changed/i, 'B11: an unrelated CSV is refused');
  ok((await config()).teams.EUC, ['Alex Example'], 'B11: the teams stay');
  const list = 'team,alias\nEUC,"Pat Example"\n';
  match(await asked(choose('teams.csv', list), false), /replace/i, 'B11: replacing engineers asks first');
  ok((await config()).teams.EUC, ['Alex Example'], 'B11: Cancel keeps them');
  await asked(choose('teams.csv', list));
  await L('.app-content').getByText('Pat Example').first().waitFor();
  ok((await config()).teams.EUC, ['Pat Example'], 'B11: OK replaces them');
});

job('an imported file counts completely or not at all', async ({ L, load, nav, asked, config, counts }) => {
  const choose = (name, body) => () => L('.app-content input[type="file"]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)) });
  await load(csv([row('INC900000001', 'Completed', '2026-12-23'), row('INC900000002', 'Completed', '2026-12-23', 'Sam Example')]));
  ok((await counts())[2], 1, 'the word completed was added to Closed');
  await nav('Configuration').click();
  await asked(choose('pending.json', { statuses: { Pending: ['pending', 'awaiting vendor'] } }));
  ok((await counts())[2], 1, 'a file with only the Pending list leaves the Closed list alone');
  const before = await config();
  ok([before.statuses.Pending, before.statuses.Closed], [['pending', 'awaiting vendor'], ['closed', 'resolved', 'completed']], 'and changes only its own');
  await nav('Configuration').click();
  match(await asked(choose('damaged.json', { config: { teams: { EUC: ['Pat Example'], System: 'Sam Example', Network: [] }, statuses: STATUSES } })), /“System”.*nothing was changed/i, 'a damaged team refuses the file');
  await nav('Engineer Selection').click();
  match(await asked(choose('teams.csv', 'team,alias\nEUC,Alex Example\nSystems,Sam Example\n')), /“Systems”.*nothing was changed/i, 'an unknown team refuses the engineer list');
  ok(await config(), before, 'nothing was changed');
  // As Excel saves it: semicolons, a third column and the older Windows letters.
  await asked(choose('from-excel.csv', Buffer.from('Team;Alias;Notes\r\nEUC;Alex Example;lead\r\nNetwork;Jos\xe9 Example;\r\n', 'latin1')));
  await L('.app-content').getByText('José Example').first().waitFor();
  ok((await config()).teams, { EUC: ['Alex Example'], System: [], Network: ['José Example'] }, 'an engineer list saved by Excel is read by its headings');
}, saved({ statuses: { ...STATUSES, Closed: ['closed', 'resolved', 'completed'] } }));

job('B12 no Resolved Date column', async ({ load, heading, nav, L, page, target }) => {
  await load(csv(GOOD.trim().split('\n').slice(1).map((l) => l.split(',').filter((_, i) => i !== 6)), HEAD.filter((h) => h !== 'Resolved Date')));
  match(await heading(), /Column Mapping/, 'B12: stops at Column Mapping');
  match(await L('.app-content').innerText(), /Required mappings missing: Closed \/ Resolved date/, 'B12: and says what is missing');
  ok(await nav('Dashboard').isDisabled(), true, 'B12: no report');
  if (target === 'app') ok(await page.locator('.tool-tabs').isVisible(), true, 'B12: app');
});

// No road leads to a report made with a missing column or an engineer in two teams (review of 2026-12-24).
const OPEN_REPORT = 'Save Rules & Open Dashboard';
job('no report while a required column is missing', async ({ L, page, load, nav, heading, notices, watchReports }) => {
  for (const [from, to, label] of [['Resolved Date', 'Date 3', /Closed \/ Resolved date/], ['Ticket ID', 'Ticket No', /Ticket ID/], ['Status', 'State', /Status/], ['Submit Date', 'Date 1', /Created \/ Submit date/]]) {
    await load(renamed(from, to));
    const shown = await watchReports();
    ok([await nav('Dashboard').isDisabled(), await nav('Ticket Data').isDisabled(), await L('.status-actions button').getByText('Dashboard', { exact: true }).isDisabled()], [true, true, true], `without ${from}: the menu and the top button are off`);
    await nav('Rules').click();
    await L('button').getByText(OPEN_REPORT).click();
    match(await heading(), /Column Mapping/, `without ${from}: the Rules button leads to Column Mapping`);
    match(await notices(), label, `without ${from}: the screen says which column is missing`);
    match(await L('.review-pill').innerText(), /^Required column missing/, `without ${from}: the top line says so instead of "clear"`);
    ok(await shown(), 0, `without ${from}: no report was on the page, not even for a moment`);
  }
  await L('.app-content .panel').filter({ hasText: 'Created / Submit date' }).locator('select').selectOption('Date 1');
  match(await heading(), /Column Mapping/, 'choosing the last column does not leave the screen');
  ok(await notices(), '', 'but there is nothing left to say');
  await nav('Dashboard').click();
  await page.locator('#report-canvas').waitFor();
});

job('no report while an engineer is in two teams', async ({ L, page, load, nav, heading, notices, asked, box, counts, watchReports, profile, target }) => {
  const NAMED = /one team[^]*Alex Example/;
  await load(GOOD);
  await counts();
  const shown = await watchReports();
  // Another window puts the engineer in a second team while the report is open here.
  const tab = await profile.open('whatsapp', target, { now: NOW });
  const second = { ...tab, ...tools(tab) };
  await second.load(GOOD);
  await second.nav('Engineer Selection').click();
  await second.L('summary').getByText('Advanced').click();
  const aliases = async (text) => { await second.box('System aliases').fill(text); await second.box('System aliases').blur(); };
  await aliases('Sam Example\nAlex Example');
  await L('.app-content h2').getByText('Engineer Selection').waitFor();
  match(await notices(), NAMED, 'the report gives way to the screen that names the engineer');
  match(await L('.review-pill').innerText(), /^Engineer in two teams/, 'and the top line says so instead of "clear"');
  ok([await nav('Dashboard').isDisabled(), await nav('Ticket Data').isDisabled()], [true, true], 'the menu is off');
  await nav('Rules').click();
  await L('button').getByText(OPEN_REPORT).click();
  match(await heading(), /Engineer Selection/, 'the Rules button leads there too');
  await aliases('Sam Example');
  await L('.report-notice').waitFor({ state: 'detached' });
  ok(await nav('Dashboard').isDisabled(), false, 'corrected in the other window: the report can be opened again');
  // An imported settings file.
  await nav('Configuration').click();
  const file = { name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ EUC: ['Alex Example'], System: ['alex example'], Network: [] })) };
  await asked(() => L('.app-content input[type="file"]').setInputFiles(file));
  await nav('Rules').click();
  await L('button').getByText(OPEN_REPORT).click();
  match([await heading(), await notices()].join(), /Engineer Selection[^]*one team/, 'after an import as well');
  await load(GOOD);
  match([await heading(), await notices()].join(), /Engineer Selection[^]*one team/, 'and for the next file');
  ok(await shown(), 0, 'in all this time no report was on the page, not even for a moment');
  if (target === 'app') {
    await page.locator('.shared-file input[type="file"]').setInputFiles({ name: 'shared.csv', mimeType: 'text/csv', buffer: Buffer.from(GOOD) });
    await page.waitForFunction(() => document.querySelector('.tool-tab-badge')?.textContent === '!');
    match(await page.locator('.tool-tab-badge').first().getAttribute('title'), /Engineer Selection/, 'the tab says so too');
  }
  // The link that opens the sample report directly.
  const sample = await profile.open('whatsapp', target, { now: NOW, query: '?demo=1' });
  await sample.L('.status-source .status-value').getByText('sample-bmc-export.xlsx').waitFor();
  match(await sample.L('.app-content h2').first().textContent(), /Engineer Selection/, 'and for the sample');
  assert.deepEqual([...second.errors, ...sample.errors], []);
});

job('B14 details of the last report', async ({ L, page, load, counts, setNow, reload, nav }) => {
  const generated = async () => /Generated (\d\d:\d\d)/.exec(await L('.report-image-header').innerText())[1];
  const feedback = () => L('.feedback-control input').evaluateAll((all) => all.map((i) => i.value));
  await load(GOOD);
  await counts();
  ok(await generated(), '10:00', 'B14: first report');
  await L('.feedback-control input').first().fill('4');
  await L('.filter-search input').fill('INC900000001');
  await setNow('2026-12-23T14:30:00+08:00');
  await load(GOOD);
  await counts();
  ok(await generated(), '14:30', 'B14: a new file has its own time');
  ok([await L('.filter-search input').inputValue(), (await counts())[1]], ['', 2], 'B14: and starts without the old filters');
  ok(await feedback(), ['4', '0', '0'], 'B14: feedback stays during the day');
  await setNow('2026-12-23T15:45:00+08:00');
  const [image] = await Promise.all([page.waitForEvent('download'), L('button').getByText('Save as PNG').click()]);
  ok(image.suggestedFilename(), 'BMC_Ticket_Report_2026-12-23.png', 'the file is named after the report day');
  ok(await generated(), '15:45', 'B14: the image shows the time it was made');
  // The page left open until the next morning, then a reload.
  await setNow('2026-12-24T08:00:00+08:00');
  await L('.feedback-control input').first().and(L('[value="0"]')).waitFor();
  ok(await feedback(), ['0', '0', '0'], 'B14: feedback starts at 0 the next day');
  await L('.report-image-header').getByText('Report Date: 24 Dec 2026').waitFor(); // the report day follows the clock too
  await L('.feedback-control input').nth(1).fill('3');
  await reload();
  await load(GOOD);
  await nav('Dashboard').click();
  ok(await feedback(), ['0', '3', '0'], 'B14: and is remembered that day');
  // As the version before B14 saved them: without a date.
  await page.evaluate(() => localStorage.setItem('bmc-report:feedback:v1', JSON.stringify({ EUC: 2, System: 0, Network: 1 })));
  await reload();
  await load(GOOD);
  await nav('Dashboard').click();
  ok(await feedback(), ['0', '0', '0'], 'B14: numbers without a date are not taken for those of today');
});

// Release review of 2026-12-25 (bb4fbe0), finding 14: two clocks, up to a second apart, and an image of the day before.
job('an image made just after midnight', async ({ L, page, load, counts }) => {
  await load(GOOD);
  await counts();
  await L('.feedback-control input').first().fill('4');
  const made = []; page.on('download', (d) => made.push(d.suggestedFilename()));
  // It is midnight, or the computer wakes up, and the button is pressed before the page has noticed.
  await page.evaluate(() => {
    const Clock = Date, later = +new Clock('2026-12-24T00:00:01+08:00');
    window.Date = class extends Clock { constructor(...given) { super(...(given.length ? given : [later])); } static now() { return later; } };
    [...document.querySelectorAll('.dashboard-actions button')].find((b) => /PNG/.test(b.textContent)).click();
  });
  await L('.dashboard-message').getByText('A new day has started, so nothing was exported.').waitFor();
  await L('.report-image-header').getByText('Report Date: 24 Dec 2026').waitFor();
  ok(await L('.feedback-control input').evaluateAll((all) => all.map((i) => i.value)), ['0', '0', '0'], 'the report on screen is for the new day');
  await page.waitForTimeout(1200); // the clock of the page has ticked
  match(await L('.dashboard-message').innerText(), /check it, then export again/, 'the reason stays on screen');
  ok(made, [], 'no image of yesterday');
  await Promise.all([page.waitForEvent('download'), L('button').getByText('Save as PNG').click()]);
  await L('.dashboard-message').getByText('PNG export completed.').waitFor();
  ok(made, ['BMC_Ticket_Report_2026-12-24.png'], 'the next one is for today');
});

job('a feedback number typed just after midnight', async ({ L, page, load, counts }) => {
  await load(GOOD); await counts();
  await L('.feedback-control input').first().fill('4');
  // The page has not noticed the new day yet: yesterday's numbers must not be saved as today's.
  await page.evaluate(() => {
    const Clock = Date, later = +new Clock('2026-12-24T00:00:01+08:00');
    window.Date = class extends Clock { constructor(...given) { super(...(given.length ? given : [later])); } static now() { return later; } };
    const box = document.querySelectorAll('.feedback-control input')[1];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, '3'); box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await L('.report-image-header').getByText('Report Date: 24 Dec 2026').waitFor();
  await L('.feedback-control input').first().and(L('[value="0"]')).waitFor();
  ok(await L('.feedback-control input').evaluateAll((all) => all.map((i) => i.value)), ['0', '0', '0'], 'every number starts at 0 on the new day');
});

job('feedback of the new day while another window has not noticed it', async ({ L, page, load, counts, profile, target }) => {
  // Browsers wake the clock of a window in the background about once a minute.
  await profile.context.addInitScript(() => { const every = window.setInterval; window.setInterval = (run, ms, ...rest) => every(() => { if (!window.checkAsleep) run(...rest); }, ms); });
  const back = await profile.open('whatsapp', target, { now: NOW });
  await load(GOOD); await counts();
  const numbers = () => L('.feedback-control input').evaluateAll((all) => all.map((i) => i.value)), kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('bmc-report:feedback:v1')));
  await L('.feedback-control input').first().fill('4');
  const nextDay = () => { const Clock = Date, later = +new Clock('2026-12-24T00:00:20+08:00'); window.Date = class extends Clock { constructor(...given) { super(...(given.length ? given : [later])); } static now() { return later; } }; };
  await back.page.evaluate(() => { window.checkAsleep = true; }); await back.page.evaluate(nextDay); await page.evaluate(nextDay);
  await L('.report-image-header').getByText('Report Date: 24 Dec 2026').waitFor(); ok(await numbers(), ['0', '0', '0'], 'the window in front shows the new day');
  await L('.feedback-control input').nth(1).fill('7');
  await page.waitForTimeout(700); // the two windows have heard of each other
  ok([await numbers(), await kept()], [['0', '7', '0'], { EUC: 0, System: 7, Network: 0, date: '2026-12-24' }], 'the number stays, and is saved for the new day');
  let saved = 0; await page.exposeFunction('checkSaved', () => { saved += 1; }); await page.evaluate(() => addEventListener('storage', (event) => { if (event.key === 'bmc-report:feedback:v1') window.checkSaved(); }));
  await page.waitForTimeout(500); ok(saved, 0, 'and the windows do not go on answering each other');
  await back.page.evaluate(() => { window.checkAsleep = false; });
  await page.waitForTimeout(1200); ok([await numbers(), (await kept()).System], [['0', '7', '0'], 7], 'also when the other window has noticed the day');
});

job('the message about an export belongs to the report on screen', async ({ L, page, load, counts, setNow }) => {
  const message = async () => (await L('.dashboard-message').count() ? L('.dashboard-message').innerText() : '');
  const save = async () => { await Promise.all([page.waitForEvent('download'), L('button').getByText('Save as PNG').click()]); await L('.dashboard-message').getByText('PNG export completed.').waitFor(); };
  await load(GOOD);
  await counts();
  await save();
  await L('.filter-search input').fill('INC900000001');
  ok(await message(), '', 'gone when a filter changes the report');
  await save();
  await L('.feedback-control input').first().fill('4');
  ok(await message(), '', 'or a feedback number');
  await save();
  await setNow('2026-12-24T08:00:00+08:00');
  await L('.report-image-header').getByText('24 Dec 2026').waitFor();
  await L('.feedback-control input').first().and(L('[value="0"]')).waitFor(); // up to a second later, and that changes the report again
  ok(await message(), '', 'or a new day');
  await save();
  await load(GOOD);
  await counts();
  ok(await message(), '', 'or another file');
  // The report changes while the image is still being made.
  await Promise.all([page.waitForEvent('download'), page.evaluate(() => {
    [...document.querySelectorAll('.dashboard-actions button')].find((b) => /PNG/.test(b.textContent)).click();
    const box = document.querySelector('.filter-search input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, 'INC900000002');
    box.dispatchEvent(new Event('input', { bubbles: true }));
  })]);
  await L('.dashboard-message').getByText(/completed/).waitFor();
  match(await message(), /PNG export completed\. The report has changed since/, 'an image of the report before the change is called that');
});

job('a change that the browser cannot save', async ({ L, page, load, nav, box, notices, config, counts, heading }) => {
  const NOT_SAVED = /could not save[^]*only until this page is closed/;
  const other = GOOD.replace('Ticket ID', 'Ticket No');
  await load(GOOD);
  ok(await notices(), '', 'nothing to say at first');
  // The storage is full to the last character, as pictures in the Email tab can fill it.
  await page.evaluate(() => { let size = 4 << 20, text = ''; while (size >= 1) { try { localStorage.setItem('filler', text + 'x'.repeat(size)); text += 'x'.repeat(size); } catch { size >>= 1; } } });
  await nav('Engineer Selection').click();
  await L('summary').getByText('Advanced').click();
  await box('EUC aliases').fill('Alex Example\nPat Example');
  await box('EUC aliases').blur();
  await L('.report-notice').waitFor();
  match(await notices(), NOT_SAVED, 'the screen says so');
  await counts();
  match(await notices(), NOT_SAVED, 'and so does the report');
  await load(other);
  await L('.app-content .panel').filter({ hasText: 'Ticket ID' }).locator('select').selectOption('Ticket No');
  await load(other);
  match(await heading(), /Report Dashboard/, 'a column picked by hand counts for the next file, too, while the page is open');
  await page.evaluate(() => localStorage.removeItem('filler'));
  await nav('Column Mapping').click();
  await L('button').getByText('Save Mapping').click();
  await L('summary').getByText('Advanced').click();
  await box('System aliases').fill('Sam Example\nChris Example');
  await box('System aliases').blur();
  await L('.report-notice').waitFor({ state: 'detached' });
  ok((await config()).teams, { EUC: ['Alex Example', 'Pat Example'], System: ['Sam Example', 'Chris Example'], Network: [] }, 'when there is room again, the next change saves everything');
});

job('the starter files', async ({ L, nav }) => {
  await nav('Configuration').click();
  const links = L('.app-content a[download]');
  const files = await links.evaluateAll((all) => Promise.all(all.map(async (a) => { const answer = await fetch(a.href); return [a.pathname.split('/').at(-1), answer.status]; })));
  ok(files, [['default-team-mapping.json', 200], ['default-rules.json', 200], ['sample-bmc-export.xlsx', 200]], 'all three load');
});

job('B16 engineers without tickets, and an older export', async ({ load, counts, notices, setNow }) => {
  await load(csv([row('INC900000001', 'Assigned')]));
  await counts();
  match(await notices(), /No tickets in this file for: Sam Example/, 'B16: the engineer is named');
  ok(/submitted or resolved today/.test(await notices()), false, 'D3: today has activity');
  await setNow('2026-12-24T09:00:00+08:00');
  await load(GOOD);
  await counts();
  match(await notices(), /no ticket submitted or resolved today/, 'D3: an export without activity today is reported');
  ok(/No tickets in this file for/.test(await notices()), false, 'B16: everyone has tickets now');
});

job('what the image says', async ({ L, load, counts }) => {
  // Every figure is different, so a figure in the wrong place is seen. The image itself is only compared on the developer's computer.
  const many = (n, status, text, who, closed = '', submitted = '2026-12-01') => Array.from({ length: n }, () => [`SRV9000${String(serial += 1).padStart(5, '0')}`, who, status, 'Service Request', text, submitted, closed, 'EXAMPLE_EUC']);
  let serial = 0;
  await load(csv([
    ...many(1, 'Pending', 'onboarding', 'Alex Example'), ...many(2, 'Pending', 'offboarding', 'Alex Example'),
    ...many(3, 'Pending', 'x', 'Alex Example'), ...many(4, 'In Progress', 'x', 'Alex Example'), ...many(5, 'Waiting', 'x', 'Alex Example'), ...many(6, 'On Hold', 'x', 'Alex Example'),
    ...many(7, 'Closed', 'x', 'Alex Example', '2026-12-23'), ...many(8, 'Closed', 'x', 'Alex Example', '2026-12-02', '2026-12-23'), ...many(9, 'Pending', 'x', 'Sam Example'),
  ]));
  await counts();
  await L('.feedback-control input').first().fill('11');
  const text = async (selector) => (await L(selector).allInnerTexts()).map((t) => t.replace(/\s*\n\s*/g, ' ').trim());
  ok((await text('.excel-summary-body')).slice(0, 2), ['Total: 3 tickets 1 - Onboarding 2 - Offboarding Total: 18 tickets 3 - Pending 4 - Work in Progress 5 - Waiting User Reply 6 - On Hold', 'Total: 0 tickets 0 - Onboarding 0 - Offboarding Total: 9 tickets 9 - Pending 0 - Work in Progress 0 - Waiting User Reply 0 - On Hold'], 'the breakdown of each team');
  const labels = (n) => L('.excel-chart-panel').nth(n).locator('.recharts-label-list text').allTextContents();
  ok([await labels(0), await labels(1)], [['8', '0', '0'], ['3', '18', '7', '0', '9', '0', '0', '0', '0']], 'both charts');
  ok(await L('.excel-input-table tbody tr').allInnerTexts().then((rows) => rows.map((r) => r.split(/\s+/).filter(Boolean))), [['8', '0', '0'], ['11', '0', '0']], 'New Tickets and Feedback');
  match(await L('.report-image-header').innerText(), /Report Date: 23 Dec 2026[^]*Report date: 2026-12-23/, 'the day');
  await L('.filter-control:has(label:text-is("Team")) select').selectOption('System');
  match(await L('.report-image-header').innerText(), /Team: System/, 'a filtered image says so');
  ok((await L('.excel-pending-table tbody td').allTextContents()).map(Number), [0, 0, 0, 0, 9, 0, 0, 0, 0], 'and shows that team only');
}, saved({ statuses: { ...STATUSES, 'Waiting User Reply': ['waiting'] } }));

job('items to review', async ({ L, load }) => {
  const pill = () => L('.review-pill').innerText();
  await load(GOOD);
  match(await pill(), /^Validation clear/, 'nothing to review');
  await load(csv([row('INC900000001', 'Assigned'), row('INC900000004', 'Pending', 'soon', 'Sam Example')]));
  match(await pill(), /^1 items to review/, 'an unreadable date is counted');
  await load(csv([row('INC900000001', 'Assigned'), row('inc900000001', 'Pending'), row('INC900000004', 'Pending', '', 'Sam Example')]));
  match(await pill(), /^1 items to review/, 'a repeated Ticket ID is counted');
});

job('Engineer Selection', async ({ L, load, nav, config, box }) => {
  await load(csv([...GOOD.trim().split('\n').slice(1).map((l) => l.split(',')), row('INC900000005', 'Pending', '', 'Pat Example')]));
  await nav('Engineer Selection').click();
  await L('.app-content').getByLabel('Add engineer to Network').selectOption('Pat Example');
  ok((await config()).teams, { EUC: ['Alex Example'], System: ['Sam Example'], Network: ['Pat Example'] }, 'the engineer goes to the chosen team');
  await L('button').and(L('[aria-label="Remove Pat Example"]')).click();
  ok((await config()).teams.Network, [], 'and the x takes the engineer out again');
  // One engineer, one team, whatever the capitals: no report until it is settled.
  await L('summary').getByText('Advanced').click();
  await box('System aliases').fill('Sam Example\nALEX example');
  await box('System aliases').blur();
  match(await L('.app-content').innerText(), /appear in multiple team lists: ALEX example/, 'an engineer in two teams is named');
  ok(await nav('Dashboard').isDisabled(), true, 'and there is no report');
});

job('a complete backup', async ({ L, load, nav, asked, config, counts, page }) => {
  await load(GOOD);
  const backup = (more) => () => L('.app-content input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, exportedAt: NOW, config: saved()[CONFIG], columnMapping: { ...COLUMNS, status: 'State' }, columnChoices: { status: 'State' }, feedback: { EUC: 4, System: 0, Network: 0 }, ...more })) });
  await nav('Configuration').click();
  match(await asked(backup()), /Imported: engineers \(2\), status rules, category rules, columns, feedback numbers\./, 'the message names every part');
  ok((await counts()).slice(0, 3), [0, 2, 1], 'the columns of the loaded file stay');
  ok(await L('.feedback-control input').first().inputValue(), '4', 'the feedback numbers are there');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('bmc-report:column-choices:v1')).status), 'State', 'and the chosen columns');
  await nav('Configuration').click();
  match(await asked(backup({ exportedAt: '2026-12-20T10:00:00+08:00' })), /belong to another day and were left out/, 'what was left out is said');
  match(await asked(backup({ config: { ...saved()[CONFIG], teams: { EUC: [], System: [], Network: [] } } }), false), /has no engineers/, 'a backup without engineers asks first');
  ok((await config()).teams.EUC, ['Alex Example'], 'and Cancel keeps them');
});

job('B24 feedback numbers in two windows', async ({ L, load, counts, profile, target }) => {
  await load(GOOD); await counts();
  const tab = await profile.open('whatsapp', target, { now: NOW }), second = { ...tab, ...tools(tab) };
  await second.load(GOOD); await second.counts();
  await second.L('.feedback-control input').first().fill('2');
  await L('.feedback-control input').first().and(L('[value="2"]')).waitFor();
  await L('.feedback-control input').nth(1).fill('3');
  await second.L('.feedback-control input').nth(1).and(second.L('[value="3"]')).waitFor();
  ok(await second.L('.feedback-control input').evaluateAll((all) => all.map((i) => i.value)), ['2', '3', '0'], 'both numbers are kept');
});

job('B24 two windows', async ({ L, load, counts, nav, box, config, profile, target }) => {
  await load(GOOD);
  const tab = await profile.open('whatsapp', target, { now: NOW });
  const second = { ...tab, ...tools(tab) };
  await second.nav('Rules').click();
  await second.box('Closed').fill('closed\nresolved\nassigned');
  await second.box('Closed').blur();
  await nav('Rules').click();
  await L('.app-content').getByText('Status normalization').waitFor();
  ok(await box('Closed').inputValue(), 'closed\nresolved\nassigned', 'B24: the first window shows the new rule');
  await box('Pending').fill('pending');
  await box('Pending').blur();
  const { statuses } = await config();
  ok([statuses.Closed, statuses.Pending], [['closed', 'resolved', 'assigned'], ['pending']], 'B24: both changes are kept');
  // Another window's file must not change the columns of this report.
  await second.load(csv([['1', 'Alex Example', 'Pending', 'x', 'y', '2026-12-23', '']], ['Ticket No', 'Engineer', 'Status', 'Kind', 'Summary', 'Created', 'Closed Date']));
  ok((await counts())[2], 1, 'B24: columns stay with the file in each window');
  assert.deepEqual(second.errors, []);
});

for (const target of ['standalone', 'app']) jobs.push([`B24 two Survey windows (${target})`, async () => {
  const profile = await site.profile();
  const [first, second] = [await profile.open('survey', target), await profile.open('survey', target)];
  const type = async (tab, id, value) => { await tab.L(id).evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, value); };
  await second.L('#draftLink').waitFor({ state: 'attached' }); await first.L('#draftLink').waitFor({ state: 'attached' });
  await type(second, '#draftLink', 'https://example.com/new-form');
  // The draft of another window is offered, not taken over by itself: with two customers that mixed their texts
  // (release review of 2026-12-24, finding 1; the rest is in verify-survey-recipients.mjs).
  await first.L('#editDraft').click(); await first.L('#draftDialog .use-other-draft').click(); await first.L('#draftDone').click();
  await type(first, '#draftSubject', 'Fictional subject');
  const draft = () => first.F().evaluate(() => JSON.parse(localStorage.getItem('bmc-customer-survey:settings:v1')).draft);
  ok([(await draft()).link, (await draft()).subject], ['https://example.com/new-form', 'Fictional subject'], 'B24: both Survey changes are kept');
  ok(await first.L('#draftLink').inputValue(), 'https://example.com/new-form', 'B24: the first Survey window uses the new link');
  // Group ticks saved in one window survive a change in the other.
  await second.L('#ticketSample').click(); await second.L('[data-group="NCC_EUC"]').check();
  await type(first, '#draftSubject', 'Another subject');
  ok(await first.F().evaluate(() => JSON.parse(localStorage.getItem('bmc-customer-survey:settings:v1')).groups), ['NCC_EUC'], 'B24: the group ticks of the other window are kept');
  assert.deepEqual([...first.errors, ...second.errors], []);
  await profile.close();
}]);

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs, 5); } finally { await site.close(); }
console.log(`PASS: ${checks} WhatsApp settings and import checks (original page and in the app), and Survey settings in two windows`);
