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

function delimiterOf(text: string): string {
  const line = text.split(/\r?\n/).find((value) => value.trim()) ?? ''
  const counts = [',', ';', '\t'].map((mark) => ({ mark, count: line.replace(/"(?:[^"]|"")*"/g, '').split(mark).length }))
  return counts.sort((a, b) => b.count - a.count)[0].mark
}

/** A quotation mark is special only at the start of a value; one that never closes means a damaged file. */
export function csvRows(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, '')
  const delimiter = delimiterOf(text)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (text[i + 1] === '"') { field += '"'; i += 1 } else quoted = false
    } else if (c === '"' && field === '') quoted = true
    else if (c === delimiter) { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (quoted) throw new Error('a quotation mark in this CSV never closes, so rows would be lost. Export it again, or save it as .xlsx.')
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}
