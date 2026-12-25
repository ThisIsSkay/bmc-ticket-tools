// The page of Email Reports for mouse, keyboard, screen reader and tablets (interface review of 2026-12-24).
// F3 and F12 the settings window, F14 files by keyboard and messages for a screen reader, F15 contrast,
// F16 tablets, F19 smaller points. Fictional data only.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-email-interface.mjs
import assert from 'node:assert/strict';
import { png } from './golden/lib/png.mjs';
import { inParallel, openSite } from './lib/site.mjs';

const KEY = 'bmc-daily-email-report:settings:v1';
const NOW = '2026-12-22T10:00:00+08:00';
const CSV = 'Submit Date,Resolved Date,Last Modified Date,Ticket ID,Description,Status,Incident Type,Assigned Engineer,Assigned Group,Contract Number,Priority\n2026-12-22,,2026-12-22,INC900000001,Fictional ticket,Assigned,Incident,Alex Example,EXAMPLE_EUC,CN-EXAMPLE-A,Low\n';
const SETTINGS = { to: 'to@example.com', client: 'new', signatureId: 'team', signatures: [{ id: 'team', name: 'Team', content: 'Best regards', html: 'Best regards' }] };

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };
const near = (actual, expected, message) => { assert.ok(Math.abs(actual - expected) <= 1.5, `${message}: ${actual}, expected ${expected}`); checks += 1; };

/** Visible texts that are too faint (WCAG: 4.5 to 1, large text 3 to 1). The email and its signature are not page texts. */
const tooFaint = (F) => F().evaluate(() => {
  const rgba = (c) => { const p = /^rgba?\(/.test(c) && c.match(/[\d.]+/g).map(Number); if (!p) throw new Error(`unknown colour ${c}`); return [p[0], p[1], p[2], p[3] ?? 1]; };
  const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); return a ? [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) : [0, 0, 0, 0]; };
  const light = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const faint = new Set();
  const look = (el, text, color) => {
    if (!text.trim() || !el.checkVisibility({ visibilityProperty: true }) || el.closest('#profileEditor, :disabled')) return;
    let ink = rgba(color), paper = [0, 0, 0, 0];
    for (let e = el; e; e = e.parentElement) {
      const style = getComputedStyle(e), fade = Number(style.opacity);
      ink = over(ink, rgba(style.backgroundColor)); paper = over(paper, rgba(style.backgroundColor));
      ink[3] *= fade; paper[3] *= fade;
    }
    const [a, b] = [ink, paper].map((c) => light(over(c, [255, 255, 255, 1]))), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const { fontSize, fontWeight } = getComputedStyle(el), large = parseFloat(fontSize) >= (fontWeight >= 700 ? 18.66 : 24);
    if (ratio < (large ? 3 : 4.5)) faint.add(`${ratio.toFixed(2)} "${text.trim().slice(0, 40)}"`);
  };
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = texts.nextNode(); n; n = texts.nextNode()) if (!n.parentElement.closest('script, style')) look(n.parentElement, n.data, getComputedStyle(n.parentElement).color);
  for (const box of document.querySelectorAll('[placeholder]')) if (!box.value) look(box, box.placeholder, getComputedStyle(box, '::placeholder').color);
  return [...faint];
});

const jobs = [];
const job = (name, action, { targets = ['standalone', 'app'], storage = SETTINGS, viewport = { width: 1366, height: 768 }, theme = 'light' } = {}) => { for (const target of targets) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage: storage && { [KEY]: storage }, viewport });
  await profile.context.addInitScript((value) => { if (window === window.top) localStorage.setItem('bmc-report:theme:v1', value); }, theme);
  const tab = await profile.open('email', target, { now: NOW }), { L, F } = tab;
  await action({
    ...tab, profile, target,
    load: async (body = CSV, name = 'fictional.csv') => { await L('#fileInput').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(body) }); await F().waitForFunction((n) => document.getElementById('fileLabel').textContent === n, name); },
    saved: () => F().evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY),
    focus: () => F().evaluate(() => { const e = document.activeElement; return { id: e?.id || '', inside: Boolean(e && e !== document.body && document.getElementById('modal').contains(e)) }; }),
    open: () => L('#modal').isVisible(),
    /** The middle of an element is what a click there would hit, so nothing covers it. */
    onTop: (id) => F().evaluate((i) => { const e = document.getElementById(i), r = e.getBoundingClientRect(), hit = r.width > 0 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Boolean(hit && e.contains(hit)); }, id),
  });
  assert.deepEqual(tab.errors, [], `${name}: page errors`);
  await profile.close();
}]); };

