// WhatsApp Report browser check (interface review of 2026-12-24, batch 7 part 2): what the screens say, where they
// open, and that everything can be used with the keyboard. On the original page and in the app.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-whatsapp-interface.mjs
// Fictional data only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { inParallel, openSite } from './lib/site.mjs';

const XLSX = createRequire(import.meta.url)('xlsx');
const NOW = '2026-12-22T10:00:00+08:00';
const HEAD = ['Ticket ID', 'Submit Date', 'Resolved Date', 'Status', 'Assigned Engineer', 'Description', 'Assigned Group', 'Customer Name'];
const PEOPLE = [['Alex Example', 'NCC_EUC'], ['Pat Example', 'NCC_EUC'], ['Sam Example', 'NCC_SYSTEM'], ['Chris Example', 'NCC_NETWORK']];
/** Tickets of four engineers, submitted on the given day. */
const rows = (count, day = '2026-12-22') => Array.from({ length: count }, (_, i) => [`INC9000000${10 + i}`, day, '', i % 2 ? 'Pending' : 'Assigned', PEOPLE[i % 4][0], 'Fictional ticket', PEOPLE[i % 4][1], 'Jamie Example']);
const csv = (list, head = HEAD) => Buffer.from([head, ...list].map((r) => r.join(',')).join('\n') + '\n');
const file = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer });
const DAMAGED = Buffer.from('PK\u0003\u0004 this is not a workbook');
const CONFIG = 'bmc-report:config:v2';
const TEAMS = { EUC: ['Alex Example', 'Pat Example'], System: ['Sam Example'], Network: ['Chris Example'] };
const COLUMNS = { ticketId: 'Ticket ID', assignedTo: 'Assigned Engineer', status: 'Status', ticketType: '', summary: 'Description', createdDate: 'Submit Date', closedDate: 'Resolved Date', supportGroup: 'Assigned Group', contract: '' };
const saved = (teams = TEAMS) => ({ [CONFIG]: { teams, statuses: null, categories: null }, 'bmc-report:column-mapping:v2': COLUMNS });

const site = await openSite();
let checks = 0;
const ok = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks += 1; };
const match = (text, pattern, message) => { assert.match(text, pattern, message); checks += 1; };

const jobs = [];
const BOTH = ['standalone', 'app'];
const job = (name, targets, action, { storage = saved(), viewport = { width: 1500, height: 1000 }, ...options } = {}) => { for (const target of targets) jobs.push([`${name} (${target})`, async () => {
  const profile = await site.profile({ storage, viewport, ...options });
  const tab = await profile.open('whatsapp', target, { now: NOW });
  const { page, L } = tab;
  await L('.app-content h2').first().waitFor();
  const menu = (label) => L('.sidebar-nav').getByRole('button', { name: label }).click();
  const input = '.app-content input[accept*=".xlsx"]';
  const choose = async (chosen) => { if (!await L(input).count()) await menu('Upload Data'); await L(input).setInputFiles(chosen); };
  await action({
    ...tab, profile, target, menu, choose,
    /** Chooses a file on Upload Data and waits until it is the one in use. */
    load: async (chosen) => { await choose(chosen); await L('.status-source .status-value').getByText(chosen.name, { exact: true }).waitFor(); },
    share: (chosen) => page.locator('.shared-file input[type="file"]').setInputFiles(chosen),
    heading: () => L('.app-content h2').first().textContent(),
    notices: async () => (await L('.report-notice').allInnerTexts()).join('\n'),
    button: (label) => L('.app-content').getByRole('button', { name: label }),
    teams: () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).teams, CONFIG),
    /** Whether an element can be seen between the fixed bars and the lower edge. */
    inView: (selector) => page.evaluate((s) => {
      const box = document.querySelector(s)?.getBoundingClientRect(), strip = document.querySelector('.status-strip'), bar = document.querySelector('.tool-bar');
      const top = Math.max(bar?.getBoundingClientRect().bottom ?? 0, getComputedStyle(strip).position === 'sticky' ? strip.getBoundingClientRect().bottom : 0);
      return Boolean(box) && box.top >= top - 1 && box.bottom <= innerHeight + 1;
    }, selector),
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
  });
  ok(tab.errors, [], `${name}: page errors`);
  await profile.close();
}]); };

