import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fileSignature } from './lib/fileSignature'
import { AlertTriangle, BarChart3, ChevronDown, FileSearch, FileUp, Moon, Settings2, SlidersHorizontal, Sun, Table2, Users } from 'lucide-react'
import { UploadScreen } from './screens/UploadScreen'
import { ColumnMappingScreen } from './screens/ColumnMappingScreen'
import { TeamMappingScreen } from './screens/TeamMappingScreen'
import { RulesScreen } from './screens/RulesScreen'
import { DashboardScreen } from './screens/DashboardScreen'
import { DetailScreen } from './screens/DetailScreen'
import { ConfigScreen } from './screens/ConfigScreen'
import { autoDetectColumns, parseWorkbookFile, readWorksheet, recommendWorksheet, sheetNotice } from './lib/import'
import { buildValidation, engineersWithoutTickets, hasActivityOn, unreadableDates } from './lib/report'
import { dateReading, normalizeRows, validateTeamMapping } from './lib/normalize'
import { columnLabels, defaultColumnMapping, defaultFilters, requiredColumnKeys } from './config/defaults'
import { hasSavedWorkflowSetup, loadColumnChoices, loadColumnMapping, loadConfig, loadFeedback, loadTheme, onSettingsChanged, rememberColumn, saveColumnChoices, saveColumnMapping, saveConfig, saveConfirmedMapping, saveFeedback, saveTheme, settingsUnsaved } from './lib/storage'
import { formatDateKey, formatLocalDate, formatLocalTime, localDateKey } from './lib/clock'
import type { AppConfig, ColumnKey, ColumnMapping, FeedbackValues, Filters, ParsedWorkbook, RawRow } from './types'
import type { AppTheme } from './lib/storage'
import { teamCount } from './lib/configImport'
import type { ImportedSettings } from './lib/configImport'

type Screen = 'upload' | 'columns' | 'teams' | 'rules' | 'dashboard' | 'details' | 'config'

type NavItem = { id: Screen; label: string; icon: typeof FileUp; needsData?: boolean }

const navGroups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Import',
    items: [
      { id: 'upload', label: 'Upload Data', icon: FileUp },
      { id: 'columns', label: 'Column Mapping', icon: SlidersHorizontal, needsData: true },
      { id: 'teams', label: 'Engineer Selection', icon: Users, needsData: true },
      { id: 'rules', label: 'Rules', icon: Settings2 },
    ],
  },
  {
    label: 'Report',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: BarChart3, needsData: true },
      { id: 'details', label: 'Ticket Data', icon: Table2, needsData: true },
    ],
  },
  {
    label: 'Settings',
    items: [
      { id: 'config', label: 'Configuration', icon: FileSearch },
    ],
  },
]

const screenName = (id: Screen) => navGroups.flatMap((group) => group.items).find((item) => item.id === id)?.label ?? ''

const NOBODY_SELECTED = 'Every ticket figure is 0, because no engineer is selected.'

// Optional props let the unified app own the theme for every section.
// The standalone page renders <App /> with no props and behaves exactly as before.
export interface AppProps {
  theme?: AppTheme
  onThemeChange?: (theme: AppTheme) => void
  /** Unified app only: told whether a workbook is loaded, for the "Leave this page?" warning. */
  onDataChange?: (hasData: boolean) => void
  /** Unified app only: a BMC export chosen once in the tool bar for every section (owner, 2026-12-15). */
  sharedFile?: { file: File; id: number } | null
  /** Unified app only: the loaded file and whether it worked, for the tool bar's per-tab status. */
  onFileStatus?: (status: { name: string; ok: boolean; detail: string; sig?: string; rows?: number }) => void
}

