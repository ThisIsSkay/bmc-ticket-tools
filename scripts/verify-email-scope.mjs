// Email Reports browser check (audit batch 2): the scope, dates and settings behind the customer
// figures only change when someone changes them. B05, B08, B09, B20 and B24; F3, F4, F7 to F9,
// F13, F18, F20 to F22 of the review of 2026-12-24, and F7 of its architecture part.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-email-scope.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inParallel, openSite } from './lib/site.mjs';

const KEY = 'bmc-daily-email-report:settings:v1';
const HEAD = 'Submit Date,Resolved Date,Last Modified Date,Ticket ID,Description,Status,Incident Type,Assigned Engineer,Assigned Group,Contract Number,Priority';
// [submitted, resolved, id, status, group, contract, last modified]
const csv = (...rows) => [HEAD, ...rows.map(([created, resolved, id, status, group, contract = 'CN-EXAMPLE-A', modified = created]) => `${created},${resolved},${modified},${id},Fictional ticket,${status},Incident,Alex Example,${group},${contract},Low`)].join('\n') + '\n';
const EUC = ['2026-11-10', '', 'INC900000001', 'Assigned', 'EXAMPLE_EUC'];
const NET = ['2026-11-10', '', 'INC900000002', 'Pending', 'EXAMPLE_NETWORK'];
const SRV = ['2026-11-10', '', 'SRV900000003', 'Pending', 'EXAMPLE_EUC'];
const DONE = ['2026-11-09', '2026-11-10', 'INC900000004', 'Resolved', 'EXAMPLE_EUC'];

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const tools = ({ page, L, F }) => {
  let uploads = 0;
  const file = async (selector, name, body, mimeType) => L(selector).setInputFiles({ name, mimeType, buffer: Buffer.from(body) });
  return {
    load: async (body) => {
      const name = `fictional-${uploads += 1}.csv`;
      await file('#fileInput', name, body, 'text/csv');
      await F().waitForFunction((n) => document.getElementById('fileLabel').textContent === n, name);
    },
    mode: (value) => L('#reportContent').selectOption(value),
    day: async (box, value) => { await L(box).fill(value); await L(box).dispatchEvent('change'); },
    /** Selects this contract only, or all contracts. */
    contract: async (name) => {
      await L('#contractSelection').click();
      await L('#allContracts').setChecked(!name);
      if (name) for (const box of await L('#contractChoices input').all()) await box.setChecked(await box.getAttribute('value') === name);
      await page.keyboard.press('Escape');
    },
    email: () => F().evaluate(() => document.getElementById('emailFrame').srcdoc.replace(/&#8203;/g, '')),
    total: () => L('#outstandingTotal').textContent(),
    saved: () => F().evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY),
    /** Ticks only these assigned groups. */
    groups: async (...names) => {
      if (await L('#allPendingGroups').isChecked()) await L('#allPendingGroups').uncheck();
      for (const box of await L('#pendingGroups input').all()) await box.setChecked(names.includes(await box.getAttribute('value')));
    },
    ticked: () => F().evaluate(() => (document.getElementById('allPendingGroups').checked ? 'all' : [...document.querySelectorAll('#pendingGroups input:checked')].map((i) => i.value))),
    settings: async (action) => {
      await L('#settingsBtn').click();
      const result = await action();
      if (await L('#modal').isVisible()) await L('#modalClose').click();
      return result;
    },
    exported: async () => {
      const [download] = await Promise.all([page.waitForEvent('download'), L('#exportSettings').click()]);
      return JSON.parse(readFileSync(await download.path(), 'utf8'));
    },
    imported: async (backup) => { await file('#importSettings', 'backup.json', JSON.stringify(backup), 'application/json'); await F().waitForFunction(() => document.getElementById('importSettings').value === ''); }, // emptied last
  };
};

const jobs = [];
const job = (name, action, options) => { for (const target of ['standalone', 'app']) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile();
  const tab = await profile.open('email', target, options);
  await action({ ...tab, ...tools(tab), profile, target });
  assert.deepEqual(tab.errors, [], `${name}: page errors`);
  await profile.close();
}]); };

