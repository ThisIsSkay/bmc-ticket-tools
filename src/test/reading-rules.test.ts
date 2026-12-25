// Audit batch 4 (2026-12-23): one set of rules for reading a BMC export. The same file goes through
// all three readers (WhatsApp, Email Reports, Customer Survey), which must agree. Fictional data only.
import * as XLSX from 'xlsx'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { withDimension } from '../../scripts/fixtures/dimension-a1.mjs'
import { defaultConfig, defaultFilters } from '../config/defaults'
import { cellText, localDateKey } from '../lib/clock'
import { autoDetectColumns, parseWorkbookFile, readWorksheet, recommendWorksheet, sheetNotice } from '../lib/import'
import { dateReading, normalizeRows, parseFlexibleDate } from '../lib/normalize'
import * as report from '../lib/report'
import type { AppConfig } from '../types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (path: string): Promise<any> => import(/* @vite-ignore */ path)
declare const process: { env: Record<string, string | undefined> }
const zone = process.env.TZ
beforeAll(() => { process.env.TZ = 'Asia/Singapore' })
afterAll(() => { process.env.TZ = zone })

const config: AppConfig = { ...defaultConfig, teams: { EUC: ['Alex Example'], System: [], Network: [] } }
const HEAD = ['Ticket ID', 'Submit Date', 'Resolved Date', 'Last Modified Date', 'Status', 'Assigned Engineer', 'Description']
type Cell = string | number
const ticket = (id: string, status = 'Assigned', submitted: Cell = '2026-12-01', resolved: Cell = '', modified: Cell = '', text = 'Fictional'): Cell[] => [id, submitted, resolved, modified, status, 'Alex Example', text]
const book = (sheets: Record<string, Cell[][]>, props = {}, dateFormat = '') => {
  const workbook = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(sheets)) {
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    if (dateFormat) for (const cell of Object.values(sheet)) if (cell?.t === 'n') cell.z = dateFormat
    XLSX.utils.book_append_sheet(workbook, sheet, name)
  }
  workbook.Workbook = { ...workbook.Workbook, WBProps: props }
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }))
}
const csv = (rows: Cell[][]) => rows.map((r) => r.join(',')).join('\n') + '\n'
const bytesOf = (file: Uint8Array | string) => (typeof file === 'string' ? new TextEncoder().encode(file) : file) as Uint8Array<ArrayBuffer>

interface Read { rows: number; tickets: { id: string; created: string | null; resolved: string | null; status: string; text: string }[] }
async function whatsapp(file: Uint8Array | string) {
  const parsed = await parseWorkbookFile(new File([bytesOf(file)], typeof file === 'string' ? 'export.csv' : 'export.xlsx'))
  const { headers, rows } = readWorksheet(parsed, recommendWorksheet(parsed))
  const all = normalizeRows(rows, autoDetectColumns(headers), config)
  const day = (date: Date | null) => (date ? localDateKey(date) : null)
  return { headers, raw: rows, all, rows: rows.length, tickets: report.uniqueForReporting(all).map((t) => ({ id: t.id.toUpperCase(), created: day(t.createdDate), resolved: day(t.closedDate), status: t.rawStatus, text: t.summary })) }
}
async function email(file: Uint8Array | string) {
  const core = await load('../../prototype/daily-email/lib/report-core.mjs')
  const { parseXlsx } = await load('../../prototype/daily-email/lib/xlsx-lite.mjs')
  const { headers, rows } = typeof file === 'string' ? core.parseCsv(file) : await parseXlsx(bytesOf(file).buffer, XLSX)
  const all = core.normalizeTickets(rows, core.detectColumns(headers))
  return { headers, all, rows: rows.length, tickets: core.dedupeTickets(all).map((t: Record<string, string>) => ({ id: t.id.toUpperCase(), created: t.created, resolved: t.resolved, status: t.status, text: t.description })) }
}
async function survey(file: Uint8Array) {
  const lib = await load('../../prototype/customer-survey/lib/import.mjs')
  const { prepareScope } = await load('../../prototype/customer-survey/lib/scope.mjs')
  const { sheets, raw } = lib.readWorkbook(XLSX, bytesOf(file).buffer)
  const { sheet: name, header } = lib.findTickets(sheets)
  const table = lib.tableFromRows(sheets[name], header - 1)
  const column = table.headers.indexOf('Resolved Date')
  const values = table.rowNumbers.map((n: number) => raw[name][n - 1]?.[column])
  return { sheet: name, rows: table.rows.length, scope: prepareScope(table.rows, { status: 'Status', resolved: 'Resolved Date', group: '' }, values) }
}
const agree = async (file: Uint8Array | string): Promise<Read> => {
  const [a, b] = [await whatsapp(file), await email(file)]
  expect(a.tickets).toEqual(b.tickets)
  expect(a.rows).toBe(b.rows)
  return { rows: a.rows, tickets: a.tickets }
}

