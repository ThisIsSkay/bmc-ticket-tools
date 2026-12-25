// One BMC export goes into three tools that share rules but not code: each has its own reader. The same file
// must give the same tickets, days and duplicates in all of them, or a tool must say that it cannot read it.
// Most reading defects of 2026-12 were one copy that differed from the other two. Fictional data only.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { csv, day, workbook } from '../fixtures/make-xlsx.mjs';
import { columnSynonyms, defaultConfig, requiredColumnKeys } from '../../src/config/defaults';
import { localDateKey } from '../../src/lib/clock';
import { autoDetectColumns, parseWorkbookFile, readWorksheet, recommendWorksheet } from '../../src/lib/import';
import { dateReading as whatsappDates, normalizeRows } from '../../src/lib/normalize';
import { uniqueForReporting } from '../../src/lib/report';
import * as core from '../../prototype/daily-email/lib/report-core.mjs';
import { parseXlsx } from '../../prototype/daily-email/lib/xlsx-lite.mjs';
import * as surveyFile from '../../prototype/customer-survey/lib/import.mjs';
import { prepareScope } from '../../prototype/customer-survey/lib/scope.mjs';

const zone = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Singapore'; });
afterAll(() => { process.env.TZ = zone; });

// The Excel library that the Email and Survey pages load (one file, two copies). It sets XLSX, as in the pages.
const [library, copy] = ['daily-email', 'customer-survey'].map((page) => readFileSync(new URL(`../../prototype/${page}/vendor/xlsx.mini.min.js`, import.meta.url), 'utf8'));
vm.runInThisContext(library);
const surveyApp = readFileSync(new URL('../../prototype/customer-survey/app.mjs', import.meta.url), 'utf8');
const surveyFields = vm.runInNewContext(`(${/^const fields=(.*);$/m.exec(surveyApp)[1]}).ticket`);

const bufferOf = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
/** state: 'read', 'asks' (a person has to choose something) or 'refused'. notice: what the page says beside the figures. */
const READERS = {
  async whatsapp(name, bytes) {
    const parsed = await parseWorkbookFile(new File([bytes], name));
    const sheet = recommendWorksheet(parsed), { headers, rows } = readWorksheet(parsed, sheet), mapping = autoDetectColumns(headers, {});
    const tickets = uniqueForReporting(normalizeRows(rows, mapping, { ...defaultConfig, teams: { EUC: ['Alex Example'], System: [], Network: [] } }));
    const on = (date) => (date ? localDateKey(date) : null);
    return { state: requiredColumnKeys.some((key) => !mapping[key]) ? 'asks' : 'read', notice: whatsappDates(rows, mapping).unproven, sheet, rows: rows.length,
      tickets: tickets.map((t) => ({ row: t.sourceIndex, id: t.id.toUpperCase(), created: on(t.createdDate), resolved: on(t.closedDate), status: t.rawStatus, engineer: t.assignedTo, text: t.summary, contract: t.contract })) };
  },
  async email(name, bytes) {
    if (!/\.(csv|xlsx)$/i.test(name)) throw Error('Choose an .xlsx or .csv file.');
    const book = /\.csv$/i.test(name) ? { ...core.parseCsv(core.decodeCsv(bufferOf(bytes))), name: '' } : await parseXlsx(bufferOf(bytes)), mapping = core.detectColumns(book.headers);
    const refused = core.mandatoryColumns.some((key) => !mapping[key]) || core.repeatedColumns(book.headers, mapping).length;
    const tickets = refused ? [] : core.dedupeTickets(core.normalizeTickets(book.rows, mapping));
    return { state: refused || !tickets.length ? 'refused' : 'read', notice: core.dateReading(book.rows, mapping).unproven, sheet: book.name, rows: book.rows.length,
      tickets: tickets.map((t) => ({ row: t.rowIndex, id: t.id.toUpperCase(), created: t.created, resolved: t.resolved, status: t.status, engineer: t.assigned, text: t.description, contract: t.contract })) };
  },
  // Only Resolved tickets matter to the Survey, and it keeps every row of a repeated ticket.
  async survey(name, bytes) {
    const book = /\.csv$/i.test(name) ? { sheets: { '': surveyFile.csvRows(surveyFile.decodeCsv(bufferOf(bytes))) } } : surveyFile.readWorkbook(globalThis.XLSX, bufferOf(bytes));
    const problem = surveyFile.unusable('ticket', book.sheets); if (problem) throw Error(problem);
    const { sheet, header } = surveyFile.findTickets(book.sheets) ?? { sheet: Object.keys(book.sheets)[0], header: 1 };
    const table = surveyFile.tableFromRows(book.sheets[sheet], header - 1), mapping = surveyFile.chooseColumns(table.headers, surveyFields);
    const valuesOf = (heading) => table.rows.map((row, i) => { const at = book.sheets[sheet][header - 1].findIndex((h) => String(h ?? '').trim() === heading), raw = book.raw?.[sheet][table.rowNumbers[i] - 1]?.[at]; return typeof raw === 'number' ? raw : row[heading]; });
    const scope = prepareScope(table.rows, mapping, mapping.resolved ? valuesOf(mapping.resolved) : [], 'auto', table.headers.filter((h) => h !== mapping.resolved && /\bdate\b/i.test(h)).flatMap(valuesOf));
    return { state: ['name', 'status', 'resolved', 'group'].some((key) => !mapping[key]) || scope.needsOrder ? 'asks' : 'read', notice: '', sheet, rows: table.rows.length,
      resolved: (scope.tickets ?? []).map((t) => ({ row: t.index, id: String(table.rows[t.index][mapping.ticket] ?? '').toUpperCase(), resolved: t.day })) };
  },
};
const readAll = async (name, bytes) => Object.fromEntries(await Promise.all(Object.entries(READERS).map(async ([tool, read]) => [tool, await read(name, bytes).catch((error) => ({ state: 'refused', notice: error.message }))])));

