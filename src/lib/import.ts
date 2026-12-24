import * as XLSX from 'xlsx'
import { columnSynonyms, defaultColumnMapping, requiredColumnKeys } from '../config/defaults'
import type { ColumnChoices, ColumnMapping, ParsedWorkbook, RawRow } from '../types'
import { csvRows, decodeCsv } from './csv'
import { MODIFIED_COLUMNS, headingKey, normalizeText } from './normalize'

export async function parseWorkbookFile(file: File): Promise<ParsedWorkbook> {
  if (!file.name.match(/\.(xlsx|xls|csv)$/i)) throw new Error('Please choose an .xlsx, .xls, or .csv file.')
  const data = await file.arrayBuffer()
  if (data.byteLength === 0) throw new Error('The selected file is empty.')
  try {
    // nodim: count the rows that are there, not the size the sheet claims to have (B06).
    // raw: a text file that is only named .xls keeps its text, so the dates are read by our own rule.
    const workbook = isCsvText(file.name, data) ? csvWorkbook(data) : XLSX.read(data, { type: 'array', cellDates: true, dense: true, nodim: true, raw: true })
    if (!workbook.SheetNames.length) throw new Error('No worksheets were found.')
    return { fileName: file.name, workbook, sheetNames: workbook.SheetNames }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown parse error'
    throw new Error(`The workbook could not be read: ${message}`)
  }
}

// The content decides, not the name. A workbook named .csv is still a workbook, and a text file named .xls, as some
// programs write, follows the CSV rules. Web pages, XML and older spreadsheet formats are left to the library.
const isCsvText = (name: string, data: ArrayBuffer): boolean => {
  const [a, b] = new Uint8Array(data)
  if ((a === 0x50 && b === 0x4b) || (a === 0xd0 && b === 0xcf)) return false
  return /\.csv$/i.test(name) || !/^\s*<|^ID;P|^TABLE\r?\n|^\{\\rtf|[\0-\x08\x0e-\x1f]/.test(decodeCsv(data.slice(0, 2000)))
}
function csvWorkbook(data: ArrayBuffer): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(csvRows(decodeCsv(data)), { dense: true }), 'Sheet1')
  return workbook
}

/** The rows that hold anything; the first one is the headings, wherever it sits in the sheet. */
const filledRows = (sheet: XLSX.WorkSheet): unknown[][] =>
  XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true })
    .filter((values) => values.some((value) => String(value ?? '').trim() !== ''))

// The same rule in all three tabs (B18): the sheet with the most ticket headings, then the most rows.
const TICKET_HEADINGS = ['ticket id', 'submit date', 'status', 'assigned engineer']

const sheetsOf = (parsed: ParsedWorkbook): { name: string; known: number; rows: number }[] => parsed.sheetNames.map((name) => {
  const sheet = parsed.workbook.Sheets[name]
  const rows = sheet?.['!ref'] ? filledRows(sheet) : []
  const names = (rows[0] ?? []).map(headingKey)
  return { name, known: TICKET_HEADINGS.filter((heading) => names.includes(heading)).length, rows: Math.max(0, rows.length - 1) }
})

export function recommendWorksheet(parsed: ParsedWorkbook): string {
  return [...sheetsOf(parsed)].sort((a, b) => b.known - a.known || b.rows - a.rows)[0]?.name ?? ''
}

/** Names the sheet in use when another one holds tickets as well or when it is hidden, because nobody would notice a wrong one. */
export function sheetNotice(parsed: ParsedWorkbook, used: string): string {
  const all = sheetsOf(parsed)
  const shown = ({ name, rows }: { name: string; rows: number }) => `“${name}” (${rows.toLocaleString()} ${rows === 1 ? 'row' : 'rows'})`
  const hidden = Boolean(parsed.workbook.Workbook?.Sheets?.[parsed.sheetNames.indexOf(used)]?.Hidden)
  // Two known headings: a list of statuses or engineers beside the tickets has one of them.
  const others = all.filter(({ name, known, rows }) => name !== used && known > 1 && rows > 0)
  const own = all.find(({ name }) => name === used)
  if (!own || (!hidden && !others.length)) return ''
  const also = others.slice(0, 3).map(shown).join(', ') + (others.length > 3 ? ` and ${others.length - 3} more` : '')
  return `This report uses the sheet ${shown(own)}${hidden ? ', which is hidden in the file' : ''}.${others.length ? ` ${also} also ${others.length === 1 ? 'has' : 'have'} ticket columns. To use another sheet, choose it in Upload Data.` : ''}`
}

export function readWorksheet(parsed: ParsedWorkbook, sheetName: string): { headers: string[]; rows: RawRow[] } {
  const sheet = parsed.workbook.Sheets[sheetName]
  if (!sheet) throw new Error(`Worksheet “${sheetName}” was not found.`)
  const matrix = filledRows(sheet)
  if (!matrix.length) return { headers: [], rows: [] }

  const used = new Map<string, number>()
  const headers = (matrix[0] ?? []).map((value, index) => {
    const base = String(value ?? '').trim() || `Column ${index + 1}`
    const count = (used.get(base) ?? 0) + 1
    used.set(base, count)
    return count === 1 ? base : `${base} (${count})`
  })

  // Workbooks from older Macs count days from 1904, 1,462 days later than usual. The library allows for
  // that in cells formatted as dates, but not in plain numbers (B31).
  const shifted = parsed.workbook.Workbook?.WBProps?.date1904
    ? headers.map((header) => [...columnSynonyms.createdDate, ...columnSynonyms.closedDate, ...MODIFIED_COLUMNS].includes(headingKey(header))) : []
  const rows: RawRow[] = matrix.slice(1)
    .map((values) => Object.fromEntries(headers.map((header, index) => {
      const value = values[index] ?? ''
      return [header, shifted[index] && typeof value === 'number' ? value + 1462 : value]
    })))
  return { headers, rows }
}

/**
 * A required column is taken only from an exact, known name: "Contract ID+" and "Incident Type" both
 * contain "id", and reading either as the Ticket ID merges tickets (B03). The screen then asks instead.
 * choices: columns a person picked there (storage.ts loadColumnChoices). One counts only where the app
 * offers the same as when it was picked, so a choice made for one file cannot replace the right column of another.
 */
export function autoDetectColumns(headers: string[], choices?: ColumnChoices): ColumnMapping {
  const result: ColumnMapping = { ...defaultColumnMapping }
  const normalizedHeaders = headers.map((header) => ({ raw: header, normalized: headingKey(header) }))

  for (const key of Object.keys(result) as (keyof ColumnMapping)[]) {
    const synonyms = columnSynonyms[key].map(headingKey)
    const exact = synonyms.map((synonym) => normalizedHeaders.find((header) => header.normalized === synonym)).find(Boolean)
    const required = (requiredColumnKeys as readonly string[]).includes(key)
    const contains = required ? undefined : synonyms.map((synonym) => normalizedHeaders.find((header) => header.normalized.includes(synonym))).find(Boolean)
    // A required heading that appears twice is not guessed either (B31); readWorksheet names the second "Status (2)".
    const repeated = required && exact && normalizedHeaders.some((header) => header !== exact && (header.normalized === exact.normalized || header.raw === `${exact.raw} (2)`))
    const offered = (repeated ? '' : exact?.raw) ?? contains?.raw ?? ''
    const chosen = choices?.[key]
    result[key] = chosen && headers.includes(chosen) && (choices?.offered?.[key] ?? '') === offered ? chosen : offered
  }
  return result
}

export function mappingFingerprint(headers: string[]): string {
  return headers.map(normalizeText).sort().join('|')
}
