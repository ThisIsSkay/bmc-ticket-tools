// Proves that the checks notice mistakes. Every deliberate error in scripts/test/deliberate-errors.mjs
// breaks one rule in a throwaway copy of the project; the check named next to it must then fail.
//   NODE_PATH=<dir containing playwright> npm run prove             every error, about 5 minutes
//   npm run prove -- --only=N03,browser:phone,match.mjs             by number, check or file
// Not a pass: an error nobody notices, an entry that no longer fits the code, and a check that fails
// without an error. The project itself is never changed.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';
import { DELIBERATE_ERRORS } from './test/deliberate-errors.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const errors = DELIBERATE_ERRORS.filter((e) => !only || only.some((x) => x === e.id || e.check.startsWith(x) || e.file.endsWith(x)));
if (!errors.length) throw new Error('No deliberate error fits --only.');

const files = execFileSync('git', ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
/** A copy of the project that shares the installed packages but nothing that a check writes. */
function throwawayCopy() {
  const copy = mkdtempSync(join(tmpdir(), 'prove-'));
  for (const file of files) { mkdirSync(dirname(join(copy, file)), { recursive: true }); copyFileSync(join(root, file), join(copy, file)); }
  mkdirSync(join(copy, 'node_modules'));
  for (const name of readdirSync(join(root, 'node_modules'))) if (!name.startsWith('.vite')) symlinkSync(join(root, 'node_modules', name), join(copy, 'node_modules', name), 'junction');
  return copy;
}

const node = (...args) => [process.execPath, args];
/** What to run; the kinds of check are listed in deliberate-errors.mjs. */
function commands(check) {
  const [kind, name] = check.split(':');
  const vite = 'node_modules/vite/bin/vite.js';
  return {
    unit: () => [node('node_modules/vitest/vitest.mjs', 'run', `src/test/${name}.test.ts`)],
    scripts: () => [node('node_modules/vitest/vitest.mjs', 'run', `scripts/test/${name}.test.mjs`)],
    email: () => [node('--test', 'prototype/daily-email/test/*.test.mjs')],
    survey: () => [node('--test', 'prototype/customer-survey/test/*.checks.mjs')],
    references: () => [node('scripts/golden/check.mjs', `--only=${name}`)],
    browser: () => [node(vite, 'build', '--mode', 'github-pages', '--logLevel', 'error'), node('scripts/stage-pages.mjs'), node('scripts/verify-all.mjs', `--only=${name}`)],
  }[kind]();
}
const run = (cwd, [command, args]) => new Promise((done) => {
  let output = '';
  const child = spawn(command, args, { cwd, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
  child.on('close', (code) => done({ ok: code === 0, output }));
});
/** Runs one check; a build that fails counts as "could not run", not as noticed. */
async function check(cwd, name) {
  const list = commands(name);
  for (const command of list.slice(0, -1)) { const { ok, output } = await run(cwd, command); if (!ok) return { ran: false, output }; }
  return { ran: true, ...(await run(cwd, list.at(-1))) };
}

const started = Date.now(), problems = [];
const tell = (verdict, text, output = '') => { if (verdict !== 'NOTICED') problems.push(verdict); console.log(`${verdict.padEnd(11)} ${text}`); if (output) console.log(output.trim().split('\n').slice(-12).map((line) => `    ${line.slice(0, 300)}`).join('\n')); };
const copies = Array.from({ length: Math.max(1, Math.min(3, availableParallelism() - 1, errors.length)) }, throwawayCopy);
/** Gives every item to the next free copy. */
const share = async (items, work) => { const queue = [...items]; await Promise.all(copies.map(async (copy) => { while (queue.length) await work(copy, queue.shift()); })); };
try {
  // Without an error every check must pass, otherwise "it failed" proves nothing.
  const sound = new Set();
  await share([...new Set(errors.map((e) => e.check))], async (copy, name) => { const result = await check(copy, name); if (result.ran && result.ok) sound.add(name); else tell('UNSOUND', `${name} fails without a deliberate error`, result.output); });
  await share(errors, async (copy, error) => {
    if (!sound.has(error.check)) return;
    const path = join(copy, error.file), text = readFileSync(path, 'utf8'), title = `${error.id} ${error.rule} (${error.file}, ${error.check})`;
    if (text.split(error.find).length !== 2) return tell('OUTDATED', `${title}: the text to replace is there ${text.split(error.find).length - 1} times`);
    const broken = text.replace(error.find, () => error.replace);
    // A style sheet with an open bracket would lose every rule after it, and any check would notice that.
    if (path.endsWith('.css')) { if (broken.split('{').length !== broken.split('}').length) return tell('OUTDATED', `${title}: the brackets do not match`); }
    else if (!path.endsWith('.html')) try { await transformWithOxc(broken, path); } catch (problem) { return tell('OUTDATED', `${title}: the error is not valid code`, problem.message); }
    writeFileSync(path, broken);
    try {
      const result = await check(copy, error.check);
      if (!result.ran) tell('OUTDATED', `${title}: the page cannot be built with it`, result.output);
      else tell(result.ok ? 'NOT NOTICED' : 'NOTICED', title);
    } finally { writeFileSync(path, text); }
  });
} finally { for (const copy of copies) rmSync(copy, { recursive: true, force: true }); }
console.log(problems.length ? `\n${problems.length} of ${errors.length} need attention.` : `\nAll ${errors.length} deliberate errors were noticed (${Math.round((Date.now() - started) / 1000)} s).`);
process.exitCode = problems.length ? 1 : 0;