job('F3 the settings window and the mouse', async ({ page, L, open, focus }) => {
  await L('#settingsBtn').click();
  await L('#toInput').fill('team@example.com'); await L('#greetingInput').fill('Dear Example team,');
  const card = await L('.modal-card').boundingBox(), box = await L('#greetingInput').boundingBox();
  const inside = [box.x + 90, box.y + 18], outside = [card.x - 12, box.y + 20];
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 5 }); await page.mouse.up(); };
  for (const [what, from, to] of [['text selected to beyond the edge', inside, outside], ['pressed outside, released inside', outside, inside]]) {
    await drag(from, to);
    ok([await open(), await L('#toInput').inputValue(), await L('#greetingInput').inputValue()], [true, 'team@example.com', 'Dear Example team,'], `F3 ${what}: the window stays open with what was typed`);
  }
  await page.mouse.click(...outside);
  ok([await open(), (await focus()).id], [false, 'settingsBtn'], 'F3: a click outside still closes it');
});

job('F12 the settings window and the keyboard', async ({ page, L, F, open, focus, saved, onTop }) => {
  await L('#settingsBtn').focus(); await page.keyboard.press('Enter');
  ok([await open(), (await focus()).inside, await F().evaluate(() => document.getElementById('modal').matches(':modal'))], [true, true, true], 'F12: the focus goes into the window, which is the only thing in use');
  const behind = [];
  for (let i = 0; i < 45; i += 1) { await page.keyboard.press('Tab'); const { id, inside } = await focus(); if (id && !inside) behind.push(id); }
  ok(behind, [], 'F12: Tab does not reach the page behind it');
  // The clock stands still from here: a message does not end while a slow computer changes the size of the window.
  await page.clock.install({ time: new Date(NOW) }); await page.clock.pauseAt(new Date('2026-12-22T10:01:00+08:00'));
  // A message is not hidden behind the window, and stays when the window closes.
  await L('#importSettings').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await L('#toast').getByText('Settings file not used').waitFor();
  for (const size of [{ width: 390, height: 800 }, { width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size);
    ok([await onTop('toast'), await onTop('saveSettings')], [true, true], `F12, ${size.width} px: messages are shown above the window, and Save settings stays free`);
  }
  await page.keyboard.press('Escape');
  ok([await open(), (await focus()).id], [false, 'settingsBtn'], 'F12: Escape closes it and the focus returns');
  // The browser reports the closing some milliseconds later; then the message moves from the window to the page.
  await F().waitForFunction(() => !document.getElementById('modal').contains(document.getElementById('toast')));
  ok([await L('#toast').isVisible(), await onTop('toast')], [true, true], 'F12: the message stays its time');
  await page.clock.runFor(7_000); ok(await L('#toast').isVisible(), true, 'F12: 7 seconds later it is still there');
  await page.clock.runFor(2_000); ok(await L('#toast').isVisible(), false, 'F12: and it ends after 8');
  // However it is closed, a signature that is being typed is saved at once and a box is not: while the clock
  // stands still, the short delay before saving never ends by itself.
  for (const [way, close] of [['Escape', () => page.keyboard.press('Escape')], ['the × button', () => L('#modalClose').click()], ['a click outside', async () => { const card = await L('.modal-card').boundingBox(); await page.mouse.click(card.x - 12, card.y + 60); }]]) {
    await L('#settingsBtn').click();
    await L('#toInput').fill('typed@example.com'); await L('#profileEditor').fill(`Closed with ${way}`);
    await close();
    await L('#modal').waitFor({ state: 'hidden' });
    // After Escape the browser reports the closing some milliseconds later, and only then it is saved.
    await F().waitForFunction(([key, text]) => JSON.parse(localStorage.getItem(key)).signatures[0].content.trim() === text, [KEY, `Closed with ${way}`]).catch(() => {});
    const { to, signatures } = await saved();
    ok([to, signatures[0].content.trim()], ['to@example.com', `Closed with ${way}`], `F12, ${way}: the signature is saved, the address is not`);
  }
  // The × button and a click outside save at once, not only when the browser tells that the window was closed.
  for (const way of ['×', 'outside']) {
    await L('#settingsBtn').click(); await L('#profileEditor').fill(`Saved at once ${way}`);
    const stored = await F().evaluate(([key, button]) => {
      const layer = document.getElementById('modal');
      if (button) document.getElementById('modalClose').click(); else for (const type of ['pointerdown', 'pointerup', 'click']) layer.dispatchEvent(new PointerEvent(type, { bubbles: true }));
      return JSON.parse(localStorage.getItem(key)).signatures[0].content.trim();
    }, [KEY, way === '×']);
    ok([stored, await open()], [`Saved at once ${way}`, false], `F12, ${way}: the signature is saved at once`);
  }
  // The browser tells a moment later that the window was closed; it may be open again by then.
  await L('#settingsBtn').click(); await L('#profileEditor').fill('Closed and opened at once');
  await F().evaluate(() => { document.getElementById('modalClose').click(); document.getElementById('settingsBtn').click(); });
  ok([await open(), (await L('#profileEditor').innerText()).trim(), (await saved()).signatures[0].content.trim()], [true, 'Closed and opened at once', 'Closed and opened at once'], 'F12: opened again at once, the signature is there');
});

// Release review of 2026-12-25 (bb4fbe0), findings 15 and 16.
job('a signature that is typed is saved, whatever was there before', async ({ page, L, saved, reload }) => {
  const stored = async () => (await saved()).signatures.map((s) => [s.name, s.content.trim()]);
  await L('#settingsBtn').click();
  await L('#profileName').fill('Renamed Team'); // and the caret stays in the box
  await reload();
  ok(await stored(), [['Renamed Team', 'Best regards']], '16: a new name is saved while it is typed, as the text is');
  await L('#settingsBtn').click();
  page.on('dialog', (d) => d.accept());
  await L('#removeSignature').click();
  ok([await stored(), await L('#profileName').inputValue()], [[], ''], '15: the last signature is removed');
  await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok(await stored(), [], '15: Save settings alone makes none');
  await L('#settingsBtn').click();
  await L('#profileEditor').fill('Fictional Support'); await L('#profileName').fill('Autumn');
  ok(await L('#profileList').locator('option').allInnerTexts(), ['Autumn'], '15: what is typed is a new signature');
  await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  ok(await stored(), [['Autumn', 'Fictional Support']], '15: and it is saved');
  ok(await L('#signatureChoice').locator('option').allInnerTexts(), ['No signature / use email client signature', 'Autumn'], '15: and can be chosen for the report');
});

job('F12 the look of the settings window', async ({ page, L, F }) => {
  await L('#settingsBtn').click();
  const look = () => F().evaluate(() => { const r = (s) => { const { left, top, width, height } = document.querySelector(s).getBoundingClientRect(); return { left, top, width, height }; }; return { page: { width: innerWidth, height: innerHeight }, layer: r('#modal'), card: r('.modal-card'), shade: getComputedStyle(document.getElementById('modal')).backgroundColor }; });
  const wide = await look();
  ok([wide.layer.left, wide.layer.top, wide.layer.width, wide.layer.height], [0, 0, wide.page.width, wide.page.height], 'F12: the dark layer covers the page');
  near(wide.card.width, 735, 'F12: width'); near(wide.card.left, (wide.page.width - 735) / 2, 'F12: in the middle'); near(wide.card.height, wide.page.height * 0.9, 'F12: height');
  assert.match(wide.shade, /^rgba\((10, 22, 36, 0\.49|5, 10, 16, 0\.55)\)$/);
  await page.setViewportSize({ width: 390, height: 800 });
  const phone = await look();
  ok([phone.card.left, phone.card.top, phone.card.width, phone.card.height], [0, 0, phone.page.width, phone.page.height], 'F12: on a phone the window fills the screen');
});

job('F12 Email opens its settings while someone types in another tab', async ({ profile }) => {
  const { page } = await profile.open('survey', 'app', { now: NOW });
  const survey = page.frameLocator('iframe[title="Customer Survey"]');
  await survey.locator('#editDraft').click(); await survey.locator('#draftSubject').fill('');
  await page.locator('.shared-file input[type="file"]').setInputFiles({ name: 'fictional.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  // The settings open by themselves on a first visit, here in a tab that is not on screen.
  await page.waitForFunction(() => document.querySelector('iframe[title="Email Reports"]')?.contentDocument?.getElementById('modal')?.open);
  await page.keyboard.type('Typed while Email loads');
  ok(await survey.locator('#draftSubject').inputValue(), 'Typed while Email loads', 'F12: the focus stays where the person types');
}, { targets: ['app'], storage: null });

job('F14 files are chosen with the keyboard', async ({ page, L, F, focus }) => {
  // One listener for the whole check: Playwright takes over file windows only while somebody listens, and
  // switching that on again for every file is slower than a key press.
  page.on('filechooser', () => {});
  const picture = { name: 'logo.png', mimeType: 'image/png', buffer: png(120, 40) };
  /** Tab from the control before it, Enter, and the file goes in. */
  const choose = async (before, id, file) => {
    await L(before).focus();
    for (let i = 0; i < 3 && (await focus()).id !== id; i += 1) await page.keyboard.press('Tab');
    ok((await focus()).id, id, `F14 ${id}: Tab reaches it`);
    ok(await F().evaluate((i) => [document.getElementById(i), document.getElementById(i).closest('label')].some((e) => e.getBoundingClientRect().height > 10 && getComputedStyle(e).outlineStyle !== 'none'), id), true, `F14 ${id}: the focus can be seen`);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
    await chooser.setFiles(file);
  };
  await choose('#demoBtn', 'fileInput', { name: 'keyboard.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await L('#fileLabel').getByText('keyboard.csv').waitFor();
  await L('#settingsBtn').click();
  await choose('#introInput', 'headerLogo', picture);
  await L('#headerLogoStatus').getByText('Logo saved.').waitFor();
  await choose('#sigLink', 'signatureImage', picture);
  await L('#profileEditor img').waitFor();
  await choose('#exportSettings', 'importSettings', { name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, settings: { ...SETTINGS, to: 'imported@example.com' } })) });
  await F().waitForFunction(() => document.getElementById('toInput').value === 'imported@example.com');
  // With the mouse the buttons work as before.
  for (const label of ['Upload Excel / CSV', '+ Insert PNG/JPEG', 'Import settings']) {
    const window = !label.startsWith('Upload'); if (await L('#modal').isVisible() !== window) await (window ? L('#settingsBtn') : L('#modalClose')).click();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), L('label').filter({ hasText: label }).click()]);
    await chooser.setFiles([]); // cancelled
    checks += 1;
  }
});