const FIRST_VISIT = { storage: { [CONFIG]: { teams: TEAMS, statuses: null, categories: null } }, viewport: { width: 1366, height: 768 } };
job('every screen and every new file starts at the top', BOTH, async ({ page, load, share, button, inView, heading, target }) => {
  const opened = async (name, warning = false) => {
    await page.waitForFunction((text) => document.querySelector('.app-content h2')?.textContent === text, name);
    ok([await inView('.app-content h2'), !warning || await inView('.report-notice')], [true, true], `${name}: heading${warning ? ' and warning' : ''} in view`);
  };
  const press = async (label) => { await button(label).scrollIntoViewIfNeeded(); await button(label).click(); };
  await load(file('older.csv', csv(rows(60, '2026-12-19'))));
  await press('Save Mapping & Continue');
  await opened('Engineer Selection');
  await press('Save Engineer Selection & Continue');
  await opened('Status and Category Rules');
  await press('Save Rules & Open Dashboard');
  await opened('Report Dashboard', true);
  if (target !== 'app') return;
  await page.evaluate(() => window.scrollTo(0, 600));
  await share(file('older-still.csv', csv(rows(60, '2026-12-18'))));
  await page.locator('.report-notice').getByText('older-still.csv').waitFor();
  match(await heading(), /Report Dashboard/, 'the same screen');
  await opened('Report Dashboard', true);
}, FIRST_VISIT);

job('a sheet picked on a phone does not move the page', BOTH, async ({ page, L, load, menu, inView }) => {
  const book = XLSX.utils.book_new();
  for (const [name, count] of [['December', 9], ['November', 4]]) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([HEAD, ...rows(count)]), name);
  await load(file('two.xlsx', Buffer.from(XLSX.write(book, { type: 'array', bookType: 'xlsx' }))));
  await menu('Upload Data');
  await L('.app-content select').scrollIntoViewIfNeeded();
  await L('.app-content select').selectOption('November');
  await page.waitForFunction(() => document.querySelectorAll('.status-strip .status-value')[2].textContent === '4');
  ok(await inView('.app-content select'), true, 'the list is still in view');
}, { viewport: { width: 390, height: 700 } });

