import type {
  AppConfig,
  ClassifiedTeam,
  ColumnMapping,
  RawRow,
  ReportStatus,
  Team,
  TeamMapping,
  Ticket,
  TicketCategory,
  TicketKind,
} from '../types'
import { asWritten } from './clock'

export const normalizeText = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

/** Headings are compared as in Email Reports (report-core.mjs keyify): capitals, spaces, line breaks and marks such as _ * : do not matter. */
export const headingKey = (value: unknown): string => normalizeText(value).replace(/\s*[^a-z\d+ ]+\s*/g, ' ').trim()

export function validateTeamMapping(config: AppConfig['teams']): string[] {
  const seen = new Map<string, string>()
  const duplicates = new Set<string>()
  for (const [team, aliases] of Object.entries(config)) {
    for (const alias of aliases) {
      const key = normalizeText(alias)
      if (!key) continue
      const prior = seen.get(key)
      if (prior && prior !== team) duplicates.add(alias.trim())
      else seen.set(key, team)
    }
  }
  return [...duplicates].sort((a, b) => a.localeCompare(b))
}

export function classifyTeam(assignedTo: unknown, teams: AppConfig['teams']): ClassifiedTeam {
  const needle = normalizeText(assignedTo)
  if (!needle) return 'Review / Unassigned'
  for (const team of ['EUC', 'System', 'Network'] as const) {
    if (teams[team].some((alias) => normalizeText(alias) === needle)) return team
  }
  return 'Review / Unassigned'
}

function supportGroupTeam(value: unknown): Team | null {
  const group = normalizeText(value)
  if (!group) return null
  if (/(^|[_\s-])euc($|[_\s-])/.test(group) || group.includes('ncc_euc') || group.includes('nccs_euc')) return 'EUC'
  if (/(^|[_\s-])systems?($|[_\s-])/.test(group) || group.includes('ncc_system')) return 'System'
  if (/(^|[_\s-])network($|[_\s-])/.test(group) || group.includes('ncc_network') || group.includes('d&t_network')) return 'Network'
  return null
}

export function inferTeamMappingFromTickets(tickets: Ticket[], recentDays = 90): TeamMapping {
  const latest = tickets.reduce((last, ticket) => Math.max(last, ticket.createdDate?.getTime() ?? 0), 0)
  const cutoff = latest ? latest - recentDays * 86400000 : 0
  const counts = new Map<string, { display: string; teams: Record<Team, number> }>()

  for (const ticket of tickets) {
    if (!ticket.assignedTo) continue
    if (cutoff && ticket.createdDate && ticket.createdDate.getTime() < cutoff) continue
    const team = supportGroupTeam(ticket.supportGroup)
    if (!team) continue
    const key = normalizeText(ticket.assignedTo)
    const existing = counts.get(key) ?? { display: ticket.assignedTo.trim(), teams: { EUC: 0, System: 0, Network: 0 } }
    existing.teams[team] += 1
    counts.set(key, existing)
  }

  const result: TeamMapping = { EUC: [], System: [], Network: [] }
  for (const entry of counts.values()) {
    const ranking = (['EUC', 'System', 'Network'] as Team[])
      .map((team) => ({ team, count: entry.teams[team] }))
      .sort((a, b) => b.count - a.count)
    if (!ranking[0].count) continue
    if (ranking[1] && ranking[1].count === ranking[0].count) continue
    result[ranking[0].team].push(entry.display)
  }
  for (const team of ['EUC', 'System', 'Network'] as Team[]) {
    result[team].sort((a, b) => a.localeCompare(b))
  }
  return result
}

// BMC's own final statuses mean the same whatever the Rules screen says: completed work always counts
// as Closed and cancelled work never does. Every figure uses this one answer, so a ticket is counted
// exactly once (B13, 2026-12-23). The Rules screen states it.
const FIXED_STATUS: Record<string, ReportStatus> = { closed: 'Closed', resolved: 'Closed', cancelled: 'Cancelled', canceled: 'Cancelled' }

export function normalizeStatus(status: unknown, mappings: AppConfig['statuses']): ReportStatus {
  const needle = normalizeText(status)
  if (!needle) return 'Other'
  if (Object.hasOwn(FIXED_STATUS, needle)) return FIXED_STATUS[needle]
  const order: ReportStatus[] = [
    'Closed', // first: a word somebody added to Closed counts, also when it stands in another box
    'New',
    'Pending',
    'Work in Progress',
    'Waiting User Reply',
    'On Hold',
    'Cancelled',
  ]
  for (const target of order) {
    if (mappings[target].some((source) => normalizeText(source) === needle)) return target
  }
  return 'Other'
}