job('B05 export settings without a file', async ({ L, load, mode, groups, total, reload, settings, exported, imported, saved }) => {
  await load(csv(EUC, NET, SRV, DONE));
  await mode('pending');
  await L('#pendingTypes').selectOption(['Service Request']);
  await groups('EXAMPLE_EUC');
  await L('#eventFilter').selectOption('include');
  await L('#saveReportSetup').click();
  const scope = (await saved()).reportSetup;
  ok([scope.types, scope.groups, scope.events], [['Service Request'], ['EXAMPLE_EUC'], 'include'], 'B05: the scope to keep');
  await reload();
  const backup = await settings(exported);
  ok(backup.settings.reportSetup, scope, 'B05: the backup holds the saved scope');
  ok((await saved()).reportSetup, scope, 'B05: the browser keeps the saved scope');
  await load(csv(EUC, NET, SRV, DONE));
  ok(await total(), '1', 'B05: the next report uses the saved scope');
  match(await L('#setupStatus').textContent(), /^Saved setup$/, 'B05: status');
  // Another control used before a file is loaded must not widen the scope either.
  await reload();
  await L('#eventFilter').selectOption('exclude');
  await load(csv(EUC, NET, SRV, DONE));
  ok(await total(), '1', 'B05: a change made before loading a file keeps the other choices');
  // A backup made with a report on screen still records what the screen shows.
  await L('#allPendingTypes').check();
  const screen = await settings(exported);
  ok([screen.settings.reportSetup.types, screen.settings.reportSetup.groups], [null, ['EXAMPLE_EUC']], 'B05: with a report loaded the backup follows the screen');
  await settings(() => imported(backup));
  ok(await total(), '1', 'B05: importing the backup restores the scope');
});

job('B08 reporting date nobody chose', async ({ L, load, mode, saved, setNow, reload }) => {
  await mode('monthly');
  await load(csv(EUC, NET));
  ok(await L('#asAt').inputValue(), '2026-11-30', 'B08: today by default');
  ok(await L('#asAtNote').isVisible(), false, 'B08: no notice for today');
  await L('#pendingStatuses').selectOption(['Assigned', 'Pending']);
  await L('#pendingTypes').selectOption(['Incident']);
  await setNow('2026-12-31T09:00:00+08:00');
  await reload();
  await load(csv(EUC, NET));
  ok(await L('#asAt').inputValue(), '2026-12-31', 'B08: a new month uses the new date');
  match(await L('#previewSubject').textContent(), /2026-12-31/, 'B08: subject date');
  // A page left open until the next day also moves on when a new file is loaded.
  await setNow('2027-01-01T09:00:00+08:00');
  await load(csv(EUC, NET));
  ok(await L('#asAt').inputValue(), '2027-01-01', 'B08: the page was left open overnight');
  // A date someone chose is kept, and the page says so.
  await L('#asAt').fill('2026-12-15'); await L('#asAt').dispatchEvent('change');
  await reload();
  await load(csv(EUC, NET));
  ok(await L('#asAt').inputValue(), '2026-12-15', 'B08: a chosen date is kept');
  match(await L('#asAtNote').innerText(), /2026-12-15, not today \(2027-01-01\)/, 'B08: notice for a kept date');
  await L('#asAtToday').click();
  ok([await L('#asAt').inputValue(), await L('#asAtNote').isVisible()], ['2027-01-01', false], 'B08: Use today');
  ok((await saved()).monthlyAsAt || '', '', 'B08: monthly goes back to following today');
  await mode('pending');
  ok(await L('#asAt').inputValue(), '', 'B08: the outstanding report still starts without a date');
}, { now: '2026-11-30T07:30:00+08:00' }); // before 08:00 it is still the day before in UTC