job('the bar while WhatsApp reads a file', ['app'], async ({ page, share, slowReads }) => {
  const marks = (want) => page.waitForFunction((text) => [...document.querySelectorAll('.tool-tab-badge')].map((b) => b.textContent).join('') === text, want);
  await share(file('export.csv', csv(rows(2))));
  await marks('✓✓✓');
  await share(file('export.csv', DAMAGED));
  await marks('!!!');
  const release = await slowReads();
  await page.evaluate(() => {
    window.said = [];
    new MutationObserver(() => { const text = document.querySelector('.tool-tab-badge')?.getAttribute('title'); if (text && window.said.at(-1) !== text) window.said.push(text); }).observe(document.querySelector('.tool-bar'), { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await share(file('export.csv', csv(rows(3))));
  await page.waitForFunction(() => [...document.querySelectorAll('.tool-tab-badge')].slice(1).every((b) => b.textContent === '✓')); // the other two have read it
  ok(await page.locator('.tool-tab-badge').first().textContent(), '…', 'still reading');
  await release();
  await marks('✓✓✓');
  ok(await page.evaluate(() => window.said), ['Loading the BMC export…', 'export.csv · 3 rows'], 'and never said anything about an earlier file');
});

job('after a failed upload both files are named', BOTH, async ({ page, L, load, choose, share, target }) => {
  const FAILED = /Could not read other\.xlsx: [^]*This report still uses good\.csv\./;
  if (target === 'app') { await share(file('good.csv', csv(rows(3)))); await page.waitForFunction(() => document.querySelector('.tool-tab-badge')?.textContent === '✓'); } else await load(file('good.csv', csv(rows(3))));
  await choose(file('other.xlsx', DAMAGED));
  await L('.app-content').getByText(/Could not read other\.xlsx/).waitFor();
  match(await L('.app-content').innerText(), FAILED, 'on Upload Data');
  if (target === 'app') match(await page.locator('.shared-file-status').innerText(), FAILED, 'and in the bar');
});

job('a first file that cannot be read', BOTH, async ({ L, choose }) => {
  await choose(file('other.xlsx', DAMAGED));
  match(await L('.app-content [role="alert"]').innerText(), /^Could not read other\.xlsx: (?!.*still uses)/, 'is named, without a report that is not there');
});

job('the reason is in view on a small phone', BOTH, async ({ L, load, choose, menu, inView }) => {
  await load(file('good.csv', csv(rows(3))));
  await menu('Dashboard');
  for (const time of ['first', 'second']) {
    await choose(file(`${time}.xlsx`, DAMAGED));
    await L('.app-content [role="alert"]').getByText(`${time}.xlsx`).waitFor();
    ok(await inView('.app-content [role="alert"]'), true, `the ${time} file that cannot be read`);
  }
}, { viewport: { width: 360, height: 640 } });

job('the button at the top says what is there', BOTH, async ({ L, load, choose, menu, teams }) => {
  const pill = async () => [await L('.review-pill').innerText(), await L('.review-pill-ok').count()].map((v) => (typeof v === 'string' ? v.trim() : v));
  ok(await pill(), ['No file loaded', 0], 'before the first file');
  await choose(file('damaged.xlsx', DAMAGED));
  await L('.app-content').getByText(/Could not read damaged\.xlsx/).waitFor(); // not “Reading damaged.xlsx…”
  ok(await pill(), ['No file loaded', 0], 'after one that cannot be read');
  await load(file('columns.csv', csv(rows(4), HEAD.map((h) => (h === 'Resolved Date' ? 'Date 2' : h)))));
  ok(await pill(), ['Required column missing', 0], 'without a required column');
  await load(file('good.csv', csv(rows(4))));
  ok(await pill(), ['Validation clear', 1], 'green only when everything is there');
  await load(file('blank.csv', csv([...rows(4), ['INC900000099', '2026-12-22', '', 'Assigned', '', 'Fictional ticket', 'NCC_EUC', 'Jamie Example']])));
  match((await pill())[0], /^\d+ items? to review$/, 'with something to review');
  await menu('Engineer Selection');
  await L('summary').getByText('Advanced').click();
  await L('.app-content').getByLabel('System aliases', { exact: true }).fill('Sam Example\nAlex Example');
  await L('.app-content').getByLabel('System aliases', { exact: true }).blur();
  ok([await pill(), (await teams()).System], [['Engineer in two teams', 0], ['Sam Example', 'Alex Example']], 'and with an engineer in two teams');
});

job('no engineer is selected', BOTH, async ({ L, load, menu, notices, heading, button }) => {
  await load(file('good.csv', csv(rows(4))));
  await menu('Dashboard');
  match(await notices(), /Every ticket figure is 0, because no engineer is selected\. Choose them in Engineer Selection/, 'the report says why it is empty');
  await L('.report-notice').getByRole('button', { name: 'Engineer Selection' }).click();
  match(await heading(), /Engineer Selection/, 'and leads to the screen where they are chosen');
  await button('Use BMC suggestions').click();
  await menu('Dashboard');
  ok(await notices(), '', 'nothing to say once somebody is selected');
}, { storage: saved({ EUC: [], System: [], Network: [] }) });

job('Upload Data while a file is read, and where its button leads', BOTH, async ({ page, L, load, choose, menu, slowReads, heading }) => {
  const next = () => L('.app-content').getByRole('button', { name: /^Continue/ });
  const release = await slowReads();
  await choose(file('slow.csv', csv(rows(3))));
  match(await L('.app-content [role="status"]').allInnerTexts().then((all) => all.join()), /Reading slow\.csv…/, 'the screen says that the file is being read');
  await release();
  await L('.status-source .status-value').getByText('slow.csv', { exact: true }).waitFor();
  await menu('Upload Data');
  ok(await next().innerText(), 'Continue to Dashboard', 'a finished setup leads to the report');
  await next().click();
  match(await heading(), /Report Dashboard/, 'as the button says');
  await load(file('columns.csv', csv(rows(4), HEAD.map((h) => (h === 'Status' ? 'State' : h)))));
  await menu('Upload Data');
  ok(await next().innerText(), 'Continue to Column Mapping', 'a missing column comes first');
  await page.evaluate((key) => { const config = JSON.parse(localStorage.getItem(key)); config.teams.System.push('Alex Example'); localStorage.setItem(key, JSON.stringify(config)); }, CONFIG);
  await page.reload();
  await L('.app-content h2').first().waitFor();
  await load(file('good.csv', csv(rows(4))));
  await menu('Upload Data');
  ok(await next().innerText(), 'Continue to Engineer Selection', 'and so does an engineer in two teams');
});

job('selected engineers are removed only after a question', BOTH, async ({ page, load, menu, button, teams, L }) => {
  const asked = [];
  let answer = false;
  page.on('dialog', (dialog) => { asked.push(dialog.message()); void (answer ? dialog.accept() : dialog.dismiss()); });
  const own = { EUC: ['Alex Example', 'Old Name'], System: ['Sam Example', 'Pat Example'], Network: [] };
  await load(file('good.csv', csv(rows(8))));
  await menu('Engineer Selection');
  await button('Use BMC suggestions').click();
  match(asked.join(), /removes 2 of the 4 engineer name\(s\) selected now from their team/, 'the question says how many would go');
  await button('Clear').click();
  match(asked[1] ?? '', /removes all 4 engineer name\(s\) selected now/, 'for Clear too');
  ok(await teams(), own, 'Cancel keeps them');
  answer = true;
  await button('Use BMC suggestions').click();
  await L('.app-content').getByText('Chris Example').first().waitFor();
  ok(await teams(), { EUC: ['Alex Example', 'Pat Example'], System: ['Sam Example'], Network: ['Chris Example'] }, 'OK takes the suggestions');
  await button('Use BMC suggestions').click();
  ok(asked.length, 3, 'nobody would go: no question');
  await button('Clear').click();
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).teams.EUC.length === 0, CONFIG);
  await button('Clear').click();
  await button('Use BMC suggestions').click();
  await L('.app-content').getByLabel('Remove Alex Example').waitFor();
  ok(asked.length, 4, 'nobody selected: no question');
}, { storage: saved({ EUC: ['Alex Example', 'Old Name'], System: ['Sam Example', 'Pat Example'], Network: [] }) });

job('Add engineer with the keyboard and the mouse', BOTH, async ({ page, L, load, menu, teams }) => {
  await load(file('good.csv', csv(rows(8))));
  await menu('Engineer Selection');
  const list = (team) => L('.app-content').getByLabel(`Add engineer to ${team}`);
  await list('EUC').focus();
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowDown');
  ok(await teams(), { EUC: [], System: [], Network: [] }, 'looking through the list adds nobody');
  const chosen = await list('EUC').inputValue();
  await page.keyboard.press('Enter');
  ok([(await teams()).EUC, await page.evaluate(() => document.activeElement.id)], [[chosen], await list('EUC').getAttribute('id')], 'Enter adds the one that is shown, and the list keeps the focus');
  // Choosing in the opened list adds at once, with Enter as with the mouse: nobody has to confirm it, so nobody can forget to.
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.matches(':open'));
  await page.keyboard.press('ArrowDown');
  ok((await teams()).EUC, [chosen], 'looking through the opened list adds nobody either');
  await page.keyboard.press('Enter');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).teams.EUC.length === 2, CONFIG);
  ok(await list('EUC').inputValue(), '', 'the list is ready for the next name');
  await list('System').selectOption('Sam Example');
  ok([(await teams()).System, await list('System').inputValue()], [['Sam Example'], ''], 'with the mouse the same');
  // A name reached with the arrow keys is added when the person goes on, by any road.
  const [first] = await list('Network').evaluate((e) => [...e.options].map((o) => o.value).filter(Boolean));
  await list('Network').focus(); await page.keyboard.press('ArrowDown');
  await list('Network').evaluate((e) => e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
  ok([(await teams()).Network, await list('Network').inputValue()], [[], first], 'another window in front is not going on');
  match(await L('.app-content label[for="add-Network"]').innerText(), /press Enter to add/i, 'and the page says how to add the name that is shown');
  await page.keyboard.press('Home'); await page.keyboard.press('Tab');
  ok((await teams()).Network, [], 'back at “Select an engineer…”: nobody is added');
  await list('Network').focus(); await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  ok((await teams()).Network, [first], 'Tab adds the one that is shown');
  await L('.app-content').getByLabel(`Remove ${first}`).click();
  await list('Network').focus(); await page.keyboard.press('ArrowDown');
  await L('.app-content').getByRole('button', { name: 'Save Engineer Selection & Continue' }).click();
  ok([(await teams()).Network, await L('.app-content h2').first().innerText()], [[first], 'Status and Category Rules'], 'and so does Continue');
}, { storage: saved({ EUC: [], System: [], Network: [] }) });

