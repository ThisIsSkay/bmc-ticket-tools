import { Download, Sparkles, Trash2, Upload, UserPlus, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { AppConfig, Team, TeamMapping, Ticket } from '../types'
import { TEAMS } from '../types'
import { inferTeamMappingFromTickets, normalizeText, validateTeamMapping } from '../lib/normalize'
import { ListField } from '../components/ListField'
import { readTeams, teamCount } from '../lib/configImport'
import { decodeCsv } from '../lib/csv'

function downloadText(text: string, fileName: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

/** Choosing a name adds the engineer. With the arrow keys on the closed list every name on the way is chosen for a
 *  moment, so a name reached like that waits for Enter or for the person to go on (F13). */
function AddEngineer({ team, suggested, all, onAdd }: { team: Team; suggested: string[]; all: string[]; onAdd: (name: string) => void }) {
  const [waiting, setWaiting] = useState('')
  const looking = useRef(false) // true while the page handles a key: a name chosen now is one on the way
  // A name leaves the list when it is in a team by now, or when the search box hides it.
  const shown = suggested.includes(waiting) || all.includes(waiting) ? waiting : ''
  const add = (name: string) => { setWaiting(''); if (name) onAdd(name) }
  // The browser chooses in the closed list while it handles the key. In the opened list the page gets no keys.
  const key = () => { looking.current = true; window.setTimeout(() => { looking.current = false }) }
  return (
    <div>
      <label className="label" htmlFor={`add-${team}`}>Add engineer{shown && ': press Enter to add'}</label>
      <select
        id={`add-${team}`} aria-label={`Add engineer to ${team}`} className="field" value={shown}
        onKeyDown={(e) => { key(); if (e.key === 'Enter' && shown) { e.preventDefault(); add(shown) } }}
        onKeyPress={key} // letters are looked up with this one
        onChange={(e) => (looking.current ? setWaiting : add)(e.target.value)}
        onBlur={(e) => { if (document.activeElement !== e.currentTarget) add(shown) }} // not when another window comes in front
      >
        <option value="">Select an engineer…</option>
        {suggested.length > 0 && <optgroup label={`Suggested for ${team}`}>{suggested.map((option) => <option key={option} value={option}>{option}</option>)}</optgroup>}
        {all.length > 0 && <optgroup label="Other imported engineers">{all.map((option) => <option key={option} value={option}>{option}</option>)}</optgroup>}
      </select>
    </div>
  )
}

export function TeamMappingScreen({
  config,
  tickets,
  onConfig,
  onContinue,
}: {
  config: AppConfig
  tickets: Ticket[]
  onConfig: (config: AppConfig) => void
  onContinue: () => void
}) {
  const [search, setSearch] = useState('')
  const duplicates = validateTeamMapping(config.teams)
  const suggestions = useMemo(() => inferTeamMappingFromTickets(tickets, 90), [tickets])
  const importedEngineers = useMemo(
    () => [...new Set(tickets.map((t) => t.assignedTo).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [tickets],
  )
  const selectedKeys = useMemo(
    () => new Set(TEAMS.flatMap((team) => config.teams[team]).map(normalizeText)),
    [config.teams],
  )
  // Each unselected engineer with the Assigned Groups they actually work in,
  // so the shared-BMC teams are recognizable before deciding who is in scope.
  const unclassified = useMemo(() => {
    const byEngineer = new Map<string, { name: string; total: number; groups: Map<string, number> }>()
    for (const ticket of tickets) {
      if (ticket.team !== 'Review / Unassigned') continue
      const name = ticket.assignedTo || '(blank)'
      const entry = byEngineer.get(name) ?? { name, total: 0, groups: new Map<string, number>() }
      entry.total += 1
      const group = ticket.supportGroup || '(blank)'
      entry.groups.set(group, (entry.groups.get(group) ?? 0) + 1)
      byEngineer.set(name, entry)
    }
    return [...byEngineer.values()]
      .map((entry) => ({
        name: entry.name,
        total: entry.total,
        groups: [...entry.groups.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, 3)
          .map(([group, count]) => `${group} (${count})`)
          .join(', '),
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  }, [tickets])

  const setTeam = (team: Team, aliases: string[]) => onConfig({ ...config, teams: { ...config.teams, [team]: aliases } })

  const assign = (assignee: string, team: Team) => {
    if (!assignee || assignee === '(blank)') return
    const key = normalizeText(assignee)
    const cleaned: TeamMapping = {
      EUC: config.teams.EUC.filter((v) => normalizeText(v) !== key),
      System: config.teams.System.filter((v) => normalizeText(v) !== key),
      Network: config.teams.Network.filter((v) => normalizeText(v) !== key),
    }
    if (!cleaned[team].some((v) => normalizeText(v) === key)) cleaned[team] = [...cleaned[team], assignee].sort((a, b) => a.localeCompare(b))
    onConfig({ ...config, teams: cleaned })
  }

  const remove = (assignee: string, team: Team) => {
    const key = normalizeText(assignee)
    setTeam(team, config.teams[team].filter((v) => normalizeText(v) !== key))
  }

  /** Replaces all three lists. Asks first when that removes names from the team they are in now. */
  const replaceAll = (question: string, teams: TeamMapping) => {
    const now = teamCount(config.teams)
    const lost = TEAMS.flatMap((team) => config.teams[team].filter((name) => !teams[team].some((v) => normalizeText(v) === normalizeText(name)))).length
    if (lost && !window.confirm(`${question} This removes ${lost === now ? 'all' : `${lost} of the`} ${now} engineer name(s) selected now from their team.`)) return
    onConfig({ ...config, teams })
  }
  const useSuggestions = () => replaceAll('Use the BMC suggestions?', suggestions)
  const clearAll = () => replaceAll('Clear the selection?', { EUC: [], System: [], Network: [] })

  const exportJson = () => downloadText(JSON.stringify(config.teams, null, 2), 'bmc-team-mapping.json', 'application/json')
  const exportCsv = () => {
    const csv = ['team,alias', ...TEAMS.flatMap((team) => config.teams[team].map((alias) => `${team},"${alias.replaceAll('"', '""')}"`))].join('\n')
    downloadText(csv, 'bmc-team-mapping.csv', 'text/csv')
  }

  const importFile = async (file: File) => {
    try {
      const next = readTeams(decodeCsv(await file.arrayBuffer()), file.name, config.teams)
      // A team that is not in the file keeps its own list.
      const replaced = TEAMS.filter((team) => next[team] !== config.teams[team])
      const [now, incoming] = [config.teams, next].map((teams) => replaced.reduce((sum, team) => sum + teams[team].length, 0))
      if (now && !window.confirm(`Replace the ${now} engineer name(s) selected now for ${replaced.join(', ')} with the ${incoming} in ${file.name}?`)) return
      onConfig({ ...config, teams: next })
    } catch (error) {
      window.alert(`${file.name}: ${error instanceof Error ? error.message : 'the file could not be read, so nothing was changed.'}`)
    }
  }

  const availableFor = (team: Team) => {
    const needle = normalizeText(search)
    const suggested = suggestions[team].filter((name) => !selectedKeys.has(normalizeText(name)))
    const suggestedKeys = new Set(suggested.map(normalizeText))
    const all = importedEngineers.filter((name) => !selectedKeys.has(normalizeText(name)) && !suggestedKeys.has(normalizeText(name)))
    const matches = (name: string) => !needle || normalizeText(name).includes(needle)
    return { suggested: suggested.filter(matches), all: all.filter(matches) }
  }

  return (
    <div className="space-y-5">
      <div className="screen-header flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Engineer Selection</h2>
          <p className="mt-1 max-w-4xl text-sm text-gray-600">
            Choose which <strong>Assigned Engineer</strong> belongs to EUC, System, and Network for the report. The imported BMC <strong>Assigned Group</strong> is used only to suggest engineers; your selections control the final team classification and are remembered for the next daily export.
          </p>
        </div>
        <div className="screen-actions flex flex-wrap justify-end gap-2">
          <button className="btn-secondary" onClick={useSuggestions}><Sparkles className="h-4 w-4" /> Use BMC suggestions</button>
          <button className="btn-secondary" onClick={clearAll}><Trash2 className="h-4 w-4" /> Clear</button>
          <button className="btn-secondary" onClick={exportJson}><Download className="h-4 w-4" /> JSON</button>
          <button className="btn-secondary" onClick={exportCsv}><Download className="h-4 w-4" /> CSV</button>
          <label className="btn-secondary cursor-pointer"><Upload className="h-4 w-4" /> Import<input type="file" className="sr-only" accept=".json,.csv" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importFile(file); e.currentTarget.value = '' }} /></label>
        </div>
      </div>

      <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <strong>{importedEngineers.length} engineer name(s)</strong> were found in the uploaded worksheet. Suggestions use the engineer's dominant EUC/System/Network Assigned Group within the latest 90 days present in the file.
      </div>

      <div className="panel p-4">
        <label className="label" htmlFor="find-engineer">Find engineer</label>
        <input id="find-engineer" className="field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type part of an engineer name…" />
      </div>

      <div className="grid grid-cols-3 gap-4">
        {TEAMS.map((team) => {
          const choices = availableFor(team)
          return (
            <section className="panel overflow-hidden" key={team}>
              <div className="border-b bg-gray-950 px-4 py-3 text-white">
                <div className="flex items-center justify-between"><h3 className="text-base font-bold">{team}</h3><span className="rounded bg-white/15 px-2 py-0.5 text-xs">{config.teams[team].length} selected</span></div>
              </div>
              <div className="space-y-4 p-4">
                <AddEngineer team={team} {...choices} onAdd={(name) => assign(name, team)} />

                <div className="min-h-28 rounded-md border border-gray-200 bg-gray-50 p-2">
                  {config.teams[team].length === 0 ? <div className="p-2 text-xs text-gray-500">No engineer selected.</div> : (
                    <div className="flex flex-wrap gap-2">
                      {config.teams[team].map((name) => (
                        <span key={name} className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white py-1 pl-2.5 pr-1 text-xs font-semibold">
                          {name}<button type="button" aria-label={`Remove ${name}`} className="chip-remove rounded-full p-0.5 hover:bg-gray-100" onClick={() => remove(name, team)}><X className="h-3.5 w-3.5" /></button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-xs text-gray-500">Suggested from BMC: {suggestions[team].length ? suggestions[team].join(', ') : 'none detected'}</div>
              </div>
            </section>
          )
        })}
      </div>

      {duplicates.length > 0 && <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">Validation error: these engineer aliases appear in multiple team lists: {duplicates.join(', ')}</div>}

      <div className="panel overflow-hidden">
        <div className="border-b bg-gray-50 px-4 py-3"><div className="font-bold">Review / Unassigned engineers (out of report scope)</div><div className="text-xs text-gray-500">BMC is shared with teams this report does not cover. Any imported engineer not selected above stays out of every EUC/System/Network total. Blank engineer values are never auto-assigned from their Assigned Group.</div></div>
        {unclassified.length === 0 ? <div className="p-4 text-sm text-green-700">All non-blank imported engineers are assigned to a report team.</div> : (
          <div className="max-h-80 overflow-auto">
            <table className="w-full border-collapse text-sm"><tbody>
              {unclassified.map((entry) => <tr key={entry.name} className="border-b last:border-0">
                <td className="px-4 py-3"><div className="font-semibold">{entry.name}</div><div className="text-xs text-gray-500">{entry.total.toLocaleString()} ticket(s) • {entry.groups}</div></td>
                <td className="px-4 py-2 text-right">{TEAMS.map((team) => <button key={team} className="btn-secondary ml-2 py-1" disabled={entry.name === '(blank)'} onClick={() => assign(entry.name, team)}><UserPlus className="h-3.5 w-3.5" /> {team}</button>)}</td>
              </tr>)}
            </tbody></table>
          </div>
        )}
      </div>

      <details className="panel p-4">
        <summary className="cursor-pointer font-bold">Advanced: edit aliases / spelling variations</summary>
        <p className="mt-2 text-xs text-gray-500">One name or alias per line; a comma is part of the name. Matching ignores case and leading/trailing spaces.</p>
        <div className="mt-4 grid grid-cols-3 gap-4">
          {TEAMS.map((team) => <div key={team}><label className="label" htmlFor={`aliases-${team}`}>{team} aliases</label><ListField id={`aliases-${team}`} className="field h-44 resize-y font-mono text-xs" value={config.teams[team]} onCommit={(value) => setTeam(team, value)} /></div>)}
        </div>
      </details>

      <button className="btn-primary" disabled={duplicates.length > 0} onClick={onContinue}>Save Engineer Selection &amp; Continue</button>
    </div>
  )
}
