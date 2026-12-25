// Email Reports in two open windows (review of 2026-12-24): what one window saves never changes the recipients,
// texts, signature or logo of the report in the other, and nothing that a person saves is lost.
// F1, F2, F6, F11, F12, F23 and "Clear saved scope". Fictional data only.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-email-windows.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pngDataUrl } from './golden/lib/png.mjs';
import { inParallel, openSite } from './lib/site.mjs';
import { confirmedBefore } from './scope-dialog.mjs';

const KEY = 'bmc-daily-email-report:settings:v1';
const NOW = '2026-12-22T10:00:00+08:00';
const HEAD = 'Submit Date,Resolved Date,Last Modified Date,Ticket ID,Description,Status,Incident Type,Assigned Engineer,Assigned Group,Contract Number,Priority';
const FILE = [HEAD, ...['A', 'B'].map((c, i) => `2026-12-22,,2026-12-22,INC90000000${i + 1},Fictional ticket,Assigned,Incident,Alex Example,EXAMPLE_EUC,CN-EXAMPLE-${c},Low`)].join('\n') + '\n';
const LOGO = { A: pngDataUrl(120, 40, [20, 60, 120]), B: pngDataUrl(120, 40, [160, 30, 30]) };
const bytes = (url) => Buffer.from(url.split(',')[1], 'base64');
/** Everything in Email settings, for one of two customers. */
const customer = (c) => ({ to: `to@customer-${c}.example`, cc: `cc@customer-${c}.example`, bcc: `bcc@customer-${c}.example`, subject: `Tickets of Customer ${c} {date}`, greeting: `Dear Customer ${c},`, headerLogo: LOGO[c], signatureId: 'team', signatures: [signature('team', `Signed for Customer ${c}`)] });
const signature = (id, text) => ({ id, name: id, content: text, html: text });
const setup = (...contracts) => ({ groups: null, types: null, statuses: null, contracts, events: 'exclude' });

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const tools = ({ page, L, F }) => ({
  load: async (name = 'fictional.csv', body = FILE) => {
    await L('#fileInput').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(body) });
    await F().waitForFunction((n) => document.getElementById('fileLabel').textContent === n, name);
  },
  contract: async (name) => {
    await L('#contractSelection').click();
    if (await L('#allContracts').isChecked()) await L('#allContracts').uncheck();
    for (const box of await L('#contractChoices input').all()) await box.setChecked(await box.getAttribute('value') === name);
    await page.keyboard.press('Escape');
  },
  /** Opens Email settings, fills in these boxes and saves. */
  save: async (values) => {
    await L('#settingsBtn').click();
    for (const [box, value] of Object.entries(values)) await L(`#${box}`).fill(value);
    await L('#saveSettings').click();
    await L('#modal').waitFor({ state: 'hidden' });
  },
  saved: () => F().evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY),
  box: (id) => L(`#${id}`).inputValue(),
  preview: () => F().evaluate(() => document.getElementById('emailFrame').srcdoc),
  notice: () => L('#otherWindowNotice').isVisible(),
  /** The question that is open, as [title, text], or null. */
  question: () => F().evaluate(() => (document.getElementById('scopeDialog').open ? ['scopeTitle', 'scopeText'].map((id) => document.getElementById(id).textContent) : null)),
  /** How many questions were asked since the page was opened. */
  asked: () => F().evaluate(() => window.checkQuestions || 0),
  /** The .eml as [To, Cc, Bcc, greeting]; '' for a line that is not there. */
  eml: async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), L('#downloadEml').click()]);
    const [head, body] = readFileSync(await download.path(), 'utf8').split(/\r\n\r\n(?=[A-Za-z0-9+/=\r\n]+(?:$|--))/);
    return [...['To', 'Cc', 'Bcc'].map((name) => new RegExp(`^${name}: (.*)$`, 'm').exec(head)?.[1].trim() ?? ''), /Dear [^<]*/.exec(Buffer.from(body.split('--')[0], 'base64').toString())[0]];
  },
  /** Waits until this window knows the settings that the other window saved last. */
  informed: async (other) => {
    const last = await other.F().evaluate((key) => localStorage.getItem(key), KEY);
    await F().waitForFunction((value) => window.checkLastSaved === value, last);
  },
  /** Everything that leaves this window with the report, as text: the Outlook link with its copy, Copy and .eml. */
  delivered: async () => {
    await F().evaluate(() => { window.checkOut = []; });
    const out = (count) => F().waitForFunction((n) => window.checkOut.length === n && window.checkOut, count).then((handle) => handle.jsonValue());
    await L('#openOutlook').click(); await out(2);
    await L('#copyHtml').click();
    const [outlookCopy, link, copy] = await out(3);
    const [download] = await Promise.all([page.waitForEvent('download'), L('#downloadEml').click()]);
    const eml = readFileSync(await download.path(), 'utf8'), [head, ...parts] = eml.split(/\r\n--bmc-inline-images[^\r]*\r\n/);
    const body = (part) => part.slice(part.indexOf('\r\n\r\n') + 4).replace(/\s+/g, '');
    return { outlook: decodeURIComponent(link), 'Outlook copy': outlookCopy, copy, eml: [head, Buffer.from(body(parts[0]), 'base64').toString(), ...parts.slice(1).map(body)].join('\n') };
  },
});

