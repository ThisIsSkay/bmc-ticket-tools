// Proves that the privacy check notices leaks. Every "real" value here is made up, and written in
// two pieces so that the check does not stop at this file.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';

const guard = resolve(dirname(fileURLToPath(import.meta.url)), '../check-privacy.mjs');
const hooks = resolve(dirname(guard), 'hooks');
const temporary = [];
const folder = () => { const dir = mkdtempSync(join(tmpdir(), 'privacy-')); temporary.push(dir); return dir; };
afterAll(() => temporary.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const TICKET = 'INC' + '000000417263', ADDRESS = ['pat.somebody', 'agency.sg'].join('@'), NAME = 'Morgan Placeholderson', CONTRACT = 'KX' + '-90417', TEXT = 'Laptop screen flickers after the update on floor nine';
const git = (dir, ...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { encoding: 'utf8' });

/** A small repository with these files, all committed. */
function project(files, message = 'First commit') {
  const dir = folder();
  git(dir, 'init', '-q');
  for (const [name, content] of Object.entries({ 'notes.md': 'alex@example.com, INC000000100001, +65 6000 0000\n', ...files })) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), content); }
  git(dir, 'add', '-A', '-f'); git(dir, 'commit', '-q', '-m', message);
  return dir;
}
function check(dir, ...args) {
  const result = spawnSync(process.execPath, [guard, `--root=${dir}`, ...args], { encoding: 'utf8' });
  return { ok: result.status === 0, output: result.stdout + result.stderr };
}

