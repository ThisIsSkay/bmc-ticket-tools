// Audit batch 3 (2026-12-23): settings and imports that changed WhatsApp figures without a warning.
// Fictional data only.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeEntries, parseEntries } from '../components/ListField'
import { defaultColumnMapping, defaultConfig, requiredColumnKeys } from '../config/defaults'
import { autoDetectColumns } from '../lib/import'
import { normalizeRows, normalizeStatus, wordsWithoutEffect } from '../lib/normalize'
import * as report from '../lib/report'
import * as storage from '../lib/storage'
import type { AppConfig, ColumnMapping, RawRow } from '../types'

const NORMAL = ['Ticket ID', 'Assigned Engineer', 'Status', 'Incident Type', 'Description', 'Submit Date', 'Resolved Date', 'Assigned Group', 'Contract ID+']
const TODAY = '2026-12-23'

const memory = () => {
  const data = new Map<string, string>()
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, String(v)) }, removeItem: (k: string) => { data.delete(k) }, clear: () => data.clear(), key: () => null, length: 0 }
}
let store = memory()
beforeEach(() => { store = memory(); vi.stubGlobal('localStorage', store) })

describe('B03 column detection', () => {
  it('stops for the required columns unless the heading is a known name', () => {
    const mapping = autoDetectColumns(['Ticket No', 'Incident Type', 'Contract ID+', 'Assigned Engineer', 'Status', 'Description', 'Submit Date', 'Resolved Date'])
    expect(mapping.ticketId).toBe('')
    expect(mapping.assignedTo).toBe('Assigned Engineer')
    expect(autoDetectColumns(['Status Reason', 'Created Date (UTC)']).status).toBe('')
  })
  it('remembers only what someone picked by hand, and never over another layout', () => {
    const other = ['Ticket No', ...NORMAL.slice(1)]
    storage.saveConfirmedMapping({ ...autoDetectColumns(other), ticketId: 'Ticket No' }, other)
    expect(autoDetectColumns(other, storage.loadColumnChoices()).ticketId).toBe('Ticket No')
    expect(autoDetectColumns(NORMAL, storage.loadColumnChoices())).toEqual(autoDetectColumns(NORMAL))
    // Confirming the normal layout keeps the choice for the other one.
    storage.saveConfirmedMapping(autoDetectColumns(NORMAL), NORMAL)
    expect(autoDetectColumns(other, storage.loadColumnChoices()).ticketId).toBe('Ticket No')
  })
  it('keeps a deliberate choice between two known names', () => {
    const both = ['Display ID', ...NORMAL]
    expect(autoDetectColumns(both).ticketId).toBe('Ticket ID') // as in Email Reports
    storage.saveConfirmedMapping({ ...autoDetectColumns(both), ticketId: 'Display ID' }, both)
    expect(autoDetectColumns(both, storage.loadColumnChoices()).ticketId).toBe('Display ID')
  })
  it('does not trust a wrong column that an older version saved by itself', () => {
    store.setItem('bmc-report:column-mapping:v2', JSON.stringify({ ...defaultColumnMapping, ticketId: 'Contract ID+', closedDate: 'Closed Date', summary: 'Notes' }))
    const headers = [...NORMAL, 'Closed Date', 'Notes']
    const mapping = autoDetectColumns(headers, storage.loadColumnChoices())
    expect([mapping.ticketId, mapping.closedDate, mapping.summary]).toEqual(['Ticket ID', 'Resolved Date', 'Description'])
    // Only a person can have picked Notes, so it still counts where the app finds nothing.
    expect(autoDetectColumns(headers.filter((name) => name !== 'Description'), storage.loadColumnChoices()).summary).toBe('Notes')
  })
})

