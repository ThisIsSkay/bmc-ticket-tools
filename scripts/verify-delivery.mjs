// Browser check for "wrong person or wrong report" (batch 1 of the 2026-12-23 bug investigation).
//   Email  B01: a slowly answered scope question must not leave an older report on the clipboard.
//   Survey B02, B21, B22, B23: matching order, double-click, To guard, undecided tickets.
//   Surname B02: who Confirm all may add to the BCC list, for a contact list with First / Middle / Last Name
//          columns (surname known), with one Name column, and with addresses only (surname not known).
// Fictional data only. Run after: npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-delivery.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clickExport } from './scope-dialog.mjs';
import { SITE_BASE as BASE } from './site-base.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = resolve(root, 'dist');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv' };
let playwright;
for (const base of [root, process.env.NODE_PATH, '/opt/node22/lib/node_modules'].filter(Boolean)) { try { playwright = createRequire(resolve(base, 'x.js'))('playwright'); break; } catch { /* next */ } }
if (!playwright) throw new Error('Playwright not found; set NODE_PATH.');

const server = createServer((q, r) => {
  let url = decodeURIComponent((q.url || '/').split('?')[0]);
  if (!url.startsWith(BASE)) { r.writeHead(404); r.end(); return; }
  url = url.slice(BASE.length); if (url === '' || url.endsWith('/')) url += 'index.html';
  const file = resolve(dist, url);
  if (!file.startsWith(dist + sep)) { r.writeHead(403); r.end(); return; }
  try { const body = readFileSync(file); r.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }); r.end(body); } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await playwright.chromium.launch({ args: ['--no-sandbox'] });
let checks = 0;
const check = (ok, message) => { assert.ok(ok, message); checks += 1; };
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const file = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

async function newPage(options = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, timezoneId: 'Asia/Singapore', permissions: ['clipboard-read', 'clipboard-write'], ...options });
  await ctx.route((u) => !u.href.startsWith(origin) && !/^(data|blob):/.test(u.href), (route) => route.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  return page;
}

const EMAIL_HEAD = 'Ticket ID,Submit Date,Resolved Date,Status,Contract Number,Assigned Group,Description\n';
const EMAIL_CSV = `${EMAIL_HEAD}INC900000001,2026-12-01,,Pending,CN-EXAMPLE-A,EXAMPLE_EUC,Fictional first\nINC900000002,2026-12-22,,Pending,CN-EXAMPLE-A,EXAMPLE_EUC,Fictional second\n`;