describe('B06 rows beyond the recorded sheet size', () => {
  it('every reader sees all 20 tickets of a sheet that claims A1:E6', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ticket(`INC9000000${String(i + 1).padStart(2, '0')}`))
    const file = withDimension(XLSX, book({ Tickets: [HEAD, ...rows] }) as Uint8Array<ArrayBuffer>, 'A1:E6', 1)
    expect((await agree(file)).rows).toBe(20)
    expect((await survey(file)).rows).toBe(20)
  })
})

describe('B18 every reader picks the same sheet', () => {
  it('the ticket sheet wins over a longer list and over an earlier, smaller one', async () => {
    const file = book({
      Small: [HEAD, ticket('INC900000001')],
      List: [['Name', 'Status'], ...Array.from({ length: 30 }, (_, i) => [`Item ${i}`, 'Example'])],
      Tickets: [HEAD, ticket('INC900000002'), ticket('INC900000003', 'Resolved', '2026-12-01', '2026-12-02'), ticket('INC900000004')],
    })
    expect((await agree(file)).tickets.map((t) => t.id)).toEqual(['INC900000002', 'INC900000003', 'INC900000004'])
    expect(await survey(file)).toMatchObject({ sheet: 'Tickets', rows: 3 })
  })
  it('blank rows above the headings do not matter', async () => {
    const file = book({ Tickets: [[' '], HEAD, ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-02')] })
    expect((await agree(file)).rows).toBe(1)
    expect(await survey(file)).toMatchObject({ rows: 1, scope: { latest: '2026-12-02' } })
  })
})

describe('the sheet in use is named when there was a choice', () => {
  const tickets = (count: number) => [HEAD, ...Array.from({ length: count }, (_, i) => ticket(`INC9000000${i + 10}`))]
  const said = async (sheets: Record<string, Cell[][]>, hidden: string[] = [], use = '') => {
    const workbook = XLSX.utils.book_new()
    for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name)
    workbook.Workbook = { Sheets: Object.keys(sheets).map((name) => ({ name, Hidden: hidden.includes(name) ? 1 : 0 })) }
    const parsed = await parseWorkbookFile(new File([new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }))], 'export.xlsx'))
    return sheetNotice(parsed, use || recommendWorksheet(parsed))
  }
  it('another sheet with ticket headings, or a hidden sheet', async () => {
    const both = { 'Todays list': tickets(2), November: tickets(9) }
    expect(await said(both)).toBe('This report uses the sheet “November” (9 rows). “Todays list” (2 rows) also has ticket columns. To use another sheet, choose it in Upload Data.')
    expect(await said(both, ['November'])).toBe('This report uses the sheet “November” (9 rows), which is hidden in the file. “Todays list” (2 rows) also has ticket columns. To use another sheet, choose it in Upload Data.')
    expect(await said(both, ['November'], 'Todays list')).toMatch(/^This report uses the sheet “Todays list” \(2 rows\)\. “November” \(9 rows\) also/)
    expect(await said({ Tickets: tickets(1), Notes: [['Name']] }, ['Tickets'])).toBe('This report uses the sheet “Tickets” (1 row), which is hidden in the file.')
    expect(await said(Object.fromEntries([9, 5, 4, 3, 2].map((n) => [`Week ${n}`, tickets(n)])))).toMatch(/“Week 5” \(5 rows\), “Week 4” \(4 rows\), “Week 3” \(3 rows\) and 1 more also have ticket columns/)
  })
  it('nothing to say when only one sheet holds tickets', async () => {
    expect(await said({ '1-Export': [], Tickets: tickets(3), Template: [HEAD], Codes: [['Status', 'Meaning'], ['Pending', 'open']] })).toBe('')
  })
})

