// The email file (.eml) that opens in Outlook as a finished, unsent message (owner, 2026-12-28): offered for Classic Outlook
// too, with the Excel details inside for outstanding and monthly reports. What the file holds is compared with the preview and
// with the file of Download Excel details, byte for byte. Fictional data only.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-eml.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reportEmail } from './lib/read-eml.mjs';
import { inParallel, openSite } from './lib/site.mjs';
import { clickExport } from './scope-dialog.mjs';

const KEY = 'bmc-daily-email-report:settings:v1';
const NOW = '2026-12-16T17:30:00+08:00';
const CSV = `Submit Date,Resolved Date,Last Modified Date,Ticket ID,Description,Status,Incident Type,Assigned Engineer,Assigned Group,Contract Number,Priority
2026-12-16,,2026-12-16,INC900000001,Fictional printer,Assigned,Incident,Alex Example,EXAMPLE_EUC,CN-EXAMPLE-A,Low
2026-11-30,,2026-12-15,SRV900000002,Fictional caf\u00e9 screen,Pending,Service Request,Sam Example,EXAMPLE_EUC,CN-EXAMPLE-A,High
2026-12-01,2026-12-16,2026-12-16,INC900000003,Fictional password,Resolved,Incident,Alex Example,EXAMPLE_EUC,CN-EXAMPLE-B,Low
2026-12-02,,2026-12-02,INC900000004,Fictional laptop,Pending,Incident,Sam Example,EXAMPLE_NET,CN-EXAMPLE-B,Medium
`;
const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Ol0AAAAASUVORK5CYII=';
const SAVED = { to: 'team@example.com', cc: 'lead@example.com', bcc: 'audit@example.com', signatureId: 'team', signatures: [{ id: 'team', name: 'Team', html: `<p>Best regards,<br>Example Team</p><p><img src="${LOGO}" alt="Logo" width="40" height="12"></p>` }] };

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const jobs = [];
const job = (name, settings, action) => { for (const target of ['standalone', 'app']) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: { [KEY]: { ...SAVED, ...settings } } });
  const { page, L, F, errors, setNow } = await profile.open('email', target, { now: NOW });
  const files = []; page.on('download', (download) => files.push(download));
  await L('#fileInput').setInputFiles({ name: 'fictional.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await F().waitForFunction(() => document.getElementById('fileLabel').textContent === 'fictional.csv');
  const message = () => L('#toast').innerText();
  await action({
    L, F, files, message, setNow,
    /** Presses a button, answers the question about the customer with OK, and returns the file. */
    file: async (button) => {
      await F().evaluate(() => document.getElementById('toast').replaceChildren());
      const [download] = await Promise.all([page.waitForEvent('download'), clickExport(L, button)]);
      return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
    },
    preview: () => F().evaluate(() => document.getElementById('emailFrame').srcdoc),
    choose: async (id, value) => { await L(id).selectOption(value); },
    date: async (value) => { await L('#asAt').fill(value); await L('#asAt').dispatchEvent('change'); },
  });
  ok(errors, [], `${name}: page errors`);
  await profile.close();
}]); };
const email = ({ bytes }) => reportEmail(bytes.toString('latin1'));
const people = ({ headers }) => [headers['x-unsent'], headers.to, headers.cc, headers.bcc];
const EVERYBODY = ['1', 'team@example.com', 'lead@example.com', 'audit@example.com'];

