// What the report email looks like with unusual texts, signatures and tickets (review of 2026-12-24).
// F14 a signature pasted from Outlook, F15 long links, F16 many ticket types. Fictional data only.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-email-content.mjs
import assert from 'node:assert/strict';
import { inParallel, openSite } from './lib/site.mjs';

const KEY = 'bmc-daily-email-report:settings:v1';
const NOW = '2026-12-24T09:00:00+08:00';
const HEAD = 'Submit Date,Resolved Date,Last Modified Date,Ticket ID,Description,Status,Incident Type,Assigned Engineer,Assigned Group,Contract Number,Priority';
const csv = (...rows) => [HEAD, ...rows.map(({ id = 'INC900000001', text = 'Fictional ticket', status = 'Assigned', type = 'Incident', priority = 'Low' }) => `2026-12-24,,2026-12-24,${id},"${text}",${status},${type},Alex Example,EXAMPLE_EUC,CN-EXAMPLE-A,${priority}`)].join('\n') + '\n';
const SIGNATURE = { signatureId: 'team', signatures: [{ id: 'team', name: 'Team', content: '', html: '' }] };

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };

const jobs = [];
const job = (name, storage, action) => { for (const target of ['standalone', 'app']) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: { [KEY]: { to: 'to@example.com', client: 'new', signatures: [], signatureId: '', ...storage } } });
  const { L, F, errors } = await profile.open('email', target, { now: NOW });
  const paper = await profile.context.newPage();
  await paper.setViewportSize({ width: 1700, height: 900 });
  await action({
    L, F,
    load: async (body) => { await L('#fileInput').setInputFiles({ name: 'fictional.csv', mimeType: 'text/csv', buffer: Buffer.from(body) }); await F().waitForFunction(() => document.getElementById('fileLabel').textContent === 'fictional.csv'); },
    /** The email of the preview as a mail program shows it; look runs in it. */
    email: async (look, value) => { await paper.setContent(await F().evaluate(() => document.getElementById('emailFrame').srcdoc)); return paper.evaluate(look, value); },
    saved: () => F().evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY),
  });
  assert.deepEqual(errors, [], `${name}: page errors`);
  await profile.close();
}]); };

// The shape of what Classic Outlook puts on the clipboard: spacing in a style sheet, the cell colour as "background".
const OUTLOOK = `<html><head><style><!-- p.MsoNormal, li.MsoNormal, div.MsoNormal {margin:0cm; font-size:11.0pt; font-family:"Calibri",sans-serif;} --></style></head><body lang=EN-SG><!--StartFragment--><p class=MsoNormal>Best regards,<o:p></o:p></p><p class=MsoNormal><b>Alex Example</b></p><table class=MsoNormalTable><tr><td style='background:#1F3864;padding:4.0pt 6.0pt 4.0pt 6.0pt'><p class=MsoNormal><span style='color:white'>Example Pte Ltd | 6000 0000</span></p></td></tr></table><!--EndFragment--></body></html>`;
const signatureLook = () => {
  const paragraph = (text) => [...document.querySelectorAll('p')].find((p) => p.textContent === text).getBoundingClientRect();
  const cell = [...document.querySelectorAll('td')].filter((td) => /6000 0000/.test(td.textContent)).pop();
  return { gap: Math.round(paragraph('Alex Example').top - paragraph('Best regards,').bottom), text: getComputedStyle(cell.querySelector('span')).color, cell: getComputedStyle(cell).backgroundColor, bgcolor: cell.getAttribute('bgcolor') };
};
const LOOK = { gap: 0, text: 'rgb(255, 255, 255)', cell: 'rgb(31, 56, 100)', bgcolor: '#1F3864' };
job('F14 a signature pasted from Outlook', SIGNATURE, async ({ L, F, load, email, saved }) => {
  await load(csv({}));
  await L('#settingsBtn').click();
  await L('#profileEditor').click();
  await F().evaluate((html) => { const data = new DataTransfer(); data.setData('text/html', html); document.getElementById('profileEditor').dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, OUTLOOK);
  await L('#modalClose').click();
  ok(await email(signatureLook), LOOK, 'no gap between the lines, and white text on its navy cell');
  // The same HTML in a settings file.
  const settings = { ...await saved(), signatures: [{ id: 'team', name: 'Team', content: '', html: OUTLOOK }] };
  await L('#settingsBtn').click();
  await L('#profileEditor').fill('');
  await L('#importSettings').setInputFiles({ name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, settings })) });
  await F().waitForFunction(() => document.getElementById('importSettings').value === '');
  await L('#modalClose').click();
  ok(await email(signatureLook), LOOK, 'also when it is imported');
});