const people = (c) => ['to', 'cc', 'bcc'].map((field) => customer(c)[field]);
const jobs = [];
/** known: who was confirmed for which contract before. Usually each customer got the own report before, and nobody that of the other. */
const job = (name, storage, action, known = { 'CN-EXAMPLE-A': people('A'), 'CN-EXAMPLE-B': people('B') }) => { for (const target of ['standalone', 'app']) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: { [KEY]: storage, ...confirmedBefore(known) } });
  await profile.context.addInitScript((key) => {
    addEventListener('storage', (event) => { if (event.key === key) window.checkLastSaved = event.newValue; });
    const show = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () { if (this.id === 'scopeDialog') window.checkQuestions = (window.checkQuestions || 0) + 1; show.call(this); };
    // What the page hands to the clipboard and to Outlook is recorded; the pages here share one clipboard.
    if (window.Clipboard) Clipboard.prototype.write = async ([item]) => { const texts = []; for (const type of ['text/html', 'text/plain']) texts.push(await (await item.getType(type)).text()); window.checkOut?.push(texts.join('\n')); };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.checkOut?.push(this.href); else click.call(this); };
  }, KEY);
  const open = async () => { const tab = await profile.open('email', target, { now: NOW }); return { ...tab, ...tools(tab) }; };
  const windows = [await open(), await open()];
  await action(...windows, open);
  for (const { errors } of windows) assert.deepEqual(errors, [], `${name}: page errors`);
  await profile.close();
}]); };

job('F1 two customers', { ...customer('A'), client: 'new' }, async (first, second) => {
  await first.load(); await first.contract('CN-EXAMPLE-A');
  await second.load(); await second.contract('CN-EXAMPLE-B');
  // Window 2 prepares the report of customer B: every box, the signature and the logo.
  const b = customer('B');
  await second.L('#settingsBtn').click();
  await second.L('#profileEditor').fill('Signed for Customer B');
  await second.L('#headerLogo').setInputFiles({ name: 'customer-b.png', mimeType: 'image/png', buffer: bytes(LOGO.B) });
  await second.L('#headerLogoStatus').getByText('Logo saved.').waitFor();
  await second.L('#modalClose').click();
  await second.save({ toInput: b.to, ccInput: b.cc, bccInput: b.bcc, subjectInput: b.subject, greetingInput: b.greeting });
  await first.informed(second);
  const own = async (tab, c, when) => {
    const other = c === 'A' ? 'B' : 'A', a = customer(c), shown = [await tab.L('#previewTo').innerText(), await tab.L('#previewCc').innerText(), await tab.L('#previewSubject').innerText()];
    ok(shown, [a.to, a.cc, a.subject.replace('{date}', '2026-12-22')], `${when}: the page shows customer ${c}`);
    const logo = (await tab.preview()).match(/src="data:image\/png;base64,([^"]+)"/)[1];
    for (const [route, text] of Object.entries(await tab.delivered())) {
      const wanted = route === 'outlook' ? [a.to, a.cc, a.bcc, shown[2]] : [a.greeting, a.signatures[0].content, `CN-EXAMPLE-${c}`, logo, ...(route === 'eml' ? [`To: ${a.to}`, `Cc: ${a.cc}`, `Bcc: ${a.bcc}`, `Subject: ${shown[2]}`] : [])];
      for (const part of wanted) assert.ok(text.includes(part), `${when}, ${route}: ${part.slice(0, 60)} is missing`);
      assert.doesNotMatch(text, new RegExp(`customer[- ]${other}\\b|CN-EXAMPLE-${other}`, 'i'), `${when}, ${route}: something of customer ${other}`);
      checks += 1;
    }
    return logo;
  };
  const logoA = await own(first, 'A', 'after window 2 saved');
  ok(await first.notice(), true, 'and window 1 says that another window saved different settings');
  // Any control may be used meanwhile: it saves its own value only.
  await first.L('#emailVariant').selectOption('C');
  await first.L('#dailyClosed').check();
  ok([(await first.saved()).to, (await first.saved()).emailVariant], [b.to, 'C'], 'a change in window 1 keeps what window 2 saved');
  ok(await own(first, 'A', 'after a harmless change'), logoA, 'the logo is still the one of customer A');
  ok(await own(second, 'B', 'window 2') === logoA, false, 'window 2 has its own logo');
  // Email settings show what was saved last; only Save settings brings it here.
  await first.L('#settingsBtn').click();
  ok([await first.box('toInput'), await first.box('greetingInput'), await first.L('#profileEditor').innerText()], [b.to, b.greeting, 'Signed for Customer B'], 'Email settings show the settings saved last');
  match(await first.L('#settingsStatus').innerText(), /^Another window saved these settings/, 'and say where they come from');
  await first.L('#modalClose').click();
  await own(first, 'A', 'after closing Email settings');
  await first.L('#settingsBtn').click(); await first.L('#saveSettings').click();
  await first.L('#scopeOk').click(); await first.L('#modal').waitFor({ state: 'hidden' }); // F23: asked first
  ok([await first.L('#previewTo').innerText(), (await first.preview()).includes('Signed for Customer B'), await first.notice()], [b.to, true, false], 'Save settings uses all of them, and the notice goes away');
});

