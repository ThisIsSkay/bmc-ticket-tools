// Checks an imported file before any setting is replaced (B11, 2026-12-23). Every function either
// returns complete, usable settings or throws a message; it never changes anything itself.
import { defaultColumnMapping } from '../config/defaults'
import { TEAMS } from '../types'
import type { AppConfig, ColumnChoices, ColumnMapping, FeedbackValues, Team, TeamMapping } from '../types'
import { localDateKey } from './clock'
import { normalizeConfig } from './storage'

export interface ImportedSettings {
  config?: AppConfig
  columnMapping?: ColumnMapping
  /** Missing in backups of older versions. */
  columnChoices?: ColumnChoices
  feedback?: FeedbackValues
  /** What the file changes, for the message shown afterwards. */
  imported: string[]
  /** Something in the file that was left out on purpose. */
  note: string
}

type Loose = Record<string, unknown>
const isObject = (value: unknown): value is Loose => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const hasTeams = (value: unknown): value is Loose => isObject(value) && TEAMS.some((team) => Array.isArray(value[team])) && TEAMS.every((team) => value[team] === undefined || Array.isArray(value[team]))
export const teamCount = (teams: TeamMapping): number => TEAMS.reduce((sum, team) => sum + teams[team].length, 0)

const parseJson = (text: string): unknown => {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw new Error('This file is not valid JSON, so nothing was changed.') }
}
const cleanTeams = (value: Loose): TeamMapping =>
  Object.fromEntries(TEAMS.map((team) => [team, [...new Set((Array.isArray(value[team]) ? value[team] as unknown[] : []).filter((name): name is string => typeof name === 'string').map((name) => name.trim()).filter(Boolean))]])) as unknown as TeamMapping

/** Accepts a full backup, the bundled rules file, or an engineer list. Missing parts keep the current settings. */
export function readConfiguration(text: string, current: AppConfig, today: string = localDateKey()): ImportedSettings {
  const parsed = parseJson(text)
  const imported: string[] = []
  let note = ''
  const result: ImportedSettings = { imported, note }
  if (isObject(parsed)) {
    const source = isObject(parsed.config) ? parsed.config : parsed
    const teams = hasTeams(source.teams) ? source.teams : hasTeams(source) ? source : null
    const statuses = isObject(source.statuses) ? source.statuses : null
    const categories = isObject(source.categories) ? source.categories : null
    if (teams || statuses || categories) {
      const filled = normalizeConfig({ ...(statuses ? { statuses } : {}), ...(categories ? { categories } : {}) } as Partial<AppConfig>)
      const next: AppConfig = {
        teams: teams ? cleanTeams(teams) : current.teams,
        statuses: statuses ? filled.statuses : current.statuses,
        categories: categories ? filled.categories : current.categories,
      }
      result.config = next
      if (teams) imported.push(`engineers (${teamCount(next.teams)})`)
      if (statuses) imported.push('status rules')
      if (categories) imported.push('category rules')
    }
    if (isObject(parsed.columnMapping)) {
      const names = (part: unknown): Partial<ColumnMapping> => isObject(part) ? Object.fromEntries(Object.keys(defaultColumnMapping).filter((key) => typeof part[key] === 'string').map((key) => [key, part[key]])) : {}
      const mapping = { ...defaultColumnMapping, ...names(parsed.columnMapping) }
      if (Object.values(mapping).some(Boolean)) {
        result.columnMapping = mapping
        if (isObject(parsed.columnChoices)) result.columnChoices = { ...names(parsed.columnChoices), offered: names(parsed.columnChoices.offered) }
        imported.push('columns')
      }
    }
    if (isObject(parsed.feedback)) {
      const values = parsed.feedback
      const made = typeof parsed.exportedAt === 'string' ? new Date(parsed.exportedAt) : null
      if (made && !Number.isNaN(made.getTime()) && localDateKey(made) !== today) note = 'The feedback numbers in this backup belong to another day and were left out.'
      else if (TEAMS.some((team) => typeof values[team] === 'number')) {
        result.feedback = Object.fromEntries(TEAMS.map((team) => [team, typeof values[team] === 'number' && Number.isFinite(values[team]) ? values[team] : 0])) as unknown as FeedbackValues
        imported.push('feedback numbers')
      }
    }
  }
  if (!imported.length) throw new Error('This file holds no WhatsApp Report settings, so nothing was changed.')
  result.note = note
  return result
}

/** An engineer list exported from Engineer Selection: JSON, or CSV with the columns team and alias. */
export function readTeams(text: string, fileName: string): TeamMapping {
  if (/\.json$/i.test(fileName)) {
    const parsed = parseJson(text)
    if (!hasTeams(parsed)) throw new Error('This file is not an engineer list (EUC, System, Network), so nothing was changed.')
    return cleanTeams(parsed)
  }
  const teams: TeamMapping = { EUC: [], System: [], Network: [] }
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const cells = line.match(/^\s*"?([^",]+?)"?\s*,\s*(?:"((?:[^"]|"")*)"|(.*?))\s*$/)
    const team: Team | undefined = TEAMS.find((name) => name.toLowerCase() === cells?.[1].trim().toLowerCase())
    const alias = (cells?.[2]?.replaceAll('""', '"') ?? cells?.[3] ?? '').trim()
    if (team && alias && !teams[team].includes(alias)) teams[team].push(alias)
  }
  if (!teamCount(teams)) throw new Error('No engineers were found in this file (it needs the columns team and alias), so nothing was changed.')
  return teams
}