describe('a column picked by hand counts only where the app offers the same as when it was picked', () => {
  const normal = [...NORMAL, 'Last Modified Date', 'Reported Date', 'Status Reason']
  const picks = [['closedDate', 'Resolved Date', 'Last Modified Date'], ['createdDate', 'Submit Date', 'Reported Date'], ['status', 'Status', 'Status Reason'], ['assignedTo', 'Assigned Engineer', 'Assigned Group'], ['summary', 'Description', 'Incident Type']] as const
  const found = (headers: string[]) => autoDetectColumns(headers, storage.loadColumnChoices())
  it('a known heading wins in the normal export, and the choice stays for the other file', () => {
    for (const [key, known, pick] of picks) {
      const other = normal.filter((name) => name !== known)
      storage.saveConfirmedMapping({ ...autoDetectColumns(other), [key]: pick }, other)
      expect([key, found(other)[key], found(normal)[key]]).toEqual([key, pick, known])
      // Both columns are in the normal export, so confirming it there says nothing about the other file.
      storage.saveConfirmedMapping(autoDetectColumns(normal), normal)
      expect([key, found(other)[key]]).toEqual([key, pick])
    }
  })
  it('a choice saved without that note is used only where the app finds nothing', () => {
    for (const [key, known, pick] of picks) {
      store.setItem('bmc-report:column-choices:v1', JSON.stringify({ [key]: pick }))
      expect([key, found(normal)[key], found(normal.filter((name) => name !== known))[key]]).toEqual([key, known, pick])
    }
  })
  it('picking one column leaves the other choices alone, for example those of another window', () => {
    const headers = [...normal, 'Closed Date', 'Notes'], detected = autoDetectColumns(headers)
    storage.rememberColumn('closedDate', { ...detected, closedDate: 'Closed Date' }, detected.closedDate)
    storage.rememberColumn('summary', { ...detected, summary: 'Notes' }, detected.summary)
    expect(found(headers)).toEqual({ ...detected, closedDate: 'Closed Date', summary: 'Notes' })
    storage.rememberColumn('summary', detected, detected.summary)
    expect(found(headers)).toEqual({ ...detected, closedDate: 'Closed Date' })
  })
  it('a settings backup keeps the note', async () => {
    const { readConfiguration } = await import('../lib/configImport')
    const both = [...normal, 'Closed Date']
    storage.saveConfirmedMapping({ ...autoDetectColumns(both), closedDate: 'Closed Date' }, both)
    const backup = JSON.stringify({ columnMapping: found(both), columnChoices: storage.loadColumnChoices() })
    expect(autoDetectColumns(both, readConfiguration(backup, defaultConfig, TODAY).columnChoices).closedDate).toBe('Closed Date')
  })
})

it('B12: the resolved date is required, as in Email Reports', () => {
  expect(requiredColumnKeys).toContain('closedDate')
})

const columns: ColumnMapping = { ...defaultColumnMapping, ticketId: 'id', assignedTo: 'who', status: 'status', ticketType: 'type', summary: 'text', createdDate: 'created', closedDate: 'closed', supportGroup: 'group' }
const row = (id: string, status: string, closed = '', extra: RawRow = {}): RawRow => ({ id, who: 'Alex Example', status, type: '', text: 'Fictional', created: '2026-12-01', closed, group: 'EXAMPLE_EUC', ...extra })
const withTeams = (config: Partial<AppConfig> = {}): AppConfig => ({ ...defaultConfig, teams: { EUC: ['Alex Example'], System: ['Sam Example'], Network: [] }, ...config })