job('F2 Save report setup', { ...customer('A'), reportContent: 'pending', reportSetup: setup('CN-EXAMPLE-A') }, async (first, second, open) => {
  await first.load(); await second.load();
  await first.contract('CN-EXAMPLE-B');
  await first.L('#saveReportSetup').click();
  await second.informed(first);
  ok(await second.L('#contractSelection').innerText(), 'CN-EXAMPLE-A', 'window 2 keeps its own scope');
  await second.L('#saveReportSetup').click();
  ok([await second.L('#setupStatus').innerText(), (await second.saved()).reportSetup.contracts], ['Setup saved', ['CN-EXAMPLE-A']], 'the scope on screen is the one stored');
  await first.informed(second);
  ok(await first.L('#setupStatus').innerText(), 'Another window changed the saved setup', 'window 1 no longer calls its own scope the saved one');
  const next = await open(); await next.load();
  ok(await next.L('#contractSelection').innerText(), 'CN-EXAMPLE-A', 'and the next visit starts with it');
});

// Release review of 2026-12-25 (bb4fbe0), finding 01: the recipients that window 2 saved met the contract that window 1
// saved again, and the next visit sent the tickets of customer A to customer B without a question.
job('01 recipients and contract that were never used together', { ...customer('A'), client: 'new', reportContent: 'pending', asAt: '2026-12-22' }, async (first, second, open) => {
  /** Presses .eml. The question that is asked, or whom the tickets of which contract go to. */
  const draft = async (tab) => {
    const file = tab.page.waitForEvent('download').catch(() => null);
    await tab.L('#downloadEml').click();
    const question = await tab.question(); if (question) return question.join('\n');
    const text = readFileSync(await (await file).path(), 'utf8'), body = Buffer.from(text.split(/\r\n--bmc-inline-images[^\r]*\r\n/)[1].split('\r\n\r\n')[1], 'base64').toString();
    return [/^To: (.*)$/m.exec(text)[1].trim(), [...new Set(body.match(/CN-EXAMPLE-\w/g))].join()].join(' gets ');
  };
  const a = 'to@customer-A.example', b = 'to@customer-B.example';
  await first.load(); await first.contract('CN-EXAMPLE-A'); await first.L('#saveReportSetup').click();
  match(await draft(first), /Not used together with this contract in this browser before: to@customer-A\.example, cc@customer-A\.example, bcc@customer-A\.example\./, 'the first time the page asks');
  await first.L('#scopeCancel').click(); match(await draft(first), /^Check who gets these tickets/, 'after Cancel it asks again');
  await Promise.all([first.page.waitForEvent('download'), first.L('#scopeOk').click()]);
  ok(await draft(first), `${a} gets CN-EXAMPLE-A`, 'after OK it does not');
  await second.load(); await second.contract('CN-EXAMPLE-B');
  await second.save({ toInput: b, ccInput: '', bccInput: '' }); await second.L('#saveReportSetup').click();
  await draft(second); await Promise.all([second.page.waitForEvent('download'), second.L('#scopeOk').click()]);
  await first.informed(second); await first.L('#saveReportSetup').click();
  ok(await draft(first), `${a} gets CN-EXAMPLE-A`, 'window 1 still has its own recipients');
  const next = await open(); await next.load();
  ok([await next.L('#contractSelection').innerText(), await next.L('#previewTo').innerText()], ['CN-EXAMPLE-A', b], 'the next visit starts with a contract and recipients that do not belong together');
  match(await draft(next), new RegExp(`Contract: CN-EXAMPLE-A\nTo: ${b}\n[^]*before: ${b}\\.`), 'and the page asks before anything leaves it');
  await next.L('#scopeCancel').click();
  for (const button of ['#copyHtml', '#openOutlook', '#downloadHtml', '#downloadWorkbook']) { await next.L(button).click(); match((await next.question())?.[0] ?? 'no question', /^Check who gets these tickets/, `${button} asks too`); await next.L('#scopeCancel').click(); }
  await next.contract('CN-EXAMPLE-B');
  ok(await draft(next), `${b} gets CN-EXAMPLE-B`, 'the right contract needs no question: it was confirmed before');
}, { 'CN-EXAMPLE-C': ['somebody@example.com'] });