describe('privacy check', () => {
  it('accepts made-up data', () => {
    expect(check(project({}))).toEqual({ ok: true, output: 'No real data found in 1 text files and 1 file names.\n' });
  });

  it.each([
    ['a ticket number', `one\ntwo ${TICKET} three`, 'leak.md:2: a ticket number'],
    ['an address', `Contact: ${ADDRESS}`, 'leak.md:1: an email address'],
    ['an identity number', `ID ${'S'}${'7654321'}${'Z'}`, 'leak.md:1: something that looks like an NRIC'],
    ['a phone number', `Call ${'9123'} ${'4567'}`, 'leak.md:1: a phone number'],
  ])('refuses %s, naming the line but not the value', (_kind, content, expected) => {
    const { ok, output } = check(project({ 'leak.md': content }));
    expect(ok).toBe(false);
    expect(output).toContain(expected);
    for (const secret of [TICKET, ADDRESS, '7654321', '4567']) expect(output).not.toContain(secret);
  });

  it.each(['export.xlsx', 'docs/contacts.csv', 'screenshot.png', 'mail/report.eml', 'notes.pdf'])('refuses a new %s', (name) => {
    const { ok, output } = check(project({ [name]: 'content' }));
    expect(ok).toBe(false);
    expect(output).toContain(`${name}: a data or picture file`);
  });

  it('sees a file before it is committed', () => {
    const dir = project({});
    writeFileSync(join(dir, 'new.md'), TICKET);
    expect(check(dir).output).toContain('new.md:1: a ticket number');
  });

  it('sees what one commit added and a later one took out again: a push publishes both', () => {
    const dir = project({ 'notes.txt': 'fine\n' }), exports = folder();
    writeFileSync(join(exports, 'export.csv'), `Ticket ID,Customer Name\n${TICKET},${NAME}\n`);
    const commit = (text) => { writeFileSync(join(dir, 'notes.txt'), text); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'Change notes'); };
    commit(`fine\nSent by ${NAME}\nto ${ADDRESS}\n`); commit('fine\n');
    const { ok, output } = check(dir, `--against=${exports}`);
    expect([ok, /commit [0-9a-f]{7}, notes\.txt:\d+: equals a real name/.test(output), /commit [0-9a-f]{7}, notes\.txt:\d+: an email address/.test(output)]).toEqual([false, true, true]);
    writeFileSync(join(dir, 'list.xlsx'), 'x'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'Add'); git(dir, 'rm', '-q', 'list.xlsx'); git(dir, 'commit', '-q', '-m', 'Remove');
    expect(check(dir).output).toMatch(/commits not published yet, list\.xlsx: a data or picture file/);
  });

  it('compares files and commit messages with real exports kept elsewhere', () => {
    const real = folder();
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Ticket ID', 'Customer Name', 'Contract Number', 'Description'], [TICKET, NAME, CONTRACT, TEXT], ['x', 'Network 1', '', '']]), 'Tickets');
    writeFileSync(join(real, 'export.xlsx'), XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));

    expect(check(project({}), `--against=${real}`).ok).toBe(true);
    expect(check(project({ 'groups.md': 'Network: 1' }), `--against=${real}`).ok).toBe(true); // a label, not a person

    const { ok, output } = check(project({
      'name.md': `Approved by MORGAN\n  placeholderson today`, // other capitals, over two lines
      'contract.md': `contract "${CONTRACT.toLowerCase()}".`,
      'text.md': `- laptop screen: flickers after the update, on floor nine`,
    }, `Fix the count for ${NAME}`), `--against=${real}`);
    expect(ok).toBe(false);
    for (const expected of ['name.md:1: equals a real name', 'contract.md:1: equals a real contract number', 'text.md:1: equals a real ticket text']) expect(output).toContain(expected);
    expect(output).toMatch(/commit [0-9a-f]{7}:1: equals a real name/);
    for (const secret of [NAME, CONTRACT, 'flickers']) expect(output.toLowerCase()).not.toContain(secret.toLowerCase());
  });

  it('lets the owner\'s own name stand on the card behind the B, and nowhere else', () => {
    const card = 'src/unified/BrandMark.tsx', source = readFileSync(resolve(dirname(guard), '..', card), 'utf8');
    const owner = /credits-name">([^<]+)</.exec(source)[1], real = folder();
    writeFileSync(join(real, 'export.csv'), `Ticket ID,Assigned Engineer\nx,${owner}\ny,${NAME}\n`);
    const against = (files, message) => check(project(files, message), `--against=${real}`);
    expect(against({ [card]: source }).ok).toBe(true);
    expect(against({ [card]: `${source}\n// ${NAME}` }).output).toMatch(/BrandMark\.tsx:\d+: equals a real name/);
    expect(against({ [card]: source, 'notes.txt': owner }).output).toContain('notes.txt:1: equals a real name');
    expect(against({ [card]: source }, `Card for ${owner}`).output).toMatch(/commit [0-9a-f]{7}:1: equals a real name/);
  });

  it('runs before a push and stops it', () => {
    const remote = folder(), real = folder();
    git(remote, 'init', '-q', '--bare');
    writeFileSync(join(real, 'export.csv'), `Ticket ID,Customer Name\nx,${NAME}\n`);
    const dir = project({});
    git(dir, 'config', 'core.hooksPath', hooks); git(dir, 'remote', 'add', 'origin', remote);
    const push = () => spawnSync('git', ['-C', dir, 'push', '-q', 'origin', 'HEAD:refs/heads/work'], { encoding: 'utf8' });
    const pushed = () => git(remote, 'log', '--all', '--oneline').split('\n').length - 1;
    const commit = (text) => { writeFileSync(join(dir, 'more.md'), text); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', 'More'); };

    expect(push().status).toBe(0);
    commit(TICKET);
    expect(push().stderr).toContain('more.md:1: a ticket number');
    expect(pushed()).toBe(1); // still only the first commit
    commit(`Ask ${NAME}`);
    git(dir, 'config', 'privacy.exports', real);
    expect(push().stderr).toContain('more.md:1: equals a real name');
    expect(pushed()).toBe(1);
  });

  it('does not call it a pass when there was nothing to compare with', () => {
    const { ok, output } = check(project({}), `--against=${folder()}`);
    expect(ok).toBe(false);
    expect(output).toContain('nothing was compared');
  });

  it('refuses to look for real exports inside the project', () => {
    const dir = project({ 'real/notes.md': 'x' });
    const { ok, output } = check(dir, `--against=${join(dir, 'real')}`);
    expect(ok).toBe(false);
    expect(output).toContain('must never be inside the project folder');
  });
});