/** What the tools that read the file see differently; nothing of it would be visible on their pages. */
function differences({ whatsapp, email, survey }) {
  const found = [], read = (result) => result.state === 'read' && !result.notice;
  const loaded = Object.entries({ whatsapp, email, survey }).filter(([, result]) => read(result));
  for (const key of ['rows', 'sheet']) if (new Set(loaded.map(([, result]) => result[key]).map((v) => (v === 'Sheet1' || v === 'CSV' ? '' : v))).size > 1) found.push(`${key}: ${loaded.map(([tool, result]) => `${tool} ${result[key]}`).join(', ')}`);
  if (read(whatsapp) && read(email)) {
    const ofEmail = new Map(email.tickets.map((t) => [t.row, t])), rows = new Set(whatsapp.tickets.map((t) => t.row));
    for (const t of whatsapp.tickets) if (!ofEmail.has(t.row)) found.push(`only WhatsApp counts row ${t.row} (${t.id})`); else for (const key in t) if (t[key] !== ofEmail.get(t.row)[key]) found.push(`${key} of ${t.id}: WhatsApp ${JSON.stringify(t[key])}, Email ${JSON.stringify(ofEmail.get(t.row)[key])}`);
    for (const t of email.tickets) if (!rows.has(t.row)) found.push(`only Email counts row ${t.row} (${t.id})`);
  }
  if (read(survey)) for (const [tool, result] of loaded.filter(([, r]) => r.tickets)) for (const t of result.tickets.filter((x) => /^resolved$/i.test(x.status))) {
    const same = survey.resolved.find((x) => x.row === t.row);
    if (!same || same.resolved !== t.resolved || same.id !== t.id) found.push(`Resolved ${t.id}: ${tool} ${t.resolved}, Survey ${same ? `${same.id} ${same.resolved}` : 'does not have it'}`);
  }
  return found;
}
const states = (result) => Object.values(result).map((r) => r.state).join(' ');

