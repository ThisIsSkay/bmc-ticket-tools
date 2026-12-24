// The complete suite: every check that guards a release, side by side, on the code as it is now.
//   NODE_PATH=<dir containing playwright> npm run check      (Node.js 22 or later)
// PASS means that a part ran completely and passed. Skipped tests, fewer tests than before and a
// machine that cannot give a verdict are named and end with exit code 1, like a failure.
//   VERIFY_JOBS=3   how many browser checks run at the same time (default: one per processor core)
import { execFileSync, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv.find((a) => a.startsWith('--root='))?.slice(7) || fileURLToPath(new URL('..', import.meta.url))); // --root: for scripts/test
const started = Date.now();
const seconds = (since) => `${Math.round((Date.now() - since) / 1000)} s`;
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const number = (text, pattern) => Number(pattern.exec(text)?.[1] ?? 0);

// atLeast: how many tests there were when this line was last changed. Removing a test means
// lowering its number here, where a reviewer sees it.
const vitest = { ran: (out) => number(out, /Tests\s.*?(\d+) passed/), skipped: (out) => number(out, /Tests\s.*?(\d+) (?:skipped|todo)/) };
const nodeTest = { ran: (out) => number(out, /^# pass (\d+)/m), skipped: (out) => number(out, /^# skipped (\d+)/m) + number(out, /^# todo (\d+)/m) };
const PARTS = {
  build: { title: 'types, build and pages', run: ['build:gh-pages', 'stage:pages'] },
  privacy: { title: 'no real data in the files', run: ['check:privacy'] },
  unit: { title: 'WhatsApp and script tests', run: ['test'], atLeast: 259, ...vitest },
  survey: { title: 'Survey tests', run: ['test:survey'], atLeast: 74, ...nodeTest },
  email: { title: 'Email tests', run: ['test:email'], atLeast: 181, ...nodeTest },
  references: { title: 'recorded outputs and images', run: ['golden:check'], atLeast: 5, ran: (out) => (out.match(/^PASS /gm) ?? []).length, skipped: () => 0 },
  browser: { title: 'browser checks', run: ['verify'], atLeast: 19, ran: (out) => number(out, /^All (\d+) browser checks passed/m), skipped: (out) => (process.env.SKIP_IMAGE_GOLDENS === '1' ? 1 : 0) },
};

/** Runs one script of package.json. */
const npm = (script) => new Promise((done) => {
  let output = '';
  const child = spawn(process.execPath, ['--run', script], { cwd: root, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', VERIFY_JOBS: process.env.VERIFY_JOBS || String(availableParallelism()) } });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
  child.on('error', (error) => done({ code: 1, output: output + error.message }));
  child.on('close', (code) => done({ code, output }));
});

const unfinished = [];
async function check(name) {
  const part = PARTS[name], since = Date.now();
  let output = '', failed = false;
  for (const script of part.run) { const result = await npm(script); output += result.output; if (result.code) { failed = true; break; } }
  const ran = part.ran?.(output) ?? 0, skipped = part.skipped?.(output) ?? 0;
  const missing = !failed && part.atLeast && ran < part.atLeast ? `only ${ran} of at least ${part.atLeast} ran` : '';
  const verdict = /^INCONCLUSIVE /m.test(output) ? 'INCONCLUSIVE' : failed || missing ? 'FAIL' : skipped ? 'SKIPPED' : 'PASS';
  if (verdict !== 'PASS') unfinished.push(`${verdict} ${part.title}`);
  console.log(`${verdict} ${part.title}${ran ? `: ${ran} passed` : ''}${skipped ? `, ${skipped} skipped` : ''}${missing ? `: ${missing}` : ''} (${seconds(since)})`);
  if (failed) console.log(output.trim().split('\n').slice(-60).map((line) => `    ${line.slice(0, 400)}`).join('\n'));
  return verdict === 'PASS';
}

const revision = git('rev-parse', '--short', 'HEAD'), before = git('status', '--porcelain');
console.log(before ? `Checking the working copy: ${before.split('\n').length} files differ from ${revision}.` : `Checking exactly ${revision}.`);
// The browser checks and the pages need a build of this code, so a failed build ends the run.
if (await check('build')) await Promise.all([check('browser'), (async () => { for (const name of ['privacy', 'unit', 'survey', 'email', 'references']) await check(name); })()]);
else unfinished.push('NOT RUN everything after the build');
if (git('status', '--porcelain') !== before || git('rev-parse', '--short', 'HEAD') !== revision) unfinished.push('INCONCLUSIVE the files changed during the run');
console.log(unfinished.length ? `\nNOT PASSED (${seconds(started)})\n${unfinished.map((line) => `  ${line}`).join('\n')}` : `\nALL PASSED (${seconds(started)})`);
process.exitCode = unfinished.length ? 1 : 0;
