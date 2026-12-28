// Keeps real ticket data out of this public repository. Prints file and line, never the value.
//   node scripts/check-privacy.mjs                     general rules (also in `npm run check` and on GitHub)
//   node scripts/check-privacy.mjs --against=<folder>  before a push, where real exports are at hand: also
//                                                      compares every tracked file, and everything in commits
//                                                      that are not on origin/main yet, with those exports
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = Object.fromEntries(process.argv.slice(2).map((a) => /^--([^=]+)=?(.*)$/.exec(a)?.slice(1) ?? [a, '']));
const root = resolve(args.root || project); // --root: check a copy (used to prove this check)
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });

// Files that can hold a report, a contact list or a picture of one. New ones need a decision here.
const DATA_FILE = /\.(xls[xmb]?|ods|csv|tsv|docx?|pptx?|pdf|zip|7z|rar|gz|tgz|eml|msg|pst|ost|png|jpe?g|gif|webp|heic|bmp|tiff?|mp4|mov)$/i;
const MADE_UP_FILES = [
  /^docs\/merge\/golden\//, // recorded from made-up fixtures
  /^docs\/guide\/img\//, // screenshots of scripts/guide/fake-data.mjs
  /^public\/sample-bmc-export\.xlsx$/, /^prototype\/daily-email\/samples\/fictional-tickets\.csv$/, /^prototype\/customer-survey\/customer-directory-template\.csv$/,
  /^vendor\/xlsx-0\.20\.3\.tgz$/, // SheetJS itself
];
// Reserved for examples (RFC 2606); the last two are the invalid addresses of the survey tests.
const MADE_UP_DOMAIN = /(^|\.)(example\.(com|net|org)|example|invalid|test|localhost)$|^b\.\.com$|^-b\.com$/i;
const ADDRESS = /[A-Za-z0-9._%+'-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
// BMC numbers have twelve digits. A made-up one shows it: three zeros among its last six digits.
const TICKET = /\b(?:INC|SRV|FSC|EVT|CHG|REQ|PBI|WO)\d{12}\b/g;
const MADE_UP_TICKET = /000\d*$/;
const DESIGN_SAMPLE = new Set(['412871', '412886', '412902', '412915', '412927']); // docs/email-design/sample-data.json, checked against real exports
const NRIC = /\b[STFGM]\d{7}[A-Z]\b/; // Singapore identity numbers
const PHONE = /(?:\+65[ -]?|\b)[3689]\d{3}[ -]\d{4}\b/g, MADE_UP_PHONE = /0{4}$/;
// The owner asked for their own name on this card (2026-12-26). Only this name, as a hash, and only in this file.
const OWN_NAME = { file: 'src/unified/BrandMark.tsx', sha256: 'b14a82af24ddec6205ca88ba4a2897bb9d4e51c8fe2625ac6e3eaca224dcac44' };
const isOwnName = (file, value) => file === OWN_NAME.file && createHash('sha256').update(value ?? '').digest('hex') === OWN_NAME.sha256;
// Test accounts and group labels in a real contact list ("Network 1") are not people.
const EVERYDAY = /^(\d+|[a-z]|test|e?mail|user|admin|system|network|application|support|service|help|desk|team|group|it|euc|nccs?|office|general|enquiry)$/;

const problems = [];
const report = (where, what) => problems.push(`${where}: ${what}`);

// Also new files that are not committed yet; ignored files never reach the repository.
const files = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').split('\0').filter(Boolean).filter((f) => existsSync(resolve(root, f)) && lstatSync(resolve(root, f)).isFile());
const texts = [];
for (const file of files) {
  if (DATA_FILE.test(file) && !MADE_UP_FILES.some((rule) => rule.test(file))) report(file, 'a data or picture file that is not on the list of made-up files (scripts/check-privacy.mjs)');
  const bytes = readFileSync(resolve(root, file));
  if (!bytes.subarray(0, 8000).includes(0)) texts.push([file, bytes.toString('utf8')]);
}
// A push publishes every commit, also what a later commit takes out again.
const unpublished = git('branch', '-r', '--list', 'origin/main').trim() ? ['origin/main..HEAD'] : ['-50'];
const present = new Map(texts.map(([file, text]) => [file, new Set(text.split('\n'))])), removed = new Map();
let commit = '', path = '', before = '';
for (const line of git('log', '-p', '-U0', '--no-renames', '--no-color', '--format=%x00%h', ...unpublished).split('\n')) {
  if (line.startsWith('\0')) commit = line.slice(1);
  else if (line.startsWith('+++ ') && before.startsWith('--- ')) path = line.slice(6);
  else if (line.startsWith('+') && !present.get(path)?.has(line.slice(1))) removed.set(`commit ${commit}, ${path}`, `${removed.get(`commit ${commit}, ${path}`) ?? ''}${line.slice(1)}\n`);
  before = line;
}
for (const file of new Set(git('log', '--diff-filter=A', '--name-only', '--format=', ...unpublished).split('\n'))) if (DATA_FILE.test(file) && !files.includes(file) && !MADE_UP_FILES.some((rule) => rule.test(file))) report(`commits not published yet, ${file}`, 'a data or picture file that a later commit removed');
for (const [file, text] of [...texts, ...removed]) {
  text.split('\n').forEach((line, i) => {
    for (const [, domain] of line.matchAll(ADDRESS)) if (!MADE_UP_DOMAIN.test(domain)) report(`${file}:${i + 1}`, 'an email address outside example.com, example.net and example.org');
    if (NRIC.test(line)) report(`${file}:${i + 1}`, 'something that looks like an NRIC or FIN');
    for (const [phone] of line.matchAll(PHONE)) if (!MADE_UP_PHONE.test(phone)) report(`${file}:${i + 1}`, 'a phone number that does not look made up (end it with 0000)');
    for (const [number] of line.matchAll(TICKET)) if (!MADE_UP_TICKET.test(number.slice(-6)) && !DESIGN_SAMPLE.has(number.slice(-6))) report(`${file}:${i + 1}`, 'a ticket number that does not look made up (use 000 in the last six digits, e.g. INC000000100001)');
  });
}

let compared = '';
if (args.against !== undefined) {
  const folder = resolve(args.against || '.');
  if (folder === root || folder.startsWith(root + sep)) throw new Error('Real exports must never be inside the project folder.');
  const real = realValues(folder);
  const commits = git('log', '--format=%H%n%B%x00', ...unpublished);
  const messages = commits.split('\0').filter((c) => c.trim()).map((c) => { const [sha, ...body] = c.trim().split('\n'); return [`commit ${sha.slice(0, 7)}`, body.join('\n')]; });
  for (const [file, text] of [...texts, ...removed, ...messages, ['file names', files.join('\n')]]) for (const [line, kind, value] of findReal(text, real)) if (!isOwnName(file, value)) report(`${file}:${line}`, `equals a real ${kind}`);
  compared = ` Compared with ${real.phrases.size + real.tokens.size} different values from ${real.files} real files.`;
  if (!real.files) problems.push(`${folder}: no .xlsx, .xls or .csv file found, so nothing was compared`);
}

for (const line of problems.slice(0, 60)) console.log(`FAIL ${line}`);
if (problems.length > 60) console.log(`… and ${problems.length - 60} more`);
console.log(problems.length ? `${problems.length} places need attention.` : `No real data found in ${texts.length} text files and ${files.length} file names.${compared}`);
process.exitCode = problems.length ? 1 : 0;

/** Words of a text in lower case, so capitals, spacing and punctuation do not hide a match. */
function words(text) { return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []; }

/** What identifies a person, customer or ticket in the exports and contact lists of a folder. */
function realValues(folder) {
  const XLSX = createRequire(resolve(project, 'package.json'))('xlsx');
  const real = { files: 0, tokens: new Map(), phrases: new Map() };
  for (const name of readdirSync(folder)) {
    if (!/\.(xlsx|xls|csv)$/i.test(extname(name))) continue;
    const book = XLSX.read(readFileSync(resolve(folder, name)), { type: 'buffer', cellDates: false, nodim: true });
    let useful = false;
    for (const sheet of Object.values(book.Sheets)) {
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
      const at = rows.findIndex((row) => row.filter((c) => /ticket id|incident|e-?mail|name|engineer|contract/i.test(String(c))).length >= 1);
      const head = (rows[at] || []).map(String);
      for (const row of rows.slice(at + 1)) row.forEach((cell, i) => {
        const value = String(cell).trim(); if (!value) return;
        useful = true;
        for (const [address, domain] of value.matchAll(ADDRESS)) if (!MADE_UP_DOMAIN.test(domain)) real.tokens.set(address.toLowerCase(), 'email address');
        for (const [number] of value.matchAll(TICKET)) real.tokens.set(number.toLowerCase(), 'ticket number');
        const list = words(value), key = list.join(' ');
        if (/contract/i.test(head[i]) && /\d/.test(value) && value.length >= 6) real.tokens.set(value.toLowerCase(), 'contract number');
        else if (/name|engineer|submitter|requester|assignee|customer|company|contact/i.test(head[i]) && list.length >= 2 && key.length >= 8 && !list.every((word) => EVERYDAY.test(word)) && !/example|sample/.test(key)) real.phrases.set(key, 'name');
        else if (/description|summary|notes|detail/i.test(head[i]) && list.length >= 5 && key.length >= 30) real.phrases.set(key, 'ticket text');
      });
    }
    if (useful) real.files++;
  }
  return real;
}

/** [line, kind, words of a phrase] of every real value in a text. */
function* findReal(text, real) {
  const byFirst = real.byFirst ??= [...real.phrases].reduce((map, [key, kind]) => { const list = key.split(' '); (map.get(list[0]) ?? map.set(list[0], []).get(list[0])).push([list, kind]); return map; }, new Map());
  const lines = text.split('\n');
  for (let n = 0; n < lines.length; n++) {
    for (const [token] of lines[n].toLowerCase().matchAll(/[^\s"'<>()[\]{},;|]+/g)) { const kind = real.tokens.get(token.replace(/[.:]+$/, '')); if (kind) yield [n + 1, kind]; }
    // A value may continue on the next line of a wrapped text.
    const own = words(lines[n]), all = own.concat(words(lines.slice(n + 1, n + 4).join(' ')));
    for (let i = 0; i < own.length; i++) for (const [list, kind] of byFirst.get(own[i]) ?? []) if (list.every((word, k) => all[i + k] === word)) yield [n + 1, kind, list.join(' ')];
  }
}