// Independent review of 2026-12-25: the answer counts as long as the page is open, can be taken back, and Outlook opens for
// the people who were asked about, however long the clipboard takes.
job('01 the answer to the question', { ...customer('A'), client: 'new', reportContent: 'pending', asAt: '2026-12-22' }, async (first, second) => {
  const { L, F, page } = first, a = 'to@customer-A.example', b = 'to@customer-B.example';
  const press = async (tab, question) => {
    const file = question ? null : tab.page.waitForEvent('download'); await tab.L('#downloadEml').click(); await file;
    ok(Boolean(await tab.question()), question, question ? 'the page asks' : 'the page does not ask');
  };
  const yes = async (tab) => { await Promise.all([tab.page.waitForEvent('download'), tab.L('#scopeOk').click()]); };
  await first.load(); await second.load(); await first.contract('CN-EXAMPLE-A'); await second.contract('CN-EXAMPLE-A');
  await F().evaluate(() => { window.checkSet = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await press(first, true); await yes(first); await press(first, false);
  await F().evaluate(() => { Storage.prototype.setItem = window.checkSet; });
  await press(second, true); await yes(second); await press(second, false);
  // A wrong OK is taken back with Clear saved scope, for both windows.
  await L('#resetSetup').click(); match(await L('#toast').innerText(), /asks again who may get the tickets of a contract\.$/, 'Clear saved scope says so');
  await first.contract('CN-EXAMPLE-A'); await press(first, true); await L('#scopeCancel').click(); await press(second, true); await yes(second);
  await second.contract('CN-EXAMPLE-B'); await second.save({ toInput: b, ccInput: '', bccInput: '' }); await press(second, true); await yes(second);
  // While the report is being copied for customer A, somebody goes on with customer B.
  await F().evaluate(() => { window.checkOut = []; Clipboard.prototype.write = () => new Promise((done) => { window.checkCopied = done; }); });
  await L('#openOutlook').click(); await F().waitForFunction(() => window.checkCopied);
  await first.contract('CN-EXAMPLE-B'); await L('#settingsBtn').click(); await L('#saveSettings').click();
  await L('#scopeOk').click(); await L('#modal').waitFor({ state: 'hidden' }); // yes, the recipients that the other window saved
  ok(await L('#previewTo').innerText(), b, 'the report is for customer B now');
  await F().evaluate(() => window.checkCopied());
  match(decodeURIComponent(await F().waitForFunction(() => window.checkOut[0]).then((handle) => handle.jsonValue())), new RegExp(`^mailto:${a}\\?`), 'the copied tickets of customer A open a message to customer A');
}, { 'CN-EXAMPLE-C': ['somebody@example.com'] });

job('Clear saved scope', { ...customer('A'), reportContent: 'pending' }, async (first, second) => {
  await first.load(); await second.load();
  await first.contract('CN-EXAMPLE-B');
  await first.L('#saveReportSetup').click();
  await second.informed(first);
  await second.L('#resetSetup').click();
  ok('reportSetup' in await second.saved(), false, 'a scope saved by another window is cleared as well');
});

job('F6 Email settings open in both windows', customer('A'), async (first, second) => {
  await first.load();
  await second.L('#settingsBtn').click();
  await second.L('#ccInput').fill('mine@example.com');
  await first.save({ toInput: 'b@example.com', ccInput: 'b.copy@example.com' });
  await second.informed(first);
  ok([await second.box('toInput'), await second.box('ccInput')], ['b@example.com', 'mine@example.com'], 'a box nobody edited shows the new value, an edited one stays');
  await second.L('#saveSettings').click();
  ok((await second.question())[1].split('\n').slice(0, 2), ['To: b@example.com (this report uses to@customer-A.example now).', ''], 'F23: the question names the box that nobody edited here');
  await second.L('#scopeOk').click(); await second.L('#modal').waitFor({ state: 'hidden' });
  const { to, cc } = await second.saved();
  ok([to, cc], ['b@example.com', 'mine@example.com'], 'Save settings stores what the boxes show');
  await first.informed(second);
  ok([await first.L('#previewTo').innerText(), await first.L('#previewCc').innerText(), await first.notice()], ['b@example.com', 'b.copy@example.com', true], 'and window 1 keeps its own, with a notice');
});

job('F6 what another window saved is changed back', { ...customer('A'), headerLogo: '' }, async (first, second) => {
  // For window 2 nothing differs from what it read at the start, but a person asks for it.
  await first.L('#settingsBtn').click();
  await first.L('#profileEditor').fill('Phone 6000 0000');
  await first.L('#headerLogo').setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: bytes(LOGO.B) });
  await first.L('#headerLogoStatus').getByText('Logo saved.').waitFor();
  await first.L('#modalClose').click();
  await second.informed(first);
  await second.L('#settingsBtn').click();
  ok([await second.L('#profileEditor').innerText(), await second.L('#headerLogoThumbnail').isVisible()], ['Phone 6000 0000', true], 'window 2 shows the signature and logo saved last');
  await second.L('#profileEditor').fill('Signed for Customer A');
  await second.L('#clearHeaderLogo').click();
  await second.L('#modalClose').click();
  const { signatures, headerLogo } = await second.saved();
  ok([signatures.map((s) => s.html), headerLogo], [['Signed for Customer A'], ''], 'and stores what was done there');
});