job('B09 assigned groups', async ({ L, load, mode, groups, ticked, total, settings, exported, imported }) => {
  await mode('pending');
  await load(csv(EUC, NET, SRV));
  const allGroups = await settings(exported);
  // Case 1: a chosen group is missing from one file.
  await groups('EXAMPLE_EUC', 'EXAMPLE_NETWORK');
  await L('#saveReportSetup').click();
  await load(csv(EUC));
  match(await L('#exportScope').textContent(), /missing from this export: EXAMPLE_NETWORK/, 'B09: the missing group is named');
  await L('#downloadHtml').click();
  match(await L('#toast').textContent(), /missing from this export: EXAMPLE_NETWORK/, 'B09: and it stops the export');
  ok(await L('#scopeDialog').evaluate((d) => d.open), false, 'B09: so nothing is asked either');
  await L('#pendingTypes').selectOption(['Incident']);
  ok(await ticked(), ['EXAMPLE_EUC', 'EXAMPLE_NETWORK'], 'B09: another filter keeps the missing group');
  await load(csv(EUC, NET));
  ok(await total(), '2', 'B09: the group counts again when it returns');
  ok(/missing from this export/.test(await L('#exportScope').textContent()), false, 'B09: no message once it is back');
  // The message can be answered by unticking the group.
  await load(csv(EUC));
  await L('#pendingGroups input[value="EXAMPLE_NETWORK"]').uncheck();
  ok(/missing from this export/.test(await L('#exportScope').textContent()), false, 'B09: unticking the group clears the message');
  // Case 3: a new group nobody ticked.
  await load(csv(EUC, NET, ['2026-11-11', '', 'INC900000009', 'Pending', 'EXAMPLE_NEW']));
  match(await L('#newScopeValues').textContent(), /EXAMPLE_NEW \(1\)/, 'B09: tickets in groups that are not ticked are reported');
  ok(await total(), '1', 'B09: and stay out of the report');
  // Case 4: a backup saved with All groups.
  await settings(() => imported(allGroups));
  ok([await ticked(), await total()], ['all', '3'], 'B09: a backup with All groups selects all groups');
  // A backup with no saved scope means the default scope.
  await groups('EXAMPLE_EUC');
  const { reportSetup, ...plain } = allGroups.settings;
  assert.ok(reportSetup);
  await settings(() => imported({ version: 1, settings: plain }));
  ok([await ticked(), await total()], ['all', '3'], 'B09: a backup without a scope selects all groups');
  // Case 2: the daily report's single group.
  await mode('daily');
  await L('#groupFilter').selectOption('EXAMPLE_NETWORK');
  await load(csv(EUC, SRV));
  ok(await L('#groupFilter').inputValue(), 'EXAMPLE_NETWORK', 'B09: the daily group stays selected');
  ok(await L('#uniqueCount').textContent(), '0', 'B09: other groups are not counted in');
  match(await L('#fileWarning').innerText(), /EXAMPLE_NETWORK has no tickets in this export/, 'B09: daily notice');
  await load(csv(EUC, NET));
  ok([await L('#groupFilter').inputValue(), await L('#uniqueCount').textContent()], ['EXAMPLE_NETWORK', '1'], 'B09: and works with the next file');
  ok(await L('#fileWarning').isVisible(), false, 'B09: no notice then');
  await mode('pending');
  ok(await total(), '2', 'the group chosen for the daily report does not narrow the outstanding one');
  await mode('daily');
  // Monitoring tickets (EVT) count only when they are included.
  await L('#groupFilter').selectOption('All');
  await load(csv(EUC, ['2026-11-10', '', 'EVT900000010', 'Assigned', 'EXAMPLE_EUC']));
  const withoutEvents = await L('#uniqueCount').textContent();
  await L('#eventFilter').selectOption('include');
  ok([withoutEvents, await L('#uniqueCount').textContent()], ['1', '2'], 'EVT tickets are left out unless included');
});

job('B20 daily email for a past date', async ({ L, load, email }) => {
  await load(csv(EUC, NET, DONE, ['2026-11-12', '', 'INC900000008', 'Assigned', 'EXAMPLE_EUC']));
  ok(/Outstanding at export/.test(await email()), false, 'B20: the latest date needs no label');
  await L('#dateInput').fill('2026-11-10'); await L('#dateInput').dispatchEvent('change');
  match(await email(), />Outstanding at export</, 'B20: past date');
  match(await L('#reportCaption').textContent(), /outstanding is counted at the time of the export/i, 'B20: on the page');
});