async function email(target) {
  const page = await newPage();
  await page.addInitScript(() => {
    // What a browser does without a stored clipboard permission: a write that does not follow a
    // recent click waits for an answer nobody gives. Mail-app launches are recorded, not opened.
    window.__events = []; window.__hang = false;
    const write = Clipboard.prototype.write;
    Clipboard.prototype.write = function (items) {
      const fresh = navigator.userActivation.isActive;
      window.__events.push(fresh ? 'copy' : 'copy without a fresh click');
      if (!fresh || window.__hang) return new Promise(() => {});
      return write.call(this, items).then(() => { window.__events.push('copied'); });
    };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.__events.push('outlook'); else click.call(this); };
  });
  page.on('dialog', async (d) => { await new Promise((ok) => setTimeout(ok, 7000)); await d.accept(); });
  await page.goto(origin + BASE + (target === 'app' ? '#/email' : 'legacy/daily-email/'));
  const L = (s) => (target === 'app' ? page.frameLocator('iframe[title="Email Reports"]').locator(s) : page.locator(s));
  await L('#modal').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await L('#modalClose').isVisible()) await L('#modalClose').click();
  const F = () => (target === 'app' ? page.frames().find((f) => f.url().includes('/daily-email/')) : page.mainFrame());
  const events = () => F().evaluate(() => window.__events.splice(0));
  const copiedDate = async () => (await F().evaluate(async () => (await (await navigator.clipboard.read())[0].getType('text/html')).text())).match(/BMC Daily Ticket Report — (\d{4}-\d\d-\d\d)/)?.[1];
  const day = async (value) => { await L('#dateInput').fill(value); await L('#dateInput').dispatchEvent('change'); };
  await L('#fileInput').setInputFiles(file('first.csv', EMAIL_CSV));
  await L('#result').waitFor({ state: 'visible' });

  // More recipients than an Outlook link can hold: the page must say that they are missing in the new message.
  await L('#settingsBtn').click();
  await L('#toInput').fill(Array.from({ length: 90 }, (_, i) => `person.number${i}@example.com`).join('; '));
  await L('#saveSettings').click();

  // An older report is on the clipboard, then the question for the new one is read for 7 seconds.
  await day('2026-12-01');
  await clickExport(L, '#copyHtml');
  await F().waitForFunction(() => window.__events.includes('copied'));
  same(await copiedDate(), '2026-12-01', `${target}: the first report is copied`);
  await events();
  await day('2026-12-22');
  await L('#openOutlook').click();
  await page.waitForTimeout(7000);
  check(await L('#scopeDialog').evaluate((d) => d.open), `${target}: Open in Outlook asks as well`);
  await L('#scopeOk').click();
  await F().waitForFunction(() => window.__events.includes('outlook'));
  same(await events(), ['copy', 'copied', 'outlook'], `${target} B01: the copy follows a fresh click and finishes before Outlook opens`);
  same(await copiedDate(), '2026-12-22', `${target} B01: Ctrl+V pastes the confirmed report`);
  await F().waitForFunction(() => /recipient list is too long/.test(document.getElementById('toast').textContent)); checks += 1;

  // A copy that never finishes: Outlook stays closed and the page says why.
  await F().evaluate(() => { window.__hang = true; });
  await clickExport(L, '#openOutlook');
  await F().waitForFunction(() => /Outlook was not opened/.test(document.getElementById('toast').textContent));
  check(await L('#toast').isVisible(), `${target} B01: the message is on screen`);
  same(await events(), ['copy'], `${target} B01: Outlook is not opened after a failed copy`);
  await F().evaluate(() => { window.__hang = false; });

  // Escape cancels, and a new file cancels an open question about the old report.
  await L('#downloadHtml').click(); await page.keyboard.press('Escape');
  check(!(await L('#scopeDialog').evaluate((d) => d.open)), `${target}: Escape closes the question`);
  let downloads = 0; page.on('download', () => { downloads += 1; });
  await L('#downloadHtml').click();
  check(await L('#scopeDialog').evaluate((d) => d.open && d.matches(':modal')), `${target}: the question is asked again after Escape`);
  // The second half of a double-click on the export button may land on OK: it is not an answer.
  await L('#scopeOk').evaluate((b) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })));
  check(await L('#scopeDialog').evaluate((d) => d.open), `${target}: a double-click does not answer the question`);
  // The browser reports the end of the question before this one a little later; that is no answer either.
  await L('#scopeDialog').evaluate((d) => d.dispatchEvent(new Event('close')));
  check(await L('#scopeDialog').evaluate((d) => d.open), `${target}: a late event of an earlier question does not cancel this one`);
  await L('#fileInput').setInputFiles(file('second.csv', EMAIL_CSV.replace('INC900000002', 'INC900000009')));
  await F().waitForFunction(() => document.getElementById('fileLabel').textContent === 'second.csv');
  check(!(await L('#scopeDialog').evaluate((d) => d.open)), `${target}: a new file closes the question`);
  await page.waitForTimeout(300);
  same(downloads, 0, `${target}: nothing is exported for a cancelled question`);
  same(page.errors, [], `${target}: no page errors`);
  await page.context().close();
}

const TICKETS = 'Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\n'
  + 'INC-EXAMPLE-1,EXAMPLE Wei Ming,Resolved,2026-12-22,NCC_EUC\nINC-EXAMPLE-2,Ahmad bin Example,Resolved,2026-12-22,NCC_EUC\n'
  + ['Alex', 'Jamie', 'Robin'].map((n, i) => `INC-EXAMPLE-${i + 3},EXAMPLE ${n},Resolved,2026-12-22,NCC_EUC\n`).join('');
const PEOPLE = "Name,Email\nWeiming Example,right.weiming@example.com\nMing Wei Example,wrong.mingwei@example.com\nExample bin Ahmad,wrong.parent@example.com\nAlex Example,alex@example.com\nJamie Example,jamie@example.com\nRobin Example,robin@example.com\nPat O'Neil,pat.o'neil@example.com\n";