job('F11 an open question', { ...customer('A'), client: 'new' }, async (first, second) => {
  await first.load();
  await first.F().evaluate(() => { window.checkOut = []; });
  await first.L('#copyHtml').click();
  const asked = () => first.F().evaluate(() => (document.getElementById('scopeDialog').open ? document.getElementById('scopeText').textContent : 'closed'));
  match(await asked(), /To: to@customer-A\.example/, 'the question names customer A');
  await second.save({ toInput: 'to@customer-B.example', greetingInput: 'Dear Customer B,' });
  await first.informed(second);
  match(await asked(), /To: to@customer-A\.example/, 'it stays open and stays right');
  await first.L('#scopeOk').click();
  match(await first.F().waitForFunction(() => window.checkOut[0]).then((handle) => handle.jsonValue()), /Dear Customer A,/, 'and OK copies the report it asked about');
  // A file that cannot be read cancels the question: both messages can be read.
  await first.L('#copyHtml').click();
  await first.L('#fileInput').setInputFiles({ name: 'damaged.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a workbook') });
  await first.L('#fileWarning').getByText(/Could not read damaged\.xlsx/).waitFor();
  ok(await asked(), 'closed', 'a new file closes the question');
  match(await first.L('#toast').innerText(), /the export was cancelled[\s\S]*Import failed/, 'and the message about the export is not replaced by the next one');
});

const TWO = [signature('one', 'Phone 1111'), signature('two', 'Second team')];
job('F12 signatures', { ...customer('A'), signatureId: 'one', signatures: TWO }, async (first, second) => {
  const saved = async () => Object.fromEntries((await first.saved()).signatures.map((s) => [s.name, s.content.trim()]));
  const edit = async ({ L }, name, text) => { await L('#profileList').selectOption({ label: name }); await L('#profileEditor').fill(text); };
  // Window 2 has a new signature open while window 1 changes another one.
  await second.load();
  await second.L('#settingsBtn').click();
  await second.L('#addSignature').click();
  await first.L('#settingsBtn').click();
  await edit(first, 'one', 'Phone 2222');
  await first.L('#modalClose').click();
  await second.informed(first);
  await second.L('#profileName').fill('three');
  await second.L('#profileEditor').fill('Third team');
  await second.L('#modalClose').click();
  ok(await saved(), { one: 'Phone 2222', two: 'Second team', three: 'Third team' }, 'both changes are kept');
  // Window 1 removes a signature while it is being typed in window 2, whose timer stands still, so that
  // nothing is saved yet: the edit is kept.
  await first.informed(second);
  await second.page.clock.install({ time: new Date(NOW) });
  await second.page.clock.pauseAt(new Date('2026-12-22T10:01:00+08:00'));
  await second.L('#settingsBtn').click();
  await edit(second, 'two', 'Second team, new phone');
  await first.L('#settingsBtn').click();
  await first.L('#profileList').selectOption({ label: 'two' });
  await first.L('#removeSignature').click();
  await second.informed(first);
  ok(await second.L('#profileEditor').innerText(), 'Second team, new phone', 'what is being typed stays');
  await second.L('#modalClose').click();
  ok(await saved(), { one: 'Phone 2222', two: 'Second team, new phone', three: 'Third team' }, 'an edit wins over a removal');
  // Removed with nothing edited: it stays removed, also after the other window saves something else.
  await first.L('#profileList').selectOption({ label: 'three' });
  await first.L('#removeSignature').click();
  await first.L('#modalClose').click();
  await second.informed(first);
  await second.L('#emailVariant').selectOption('B');
  await second.save({ ccInput: 'copy@example.com' });
  ok(Object.keys(await saved()), ['one', 'two'], 'a removed signature stays removed');
});

