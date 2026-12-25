import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, Clipboard, Download, FileImage, Printer, RefreshCw, RotateCcw } from 'lucide-react'
import type { FeedbackValues, Filters, TeamMapping, Ticket, ValidationSummary } from '../types'
import { CATEGORIES, REPORT_STATUSES, TEAMS } from '../types'
import { aggregateTickets, closedOnReportDateTickets, outOfScopeByGroup, reportPendingDiagnostics, reportPendingTickets, reportTickets } from '../lib/report'
import { copyReportToClipboard, printReport, saveReportAsJpeg, saveReportAsPng } from '../lib/export'
import { ReportCanvas } from '../components/ReportCanvas'
import { defaultFilters } from '../config/defaults'
import { cellText, localDateKey } from '../lib/clock'

const NEW_DAY = 'A new day has started, so nothing was exported. The report now shows today: check it, then export again.'

export function DashboardScreen({
  tickets,
  filters,
  onFilters,
  feedback,
  onFeedback,
  fileName,
  reading,
  teamMapping,
  now,
  onNow,
}: {
  tickets: Ticket[]
  filters: Filters
  onFilters: (filters: Filters) => void
  feedback: FeedbackValues
  onFeedback: (feedback: FeedbackValues) => void
  validation: ValidationSummary
  fileName: string
  /** The file being read now, or ''. The report still shows the earlier one, so nothing can be exported (B35). */
  reading: string
  teamMapping: TeamMapping
  /** The clock of the page: it decides the report day here and the feedback numbers of that day. */
  now: Date
  onNow: (now: Date) => void
}) {
  const reportRef = useRef<HTMLDivElement | null>(null)
  // Phones: scale the 1800×950 preview to the screen width. Only the wrapper is
  // transformed; the canvas itself (what is exported) keeps its size and styles.
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [fit, setFit] = useState<number | null>(null)
  useEffect(() => {
    const box = scrollRef.current
    if (!box) return
    const update = () => {
      const canvas = reportRef.current
      const narrow = window.matchMedia('(max-width: 760px)').matches
      const width = canvas?.offsetWidth || 1800
      setFit(narrow && box.clientWidth > 0 && box.clientWidth < width ? box.clientWidth / width : null)
    }
    update()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(box)
    window.addEventListener('resize', update)
    return () => { observer?.disconnect(); window.removeEventListener('resize', update) }
  }, [])
  const [generatedAt, setGeneratedAt] = useState(new Date())
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const reportDate = localDateKey(now)

  useEffect(() => {
    if (filters.reportDate !== reportDate) onFilters({ ...filters, reportDate })
  }, [filters, onFilters, reportDate])

  const filtered = useMemo(() => reportTickets(tickets, filters), [tickets, filters])
  const metrics = useMemo(() => aggregateTickets(filtered, reportDate), [filtered, reportDate])
  const outOfScope = useMemo(() => outOfScopeByGroup(filtered), [filtered])
  const pendingSplit = useMemo(() => reportPendingDiagnostics(filtered), [filtered])
  const pendingDiagnosticTotal = useMemo(() => pendingSplit.reduce((sum, row) => sum + row.total, 0), [pendingSplit])
  const pendingTickets = useMemo(() => reportPendingTickets(filtered), [filtered])
  const pendingByTeam = useMemo(() => ({
    EUC: pendingTickets.filter((ticket) => ticket.team === 'EUC'),
    System: pendingTickets.filter((ticket) => ticket.team === 'System'),
    Network: pendingTickets.filter((ticket) => ticket.team === 'Network'),
  }), [pendingTickets])
  const [openPendingTeam, setOpenPendingTeam] = useState<(typeof TEAMS)[number] | null>(null)
  const closedTodayTickets = useMemo(() => closedOnReportDateTickets(filtered, reportDate), [filtered, reportDate])

  useEffect(() => {
    if (openPendingTeam && pendingByTeam[openPendingTeam].length > 0) return
    const firstTeamWithTickets = TEAMS.find((team) => pendingByTeam[team].length > 0) ?? null
    if (firstTeamWithTickets !== openPendingTeam) setOpenPendingTeam(firstTeamWithTickets)
  }, [openPendingTeam, pendingByTeam])

  const run = async (name: string, fn: (node: HTMLElement) => Promise<void>) => {
    if (!reportRef.current) return
    // Just after midnight, or when the computer wakes up, the page may still show the day before.
    if (localDateKey(new Date()) !== reportDate) { onNow(new Date()); setMessage(NEW_DAY); return }
    // B14: the image shows the time it is made, not when the page was opened.
    flushSync(() => { setBusy(name); setMessage(''); setGeneratedAt(new Date()) })
    const exported = version.current
    try { await fn(reportRef.current); setMessage(`${name} completed.${version.current === exported ? '' : ' The report has changed since, so do it again for the new figures.'}`) }
    catch (error) { setMessage(error instanceof Error ? error.message : `${name} failed.`) }
    finally { setBusy('') }
  }

  useEffect(() => { setGeneratedAt(new Date()) }, [tickets]) // a new file: new time
  // The message is about the image made from the report as it was. filters holds the day as well.
  const version = useRef(0)
  useEffect(() => { version.current += 1; setMessage((shown) => (shown === NEW_DAY ? shown : '')) }, [tickets, filters, feedback])

  const resetFilters = () => onFilters({ ...defaultFilters, reportDate })

  return (
    <div className="dashboard-screen">
      <div className="dashboard-header">
        <div>
          <h2 className="dashboard-title">Report Dashboard</h2>
          <p className="dashboard-caption">Fixed 1800×950 report canvas • exports at 2700×1425 for WhatsApp readability.</p>
        </div>
        <div className="dashboard-actions">
          <button className="btn-primary" disabled={Boolean(busy || reading)} onClick={() => void run('JPEG export', (node) => saveReportAsJpeg(node, reportDate))}><FileImage className="h-4 w-4" /> Save as JPEG</button>
          <button className="btn-secondary" disabled={Boolean(busy || reading)} onClick={() => void run('PNG export', (node) => saveReportAsPng(node, reportDate))}><Download className="h-4 w-4" /> Save as PNG</button>
          <button className="btn-secondary" disabled={Boolean(busy || reading)} onClick={() => void run('Clipboard copy', copyReportToClipboard)}><Clipboard className="h-4 w-4" /> Copy image</button>
          <button className="btn-secondary" disabled={Boolean(busy || reading)} onClick={() => void run('Print', printReport)}><Printer className="h-4 w-4" /> Print / PDF</button>
        </div>
      </div>

      <div className="dashboard-filter-bar">
        <div className="filter-control"><label className="label" htmlFor="filter-from">Created from</label><input id="filter-from" className="field" type="date" value={filters.startDate} onChange={(e) => onFilters({ ...filters, startDate: e.target.value })} /></div>
        <div className="filter-control"><label className="label" htmlFor="filter-to">Created to</label><input id="filter-to" className="field" type="date" value={filters.endDate} onChange={(e) => onFilters({ ...filters, endDate: e.target.value })} /></div>
        <div className="filter-control"><label className="label" htmlFor="filter-team">Team</label><select id="filter-team" className="field" value={filters.team} onChange={(e) => onFilters({ ...filters, team: e.target.value as Filters['team'] })}><option>All</option>{[...TEAMS, 'Review / Unassigned'].map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="filter-control"><label className="label" htmlFor="filter-status">Status</label><select id="filter-status" className="field" value={filters.status} onChange={(e) => onFilters({ ...filters, status: e.target.value as Filters['status'] })}><option>All</option>{REPORT_STATUSES.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="filter-control"><label className="label" htmlFor="filter-category">Category</label><select id="filter-category" className="field" value={filters.category} onChange={(e) => onFilters({ ...filters, category: e.target.value as Filters['category'] })}><option>All</option>{CATEGORIES.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="filter-search"><label className="label" htmlFor="filter-search">Search</label><input id="filter-search" className="field" placeholder="Ticket ID, engineer, summary…" value={filters.search} onChange={(e) => onFilters({ ...filters, search: e.target.value })} /></div>
        <div className="filter-actions">
          <button className="btn-ghost" onClick={resetFilters}><RotateCcw className="h-4 w-4" /> Reset</button>
          <button className="btn-secondary" onClick={() => { const next = new Date(); onNow(next); setGeneratedAt(next) }}><RefreshCw className="h-4 w-4" /> Recalculate</button>
        </div>
        <div className="filter-note"><strong>Daily logic:</strong> New = Submit Date today • Closed = Resolved Date today (Cancelled excluded) • On/Offboarding = active onboarding/offboarding only • Pending = every other active/non-terminal ticket, including Assigned, Schedule, In Progress, Waiting User Reply and On Hold. Optional Created-from/to filters narrow the source population but never remove tickets resolved on the report date. Filters are cleared when a new file is loaded, and the feedback numbers start at 0 each day.</div>
      </div>

      <div className="preview-label-row">
        <div className="preview-label">Report preview</div>
        <div className="preview-rule" />
        <div className="feedback-controls">
          {TEAMS.map((team) => (
            <label className="feedback-control" key={team}>{team}<input type="number" value={feedback[team]} onChange={(e) => onFeedback({ ...feedback, [team]: Number(e.target.value) || 0 })} /></label>
          ))}
        </div>
      </div>

      {/* Always there, because a screen reader announces only changes; empty it takes no room. */}
      <div role="status" className="empty:absolute">{(reading || busy || message) && <div className="dashboard-message">{reading ? `Reading ${reading}… You can export when it has loaded.` : busy ? `${busy}…` : message}</div>}</div>

      <div className="report-frame">
        <div className="report-scroll" ref={scrollRef}>
          <div className="report-fit" style={fit ? { height: Math.ceil((reportRef.current?.offsetHeight || 950) * fit) } : undefined}>
          <div className="report-fit-inner" style={fit ? { width: reportRef.current?.offsetWidth || 1800, transform: `scale(${fit})`, transformOrigin: 'top left' } : undefined}>
          <ReportCanvas reportRef={reportRef} metrics={metrics} filters={{ ...filters, reportDate }} feedback={feedback} generatedAt={generatedAt} fileName={fileName} reportDate={reportDate} teamMapping={teamMapping} />
          </div>
          </div>
        </div>
      </div>

      <div className="diagnostic-grid">
        <details className="diagnostic-card">
          <summary className="diagnostic-summary"><ChevronDown className="diagnostic-chevron" size={16} strokeWidth={2.5} /><span>Pending breakdown</span><span className="tag tag-neutral">{pendingDiagnosticTotal.toLocaleString()} tickets</span></summary>
          <div className="diagnostic-body">
            <p className="diagnostic-copy">Splits exactly the tickets behind the report's Pending bars. This summary bucket includes every active/non-terminal ticket that is not Onboarding or Offboarding, including Assigned, Schedule, In Progress, Waiting User Reply and On Hold.</p>
            <table className="diagnostic-table">
              <thead><tr>{['Team', 'Total Pending', 'INC', 'SRV', 'Other'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {pendingSplit.map((row) => (
                  <tr key={row.team}><td className="font-semibold">{row.team}</td><td className="tabular-nums">{row.total}</td><td className="tabular-nums">{row.incident}</td><td className="tabular-nums">{row.serviceRequest}</td><td className="tabular-nums">{row.other}</td></tr>
                ))}
              </tbody>
            </table>
            {pendingSplit.some((row) => row.byGroup.length > 0) && (
              <div className="mt-3 space-y-1 text-xs text-gray-600">
                {pendingSplit.filter((row) => row.byGroup.length > 0).map((row) => <div key={row.team}><strong>{row.team}</strong> by Assigned Group: {row.byGroup.map((g) => `${g.label} (${g.count})`).join(', ')}</div>)}
              </div>
            )}
          </div>
        </details>

        <details className="diagnostic-card">
          <summary className="diagnostic-summary"><ChevronDown className="diagnostic-chevron" size={16} strokeWidth={2.5} /><span>Closed on report date</span><span className="tag tag-neutral">{closedTodayTickets.length.toLocaleString()} tickets</span></summary>
          <div className="diagnostic-body">
            <p className="diagnostic-copy">Lists exactly the tickets counted as Closed in the report: the status is Closed or Resolved, or one you added to the Closed rule, and Resolved Date matches the report date.</p>
            {closedTodayTickets.length === 0 ? (
              <div className="text-sm text-gray-600">No tickets were closed on the report date.</div>
            ) : (
              <div className="max-h-72 overflow-auto">
                <table className="diagnostic-table">
                  <thead><tr>{['Ticket ID', 'Team', 'Engineer', 'Category', 'Status', 'Resolved Date', 'Summary'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>{closedTodayTickets.map((ticket) => (
                    <tr key={`${ticket.id}-${ticket.sourceIndex}`}>
                      <td className="font-semibold">{ticket.id || '(blank)'}</td>
                      <td>{ticket.team}</td>
                      <td>{ticket.assignedTo || '(blank)'}</td>
                      <td>{ticket.category}</td>
                      <td>{ticket.rawStatus || '(blank)'}</td>
                      <td className="whitespace-nowrap">{ticket.closedDate ? cellText(ticket.closedDate) : '—'}</td>
                      <td>{ticket.summary || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        </details>

        <details className="diagnostic-card">
          <summary className="diagnostic-summary"><ChevronDown className="diagnostic-chevron" size={16} strokeWidth={2.5} /><span>Pending tickets</span><span className="tag tag-neutral">{pendingTickets.length.toLocaleString()} tickets</span></summary>
          <div className="diagnostic-body">
            <p className="diagnostic-copy">Lists exactly the active/non-terminal tickets behind the report's Pending total, excluding Onboarding and Offboarding. Open one team at a time to review its tickets.</p>
            {pendingTickets.length === 0 ? (
              <div className="text-sm text-gray-600">No tickets are currently in the report Pending bucket.</div>
            ) : (
              <div className="pending-team-accordion">
                {TEAMS.map((team) => {
                  const teamTickets = pendingByTeam[team]
                  const isOpen = openPendingTeam === team
                  return (
                    <div className={`pending-team-section${isOpen ? ' pending-team-section-open' : ''}`} key={team}>
                      <button
                        type="button"
                        className="pending-team-toggle"
                        aria-expanded={isOpen}
                        disabled={teamTickets.length === 0}
                        onClick={() => setOpenPendingTeam(team)}
                      >
                        <ChevronDown className={`pending-team-chevron${isOpen ? ' pending-team-chevron-open' : ''}`} size={15} strokeWidth={2.5} />
                        <span>{team}</span>
                        <span className="tag tag-neutral">{teamTickets.length.toLocaleString()} tickets</span>
                      </button>
                      {isOpen && teamTickets.length > 0 && (
                        <div className="diagnostic-ticket-scroll">
                          <table className="diagnostic-table diagnostic-ticket-table">
                            <thead><tr>{['Ticket ID', 'Engineer', 'Category', 'Status', 'Assigned Group', 'Summary'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                            <tbody>{teamTickets.map((ticket) => (
                              <tr key={`${ticket.id}-${ticket.sourceIndex}`}>
                                <td className="font-semibold">{ticket.id || '(blank)'}</td>
                                <td>{ticket.assignedTo || '(blank)'}</td>
                                <td>{ticket.category}</td>
                                <td>{ticket.rawStatus || ticket.reportStatus}</td>
                                <td>{ticket.supportGroup || '(blank)'}</td>
                                <td>{ticket.summary || '—'}</td>
                              </tr>
                            ))}</tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </details>

        <details className="diagnostic-card">
          <summary className="diagnostic-summary"><ChevronDown className="diagnostic-chevron" size={16} strokeWidth={2.5} /><span>Out of scope by Assigned Group</span><span className="tag tag-neutral">{outOfScope.total.toLocaleString()} tickets</span></summary>
          <div className="diagnostic-body">
            <p className="diagnostic-copy">BMC is shared with teams outside this report. These tickets are excluded from EUC/System/Network metrics because their Assigned Engineer is not selected on the Engineer Selection screen.</p>
            {outOfScope.rows.length === 0 ? (
              <div className="text-sm font-semibold" style={{ color: 'var(--sage-700)' }}>Every imported ticket belongs to a selected engineer.</div>
            ) : (
              <div className="max-h-56 overflow-auto">
                <table className="diagnostic-table"><thead><tr><th>Assigned Group</th><th>Ticket count</th></tr></thead><tbody>{outOfScope.rows.map((row) => <tr key={row.label}><td>{row.label}</td><td className="tabular-nums">{row.count.toLocaleString()}</td></tr>)}</tbody></table>
              </div>
            )}
          </div>
        </details>
      </div>
    </div>
  )
}