job('Add engineer by typing a name', BOTH, async ({ page, L, load, menu, teams }) => {
  // The list holds Chenoa Demo (suggested for EUC), then Chen Demo and Chen Sample: "chen" finds the first,
  // the space the second, and only "chen s" the right one.
  const names = [['Chenoa Demo', 'NCC_EUC'], ['Chen Demo', 'OTHER_TEAM'], ['Chen Sample', 'OTHER_TEAM']];
  await load(file('names.csv', csv(names.map(([name, group], i) => [`INC90000001${i}`, '2026-12-22', '', 'Assigned', name, 'Fictional ticket', group, 'Jamie Example']))));
  await menu('Engineer Selection');
  const list = L('.app-content').getByLabel('Add engineer to EUC');
  await list.focus();
  await page.keyboard.type('chen sample');
  ok([(await teams()).EUC, await list.inputValue()], [[], 'Chen Sample'], 'typing looks the name up and adds nobody on the way');
  await page.keyboard.press('Enter');
  ok((await teams()).EUC, ['Chen Sample'], 'Enter adds the one that is shown');
  // The space bar opens the list, and choosing there is choosing.
  await page.waitForTimeout(1_100); // the browser takes a space as part of the name for a second
  await page.keyboard.press('Space');
  await page.waitForFunction(() => document.activeElement.matches(':open'));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).teams.EUC.length === 2, CONFIG);
  ok(await list.inputValue(), '', 'the space bar opens the list, and the choice there is added');
}, { storage: saved({ EUC: [], System: [], Network: [] }) });

