import { columnSynonyms, defaultColumnMapping, defaultConfig, defaultFeedback, requiredColumnKeys } from '../config/defaults'
import { localDateKey } from './clock'
import { autoDetectColumns } from './import'
import { headingKey } from './normalize'
import type { AppConfig, ColumnChoices, ColumnKey, ColumnMapping, FeedbackValues } from '../types'

export { loadTheme, saveTheme } from './theme'
export type { AppTheme } from './theme'

const KEYS = {
  config: 'bmc-report:config:v2',
  legacyConfig: 'bmc-report:config:v1',
  columns: 'bmc-report:column-mapping:v2',
  legacyColumns: 'bmc-report:column-mapping:v1',
  choices: 'bmc-report:column-choices:v1',
  feedback: 'bmc-report:feedback:v1',
}

// Saving must never crash the app. Browser storage can be blocked (privacy
// settings) or full: every tool on this site shares one quota, and the email
// tool stores signature images and a logo there. The report keeps working for
// this visit; the settings are simply not remembered.
const unsaved = new Set<string>()
/** True while the last change of a setting could not be saved, so that the page can say so. */
export const settingsUnsaved = (): boolean => unsaved.size > 0
function writeItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    unsaved.delete(key)
    return true
  } catch (error) {
    unsaved.add(key)
    console.warn(`Could not save ${key} to browser storage`, error)
    return false
  }
}