describe('B15 one rule for duplicate tickets', () => {
  const older = ticket('INC900000001', 'Pending', '2026-12-01', '', '2026-12-20 09:00')
  const newer = ticket('inc900000001', 'Resolved', '2026-12-01', '2026-12-22', '2026-12-22 09:00')
  const status = async (rows: Cell[][]) => (await agree(csv([HEAD, ...rows]))).tickets.map((t) => t.status)
  it('the latest Last Modified Date counts, in either order and whatever the letter case', async () => {
    expect(await status([older, newer])).toEqual(['Resolved'])
    expect(await status([newer, older])).toEqual(['Resolved'])
  })
  it('also when the date is text such as 22/12/2026, or a number', async () => {
    const at = (row: Cell[], modified: Cell) => row.map((v, i) => (i === 3 ? modified : v))
    expect(await status([at(newer, '22/12/2026 09:00'), at(older, '02/12/2026 21:00')])).toEqual(['Resolved'])
    expect(await status([at(newer, '22/12/2026 2:00 PM'), at(older, '22/12/2026 09:00 AM')])).toEqual(['Resolved'])
    const serial = (Date.UTC(2026, 11, 22, 9) - Date.UTC(1899, 11, 30)) / 86400000
    expect((await agree(book({ Tickets: [HEAD, at(newer, serial), at(older, '2026-12-22 08:00')] }))).tickets.map((t) => t.status)).toEqual(['Resolved'])
  })
  it('without a usable date the later row counts', async () => {
    expect(await status([older, newer].map((r) => r.map((v, i) => (i === 3 ? '' : v))))).toEqual(['Resolved'])
    expect(await status([newer, older].map((r) => r.map((v, i) => (i === 3 ? '' : v))))).toEqual(['Pending'])
  })
  it('rows without a Ticket ID are separate tickets, not duplicates of each other', async () => {
    expect((await agree(csv([HEAD, ticket('', 'Assigned'), ticket('', 'Pending'), ticket('INC900000001')]))).tickets.map((t) => t.status)).toEqual(['Assigned', 'Pending', 'Assigned'])
  })
  it('both rows of a repeated ID are marked, whatever the letter case', async () => {
    expect((await whatsapp(csv([HEAD, older, newer]))).all.map((t) => t.duplicateId)).toEqual([true, true])
  })
  it('a Last Modified Date without a time is midnight', async () => {
    const at = (row: Cell[], modified: Cell) => row.map((v, i) => (i === 3 ? modified : v))
    expect(await status([at(newer, '2026-12-22 05:00'), at(older, '2026-12-22')])).toEqual(['Resolved'])
  })
  it('duplicates are removed before filters, so a filter cannot bring an old row back', async () => {
    const { all } = await whatsapp(csv([HEAD, older, newer, ticket('INC900000002', 'Pending')]))
    const pending = report.reportTickets(all, { ...defaultFilters, reportDate: '2026-12-23', status: 'Pending' })
    expect(pending.map((t) => t.id)).toEqual(['INC900000002'])
    expect(report.buildValidation(all).duplicateTicketIds).toHaveLength(1)
  })
})

describe('B17 dates stored as plain numbers', () => {
  const serial = (h: number, m: number, s: number) => (Date.UTC(2026, 11, 22, h, m, s) - Date.UTC(1899, 11, 30)) / 86400000
  it('keep their day and time in Singapore', () => {
    for (const [h, m, s] of [[0, 0, 0], [22, 55, 25], [23, 59, 59]]) {
      const date = parseFlexibleDate(serial(h, m, s))!
      expect([localDateKey(date), date.getHours(), date.getMinutes(), date.getSeconds()]).toEqual(['2026-12-22', h, m, s])
    }
  })
  it('agree with Email Reports', async () => {
    const { tickets } = await agree(book({ Tickets: [HEAD, ticket('INC900000001', 'Resolved', serial(23, 59, 59), serial(23, 30, 0))] }))
    expect(tickets[0]).toMatchObject({ created: '2026-12-22', resolved: '2026-12-22' })
  })
})

describe('slash dates in text (owner decision proposed: day first)', () => {
  const dates = async (...values: string[]) => (await agree(csv([HEAD, ...values.map((v, i) => ticket(`INC90000000${i}`, 'Assigned', v))]))).tickets.map((t) => t.created)
  it('one date that proves the order settles the others in the file', async () => {
    expect(await dates('05/12/2026', '25/12/2026')).toEqual(['2026-12-05', '2026-12-25'])
    expect(await dates('05/12/2026', '12/25/2026')).toEqual(['2026-05-12', '2026-12-25'])
  })
  it('12 is a month as well as a day, so it proves nothing: 5 December stays 5 December', async () => {
    expect(await dates('05/12/2026', '10/11/2026')).toEqual(['2026-12-05', '2026-11-10'])
    const { raw, headers } = await whatsapp(csv([HEAD, ticket('INC900000001', 'Assigned', '05/12/2026')]))
    expect(dateReading(raw, autoDetectColumns(headers)).unproven).toBe('05/12/2026')
  })
  it('the Resolved Date or the Last Modified Date can prove the order too', async () => {
    const created = async (resolved: string, modified: string) => (await agree(csv([HEAD, ticket('INC900000001', 'Resolved', '05/12/2026', resolved, modified)]))).tickets[0].created
    expect(await created('12/25/2026', '')).toBe('2026-05-12')
    expect(await created('', '12/25/2026 09:00')).toBe('2026-05-12')
  })
  it('05/05/2026 can be read only one way, so there is nothing to say', async () => {
    const { raw, headers } = await whatsapp(csv([HEAD, ticket('INC900000001', 'Assigned', '05/05/2026')]))
    expect(dateReading(raw, autoDetectColumns(headers)).unproven).toBe('')
  })
  it('without proof the day comes first, and the reader says so', async () => {
    expect(await dates('10/11/2026', '03/04/2026 14:30', '05-06-2026', '07.08.2026', '09/10/26', '"01/02/2026, 9:00 am"')).toEqual(['2026-11-10', '2026-04-03', '2026-06-05', '2026-08-07', '2026-10-09', '2026-02-01'])
    const { raw, headers } = await whatsapp(csv([HEAD, ticket('INC900000001', 'Assigned', '10/11/2026')]))
    expect(dateReading(raw, autoDetectColumns(headers))).toEqual({ order: 'dmy', unproven: '10/11/2026' })
    const core = await load('../../prototype/daily-email/lib/report-core.mjs')
    const parsed = core.parseCsv(csv([HEAD, ticket('INC900000001', 'Assigned', '10/11/2026')]))
    expect(core.dateReading(parsed.rows, core.detectColumns(parsed.headers))).toEqual({ order: 'dmy', unproven: '10/11/2026' })
    const proven = core.parseCsv(csv([HEAD, ticket('INC900000001', 'Assigned', '25/11/2026')]))
    expect(core.dateReading(proven.rows, core.detectColumns(proven.headers))).toEqual({ order: 'dmy', unproven: '' })
  })
})