// A keyword is a whole word or phrase: "schedule" is not found in "schedules" (B36). Punctuation counts as a space.
const wordsOf = (value: string): string => ` ${normalizeText(value.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' '))} `
const prepared = new WeakMap<string[], string[]>() // each list once, not again for every ticket
const matchesAny = (text: string, keywords: string[]): boolean => {
  const words = wordsOf(text)
  if (!prepared.has(keywords)) prepared.set(keywords, keywords.map(wordsOf).filter((keyword) => keyword.trim() !== ''))
  return prepared.get(keywords)!.some((keyword) => words.includes(keyword))
}

const KIND_BY_PREFIX: Record<string, TicketKind> = {
  INC: 'Incident',
  SRV: 'Service Request',
  FSC: 'Forward Schedule',
  EVT: 'Event',
}

// The leading letters of the Ticket ID, e.g. "INC000000400003" -> "INC".
export function ticketIdPrefix(id: unknown): string {
  const match = /^[A-Za-z]+/.exec(String(id ?? '').trim())
  return match ? match[0].toUpperCase() : ''
}

// BMC assigns the Ticket ID prefix reliably, so it — not the free-text
// description — decides what kind of work a ticket represents. Unrecognized
// prefixes stay Unknown so validation can surface them instead of being guessed
// into one of the known kinds.
export function ticketKindFromId(id: unknown): TicketKind {
  return KIND_BY_PREFIX[ticketIdPrefix(id)] ?? 'Unknown'
}

// Category follows the ticket kind:
//   Incident (INC)         -> Incident, always. "onboarding"/"schedule" wording
//                             inside an incident description never overrides it.
//   Service Request (SRV)  -> Onboarding / Offboarding / Schedule from the
//                             structured type and description keywords, else Other.
//   Forward Schedule (FSC) -> Schedule, always.
//   Event (EVT), Unknown   -> Other. Events are monitoring noise and unknown
//                             prefixes are reported rather than guessed.
export function categorizeTicket(
  kind: TicketKind,
  categoryValue: unknown,
  summaryValue: unknown,
  rules: AppConfig['categories'],
): TicketCategory {
  if (kind === 'Incident') return 'Incident'
  if (kind === 'Forward Schedule') return 'Schedule'
  if (kind !== 'Service Request') return 'Other'

  const type = normalizeText(categoryValue)
  if (type.includes('forward schedule') || type.includes('preventive maintenance')) return 'Schedule'

  const description = normalizeText(summaryValue)
  for (const category of ['Onboarding', 'Offboarding', 'Schedule'] as const) {
    if (matchesAny(description, rules[category])) return category
  }
  return 'Other'
}

/** For the Rules screen: words that do not count in their own box, because another box or a fixed word comes first. */
export function wordsWithoutEffect({ statuses, categories }: Pick<AppConfig, 'statuses' | 'categories'>): string[] {
  const overruled = (box: string, words: string[], counted: (word: string) => string): string[] =>
    words.filter((word) => word.trim() && counted(word) !== box).map((word) => `“${word}” in ${box} counts as ${counted(word)}.`)
  return [
    ...Object.entries(statuses).flatMap(([box, words]) => (box === 'Other' ? [] : overruled(box, words, (word) => normalizeStatus(word, statuses)))),
    ...(['Onboarding', 'Offboarding', 'Schedule'] as const).flatMap((box) => overruled(box, categories[box], (word) => categorizeTicket('Service Request', '', word, categories))),
  ]
}

// Builds a local-midnight date, rejecting out-of-range components. The
// multi-argument Date constructor silently rolls them over — month 13 becomes
// January of the next year and 31 February becomes 3 March — which would let a
// malformed source date pass validation and land on the wrong report day.
function buildLocalDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return null
  const roundTrips = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  return roundTrips ? date : null
}

export type SlashOrder = 'dmy' | 'mdy'
const SLASH = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/

/** Only used to pick the newest of two rows with the same Ticket ID; not a column to map. */
export const MODIFIED_COLUMNS = ['last modified date', 'modified date', 'updated date']
const modifiedColumn = (rows: RawRow[]): string => {
  const headers = Object.keys(rows[0] ?? {})
  return MODIFIED_COLUMNS.map((name) => headers.find((header) => headingKey(header) === name)).find(Boolean) ?? ''
}