// F23 (release review): the boxes show what another window saved last. A person who corrects only the greeting must
// not send this report to the other customer: recipients that nobody wrote here are used only after a question.
const plain = (c) => ({ ...customer(c), headerLogo: '' }), recipients = ({ to, cc, bcc }) => [to, cc, bcc];
const fields = (c) => { const { to, cc, bcc, greeting } = customer(c); return { toInput: to, ccInput: cc, bccInput: bcc, greetingInput: greeting }; };
const line = (name, next, now) => `${name}: ${next} (this report uses ${now} now).`;
job('F23 only the greeting is corrected', { ...plain('A'), client: 'new' }, async (first, second) => {
  const a = plain('A'), b = plain('B'), greeting = 'Dear Customer A, good morning,', { L, page } = first;
  await first.load(); await first.contract('CN-EXAMPLE-A');
  await second.save({ ...fields('B'), subjectInput: b.subject }); await first.informed(second);
  const before = [...recipients(a), a.greeting], stored = await second.saved(), subject = () => L('#previewSubject').innerText(), subjectA = await subject();
  ok([await first.eml(), await first.asked()], [before, 0], 'F23: the report of customer A');
  for (const [way, cancel] of [['Cancel', () => L('#scopeCancel').click()], ['Escape', () => page.keyboard.press('Escape')], ['Enter at once', () => page.keyboard.press('Enter')]]) {
    await L('#settingsBtn').click(); await L('#greetingInput').fill(greeting); await L('#saveSettings').click();
    ok([await L('#previewTo').innerText(), Boolean(await first.question())], [a.to, true], `F23, ${way}: the report keeps its recipients until the question is answered`);
    const [title, text] = await first.question();
    ok([title, text.split('\n').slice(0, 3)], ['Another window saved other recipients.', [line('To', b.to, a.to), line('Cc', b.cc, a.cc), line('Bcc', b.bcc, a.bcc)]], `F23, ${way}: the question names every line that would change`);
    ok(await first.F().evaluate(() => document.activeElement.id), 'scopeCancel', `F23, ${way}: it starts on Cancel`);
    await cancel();
    await L('#toast').getByText('Cancelled: nothing was saved.').waitFor();
    ok([await first.question(), await L('#modal').isVisible(), await first.box('greetingInput')], [null, true, greeting], `F23, ${way}: Email settings stay open with everything that was typed`);
    // Nobody has to type the own recipients again to correct a greeting; the texts of customer B go as well.
    ok([await first.box('toInput'), await first.box('ccInput'), await first.box('bccInput'), await first.box('subjectInput')], [...recipients(a), a.subject], `F23, ${way}: the other boxes show what this report uses`);
    match(await L('#settingsStatus').innerText(), /^These are this report’s own settings\./, `F23, ${way}: and the note says so`);
    ok([await second.saved(), await L('#previewTo').innerText(), (await first.preview()).includes(greeting)], [stored, a.to, false], `F23, ${way}: nothing is saved or used`);
    await L('#modalClose').click();
  }
  ok(await first.eml(), before, 'F23: and the report still goes to customer A');
  // Boxes that are written here are not asked about; the others are.
  await L('#settingsBtn').click(); await L('#greetingInput').fill(greeting); await L('#toInput').fill(a.to); await L('#saveSettings').click();
  ok((await first.question())[1].split('\n').slice(0, 3), [line('Cc', b.cc, a.cc), line('Bcc', b.bcc, a.bcc), ''], 'F23: To was written here, Cc and Bcc were not');
  await L('#scopeCancel').click();
  const count = await first.asked();
  await L('#ccInput').fill(a.cc); await L('#bccInput').fill(''); await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([await first.asked() - count, await first.eml(), recipients(await first.saved()), await first.notice()], [0, [a.to, a.cc, '', greeting], [a.to, a.cc, ''], false], 'F23: every box written here: no question, and it is saved and used');
  // Cancel and Save again is all it takes to correct the greeting; what customer B signs with stays saved.
  await second.L('#settingsBtn').click(); await second.L('#profileEditor').fill('Signed for Customer B'); await second.L('#modalClose').click();
  await second.save({ ...fields('B'), subjectInput: b.subject }); await first.informed(second);
  const asked = await first.asked();
  await L('#settingsBtn').click(); await L('#greetingInput').fill(a.greeting); await L('#saveSettings').click(); await L('#scopeCancel').click();
  ok(await L('#profileEditor').innerText(), 'Signed for Customer A', 'F23: Cancel shows the signature of this report as well');
  await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([await first.asked() - asked, await first.eml(), await subject(), (await first.preview()).includes('Signed for Customer A')], [1, [a.to, a.cc, '', a.greeting], subjectA, true], 'F23: after Cancel, Save settings corrects the greeting and keeps everything else of customer A');
  ok([recipients(await first.saved()), (await first.saved()).signatures[0].content.trim(), await first.notice()], [[a.to, a.cc, ''], 'Signed for Customer B', true], 'F23: the signature edited in the other window is not lost, and the notice stays because it differs');
});

