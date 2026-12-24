import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { FileImage, FileSpreadsheet, Mail, Moon, Sun, Users } from 'lucide-react'
import { loadTheme, saveTheme } from '../lib/theme'
import type { AppTheme } from '../lib/theme'
import { frameHasPage, guardFileDrops, themeFrame } from './frameTheme'
import { SectionBoundary, SectionProblem } from './SectionBoundary'
import { TOOLS, toolFromHash } from './tools'
import { fileSignature } from '../lib/fileSignature'
import type { ToolId } from './tools'

// The live WhatsApp report app, unchanged, loaded only when its section opens. Chromium (seen in 153) remembers that a
// program file did not arrive and refuses the same address without asking again, so a new attempt adds a number to it.
const loadWhatsApp = (attempt = 0) => lazy(() => import('../App').catch((error: Error) => {
  const file = attempt > 0 && /https?:\S+\.js/.exec(error.message)?.[0]
  if (!file) throw error
  return import(/* @vite-ignore */ `${file}?attempt=${attempt}`).then((parts: Record<string, { default?: unknown }>) => {
    // Inside a built file the parts have short names; the app is the one with a component as its default.
    const app = [parts, ...Object.values(parts)].find((part) => typeof part?.default === 'function')
    if (!app) throw error
    return app as typeof import('../App')
  })
}))

const ICONS: Record<ToolId, typeof FileImage> = { whatsapp: FileImage, email: Mail, survey: Users }