describe('one table of text dates and times, for both tools', () => {
  // What each text means in Singapore, or null when it is no date. The file is day first.
  const TABLE: Record<string, [string, string | null][]> = {
    'the time in every spelling': [
      ['05/12/2026', '2026-12-05 00:00:00'], ['5.12.26', '2026-12-05 00:00:00'], ['05-12-2026 21:15', '2026-12-05 21:15:00'], ['05/12/2026 21:15:30', '2026-12-05 21:15:30'],
      ['05/12/2026 9:15PM', '2026-12-05 21:15:00'], ['05/12/2026 9:15 p.m.', '2026-12-05 21:15:00'], ['05/12/2026, 9:15:30 pm', '2026-12-05 21:15:30'], ['05/12/2026\u00a09:15\u202fPM', '2026-12-05 21:15:00'],
      ['05/12/2026 12:15 a.m.', '2026-12-05 00:15:00'], ['05/12/2026 12:15 PM', '2026-12-05 12:15:00'], ['05/12/2026 21:15 PM', '2026-12-05 21:15:00'],
      ['05/12/2026 21.15', '2026-12-05 21:15:00'], ['05.12.2026 9.15 pm', '2026-12-05 21:15:00'], ['05/12/2026T21:15', '2026-12-05 21:15:00'], ['05/12/2026-21:15', '2026-12-05 21:15:00'], ['05/12/2026 - 21:15', '2026-12-05 21:15:00'],
      ['05/12/2026 21:15 SGT', '2026-12-05 21:15:00'], ['05/12/2026 21:15 hrs', '2026-12-05 21:15:00'],
    ],
    'only the time cannot be read: the day counts': [
      ['05/12/2026 evening', '2026-12-05 00:00:00'], ['05/12/2026 25:15', '2026-12-05 00:00:00'], ['05/12/2026 24:00', '2026-12-05 00:00:00'], ['05/12/2026 21:75', '2026-12-05 00:00:00'], ['05/12/2026 21:15 AM', '2026-12-05 00:00:00'], ['2026-12-05 9h', '2026-12-05 00:00:00'], ['5 Dec 2026 noon', '2026-12-05 00:00:00'],
    ],
    'the year first': [
      ['2026-12-05', '2026-12-05 00:00:00'], ['2026-12-5 9:05', '2026-12-05 09:05:00'], ['2026/12/05 21:15', '2026-12-05 21:15:00'], ['2026.12.05', '2026-12-05 00:00:00'], ['2026-12-05T21:15:30.250', '2026-12-05 21:15:30'], ['2026-12-05 9:15PM', '2026-12-05 21:15:00'], ['2026-12-05 21.15', '2026-12-05 21:15:00'],
    ],
    'a time zone is turned into local time': [
      ['2026-12-04T17:30:00Z', '2026-12-05 01:30:00'], ['2026-12-04T17:30:00.000+0000', '2026-12-05 01:30:00'], ['2026-12-05T01:30:00+08:00', '2026-12-05 01:30:00'], ['2026-12-04T12:30:00-05:00', '2026-12-05 01:30:00'], ['2026-12-04 17:30 UTC', '2026-12-05 01:30:00'],
      ['04/12/2026 5:30 PM GMT', '2026-12-05 01:30:00'], ['05/12/2026 01:30 GMT+8', '2026-12-05 01:30:00'], ['05/12/2026 21:15-22:15', '2026-12-05 21:15:00'], ['2026-12-05Z', '2026-12-05 00:00:00'], ['2026-12-05+08:00', '2026-12-05 00:00:00'],
    ],
    'the month by its name': [
      ['5 Dec 2026', '2026-12-05 00:00:00'], ['05-Dec-26 9:15PM', '2026-12-05 21:15:00'], ['5 December 2026, 21:15', '2026-12-05 21:15:00'], ['Dec 5, 2026 9:15 PM', '2026-12-05 21:15:00'], ['Sat 5 Dec 2026', '2026-12-05 00:00:00'], ['5 Sept 2026', '2026-09-05 00:00:00'], ['2026-Dec-05', '2026-12-05 00:00:00'],
      ['Sat Dec 05 2026 21:15:00 GMT+0800 (Singapore Standard Time)', '2026-12-05 21:15:00'], ['Sat, 05 Dec 2026 13:15:00 GMT', '2026-12-05 21:15:00'], ['Sat Dec 05 21:15:00 SGT 2026', '2026-12-05 21:15:00'],
    ],
    'an Excel day number': [['46361', '2026-12-05 00:00:00'], ['46361.5', '2026-12-05 12:00:00'], ['46360.99999999999', '2026-12-05 00:00:00']],
    'no such day': [['30/02/2026', null], ['2026-02-30', null], ['2026-02-30 08:00', null], ['30 Feb 2026', null], ['31/11/2026 10:00', null], ['29/02/2027', null], ['13/13/2026', null], ['05/12/0026', null]],
    'digits in any other shape are not guessed': [
      ['Sat 05/12/2026', null], ['21:15 05/12/2026', null], ['05 / 12 / 2026', null], ['05 12 2026', null], ['05/12', null], ['12/2026', null], ['2026', null], ['20261205', null], ['1798126200', null], ['46,361', null], ['1', null],
    ],
    'words': [['soon', null], ['Pending 5', null], ['Marina 5', null], ['5 Dec', null], ['5 Dec 21:15', null], ['December 2026', null], ['see INC900000012', null], ['N/A', null]],
  }
  const p2 = (n: number) => String(n).padStart(2, '0')
  const shown = (d: Date | null) => d && `${localDateKey(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`
  for (const [name, cases] of Object.entries(TABLE)) it(name, async () => {
    const core = await load('../../prototype/daily-email/lib/report-core.mjs')
    const email = (text: string) => { const days = core.dateTimeSortValue(text, 'dmy'); return core.dateOnly(text, 'dmy') && shown(new Date(Math.round(days * 86400000))) }
    expect(cases.map(([text]) => [text, shown(parseFlexibleDate(text, 'dmy'))])).toEqual(cases)
    expect(cases.map(([text]) => [text, email(text)])).toEqual(cases)
    expect(cases.map(([text]) => [text, core.dateOnly(text, 'dmy')])).toEqual(cases.map(([text, want]) => [text, want && want.slice(0, 10)]))
  })
  it('a file proves its order with a time in any spelling, and month first stays month first', async () => {
    expect((await agree(csv([HEAD, ticket('INC900000001', 'Assigned', '05/12/2026-21:15'), ticket('INC900000002', 'Assigned', '12/25/2026-21:15')]))).tickets.map((t) => t.created)).toEqual(['2026-05-12', '2026-12-25'])
  })
  it('a.m. and p.m. count when the newest of two rows is chosen', async () => {
    for (const [late, early] of [['22/12/2026 11:30 p.m.', '22/12/2026 9:00 a.m.'], ['22/12/2026 11:30PM', '22/12/2026 9:00AM'], ['2026-12-22T15:30:00Z', '2026-12-22 22:00']]) {
      const rows = [ticket('INC900000001', 'Pending', '2026-12-01', '', late), ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-22', early)]
      expect((await agree(csv([HEAD, ...rows]))).tickets.map((t) => t.status)).toEqual(['Pending'])
      expect((await agree(csv([HEAD, ...rows.reverse()]))).tickets.map((t) => t.status)).toEqual(['Pending'])
    }
  })
  it('a number a hair below midnight is the day that Excel shows', async () => {
    const midnight = (Date.UTC(2026, 11, 22) - Date.UTC(1899, 11, 30)) / 86400000 - 1e-11
    for (const format of ['', 'dd/mm/yyyy hh:mm']) expect((await agree(book({ Tickets: [HEAD, ticket('INC900000001', 'Resolved', midnight, midnight)] }, {}, format))).tickets[0]).toMatchObject({ created: '2026-12-22', resolved: '2026-12-22' })
  })
})

// Release review of 2026-12-25 (bb4fbe0): rounding every number to the second made two moments one, and moved the
// last half second of a day to the next one. Only what a program loses when it writes a number may be corrected.
describe('parts of a second', () => {
  const at = (h: number, min: number, s: number, ms: number) => (Date.UTC(2026, 11, 21, h, min, s, ms) - Date.UTC(1899, 11, 30)) / 86400000
  it('the later of two rows counts, also within the same second', async () => {
    const early = ticket('INC900000001', 'Resolved', '2026-12-21', at(11, 0, 0, 0), at(11, 0, 0, 0)), late = ticket('INC900000001', 'Pending', '2026-12-21', '', at(11, 0, 0, 300))
    for (const rows of [[late, early], [early, late]]) for (const format of ['', 'dd/mm/yyyy hh:mm']) expect((await agree(book({ Tickets: [HEAD, ...rows] }, {}, format))).tickets.map((t) => t.status)).toEqual(['Pending'])
  })
  it('the last second of a day belongs to that day', async () => {
    for (const ms of [0, 300, 700, 990]) for (const format of ['', 'dd/mm/yyyy hh:mm']) expect((await agree(book({ Tickets: [HEAD, ticket('INC900000001', 'Resolved', at(23, 59, 59, ms), at(23, 59, 59, ms))] }, {}, format))).tickets[0]).toMatchObject({ created: '2026-12-21', resolved: '2026-12-21' })
  })
  it('Ticket Data shows the same moment', () => {
    expect(cellText(new Date(2026, 11, 21, 23, 59, 59, 700))).toBe('21 Dec 2026, 23:59:59')
    expect(cellText(new Date(2026, 11, 21, 23, 59, 59, 998))).toBe('22 Dec 2026, 00:00:00')
  })
  it('a number with seven decimals still means the second that was written', () => {
    expect(+parseFlexibleDate(Number(at(9, 20, 0, 0).toFixed(7)))!).toBe(+new Date(2026, 11, 21, 9, 20, 0))
  })
})

describe('a date that does not exist', () => {
  it('proves nothing about the other dates of the file', async () => {
    for (const wrong of ['01/32/2026', '00/13/2026', '02/30/2026', '11/31/2026']) {
      expect((await agree(csv([HEAD, ticket('INC900000001', 'Resolved', '10/11/2026', '10/11/2026'), ticket('INC900000002', 'Resolved', '2026-10-01', '2026-10-01', wrong)]))).tickets[0], wrong).toMatchObject({ created: '2026-11-10', resolved: '2026-11-10' })
    }
  })
})

describe('a text file that is only named .xls', () => {
  it('is read by the same date rule, and keeps leading zeros', async () => {
    const cells = (row: Cell[]) => `<tr>${row.map((v) => `<td>${v}</td>`).join('')}</tr>`
    const rows: Cell[][] = [[...HEAD, 'Contract Number'], [...ticket('INC900000001', 'Assigned', '10/11/2026'), '000123']]
    for (const text of [`<table>${rows.map(cells).join('')}</table>`, rows.map((r) => r.join('\t')).join('\n')]) {
      const parsed = await parseWorkbookFile(new File([text], 'export.xls'))
      const { headers, rows: read } = readWorksheet(parsed, recommendWorksheet(parsed))
      const [first] = normalizeRows(read, autoDetectColumns(headers), config)
      expect([localDateKey(first.createdDate!), first.contract]).toEqual(['2026-11-10', '000123'])
    }
  })
  it('follows the CSV rules too, so a damaged one is refused', async () => {
    const rows = Array.from({ length: 12 }, (_, i) => ticket(`INC9000000${i + 10}`, 'Assigned', '2026-12-01', '', '', i === 2 ? '"Urgent printer issue' : i === 9 ? 'Replace 24" monitor' : 'Fictional'))
    const text = [HEAD, ...rows].map((r) => r.join('\t')).join('\r\n'), utf16 = new Uint8Array(new Uint16Array([...`\uFEFF${text}`].map((c) => c.charCodeAt(0))).buffer)
    for (const [content, name] of [[text, 'export.xls'], [utf16, 'export.xls'], [text, 'export.xlsx']] as const) await expect(parseWorkbookFile(new File([content], name))).rejects.toThrow(/text follows a closing quotation mark/)
    const good = await parseWorkbookFile(new File([utf16.map((byte) => (byte === 0x22 ? 0x27 : byte))], 'export.xls'))
    expect(readWorksheet(good, recommendWorksheet(good)).rows).toHaveLength(12)
  })
})

describe('B25 quotation marks in a CSV', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ticket(`INC9000000${String(i + 10)}`, 'Assigned', '2026-12-01', '', '', i % 4 === 1 ? 'Fictional 24" monitor' : 'Fictional'))
  it('an inch mark inside a value is just a character', async () => {
    const { tickets } = await agree(csv([HEAD, ...rows]))
    expect(tickets).toHaveLength(12)
    expect(tickets[1].text).toBe('Fictional 24" monitor')
  })
  it('quoted values still work', async () => {
    const { tickets } = await agree(csv([HEAD, ticket('INC900000001', 'Assigned', '2026-12-01', '', '', '"Two ""quoted"" words, a comma\nand a new line"'), ticket('INC900000002')]))
    expect(tickets.map((t) => t.text)).toEqual(['Two "quoted" words, a comma\nand a new line', 'Fictional'])
  })
  it('a file with a quotation mark that never closes is refused', async () => {
    const broken = csv([HEAD, ticket('INC900000001', 'Assigned', '2026-12-01', '', '', '"never closed'), ticket('INC900000002')])
    await expect(whatsapp(broken)).rejects.toThrow(/quotation mark/)
    await expect(email(broken)).rejects.toThrow(/quotation mark/)
  })
  it('text after a closing quotation mark refuses the file in both tools, with the same words', async () => {
    // A mark that a program did not double: the value goes on until the next mark, several rows later.
    for (const texts of [{ 2: '"Urgent printer issue', 9: 'Replace 24" monitor' }, { 2: '"Urgent printer issue', 9: '"Screen flickers' }, { 2: '"Access denied" message' }] as Record<number, string>[]) {
      const broken = csv([HEAD, ...rows.map((row, i) => row.map((value, n) => (n === 6 ? texts[i] ?? 'Fictional' : value)))])
      const said = await Promise.all([whatsapp, email].map((read) => read(broken).then(({ rows: read }) => `${read} rows`, (error: Error) => error.message.replace('The workbook could not be read: ', ''))))
      expect(said).toEqual(Array(2).fill('text follows a closing quotation mark in this CSV, so rows could be lost. Export it again, or save it as .xlsx.'))
    }
  })
})