describe('B13 one Closed rule for both figures', () => {
  const rows = [row('INC900000001', 'Resolved', TODAY), row('INC900000002', 'Completed', TODAY)]
  const count = (closed: string[]) => {
    const metrics = report.aggregateTickets(normalizeRows(rows, columns, withTeams({ statuses: { ...defaultConfig.statuses, Closed: closed } })), TODAY)
    return [metrics.summaryBuckets.EUC.pending, metrics.pendingClosed.EUC.closed]
  }
  it('default rules: an unknown status stays Pending', () => expect(count(['closed', 'resolved'])).toEqual([1, 1]))
  it('a status added to Closed is counted as Closed, not lost', () => expect(count(['closed', 'resolved', 'completed'])).toEqual([0, 2]))
  // Closed and Resolved are fixed words (aggregation.test.ts, "stale" rule), so taking one out changes nothing.
  it('a status taken out of Closed is still counted once', () => {
    expect(count(['closed'])).toEqual([1, 1])
    expect(count([])).toEqual([1, 1])
  })
  it('a fixed word listed under another status is still counted once', () => {
    const statuses = { ...defaultConfig.statuses, Pending: ['pending', 'resolved'], Closed: ['closed', 'cancelled'], Cancelled: [] }
    const metrics = report.aggregateTickets(normalizeRows([...rows, row('INC900000003', 'Cancelled', TODAY)], columns, withTeams({ statuses })), TODAY)
    expect([metrics.summaryBuckets.EUC.pending, metrics.pendingClosed.EUC.closed]).toEqual([1, 1])
  })
  it('a word in Closed counts as Closed, also when another box holds it', () => {
    for (const box of ['New', 'Pending', 'Work in Progress', 'Cancelled'] as const) {
      const statuses = { ...defaultConfig.statuses, [box]: [...defaultConfig.statuses[box], 'completed'], Closed: ['closed', 'resolved', 'completed'] }
      expect([box, normalizeStatus('Completed', statuses)]).toEqual([box, 'Closed'])
    }
  })
  it('the Rules screen names every word that has no effect where it stands', () => {
    expect(wordsWithoutEffect(defaultConfig)).toEqual([])
    const statuses = { ...defaultConfig.statuses, New: ['new', 'Created'], Pending: ['pending', 'completed', 'resolved'], Closed: ['closed', 'completed', 'created', 'cancelled'] }
    const categories = { ...defaultConfig.categories, Onboarding: ['laptop'], Offboarding: ['return laptop', 'leaver'], Schedule: ['Leaver'], Incident: ['laptop'] }
    expect(wordsWithoutEffect({ ...withTeams(), statuses, categories })).toEqual([
      '“Created” in New counts as Closed.', '“completed” in Pending counts as Closed.', '“resolved” in Pending counts as Closed.', '“cancelled” in Closed counts as Cancelled.',
      '“return laptop” in Offboarding counts as Onboarding.', '“Leaver” in Schedule counts as Offboarding.',
    ])
  })
  it('the ticket list shows the same tickets as the figure', () => {
    const tickets = normalizeRows(rows, columns, withTeams({ statuses: { ...defaultConfig.statuses, Closed: ['completed'] } }))
    expect(report.closedOnReportDateTickets(tickets, TODAY).map((t) => t.id)).toEqual(['INC900000001', 'INC900000002'])
  })
})

describe('text typed in the rules and alias boxes', () => {
  it('an alias is a whole line, commas included; a rule also ends at a comma', () => {
    expect(parseEntries('Example, Alex\n  Example, Jamie \n\nExample, Jamie')).toEqual(['Example, Alex', 'Example, Jamie'])
    expect(parseEntries('closed, completed\nhold, parked', ['hold, parked'], true)).toEqual(['closed', 'completed', 'hold, parked'])
  })
  it('when the list was changed elsewhere, only what was added and taken out here counts', () => {
    const before = ['closed', 'resolved', 'done'], elsewhere = ['closed', 'resolved', 'done', 'completed']
    expect(mergeEntries(['closed', 'resolved', 'fulfilled'], before, elsewhere)).toEqual(['closed', 'resolved', 'completed', 'fulfilled'])
    expect(mergeEntries([...before, 'completed'], before, elsewhere)).toEqual(elsewhere)
    expect(mergeEntries(before, before, elsewhere)).toEqual(elsewhere)
    // Nothing changed elsewhere: the list is exactly what was typed, in that order.
    expect(mergeEntries(['resolved', 'closed'], before, [...before])).toEqual(['resolved', 'closed'])
  })
})

describe('B14 feedback numbers belong to one day', () => {
  it('come back on the same day and start at 0 on the next', () => {
    storage.saveFeedback({ EUC: 2, System: 0, Network: 1 }, TODAY)
    expect(storage.loadFeedback(TODAY)).toEqual({ EUC: 2, System: 0, Network: 1 })
    expect(storage.loadFeedback('2026-12-24')).toEqual({ EUC: 0, System: 0, Network: 0 })
  })
  it('numbers without a date are not today’s, neither saved ones nor those in a settings file', async () => {
    store.setItem('bmc-report:feedback:v1', JSON.stringify({ EUC: 5, System: 1, Network: 0 }))
    expect(storage.loadFeedback(TODAY)).toEqual({ EUC: 0, System: 0, Network: 0 })
    const { readConfiguration } = await import('../lib/configImport')
    const file = (extra: object) => readConfiguration(JSON.stringify({ statuses: { Pending: ['pending'] }, feedback: { EUC: 5 }, ...extra }), defaultConfig, TODAY)
    for (const extra of [{}, { exportedAt: 'yesterday' }, { exportedAt: 5 }]) {
      const { feedback, imported, note } = file(extra)
      expect([feedback, imported]).toEqual([undefined, ['status rules']])
      expect(note).toMatch(/feedback numbers .* left out/)
    }
    expect(file({ exportedAt: new Date(2026, 11, 23, 23, 59).toISOString() }).feedback).toEqual({ EUC: 5 })
  })
})