/** A date that does not exist, such as 01/32/2026, must not decide how the others are read. */
const exists = (year: string, month: string, day: string): boolean =>
  buildLocalDate(Number(year) + (year.length === 2 ? 2000 : 0), Number(month), Number(day)) !== null

/**
 * How text dates such as 10/11/2026 are read in this file. A date that exists in one order only, such as
 * 25/11/2026, proves the order for the whole file. Without proof the day comes first, as BMC exports in
 * Singapore write it, and unproven gives an example for the notice on screen.
 */
export function dateReading(rows: RawRow[], mapping: ColumnMapping): { order: SlashOrder; unproven: string } {
  let dayFirst = false
  let monthFirst = false
  let example = ''
  for (const column of [mapping.createdDate, mapping.closedDate, modifiedColumn(rows)].filter(Boolean)) {
    for (const row of rows) {
      if (typeof row[column] !== 'string') continue
      const match = SLASH.exec((row[column] as string).trim())
      if (!match) continue
      const [text, a, b, year] = match
      const byDay = exists(year, b, a)
      const byMonth = exists(year, a, b)
      if (byDay && !byMonth) dayFirst = true
      else if (byMonth && !byDay) monthFirst = true
      else if (byDay && !example && a !== b) example = text
    }
  }
  return { order: monthFirst && !dayFirst ? 'mdy' : 'dmy', unproven: dayFirst !== monthFirst ? '' : example }
}

const YEAR_FIRST = /^(\d{4})([/.-])(\d{1,2})\2(\d{1,2})(?!\d)/
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** 5 Dec 2026, 05-Dec-26, Dec 5, 2026 or 2026-Dec-05, also after the name of the day. */
const NAMED = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:(\d{4}|\d{1,2})[\s.,/'-]*([a-z]{3,9})|([a-z]{3,9})\.?[\s.,/'-]*(\d{1,2})(?!\d))[\s.,/'-]*(\d{4}|\d{1,2})(?![\d:]|\.\d)/i
/** 21:15, 21.15, 9:15PM, 9:15:30 p.m., T21:15:30.000+08:00 or 13:15 UTC. What follows it, such as SGT or hrs, does not matter. */
const TIME = /^[\sT,-]*(?<hour>\d{1,2})[:.](?<minute>\d{2})(?!\d)(?:[:.](?<second>\d{2})(?!\d)(?:[.,](?<fraction>\d+))?)?(?:\s*(?<half>[ap])\.?\s?m\b\.?)?\s*(?<zone>Z\b|(?:UTC|GMT)?[+-]\d{1,2}(?::?\d{2})?(?!\d)|(?:UTC|GMT)\b)?/i

// Text dates follow the same rules as in Email Reports (report-core.mjs dayIn and timeIn); the table in
// src/test/reading-rules.test.ts keeps the two in step. Digits count only in the shapes above. The browser is
// never asked: it reads the month first and turns 30 February into 2 March.

/** The day at the start of the text and what follows it. order settles 05/12/2026. */
function dayIn(text: string, order: SlashOrder): { year: number; month: number; day: number; rest: string } | null {
  const found = (match: RegExpExecArray, year: string, month: number, day: string) =>
    ({ year: Number(year) + (year.length === 2 ? 2000 : 0), month, day: Number(day), rest: text.slice(match[0].length) })
  const yearFirst = YEAR_FIRST.exec(text)
  if (yearFirst) return found(yearFirst, yearFirst[1], Number(yearFirst[3]), yearFirst[4])
  const slash = SLASH.exec(text)
  if (slash) {
    const [, a, b, year] = slash
    return Number(a) > 12 || (Number(b) <= 12 && order === 'dmy') ? found(slash, year, Number(b), a) : found(slash, year, Number(a), b)
  }
  const named = NAMED.exec(text)
  if (!named) return null
  const [first, name, last] = [named[1] ?? named[4], named[2] ?? named[3], named[5]]
  const month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
  return first.length === 4 ? found(named, first, month, last) : found(named, last, month, first)
}

/** The time at the start of the text, and how many minutes its time zone is ahead of UTC (null: it names none). */
function timeIn(text: string): { clock: [number, number, number, number]; ahead: number | null } | null {
  const found = TIME.exec(text)?.groups
  if (!found) return null
  const half = found.half?.toLowerCase(), minute = Number(found.minute), second = Number(found.second ?? 0)
  let hour = Number(found.hour)
  if (half === 'a' && hour > 12) return null
  if (half && hour <= 12) hour = hour % 12 + (half === 'p' ? 12 : 0)
  if (hour > 23 || minute > 59 || second > 59) return null
  const offset = /([+-])(\d{1,2}):?(\d{2})?$/.exec(found.zone ?? '')
  const ahead = offset ? (offset[1] === '-' ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3] ?? 0)) : 0
  return { clock: [hour, minute, second, Math.floor(Number(`0.${found.fraction ?? 0}`) * 1000)], ahead: found.zone && Math.abs(ahead) <= 840 ? ahead : null }
}