/** The width of the email and of its widest table, and the text that a reader selects and copies. */
const measure = () => {
  const width = (table) => Math.round(table.getBoundingClientRect().width * 10) / 10;
  getSelection().selectAllChildren(document.body);
  return { width: width(document.querySelector('body > table')), table: Math.max(...[...document.querySelectorAll('table[width="736"]')].map(width)), text: getSelection().toString() };
};
const fits = (seen, what) => { assert.ok(seen.width <= 800.5 && seen.table <= 736.5, `${what}: the email is ${seen.width} px wide, a table ${seen.table} px`); checks += 1; };

const LINK = 'https://reports.example.com/sites/ServiceDesk/Shared%20Documents/Reports/2026/December/Daily%20ticket%20dashboard%20for%20customer%20A.aspx?web=1';
const WORD = 'Unbroken'.repeat(25);
const LONG_TEXTS = {
  greeting: { greeting: `Hi, see ${LINK}` },
  introductions: { intro: `See ${LINK} please`, monthlyIntro: `See ${LINK} please` },
  sender: { emailSender: { name: 'Alex Example', title: 'IT Executive', company: LINK, phone: '6000 0000' } },
  signature: { signatureId: 'team', signatures: [{ id: 'team', name: 'Team', content: 'x', html: `<p>Alex Example<br><a href="${LINK}">${LINK}</a></p>` }] },
  words: { greeting: `Hi ${WORD}`, intro: WORD, monthlyIntro: WORD, emailSender: { name: WORD, title: WORD, company: WORD, phone: WORD } },
};
for (const [place, texts] of Object.entries(LONG_TEXTS)) job(`F15 a long link or word: ${place}`, texts, async ({ L, load, email }) => {
  await load(csv({}));
  for (const mode of ['daily', 'monthly']) for (const theme of 'ABCD') {
    await L('#reportContent').selectOption(mode); await L('#emailVariant').selectOption(theme);
    const seen = await email(measure), what = `${place}, ${mode}, theme ${theme}`;
    fits(seen, what);
    if (place !== 'words') assert.ok(seen.text.includes(LINK), `${what}: the link is copied as it was typed`);
  }
});

const TYPES = ['Incident', 'Service Request', 'Forward Schedule', 'Problem Investigation', 'Known Error', 'Infrastructure Change', 'Work Order', 'Task', 'User Service Restoration', 'Infrastructure Restoration', 'Infrastructure Event', 'Security Incident', 'Maintenance', 'Release', 'Asset Request', 'Knowledge Request', 'Complaint', 'Compliment', 'Other Request'];
const LONG_TYPES = ['Infrastructure Restoration', 'Infrastructure Maintenance', 'Telecommunications Infrastructure', 'Telecommunications Restoration', 'Responsibility Reassignment', 'Troubleshooting Investigation', 'Internationalisation Request', 'Interdepartmental Coordination'];
const tickets = (types) => csv(...types.map((type, i) => ({ id: `REQ9000000${String(i).padStart(2, '0')}`, type, priority: ['Low', 'High'][i % 2] })));
job('F16 many ticket types', {}, async ({ L, F, load, email }) => {
  await L('#reportContent').selectOption('pending');
  for (const [what, types] of [...[4, 7, 8, 12, 19].map((n) => [`${n} types`, TYPES.slice(0, n)]), ...[3, 7, 8].map((n) => [`${n} types with long names`, LONG_TYPES.slice(0, n)]), ['one endless name', [...TYPES.slice(0, 3), 'Infrastructure'.repeat(5)]]]) {
    await load(tickets(types));
    for (const theme of 'ABCD') { await L('#emailVariant').selectOption(theme); fits(await email(measure), `${what}, theme ${theme}`); }
    ok(await L('#outstandingTotal').textContent(), String(types.length), `${what}: every ticket is counted`);
  }
  ok(await F().evaluate(() => document.querySelectorAll('#weeklyBreakdowns table')[0].querySelectorAll('th').length), 4 + 2, 'the page itself has a column for every type');
});

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs); } finally { await site.close(); }
console.log(`PASS: ${checks} checks of the email's content (standalone and in the app)`);
