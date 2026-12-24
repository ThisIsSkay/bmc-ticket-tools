import { Download, Upload } from 'lucide-react'
import { readConfiguration, teamCount } from '../lib/configImport'
import { loadColumnChoices } from '../lib/storage'
import type { ImportedSettings } from '../lib/configImport'
import type { AppConfig, ColumnMapping, FeedbackValues } from '../types'

function downloadJson(value: unknown, fileName: string) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export function ConfigScreen({
  config,
  columnMapping,
  feedback,
  onImport,
}: {
  config: AppConfig
  columnMapping: ColumnMapping
  feedback: FeedbackValues
  onImport: (settings: ImportedSettings) => void
}) {
  const bundle = { version: 1, exportedAt: new Date().toISOString(), config, columnMapping, columnChoices: loadColumnChoices(), feedback }

  const importConfig = async (file: File) => {
    try {
      const settings = readConfiguration(await file.text(), config)
      if (settings.config && teamCount(config.teams) && !teamCount(settings.config.teams) && !window.confirm(`${file.name} has no engineers. Importing it clears the ${teamCount(config.teams)} selected now. Continue?`)) return
      onImport(settings)
      window.alert(`Imported: ${settings.imported.join(', ')}.${settings.note ? ` ${settings.note}` : ''}`)
    } catch (error) {
      window.alert(`${file.name}: ${error instanceof Error ? error.message : 'the file could not be read, so nothing was changed.'}`)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div><h2 className="text-2xl font-bold">Configuration Export / Import</h2><p className="mt-1 text-sm text-gray-600">Back up engineer selections/aliases, status/category rules, saved column mappings, and feedback values.</p></div>
      <div className="grid grid-cols-2 gap-5">
        <section className="panel p-5">
          <h3 className="font-bold">Export all configuration</h3>
          <p className="mt-1 text-sm text-gray-600">Ticket rows are intentionally excluded.</p>
          <button className="btn-primary mt-4" onClick={() => downloadJson(bundle, 'bmc-ticket-report-config.json')}><Download className="h-4 w-4" /> Export configuration</button>
        </section>
        <section className="panel p-5">
          <h3 className="font-bold">Import configuration</h3>
          <p className="mt-1 text-sm text-gray-600">A full backup, the rules file, or an engineer list. Only the settings in the file are replaced; anything else stays.</p>
          <label className="btn-secondary mt-4 cursor-pointer"><Upload className="h-4 w-4" /> Choose JSON<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) void importConfig(file); e.currentTarget.value = '' }} /></label>
        </section>
      </div>
      <div className="panel p-5">
        <h3 className="mb-3 font-bold">Bundled starter files</h3>
        <div className="flex gap-3 text-sm"><a className="btn-secondary" href={`${import.meta.env.BASE_URL}default-team-mapping.json`} download>Default team mapping JSON</a><a className="btn-secondary" href={`${import.meta.env.BASE_URL}default-rules.json`} download>Default rules JSON</a><a className="btn-secondary" href={`${import.meta.env.BASE_URL}sample-bmc-export.xlsx`} download>Sample BMC workbook</a></div>
      </div>
      <div className="panel overflow-hidden">
        <div className="border-b bg-gray-50 px-4 py-3 font-bold">Current configuration preview</div>
        <pre className="max-h-[48vh] overflow-auto p-4 text-xs">{JSON.stringify(bundle, null, 2)}</pre>
      </div>
    </div>
  )
}
