import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

/** Why a section is not there. Try again loads only this section; a reload empties all of them, so it says so. */
export function SectionProblem({ title, detail, onRetry }: { title: string; detail?: string; onRetry: () => void }) {
  return (
    <div className="tool-error" role="alert">
      <h2>{title}</h2>
      <p>Check the connection, then try again. The other sections and their files are not affected.</p>
      <p>Reloading the page can help too, but the files and decisions in every section are then gone.</p>
      {detail && <p className="tool-error-detail">{detail}</p>}
      <div className="tool-error-actions">
        <button type="button" className="btn-primary" onClick={onRetry}>Try again</button>
        <button type="button" className="btn-secondary" onClick={() => window.location.reload()}>Reload page</button>
      </div>
    </div>
  )
}

interface Props { name: string; problem?: string; children: ReactNode; onError: () => void; onRetry: () => void }
interface State { error: Error | null }

// Keeps a crash inside one section: the tool bar and the other sections stay
// usable, and the user gets a way to retry instead of a blank page.
export class SectionBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`${this.props.name} stopped working`, error, info.componentStack)
    this.props.onError()
  }

  render() {
    if (!this.state.error) return this.props.children
    return <SectionProblem title={this.props.problem || `${this.props.name} stopped working`} detail={this.state.error.message} onRetry={this.props.onRetry} />
  }
}