job('F23 the recipients of the other window are wanted', { ...plain('A'), client: 'new' }, async (first, second) => {
  const a = plain('A'), b = plain('B'), { L, page } = first;
  await first.load(); await first.contract('CN-EXAMPLE-A');
  await second.save(fields('B')); await first.informed(second);
  // On a phone, with the keyboard.
  await page.setViewportSize({ width: 390, height: 700 });
  await L('#settingsBtn').click(); await L('#saveSettings').click();
  ok(Boolean(await first.question()), true, 'F23: a question is asked');
  const seen = await first.F().evaluate(() => ['scopeTitle', 'scopeText', 'scopeCancel', 'scopeOk'].map((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.contains(hit); }));
  ok(seen, [true, true, true, true], 'F23: on a phone the whole question is in sight, above Email settings');
  await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  await L('#modal').waitFor({ state: 'hidden' });
  ok([await first.eml(), recipients(await first.saved()), await first.notice(), await first.asked()], [[...recipients(b), b.greeting], recipients(b), false, 1], 'F23: after OK they are used and stored, and the notice goes away');
  // The other window saves again while the question is open: OK answers only what was asked.
  await second.save({ toInput: 'second@example.com' }); await first.informed(second);
  await L('#settingsBtn').click(); await L('#saveSettings').click();
  ok((await first.question())[1].split('\n')[0], line('To', 'second@example.com', b.to), 'F23: the question');
  await second.save({ toInput: 'third@example.com\nfourth@example.com', bccInput: '' }); await first.informed(second);
  await first.load('next.csv');
  ok(Boolean(await first.question()), true, 'F23: a new file does not answer it');
  await L('#scopeOk').click();
  ok([(await first.question())?.[1].split('\n').slice(0, 2), await L('#previewTo').innerText()], [[line('To', 'third@example.com; fourth@example.com', b.to), line('Bcc', 'none', b.bcc)], b.to], 'F23: other recipients are asked about again, before they are used');
  await L('#scopeOk').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([(await first.eml()).slice(0, 3), recipients(await first.saved())], [['third@example.com, fourth@example.com', b.cc, ''], ['third@example.com\nfourth@example.com', b.cc, '']], 'F23: and then used');
  assert.equal(a.to === b.to, false);
}, { 'CN-EXAMPLE-A': [...people('A'), ...people('B'), 'third@example.com', 'fourth@example.com'] }); // here they are wanted for this contract