export default function App({ theme: controlledTheme, onThemeChange, onDataChange, sharedFile, onFileStatus }: AppProps = {}) {
  const [screen, setScreen] = useState<Screen>('upload')
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null)
  const [selectedSheet, setSelectedSheet] = useState('')
  const [sheetNote, setSheetNote] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<RawRow[]>([])
  useEffect(() => { onDataChange?.(rows.length > 0) }, [rows.length, onDataChange])
  const [fileName, setFileName] = useState('')
  // B10 (2026-12-23): the last file, or sheet of the file in use, when it could not be read.
  const [failed, setFailed] = useState<{ name: string; reason: string; sheet?: boolean } | null>(null)
  // B35: the file being read now. Until it is loaded the report on screen is the earlier one.
  const [reading, setReading] = useState('')
  // Counts every import attempt, so the unified app hears back even when the same file is loaded again.
  const [importCount, setImportCount] = useState(0)
  // CX-6 (2026-12-15): only the newest file chosen may load; a slower, older read is dropped.
  const importSeq = useRef(0)
  // CX-5/CX-15: fingerprint of the loaded file, so the unified app can tell two same-named exports apart.
  const [fileSig, setFileSig] = useState('')
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>(() => loadColumnMapping())
  const [config, setConfig] = useState<AppConfig>(() => loadConfig())
  const [feedback, setFeedback] = useState<FeedbackValues>(() => loadFeedback())
  const [filters, setFilters] = useState<Filters>(() => ({ ...defaultFilters, reportDate: localDateKey() }))
  const [demoLoaded, setDemoLoaded] = useState(false)
  const [now, setNow] = useState(new Date())
  const [validationOpen, setValidationOpen] = useState(false)
  const [ownTheme, setOwnTheme] = useState<AppTheme>(() => loadTheme())
  const theme = controlledTheme ?? ownTheme
  const setTheme = (next: AppTheme | ((value: AppTheme) => AppTheme)) => {
    const value = typeof next === 'function' ? next(theme) : next
    if (onThemeChange) onThemeChange(value)
    else { setOwnTheme(value); saveTheme(value) }
  }

  const tickets = useMemo(() => normalizeRows(rows, columnMapping, config), [rows, columnMapping, config])
  const validation = useMemo(() => buildValidation(tickets), [tickets])
  const teamMappingErrors = useMemo(() => validateTeamMapping(config.teams), [config.teams])
  const hasData = rows.length > 0
  const mapped = requiredColumnKeys.every((key) => Boolean(columnMapping[key]))
  // While a required column is missing or an engineer is in two teams there is no report, whatever asks for it: a
  // button, another window or an imported file. Decided while drawing, so that a wrong one never shows for a moment.
  const blockedBy: Screen | null = !hasData ? null : !mapped ? 'columns' : teamMappingErrors.length > 0 ? 'teams' : null
  if (blockedBy && (screen === 'dashboard' || screen === 'details')) setScreen(blockedBy)
  // The same words above the report, on Upload Data and in the tool bar.
  const failure = failed ? `Could not read ${failed.name}: ${failed.reason.replace(/[.\s]*$/, '.')}${hasData ? ` This report still uses ${failed.sheet ? `the sheet “${selectedSheet}”` : fileName}.` : ''}` : ''

  // Every screen and every new file starts at the top, where the heading and the notices are. Another sheet of the same file does not.
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [screen, parsed])
  useEffect(() => { saveConfig(config) }, [config])
  // The status strip covers what scrolls under it, and its height changes with the width and the review list (index.css).
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(() => document.documentElement.style.setProperty('--status-strip-h', `${strip.current?.offsetHeight ?? 0}px`))
    if (strip.current) observer.observe(strip.current)
    return () => observer.disconnect()
  }, [])
  // Phones: the sidebar is a swipeable row of tabs; keep the current one in view.
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.sidebar-nav')
    const active = nav?.querySelector<HTMLElement>('.nav-item-active')
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return
    const offset = active.getBoundingClientRect().left - nav.getBoundingClientRect().left
    nav.scrollLeft += offset - (nav.clientWidth - active.offsetWidth) / 2
  }, [screen])
  const today = localDateKey(now)
  // Saved with the day on screen, not with that of the clock: in the first second after midnight they are still yesterday's.
  useEffect(() => { saveFeedback(feedback, today) }, [feedback])
  // B14: feedback numbers start at 0 each day, also when the page stays open overnight.
  useEffect(() => { setFeedback(loadFeedback(today)) }, [today])
  // B24: another window changed the rules, engineers or feedback; use them here too.
  // The day comes with the numbers: a window in the background may not have noticed midnight yet, and would save them as yesterday's.
  useEffect(() => onSettingsChanged((changed) => {
    if (changed === 'config') { setConfig(loadConfig()); return }
    const at = new Date()
    setNow(at); setFeedback(loadFeedback(localDateKey(at)))
  }), [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [theme])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const importWorksheet = (next: ParsedWorkbook, sheet: string, preferSavedSetup: boolean) => {
    const imported = readWorksheet(next, sheet)
    if (imported.rows.length === 0) throw new Error('The selected worksheet contains no data rows.')
    const detected = autoDetectColumns(imported.headers, loadColumnChoices())
    setParsed(next)
    setSelectedSheet(sheet)
    setSheetNote(sheetNotice(next, sheet))
    setFileName(next.fileName)
    setHeaders(imported.headers)
    setRows(imported.rows)
    setColumnMapping(detected)
    setFilters({ ...defaultFilters, reportDate: localDateKey() }) // B14: old filters do not carry over
    setNow(new Date())
    setFailed(null)
    setScreen(preferSavedSetup && hasSavedWorkflowSetup() ? 'dashboard' : 'columns')
    setImportCount((n) => n + 1)
  }

  const openFile = async (file: File) => {
    const seq = ++importSeq.current
    setReading(file.name)
    try {
      const [next, sig] = await Promise.all([parseWorkbookFile(file), fileSignature(file)])
      if (seq !== importSeq.current) return
      const sheet = recommendWorksheet(next)
      importWorksheet(next, sheet, true)
      setFileSig(sig)
    } catch (err) {
      if (seq !== importSeq.current) return
      const reason = err instanceof Error ? err.message : 'The file could not be imported.'
      setParsed(null)
      setFailed({ name: file.name, reason })
      setScreen('upload')
      setImportCount((n) => n + 1)
    } finally {
      if (seq === importSeq.current) setReading('')
    }
  }

  // Unified app shared upload: open the file chosen in the tool bar, exactly like this page's own upload.
  useEffect(() => {
    if (sharedFile) void openFile(sharedFile.file)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedFile?.id])
  useEffect(() => {
    // Nothing while a file is read: the bar waits for that file, and the one in use here is still the earlier one.
    if (!onFileStatus || reading || (!fileName && !failure)) return
    // CX-9: a file is only "loaded" for the report once the report can be made.
    onFileStatus({
      name: fileName,
      sig: fileSig,
      rows: rows.length,
      ok: rows.length > 0 && !failure && !blockedBy,
      detail: failure || `${fileName} · ${!blockedBy ? `${rows.length.toLocaleString()} rows` : blockedBy === 'columns' ? 'choose the required columns in Column Mapping' : 'put each engineer in one team in Engineer Selection'}`,
    })
  }, [fileName, rows.length, failure, importCount, blockedBy, fileSig, reading, onFileStatus])

  /** Where Continue on Upload Data leads. Its label names the same screen. */
  const afterUpload = (): Screen => blockedBy ?? (hasSavedWorkflowSetup() ? 'dashboard' : 'columns')

  /** A sheet picked in the list is loaded at once. The screen stays, because the person may want to try another. */
  const selectWorksheet = (sheet: string) => {
    if (!parsed) return
    try {
      importWorksheet(parsed, sheet, true)
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'The worksheet could not be read.'
      setFailed({ name: `the sheet “${sheet}” in ${parsed.fileName}`, reason, sheet: true })
    }
    setScreen('upload')
  }

  const loadSample = async (directToDashboard = false) => {
    const seq = ++importSeq.current
    setReading('sample-bmc-export.xlsx')
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}sample-bmc-export.xlsx`)
      if (!response.ok) throw new Error('Bundled sample workbook could not be loaded.')
      const blob = await response.blob()
      const file = new File([blob], 'sample-bmc-export.xlsx', { type: blob.type })
      const next = await parseWorkbookFile(file)
      if (seq !== importSeq.current) return
      setFileSig('')
      const sheet = next.sheetNames.includes('Tickets') ? 'Tickets' : recommendWorksheet(next)
      const imported = readWorksheet(next, sheet)
      const detected = autoDetectColumns(imported.headers, defaultColumnMapping)
      setParsed(next); setSelectedSheet(sheet); setSheetNote(sheetNotice(next, sheet)); setFileName(next.fileName); setHeaders(imported.headers); setRows(imported.rows); setColumnMapping(detected)
      setFilters({ ...defaultFilters, reportDate: localDateKey() }); setFailed(null)
      if (directToDashboard) setScreen('dashboard')
      else setScreen('columns')
    } catch (err) {
      if (seq !== importSeq.current) return // B32: a file chosen meanwhile stays
      setFailed({ name: 'sample-bmc-export.xlsx', reason: err instanceof Error ? err.message : 'The sample could not be loaded.' })
      setScreen('upload')
    } finally {
      if (seq === importSeq.current) setReading('')
    }
  }

  useEffect(() => {
    if (!demoLoaded && new URLSearchParams(window.location.search).get('demo') === '1') {
      setDemoLoaded(true)
      void loadSample(true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoLoaded])

  // Remembered at once: a person can leave the screen by the menu as well as by its button.
  const pickColumn = (key: ColumnKey, name: string) => {
    const next = { ...columnMapping, [key]: name }
    setColumnMapping(next)
    rememberColumn(key, next, autoDetectColumns(headers)[key])
  }

  const saveMappingAndContinue = () => {
    saveConfirmedMapping(columnMapping, headers)
    setScreen('teams')
  }

  const importSettings = (settings: ImportedSettings) => {
    if (settings.config) setConfig(settings.config)
    if (settings.columnMapping && settings.columnChoices) {
      // The choices of the backup replace the present ones: importing it brings back what it was made with.
      saveColumnMapping(settings.columnMapping)
      saveColumnChoices(settings.columnChoices)
      // The columns of the loaded file stay; only choices that exist in it apply (B11).
      setColumnMapping(headers.length ? autoDetectColumns(headers, settings.columnChoices) : settings.columnMapping)
    }
    if (settings.feedback) setFeedback({ ...feedback, ...settings.feedback })
  }

  // Looked at again every second, with the clock. Shown on every screen, because a change can be made on any of them.
  const notSaved = settingsUnsaved() ? 'Your browser could not save the last change, because its storage is full or blocked. It counts only until this page is closed. To keep your settings, export them in Configuration.' : ''
  // Shown above the report wherever it can be read or exported. Without a report they say why, on the screen shown instead.
  const reportNotices = useMemo(() => {
    if (!hasData) return []
    if (blockedBy === 'columns') return [`The report needs a column for: ${requiredColumnKeys.filter((key) => !columnMapping[key]).map((key) => columnLabels[key]).join(', ')}. Choose it below.`]
    if (blockedBy === 'teams') return [`The report needs each engineer in one team. In more than one: ${teamMappingErrors.join(', ')}. Remove the name where it does not belong.`]
    const absent = engineersWithoutTickets(tickets, config.teams)
    const { unproven } = dateReading(rows, columnMapping)
    const { created, closed } = unreadableDates(tickets)
    return [
      failure,
      teamCount(config.teams) ? '' : NOBODY_SELECTED,
      sheetNote,
      hasActivityOn(tickets, today) ? '' : `${fileName} has no ticket submitted or resolved today (${formatDateKey(today)}). The report always covers today, so check that this is today's export.`,
      unproven ? `Dates such as ${unproven} can be read two ways. This file does not prove which, so the day was read first.` : '',
      closed ? `${closed.toLocaleString()} completed ${closed === 1 ? 'ticket has no readable Resolved Date, so it is' : 'tickets have no readable Resolved Date, so they are'} not in any Closed figure.` : '',
      created ? `${created.toLocaleString()} ${created === 1 ? 'ticket has no readable Submit Date, so it is' : 'tickets have no readable Submit Date, so they are'} not in any New figure.` : '',
      absent.length ? `No tickets in this file for: ${absent.slice(0, 10).join(', ')}${absent.length > 10 ? ` and ${absent.length - 10} more` : ''}. If a name changed in BMC, update it in Engineer Selection.` : '',
    ].filter(Boolean)
  }, [hasData, blockedBy, rows, columnMapping, tickets, config.teams, teamMappingErrors, failure, fileName, sheetNote, today])
  const notices = [notSaved, ...reportNotices].filter(Boolean)
  const noticesHere = screen === 'dashboard' || screen === 'details' || screen === blockedBy ? notices : notSaved ? [notSaved] : []
  const allColumnsMapped = hasData && Object.values(columnMapping).every((value) => Boolean(value))
  const teamNeedsAttention = hasData && (teamMappingErrors.length > 0 || validation.unclassifiedAssignees.length > 0)
  const rulesNeedAttention = hasData && (validation.unknownStatusCount > 0 || validation.unknownCategoryCount > 0)
  const warningCount = validation.duplicateTicketIds.length + validation.blankAssigneeCount + validation.invalidDateCount + validation.unknownStatusCount + validation.unknownCategoryCount + validation.unclassifiedAssignees.length + validation.unknownPrefixes.length + notices.length
  // Green only when there was a report to check.
  const missing = !hasData ? 'No file loaded' : blockedBy === 'columns' ? 'Required column missing' : blockedBy ? 'Engineer in two teams' : ''
  const outOfScopeTickets = tickets.filter((ticket) => ticket.team === 'Review / Unassigned').length

  const importDotClass = (id: Screen) => {
    if (id === 'upload') return hasData ? 'nav-dot-done' : 'nav-dot-attn'
    if (id === 'columns') return allColumnsMapped ? 'nav-dot-done' : hasData ? 'nav-dot-attn' : ''
    if (id === 'teams') return teamNeedsAttention ? 'nav-dot-attn' : hasData ? 'nav-dot-done' : ''
    if (id === 'rules') return rulesNeedAttention ? 'nav-dot-attn' : hasData ? 'nav-dot-done' : ''
    return ''
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">B</div>
          <div className="min-w-0">
            <div className="brand-title">Ticket Report</div>
            <div className="brand-subtitle">BMC Daily Generator</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              <div className="nav-list">
                {group.items.map(({ id, label, icon: Icon, needsData }) => {
                  const disabled = Boolean((needsData && !hasData) || ((id === 'dashboard' || id === 'details') && blockedBy))
                  const itemClass = ['nav-item', screen === id ? 'nav-item-active' : '', disabled ? 'nav-item-disabled' : ''].filter(Boolean).join(' ')
                  return (
                    <button key={id} disabled={disabled} onClick={() => setScreen(id)} className={itemClass}>
                      <Icon size={17} strokeWidth={2.75} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                      {group.label === 'Import' && <span className={`nav-dot ${importDotClass(id)}`} aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-status-card">
          <div className="sidebar-status-title">Import status</div>
          <div className="sidebar-status-row"><span>Rows processed</span><strong>{tickets.length.toLocaleString()}</strong></div>
          <div className="sidebar-status-row"><span>Engineers in scope</span><strong>{teamCount(config.teams).toLocaleString()}</strong></div>
          <div className="sidebar-status-row"><span>Out of scope</span><strong>{outOfScopeTickets.toLocaleString()}</strong></div>
          <div className="sidebar-status-note">Ticket data is processed locally in your browser.</div>
        </div>
      </aside>

      <div className="app-main-column">
        <div className="status-strip" ref={strip}>
          <div className="status-group status-group-primary">
            <div className="status-label">Report date</div>
            <div className="status-value">{formatLocalDate(now)} • {formatLocalTime(now)}</div>
          </div>
          <div className="status-group status-source">
            <div className="status-label">Source</div>
            <div className="status-value truncate" title={fileName || 'No BMC file loaded'}>{fileName || 'No BMC file loaded'}</div>
          </div>
          <div className="status-group">
            <div className="status-label">Rows</div>
            <div className="status-value">{hasData ? rows.length.toLocaleString() : '—'}</div>
          </div>
          <div className="status-actions">
            {!onThemeChange && <button className="theme-toggle" type="button" onClick={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              {theme === 'dark' ? <Sun size={16} strokeWidth={2.3} /> : <Moon size={16} strokeWidth={2.3} />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>}
            <button className={missing || warningCount ? 'review-pill' : 'review-pill review-pill-ok'} type="button" onClick={() => setValidationOpen((open) => !open)} aria-expanded={validationOpen}>
              <span className="review-pill-dot" aria-hidden="true" />
              {missing || (warningCount ? `${warningCount} items to review` : 'Validation clear')}
              <ChevronDown size={15} strokeWidth={2.4} className={validationOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>
            <button className="btn-secondary" disabled={!hasData || Boolean(blockedBy)} onClick={() => setScreen('dashboard')}>Dashboard</button>
          </div>
          {validationOpen && (
            <div className="validation-panel">
              <div><span>Duplicate IDs</span><strong>{validation.duplicateTicketIds.length}</strong></div>
              <div><span>Blank engineer rows</span><strong>{validation.blankAssigneeCount}</strong></div>
              <div><span>Invalid dates</span><strong>{validation.invalidDateCount}</strong></div>
              <div><span>Unknown statuses</span><strong>{validation.unknownStatusCount}</strong></div>
              <div><span>Uncategorized service requests</span><strong>{validation.unknownCategoryCount}</strong></div>
              <div><span>Engineer values outside teams</span><strong>{validation.unclassifiedAssignees.length}</strong></div>
              <div><span>Unknown ID prefixes</span><strong>{validation.unknownPrefixes.length}</strong></div>
              <div><span>Notices above the report</span><strong>{notices.length}</strong></div>
            </div>
          )}
        </div>

        <main className="app-content">
          <div className="mb-4 space-y-2 empty:mb-0" role="status">
            {noticesHere.map((text) => <div key={text} className="report-notice flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{text}{text === NOBODY_SELECTED && <> <button type="button" className="font-semibold underline" onClick={() => setScreen('teams')}>Choose them in Engineer Selection</button></>}</span></div>)}
          </div>
          {screen === 'upload' && <UploadScreen parsed={parsed} selectedSheet={selectedSheet} reading={reading} error={reading ? '' : failure} onFile={(file) => void openFile(file)} onSheet={selectWorksheet} next={screenName(afterUpload())} onContinue={() => setScreen(afterUpload())} onSample={() => void loadSample(false)} />}
          {screen === 'columns' && <ColumnMappingScreen headers={headers} rows={rows} mapping={columnMapping} onChange={pickColumn} onContinue={saveMappingAndContinue} />}
          {screen === 'teams' && <TeamMappingScreen config={config} tickets={tickets} onConfig={setConfig} onContinue={() => setScreen('rules')} />}
          {screen === 'rules' && <RulesScreen config={config} onConfig={setConfig} onContinue={() => setScreen(hasData ? 'dashboard' : 'upload')} />}
          {screen === 'dashboard' && <DashboardScreen tickets={tickets} filters={filters} onFilters={setFilters} feedback={feedback} onFeedback={setFeedback} validation={validation} fileName={fileName} reading={reading} teamMapping={config.teams} now={now} onNow={setNow} />}
          {screen === 'details' && <DetailScreen tickets={tickets} filters={filters} rawHeaders={headers} />}
          {screen === 'config' && <ConfigScreen config={config} columnMapping={columnMapping} feedback={feedback} onImport={importSettings} />}
        </main>
      </div>
    </div>
  )
}
