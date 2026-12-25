// Browser check (independent review of 2026-12-24, batch 6): the Survey never loses a decision to a damaged
// file, never lets a customer's address into To, says when somebody is left out, and opens nothing unseen.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-survey-recipients.mjs
// The matching rules are in prototype/customer-survey/test/recipients.checks.mjs. Fictional data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { workbook } from './fixtures/make-xlsx.mjs';
import { inParallel, openSite } from './lib/site.mjs';

const XLSX = createRequire(import.meta.url)('xlsx');
const NOW = '2026-11-10T18:00:00+08:00';
const HEAD = ['Ticket ID', 'Customer Name', 'Status', 'Submit Date', 'Resolved Date', 'Assigned Group'];
const ticket = (n, name, resolved = '2026-11-10') => [`INC-EXAMPLE-${n}`, name, 'Resolved', '2026-11-09', resolved, 'NCC_EUC'];
const csv = (...rows) => rows.map((row) => row.join(',')).join('\n') + '\n';
const xlsx = (sheets) => {
  const book = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), name);
  return Buffer.from(XLSX.write(book, { type: 'array', bookType: 'xlsx' }));
};
const SETTINGS = 'bmc-customer-survey:settings:v1';
const saved = (more = {}) => ({ [SETTINGS]: { draft: { to: '', subject: 'Survey', link: 'https://forms.example.com/r/1', message: 'Please answer: {link}' }, groups: ['NCC_EUC'], dateOrder: 'auto', ...more } });

const site = await openSite();
let checks = 0;
const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

let files = 0;
/** One Survey page. Messages that would open Outlook or Gmail are recorded, not opened. */
async function survey(profile, target) {
  const tab = await profile.open('survey', target, { now: NOW });
  const { page, L, F } = tab, asked = [], downloads = [];
  page.on('download', (d) => downloads.push(d));
  let answer = true;
  page.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await F().evaluate(() => {
    window.opened = []; window.made = 0;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.opened.push(this.href); else { window.made += 1; click.call(this); } };
    window.open = (url) => { window.opened.push(url); return {}; };
  });
  const text = (id) => L(`#${id}`).innerText();
  return {
    ...tab, text, asked,
    /** What the page's questions are answered with from now on. */
    answer: (yes) => { answer = yes; },
    load: async (kind, body, name = `list-${files += 1}.${typeof body === 'string' ? 'csv' : 'xlsx'}`) => {
      await L(`#${kind}File`).setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(body) });
      await F().waitForFunction(([id, start]) => document.getElementById(id).textContent.startsWith(start), [`${kind}Info`, name]);
      return name;
    },
    find: async () => { await L('#match').click(); await L('#review').waitFor(); },
    confirmAll: () => L('#confirmUnique').click(),
    confirmed: () => L('#confirmed p').allInnerTexts(),
    /** [status, selected person] of a ticket. */
    row: (n) => L('#reviewRows tr').filter({ hasText: `INC-EXAMPLE-${n} ` }).evaluate((tr) => [tr.cells[1].childNodes[0].textContent, tr.querySelector('[data-choice]').selectedOptions[0].textContent]),
    opened: () => F().evaluate(() => window.opened),
    type: async (id, value) => { await L('#editDraft').click(); await L(`#${id}`).fill(value); await L('#draftDone').click(); },
    draft: () => F().evaluate(() => ['draftTo', 'draftSubject', 'draftLink', 'draftMessage'].map((id) => document.getElementById(id).value)),
    stored: () => F().evaluate((key) => { const value = JSON.parse(localStorage.getItem(key)); return value && { ...value, draft: ['to', 'subject', 'link', 'message'].map((name) => value.draft[name]) }; }, SETTINGS),
    /** Presses the .eml button: the text of the file, or '' when none was made. The page itself says which, however slow the computer is. */
    eml: async () => {
      const before = downloads.length;
      await L('#downloadEml').click();
      const made = await F().evaluate(() => window.made);
      for (let i = 0; downloads.length < made && i < 300; i += 1) await page.waitForTimeout(50);
      const download = made > before ? downloads[made - 1] : null;
      if (await L('#draftDialog').evaluate((d) => d.open)) await L('#draftDone').click();
      return download ? readFileSync(await download.path(), 'utf8') : '';
    },
  };
}

/** To, Bcc, Subject and the text of an .eml file. */
const mail = (eml) => {
  const field = (name) => (new RegExp(`^${name}: (.*(?:\\r?\\n .*)*)`, 'm').exec(eml)?.[1] ?? '').replace(/\r?\n /g, ' ');
  return { to: field('To'), bcc: field('Bcc'), subject: field('Subject'), text: Buffer.from(/base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/.exec(eml)?.[1] ?? '', 'base64').toString() };
};

const jobs = [];
const job = (name, targets, options, action) => { for (const target of targets) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: saved(options.settings), viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'], ...options.browser });
  const s = await survey(profile, target);
  await action(s, { profile, target });
  same(s.errors, [], 'no page errors');
  await profile.close();
}]); };
const BOTH = ['standalone', 'app'];
const CONTACTS = csv(['Name', 'Email'], ['Alex Example', 'alex@example.com'], ['Jamie Example', 'jamie@example.com']);
const EXPORT = csv(HEAD, ticket(1, 'Alex Example'), ticket(2, 'Jamie Example'), ticket(3, 'Nobody Known'));

job('a file that cannot be used changes nothing', BOTH, {}, async (s) => {
  const tickets = await s.load('ticket', EXPORT), contacts = await s.load('directory', CONTACTS);
  await s.find(); await s.confirmAll();
  const before = await s.confirmed();
  same(before.length, 2, 'two people confirmed');
  const locked = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...Array(600).fill(0)]);
  for (const [kind, name, body, reason] of [
    ['ticket', 'words.xlsx', 'The export follows later', /save an unencrypted Excel Workbook/], ['ticket', 'error.xlsx', '{"error":"session expired"}', /save an unencrypted Excel Workbook/],
    ['ticket', 'empty.xlsx', '', /is empty/], ['ticket', 'report.xlsx', '%PDF-1.7 fictional', /save an unencrypted Excel Workbook/], ['ticket', 'locked.xlsx', locked, /save an unencrypted Excel Workbook/],
    ['ticket', 'empty.csv', '', /is empty/], ['ticket', 'words.csv', 'The export follows later', /No tickets were found/], ['ticket', 'blank.xlsx', xlsx({ Sheet1: [['']] }), /No tickets were found/], ['ticket', 'headings.csv', csv(HEAD), /No tickets were found/],
    ['directory', 'empty.csv', '', /is empty/], ['directory', 'words.csv', 'The list follows later', /No email address was found/],
  ]) {
    await s.load(kind, body, name);
    const info = await s.text(`${kind}Info`);
    match(info, reason, `${kind} ${name}: the reason`); match(info, new RegExp(`Still using ${kind === 'ticket' ? tickets : contacts}`), `${kind} ${name}: what is still used`);
    same(await s.confirmed(), before, `${kind} ${name}: every decision stays`);
  }
});

