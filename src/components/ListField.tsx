import { useState } from 'react'

/**
 * Reads a one-entry-per-line box. A line that is already an entry stays whole, so an entry that
 * contains a comma ("Example, Alex") is not split because another line was edited.
 */
export function parseEntries(text: string, current: string[] = []): string[] {
  const known = new Set(current)
  return [...new Set(text.split(/\r?\n/).flatMap((line) => (known.has(line.trim()) ? [line] : line.split(','))).map((entry) => entry.trim()).filter(Boolean))]
}

/**
 * A list edited as text. While typing, the box keeps exactly what was typed; the list is saved when
 * the box loses focus. Rebuilding the text after every key joined words together (B04, 2026-12-23).
 */
export function ListField({ id, value, onCommit, className }: { id: string; value: string[]; onCommit: (value: string[]) => void; className: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const text = value.join('\n')
  return (
    <textarea
      id={id}
      className={className}
      value={draft ?? text}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== text) onCommit(parseEntries(draft, value))
        setDraft(null)
      }}
    />
  )
}