job('every file can be chosen with the keyboard', BOTH, async ({ page, L, load, menu }) => {
  page.on('filechooser', () => {}); // on from the start: switching it on takes longer than the key press
  await load(file('good.csv', csv(rows(4))));
  for (const [screen, name] of [['Upload Data', /Choose or drop BMC export/], ['Engineer Selection', /Import/], ['Configuration', /Choose JSON/]]) {
    await menu(screen);
    await L('.app-content h2').first().click();
    const at = () => page.evaluate(() => { const e = document.activeElement, label = e?.labels?.[0]; return e?.type === 'file' && e.closest('.app-content') ? { name: label?.innerText ?? '', ring: label ? getComputedStyle(label).outlineStyle : 'none' } : null; });
    let found = null;
    for (let i = 0; i < 40 && !found; i += 1) { await page.keyboard.press('Tab'); found = await at(); }
    match(found?.name ?? 'never reached', name, `${screen}: the control is reached with Tab`);
    ok(found.ring, 'solid', `${screen}: and shows the focus`);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
    ok(chooser.isMultiple(), false, `${screen}: Enter opens the file window`);
  }
});

job('every field has a name and every message is announced', BOTH, async ({ page, L, load, choose, menu, button }) => {
  await load(file('good.csv', csv(rows(4))));
  for (const screen of ['Upload Data', 'Column Mapping', 'Engineer Selection', 'Rules', 'Dashboard', 'Configuration']) {
    await menu(screen);
    const found = await page.evaluate(() => ({
      fields: [...document.querySelectorAll('.app-content :is(input, select, textarea)')].filter((e) => !e.labels?.length && !e.getAttribute('aria-label')).map((e) => e.outerHTML.slice(0, 80)),
      labels: [...document.querySelectorAll('.app-content label')].filter((l) => !l.control).map((l) => l.textContent),
    }));
    ok(found, { fields: [], labels: [] }, `${screen}: every field has a label, and every label a field`);
  }
  const announced = (text) => page.evaluate((t) => { const walk = document.createTreeWalker(document.querySelector('.app-content'), NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.textContent.includes(t)) return n.parentElement.closest('[role="status"], [role="alert"]')?.getAttribute('role') ?? 'silent'; return 'absent'; }, text);
  await menu('Dashboard');
  const region = await L('.dashboard-screen > [role="status"]').elementHandle();
  await Promise.all([page.waitForEvent('download'), button('Save as PNG').click()]);
  await L('.dashboard-message').getByText('PNG export completed.').waitFor();
  ok([await announced('PNG export completed.'), await region.evaluate((e) => e.isConnected && e.textContent.includes('completed'))], ['status', true], 'the end of an export, in an element that was there before');
  await menu('Column Mapping');
  await L('.app-content').getByLabel('Status', { exact: false }).first().selectOption('');
  ok(await announced('Required mappings missing'), 'status', 'a missing column');
  await choose(file('damaged.xlsx', DAMAGED));
  await L('.app-content').getByText(/Could not read damaged\.xlsx/).waitFor(); // not “Reading damaged.xlsx…”
  ok(await announced('Could not read damaged.xlsx'), 'alert', 'a file that cannot be read');
});