describe('B16 and yesterday’s export', () => {
  const tickets = normalizeRows([row('INC900000001', 'Assigned')], columns, withTeams())
  it('names selected engineers who have no ticket in the file', () => {
    expect(report.engineersWithoutTickets(tickets, withTeams().teams)).toEqual(['Sam Example'])
    expect(report.engineersWithoutTickets(tickets, { EUC: ['  alex   EXAMPLE '], System: [], Network: [] })).toEqual([])
  })
  it('tells whether anything happened on the report date', () => {
    expect(report.hasActivityOn(tickets, '2026-12-01')).toBe(true)
    expect(report.hasActivityOn(tickets, TODAY)).toBe(false)
    expect(report.hasActivityOn(normalizeRows([row('INC900000001', 'Resolved', TODAY)], columns, withTeams()), TODAY)).toBe(true)
  })
})

it('tickets of the three teams that miss in a figure because a date cannot be read are counted once', () => {
  const dates = (rows: RawRow[], config = withTeams()) => report.unreadableDates(normalizeRows(rows, { ...columns, createdDate: 'created' }, config))
  const open = (id: string, extra: RawRow = {}) => row(id, 'Pending', '', extra)
  expect(dates([row('INC900000001', 'Resolved'), row('INC900000002', 'Closed', 'soon'), row('INC900000003', 'Resolved', TODAY), open('INC900000004')])).toEqual({ created: 0, closed: 2 })
  expect(dates([open('INC900000001', { created: '' }), open('INC900000002', { created: '30/02/2026' }), row('INC900000003', 'Resolved', TODAY, { created: 'soon' })])).toEqual({ created: 3, closed: 0 })
  // Only the row that counts: the newest of a repeated ticket.
  expect(dates([row('INC900000001', 'Resolved'), row('inc900000001', 'Resolved', TODAY)])).toEqual({ created: 0, closed: 0 })
  expect(dates([row('INC900000001', 'Resolved', TODAY), row('inc900000001', 'Resolved')])).toEqual({ created: 0, closed: 1 })
  // Others cannot miss in the report: another team, and cancelled tickets, which are never New.
  expect(dates([row('INC900000001', 'Resolved', '', { who: 'Pat Example', created: '' }), row('INC900000002', 'Cancelled', '', { created: '' })])).toEqual({ created: 0, closed: 0 })
  expect(dates([row('INC900000001', 'Completed')], withTeams({ statuses: { ...defaultConfig.statuses, Closed: ['completed'] } }))).toEqual({ created: 0, closed: 1 })
})