function readDateText(text: string, order: SlashOrder): Date | null {
  // "Sat Dec 05 21:15:00 SGT 2026", as Java writes a date: the year goes before the time.
  const found = dayIn(text.replace(/^(\D+\d{1,2})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s+[a-z]{3,4})?)\s+(\d{4})$/i, '$1 $3 $2'), order)
  if (!found) return null
  const { year, month, day, rest } = found
  const midnight = buildLocalDate(year, month, day)
  const time = midnight && timeIn(rest)
  if (!time) return midnight // when only the time cannot be read, the day still counts
  return time.ahead === null ? new Date(year, month - 1, day, ...time.clock) : new Date(Date.UTC(year, month - 1, day, ...time.clock) - time.ahead * 60000)
}

/** order settles a slash date that could be read both ways. Without proof of another order the day comes first (owner's rule). */
export function parseFlexibleDate(value: unknown, order: SlashOrder = 'dmy'): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(asWritten(value.getTime()))
  if (typeof value === 'number') {
    // Read the calendar parts in UTC, then build the local time. Counting from 1899 in local time moved
    // dates by 1 h 4 min 35 s in Singapore, whose clock was different then (B17).
    const parts = new Date(Date.UTC(1899, 11, 30) + asWritten(value * 86400000))
    if (Number.isNaN(parts.getTime())) return null
    return new Date(parts.getUTCFullYear(), parts.getUTCMonth(), parts.getUTCDate(), parts.getUTCHours(), parts.getUTCMinutes(), parts.getUTCSeconds(), parts.getUTCMilliseconds())
  }
  const text = String(value ?? '').trim()
  // Five digits are an Excel day number, as a CSV shows a date cell without a format.
  return /^\d{5}(?:\.\d+)?$/.test(text) ? parseFlexibleDate(Number(text)) : readDateText(text, order)
}

function value(row: RawRow, column: string): unknown {
  return column ? row[column] : ''
}

export function normalizeRows(
  rows: RawRow[],
  mapping: ColumnMapping,
  config: AppConfig,
): Ticket[] {
  const ids = rows.map((row) => String(value(row, mapping.ticketId) ?? '').trim())
  const counts = new Map<string, number>()
  ids.filter(Boolean).forEach((id) => counts.set(id.toUpperCase(), (counts.get(id.toUpperCase()) ?? 0) + 1))
  const { order } = dateReading(rows, mapping)
  const modified = modifiedColumn(rows)

  return rows.map((row, sourceIndex) => {
    const id = ids[sourceIndex]
    const assignedTo = String(value(row, mapping.assignedTo) ?? '').trim()
    const rawStatus = String(value(row, mapping.status) ?? '').trim()
    const rawCategory = String(value(row, mapping.ticketType) ?? '').trim()
    const summary = String(value(row, mapping.summary) ?? '').trim()
    const kind = ticketKindFromId(id)
    const createdRaw = value(row, mapping.createdDate)
    const closedRaw = value(row, mapping.closedDate)
    const createdDate = parseFlexibleDate(createdRaw, order)
    const closedDate = parseFlexibleDate(closedRaw, order)
    const hasInvalidCreated = Boolean(String(createdRaw ?? '').trim()) && !createdDate
    const hasInvalidClosed = Boolean(String(closedRaw ?? '').trim()) && !closedDate

    return {
      sourceIndex,
      raw: row,
      id,
      assignedTo,
      rawStatus,
      rawCategory,
      summary,
      createdDate,
      closedDate,
      supportGroup: String(value(row, mapping.supportGroup) ?? '').trim(),
      contract: String(value(row, mapping.contract) ?? '').trim(),
      team: classifyTeam(assignedTo, config.teams),
      kind,
      idPrefix: ticketIdPrefix(id),
      category: categorizeTicket(kind, rawCategory, summary, config.categories),
      reportStatus: normalizeStatus(rawStatus, config.statuses),
      duplicateId: Boolean(id && (counts.get(id.toUpperCase()) ?? 0) > 1),
      ...(modified ? { modifiedDate: parseFlexibleDate(row[modified], order) } : {}),
      dateInvalid: hasInvalidCreated || hasInvalidClosed,
    }
  })
}