job('the control in use is not hidden under the fixed bars', BOTH, async ({ page, L, load, menu }) => {
  await load(file('good.csv', csv(rows(60))));
  for (const panel of [false, true]) {
    if (panel) await L('.review-pill').click();
    for (const screen of ['Column Mapping', 'Engineer Selection', 'Rules', 'Dashboard']) {
      await menu(screen);
      // Without its charts, which come a moment later, the whole report is a Tab stop, and it is taller than the window.
      if (screen === 'Dashboard') await L('.report-canvas svg[tabindex]').nth(1).waitFor();
      await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); [...document.querySelectorAll('.app-content :is(button:enabled, select, summary)')].at(-1).focus(); });
      const hidden = [];
      for (let i = 0; i < 45; i += 1) {
        await page.keyboard.press('Shift+Tab');
        const at = await page.evaluate(() => {
          const e = document.activeElement; if (!e?.closest('.app-content')) return null;
          const box = (e.type === 'file' ? e.labels[0] : e).getBoundingClientRect(), edge = Math.max(...[...document.querySelectorAll('.tool-bar, .status-strip')].map((bar) => bar.getBoundingClientRect().bottom));
          return { name: e.id || e.textContent.slice(0, 30), covered: box.top < edge - 1 };
        });
        if (!at) break;
        if (at.covered) hidden.push(at.name);
      }
      ok(hidden, [], `${screen}${panel ? ' with the review list open' : ''}: going back with Shift+Tab`);
    }
  }
}, { viewport: { width: 1366, height: 768 } });