describe('B11 imported files are checked first', async () => {
  const load = () => import('../lib/configImport')
  const current = withTeams({ statuses: { ...defaultConfig.statuses, Pending: ['pending', 'awaiting vendor'] } })
  it('the bundled rules file changes the rules and keeps the engineers', async () => {
    const { readConfiguration } = await load()
    const result = readConfiguration(JSON.stringify({ statuses: defaultConfig.statuses, categories: defaultConfig.categories }), current, TODAY)
    expect(result.config).toEqual({ ...defaultConfig, teams: current.teams })
    expect(result.imported).toEqual(['status rules', 'category rules'])
  })
  it('a teams file changes the engineers only', async () => {
    const { readConfiguration } = await load()
    const result = readConfiguration(JSON.stringify({ EUC: ['Pat Example'], System: [], Network: [] }), current, TODAY)
    expect(result.config).toEqual({ ...current, teams: { EUC: ['Pat Example'], System: [], Network: [] } })
    expect(result.imported).toEqual(['engineers (1)'])
  })
  it('an old backup without Cancelled is filled in', async () => {
    const { readConfiguration } = await load()
    const { Cancelled, ...older } = defaultConfig.statuses
    const { config } = readConfiguration(JSON.stringify({ version: 1, config: { ...current, statuses: older } }), current, TODAY)
    expect(config?.statuses.Cancelled).toEqual(Cancelled)
  })
  it('refuses files that hold no settings', async () => {
    const { readConfiguration } = await load()
    for (const text of ['{}', '[]', '"text"', 'null', '{"version":1,"settings":{"to":"team@example.com"}}', '{"config":"x"}', '{"EUC":"Alex Example"}', 'not json'])
      expect(() => readConfiguration(text, current, TODAY), text).toThrow(/nothing was changed/i)
  })
  it('lists that are not in the file stay as they are', async () => {
    const { readConfiguration } = await load()
    const own = withTeams({ statuses: { ...defaultConfig.statuses, Closed: ['closed', 'resolved', 'completed'] }, categories: { ...defaultConfig.categories, Onboarding: ['new hire'] } })
    const after = (file: unknown) => readConfiguration(JSON.stringify(file), own, TODAY)
    expect(after({ statuses: { Pending: ['pending', 'awaiting vendor'] } }).config).toEqual({ ...own, statuses: { ...own.statuses, Pending: ['pending', 'awaiting vendor'] } })
    expect(after({ categories: { Schedule: ['patching'] } }).config).toEqual({ ...own, categories: { ...own.categories, Schedule: ['patching'] } })
    expect(after({ config: { teams: { Network: ['Pat Example'] } } })).toMatchObject({ config: { ...own, teams: { ...own.teams, Network: ['Pat Example'] } }, imported: ['engineers (1)'] })
    expect(after({ exportedAt: new Date(2026, 11, 23, 10).toISOString(), feedback: { System: 2 } }).feedback).toEqual({ System: 2 })
  })
  it('one wrong part refuses the whole file, and the message names it', async () => {
    const { readConfiguration } = await load()
    const wrong: [string, unknown][] = [
      ['Closed', { statuses: { ...defaultConfig.statuses, Closed: 'closed, resolved, completed' } }],
      ['Closed', { statuses: { Closed: ['closed', 5] } }],
      ['Close', { statuses: { Pending: ['pending'], Close: ['done'] } }],
      ['Onboarding', { config: { ...current, categories: { Onboarding: 'new hire' } } }],
      ['System', { version: 1, config: { ...current, teams: { EUC: ['Pat Example'], System: 'Sam Example', Network: [] } } }],
      ['System', { teams: { EUC: ['Pat Example'], System: [{ name: 'Sam Example' }], Network: [] } }],
      ['Systems', { EUC: ['Pat Example'], Systems: ['Sam Example'], Network: [] }],
      ['teams', { config: { ...current, teams: null } }],
      ['Categories', { statuses: defaultConfig.statuses, Categories: defaultConfig.categories }],
      ['status', { columnMapping: { ticketId: 'Ticket ID', status: 5 } }],
      ['other', { columnMapping: { ticketId: 'Ticket ID', other: 'x' } }],
      ['closedDate', { columnMapping: { ticketId: 'Ticket ID' }, columnChoices: { closedDate: ['x'] } }],
      ['offered', { columnMapping: { ticketId: 'Ticket ID' }, columnChoices: { closedDate: 'x', offered: 'y' } }],
      ['EUC', { exportedAt: new Date(2026, 11, 23, 10).toISOString(), feedback: { EUC: '3', System: 2 } }],
    ]
    for (const [name, file] of wrong) expect(() => readConfiguration(JSON.stringify(file), current, TODAY), JSON.stringify(file)).toThrow(new RegExp(`“${name}”.*nothing was changed`))
    expect(() => readConfiguration('{"statuses":{},"categories":{}}', current, TODAY)).toThrow(/no WhatsApp Report settings/)
  })
  it('does not bring back feedback numbers from another day', async () => {
    const { readConfiguration } = await load()
    const backup = (exportedAt: string) => readConfiguration(JSON.stringify({ exportedAt, config: current, feedback: { EUC: 4, System: 0, Network: 0 } }), current, TODAY).feedback
    expect(backup(new Date(2026, 11, 22, 10).toISOString())).toBeUndefined()
    expect(backup(new Date(2026, 11, 23, 10).toISOString())).toEqual({ EUC: 4, System: 0, Network: 0 })
    // 07:30 in Singapore is still the day before in UTC, which is how the backup stores its time.
    const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, zone = env.TZ
    env.TZ = 'Asia/Singapore'
    try { expect(backup('2026-12-22T23:30:00.000Z')).toEqual({ EUC: 4, System: 0, Network: 0 }) } finally { if (zone === undefined) delete env.TZ; else env.TZ = zone }
  })
  it('an engineer list must hold teams and names', async () => {
    const { readTeams } = await load()
    expect(readTeams('team,alias\nEUC,"Example, Alex"\nsystem,Sam Example\n', 'teams.csv')).toEqual({ EUC: ['Example, Alex'], System: ['Sam Example'], Network: [] })
    expect(readTeams('{"EUC":["Alex Example"]}', 'teams.json')).toEqual({ EUC: ['Alex Example'], System: [], Network: [] })
    for (const [text, name] of [['Ticket ID,Status\nINC900000001,Assigned\n', 'export.csv'], ['', 'empty.csv'], ['{"a":1}', 'x.json'], ['[1]', 'x.json'], ['{"EUC":"Alex"}', 'x.json']])
      expect(() => readTeams(text, name), name + text).toThrow(/nothing was changed/i)
  })
  it('an engineer list is read by its headings, as any other CSV', async () => {
    const { readTeams } = await load()
    const names = { EUC: ['Alex Example'], System: ['Example, Sam'], Network: ['Chris "CJ" Example'] }
    for (const text of [
      'team,alias,notes\r\nEUC,Alex Example,lead\r\nSystem,"Example, Sam",\r\nNetwork,"Chris ""CJ"" Example",night\r\n',
      'Alias;Team\nAlex Example;EUC\n"Example, Sam";system\n;\n"Chris ""CJ"" Example";NETWORK\n',
    ]) expect(readTeams(text, 'teams.csv')).toEqual(names)
  })
  it('an engineer list with an unknown team or a damaged line is refused as a whole', async () => {
    const { readTeams } = await load()
    for (const [name, line] of [['Systems', 'Systems,Sam Example'], ['Sam Example', ',Sam Example']]) expect(() => readTeams(`team,alias\nEUC,Alex Example\n${line}\n`, 'teams.csv')).toThrow(new RegExp(`“${name}”.*nothing was changed`))
    expect(() => readTeams('team,alias\nEUC,"Alex Example\nSystem,Sam Example\n', 'teams.csv')).toThrow(/quotation mark.*nothing was changed/)
    expect(() => readTeams('{"EUC":["Alex Example"],"Systems":["Sam Example"]}', 'teams.json')).toThrow(/“Systems”.*nothing was changed/)
  })
  it('a team that is not in the engineer list keeps its engineers', async () => {
    const { readTeams } = await load()
    const now = { EUC: ['Alex Example'], System: ['Sam Example'], Network: [] }
    expect(readTeams('{"EUC":["Pat Example"]}', 'teams.json', now)).toEqual({ EUC: ['Pat Example'], System: ['Sam Example'], Network: [] })
    // A CSV cannot show an empty team, so it replaces the whole selection, as the question on screen says.
    expect(readTeams('team,alias\nEUC,Pat Example\n', 'teams.csv', now)).toEqual({ EUC: ['Pat Example'], System: [], Network: [] })
  })
  it('Cancelled counts the same before and after a reload, wherever it is listed', () => {
    const moved = withTeams({ statuses: { ...defaultConfig.statuses, Closed: ['closed', 'resolved', 'cancelled'], Cancelled: [] } })
    const status = (config: AppConfig) => normalizeRows([row('INC900000001', 'Cancelled', TODAY)], columns, config)[0].reportStatus
    storage.saveConfig(moved)
    expect([status(moved), status(storage.loadConfig())]).toEqual(['Cancelled', 'Cancelled'])
  })
})