job('F3 a past date for one customer', async ({ L, load, day, contract, email }) => {
  // On 10 November customer A had two open tickets; one was cancelled the day after. Customer B is active later.
  const open = ['2026-11-10', '', 'INC900000001', 'Assigned', 'EXAMPLE_EUC'], cancelled = ['2026-11-10', '', 'INC900000002', 'Cancelled', 'EXAMPLE_EUC', 'CN-EXAMPLE-A', '2026-11-11'];
  await load(csv(open, cancelled, ['2026-11-12', '', 'INC900000003', 'Assigned', 'EXAMPLE_NETWORK', 'CN-EXAMPLE-B']));
  await contract('CN-EXAMPLE-A');
  await day('#dateInput', '2026-11-10');
  match(await email(), />Outstanding at export</, 'F3: later activity of another customer proves that the export is later');
  match(await L('#reportCaption').textContent(), /outstanding is counted at the time of the export/i, 'F3: on the page');
  await load(csv(open, cancelled));
  await day('#dateInput', '2026-11-10');
  match(await email(), />Outstanding at export</, 'F3: a later Last Modified Date proves it too');
  await day('#dateInput', '2026-11-11');
  ok(/Outstanding at export/.test(await email()), false, 'F3: the day of the last change needs no label');
});

job('F4 a date chosen for Outstanding', async ({ L, load, mode, day, reload, settings, exported, imported }) => {
  const monthly = async () => [await L('#asAt').inputValue(), await L('#previewSubject').textContent()], today = ['2026-12-24', 'Monthly pending tickets — 2026-12-24'];
  await load(csv(EUC, NET));
  await mode('pending'); await day('#asAt', '2026-12-10');
  await mode('monthly');
  ok(await monthly(), today, 'F4: Monthly uses today');
  await reload(); await load(csv(EUC, NET));
  ok(await monthly(), today, 'F4: also after opening the page again');
  const backup = await settings(exported);
  delete backup.settings.monthlyAsAt;
  await settings(() => imported(backup));
  ok([...await monthly(), backup.settings.asAt], [...today, '2026-12-10'], 'F4: and after importing a backup');
}, { now: '2026-12-24T09:00:00+08:00' });

job('F9 a page left open overnight', async ({ page, L, F, load, mode, day, contract, setNow }) => {
  let downloads = 0; page.on('download', () => { downloads += 1; });
  const subject = () => L('#previewSubject').innerText(), waiting = (date) => L('#toast').getByText(`now as at ${date}`).waitFor();
  await load(csv(EUC, [...NET, 'CN-EXAMPLE-B']));
  await mode('monthly'); await contract('CN-EXAMPLE-A');
  match(await subject(), /2026-12-30/, 'F9: the first day');
  await setNow('2026-12-31T08:30:00+08:00');
  await L('#downloadHtml').click(); await waiting('2026-12-31');
  match(await subject(), /2026-12-31/, 'F9: the report moves on to today before it is exported');
  const [download] = await Promise.all([page.waitForEvent('download'), L('#downloadHtml').click()]);
  ok([download.suggestedFilename(), downloads], ['BMC_Monthly_Pending_2026-12-31.html', 1], 'F9: only the report that was on screen is exported');
  // Midnight passes while the question about the customer is open.
  await contract('');
  await L('#downloadHtml').click();
  await setNow('2027-01-01T00:01:00+08:00');
  await L('#scopeOk').click(); await waiting('2027-01-01');
  ok([await subject(), downloads], ['Monthly pending tickets — 2027-01-01', 1], 'F9: the answer was about yesterday’s report');
  // Coming back to the page is enough.
  const back = () => F().evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await setNow('2027-01-02T08:30:00+08:00'); await back();
  match(await subject(), /2027-01-02/, 'F9: a page that becomes visible again shows today');
  await day('#asAt', '2026-12-15');
  await setNow('2027-01-03T08:30:00+08:00'); await back();
  ok([await subject(), await L('#asAtNoteText').innerText()], ['Monthly pending tickets — 2026-12-15', 'Using 2026-12-15, not today (2027-01-03).'], 'F9: a chosen date stays, and the notice follows the day');
}, { now: '2026-12-30T17:00:00+08:00' });

