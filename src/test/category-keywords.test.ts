// Audit batch 5 (2026-12-23), B36: category keywords match whole words, and the defaults name people, not cables.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import bundledRules from '../../public/default-rules.json'
import { defaultConfig } from '../config/defaults'
import { categorizeTicket } from '../lib/normalize'
import { loadConfig, normalizeConfig, saveConfig } from '../lib/storage'

const category = (text: string, rules = defaultConfig.categories) => categorizeTicket('Service Request', 'Service Request', text, rules)

describe('B36 whole words and phrases', () => {
  it('ordinary requests that share a word are not on/offboarding or schedule work', () => {
    for (const text of ['Fibre cable termination', 'Please onboard laptop', 'EXAMPLE firewall onboard to monitoring', 'Folder access for work schedules 2026', 'Joinery repair in the lobby', 'Termination of network point 12']) expect([text, category(text)]).toEqual([text, 'Other'])
  })
  it('the usual wordings still count', () => {
    for (const text of ['Request: Onboarding - new joiner', 'Request:Onboarding/create account', 'Account request for new onboard joiner', 'Please onboard new staff', 'Onboard user Jamie Example']) expect([text, category(text)]).toEqual([text, 'Onboarding'])
    for (const text of ['Offboarding, terminate access on 22/12', 'Terminate access for leaver', 'Staff termination: disable account', 'Resignation of Jamie Example']) expect([text, category(text)]).toEqual([text, 'Offboarding'])
    for (const text of ['Scheduled restart of the print server', 'Schedule a planned work window', 'Forward schedule for patching', 'Preventive  maintenance (printers)']) expect([text, category(text)]).toEqual([text, 'Schedule'])
  })
  it('a keyword of your own matches as a whole phrase, whatever the punctuation', () => {
    const rules = { ...defaultConfig.categories, Onboarding: ['Day-one kit'] }
    expect(category('Prepare DAY ONE KIT (2 sets)', rules)).toBe('Onboarding')
    expect(category('Prepare day one kits', rules)).toBe('Other')
  })
})

describe('B36 rules saved by an earlier version', () => {
  const previous = { Onboarding: ['onboarding', 'onboard ', 'new joiner', 'joiner'], Offboarding: ['offboarding', 'terminate access', 'leaver', 'termination', 'resignation'], Schedule: ['forward schedule', 'preventive maintenance', 'schedule', 'scheduling', 'planned work'] }
  const saved = (categories: Record<string, string[]>) => ({ ...defaultConfig, categories: { ...defaultConfig.categories, ...categories } })
  beforeEach(() => { const data = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) } }) })
  it('a list nobody changed becomes the current default', () => {
    saveConfig(saved(previous))
    expect(loadConfig().categories).toEqual(defaultConfig.categories)
    expect(normalizeConfig(saved({ ...previous, Onboarding: ['onboarding', 'onboard', 'new joiner', 'joiner'] })).categories.Onboarding).toEqual(defaultConfig.categories.Onboarding)
  })
  it('the new defaults only take matches away: every word in them was found before too', () => {
    for (const [name, words] of Object.entries(previous)) {
      const added = defaultConfig.categories[name as keyof typeof previous].filter((word) => !words.some((was) => word.includes(was)))
      expect([name, added]).toEqual([name, []])
    }
  })
  it('the rules file offered under Configuration holds the same defaults', () => {
    const { statuses, categories } = defaultConfig
    expect(bundledRules).toEqual({ statuses, categories })
  })
  it('a list someone changed stays as it is', () => {
    const own = { ...previous, Offboarding: ['offboarding', 'termination'] }
    expect(normalizeConfig(saved(own)).categories).toEqual({ ...defaultConfig.categories, Offboarding: ['offboarding', 'termination'] })
  })
})