/** Text in the app (not in the report picture, whose colours are fixed) below 4.5 to 1. Opacity and transparent colours are blended as painted. */
const faint = (page) => page.evaluate(() => {
  const parse = (color) => { const n = color.match(/[\d.]+/g).map(Number); return /^color\(srgb/.test(color) ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1]; };
  const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); return a ? [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) : [0, 0, 0, 0]; };
  const light = (c) => [0.2126, 0.7152, 0.0722].reduce((sum, part, i) => { const v = c[i] / 255; return sum + part * (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
  const found = new Set();
  const look = (element, text, color) => {
    if (element.closest('#report-canvas, :disabled')) return;
    let ink = parse(color), paper = [0, 0, 0, 0];
    for (let e = element; e; e = e.parentElement) {
      const style = getComputedStyle(e), back = parse(style.backgroundColor), opacity = Number(style.opacity);
      ink = over(ink, back); paper = over(paper, back);
      if (opacity < 1) { ink[3] *= opacity; paper[3] *= opacity; }
    }
    const [a, b] = [ink, paper].map((c) => light(over(c, [255, 255, 255, 1]))), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const { fontSize, fontWeight } = getComputedStyle(element), size = parseFloat(fontSize);
    if (ratio < (size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700) ? 3 : 4.5)) found.add(`${ratio.toFixed(2)} ${element.className || element.tagName}: ${text.trim().slice(0, 40)}`);
  };
  const walk = document.createTreeWalker(document.querySelector('.app-shell'), NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.textContent.trim() && n.parentElement.tagName !== 'OPTION' && n.parentElement.checkVisibility({ visibilityProperty: true })) look(n.parentElement, n.textContent, getComputedStyle(n.parentElement).color);
  for (const f of document.querySelectorAll('.app-shell [placeholder]')) look(f, `placeholder ${f.placeholder}`, getComputedStyle(f, '::placeholder').color);
  return [...found];
});
for (const theme of ['light', 'dark']) job(`text can be read, ${theme}`, ['app'], async ({ page, L, load, menu, choose }) => {
  const tooFaint = async () => { await page.waitForFunction(() => !document.getAnimations().length); return faint(page); }; // colours fade when they change
  await page.evaluate((value) => localStorage.setItem('bmc-report:theme:v1', value), theme);
  await page.reload();
  await L('.app-content h2').first().waitFor();
  ok([await page.evaluate(() => document.documentElement.dataset.theme), await tooFaint()], [theme, []], 'Upload Data without a file');
  await load(file('older.csv', csv(rows(12, '2026-12-19'))));
  await L('.review-pill').click();
  for (const screen of ['Dashboard', 'Ticket Data', 'Column Mapping', 'Engineer Selection', 'Rules', 'Configuration', 'Upload Data']) {
    await menu(screen);
    await page.evaluate(() => { for (const d of document.querySelectorAll('.app-content details')) d.open = true; });
    ok(await tooFaint(), [], screen);
  }
  await choose(file('damaged.xlsx', DAMAGED));
  await L('.app-content [role="alert"]').waitFor();
  ok(await tooFaint(), [], 'Upload Data after a file that cannot be read');
});

const only = process.argv[2] ?? '', chosen = jobs.filter(([name]) => name.includes(only));
try { assert.ok(chosen.length, `No job is named “${only}”.`); await inParallel(chosen, 5); } finally { await site.close(); }
console.log(`PASS WhatsApp interface: ${checks} checks`);