function readUnknown(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const strings = (value: unknown, fallback: string[] = []): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : fallback

function isOldPlaceholderTeams(teams: Partial<AppConfig['teams']> | undefined): boolean {
  const all = [...(teams?.EUC ?? []), ...(teams?.System ?? []), ...(teams?.Network ?? [])].map((v) => String(v))
  if (all.length !== 6) return false
  const expected = new Set(['EUC Analyst', 'EUC Engineer', 'Systems Analyst', 'Systems Engineer', 'Network Analyst', 'Network Engineer'])
  return all.every((name) => expected.has(name))
}

// The keyword lists of earlier versions, which saved them by themselves. Someone who never changed a list
// gets the current one (B36); a changed list stays.
const PREVIOUS_KEYWORDS = {
  Onboarding: ['onboarding', 'onboard', 'new joiner', 'joiner'],
  Offboarding: ['offboarding', 'terminate access', 'leaver', 'termination', 'resignation'],
  Schedule: ['forward schedule', 'preventive maintenance', 'schedule', 'scheduling', 'planned work'],
}
function keywords(category: keyof typeof PREVIOUS_KEYWORDS, value: unknown): string[] {
  const list = strings(value, defaultConfig.categories[category])
  return list.map((word) => word.trim()).join('\n') === PREVIOUS_KEYWORDS[category].join('\n') ? defaultConfig.categories[category] : list
}

export function loadConfig(): AppConfig {
  const raw = (readUnknown(KEYS.config) ?? readUnknown(KEYS.legacyConfig)) as Partial<AppConfig> | null
  return raw ? normalizeConfig(raw) : defaultConfig
}

/** Fills whatever is missing or of the wrong kind from the defaults, so no screen meets an incomplete setting. */
export function normalizeConfig(raw: Partial<AppConfig>): AppConfig {
  const resetPlaceholder = isOldPlaceholderTeams(raw.teams)
  return {
    teams: resetPlaceholder ? { EUC: [], System: [], Network: [] } : {
      EUC: strings(raw.teams?.EUC, defaultConfig.teams.EUC),
      System: strings(raw.teams?.System, defaultConfig.teams.System),
      Network: strings(raw.teams?.Network, defaultConfig.teams.Network),
    },
    statuses: {
      New: strings(raw.statuses?.New, defaultConfig.statuses.New),
      Pending: strings(raw.statuses?.Pending, defaultConfig.statuses.Pending),
      // Configs saved before Cancelled existed listed cancelled/canceled under
      // Closed; strip them so cancellations stop counting as Closed throughput.
      Closed: strings(raw.statuses?.Closed, defaultConfig.statuses.Closed)
        .filter((alias) => !['cancelled', 'canceled'].includes(alias.trim().toLowerCase())),
      'Work in Progress': strings(raw.statuses?.['Work in Progress'], defaultConfig.statuses['Work in Progress']),
      'Waiting User Reply': strings(raw.statuses?.['Waiting User Reply'], defaultConfig.statuses['Waiting User Reply']),
      'On Hold': strings(raw.statuses?.['On Hold'], defaultConfig.statuses['On Hold']),
      Cancelled: strings(raw.statuses?.Cancelled, defaultConfig.statuses.Cancelled),
      Other: strings(raw.statuses?.Other, []),
    },
    categories: {
      Onboarding: keywords('Onboarding', raw.categories?.Onboarding),
      Offboarding: keywords('Offboarding', raw.categories?.Offboarding),
      Schedule: keywords('Schedule', raw.categories?.Schedule),
      Incident: strings(raw.categories?.Incident, defaultConfig.categories.Incident),
    },
  }
}

export function saveConfig(config: AppConfig): boolean {
  return writeItem(KEYS.config, JSON.stringify(config))
}

export function loadColumnMapping(): ColumnMapping {
  const raw = (readUnknown(KEYS.columns) ?? readUnknown(KEYS.legacyColumns)) as Partial<ColumnMapping> | null
  return { ...defaultColumnMapping, ...(raw ?? {}) }
}

export function saveColumnMapping(mapping: ColumnMapping): boolean {
  return writeItem(KEYS.columns, JSON.stringify(mapping))
}

/** Column names a person picked where detection found nothing or something else. autoDetectColumns says where they count. */
export function loadColumnChoices(): ColumnChoices {
  if (choicesOfThisVisit) return choicesOfThisVisit
  const raw = readUnknown(KEYS.choices)
  if (raw && typeof raw === 'object') return raw as ColumnChoices
  // Older versions saved every detected column too, right or wrong. Trust only a name that detection
  // could not have found, because then a person picked it.
  return columnsPickedByHand(loadColumnMapping())
}
export function columnsPickedByHand(mapping: ColumnMapping): Partial<ColumnMapping> {
  return Object.fromEntries(Object.entries(mapping).filter(([key, name]) => typeof name === 'string' && name
    && !columnSynonyms[key as keyof ColumnMapping]?.some((known) => headingKey(name).includes(headingKey(known)))))
}
// Choices are read again for every file, so what could not be saved is kept here until the page is closed.
let choicesOfThisVisit: ColumnChoices | null = null
export function saveColumnChoices(choices: ColumnChoices): boolean {
  const saved = writeItem(KEYS.choices, JSON.stringify(choices))
  choicesOfThisVisit = saved ? null : choices
  return saved
}
/**
 * Called when a person picks a column, never on import (B03). offered: what detection finds for it in this file.
 * Only this column is touched, so that a choice made in another window stays.
 */
export function rememberColumn(key: ColumnKey, mapping: ColumnMapping, offered: string): boolean {
  const { offered: saved, ...choices } = loadColumnChoices()
  const notes = { ...saved }
  if (mapping[key] && mapping[key] !== offered) { choices[key] = mapping[key]; notes[key] = offered }
  else if ((notes[key] ?? '') === offered) { delete choices[key]; delete notes[key] }
  // With all required columns chosen the setup is complete, and the next file can go straight to the report.
  const complete = requiredColumnKeys.every((name) => mapping[name])
  return saveColumnChoices({ ...choices, offered: notes }) && (!complete || saveColumnMapping(mapping))
}
/** Called when a person confirms Column Mapping. */
export function saveConfirmedMapping(mapping: ColumnMapping, headers: string[]): boolean {
  const detected = autoDetectColumns(headers)
  for (const key of Object.keys(detected) as ColumnKey[]) if (mapping[key] && mapping[key] !== detected[key]) rememberColumn(key, mapping, detected[key])
  return saveColumnMapping(mapping)
}

/** Feedback numbers belong to one day and start at 0 on the next (B14). Numbers without a date, from older versions, are not today's. */
export function loadFeedback(today: string = localDateKey()): FeedbackValues {
  const raw = readUnknown(KEYS.feedback) as (Partial<FeedbackValues> & { date?: string }) | null
  if (!raw) return { ...defaultFeedback }
  const { date, ...values } = raw
  return date === today ? { ...defaultFeedback, ...values } : { ...defaultFeedback }
}

export function saveFeedback(feedback: FeedbackValues, today: string = localDateKey()): boolean {
  return writeItem(KEYS.feedback, JSON.stringify({ ...feedback, date: today }))
}

/** Tells this window when another one saves the same settings, so it cannot write old values back (B24). */
export function onSettingsChanged(listener: (changed: 'config' | 'feedback') => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.newValue === null) return
    if (event.key === KEYS.config) listener('config')
    if (event.key === KEYS.feedback) listener('feedback')
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

export function hasSavedWorkflowSetup(): boolean {
  try {
    const hasSavedColumns = Boolean(localStorage.getItem(KEYS.columns) || localStorage.getItem(KEYS.legacyColumns))
    const hasSavedConfig = Boolean(localStorage.getItem(KEYS.config) || localStorage.getItem(KEYS.legacyConfig))
    if (!hasSavedColumns || !hasSavedConfig) return false

    const mapping = loadColumnMapping()
    const config = loadConfig()
    const engineerCount = config.teams.EUC.length + config.teams.System.length + config.teams.Network.length
    return requiredColumnKeys.every((key) => Boolean(mapping[key])) && engineerCount > 0
  } catch {
    return false
  }
}
