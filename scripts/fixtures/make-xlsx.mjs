// Writes .xlsx files part by part, so a test can have files as different programs write them (Excel, Java,
// .NET, Strict Open XML …). Fictional data only.
import { crc32, deflateRawSync } from 'node:zlib';

const xmlEscape = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const column = (i) => { let s = ''; for (let n = i + 1; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
/** A date as Excel stores it: "2026-12-22 17:30" → a date-formatted cell with a day number. */
export const day = (iso) => {
  const [y, m, d, h = 0, min = 0, s = 0] = iso.split(/[-: ]/).map(Number);
  return { serial: (Date.UTC(y, m - 1, d, h, min, s) - Date.UTC(1899, 11, 30)) / 86400000 };
};

function zip(entries) {
  const files = [], directory = []; let offset = 0;
  for (const [name, text] of entries) {
    const data = Buffer.from(text), packed = deflateRawSync(data), title = Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8); head.writeUInt32LE(crc32(data), 14); head.writeUInt32LE(packed.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(title.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); head.copy(entry, 6, 4, 28); entry.writeUInt32LE(offset, 42);
    files.push(head, title, packed); directory.push(entry, title); offset += 30 + title.length + packed.length;
  }
  const end = Buffer.alloc(22), size = directory.reduce((n, part) => n + part.length, 0);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...files, ...directory, end]));
}

/**
 * sheets: {name: rows}. A cell is a text, a number, day('…'), {xml: '<c{ref}>…</c>'} for a cell written as given, or
 * '' to leave it out. Options: shared (false: texts inside the cells), prefix ('x' for <x:row>), cellRef and rowRef
 * (false: without r="A1"), text (how a shared text is written), date1904, dimension, hidden (names of hidden sheets).
 */
export function workbook(sheets, { shared = true, prefix = '', cellRef = true, rowRef = true, text = null, date1904 = false, dimension = '', hidden = [] } = {}) {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pack = 'http://schemas.openxmlformats.org/package/2006';
  const p = prefix && prefix + ':', ns = `xmlns${prefix && ':' + prefix}="${main}"`, xml = '<?xml version="1.0" encoding="UTF-8"?>';
  const strings = [], names = Object.keys(sheets);
  const stringIndex = (value) => { const at = strings.indexOf(value); return at < 0 ? strings.push(value) - 1 : at; };
  const cell = (value, r, c) => {
    const ref = cellRef ? ` r="${column(c)}${r + 1}"` : '';
    if (value === '' || value === null || value === undefined) return '';
    if (value.xml) return value.xml.replace('{ref}', ref);
    if (value.serial !== undefined) return `<${p}c${ref} s="1"><${p}v>${value.serial}</${p}v></${p}c>`;
    if (typeof value === 'number') return `<${p}c${ref}><${p}v>${value}</${p}v></${p}c>`;
    return shared ? `<${p}c${ref} t="s"><${p}v>${stringIndex(value)}</${p}v></${p}c>` : `<${p}c${ref} t="inlineStr"><${p}is><${p}t xml:space="preserve">${xmlEscape(value)}</${p}t></${p}is></${p}c>`;
  };
  const row = (values, r) => { const cells = values.map((v, c) => cell(v, r, c)).join(''); return cells && `<${p}row${rowRef ? ` r="${r + 1}"` : ''}>${cells}</${p}row>`; };
  const pages = names.map((name) => `${xml}<${p}worksheet ${ns}>${dimension && `<${p}dimension ref="${dimension}"/>`}<${p}sheetData>${sheets[name].map(row).join('')}</${p}sheetData></${p}worksheet>`);
  const part = (path, type) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
  const relation = (id, type, target) => `<Relationship Id="rId${id}" Type="${office}/${type}" Target="${target}"/>`;
  return zip([
    ['[Content_Types].xml', `${xml}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('xl/workbook.xml', 'sheet.main')}${names.map((_, i) => part(`xl/worksheets/sheet${i + 1}.xml`, 'worksheet')).join('')}${part('xl/styles.xml', 'styles')}${part('xl/sharedStrings.xml', 'sharedStrings')}</Types>`],
    ['_rels/.rels', `${xml}<Relationships xmlns="${pack}/relationships">${relation(1, 'officeDocument', 'xl/workbook.xml')}</Relationships>`],
    ['xl/workbook.xml', `${xml}<${p}workbook ${ns} xmlns:r="${office}">${date1904 ? `<${p}workbookPr date1904="1"/>` : ''}<${p}sheets>${names.map((name, i) => `<${p}sheet name="${xmlEscape(name)}" sheetId="${i + 1}"${hidden.includes(name) ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</${p}sheets></${p}workbook>`],
    ['xl/_rels/workbook.xml.rels', `${xml}<Relationships xmlns="${pack}/relationships">${names.map((_, i) => relation(i + 1, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${relation(names.length + 1, 'styles', 'styles.xml')}${relation(names.length + 2, 'sharedStrings', 'sharedStrings.xml')}</Relationships>`],
    ['xl/styles.xml', `${xml}<${p}styleSheet ${ns}><${p}numFmts count="1"><${p}numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/></${p}numFmts><${p}fonts count="1"><${p}font/></${p}fonts><${p}fills count="1"><${p}fill/></${p}fills><${p}borders count="1"><${p}border/></${p}borders><${p}cellStyleXfs count="1"><${p}xf/></${p}cellStyleXfs><${p}cellXfs count="2"><${p}xf numFmtId="0"/><${p}xf numFmtId="164" applyNumberFormat="1"/></${p}cellXfs></${p}styleSheet>`],
    ...pages.map((page, i) => [`xl/worksheets/sheet${i + 1}.xml`, page]),
    ['xl/sharedStrings.xml', `${xml}<${p}sst ${ns}>${strings.map((v) => text?.(v, xmlEscape) ?? `<${p}si><${p}t xml:space="preserve">${xmlEscape(v)}</${p}t></${p}si>`).join('')}</${p}sst>`],
  ]);
}
/** A text file with the given mark between the values, quoted where needed, with Windows line ends. */
export const csv = (rows, mark = ',') => new TextEncoder().encode(rows.map((row) => row.map((v) => (/["\n\r]/.test(v) || String(v).includes(mark) ? `"${String(v).replaceAll('"', '""')}"` : v)).join(mark)).join('\r\n') + '\r\n');