describe('a CSV row with more values than there are headings', () => {
  // An unquoted comma in a description moves the engineer, the group and the rest of that row one column on.
  it('refuses the file in both tools, with the same words, as the Survey does', async () => {
    const shifted = csv([HEAD, ticket('INC900000001'), ticket('INC900000002', 'Assigned', '2026-12-01', '', '', 'Printer, level 3')])
    const said = await Promise.all([whatsapp, email].map((read) => read(shifted).then(() => 'read', (error: Error) => error.message.replace('The workbook could not be read: ', ''))))
    expect(said).toEqual(Array(2).fill('row 3 of this CSV has more values than there are headings, so they would be in the wrong columns. Export it again, or save it as .xlsx.'))
  })
  it('empty values at the end of a row do no harm', async () => {
    expect((await agree(csv([HEAD, [...ticket('INC900000001'), '', ' ']]))).tickets).toHaveLength(1)
  })
})

describe('the separator of a CSV', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ticket(`INC9000000${i + 10}`, 'Assigned', '2026-12-01', '', '', 'a, b; c, d; e, f; g'))
  const quoted = (row: Cell[], mark: string, end: string) => row.map((value) => (String(value).includes(mark) || /\n/.test(String(value)) ? `"${value}"` : value)).join(mark) + end
  const text = (mark: string, end = '\r\n', head = HEAD) => [head, ...rows].map((row) => quoted(row, mark, end)).join('')
  it('is found the same way in both tools: comma, semicolon or tab', async () => {
    for (const mark of [',', ';', '\t']) {
      const files = {
        plain: text(mark),
        'after the line sep=': `sep=${mark}\r\n${text(mark)}`,
        'a line break in the first heading': text(mark, '\n', ['Ticket\nID', ...HEAD.slice(1)]),
        'line ends of an old Mac': text(mark, '\r'),
        'blank lines first': `\r\n\r\n${text(mark)}`,
      }
      for (const [name, file] of Object.entries(files)) {
        const { rows: count, tickets } = await agree(file)
        expect([mark, name, count, tickets[11].id, tickets[11].text]).toEqual([mark, name, 12, 'INC900000021', 'a, b; c, d; e, f; g'])
      }
    }
  })
  it('also in the text files that Excel saves as Unicode', async () => {
    const core = await load('../../prototype/daily-email/lib/report-core.mjs')
    const bytes = new Uint8Array(new Uint16Array([...`\uFEFF${text('\t')}`].map((c) => c.charCodeAt(0))).buffer)
    const parsed = await parseWorkbookFile(new File([bytes], 'export.csv'))
    expect(readWorksheet(parsed, recommendWorksheet(parsed)).rows).toEqual(core.parseCsv(core.decodeCsv(bytes.buffer)).rows)
    expect(core.parseCsv(core.decodeCsv(bytes.buffer)).rows).toHaveLength(12)
  })
})