const HEAD = ['Submit Date', 'Submitter', 'Resolved Date', 'Last Modified Date', 'Customer Company', 'Customer Name', 'Status', 'Incident Type', 'Ticket ID', 'Description', 'Assigned Group', 'Assigned Engineer', 'Priority', 'Contract Number'];
const ticket = (id, { status = 'Resolved', created = '2026-12-22 09:00', resolved = '2026-12-22 17:00', modified = '', customer = 'Casey Example', text = 'Fictional ticket' } = {}) => [created, 'Portal', resolved, modified, 'Example Company', customer, status, 'Type', id, text, 'NCC_EUC', 'Alex Example', 'Low', 'CN-EXAMPLE-1'];
const real = (id, resolved, created = '2026-12-21 23:59', more = {}) => ticket(id, { resolved: day(resolved), created: day(created), modified: day(resolved), ...more });
const TICKETS = [ticket('INC000000000001', { status: 'Assigned', created: day('2026-12-22 09:00'), resolved: '', modified: day('2026-12-22 09:00') }), real('INC000000000002', '2026-12-22 17:30'), real('SRV000000000003', '2026-12-21 00:00', '2026-12-20 00:00', { customer: 'Drew Example' })];
const TABLE = [HEAD, ...TICKETS];
const heading = (from, to) => [HEAD.map((h) => (h === from ? to : h)), ...TICKETS];
const beside = (name, value, first = false) => TABLE.map((row, i) => { const cell = i ? value(i) : name; return first ? [cell, ...row] : [...row, cell]; });
const iso = (value) => ({ xml: `<c{ref} t="d" s="1"><v>${value}</v></c>` });
const x = (sheets, options, name = 'export.xlsx') => [name, workbook(Array.isArray(sheets) ? { Tickets: sheets } : sheets, options)];
const c = (rows, mark) => ['export.csv', csv([HEAD, ...rows], mark)];
const raw = (text, name = 'export.csv') => [name, new TextEncoder().encode(text)];
const line = (values) => values.join(',');