job('B24 two windows', async ({ L, F, load, profile, target, saved, settings }) => {
  const to = async (tab, value) => { await tab.L('#settingsBtn').click(); await tab.L('#toInput').fill(value); await tab.L('#saveSettings').click(); await tab.L('#modal').waitFor({ state: 'hidden' }); };
  await load(csv(EUC, NET));
  await to({ L }, 'old@example.com');
  const second = await profile.open('email', target);
  await to(second, 'new@example.com');
  await L('#emailVariant').selectOption('C');
  ok([(await saved()).to, (await saved()).emailVariant], ['new@example.com', 'C'], 'B24: both changes are kept');
  ok(await L('#previewTo').innerText(), 'old@example.com', 'B24: the report in the first window keeps its own address (F1)');
  ok(await settings(() => L('#toInput').inputValue()), 'new@example.com', 'B24: its Email settings show the one saved last');
  // Settings left open in one window while the other saves.
  await L('#settingsBtn').click();
  await to(second, 'newest@example.com');
  await F().waitForFunction(() => document.getElementById('toInput').value === 'newest@example.com');
  await L('#ccInput').fill('copy@example.com');
  await L('#saveSettings').click();
  match(await L('#scopeText').innerText(), /^To: newest@example\.com \(this report uses old@example\.com now\)\.\n\n/, 'F23: the address of the other window is asked about, the edited box is not');
  await L('#scopeOk').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([(await saved()).to, (await saved()).cc], ['newest@example.com', 'copy@example.com'], 'B24: only the edited box is saved');
  // Bcc and the monthly subject are saved, shown again and used; a damaged Bcc address is refused.
  await L('#settingsBtn').click();
  await L('#bccInput').fill('hidden@example.com');
  await L('#monthlySubjectInput').fill('Fictional month {date}');
  await L('#saveSettings').click();
  ok([(await saved()).cc, (await saved()).bcc, (await saved()).monthlySubject], ['copy@example.com', 'hidden@example.com', 'Fictional month {date}'], 'Cc, Bcc and monthly subject are saved');
  ok(await settings(() => L('#bccInput').inputValue()), 'hidden@example.com', 'the window shows the saved Bcc');
  ok([await L('#previewTo').textContent(), await L('#previewCc').textContent()], ['newest@example.com', 'copy@example.com'], 'the preview names the recipients');
  await L('#settingsBtn').click();
  await L('#bccInput').fill('not an address');
  await L('#saveSettings').click();
  match(await L('#settingsStatus').textContent(), /^Not an email address: Bcc /, 'a damaged Bcc address is refused');
  await L('#modalClose').click();
  // A scope saved in one window survives any change made in the other.
  const other = tools(second);
  await other.load(csv(EUC, SRV));
  await second.L('#reportContent').selectOption('pending');
  await second.L('#pendingTypes').selectOption(['Incident']);
  await second.L('#saveReportSetup').click();
  await L('#emailVariant').selectOption('D');
  ok([(await saved()).emailVariant, (await saved()).reportSetup?.types], ['D', ['Incident']], 'B24: the scope saved in the other window is kept');
  // What each window shows on screen stays its own.
  await second.L('#reportContent').selectOption('monthly');
  ok(await L('#reportContent').inputValue(), 'daily', 'B24: the report type on screen does not switch by itself');
  await L('#reportContent').selectOption('pending');
  ok(await second.L('#reportContent').inputValue(), 'monthly', 'B24: in either window');
  assert.deepEqual(second.errors, []);
});

job('F7 a backup leaves the saved scope alone', async ({ L, load, mode, contract, saved, settings, exported }) => {
  await load(csv(EUC, [...NET, 'CN-EXAMPLE-B']));
  await mode('pending'); await contract('CN-EXAMPLE-A');
  await L('#saveReportSetup').click();
  await contract('CN-EXAMPLE-B');
  const backup = await settings(exported);
  ok(backup.settings.reportSetup.contracts, ['CN-EXAMPLE-B'], 'F7: the file has the scope on screen');
  ok([(await saved()).reportSetup.contracts, await L('#setupStatus').innerText()], [['CN-EXAMPLE-A'], 'Unsaved scope changes'], 'F7: the saved scope stays');
});

