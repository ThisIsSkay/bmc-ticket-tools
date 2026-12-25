export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function dateMatchesLocalKey(date: Date | null, key: string): boolean {
  return Boolean(date && key && localDateKey(date) === key)
}

// The app's own format, whatever the language of the browser. Made once, because lists are drawn again every second. Both get
// local time as if it were UTC, so that they follow the computer's clock also when its time zone changes.
const DATE = new Intl.DateTimeFormat('en-SG', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
const TIME = new Intl.DateTimeFormat('en-SG', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'UTC' })
const localAsUtc = (date: Date): number => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds())

export const formatLocalDate = (date: Date): string => DATE.format(localAsUtc(date))
export const formatLocalTime = (date: Date): string => TIME.format(localAsUtc(date))

/**
 * Milliseconds as they were written. Programs lose a few thousandths of a second when they store a time as a day
 * number, so midnight can be a hair below the whole day. More than that is meant: 23:59:59.7 is still that day, and
 * the later of two rows counts, also within one second.
 */
export const asWritten = (ms: number): number => {
  const second = Math.round(ms / 1000) * 1000
  return Math.abs(ms - second) <= 5 ? second : Math.round(ms)
}

/** A cell of the export as text, with dates as they are read (normalize.ts parseFlexibleDate). */
export function cellText(value: unknown): string {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return String(value ?? '')
  const at = new Date(asWritten(value.getTime()))
  return `${formatLocalDate(at)}, ${formatLocalTime(at)}`
}

export function formatDateKey(key: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  return match ? formatLocalDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : key
}