describe('the same file in all three tools', () => {
  it('Email and Survey load the same Excel library', () => expect(copy === library).toBe(true));
  const READ = 'read read read';
  it.each([
    ['real dates', READ, x(TABLE)],
    ['three empty sheets first and a wrong size', READ, x({ '1-Export': [], '2-Export': [], '3-Export': [], '4-All Tickets': TABLE }, { dimension: 'A1' })],
    ['a hidden sheet with more tickets', READ, x({ Old: [...TABLE, real('INC000000000008', '2026-11-01 09:00')], Tickets: TABLE }, { hidden: ['Old'] })],
    ['a longer sheet with something else', READ, x({ List: [['Name', 'Status'], ...Array.from({ length: 30 }, (_, i) => [`Item ${i}`, 'Example'])], Tickets: TABLE })],
    ['two sheets of the same size', READ, x({ December: TABLE, November: [HEAD, ...TICKETS.map((row) => real(`${row[8]}9`, '2026-11-22 10:00'))] })],
    ['texts inside the cells', READ, x(TABLE, { shared: false })],
    ['a name before every element, as .NET programs write', READ, x(TABLE, { prefix: 'x' })],
    ['cells and rows without their address', READ, x(TABLE, { cellRef: false, rowRef: false })],
    ['text with several formats in one cell', READ, x(TABLE, { text: (v, safe) => `<si><r><rPr><b/></rPr><t xml:space="preserve">${safe(v.slice(0, 3))}</t></r><r><t xml:space="preserve">${safe(v.slice(3))}</t></r></si>` })],
    ['dates written as text by the program', READ, x([HEAD, ticket('INC000000000001', { created: iso('2026-12-22T00:00:00'), resolved: iso('2026-12-22T23:30:00') })])],
    ['dates as plain numbers', READ, x([HEAD, ticket('INC000000000001', { created: day('2026-12-22 23:30').serial, resolved: day('2026-12-22 23:59:59').serial })])],
    ['midnight a hair below the whole number', READ, x([HEAD, ticket('INC000000000001', { created: { serial: day('2026-12-22').serial - 1e-11 }, resolved: { serial: day('2026-12-22').serial - 1e-11 } })])],
    ['a workbook that counts from 1904', READ, x([HEAD, ticket('INC000000000001', { created: { serial: day('2026-12-21 10:00').serial - 1462 }, resolved: { serial: day('2026-12-22 10:00').serial - 1462 } })], { date1904: true })],
    ['text written as Excel writes line breaks', READ, x([HEAD, ticket('INC000000000001', { created: day('2026-12-22 09:00'), resolved: day('2026-12-22 10:00'), text: 'Line one_x000D_\nline two' })])],
    ['a cell with an error', READ, x([HEAD, [...real('INC000000000001', '2026-12-22 10:00').slice(0, 13), { xml: '<c{ref} t="e"><v>#N/A</v></c>' }]])],
    ['blank rows and columns before the table', READ, x([[], [], ...TABLE.map((row) => ['', '', ...row])])],
    ['a second column with a similar name: Display ID', READ, x(beside('Display ID', (i) => `REQ00000000000${i}`))],
    ['the same, before Ticket ID', READ, x(beside('Display ID', (i) => `REQ00000000000${i}`, true))],
    ['Incident ID before Ticket ID', READ, x(beside('Incident ID', (i) => `REQ00000000000${i}`, true))],
    ['Closed Date before Resolved Date', READ, x(beside('Closed Date', () => day('2026-12-25 10:00'), true))],
    ['headings in capitals', READ, x([HEAD.map((h) => h.toUpperCase()), ...TICKETS])],
    ['headings with a line break, and a smaller sheet without', READ, x({ Main: [HEAD.map((h) => h.replace(' ', '\n')), ...TICKETS], Notes: [['Ticket ID', 'Status'], ['INC000000000009', 'Resolved']] })],
    ['headings with no-break spaces', READ, x([HEAD.map((h) => h.replace(' ', '\u00a0')), ...TICKETS])],
    ['headings with _ or *, and a smaller sheet without', READ, x({ Main: [HEAD.map((h, i) => (i % 2 ? h.replace(' ', '_') : `${h} *`)), ...TICKETS], Notes: [['Ticket ID', 'Status'], ['INC000000000009', 'Resolved']] })],
    ['a heading with a character that nobody sees', READ, x(heading('Ticket ID', 'Ticket ID\u200b'))],
    ['a second sheet of the same size with a heading twice', READ, x({ Tickets: TABLE, Copy: beside('Assigned Engineer', () => 'Jamie Example') })],
    ['the last second of a day, with a part of it', READ, x([HEAD, ticket('INC000000000001', { created: { serial: day('2026-12-21 23:59:59').serial + 0.7 / 86400 }, resolved: { serial: day('2026-12-21 23:59:59').serial + 0.7 / 86400 } })])],
    ['a heading twice', 'asks refused refused', x(beside('Status', () => 'Closed'))],
    ['no Status column', 'asks refused asks', x(heading('Status', 'Something else'))],
    ['commas', READ, c([ticket('INC000000000001')])],
    ['semicolons', READ, c([ticket('INC000000000001')], ';')],
    ['tabs', READ, c([ticket('INC000000000001')], '\t')],
    ['a line break and quotation marks inside a value', READ, c([ticket('INC000000000001', { text: 'Line one\nline "two", end' }), ticket('INC000000000002')])],
    ['an inch mark in a value without quotation marks', READ, raw([line(HEAD), line(ticket('INC000000000001', { text: 'Fictional 24" monitor' }))].join('\n'))],
    ['a first line that names the separator', READ, raw(['sep=;', HEAD.join(';'), ticket('INC000000000001').join(';')].join('\r\n'))],
    ['text after a closing quotation mark', 'refused refused refused', raw([line(HEAD), line(ticket('INC000000000001', { text: '"Two" words' }))].join('\n'))],
    ['a quotation mark that never closes', 'refused refused refused', raw([line(HEAD), line(ticket('INC000000000001', { text: '"never closed' }))].join('\n'))],
    ['a damaged workbook', 'refused refused refused', ['export.xlsx', workbook({ Tickets: TABLE }).slice(0, 900)]],
    ['the older Windows encoding', 'read read refused', ['export.csv', Uint8Array.from([...[line(HEAD), line(ticket('INC000000000001', { customer: 'Zo\u00e9 Example' }))].join('\n')].map((ch) => ch.charCodeAt(0)))]],
    ['a repeated ticket, the newest row first', READ, c([ticket('INC000000000001', { modified: '2026-12-22 10:00' }), ticket('INC000000000001', { modified: '2026-12-20 10:00', status: 'Assigned', resolved: '' })])],
    ['a repeated ticket in small letters', READ, c([ticket('INC000000000001', { status: 'Assigned', resolved: '' }), ticket('inc000000000001')])],
    ['a repeated ticket with a hidden character', READ, c([ticket('INC000000000001', { status: 'Assigned', resolved: '' }), ticket('INC000000000001\u200b')])],
    ['the day first, proven by another ticket', READ, c([ticket('INC000000000001', { resolved: '10/11/2026 10:00', created: '09/11/2026 10:00' }), ticket('INC000000000002', { resolved: '25/11/2026 10:00', created: '24/11/2026 10:00' })])],
    ['the month first, proven by another ticket', READ, c([ticket('INC000000000001', { resolved: '11/10/2026 10:00', created: '11/09/2026 10:00' }), ticket('INC000000000002', { resolved: '11/25/2026 10:00', created: '11/24/2026 10:00' })])],
    ['the order proven only by a date that is not Resolved', READ, c([ticket('INC000000000001', { status: 'Assigned', resolved: '', created: '25/11/2026 09:00' }), ticket('INC000000000002', { resolved: '10/11/2026 10:00', created: '09/11/2026 10:00' })])],
    ['a date that does not exist, beside dates that prove the order', READ, c([ticket('INC000000000001', { resolved: '10/11/2026 10:00', created: '25/10/2026 10:00' }), ticket('INC000000000002', { status: 'Assigned', resolved: '', created: '01/32/2026' })])],
    ['an order nobody can prove', 'read read asks', c([ticket('INC000000000001', { resolved: '10/11/2026 10:00', created: '09/11/2026 10:00' })])],
    ...['22.12.2026 10:00', '22-12-2026 10:00', '22/12/26 10:00', '2026-12-22', '2026-12-22T10:00:00', '2026-12-21T17:30:00Z', '2026-12-21T17:30:00.000+0000', '2026-12-22T01:30:00+08:00', '2026/12/22 10:00', '22 Dec 2026 10:00', '22-Dec-2026 10:00', '22/12/2026 9:05 PM', '22/12/2026, 9:05 pm', '22-Dec-26', '22 December 2026 10:00', 'Dec 22, 2026 10:00', 'Tue Dec 22 10:00:00 SGT 2026', '2026.12.22', '46378', '46378.9', '46377.9999999', 'Mon Dec 21 17:30:00 UTC 2026', '21/12/2026 5:30 PM GMT', '22-Dec-2026 01:30 +0800'].map((text) => [`the date written as ${text}`, READ, c([ticket('INC000000000001', { created: text, resolved: text })])]),
    ...['Tue 12/11/2026', '30/02/2026', '20261222', 'tomorrow'].map((text) => [`${text}, which is not read as a date`, READ, c([ticket('INC000000000001', { resolved: '2026-12-22' }), ticket('INC000000000002', { created: text, resolved: text })])]),
  ])('%s', async (_, expected, [name, bytes]) => {
    const result = await readAll(name, bytes);
    expect(differences(result)).toEqual([]);
    expect(`${states(result)}${Object.values(result).filter((r) => r.state === 'refused').map((r) => ` (${r.notice})`).join('')}`).toMatch(new RegExp(`^${expected}`));
  });

  // The dates and the status decide the figures. The other columns are only shown, or differ in names that one tool alone knows.
  it('two columns for the same thing: WhatsApp and Email use the same one', () => {
    const usual = { created: 'Submit Date', resolved: 'Resolved Date', status: 'Status' }, wrong = [];
    for (const [email, whatsapp, name] of [['created', 'createdDate', 'creation date'], ['resolved', 'closedDate', 'close date'], ['status', 'status', 'ticket status']]) {
      const known = [...columnSynonyms[whatsapp], name], rest = ['Ticket ID', ...Object.keys(usual).filter((key) => key !== email).map((key) => usual[key])];
      for (const one of known) for (const two of known) if (one !== two) { // the same heading twice: see above
        const headers = [one, two, ...rest], [w, e] = [autoDetectColumns(headers, {})[whatsapp], core.detectColumns(headers)[email]];
        if (w !== e) wrong.push(`${one} + ${two}: WhatsApp ${w || 'none'}, Email ${e || 'none'}`);
      }
    }
    expect([...new Set(wrong)]).toEqual([]);
  });

  it('300 random exports: columns, sheets, dates, repeated tickets and gaps in every combination', async () => {
    let seed = 20261224; // the same files in every run (mulberry32)
    const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const below = (n) => Math.floor(random() * n), pick = (list) => list[below(list.length)], often = (part) => random() < part, two = (n) => String(n).padStart(2, '0');
    const written = [(y, m, d, t) => `${two(d)}/${two(m)}/${y} ${t}`, (y, m, d, t) => `${m}/${d}/${y} ${t}`, (y, m, d, t) => `${y}-${two(m)}-${two(d)} ${t}:07`, (y, m, d, t) => `${y}-${two(m)}-${two(d)}T${t}:00+08:00`, (y, m, d) => `${two(d)}.${two(m)}.${y}`, (y, m, d, t) => `${d}-${m}-${String(y).slice(2)} ${t}`];
    const all = { read: 0 }, wrong = [];
    for (let n = 0; n < 300; n += 1) {
      const cells = often(0.4), style = pick(written), numbers = often(0.3), when = () => { const y = 2026, m = pick([11, 12]), d = 1 + below(28), t = `${two(below(24))}:${two(below(60))}`; const value = day(`${y}-${m}-${d} ${t}`); return !cells ? style(y, m, d, t) : numbers ? value.serial : value; };
      const ids = Array.from({ length: 6 }, (_, i) => `${pick(['INC', 'SRV', 'FSC', 'EVT'])}${String(100 + i).padStart(12, '0')}`);
      const row = () => { const status = pick(['Assigned', 'Pending', 'Resolved', 'Resolved', ' resolved', 'Closed', 'Cancelled', 'On Hold', '']), id = pick(ids); return [often(0.95) ? when() : '', 'Portal', /res|clo/i.test(status) && often(0.9) ? when() : '', often(0.8) ? when() : '', 'Example Company', 'Casey Example', status, 'Type', often(0.1) ? id.toLowerCase() : often(0.05) ? '' : id, pick(['Fictional ticket', 'Line one\nline two', 'Comma, inside', '"Quoted" text', 'é 中文', '=1+1', ' spaces ', '']), pick(['NCC_EUC', 'EUC', 'NCC_SYSTEM', '']), pick(['Alex Example', 'ALEX EXAMPLE', 'Sam Example', '']), 'Low', pick(['CN-1', '000123', ''])]; };
      const order = HEAD.map((_, i) => [random(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i), mixed = often(0.5);
      const table = (size) => [HEAD.map((h) => (often(0.1) ? h.toUpperCase() : often(0.1) ? `${h} ` : h)), ...Array.from({ length: size }, row)].map((r) => (mixed ? order.map((i) => r[i]) : r)).flatMap((r, i) => (i && often(0.05) ? [[], r] : [r]));
      const main = table(1 + below(12)), other = pick([[], [['Name', 'Site'], ['Item', 'Example']], table(1 + below(12))]);
      const file = !cells && often(0.7) ? ['export.csv', csv(main, pick([',', ';', '\t']))] : ['export.xlsx', workbook(often(0.5) ? { Tickets: main } : { Export: other, Tickets: main }, { shared: often(0.7), dimension: often(0.3) ? 'A1:E3' : '' })];
      const result = await readAll(...file), found = differences(result);
      if (states(result) === READ) all.read += 1;
      // What WhatsApp reads without a notice, the others read too; they may not start to ask or refuse.
      else if (result.whatsapp.state === 'read' && !result.whatsapp.notice) found.push(states(result));
      if (found.length) wrong.push(`file ${n} (${file[0]}): ${found[0]}`);
    }
    expect(wrong).toEqual([]);
    expect(all.read).toBeGreaterThan(200); // most of them are really compared
  });
});