job('F18 a file that cannot be used', async ({ L, load }) => {
  const choose = async (name, body) => { await L('#fileInput').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(body) }); await L('#fileWarning').getByText(name).waitFor(); return L('#fileWarning').innerText(); };
  match(await choose('headings.csv', `${HEAD}\n`), /^Could not read headings\.csv: It has column headings but no tickets\.$/, 'F18: headings only, with nothing loaded before');
  ok(await L('#result').isVisible(), false, 'F18: there is no report');
  await load(csv(EUC, NET));
  const twice = (name) => csv(EUC).split('\n').map((line, i) => (line ? `${line},${i ? 'other' : name}` : line)).join('\n');
  for (const [name, body, reason] of [
    ['no-tickets.csv', `${HEAD}\n`, 'It has column headings but no tickets.'],
    ['no-status.csv', csv(EUC).replace('Status', 'State'), 'There is no column for Status.'],
    ...['Contract Number', 'Assigned Group', 'Last Modified Date', 'Status'].map((heading, i) => [`twice-${i}.csv`, twice(heading), `The heading ${heading} appears more than once.`]),
  ]) {
    const said = await choose(name, body);
    ok([said.includes(`Could not read ${name}: ${reason}`), said.endsWith('The report below still uses fictional-1.csv.')], [true, true], `F18 ${name}: the reason, and which file the report uses (${said})`);
    ok([await L('#fileLabel').innerText(), await L('#uniqueCount').innerText(), await L('#copyHtml').isEnabled()], ['fictional-1.csv', '2', true], `F18 ${name}: the report stays and can be exported`);
  }
  await load(csv(EUC));
  ok([await L('#uniqueCount').innerText(), await L('#fileWarning').isVisible()], ['1', false], 'F18: the next good file replaces it');
});

job('F20 Clear saved scope', async ({ L, load, mode, day, total, saved, reload, settings, exported, imported }) => {
  const file = csv(EUC, ['2026-11-10', '', 'EVT900000005', 'Assigned', 'EXAMPLE_EUC']), seen = async () => [await total(), await L('#eventFilter').inputValue(), await L('#asAt').inputValue()];
  await load(file);
  await mode('pending'); await day('#asAt', '2026-11-20');
  await L('#eventFilter').selectOption('include');
  await L('#saveReportSetup').click();
  ok(await seen(), ['2', 'include', '2026-11-20'], 'F20: the saved scope includes monitoring');
  await L('#resetSetup').click();
  ok(await seen(), ['1', 'exclude', '2026-11-20'], 'F20: cleared, except the date, which has its own control');
  match(await L('#toast').innerText(), /all contracts, groups, types and statuses, without monitoring \(EVT\).*The date stays/, 'F20: the page says what was cleared');
  await reload(); await load(file);
  ok(await seen(), ['1', 'exclude', '2026-11-20'], 'F20: the same after opening the page again');
  // A backup without a scope means the default scope, also for monitoring.
  const { settings: { reportSetup, ...plain } } = await settings(exported);
  assert.ok(reportSetup);
  await L('#eventFilter').selectOption('include');
  await settings(() => imported({ version: 1, settings: plain }));
  ok([(await seen())[1], 'reportSetup' in await saved()], ['exclude', false], 'F20: also after importing a backup without a scope');
});

job('F21 a settings file that cannot be used', async ({ L, F, load, mode, total, saved, reload, settings, exported, imported, errors }) => {
  await load(csv(EUC, NET));
  await L('#settingsBtn').click(); await L('#toInput').fill('own@example.com'); await L('#saveSettings').click();
  const good = await settings(exported), before = await saved();
  const setup = { groups: null, types: null, statuses: null, contracts: null, events: 'exclude' };
  for (const [what, change, reason] of [
    ['a wrong address', { to: 'Alex Example <alex@example.com>; jamie@example,com; sam@example.com' }, /Alex Example <alex@example\.com>/],
    ['a damaged scope', { to: 'new@example.com', reportSetup: { ...setup, types: {} } }, /reportSetup/],
    ['a damaged signature', { to: 'new@example.com', signatures: [null] }, /signatures/],
  ]) {
    await F().evaluate(() => { document.getElementById('toast').replaceChildren(); });
    await settings(() => imported({ version: 1, settings: { ...good.settings, ...change } }));
    match(await L('#toast').innerText(), reason, `F21, ${what}: the reason is named`);
    match(await L('#toast').innerText(), /not used[\s\S]*Nothing was changed/, `F21, ${what}: and what it means`);
    ok([await saved(), await L('#previewTo').innerText()], [before, 'own@example.com'], `F21, ${what}: nothing is changed`);
  }
  // Damaged settings that an older version has stored do not lock the page.
  await F().evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify({ ...before, bcc: {}, signatures: [null, ...before.signatures], reportSetup: { ...setup, types: {}, contracts: ['CN-EXAMPLE-A'] } })]);
  await reload(); await load(csv(EUC, NET));
  await mode('pending');
  ok([await total(), await L('#contractSelection').innerText(), await L('#previewTo').innerText()], ['2', 'All contracts', 'own@example.com'], 'architecture F7: the page works, with the default scope and everything that is readable');
  ok(await settings(() => L('#profileName').inputValue()), before.signatures[0].name, 'architecture F7: and Email settings open');
  await L('#pendingOrder').selectOption('oldest');
  ok((await saved()).pendingOrder, 'oldest', 'architecture F7: and save');
  ok(errors, [], 'architecture F7: no page errors');
});