job('F14 messages that a screen reader reads out', async ({ L, F, load }) => {
  ok(await F().evaluate(() => ['fileWarning', 'settingsStatus'].map((id) => document.getElementById(id).getAttribute('role'))), ['alert', 'alert'], 'F14: the file warning and the note beside Save settings');
  await load();
  match(await L('#fileWarning').innerText() || 'none', /^none$/, 'F14: this file needs no warning');
  // A place that is written again is read out again, also with the same words.
  await F().evaluate(() => { window.checkSaid = new Set(); for (const place of document.querySelectorAll('[role=alert], [role=status]')) new MutationObserver(() => window.checkSaid.add(place.id)).observe(place, { childList: true, characterData: true, subtree: true }); });
  const said = async (action) => { await F().evaluate(() => window.checkSaid.clear()); await action(); return F().evaluate(() => [...window.checkSaid]); };
  const anotherTheme = async () => { await L('#emailVariant').selectOption('B'); await L('#emailVariant').selectOption('A'); };
  ok(await said(anotherTheme), [], 'F14, daily report: nothing is read out again when another control is used');
  await L('#reportContent').selectOption('pending'); await L('#asAt').fill('2026-12-21');
  ok(await said(anotherTheme), [], 'F14, outstanding tickets: nothing is read out again');
  await L('#fileInput').setInputFiles({ name: 'empty.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV.split('\n')[0]) });
  await L('#fileWarning').getByText('Could not read empty.csv').waitFor();
  ok(await said(anotherTheme), [], 'F14, a file that cannot be read: the warning is not read out again');
  ok(await said(() => L('#settingsBtn').click()), [], 'F14: opening the settings reads out nothing but the window');
});

job('F19 a mistyped address', async ({ page, L, focus, open, saved, onTop }) => {
  const note = () => L('#settingsStatus').innerText(), usual = /^Signatures and the header logo are saved at once\./;
  await L('#settingsBtn').click();
  await L('#ccInput').fill('manager@example'); await L('#saveSettings').click();
  ok([await note(), await open(), (await focus()).id], ['Not an email address: Cc "manager@example". Correct it, then save.', true, 'ccInput'], 'F19: the message names the address and its box');
  await L('#ccInput').fill('manager@example.com');
  match(await note(), usual, 'F19: it goes away when the address is corrected');
  await L('#toInput').fill('one@example.com; two'); await L('#bccInput').fill('three@'); await L('#saveSettings').click();
  ok([await note(), (await focus()).id], ['Not an email address: To "two", Bcc "three@". Correct it, then save.', 'toInput'], 'F19: every box with a wrong address');
  await L('#bccInput').fill('');
  match(await note(), /^Not an email address/, 'F19: it stays while one is still wrong');
  await L('#toInput').fill('one@example.com; two@example.com');
  match(await note(), usual, 'F19: and goes away with the last one');
  // A whole list copied from Outlook, with names: the message stays short enough for the button beside it.
  await L('#toInput').fill(Array.from({ length: 30 }, (_, i) => `Fictional Person With A Long Name ${i + 1} <person${i + 1}@example.com>`).join('; '));
  for (const size of [{ width: 390, height: 700 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(size); await L('#saveSettings').click();
    ok([await note(), await onTop('saveSettings')], ['Not an email address: To "Fictional Person With A Long Name 1 <per…" and 29 more. Correct it, then save.', true], `F19, ${size.width} px: a long list`);
  }
  await L('#toInput').fill('one@example.com; two@example.com');
  await L('#saveSettings').click(); await L('#modal').waitFor({ state: 'hidden' });
  const { to, cc } = await saved(); ok([to, cc], ['one@example.com; two@example.com', 'manager@example.com'], 'F19: the corrected addresses are saved');
});

const readable = async ({ page, L, F, load }) => {
  const look = async (what) => ok(await tooFaint(F), [], `F15 ${what}: every text can be read`);
  const picture = (buffer) => L('#headerLogo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer });
  await look('no file');
  await load(); await L('#detailsToggle').click(); await L('#contractSelection').click(); await look('daily report');
  await L('#reportContent').selectOption('pending'); await L('#asAt').fill('2026-12-21'); await look('outstanding tickets');
  await L('#reportContent').selectOption('monthly'); await L('#downloadHtml').click(); await L('#scopeDialog').waitFor(); await look('the question before an export');
  await L('#scopeCancel').click(); await L('#toast').getByText('Cancelled').waitFor(); await look('monthly report and a message');
  await L('#settingsBtn').click(); await look('settings');
  await picture(png(1200, 60)); await L('#headerLogoStatus').getByText('Logo saved.').waitFor(); await look('a very wide logo');
  await picture(Buffer.from('not a picture')); await L('#headerLogoStatus').getByText('Could not read image.').waitFor(); await look('a refused logo');
  await L('#ccInput').fill('manager@example'); await L('#saveSettings').click(); await look('a mistyped address');
  await page.keyboard.press('Escape');
  await L('#fileInput').setInputFiles({ name: 'other.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2') }); await L('#fileWarning').getByText('Could not read other.csv').waitFor(); await look('a file that cannot be used');
};
job('F15 small text', readable, { targets: ['standalone'] });
for (const theme of ['light', 'dark']) job(`F15 small text, ${theme}`, readable, { targets: ['app'], theme });

job('F16 the page fits its window', async ({ page, L, F, load }) => {
  await load(); await L('#detailsToggle').click();
  for (const content of ['daily', 'pending']) {
    await L('#reportContent').selectOption(content);
    for (const width of [390, 761, 801, 834, 911, 1000, 1024, 1180, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      ok(await F().evaluate(() => ({
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        outside: [...document.querySelectorAll('.table-scroll')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > e.closest('.panel').getBoundingClientRect().right).length,
        cut: [...document.querySelectorAll('.table-scroll')].filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth && getComputedStyle(e).overflowX !== 'auto').length,
      })), { sideways: 0, outside: 0, cut: 0 }, `F16 ${content}, ${width} px: nothing beyond the window or its panel, and a wide table scrolls in its own box`);
    }
  }
});

job('F19 an emptied report date', async ({ L, load }) => {
  await load();
  const report = async () => [await L('#result').isVisible(), await L('#createdCount').innerText(), await L('#previewSubject').innerText()], last = [true, '1', 'Daily BMC Ticket Report – 2026-12-22'];
  ok([await report(), await L('#dateNote').isVisible()], [last, false], 'F19: the report of the last day in the file');
  await L('#dateInput').fill('');
  ok(await report(), last, 'F19: without a date the last report stays');
  ok(await L('#dateNote').innerText(), 'Choose a report date. The report still shows 2026-12-22.', 'F19: and the page asks for a date');
  await L('#eventFilter').selectOption('include'); await L('#reportContent').selectOption('pending');
  ok(await L('#dateNote').isVisible(), false, 'F19: the outstanding report has its own date');
  await L('#reportContent').selectOption('daily');
  ok([await report(), await L('#dateNote').isVisible()], [last, true], 'F19: also after another choice');
  await L('#dateInput').fill('2026-12-21');
  ok([await report(), await L('#dateNote').isVisible()], [[true, '0', 'Daily BMC Ticket Report – 2026-12-21'], false], 'F19: a new date gives its report');
});

job('F19 messages stay long enough to read', async ({ page, L, F, load }) => {
  await F().evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { write: async () => {}, writeText: async () => {} } });
    const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (!this.href.startsWith('mailto:')) click.call(this); };
  });
  await load();
  await page.clock.install({ time: new Date(NOW) }); await page.clock.pauseAt(new Date('2026-12-22T10:01:00+08:00'));
  // A screen reader reads what is added to a place that it knows already.
  const toast = L('#toast');
  ok(await toast.evaluate((e) => [e.getAttribute('role'), getComputedStyle(e).display === 'none', e.getBoundingClientRect().height]), ['status', false, 0], 'F19: the place for messages is there before the first message, and not seen');
  const lasts = async (what, least) => {
    const seconds = Math.max(least, (await toast.innerText()).split(/\s+/).length / 3);
    await page.clock.runFor(seconds * 1000 - 200); ok(await toast.isVisible(), true, `F19 ${what}: still there after ${seconds.toFixed(1)} seconds`);
    await page.clock.runFor(12_000); ok(await toast.isVisible(), false, `F19 ${what}: and gone in the end`);
  };
  await L('#openOutlook').click(); await L('#scopeOk').click(); await toast.getByText('press Ctrl+V').waitFor(); await lasts('what to do in Outlook', 15);
  await F().evaluate(() => { navigator.clipboard.write = undefined; });
  await L('#openOutlook').click(); await L('#scopeOk').click(); await toast.getByText('Only plain text was copied').waitFor(); await lasts('what to do when only plain text was copied', 15);
  await L('#settingsBtn').click(); await L('#saveSettings').click(); await toast.getByText('Settings saved').waitFor(); await lasts('a short message', 4);
  await L('#contractSelection').click(); await L('#allContracts').uncheck(); await L('#copyHtml').click(); await toast.getByText('No contract').waitFor(); await lasts('why nothing was exported', 4);
});

const only = process.argv[2];
try { await inParallel(only ? jobs.filter(([name]) => name.includes(only)) : jobs); } finally { await site.close(); }
console.log(`PASS: ${checks} checks of the Email Reports page (standalone and in the app)`);
