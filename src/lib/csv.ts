// Reads CSV text itself instead of leaving it to SheetJS, which turns text into dates and numbers on
// the way (month first, and "000123" into 123). Encoding and quotation marks follow the same rules as
// Email Reports (report-core.mjs); src/test/reading-rules.test.ts keeps the two in step.

/** UTF-8 with or without a marker, UTF-16 with one, otherwise the older Windows encoding. */
export function decodeCsv(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data)
  const marker = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : ''
  if (marker) return new TextDecoder(marker).decode(bytes)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

/** A quotation mark is special only at the start of a value; one that does not close there means a damaged file. */
function rowsOf(text: string, delimiter: string, headingsOnly = false): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') { field += '"'; i += 1 } else if ([delimiter, '\r', '\n', undefined].includes(text[i + 1])) quoted = false
      else throw new Error('text follows a closing quotation mark in this CSV, so rows could be lost. Export it again, or save it as .xlsx.')
    } else if (c === '"' && field === '') quoted = true
    else if (c === delimiter) { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1
      row.push(field); rows.push(row)
      if (headingsOnly && row.some((value) => value.trim())) return rows
      row = []; field = ''
    } else field += c
  }
  if (quoted) throw new Error('a quotation mark in this CSV never closes, so rows would be lost. Export it again, or save it as .xlsx.')
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

/** The separator is the mark that divides the headings into the most columns, unless a first line such as "sep=;" names it. */
export function csvRows(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, '')
  const named = /^"?sep=([,;\t])"?[ ]*(?:\r\n|\r|\n|$)/i.exec(text)
  const columns = (mark: string): number => { try { return rowsOf(text, mark, true).at(-1)?.length ?? 0 } catch { return 0 } }
  const rows = named ? rowsOf(text.slice(named[0].length), named[1]) : rowsOf(text, [',', ';', '\t'].reduce((best, mark) => (columns(mark) > columns(best) ? mark : best)))
  // An unquoted separator inside a value moves the rest of its row into the wrong columns.
  const headings = rows.find((row) => row.some((value) => value.trim()))?.length ?? 0
  const long = rows.findIndex((row) => row.slice(headings).some((value) => value.trim()))
  if (long >= 0) throw new Error(`row ${long + 1} of this CSV has more values than there are headings, so they would be in the wrong columns. Export it again, or save it as .xlsx.`)
  return rows
}