describe('headings are read the same way in both tools', () => {
  const marked = (name: string) => name.replace(' ', '_') + ' *'
  it('Ticket ID counts, not Display ID, when a file has both', async () => {
    // One request with two tickets: by Display ID they would count once.
    for (const place of [0, HEAD.length]) {
      const file = csv([HEAD, ticket('INC900000001'), ticket('SRV900000002', 'Resolved', '2026-12-01', '2026-12-02')].map((r, i) => [...r.slice(0, place), i ? 'REQ900000009' : 'Display ID', ...r.slice(place)]))
      expect((await agree(file)).tickets.map((t) => t.id)).toEqual(['INC900000001', 'SRV900000002'])
    }
  })
  it('capitals, line breaks, hidden characters and marks such as _ * : do not matter', async () => {
    const heads = [HEAD.map(marked), HEAD.map((name) => `${name.toUpperCase()}:`), HEAD.map((name) => `"${name.replace(' ', '\n')}"`), HEAD.map((name) => name.replace(' ', '\u00a0') + '\u200b')]
    for (const head of heads) expect((await agree(csv([head, ticket('INC900000001', 'Resolved', '2026-12-01', '2026-12-02', '2026-12-02 09:00'), ticket('INC900000001', 'Pending', '2026-12-01', '', '2026-12-01 09:00')]))).tickets).toEqual([{ id: 'INC900000001', created: '2026-12-01', resolved: '2026-12-02', status: 'Resolved', text: 'Fictional' }])
  })
  it('a heading that says more is another column', async () => {
    expect(autoDetectColumns(['Status Reason', 'Created Date (UTC)', 'Ticket ID of parent'])).toMatchObject({ status: '', createdDate: '', ticketId: '' })
  })
  it('two headings that differ only in such marks are not guessed', async () => {
    const { headers } = await whatsapp(csv([[...HEAD, 'Status *'], [...ticket('INC900000001'), 'Closed']]))
    const core = await load('../../prototype/daily-email/lib/report-core.mjs')
    expect([autoDetectColumns(headers).status, core.repeatedColumns(headers, core.detectColumns(headers))]).toEqual(['', ['Status']])
  })
  it('also in a workbook that counts days from 1904', async () => {
    const days = (d: number) => (Date.UTC(2026, 11, d) - Date.UTC(1904, 0, 1)) / 86400000
    expect((await agree(book({ Tickets: [HEAD.map(marked), ticket('INC900000001', 'Resolved', days(20), days(22))] }, { date1904: true }))).tickets[0]).toMatchObject({ created: '2026-12-20', resolved: '2026-12-22' })
  })
})