// A signature is saved a moment after typing. The question may come before that, or while browser storage is full.
job('F23 a signature written just before Save settings', plain('A'), async (first, second) => {
  const a = plain('A'), { L, F, page } = first, texts = async () => Object.fromEntries((await second.saved()).signatures.map((s) => [s.name, s.content.trim()]));
  await first.load(); await second.load();
  await page.clock.install({ time: new Date(NOW) }); await page.clock.pauseAt(new Date('2026-12-22T10:01:00+08:00')); // nothing is saved by itself
  const add = async (name) => { await L('#addSignature').click(); await L('#profileName').fill(name); await L('#profileEditor').fill(`Signed by ${name}`); };
  const cancel = async () => { await L('#saveSettings').click(); ok(Boolean(await first.question()), true, 'F23: a question is asked'); await L('#scopeCancel').click(); };
  const other = async (n) => { await second.save({ toInput: `other${n}@example.com` }); await first.informed(second); await L('#settingsBtn').click(); };
  const wanted = { team: 'Signed for Customer A' };
  await other(1); await add('one'); await cancel(); await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([await texts(), recipients(await second.saved())], [Object.assign(wanted, { one: 'Signed by one' }), recipients(a)], 'F23: Cancel, then Save settings: the new signature is saved');
  await other(2); await add('two'); await cancel(); await L('#modalClose').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([await texts(), (await second.saved()).to], [Object.assign(wanted, { two: 'Signed by two' }), 'other2@example.com'], 'F23: Cancel, then close: the new signature is saved, the recipients are not');
  await other(3); await L('#profileList').selectOption({ label: 'one' }); await L('#profileEditor').fill('Signed by one, new phone'); await cancel(); await page.clock.runFor(1_000);
  ok(await texts(), Object.assign(wanted, { one: 'Signed by one, new phone' }), 'F23: Cancel, then a moment later: the changed signature is saved');
  match(await L('#settingsStatus').innerText(), /^These are this report’s own settings/, 'F23: and the note is right');
  await L('#modalClose').click();
  // Full storage: the signature could not be saved, Cancel does not forget it, and later there is room.
  await other(4); await F().evaluate(() => { window.checkSet = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await add('three'); await page.clock.runFor(1_000); ok('three' in await texts(), false, 'F23: storage is full'); await cancel();
  await F().evaluate(() => { Storage.prototype.setItem = window.checkSet; }); await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok(await texts(), Object.assign(wanted, { three: 'Signed by three' }), 'F23: and with room again it is saved');
});

job('F23 other ways of saving', plain('A'), async (first, second) => {
  const a = plain('A'), b = plain('B'), { L, page } = first;
  await first.load(); await first.contract('CN-EXAMPLE-A');
  await second.save(fields('B')); await first.informed(second);
  const unchanged = async (what) => ok([await L('#previewTo').innerText(), await L('#previewCc').innerText(), await L('#previewBcc').innerText(), recipients(await first.saved()), await first.asked()], [...recipients(a), recipients(b), 0], `F23, ${what}: the report keeps its recipients, the other window its own, and nothing is asked`);
  await L('#settingsBtn').click(); await L('#profileEditor').fill('Signed again for Customer A');
  await first.F().waitForFunction((key) => localStorage.getItem(key).includes('Signed again for Customer A'), KEY); await unchanged('a signature that saves itself');
  await L('#headerLogo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: bytes(LOGO.A) }); await L('#headerLogoStatus').getByText('Logo saved.').waitFor(); await unchanged('a logo');
  await L('#clearHeaderLogo').click(); await unchanged('no logo');
  await L('#addSignature').click(); await L('#profileEditor').fill('Second'); await L('#removeSignature').click(); await unchanged('a removed signature');
  await page.keyboard.press('Escape'); await unchanged('closing the window');
  await L('#emailVariant').selectOption('C'); await L('#clientChoice').selectOption('gmail'); await L('#dailyClosed').check(); await unchanged('choices on the page');
  await L('#reportContent').selectOption('pending'); await L('#saveReportSetup').click(); await unchanged('a saved scope'); await L('#resetSetup').click(); await unchanged('no saved scope');
});

job('F23 no question without a reason', { ...plain('A'), client: 'new' }, async (first, second) => {
  const a = plain('A'), { L } = first;
  await first.load(); await first.contract('CN-EXAMPLE-A');
  await first.save({ greetingInput: 'Dear team,' }); await first.save({ toInput: 'new@example.com' }); await first.save({});
  ok([await first.asked(), await first.eml()], [0, ['new@example.com', a.cc, a.bcc, 'Dear team,']], 'F23: one window at work');
  // The same recipients, written in another way, and other changes.
  await second.save({ toInput: ' NEW@example.com ; ', bccInput: `${a.bcc};`, subjectInput: 'Another subject {date}' }); await first.informed(second);
  await first.save({ greetingInput: 'Dear all,' });
  ok([await first.asked(), await first.L('#previewSubject').innerText()], [0, 'Another subject 2026-12-22'], 'F23: the same recipients');
  // A settings file is a choice of its own.
  await L('#settingsBtn').click();
  await L('#importSettings').setInputFiles({ name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, settings: plain('B') })) });
  await L('#toast').getByText('Settings imported.').waitFor(); await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok([await first.asked(), await L('#previewTo').innerText()], [0, plain('B').to], 'F23: an imported settings file');
}, { 'CN-EXAMPLE-A': [...people('A'), 'new@example.com'] });

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs); } finally { await site.close(); }
console.log(`PASS: ${checks} checks of Email Reports in two windows (standalone and in the app)`);