// Classic Outlook is what a new user finds selected, so nothing is saved for the client here.
job('Classic Outlook, monthly', { reportContent: 'monthly' }, async ({ L, file, files, preview, message, date, F }) => {
  ok(await L('#clientChoice').inputValue(), 'classic', 'the client of a new user');
  const buttons = await F().evaluate(() => [...document.querySelectorAll('.email-toolbar button')].filter((button) => button.checkVisibility() && button.id !== 'downloadWorkbook').map((button) => [button.id, button.classList.contains('primary')]));
  ok(buttons, [['downloadEml', true], ['openOutlook', false], ['copyHtml', false], ['downloadHtml', false]], 'the email file comes first, pasting stays');
  match(await L('#exportScope').innerText(), /The \.eml contains the Excel details \(up to 5 MB\); when you copy or paste the report, attach them yourself\.$/, 'the page says what the file holds');
  match(await L('#clientNote').innerText(), /^Classic Outlook: Download \.eml, then open the downloaded file/, 'and what to do with it');
  const eml = await file('#downloadEml'), said = await message(), excel = await file('#downloadWorkbook'), mail = email(eml);
  ok([eml.name, excel.name], ['BMC_Monthly_Pending_2026-12-16.eml', 'BMC_Monthly_Pending_2026-12-16.xlsx'], 'names');
  ok(people(mail), EVERYBODY, 'an unsent message to the right people');
  ok(mail.headers.subject, `=?UTF-8?B?${Buffer.from(await L('#previewSubject').textContent()).toString('base64')}?=`, 'the subject of the preview');
  ok(mail.html, await preview(), 'the report of the preview, with the logo');
  ok(Object.values(mail.images).map((image) => `data:${image.type};base64,${image.bytes.toString('base64')}`), [LOGO], 'the logo is inside');
  ok(mail.files.map((attached) => [attached.name, attached.bytes.equals(excel.bytes)]), [[excel.name, true]], 'the file of Download Excel details');
  match(said, /^EML downloaded with the Excel details attached; review before sending\.$/, 'the page says so');
  // No answer, no file.
  const before = files.length;
  await clickExport(L, '#downloadEml', { accept: false });
  match(await message(), /nothing was exported/, 'Cancel');
  ok(files.length, before, 'Cancel makes no file');
  // Without its date a monthly report cannot leave the page at all.
  await date('');
  match(await L('#exportScope').innerText(), / tickets\. Choose the monthly reporting date\.$/, 'the note asks for the date of this report');
});

// An outstanding report has no age reference date until somebody chooses one, and then there are no Excel details.
job('outstanding, without and with a date', { reportContent: 'pending', client: 'new' }, async ({ L, file, preview, message, date }) => {
  match(await L('#exportScope').innerText(), / · 3 tickets\. /, 'the three outstanding tickets');
  match(await L('#exportScope').innerText(), /Choose an age reference date if the \.eml should contain the Excel details\.$/, 'said before the button is pressed');
  const without = await file('#downloadEml'), mail = email(without);
  match(await message(), /^EML downloaded without the Excel details\. Choose an age reference date/, 'and after it');
  ok([without.name, mail.type, people(mail), mail.files.length], ['BMC_Outstanding_Tickets_2026-12-16.eml', 'multipart/related', EVERYBODY, 0], 'the email itself is complete, and its file names the day');
  ok(mail.html, await preview(), 'the report of the preview');
  await date('2026-12-16');
  match(await L('#exportScope').innerText(), /The \.eml contains the Excel details/, 'after choosing the date');
  for (const engineer of [false, true]) {
    await L('#showEngineer').setChecked(engineer);
    const full = email(await file('#downloadEml')), excel = await file('#downloadWorkbook');
    ok(full.html, await preview(), `the report of the preview, engineers ${engineer}`);
    ok(full.files.map((attached) => [attached.name, attached.bytes.equals(excel.bytes)]), [['BMC_Outstanding_Tickets.xlsx', true]], `the Excel file follows the tick for engineers: ${engineer}`);
  }
  // An older date chosen on purpose: the name says the day of the report, like the subject, and the day of the file.
  await date('2026-12-10');
  match(await L('#previewSubject').textContent(), /2026-12-10$/, 'the subject has the chosen date');
  ok((await file('#downloadEml')).name, 'BMC_Outstanding_Tickets_2026-12-10_made_2026-12-16.eml', 'and the name has both');
});

// A chosen date is remembered. The box asks for one, people choose it once, and from the next day on it is an old one: the box
// at the button says so, and the files of two days do not share a name.
job('a date remembered from an earlier day', { reportContent: 'pending', asAt: '2026-12-14', monthlyAsAt: '2026-11-30' }, async ({ L, file, choose, setNow }) => {
  const box = () => L('#exportScope').innerText();
  for (const [report, day, name] of [['pending', '2026-12-14', 'BMC_Outstanding_Tickets'], ['monthly', '2026-11-30', 'BMC_Monthly_Pending']]) {
    await choose('#reportContent', report);
    match(await box(), new RegExp(` tickets\\. The report is as at ${day}, not today \\(2026-12-16\\)\\. The \\.eml contains`), `${report}: the box says that the date is an older one`);
    ok((await file('#downloadEml')).name, `${name}_${day}_made_2026-12-16.eml`, `${report}: the day of the report and the day of the file`);
    await L('#asAtToday').click();
    ok([/not today/.test(await box()), (await file('#downloadEml')).name], [false, `${name}_2026-12-16.eml`], `${report}: today needs no remark`);
  }
  // The outstanding report keeps its date over midnight.
  await choose('#reportContent', 'pending');
  await setNow('2026-12-17T00:00:05+08:00');
  ok((await file('#downloadEml')).name, 'BMC_Outstanding_Tickets_2026-12-16_made_2026-12-17.eml', 'after midnight it is the report of yesterday');
  match(await box(), /The report is as at 2026-12-16, not today \(2026-12-17\)\./, 'and the box says so');
});