async function survey() {
  const page = await newPage();
  const asked = []; let answer = true;
  page.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await page.goto(`${origin}${BASE}legacy/customer-survey/`);
  await page.locator('#ticketFile').setInputFiles(file('tickets.csv', TICKETS));
  await page.waitForFunction(() => document.getElementById('ticketInfo').textContent.startsWith('tickets.csv'));
  await page.locator('#directoryFile').setInputFiles(file('people.csv', PEOPLE));
  await page.waitForFunction(() => document.getElementById('directoryInfo').textContent.startsWith('people.csv'));
  await page.locator('[data-group="NCC_EUC"]').check();
  await page.locator('#match').click();
  await page.locator('#review').waitFor({ state: 'visible' });
  const row = (id) => page.locator('#reviewRows tr', { hasText: id });

  // B02: swapped names are never a unique proposal, and the right person is offered.
  same(await page.locator('#confirmUnique').innerText(), 'Confirm all unique proposals (3)', 'B02: only the three clear names');
  check(/Ambiguous/.test(await row('INC-EXAMPLE-1').innerText()) && /right\.weiming@example\.com/.test(await row('INC-EXAMPLE-1').locator('[data-choice]').innerText()), 'B02: the right person is listed');
  check(/Suggestion[\s\S]*may be another person/.test(await row('INC-EXAMPLE-2').innerText()), "B02: a parent's and a child's name need a check");

  // B21: a double-click under a filter decides one ticket only.
  await page.locator('#filter').selectOption('Unique proposal');
  await page.locator('#reviewRows tr').first().locator('[data-action=confirm]').dblclick();
  check(/· 1 confirmed ·/.test(await page.locator('#counts').innerText()), `B21: one ticket confirmed (${await page.locator('#counts').innerText()})`);
  await page.locator('#reviewRows tr').first().locator('[data-action=confirm]').click();
  check(/· 2 confirmed ·/.test(await page.locator('#counts').innerText()), 'B21: the next single click still works');
  await page.locator('#reviewRows tr').first().locator('[data-action=confirm]').press('Enter');
  check(/· 3 confirmed ·/.test(await page.locator('#counts').innerText()), 'B21: the keyboard still works');

  // B23: undecided tickets are named on the page and in both confirmations.
  const undecided = /2 tickets are still undecided and not included/;
  check(undecided.test(await page.locator('#draftRecipients').innerText()), 'B23: step 5');
  await page.locator('#editDraft').click(); await page.locator('#draftLink').fill('https://forms.example.com/r/survey'); await page.locator('#draftDone').click();
  answer = false; await page.locator('#downloadEml').click();
  check(undecided.test(asked.at(-1)), 'B23: .eml question');
  await page.locator('#openGmail').click();
  check(undecided.test(await page.locator('#sendSummary').innerText()), 'B23: Gmail/Outlook question');
  await page.locator('#sendCancel').click();

  // B22: a contact-list address with an apostrophe is refused in To.
  await page.locator('#editDraft').click(); await page.locator('#draftTo').fill("pat.o'neil@example.com");
  check(/To line has a customer address/.test(await page.locator('#draftDialogStatus').innerText()), 'B22: refused in the draft window');
  await page.locator('#draftDone').click();
  const before = asked.length; await page.locator('#downloadEml').click();
  same(asked.length, before, 'B22: no draft is offered');
  if (await page.locator('#draftDialog').evaluate((d) => d.open)) await page.locator('#draftDone').click();

  // Nothing is said once every ticket is decided.
  await page.locator('#filter').selectOption('All');
  for (const id of ['INC-EXAMPLE-1', 'INC-EXAMPLE-2']) await row(id).locator('[data-action=exclude]').click();
  same(await page.locator('#draftRecipients').innerText(), '3 recipients in BCC from 3 confirmed tickets.', 'B23: no notice when all are decided');
  same(page.errors, [], 'survey: no page errors');
  await page.context().close();
}