job('To holds nobody from the contact list, whatever column or sheet', BOTH, {}, async (s) => {
  await s.load('ticket', EXPORT);
  await s.load('directory', xlsx({
    Team: [['Name', 'Email', 'E-mail 2 Address'], ['Alex Example', 'alex@example.com', 'alex.private@example.com'], ['Jamie Example', 'jamie@example.com', '']],
    Others: [['Name', 'Email'], ['Sam Example', 'sam@example.com'], ['Alex Example', 'alex@example.com']],
  }));
  match(await s.text('directoryInfo'), /^\S+ · 2 rows from sheet “Team”\. 1 address is only on another sheet and is not used\.$/, 'people on another sheet are not left out without a word');
  await s.find(); await s.confirmAll();
  for (const to of ['alex.private@example.com', 'sam@example.com', "'jamie@example.com"]) {
    await s.type('draftTo', to);
    same(await s.eml(), '', `${to}: no draft`);
    match(await s.text('draftStatus'), /customer address/, `${to}: the reason`);
  }
  await s.type('draftTo', 'servicedesk@example.com');
  match(await s.eml(), /^To: servicedesk@example\.com\r\nBcc: alex@example\.com,\r\n jamie@example\.com\r\n/m, 'the team mailbox is allowed');
  await s.load('directory', xlsx({ All: [['Name', 'Email'], ['Alex Example', 'alex@example.com'], ['Sam Example', 'sam@example.com']], Old: [['Name', 'Email'], ['Sam Example', 'SAM@example.com']] }));
  same(/another sheet/.test(await s.text('directoryInfo')), false, 'nothing to say when the sheet in use has everybody');
});

job('nothing opens before the question was seen', BOTH, { browser: { viewport: { width: 390, height: 844 } } }, async (s) => {
  await s.load('ticket', EXPORT); await s.load('directory', CONTACTS);
  await s.find(); await s.confirmAll();
  const asking = () => s.L('#sendDialog').evaluate((d) => d.open);
  for (const button of ['#openOutlook', '#openGmail']) {
    await s.L(button).focus();
    for (let i = 0; i < 4; i += 1) await s.page.keyboard.down('Enter'); // held: the browser repeats the key
    await s.page.keyboard.up('Enter');
    same([await asking(), await s.opened()], [true, []], `${button}: a held Enter only asks`);
    await s.page.keyboard.press('Enter');
    same([await asking(), await s.opened()], [false, []], `${button}: a second Enter cancels, because Cancel has the focus`);
    match(await s.text('draftStatus'), /^Nothing was opened\./, 'and the page says so');
    await s.L(button).click();
    await s.L('#sendConfirm').evaluate((b) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })));
    same([await asking(), await s.opened()], [true, []], `${button}: the second half of a double-click does not answer`);
    match(await s.text('sendNote'), / Press the button once more to open it\.$/, `${button}: and the page says what to do`);
    await s.L('#sendCancel').click();
  }
  await s.L('#openOutlook').click(); await s.L('#sendConfirm').click();
  match((await s.opened())[0], /^mailto:\?bcc=alex%40example\.com;jamie%40example\.com&/, 'a real click opens the message');
});

job('a question asked right after another one', ['standalone'], {}, async (s) => {
  await s.load('ticket', csv(HEAD, ticket(1, 'Alex Example'))); await s.load('directory', csv(['Name', 'Email'], ['Alex Example', 'alex@example.com']));
  await s.find(); await s.confirmAll();
  // The browser reports a closed window a moment later; that must not take away the question that is open by then.
  await s.F().evaluate(() => { for (const id of ['openOutlook', 'sendConfirm', 'openOutlook']) document.getElementById(id).click(); });
  await s.page.waitForTimeout(200);
  await s.L('#sendConfirm').click();
  await s.F().waitForFunction(() => window.opened.length === 2);
  same((await s.opened()).length, 2, 'both answers count');
});

job('the keyboard goes on from the ticket just decided', BOTH, {}, async (s) => {
  await s.load('ticket', csv(HEAD, ...Array.from({ length: 12 }, (_, i) => ticket(i, i === 5 ? 'Chris Example' : `Nobody ${'abcdefghijkl'[i]}`))));
  await s.load('directory', csv(['Name', 'Email'], ['Chris Example', 'chris.one@example.com'], ['Chris Example', 'chris.two@example.com']));
  await s.find();
  const at = () => s.F().evaluate(() => { const e = document.activeElement, tr = e.closest('#reviewRows tr'); return tr ? `${/INC-EXAMPLE-\d+/.exec(tr.innerText)[0]} ${e.dataset.action || (e.matches('[data-choice]') ? 'choice' : e.tagName)}` : e.tagName; });
  const choice = s.L('#reviewRows tr').nth(5).locator('[data-choice]');
  await choice.focus(); await choice.selectOption({ index: 1 }); same(await at(), 'INC-EXAMPLE-5 choice', 'after choosing the first person');
  await choice.selectOption({ index: 2 }); same([await at(), (await s.row(5))[1]], ['INC-EXAMPLE-5 choice', 'Chris Example — chris.two@example.com'], 'the second one can be reached');
  await s.L('#reviewRows tr').nth(5).locator('[data-action="confirm"]').press('Enter');
  same([await at(), (await s.confirmed()).length], ['INC-EXAMPLE-5 confirm', 1], 'after Confirm');
  await s.L('#filter').selectOption('No match');
  await s.L('#reviewRows tr').nth(3).locator('[data-action="exclude"]').press('Enter');
  same(await at(), 'INC-EXAMPLE-4 choice', 'a ticket that leaves the list: the next one, at its choice box, so that a second Enter decides nothing');
});

