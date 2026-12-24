// Email Reports in two open windows (review of 2026-12-24): what one window saves never changes the recipients,
// texts, signature or logo of the report in the other, and nothing that a person saves is lost.
// F1, F2, F6, F11, F12 and "Clear saved scope". Fictional data only.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-email-windows.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pngDataUrl } from './golden/lib/png.mjs';
import { inParallel, openSite } from './lib/site.mjs';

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

const jobs = [];
const job = (name, storage, action) => { for (const target of ['standalone', 'app']) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: { [KEY]: storage } });
  await profile.context.addInitScript(() => {
    addEventListener('storage', (event) => { window.checkLastSaved = event.newValue; });
    // What the page hands to the clipboard and to Outlook is recorded; the pages here share one clipboard.
    if (window.Clipboard) Clipboard.prototype.write = async ([item]) => { const texts = []; for (const type of ['text/html', 'text/plain']) texts.push(await (await item.getType(type)).text()); window.checkOut?.push(texts.join('\n')); };
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.href.startsWith('mailto:')) window.checkOut?.push(this.href); else click.call(this); };
  });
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
  await first.save({});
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

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs); } finally { await site.close(); }
console.log(`PASS: ${checks} checks of Email Reports in two windows (standalone and in the app)`);