describe('B31 headings, text codes and 1904 dates', () => {
  it('a repeated required heading is refused by Email and asked about by WhatsApp', async () => {
    const file = csv([[...HEAD, 'Status'], [...ticket('INC900000001', 'Assigned'), 'Closed']])
    const core = await load('../../prototype/daily-email/lib/report-core.mjs')
    const { headers } = core.parseCsv(file)
    expect(core.repeatedColumns(headers, core.detectColumns(headers))).toEqual(['Status'])
    expect(core.repeatedColumns(HEAD, core.detectColumns(HEAD))).toEqual([])
    expect(autoDetectColumns((await whatsapp(file)).headers).status).toBe('')
  })
  it('for an optional repeated heading the first column is read', async () => {
    const file = csv([[...HEAD, 'Contract Number', 'Contract Number'], [...ticket('INC900000001'), 'EXAMPLE-1', 'EXAMPLE-2']])
    expect([(await whatsapp(file)).all[0].contract, (await email(file)).all[0].contract]).toEqual(['EXAMPLE-1', 'EXAMPLE-1'])
  })
  it('text with two formats in one cell is read completely', async () => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([HEAD, ticket('INC900000001', 'Assigned', '2026-12-01', '', '', 'Partly bold')]), 'Tickets')
    const cfb = XLSX.CFB.read(new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx', bookSST: true })), { type: 'array' })
    const strings = XLSX.CFB.find(cfb, 'Root Entry/xl/sharedStrings.xml')!
    const xml = new TextDecoder().decode(strings.content as Uint8Array<ArrayBuffer>)
    const bold = xml.replace('<si><t>Partly bold</t></si>', '<si><r><t xml:space="preserve">Partly </t></r><r><rPr><b/></rPr><t>bold</t></r></si>')
    expect(bold).not.toBe(xml)
    strings.content = new TextEncoder().encode(bold); strings.size = strings.content.length
    expect((await agree(new Uint8Array(XLSX.CFB.write(cfb, { fileType: 'zip', type: 'array' }) as ArrayBuffer))).tickets[0].text).toBe('Partly bold')
  })
  it('Excel’s _x000D_ code is a line break, not text', async () => {
    const { tickets } = await agree(book({ Tickets: [HEAD, ticket('INC900000001', 'Assigned', '2026-12-01', '', '', 'One_x000D_\nTwo')] }))
    expect(tickets[0].text).toBe('One\nTwo')
  })
  it('a workbook that counts days from 1904 keeps its dates, as numbers and as formatted dates', async () => {
    const days = (y: number, m: number, d: number) => (Date.UTC(y, m - 1, d) - Date.UTC(1904, 0, 1)) / 86400000
    for (const format of ['', 'dd/mm/yyyy hh:mm']) {
      const file = book({ Tickets: [HEAD, ticket('INC900000001', 'Resolved', days(2026, 12, 20), days(2026, 12, 22))] }, { date1904: true }, format)
      expect((await agree(file)).tickets[0]).toMatchObject({ created: '2026-12-20', resolved: '2026-12-22' })
      expect((await survey(file)).scope.latest).toBe('2026-12-22')
    }
  })
})