export function UnifiedApp() {
  const [tool, setTool] = useState<ToolId>(() => toolFromHash(window.location.hash))
  // Sections stay mounted after their first visit, so switching never loses an
  // uploaded file, a selection or an unsaved review.
  const [visited, setVisited] = useState<ToolId[]>(() => [toolFromHash(window.location.hash)])
  const [theme, setTheme] = useState<AppTheme>(() => loadTheme())
  const chooseTheme = (next: AppTheme) => { setTheme(next); saveTheme(next) }
  const frames = useRef<Partial<Record<ToolId, HTMLIFrameElement | null>>>({})
  const [themed, setThemed] = useState<Partial<Record<ToolId, boolean>>>({})
  // B28: why a section did not load, shown in the section, on its badge and in the file bar.
  const [problems, setProblems] = useState<Partial<Record<ToolId, string>>>({})
  const setProblem = useCallback((id: ToolId, text = '') => setProblems((state) => ((state[id] ?? '') === text ? state : { ...state, [id]: text })), [])
  const [attempts, setAttempts] = useState<Partial<Record<ToolId, number>>>({})
  const [WhatsAppReport, setWhatsAppReport] = useState(() => loadWhatsApp())

  useEffect(() => { guardFileDrops(window) }, [])

  // ---- One BMC export for every section (owner, 2026-12-15) ----
  // The file chosen here is handed to each section's own import, exactly as if it had
  // been chosen there: WhatsApp through a prop, Email and Survey through
  // window.bmcLoadTicketFile in their frames. Each section reports back what it loaded.
  // The file stays in this tab's memory only; each section's own upload still works.
  const [shared, setShared] = useState<SharedFile | null>(null)
  const sharedRef = useRef<SharedFile | null>(null)
  sharedRef.current = shared
  const [status, setStatus] = useState<Partial<Record<ToolId, FileStatus>>>({})
  // Which shared file each page in a frame has had, keyed by its document: a reloaded
  // page is a new document and starts empty; the same page never gets the file twice.
  const delivered = useRef(new WeakMap<Document, number>())
  const loaded = useRef<Partial<Record<ToolId, boolean>>>({})
  const sharedInput = useRef<HTMLInputElement | null>(null)
  const uploads = useRef(0)
  const deliver = useCallback((id: ToolId, file: SharedFile | null) => {
    if (!file || !loaded.current[id]) return
    try {
      const frame = frames.current[id]
      const doc = frame?.contentDocument
      const load = loaderOf(frame)
      if (!doc || !load || delivered.current.get(doc) === file.id) return
      delivered.current.set(doc, file.id)
      void load(file.file)
    } catch { /* frame not ready or not same-origin */ }
  }, [])
  const chooseShared = (file: File | undefined) => {
    if (!file) return
    const next: SharedFile = { file, id: uploads.current += 1, at: new Date() }
    setShared(next)
    // CX-15: the content fingerprint arrives a moment later; until then names are compared.
    void fileSignature(file).then((sig) => setShared((current) => (current && current.id === next.id ? { ...current, sig } : current)))
    setStatus({})
    // Open every section now so each one reads the file in the background.
    setVisited(TOOLS.map((item) => item.id))
    for (const item of TOOLS) if (item.frameSrc) deliver(item.id, next)
  }
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const from = TOOLS.find((item) => item.frameSrc && frames.current[item.id]?.contentWindow === event.source)
      if (!from) return
      // A section's page announces it is ready: hand it the shared file if it has not had it.
      if (event.data?.type === 'bmc-ready') { loaded.current[from.id] = true; setProblem(from.id); deliver(from.id, sharedRef.current); return }
      if (event.data?.type !== 'bmc-ticket-file') return
      const { name, ok, detail, sig, rows } = event.data as FileStatus
      setStatus((state) => ({ ...state, [from.id]: { name: String(name || ''), ok: Boolean(ok), detail: String(detail || ''), sig: typeof sig === 'string' ? sig : undefined, rows: typeof rows === 'number' ? rows : undefined } }))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [deliver, setProblem])
  const onWhatsAppStatus = useCallback((value: FileStatus) => setStatus((state) => ({ ...state, whatsapp: value })), [])

  // Owner, 2026-12-15: ask "Leave this page?" before a reload or close would throw away
  // files loaded in any section. Nothing loaded: no question. Switching tabs never asks.
  const whatsappHasData = useRef(false)
  const onWhatsAppData = useCallback((hasData: boolean) => { whatsappHasData.current = hasData; loaded.current.whatsapp = true; setProblem('whatsapp') }, [setProblem])
  const onWhatsAppError = useCallback(() => setProblem('whatsapp', loaded.current.whatsapp ? 'WhatsApp Report stopped working' : 'WhatsApp Report could not be loaded'), [setProblem])
  useEffect(() => {
    const hasLoadedData = () => whatsappHasData.current || TOOLS.some((item) => {
      try { return Boolean((frames.current[item.id]?.contentWindow as (Window & { bmcHasData?: () => boolean }) | null | undefined)?.bmcHasData?.()) } catch { return false }
    })
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasLoadedData()) return
      event.preventDefault()
      event.returnValue = '' // older browsers need this to show the question
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  useEffect(() => {
    const onHash = () => setTool(toolFromHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    setVisited((list) => (list.includes(tool) ? list : [...list, tool]))
    const current = TOOLS.find((item) => item.id === tool)
    document.title = `${current?.label ?? 'Tools'} · BMC Ticket Tools`
    // Lets unified.css lift the WhatsApp page's desktop minimum width for the framed sections.
    document.documentElement.dataset.tool = tool
  }, [tool])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    for (const item of TOOLS) themeFrame(frames.current[item.id], theme, item.id)
  }, [theme])

  const states = shared && tabStates(shared, status, problems)

  const select = (id: ToolId) => {
    if (id === tool) return
    window.location.hash = `#/${id}`
  }

  const onFrameLoad = useCallback((id: ToolId) => {
    const frame = frames.current[id]
    themeFrame(frame, theme, id)
    try { guardFileDrops(frame?.contentWindow) } catch { /* not same-origin */ }
    // A page can arrive without its program, when one of its files is missing: then it cannot take a file.
    const item = TOOLS.find((entry) => entry.id === id)
    const works = frameHasPage(frame, item?.readySelector) && Boolean(loaderOf(frame))
    setProblem(id, works ? '' : `${item?.label} could not be loaded`)
    setThemed((state) => ({ ...state, [id]: true }))
    loaded.current[id] = works
    deliver(id, sharedRef.current) // no-op if its 'bmc-ready' already got the file
  }, [theme, deliver, setProblem])
  // A file that never arrives reports nothing at all, so waiting ends a while after the section was opened (not after
  // the latest one was). A known problem stays as it is.
  const waitingSince = useRef<Partial<Record<ToolId, number>>>({})
  useEffect(() => {
    const timers = visited.filter((id) => !loaded.current[id]).map((id) => window.setTimeout(() => {
      if (!loaded.current[id]) setProblems((state) => (state[id] ? state : { ...state, [id]: `${TOOLS.find((item) => item.id === id)?.label} is taking too long to load` }))
    }, (waitingSince.current[id] ??= Date.now()) + LOAD_LIMIT_MS - Date.now()))
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [visited, attempts])
  const retry = (id: ToolId) => {
    loaded.current[id] = false
    delete waitingSince.current[id]
    if (id === 'whatsapp') setWhatsAppReport(loadWhatsApp((attempts.whatsapp ?? 0) + 1))
    setProblem(id)
    setThemed((state) => ({ ...state, [id]: false }))
    setAttempts((state) => ({ ...state, [id]: (state[id] ?? 0) + 1 }))
  }

  return (
    <div className="unified-app" data-tool={tool}>
      <header className="tool-bar">
        <div className="tool-brand">
          <div className="brand-mark" aria-hidden="true">B</div>
          <div className="min-w-0">
            <div className="brand-title">BMC Ticket Tools</div>
            <div className="brand-subtitle">Unified preview</div>
          </div>
        </div>
        <nav className="tool-tabs" aria-label="Tools">
          {TOOLS.map(({ id, label, short, description }) => {
            const Icon = ICONS[id]
            return (
              <button key={id} type="button" className={id === tool ? 'tool-tab tool-tab-active' : 'tool-tab'} aria-current={id === tool ? 'page' : undefined} title={description} onClick={() => select(id)}>
                <Icon size={16} strokeWidth={2.4} aria-hidden="true" />
                <span className="tool-tab-label">{label}</span>
                <span className="tool-tab-short">{short}</span>
                {states && <TabBadge state={states[id]} />}
              </button>
            )
          })}
        </nav>
        <div
          className={states && Object.values(states).some((state) => state.kind === 'warn') ? 'shared-file shared-file-warn' : 'shared-file'}
          onDragOver={(event) => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault() }}
          onDrop={(event) => { const file = event.dataTransfer?.files?.[0]; if (file) { event.preventDefault(); chooseShared(file) } }}
        >
          <input ref={sharedInput} type="file" accept=".xlsx,.csv" hidden aria-label="BMC export for all tabs" onChange={(event) => { chooseShared(event.target.files?.[0]); event.target.value = '' }} />
          <button type="button" className="shared-file-button" onClick={() => sharedInput.current?.click()} title={shared ? `${summary(shared, states)}\nChoose another BMC export for all three tabs (now ${shared.file.name})` : 'Choose or drop the BMC export once; WhatsApp, Email and Survey all load it'}>
            <FileSpreadsheet size={16} strokeWidth={2.3} aria-hidden="true" />
            <span className="shared-file-text">
              <span className="shared-file-name">{shared ? shared.file.name : 'Load BMC export'}</span>
              <span className="shared-file-status" role="status" aria-live="polite">{summary(shared, states)}</span>
            </span>
          </button>
        </div>
        <div className="tool-bar-actions">
          <span className="tool-privacy"><span className="tool-privacy-dot" aria-hidden="true" />Files stay in this browser</span>
          <button className="theme-toggle" type="button" onClick={() => chooseTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            {theme === 'dark' ? <Sun size={16} strokeWidth={2.3} /> : <Moon size={16} strokeWidth={2.3} />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>

      <div className="tool-panes">
        {visited.includes('whatsapp') && (
          <section className="tool-pane tool-pane-native" hidden={tool !== 'whatsapp'} aria-label="WhatsApp Report">
            <SectionBoundary key={attempts.whatsapp ?? 0} name="WhatsApp Report" problem={problems.whatsapp} onError={onWhatsAppError} onRetry={() => retry('whatsapp')}>
              <Suspense fallback={problems.whatsapp ? <SectionProblem title={problems.whatsapp} onRetry={() => retry('whatsapp')} /> : <div className="tool-loading">Loading WhatsApp Report…</div>}>
                <WhatsAppReport theme={theme} onThemeChange={chooseTheme} onDataChange={onWhatsAppData} sharedFile={shared} onFileStatus={onWhatsAppStatus} />
              </Suspense>
            </SectionBoundary>
          </section>
        )}
        {TOOLS.filter((item) => item.frameSrc && visited.includes(item.id)).map((item) => (
          <section key={item.id} className="tool-pane tool-pane-frame" hidden={tool !== item.id} aria-label={item.label}>
            {problems[item.id] && (
              <div className="tool-error" role="alert">
                <h2>{problems[item.id]}</h2>
                <p>Part of this section did not arrive. Check the connection, then try again. The other sections and their files are not affected.</p>
                <p className="tool-error-detail">On a new host, publish the page {item.frameSrc} with <code>npm run build:gh-pages &amp;&amp; npm run stage:pages</code>.</p>
                <button type="button" className="btn-primary" onClick={() => retry(item.id)}>Try again</button>
              </div>
            )}
            <iframe
              key={attempts[item.id] ?? 0}
              ref={(element) => { frames.current[item.id] = element }}
              className={problems[item.id] ? 'tool-frame tool-frame-missing' : themed[item.id] ? 'tool-frame tool-frame-ready' : 'tool-frame'}
              title={item.label}
              src={item.frameSrc}
              allow="clipboard-read; clipboard-write"
              onLoad={() => onFrameLoad(item.id)}
            />
          </section>
        ))}
      </div>
    </div>
  )
}

interface SharedFile { file: File; id: number; at: Date; sig?: string }
interface FileStatus { name: string; ok: boolean; detail: string; sig?: string; rows?: number }
type TabState = { kind: 'busy' | 'ok' | 'warn'; text: string }

/** How long a section may take to load before the bar stops saying "…". */
const LOAD_LIMIT_MS = 20_000
/** The section's own import; it exists only once the page's program has run. */
const loaderOf = (frame: HTMLIFrameElement | null | undefined) => {
  try { return (frame?.contentWindow as (Window & { bmcLoadTicketFile?: (file: File) => unknown }) | null | undefined)?.bmcLoadTicketFile } catch { return undefined }
}

const LABELS: Record<ToolId, string> = Object.fromEntries(TOOLS.map((item) => [item.id, item.short])) as Record<ToolId, string>

/** What one section did with the shared file: still reading, loaded it, or something to check. */
function tabState(shared: SharedFile, value: FileStatus | undefined): TabState {
  if (!value) return { kind: 'busy', text: 'Loading the BMC export…' }
  if (!value.ok) return { kind: 'warn', text: value.detail || 'The BMC export could not be loaded here.' }
  if (value.name !== shared.file.name) return { kind: 'warn', text: `This tab now uses ${value.name}, not ${shared.file.name}.` }
  // CX-5/CX-15: two exports can share a name, size and date; the content fingerprint tells them apart.
  if (value.sig !== undefined && shared.sig !== undefined && value.sig !== shared.sig) return { kind: 'warn', text: `This tab now uses a different file also named ${value.name}.` }
  return { kind: 'ok', text: value.detail || `${value.name} loaded` }
}

/** Every tab's result. B18: a tab that read fewer rows of the same file than another tab is marked too. */
function tabStates(shared: SharedFile, status: Partial<Record<ToolId, FileStatus>>, problems: Partial<Record<ToolId, string>>): Record<ToolId, TabState> {
  const states = Object.fromEntries(TOOLS.map(({ id }) => [id, problems[id] ? { kind: 'warn', text: `${problems[id]}. Open its tab to try again.` } : tabState(shared, status[id])])) as Record<ToolId, TabState>
  const loaded = TOOLS.filter(({ id }) => states[id].kind === 'ok').map(({ id }) => ({ id, rows: status[id]?.rows }))
  const most = Math.max(0, ...loaded.map(({ rows }) => rows ?? 0))
  for (const { id, rows } of loaded) {
    if (rows !== undefined && rows < most) states[id] = { kind: 'warn', text: `${rows.toLocaleString()} ${rows === 1 ? 'row' : 'rows'} read, ${most.toLocaleString()} in another tab. Check the worksheet.` }
  }
  return states
}

function summary(shared: SharedFile | null, states: Record<ToolId, TabState> | null): string {
  if (!shared || !states) return 'Once for all three tabs'
  const all = TOOLS.map(({ id }) => ({ id, ...states[id] }))
  const warn = all.find((item) => item.kind === 'warn')
  if (warn) return `Check ${LABELS[warn.id]}: ${warn.text}`
  if (all.some((item) => item.kind === 'busy')) return 'Loading into all three tabs…'
  // With the day: the page may stay open overnight, and every export has the same name.
  return `Loaded in all three tabs · ${shared.at.toLocaleString('en-SG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}`
}

function TabBadge({ state }: { state: TabState }) {
  const mark = state.kind === 'ok' ? '✓' : state.kind === 'warn' ? '!' : '…'
  return <span className={`tool-tab-badge tool-tab-badge-${state.kind}`} title={state.text} aria-label={state.text}>{mark}</span>
}