job('daily', { reportContent: 'daily', client: 'classic' }, async ({ file, preview, message }) => {
  const daily = await file('#downloadEml'), mail = email(daily);
  ok([daily.name, mail.type, people(mail), mail.files.length], ['BMC_Daily_Report_2026-12-16.eml', 'multipart/related', EVERYBODY, 0], 'a daily report has no Excel details');
  ok(mail.html, await preview(), 'the report of the preview');
  match(await message(), /^EML downloaded; review before sending\.$/, 'and the page does not speak of them');
});

// What the page says is true for every client and every report: the box says whether the Excel details are in the file, and the
// note leaves that to the box. A signature is not promised either; many people have none in this tool.
job('every email client and report', {}, async ({ L, F, choose, date, file }) => {
  const note = () => F().evaluate(() => document.getElementById('clientNote').textContent);
  for (const [client, paste] of [['classic', true], ['new', true], ['gmail', false]]) {
    await choose('#clientChoice', client);
    ok([await L('#downloadEml').isVisible(), await L('#openOutlook').isVisible()], [true, paste], `${client}: the email file, and pasting as the other way`);
    match(await note(), client === 'gmail' ? /not a Gmail draft/ : /Outlook: Download \.eml, then open the downloaded file\..* the report as in the preview\..* also Bcc, then press Send\..* use Open in Outlook \+ paste report: .* and, for outstanding and monthly reports, attach the downloaded Excel details yourself\.$/, `${client}: what to do`);
    ok(/some versions of new outlook are reported to lose/i.test(await note()), client === 'new', `${client}: the caution for New Outlook`);
    ok(/signature/.test(await note()), false, `${client}: no signature is promised`);
    for (const [report, day, excel] of [['daily', null, 0], ['pending', '', 0], ['pending', '2026-12-16', 1], ['monthly', null, 1]]) {
      await choose('#reportContent', report); if (day !== null) await date(day);
      const said = await L('#exportScope').isVisible() ? await L('#exportScope').innerText() : '', mail = email(await file('#downloadEml'));
      ok([mail.files.length, /The \.eml contains the Excel details/.test(said), /Choose an age reference date/.test(said)], [excel, excel === 1, report === 'pending' && !excel], `${client}, ${report} ${day ?? ''}: the box and the file`);
      if (client !== 'gmail') match(await note(), /For outstanding and monthly reports, the box above says whether the Excel details are in it\./, `${client}, ${report}: the note leaves it to the box`);
    }
  }
});

// The page stays open over night: the button makes nothing out of yesterday's report.
job('midnight', { reportContent: 'monthly' }, async ({ L, files, message, setNow, file, choose }) => {
  await setNow('2026-12-17T00:00:05+08:00');
  await L('#downloadEml').click();
  match(await message(), /now as at 2026-12-17, today’s date\. Nothing was exported/, 'the page says that the day has changed');
  ok([files.length, await L('#scopeDialog').isVisible()], [0, false], 'no file and no question');
  const today = await file('#downloadEml');
  ok([today.name, email(today).files.map((attached) => attached.name)], ['BMC_Monthly_Pending_2026-12-17.eml', ['BMC_Monthly_Pending_2026-12-17.xlsx']], 'pressed again: the report of the new day');
  await choose('#reportContent', 'pending');
  ok((await file('#downloadEml')).name, 'BMC_Outstanding_Tickets_2026-12-17.eml', 'a report without a date: the day in Singapore, also while it is still yesterday in London');
});

// It takes more than 30,000 outstanding tickets to get there, so the page is handed a file that is too large.
job('Excel details above 5 MB', { reportContent: 'monthly' }, async ({ F, file, preview, message }) => {
  await F().evaluate(() => { XLSX.write = () => new ArrayBuffer(5 * 1024 * 1024 + 1); });
  const mail = email(await file('#downloadEml'));
  ok([mail.type, people(mail), mail.files.length], ['multipart/related', EVERYBODY, 0], 'the email itself is complete');
  ok(mail.html, await preview(), 'with the report of the preview');
  match(await message(), /^EML downloaded without the Excel details\. Workbook exceeds 5 MB\. Narrow the report scope\.$/, 'and the page says what is missing and why');
});

try { await inParallel(jobs); console.log(`PASS: ${checks} checks of the email file (page of its own and app)`); } finally { await site.close(); }