job('F13 what is saved at once', async ({ L, load, settings, saved }) => {
  await load(csv(EUC));
  match(await settings(async () => {
    const note = await L('#settingsStatus').innerText();
    await L('#toInput').fill('typed@example.com');
    await L('#profileEditor').fill('Fictional closing line');
    return note;
  }), /^Signatures and the header logo are saved at once\. Everything else is saved with Save settings\.$/, 'F13: Email settings say what is saved when');
  const { to, signatures } = await saved();
  ok([to || '', signatures[0].content.trim()], ['', 'Fictional closing line'], 'F13: and that is what happens after closing them');
});

job('F8 browser storage is full', async ({ page, L, F, load, mode, saved, email }) => {
  const full = (on) => F().evaluate((yes) => { const proto = Storage.prototype; proto.realSet ??= proto.setItem; proto.setItem = yes ? () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); } : proto.realSet; }, on);
  const enter = async (word) => { await L('#settingsBtn').click(); await L('#toInput').fill(`${word}@example.com`); await L('#greetingInput').fill(`Dear ${word},`); await L('#saveSettings').click(); };
  const shown = async () => [await L('#previewTo').innerText(), /Dear (\w+),/.exec(await email())[1]];
  /** The message on screen for this action, without those of earlier ones. */
  const message = async (action) => { await F().evaluate(() => document.getElementById('toast').replaceChildren()); await action(); return L('#toast').innerText(); };
  await load(csv(EUC));
  await enter('old'); await L('#modal').waitFor({ state: 'hidden' });
  await full(true);
  match(await message(() => enter('new')), /^Cannot save settings/, 'F8: the page says that nothing was saved');
  ok([await L('#modal').isVisible(), await L('#toInput').inputValue()], [true, 'new@example.com'], 'F8: what was typed is still there');
  await L('#modalClose').click();
  ok(await shown(), ['old@example.com', 'old'], 'F8: the report keeps the saved settings');
  const [download] = await Promise.all([page.waitForEvent('download'), L('#downloadHtml').click().then(() => L('#scopeOk').click())]);
  ok(readFileSync(await download.path(), 'utf8').replace(/&#8203;/g, ''), await email(), 'F8: and the download equals the preview');
  // Controls on the page work without storage, and say that the choice will not be remembered.
  match(await message(() => mode('pending')), /^Cannot save settings/, 'F8: report content');
  ok(await L('#pendingSummary').isVisible(), true, 'F8: the report follows the control');
  match(await message(() => L('#saveReportSetup').click()), /^Cannot save settings/, 'F8: Save report setup');
  ok(await L('#setupStatus').innerText() === 'Setup saved', false, 'F8: which does not claim to have saved it');
  // With room again, whatever is saved next also saves what could not be saved before.
  await full(false);
  await enter('newer'); await L('#modal').waitFor({ state: 'hidden' });
  const { to, reportContent } = await saved();
  ok([to, reportContent], ['newer@example.com', 'pending'], 'F8: nothing is lost');
});

try { await inParallel(jobs, 4); } finally { await site.close(); }
console.log(`PASS: ${checks} Email scope, date and settings checks (standalone and in the app)`);