// B02 (independent review and owner's rule, 2026-12-23). A reordered name of three or more words may be part of
// Confirm all only when the contact list says which words are the surname, and then only if those words moved.
// Each contact list is followed from both files through Confirm all to the Bcc line of the draft.
const UNKNOWN = 'the contact list does not clearly show which word is the surname';
const CONTACTS = {
  columns: {
    people: 'First Name,Middle Name,Last Name,E-mail\nJohn,Wei,Tan,john@example.com\nAlex,Kai,Example,alex@example.com\nMaria,Luz,Dela Cruz,maria@example.com\nAna,,Dela Rosa,ana@example.com\nRobin,J,Sample,robin@example.com\n',
    // Requester, and the address Confirm all may add ('' = needs its own Confirm).
    asked: [['Wei Tan John', ''], ['Example Alex Kai', 'alex@example.com'], ['Dela Cruz Maria Luz', 'maria@example.com'], ['Rosa Ana Dela', ''], ['Robin J Sample', 'robin@example.com']],
    byHand: 'john@example.com', reason: /Same words in a different order: may be another person; review required/,
  },
  'one Name column': {
    people: 'Name,Email\nJohn Wei Tan,john@example.com\nAlex Example,alex@example.com\nMaria Luz Dela Cruz,maria@example.com\nLee Ann Sample - Example Co,lee@example.com\nRobin J Sample,robin@example.com\n',
    asked: [['Wei Tan John', ''], ['Example Alex', 'alex@example.com'], ['Dela Cruz Maria Luz', ''], ['Sample Lee Ann', ''], ['Robin J Sample', 'robin@example.com']],
    byHand: 'john@example.com', reason: new RegExp(`Same words in a different order: may be another person; ${UNKNOWN}`),
  },
  addresses: {
    people: 'Email\njohn.weitan@example.com\nalex.example@example.com\nmaria.luz.sample@example.com\nrobin.j.sample@example.com\n',
    asked: [['Wei Tan John', ''], ['Example Alex', 'alex.example@example.com'], ['Sample Maria Luz', ''], ['Robin J Sample', 'robin.j.sample@example.com']],
    byHand: 'john.weitan@example.com', reason: new RegExp(`Words in a different order and different spacing: may be another person; ${UNKNOWN}`),
  },
};
async function contacts(target, list) {
  const { people, asked, byHand, reason } = CONTACTS[list];
  const bulk = asked.map(([, address]) => address).filter(Boolean).sort(), rest = asked.length - bulk.length, say = `${target}, ${list}`;
  const page = await newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto(`${origin}${BASE}${target === 'app' ? '#/survey' : 'legacy/customer-survey/'}`);
  const L = (s) => (target === 'app' ? page.frameLocator('iframe[title="Customer Survey"]').locator(s) : page.locator(s));
  // In the app the section is a frame that starts after the page itself: wait for its script, or the file is ignored.
  await L('#ticketFile').waitFor({ state: 'attached' });
  if (target === 'app') await page.frames().find((f) => f.url().includes('/customer-survey/')).waitForLoadState('load');
  const load = async (input, info, name, text) => { await L(input).setInputFiles(file(name, text)); await L(info).filter({ hasText: `${name} · ` }).waitFor(); };
  await load('#ticketFile', '#ticketInfo', 'order-tickets.csv', 'Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\n' + asked.map(([name], i) => `INC-EXAMPLE-${i + 1},${name},Resolved,2026-12-22,NCC_EUC\n`).join(''));
  await load('#directoryFile', '#directoryInfo', 'order-people.csv', people);
  await L('[data-group="NCC_EUC"]').check();
  await L('#match').click();
  await L('#review').waitFor({ state: 'visible' });
  const statuses = await L('#reviewRows tr td:nth-child(2)').evaluateAll((cells) => cells.map((cell) => cell.firstChild.textContent));
  same(statuses, asked.map(([, address]) => (address ? 'Unique proposal' : 'Suggestion')), `${say}: who is a unique proposal`);
  check(reason.test(await L('#reviewRows tr').first().innerText()), `${say}: the reason is shown`);
  same(await L('#confirmUnique').innerText(), `Confirm all unique proposals (${bulk.length})`, `${say}: how many can be confirmed together`);

  const bcc = async () => {
    const download = page.waitForEvent('download');
    await L('#downloadEml').click();
    const eml = readFileSync(await (await download).path(), 'utf8').replace(/\r\n[ \t]+/g, ' ');
    return /^Bcc: (.*)\r$/m.exec(eml)[1].split(/,\s*/).sort();
  };
  await L('#editDraft').click(); await L('#draftLink').fill('https://forms.example.com/r/survey'); await L('#draftDone').click();
  await L('#confirmUnique').click();
  same(await L('#draftRecipients').innerText(), `${bulk.length} recipients in BCC from ${bulk.length} confirmed tickets. ${rest} ticket${rest === 1 ? ' is' : 's are'} still undecided and not included.`, `${say}: step 5`);
  same(await bcc(), bulk, `${say}: Confirm all adds nobody else to Bcc`);

  // The person is still offered, and one deliberate Confirm adds only that person.
  await L('#reviewRows tr').first().locator('[data-action=confirm]').click();
  same(await bcc(), [...bulk, byHand].sort(), `${say}: a row confirmed by hand is added`);
  same(page.errors, [], `${say}: no page errors`);
  await page.context().close();
}

const everyList = async (target) => { for (const list of Object.keys(CONTACTS)) await contacts(target, list); };
const only = process.argv[2];
try {
  const jobs = { standalone: () => email('standalone'), app: () => email('app'), survey, surname: () => everyList('standalone'), surnameApp: () => everyList('app') };
  const results = await Promise.allSettled(Object.entries(jobs).filter(([name]) => !only || only === name).map(([, run]) => run()));
  const failed = results.filter((r) => r.status === 'rejected');
  for (const { reason } of failed) console.error(reason.message);
  if (failed.length) process.exitCode = 1;
  else console.log(`PASS: ${checks} delivery checks (Email in the app and standalone, Customer Survey)`);
} finally {
  await browser.close();
  server.close();
}