job('nothing is cleared or misread by an earlier step', ['standalone'], {}, async (s) => {
  const questions = []; let answer = false;
  s.page.removeAllListeners('dialog'); s.page.on('dialog', (d) => { questions.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await s.load('ticket', EXPORT); await s.load('directory', CONTACTS);
  await s.L('#clear').click(); same([questions.length, await s.text('ticketInfo')], [0, 'No file loaded.'], 'without a decision there is no question');
  await s.load('ticket', EXPORT); await s.load('directory', CONTACTS); await s.find();
  await s.L('#reviewRows tr').first().locator('[data-action="confirm"]').click();
  await s.L('#clear').click();
  match(questions.join(), /1 decision/, 'Clear all data asks when decisions would be lost'); same((await s.confirmed()).length, 1, 'Cancel keeps them');
  answer = true; await s.L('#clear').click(); same([(await s.confirmed()).length, await s.text('ticketInfo')], [0, 'No file loaded.'], 'OK clears them');
  await s.load('ticket', EXPORT);
  await s.L('#directorySettings').evaluate((d) => { d.open = true; });
  await s.load('directory', Buffer.from('Name,Email\nJos\xe9 Example,jose@example.com\n', 'latin1'), 'older.csv');
  await s.L('#directoryEncoding').selectOption('windows-1252');
  match(await s.text('directoryInfo'), /older\.csv · 1 rows/, 'an older Windows file, read after choosing its encoding');
  await s.load('directory', csv(['Name', 'Email'], ['José Example', 'jose@example.com']));
  await s.load('ticket', csv(HEAD, ticket(1, 'José Example'))); await s.find();
  same([await s.L('#directoryEncoding').inputValue(), await s.row(1)], ['auto', ['Unique proposal', 'José Example — jose@example.com']], 'the next file is read as it is, not as the last one');
});

job('who is in Bcc after a long review with second thoughts', ['standalone'], {}, async (s) => {
  const { L, F, page } = s, first = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey Xray Yankee Zulu'.split(' ');
  const people = ['Sample', 'Example', 'Fictional'].flatMap((last) => first.map((name) => [`${name} ${last}`, `${name}.${last}@example.com`.toLowerCase()])).slice(0, 70);
  const asked = []; let answer = false;
  page.removeAllListeners('dialog'); page.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
  await F().evaluate(() => { window.copied = []; const write = Clipboard.prototype.writeText; Clipboard.prototype.writeText = function (text) { window.copied.push(text); return write.call(this, text); }; });
  // Tickets 1 and 2 have the same Ticket ID; ticket 71 was resolved the day before.
  await s.load('ticket', csv(HEAD, ...people.map(([name], i) => ticket(i === 1 ? 1 : i + 1, name)), ticket(71, 'Zulu Sample', '2026-11-09')));
  await s.load('directory', csv(['Name', 'Email'], ...people));
  await s.find();
  const shown = [], row = (n) => L('#reviewRows tr').nth(n), recipients = () => L('#draftRecipients').innerText();
  for (let n = 0; n < 3; n += 1) { if (n) await L('#next').click(); shown.push(...await L('#reviewRows strong:first-child').allInnerTexts()); }
  same(shown, people.map((_, i) => `INC-EXAMPLE-${i === 1 ? 1 : i + 1}`), 'every ticket can be reviewed: 30, 30 and 10');
  await L('#previous').click(); await L('#previous').click();
  await row(2).locator('[data-action="exclude"]').click();
  await s.confirmAll();
  same([asked.length, await L('#preview').isVisible()], [1, false], 'Confirm all asks first, and Cancel confirms nobody');
  answer = true; await s.confirmAll();
  match(await recipients(), /^67 recipients in BCC from 67 confirmed tickets\. 2 tickets are still undecided/, 'neither the excluded ticket nor the repeated Ticket ID');
  await row(3).locator('[data-search]').fill('zulu'); await row(3).locator('[data-choice]').selectOption({ label: 'Zulu Example \u2014 zulu.example@example.com' });
  match(await recipients(), /^66 recipients/, 'another person needs a Confirm of their own');
  await L('#openOutlook').click();
  match(await L('#sendSummary').innerText(), /Resolved on\s*2026-11-10/, 'the question names the day');
  await L('#sendConfirm').click();
  await F().waitForFunction(() => /66 BCC addresses are copied/.test(document.getElementById('draftStatus').textContent));
  const pasted = (await F().evaluate(() => window.copied.at(-1))).split('; ');
  same([pasted.length, pasted.includes(people[2][1]), pasted.includes(people[0][1]), (await s.opened())[0].includes('bcc=')], [66, false, false, false], 'too many for a link: exactly these 66 are copied');
  const cleared = async (what) => same([await L('#review').isVisible(), await L('#preview').isVisible()], [false, false], `${what} clears the matches and the recipients`);
  await L('#scopeDay').fill('2026-11-09'); await L('#scopeDay').dispatchEvent('change'); await cleared('another day');
  // 10/11/2026 can be read both ways, so the order is a person's choice.
  await s.load('ticket', csv(HEAD, ['INC-EXAMPLE-1', 'Alfa Sample', 'Resolved', '10/11/2026', '10/11/2026', 'NCC_EUC']));
  await L('#dateOrder').selectOption('dmy'); await s.find(); await s.confirmAll();
  match(await recipients(), /^1 recipient/, 'one person confirmed for 10 November');
  await L('#dateOrder').selectOption('mdy'); await cleared('another date order');
});

job('the search finds what the matcher would find, and says when there is more', ['standalone'], {}, async (s) => {
  const many = Array.from({ length: 36 }, (_, i) => [`Tan Example${String.fromCharCode(97 + (i % 26))}${i}`, `tan${i}@example.com`]);
  await s.load('ticket', EXPORT);
  await s.load('directory', csv(['Name', 'Email'], ...many, ['Tan Wei-Ming', 'wm@example.com'], ['José Example-Ñuñez', 'jose@example.com'], ['Pat O’Example', 'pat@example.com']));
  await s.find();
  const row = s.L('#reviewRows tr').filter({ hasText: 'INC-EXAMPLE-3 ' });
  const search = async (query) => { await row.locator('[data-search]').fill(query); return [(await row.locator('[data-choice] option').count()) - 1, await row.locator('[data-more]').innerText()]; };
  same(await search('tan'), [20, '20 of 37 people shown. Type more of the name.'], 'more than the list can show');
  for (const [query, name] of [['wei ming', 'Tan Wei-Ming'], ['tan weiming', 'Tan Wei-Ming'], ['wei-ming tan', 'Tan Wei-Ming'], ['jose', 'José Example-Ñuñez'], ["o'example", 'Pat O’Example'], ['wm@example', 'Tan Wei-Ming']]) {
    same(await search(query), [1, ''], query);
    match(await row.locator('[data-choice]').innerText(), new RegExp(name), query);
  }
  same(await search('zzz'), [0, 'Nobody found.'], 'nobody');
});

const DAY_FIRST = csv(HEAD, ['INC-EXAMPLE-1', 'Alex Example', 'Resolved', '28/09/2026', '12/10/2026', 'NCC_EUC'], ['INC-EXAMPLE-2', 'Jamie Example', 'Resolved', '30/10/2026', '10/11/2026', 'NCC_EUC'], ['INC-EXAMPLE-3', 'Chris Example', 'Closed', '01/11/2026', '31/10/2026', 'NCC_EUC']);
for (const dateOrder of ['mdy', 'auto']) job(`other dates of the file prove the order (remembered: ${dateOrder})`, ['standalone'], { settings: { dateOrder } }, async (s) => {
  await s.load('ticket', DAY_FIRST);
  same([await s.L('#scopeDay').inputValue(), await s.L('#dateOrderRow').isVisible(), await s.text('scopeProblem')], ['2026-11-10', false, ''], 'the latest day is 10 November, and nothing is asked');
});
job('real Excel dates prove nothing about text dates', ['standalone'], {}, async (s) => {
  const date = (text) => new Date(`${text}T00:00:00`);
  await s.load('ticket', xlsx({ Tickets: [HEAD, ['INC-EXAMPLE-1', 'Alex Example', 'Resolved', date('2026-09-28'), '12/10/2026', 'NCC_EUC']] }));
  match(await s.text('scopeProblem'), /could be day-first or month-first/, 'the way Excel shows a date is not proof');
});

job('copied addresses suit Outlook, up to its limit', ['standalone'], {}, async (s) => {
  const people = Array.from({ length: 501 }, (_, i) => `Person ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26) % 26)}x${'abcdefghij'[i % 10]}${i} Example`);
  await s.load('directory', csv(['Name', 'Email'], ...people.map((name, i) => [name, `p${i}@example.com`])));
  const copy = async (count) => {
    await s.load('ticket', csv(HEAD, ...people.slice(0, count).map((name, i) => ticket(i, name)), ticket('x', 'Nobody Known')));
    await s.find(); await s.confirmAll();
    await s.F().evaluate(() => navigator.clipboard.writeText('before'));
    await s.L('#copyBcc').click();
    await s.L('#draftStatus:not(:empty)').waitFor();
    return [await s.F().evaluate(() => navigator.clipboard.readText()), await s.text('draftStatus')];
  };
  const [list, note] = await copy(60);
  same(list, people.slice(0, 60).map((_, i) => `p${i}@example.com`).join('; '), 'semicolons between the addresses');
  match(note, /^60 BCC addresses copied\..* 1 ticket is still undecided and not included\./, 'the note names who is not included');
  const [untouched, refused] = await copy(501);
  same(untouched, 'before', 'over 500: nothing is copied'); match(refused, /501 recipients is over 500/, 'and why');
});

job('lists in other shapes keep everybody', ['standalone'], {}, async (s) => {
  const people = [['Alex Example', 'alex@example.com'], ['Jamie Example', 'jamie@example.com']];
  await s.load('ticket', EXPORT);
  for (const [shape, body] of [['no headings', csv(...people)], ['one column with name and address', csv(...people.map(([name, address]) => [`${name} <${address}>`]))], ['a table that starts in column C', xlsx({ List: [[], ['', '', 'Name', 'Email'], ...people.map((p) => ['', '', ...p])] })]]) {
    await s.load('directory', body); await s.find();
    same([await s.row(1), await s.row(2)], people.map(([name, address]) => ['Unique proposal', `${name} — ${address}`]), shape);
  }
  await s.load('ticket', xlsx({ Tickets: [[], ['', ...HEAD], ['', ...ticket(1, 'Alex Example', new Date('2026-11-10T09:00:00'))]] }));
  same(await s.L('#scopeDay').inputValue(), '2026-11-10', 'an export that starts in column B: its real dates');
  await s.find(); same(await s.row(1), ['Unique proposal', 'Alex Example — alex@example.com'], 'and its tickets');
  await s.load('ticket', csv(['Requester', ...HEAD], ['Robin Helpdesk', ...ticket(1, 'Alex Example')]));
  same(await s.L('#ticket-name').inputValue(), 'Customer Name', 'the customer, not the helpdesk colleague who raised the ticket');
});

job('the draft text goes out complete, or the page says why not', ['standalone'], {}, async (s) => {
  await s.load('ticket', EXPORT); await s.load('directory', CONTACTS);
  await s.find(); await s.confirmAll();
  await s.type('draftMessage', 'Dear {name}, please answer: {link}');
  same([await s.L('#draftBadge').textContent(), await s.eml()], ['Check', ''], 'a placeholder nobody fills in');
  match(await s.text('draftStatus'), /contains \{name\}/, 'is named');
  await s.L('#downloadEml').click();
  same(await s.F().evaluate(() => document.activeElement.id), 'draftMessage', 'and the page goes to the field'); await s.L('#draftDone').click();
  const long = `${'Notice. '.repeat(700)}{link} END OF MESSAGE`;
  await s.type('draftMessage', long);
  await s.reload();
  same(await s.L('#draftMessage').inputValue(), long, 'a message of 5,600 characters is complete after a reload');
  await s.L('#draftSubject').evaluate((field) => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; field.value = 'New subject'; field.dispatchEvent(new Event('input', { bubbles: true })); });
  await s.L('#editDraft').click();
  match(await s.text('draftDialogStatus'), /could not be saved in this browser/, 'when saving fails, the page says so');
});

job('two windows keep each other’s work', ['standalone'], { settings: { groups: [] } }, async (s, { profile, target }) => {
  const other = await survey(profile, target), file = csv(HEAD, ticket(1, 'Alex Example'), [...ticket(2, 'Jamie Example').slice(0, 5), 'EUC']);
  for (const page of [s, other]) await page.load('ticket', file);
  await s.L('[data-group="EUC"]').check(); await other.L('[data-group="NCC_EUC"]').check();
  same((await s.stored()).groups.sort(), ['EUC', 'NCC_EUC'], 'both ticks are saved');
  const long = `${'Notice. '.repeat(700)}{link} END`;
  await s.type('draftMessage', long);
  await other.L('[data-group="EUC"]').check();
  same((await s.stored()).draft[3], long, 'a tick in the other window leaves the long message as it is');
  // Same customer: the other window goes on with this draft.
  await other.L('#editDraft').click(); await other.L('#draftDialog .use-other-draft').click();
  await other.L('#draftSubject').fill('Other subject'); await other.L('#draftDone').click();
  same((await s.stored()).draft.slice(1), ['Other subject', 'https://forms.example.com/r/1', long], 'subject and long message are saved together');
  await s.L('#editDraft').click(); await s.L('#draftDialog .use-other-draft').click();
  same(await s.draft(), ['', 'Other subject', 'https://forms.example.com/r/1', long], 'and the first window can use them');
  same(await s.F().evaluate(() => document.activeElement.id), 'draftSubject', 'the keyboard goes on in the texts, because the button is gone');
});

// Email had the same fault: scripts/verify-email-windows.mjs. The worst outcome is a customer who gets the texts of another one.
job('two windows for two customers', BOTH, { settings: { groups: [] } }, async (one, { profile, target }) => {
  const two = await survey(profile, target), tickets = csv(HEAD, ticket(1, 'Alex Example'), [...ticket(2, 'Jamie Example').slice(0, 5), 'NCCS_EUC']);
  const draftFor = (who) => [`desk-${who}@example.com`, `Survey for customer ${who}`, `https://forms.example.com/${who}`, `Dear customer ${who}, {link}`];
  const write = async (page, texts) => { await page.L('#editDraft').click(); for (const [i, id] of ['draftTo', 'draftSubject', 'draftLink', 'draftMessage'].entries()) await page.L(`#${id}`).fill(texts[i]); await page.L('#draftDone').click(); };
  const note = (page) => page.L('#draft .other-draft').isVisible();
  for (const [page, group, who] of [[one, 'NCC_EUC', 'one'], [two, 'NCCS_EUC', 'two']]) {
    await page.load('ticket', tickets); await page.load('directory', CONTACTS);
    await page.L(`[data-group="${group}"]`).check(); await page.find(); await page.confirmAll();
    await write(page, draftFor(who));
  }
  await one.page.waitForTimeout(300); // the browser tells the other window about every saved change
  same([await one.draft(), await two.draft()], [draftFor('one'), draftFor('two')], 'each window keeps the draft that was written in it');
  for (const [page, who, person] of [[one, 'one', 'alex@example.com'], [two, 'two', 'jamie@example.com']]) {
    const sent = mail(await page.eml());
    same([sent.to, sent.bcc, sent.subject], [`desk-${who}@example.com`, person, `Survey for customer ${who}`], `the .eml of window ${who}`);
    match(sent.text, new RegExp(`Dear customer ${who}, https://forms\\.example\\.com/${who}\\b`), `its text and link: window ${who}`);
  }
  same([await note(one), await note(two)], [true, false], 'the window whose draft is not the saved one says so');
  // The four texts belong together: nobody finds the subject of one customer with the link of another next time.
  await one.type('draftSubject', 'Survey for customer one, second try');
  same((await one.stored()).draft, draftFor('one').with(1, 'Survey for customer one, second try'), 'the whole draft is saved, not a mixture');
  await two.L('#draft .other-draft').waitFor();
  same([await two.draft(), await note(one)], [draftFor('two'), false], 'the note moves to the other window, whose draft stays');
  // Forgetting the saved texts elsewhere changes nothing here, and there is no other draft to offer.
  await two.L('#editDraft').click(); await two.L('#forgetSettings').click(); await two.L('#draftDone').click();
  await one.page.waitForTimeout(200);
  same([(await one.draft())[1], await note(one), await note(two)], ['Survey for customer one, second try', false, false], 'texts forgotten in the other window');
  await two.L('[data-group="NCC_EUC"]').check(); // saves the group and, with it, the standard texts
  await one.page.waitForTimeout(200);
  same([await note(one), await note(two)], [false, false], 'the standard texts are not offered as a draft of another window');
});

job('Find matches asks before it deletes decisions', BOTH, {}, async (s) => {
  await s.load('ticket', EXPORT); await s.load('directory', CONTACTS);
  await s.find(); same(s.asked.length, 0, 'nothing decided yet: no question');
  await s.confirmAll(); await s.L('#reviewRows tr').filter({ hasText: 'INC-EXAMPLE-3 ' }).locator('[data-action=exclude]').click();
  const before = await s.confirmed(); s.asked.length = 0;
  s.answer(false); await s.L('#match').click();
  match(s.asked.join(), /your 3 decisions/, 'the question says how many');
  same([await s.confirmed(), (await s.row(3))[0]], [before, 'Excluded'], 'after No, everything stays');
  s.answer(true); await s.L('#match').click(); await s.F().waitForFunction(() => !document.getElementById('match').disabled && !document.getElementById('review').hidden);
  same(await s.confirmed(), [], 'after Yes, it starts again');
});

job('a choice that cannot be saved is said', BOTH, { settings: { groups: [] } }, async (s) => {
  await s.load('ticket', EXPORT);
  await s.L('[data-group="NCC_EUC"]').check();
  same(/could not be saved/.test(await s.text('message')), false, 'nothing to say while saving works');
  await s.F().evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await s.L('[data-group="NCC_EUC"]').uncheck();
  match(await s.text('message'), /^Groups changed\..*could not be saved in this browser/, 'group ticks');
  await s.load('ticket', csv(HEAD, ticket(1, 'Alex Example', '10/11/2026')));
  await s.L('#dateOrder').selectOption('dmy');
  match(await s.text('message'), /^Date order changed\..*could not be saved in this browser/, 'date order');
});

// Release review of 2026-12-25 (bb4fbe0): findings 02, 03, 06, 07 and 08.
job('a customer typed in To is not kept for the next survey', BOTH, { settings: { groups: ['NCC_EUC'] } }, async (one, { profile, target }) => {
  const to = async (page) => [(await page.draft())[0], (await page.stored()).draft[0]];
  // Typed before the contact list is loaded, so nobody can know yet that this is a customer.
  await one.type('draftTo', 'desk@example.com; alex@example.com');
  same(await to(one), ['desk@example.com; alex@example.com', 'desk@example.com; alex@example.com'], 'as typed');
  await one.load('ticket', EXPORT); await one.load('directory', CONTACTS); await one.find(); await one.confirmAll();
  same(await to(one), ['desk@example.com; alex@example.com', 'desk@example.com'], 'known as a customer now: it stays in the box, with the reason, and is not saved');
  same(await one.eml(), '', 'no draft'); match(await one.text('draftStatus'), /customer address \(alex@example\.com\)/, 'the reason');
  await one.type('draftTo', 'jamie@example.com'); same(await to(one), ['jamie@example.com', ''], 'typed afterwards');
  await one.type('draftSubject', 'Next survey'); same((await one.stored()).draft.slice(0, 2), ['', 'Next survey'], 'a later change does not save it either');
  // The next survey, for other customers: in this window and after opening the page again.
  const nextTickets = csv(HEAD, ticket(9, 'Sam Example')), nextList = csv(['Name', 'Email'], ['Sam Example', 'sam@example.com']);
  const next = await survey(profile, target);
  for (const page of [next, one]) {
    await page.load('ticket', nextTickets); await page.load('directory', nextList);
    if (page === one) match(await page.text('message'), /Removed from To: jamie@example\.com, a customer of the previous contact list\.$/, 'the page says what it took away');
    await page.find(); await page.confirmAll();
    const { to: line, bcc } = mail(await page.eml());
    same([line, bcc], ['', 'sam@example.com'], page === one ? 'the same window' : 'a new window');
  }
  await one.type('draftTo', 'desk@example.com'); await one.load('directory', CONTACTS);
  same(await to(one), ['desk@example.com', 'desk@example.com'], 'the team mailbox stays');
});

job('the contacts come from the sheet that people see', BOTH, {}, async (s) => {
  await s.load('ticket', EXPORT);
  const list = (...rows) => [['Name', 'Email'], ...rows];
  await s.load('directory', workbook({ Archive: list(['Alex Example', 'past@example.com']), Current: list(['Alex Example', 'current@example.com'], ['Jamie Example', 'jamie@example.com']) }, { hidden: ['Archive'] }), 'contacts.xlsx');
  match(await s.text('directoryInfo'), /^contacts\.xlsx · 2 rows from sheet “Current”\. 1 address is only on another sheet and is not used\.$/, 'the sheet in use');
  await s.find(); same(await s.row(1), ['Unique proposal', 'Alex Example — current@example.com'], 'a hidden archive does not decide, and does not disturb');
  // A contact person above the table: found in a workbook. Where the line above is taken for the headings, nobody is confirmed unseen.
  const table = [['Name', 'Email', 'Manager Email', 'Site'], ['Alex Example', 'alex@example.com', 'boss@example.com', 'North']], above = [['Name:', 'HR desk', 'Email:', 'hr@example.com'], ...table];
  await s.load('directory', workbook({ List: above }), 'above.xlsx'); await s.find();
  same(await s.row(1), ['Unique proposal', 'Alex Example — alex@example.com'], 'the address of the customer, not of the manager');
  for (const [name, body] of [['above.csv', csv(...above)], ['plain.xlsx', workbook({ List: [['Name', 'HR desk', 'Email', 'ext. 1234'], ...table] })]]) {
    await s.load('directory', body, name); match(await s.text('directoryInfo'), /Row 2 has headings too, in other columns/, `${name}: the page says so`);
    await s.find(); same((await s.row(1))[0], 'Review required', `${name}: a person looks at it`); same(await s.L('#confirmUnique').isDisabled(), true, `${name}: nobody is confirmed together`);
    match(await s.L('#reviewRows tr').first().innerText(), /row 2 of the contact list has headings too/i, `${name}: and sees why`);
    await s.L('#directorySettings').evaluate((d) => { d.open = true; }); await s.L('#directoryHeader').fill('2'); await s.L('#directoryHeader').dispatchEvent('change'); await s.find();
    same(await s.row(1), ['Unique proposal', 'Alex Example — alex@example.com'], `${name}: with the right row everything is as usual`);
  }
  // A second table with other columns further down: only its people need a check.
  await s.load('directory', csv(['Name', 'Email', 'Site'], ['Alex Example', 'alex@example.com', 'North'], ['Name', 'Manager Email', 'Email'], ['Jamie Example', 'boss@example.com', 'jamie@example.com']), 'two-tables.csv'); await s.find();
  same([(await s.row(1))[0], (await s.row(2))[0]], ['Unique proposal', 'Review required'], 'the people above it are as usual');
  // Two lines of headings, and an older list on another sheet: the first sheet stays in use.
  await s.load('directory', workbook({ Contacts: [['Name', 'Email'], ['Nama', 'Email'], ['Jamie Example', 'jamie@example.com']], Old: list(['Jamie Example', 'jamie.old@example.com']) }), 'languages.xlsx'); await s.find();
  same(await s.row(2), ['Review required', 'Jamie Example — jamie@example.com'], 'the address of the first sheet, with a check');
  const marked = (...rows) => [['Name', 'Email_Address'], ...rows];
  await s.load('directory', workbook({ Archive: marked(['Alex Example', 'past@example.com']), Current: marked(['Alex Example', 'current@example.com']) }, { hidden: ['Archive'] }), 'marked.xlsx');
  await s.find(); same(await s.row(1), ['Unique proposal', 'Alex Example — current@example.com'], 'also with headings such as Email_Address');
  // Where the page cannot find the row or the column of the first sheet, a person chooses. No other sheet takes its place.
  const current = ['Alex Example', 'current@example.com'], past = [['Alex Example', 'past@example.com']];
  for (const Archive of [list(...past), marked(...past)]) {
    await s.load('directory', workbook({ Archive, Current: [['Contacts', ''], ...marked(current)] }, { hidden: ['Archive'] }), 'titled.xlsx');
    match(await s.text('directoryInfo'), /^titled\.xlsx — Row 2 has more values than the header/, 'not the hidden sheet'); await s.L('#directoryHeader').fill('2'); await s.L('#directoryHeader').dispatchEvent('change'); await s.find();
    same(await s.row(1), ['Unique proposal', 'Alex Example — current@example.com'], 'the row can be chosen');
  }
  await s.load('directory', workbook({ Current: [['Contact', 'Mailbox'], current], Before: marked(...past) }), 'unknown.xlsx');
  same([await s.L('#directorySheet').inputValue(), await s.L('#directory-email').inputValue()], ['Current', ''], 'not a later sheet either: the page asks for the column');
  // A hidden list is used when no other sheet has one. With addresses on a sheet that people see, each person needs a check.
  await s.load('directory', workbook({ Archive: list(...past), Cover: [['Fictional list'], ['Questions to', 'desk@example.com']] }, { hidden: ['Archive'] }), 'cover.xlsx'); await s.find();
  same(await s.row(1), ['Review required', 'Alex Example — past@example.com'], 'the hidden list, with a check');
  await s.load('directory', workbook({ Archive: list(...past), Current: [['Contact', 'Mailbox'], ['Alex Example', 'current@example.com; second@example.com']] }, { hidden: ['Archive'] }), 'pasted.xlsx'); await s.find();
  same((await s.row(1))[0], 'Review required', 'also when the addresses on the other sheet end with a semicolon'); await s.load('directory', workbook({ Current: [['Contacts', ''], ...marked(current)], Before: list(...past) }), 'before.xlsx'); await s.find();
  same(await s.row(1), ['Review required', 'Alex Example — past@example.com'], 'a later sheet is used as before, but the other address needs a check'); match(await s.L('#reviewRows tr').first().innerText(), /Another address for this name on sheet “Current”/, 'and sees it');
  await s.load('directory', workbook({ Archive: list(...past), Cover: [['Fictional list'], ['Questions to', 'desk@example.com']] }, { hidden: ['Archive'] }), 'cover-again.xlsx'); await s.find(); match(await s.L('#reviewRows tr').first().innerText(), /Sheet “Archive” is hidden in the file/, 'and why');
  await s.load('directory', workbook({ List: list(['Alex Example', 'alex@example.com'], ['Jamie Example', 'jamie@example.com']), Moved: list(['Example, Alex', 'alex.new@example.com']) }), 'moved.xlsx');
  await s.find();
  same([await s.row(1), await s.row(2)], [['Review required', 'Alex Example — alex@example.com'], ['Unique proposal', 'Jamie Example — jamie@example.com']], 'two addresses for one name: a person looks at it');
  match(await s.L('#reviewRows tr').first().innerText(), /Another address for this name on sheet “Moved”/, 'and sees why');
  same(await s.L('#confirmUnique').innerText(), 'Confirm all unique proposals (1)', 'it is not confirmed together with the others');
  await s.load('directory', workbook({ Contacts: list(['Alex Example', 'alex@example.com']), Cover: [['Fictional']] }, { hidden: ['Contacts'] }), 'hidden.xlsx');
  match(await s.text('directoryInfo'), /^hidden\.xlsx · 1 rows from sheet “Contacts”, which is hidden in the file\.$/, 'when the only list is hidden, the page says so');
});

job('a contact list that cannot be used changes nothing', BOTH, {}, async (s) => {
  await s.load('ticket', EXPORT); await s.load('directory', CONTACTS, 'first.csv'); await s.find(); await s.confirmAll();
  const before = await s.confirmed(); same(before.length, 2, 'two people confirmed');
  const twice = [['Name', 'Email', 'Email'], ['Alex Example', 'alex@example.com', 'abc@example.com']], marked = [['Name', 'E-mail:', 'E-mail:'], twice[1]], longer = 'Name,Email\nAlex Example,alex@example.com,more\n';
  for (const [name, body, reason] of [['twice.csv', csv(...twice), /unique, nonblank column names/], ['twice.xlsx', xlsx({ List: twice }), /unique, nonblank column names/], ['marked.csv', csv(...marked), /unique, nonblank column names/], ['title.csv', csv(['Contacts', '', ''], ...twice), /unique, nonblank column names/], ['longer.csv', longer, /Row 2 has more values than the header/]]) {
    await s.load('directory', body, name);
    match(await s.text('directoryInfo'), reason, `${name}: the reason`); match(await s.text('directoryInfo'), /Still using first\.csv\.$/, `${name}: what is still used`);
    same(await s.confirmed(), before, `${name}: every decision stays`);
  }
  await s.load('ticket', csv([...HEAD, 'Status'], [...ticket(1, 'Alex Example'), 'Closed']), 'twice-tickets.csv');
  match(await s.text('ticketInfo'), /unique, nonblank column names.*Still using list-\d+\.csv\.$/s, 'the same for tickets'); same(await s.confirmed(), before, 'tickets: every decision stays');
  await s.load('ticket', xlsx({ Tickets: [[...HEAD, 'Status'], [...ticket(1, 'Alex Example'), 'Closed']], Legend: [['Status', 'Meaning'], ['Resolved', 'Done']] }), 'legend.xlsx');
  match(await s.text('ticketInfo'), /Still using list-\d+\.csv\.$/, 'a list of statuses beside them is not another sheet of tickets'); same(await s.confirmed(), before, 'legend: every decision stays');
  // A list whose headings nobody can know is still loaded, so that a person can choose the row.
  await s.load('directory', 'Fictional list,,\nWho,Where,E-mail address of the person\nAlex Example,Here,alex@example.com\n', 'other.csv');
  same((await s.confirmed()).length, 0, 'the new list replaces the old one'); same(await s.L('#directorySettings').evaluate((d) => d.open), true, 'and the settings are open');
  // So is one in which another row of headings can be used: here a contact person stands above the list.
  await s.load('directory', CONTACTS, 'first.csv');
  await s.load('directory', csv(['Name', 'Email'], ['HR desk', 'hr@example.com'], ['Name', 'Email', 'Site'], ['Alex Example', 'alex@example.com', 'North']), 'above.csv');
  match(await s.text('directoryInfo'), /^above\.csv — Row 3 has more values than the header/, 'the page says what is wrong with the first row'); await s.L('#directoryHeader').fill('3'); await s.L('#directoryHeader').dispatchEvent('change');
  match(await s.text('directoryInfo'), /^above\.csv · 1 rows/, 'and the other one can be chosen');
  // So is a workbook in which another sheet can be used.
  await s.load('directory', CONTACTS, 'first.csv');
  await s.load('directory', xlsx({ All: twice, Clean: [['Name', 'Email'], ['Alex Example', 'alex@example.com']] }), 'choose.xlsx');
  match(await s.text('directoryInfo'), /^choose\.xlsx — .*unique, nonblank column names/, 'the page says what is wrong with the first sheet'); await s.L('#directorySheet').selectOption('Clean');
  match(await s.text('directoryInfo'), /^choose\.xlsx · 1 rows/, 'and the other one can be chosen');
});

job('a repeated ticket says what its other rows are', BOTH, {}, async (s) => {
  await s.load('ticket', csv(HEAD, ticket(1, 'Alex Example'), ['INC-EXAMPLE-1', 'Alex Example', 'Cancelled', '2026-11-09', '', 'NCC_EUC'], ticket(2, 'Jamie Example'))); await s.load('directory', CONTACTS); await s.find();
  match(await s.L('#reviewRows tr').first().innerText(), /Duplicate ticket ID: verify this source row \(row 3: Cancelled\)/, 'the later status of the ticket');
  same(await s.L('#confirmUnique').innerText(), 'Confirm all unique proposals (1)', 'only the other ticket is confirmed in bulk');
});

job('texts forgotten in one window do not come back from another', BOTH, { settings: { groups: [], draft: { to: 'old@example.com', subject: 'Old subject', link: 'https://forms.example.com/old', message: 'Old message {link}' } } }, async (one, { profile, target }) => {
  const two = await survey(profile, target), standard = (await (await survey(await site.profile(), target)).draft())[3];
  await one.L('#editDraft').click(); await one.L('#forgetSettings').click(); await one.L('#draftDone').click();
  await two.page.waitForTimeout(200);
  same(await two.draft(), ['old@example.com', 'Old subject', 'https://forms.example.com/old', 'Old message {link}'], 'work in the other window stays on its page');
  await two.L('#editDraft').click(); match(await two.text('draftDialogStatus'), /forgotten in another window/, 'which says so'); await two.L('#draftDone').click();
  await two.load('ticket', EXPORT); await two.L('[data-group="NCC_EUC"]').check();
  same((await two.stored()).draft, ['', 'Customer satisfaction survey', '', standard], 'a group tick saves the standard texts');
  await two.type('draftSubject', 'New subject');
  same((await two.stored()).draft, ['', 'New subject', '', standard], 'only what was written since is saved');
  await two.type('draftLink', 'https://forms.example.com/new'); await two.type('draftTo', 'old@example.com');
  same((await two.stored()).draft, ['old@example.com', 'New subject', 'https://forms.example.com/new', standard], 'also a text written again on purpose');
  await one.L('#editDraft').click(); await one.L('#draftDialog .use-other-draft').click(); await one.L('#draftDone').click();
  same(await one.draft(), ['old@example.com', 'New subject', 'https://forms.example.com/new', standard], 'the first window can use them');
  // Forgotten and written again in the same moment: when the other window hears of it, something is saved again.
  await one.F().evaluate(() => { document.getElementById('forgetSettings').click(); const box = document.getElementById('draftSubject'); box.value = 'Fresh start'; box.dispatchEvent(new Event('input', { bubbles: true })); });
  await two.page.waitForTimeout(200);
  await two.type('draftSubject', 'Second window');
  same((await two.stored()).draft, ['', 'Second window', '', standard], 'the old address and link do not come back');
  // Windows that share one process: when this one hears that the texts were removed, something new is stored already.
  await two.type('draftLink', 'https://forms.example.com/shared');
  await two.F().evaluate((key) => { dispatchEvent(new StorageEvent('storage', { key, newValue: null })); }, SETTINGS);
  await two.type('draftSubject', 'Shared process');
  same((await two.stored()).draft, ['', 'Shared process', '', standard], 'the same for windows in one process');
  // A window that was asleep when the texts were forgotten hears of it when it is shown again.
  await two.type('draftLink', 'https://forms.example.com/asleep');
  await two.F().evaluate((key) => { localStorage.removeItem(key); document.dispatchEvent(new Event('visibilitychange')); }, SETTINGS);
  await two.type('draftSubject', 'Awake again');
  same((await two.stored()).draft, ['', 'Awake again', '', standard], 'after sleeping');
});

// WhatsApp says the same: sheetNotice in src/lib/import.ts. The sheet with the most rows is used (B18), which can be an old one.
job('which sheet the tickets are from', BOTH, {}, async (s) => {
  const old = (n) => ticket(n, 'Alex Example', '2026-11-02'), today = [HEAD, ticket(8, 'Jamie Example')];
  await s.load('ticket', workbook({ 'Old tickets': [HEAD, old(1), old(2), old(3)], Tickets: today }, { hidden: ['Old tickets'] }), 'two-sheets.xlsx');
  match(await s.text('ticketInfo'), /^two-sheets\.xlsx · 3 rows from sheet “Old tickets”, which is hidden in the file\. “Tickets” \(1 row\) also has ticket columns; choose the sheet in /, 'a hidden sheet, and another one with tickets');
  await s.L('#ticketSettings').evaluate((d) => { d.open = true; }); await s.L('#ticketSheet').selectOption('Tickets');
  match(await s.text('ticketInfo'), /^two-sheets\.xlsx · 1 rows? from sheet “Tickets”\. “Old tickets” \(3 rows\) also has ticket columns/, 'after choosing the other one');
  await s.load('ticket', workbook({ Tickets: today, Teams: [['Team', 'Status'], ['EUC', 'Active'], ['System', 'Active'], ['Network', 'Active']] }), 'one-sheet.xlsx');
  match(await s.text('ticketInfo'), /^one-sheet\.xlsx · 1 rows?$/, 'nothing to say when only one sheet has tickets');
});

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs, 4); } finally { await site.close(); }
console.log(`PASS: ${checks} Survey recipient checks (standalone page and in the app)`);
