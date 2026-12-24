// Checks an imported file before any setting is replaced (B11, 2026-12-23). Every function either
// returns settings that can be used as they are or throws a message; it never changes anything itself.
// Nothing in the file is left out in silence: one wrong name or value refuses all of it.
import { defaultColumnMapping, defaultConfig } from '../config/defaults'
import { REPORT_STATUSES, TEAMS } from '../types'
import type { AppConfig, ColumnChoices, ColumnMapping, FeedbackValues, TeamMapping } from '../types'
import { localDateKey } from './clock'
import { csvRows } from './csv'
import { normalizeText } from './normalize'
import { columnsPickedByHand, normalizeConfig } from './storage'

export interface ImportedSettings {
  config?: AppConfig
  /** Both or neither. */
  columnMapping?: ColumnMapping
  columnChoices?: ColumnChoices
  /** Only the teams that are in the file. */
  feedback?: Partial<FeedbackValues>
  /** What the file changes, for the message shown afterwards. */
  imported: string[]
  /** Something in the file that was left out on purpose. */
  note: string
}

type Loose = Record<string, unknown>
const isObject = (value: unknown): value is Loose => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const isWords = (value: unknown): value is string[] => Array.isArray(value) && value.every((word) => typeof word === 'string')
const isText = (value: unknown): value is string => typeof value === 'string'
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const refuse = (why: string): never => { throw new Error(`${why}, so nothing was changed.`) }
export const teamCount = (teams: Partial<TeamMapping>): number => TEAMS.reduce((sum, team) => sum + (teams[team]?.length ?? 0), 0)

const parseJson = (text: string): unknown => {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) } catch { return refuse('This file is not valid JSON') }
}
/** One group of the file, such as statuses: every name in it must be known and every value of the right kind. */
function group<T>(value: unknown, name: string, known: readonly string[], isRight: (item: unknown) => item is T, kind: string): Record<string, T> {
  if (value === undefined) return {}
  if (!isObject(value)) return refuse(`“${name}” in this file is not a group of settings`)
  for (const [key, item] of Object.entries(value)) {
    if (!known.includes(key)) refuse(`The app does not know “${key}” in this file`)
    if (!isRight(item)) refuse(`“${key}” in this file is not ${kind}`)
  }
  return value as Record<string, T>
}
const anything = (item: unknown): item is unknown => true
const COLUMNS = Object.keys(defaultColumnMapping)
const columnsIn = (value: unknown, name: string): Partial<ColumnMapping> => group(value, name, COLUMNS, isText, 'a column name')
const teamsIn = (value: unknown): Partial<TeamMapping> =>
  Object.fromEntries(Object.entries(group(value, 'teams', TEAMS, isWords, 'a list of names')).map(([team, names]) => [team, [...new Set(names.map((name) => name.trim()).filter(Boolean))]]))
const holds = (part: object): boolean => Object.keys(part).length > 0

/** Accepts a full backup, the bundled rules file, or an engineer list. Lists that are not in the file stay as they are. */
export function readConfiguration(text: string, current: AppConfig, today: string = localDateKey()): ImportedSettings {
  const none = 'This file holds no WhatsApp Report settings'
  const parsed = parseJson(text)
  if (!isObject(parsed)) return refuse(none)
  // An engineer list has the teams at the top of the file. A full backup has them, and the rules, under "config".
  const { config, ...others } = parsed
  const file: Loose = TEAMS.some((team) => team in parsed) ? { teams: parsed } : { ...others, ...group(config, 'config', ['teams', 'statuses', 'categories'], anything, '') }
  const parts = ['teams', 'statuses', 'categories', 'columnMapping', 'columnChoices', 'feedback']
  if (!parts.some((name) => name in file)) refuse(none)
  group(file, 'file', [...parts, 'version', 'exportedAt'], anything, '')
  const result: ImportedSettings = { imported: [], note: '' }

  const teams = teamsIn(file.teams)
  const statuses = group(file.statuses, 'statuses', REPORT_STATUSES, isWords, 'a list of words')
  const categories = group(file.categories, 'categories', Object.keys(defaultConfig.categories), isWords, 'a list of words')
  if (holds(teams)) result.imported.push(`engineers (${teamCount(teams)})`)
  if (holds(statuses)) result.imported.push('status rules')
  if (holds(categories)) result.imported.push('category rules')
  if (result.imported.length) {
    const rules = normalizeConfig({ statuses: { ...current.statuses, ...statuses }, categories: { ...current.categories, ...categories } })
    result.config = { ...rules, teams: { ...current.teams, ...teams } }
  }

  const mapping = { ...defaultColumnMapping, ...columnsIn(file.columnMapping, 'columnMapping') }
  const { offered, ...picked } = group(file.columnChoices, 'columnChoices', [...COLUMNS, 'offered'], anything, '')
  const choices: ColumnChoices = { ...columnsIn(picked, 'columnChoices'), offered: columnsIn(offered, 'offered') }
  if ([...Object.values(mapping), ...Object.values(picked)].some(Boolean)) {
    result.columnMapping = mapping
    // Older versions saved the columns without saying which ones a person had picked.
    result.columnChoices = file.columnChoices ? choices : columnsPickedByHand(mapping)
    result.imported.push('columns')
  }

  const feedback = group(file.feedback, 'feedback', TEAMS, isNumber, 'a number')
  if (holds(feedback)) {
    const made = isText(file.exportedAt) ? new Date(file.exportedAt) : null
    if (made && !Number.isNaN(made.getTime()) && localDateKey(made) !== today) result.note = 'The feedback numbers in this backup belong to another day and were left out.'
    else {
      result.feedback = feedback
      result.imported.push('feedback numbers')
    }
  }
  if (!result.imported.length) refuse(result.note ? `${result.note} The file holds nothing else` : none)
  return result
}

/**
 * An engineer list exported from Engineer Selection: JSON, or CSV with the columns team and alias. A team that is not in the
 * JSON keeps its engineers of now. A CSV cannot show an empty team, so it always replaces all three.
 */
export function readTeams(text: string, fileName: string, now: TeamMapping = defaultConfig.teams): TeamMapping {
  if (/\.json$/i.test(fileName)) {
    const file = parseJson(text)
    if (!isObject(file) || !TEAMS.some((team) => team in file)) return refuse('This file is not an engineer list (EUC, System, Network)')
    return { ...now, ...teamsIn(file) }
  }
  let rows: string[][] = []
  try { rows = csvRows(text) } catch { refuse('The quotation marks in this file do not match up') }
  const [head = [], ...lines] = rows
  const [teamAt, aliasAt] = ['team', 'alias'].map((name) => head.findIndex((heading) => normalizeText(heading) === name))
  const teams: TeamMapping = { EUC: [], System: [], Network: [] }
  for (const cells of teamAt < 0 || aliasAt < 0 ? [] : lines) {
    const [name, alias] = [cells[teamAt]?.trim() ?? '', cells[aliasAt]?.trim() ?? '']
    if (!name && !alias) continue
    const team = TEAMS.find((known) => known.toLowerCase() === name.toLowerCase())
    if (!team) refuse(name ? `“${name}” is not a team (EUC, System or Network)` : `“${alias}” has no team in this file`)
    else if (alias && !teams[team].includes(alias)) teams[team].push(alias)
  }
  if (!teamCount(teams)) refuse('No engineers were found in this file (it needs the columns team and alias)')
  return teams
}
