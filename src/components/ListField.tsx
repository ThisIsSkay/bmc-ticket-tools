import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/**
 * Reads a one-entry-per-line box. commas: they separate entries as well, except in a line that is
 * already an entry, so that editing another line does not split it.
 */
export function parseEntries(text: string, current: string[] = [], commas = false): string[] {
  const known = new Set(current)
  return [...new Set(text.split(/\r?\n/).flatMap((line) => (!commas || known.has(line.trim()) ? [line] : line.split(','))).map((entry) => entry.trim()).filter(Boolean))]
}

/** The list after editing it here. before: as it was when that began; now: as it is, perhaps changed in another window. */
export function mergeEntries(edited: string[], before: string[], now: string[]): string[] {
  if (now.join('\n') === before.join('\n')) return edited
  return [...new Set([...now.filter((entry) => edited.includes(entry) || !before.includes(entry)), ...edited.filter((entry) => !before.includes(entry))])]
}

/**
 * A list edited as text. The box keeps exactly what was typed while the cursor is in it; rebuilding the text after every key
 * joined words together (B04, 2026-12-23). The list is saved when the cursor leaves the box, when another window comes to the
 * front, and when the box disappears.
 */
export function ListField({ id, value, onCommit, className, commas }: { id: string; value: string[]; onCommit: (value: string[]) => void; className: string; commas?: boolean }) {
  const [draft, setDraft] = useState<{ text: string; before: string[] } | null>(null)
  const text = value.join('\n')
  const save = (editing: boolean) => {
    if (!draft) return
    const edited = parseEntries(draft.text, draft.before, commas)
    const next = mergeEntries(edited, draft.before, value)
    if (next.join('\n') !== text) onCommit(next)
    setDraft(editing ? { text: draft.text, before: edited } : null)
  }
  const latest = useRef(save)
  latest.current = save
  useEffect(() => {
    const onPageHide = () => flushSync(() => latest.current(true))
    window.addEventListener('pagehide', onPageHide)
    return () => { window.removeEventListener('pagehide', onPageHide); latest.current(false) }
  }, [])
  return (
    <textarea
      id={id}
      className={className}
      value={draft?.text ?? text}
      onChange={(event) => setDraft({ text: event.target.value, before: draft?.before ?? value })}
      onBlur={(event) => save(document.activeElement === event.currentTarget)}
    />
  )
}
