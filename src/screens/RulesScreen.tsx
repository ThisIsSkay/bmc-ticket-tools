import { AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react'
import { ListField } from '../components/ListField'
import { defaultConfig } from '../config/defaults'
import { wordsWithoutEffect } from '../lib/normalize'
import type { AppConfig, ReportStatus, TicketCategory } from '../types'

const statusOrder: Exclude<ReportStatus, 'Other'>[] = ['New', 'Pending', 'Closed', 'Work in Progress', 'Waiting User Reply', 'On Hold', 'Cancelled']
const categoryOrder: Exclude<TicketCategory, 'Other'>[] = ['Onboarding', 'Offboarding', 'Schedule', 'Incident']

export function RulesScreen({ config, onConfig, onContinue }: { config: AppConfig; onConfig: (config: AppConfig) => void; onContinue: () => void }) {
  const reset = () => {
    if (window.confirm('Reset all status and category rules to the defaults? Your engineers stay as they are.')) onConfig({ ...config, statuses: defaultConfig.statuses, categories: defaultConfig.categories })
  }
  const warnings = wordsWithoutEffect(config)
  return (
    <div className="space-y-6">
      <div><h2 className="text-2xl font-bold">Status and Category Rules</h2><p className="mt-1 text-sm text-gray-600">A status must match in full; capitals and extra spaces do not matter. A category keyword matches whole words in the description, so “schedule” is not found in “schedules”.</p></div>

      <section>
        <h3 className="mb-3 text-lg font-bold">Status normalization</h3>
        <div className="grid grid-cols-3 gap-4">
          {statusOrder.map((status) => <div className="panel p-4" key={status}><label className="label" htmlFor={`rule-${status}`}>{status}</label><ListField commas id={`rule-${status}`} className="field h-28 font-mono text-xs" value={config.statuses[status]} onCommit={(value) => onConfig({ ...config, statuses: { ...config.statuses, [status]: value } })} /></div>)}
        </div>
        <div className="mt-2 text-xs text-gray-600">One status per line, or separated by commas. Any source status not listed above becomes <strong>Other</strong> and counts as Pending. <strong>Closed</strong> and <strong>Resolved</strong> always count as Closed, and <strong>Cancelled</strong> or <strong>Canceled</strong> always as Cancelled, whatever the boxes say.</div>
      </section>

      <section>
        <h3 className="mb-3 text-lg font-bold">Ticket category keywords</h3>
        <div className="grid grid-cols-2 gap-4">
          {categoryOrder.map((category) => <div className="panel p-4" key={category}><label className="label" htmlFor={`rule-${category}`}>{category}</label><ListField commas id={`rule-${category}`} className="field h-28 font-mono text-xs" value={config.categories[category]} onCommit={(value) => onConfig({ ...config, categories: { ...config.categories, [category]: value } })} /></div>)}
        </div>
        <div className="mt-2 text-xs text-gray-600">The Ticket ID decides first: <strong>INC</strong> is always Incident, <strong>FSC</strong> is always Schedule, and <strong>EVT</strong> or an unknown prefix is Other. Only service requests (<strong>SRV</strong>) use these keywords: Onboarding first, then Offboarding, then Schedule, otherwise Other. A service request whose type is Forward Schedule or Preventive Maintenance is Schedule. The Incident box is not used.</div>
      </section>

      {warnings.length > 0 ? (
        <div className="rule-warning flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {warnings.join(' ')} Remove a word where it has no effect.</div>
      ) : (
        <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-800"><CheckCircle2 className="h-4 w-4" /> Every word counts in its own box.</div>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={onContinue}>Save Rules &amp; Open Dashboard</button>
        <button className="btn-secondary" onClick={reset}><RotateCcw className="h-4 w-4" /> Reset rules to defaults</button>
      </div>
    </div>
  )
}