describe('B36 (encoding) and codes in a CSV', () => {
  it('reads UTF-8 without a marker, with one, and older Windows files', async () => {
    const text = csv([HEAD, ticket('INC900000001', 'Assigned', '2026-12-01', '', '', 'Café Example')])
    const utf8 = new TextEncoder().encode(text)
    const files = [utf8, new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]), new Uint8Array([...text].map((c) => c.charCodeAt(0)))]
    for (const bytes of files) {
      const parsed = await parseWorkbookFile(new File([bytes], 'export.csv'))
      const { headers, rows } = readWorksheet(parsed, recommendWorksheet(parsed))
      expect([headers[0], rows[0].Description]).toEqual(['Ticket ID', 'Café Example'])
      const core = await load('../../prototype/daily-email/lib/report-core.mjs')
      const other = core.parseCsv(core.decodeCsv(bytes.buffer))
      expect([other.headers[0], other.rows[0].Description]).toEqual(['Ticket ID', 'Café Example'])
    }
  })
  it('keeps leading zeros of a contract, and reads semicolons and tabs', async () => {
    const read = async (text: string) => { const parsed = await parseWorkbookFile(new File([text], 'export.csv')); return readWorksheet(parsed, recommendWorksheet(parsed)).rows[0] }
    for (const mark of [',', ';', '\t']) expect(await read(['Ticket ID', 'Contract Number'].join(mark) + '\n' + ['INC900000001', '000123'].join(mark))).toEqual({ 'Ticket ID': 'INC900000001', 'Contract Number': '000123' })
  })
})
