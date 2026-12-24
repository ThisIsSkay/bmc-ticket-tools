// Runs every browser check against the built site and fails if any of them fails.
// The deploy workflow runs this before publishing; run it locally the same way:
//   npm run build:gh-pages && npm run stage:pages && npm run verify
// Needs Playwright (NODE_PATH=<dir containing playwright> if it is not in node_modules).
//   VERIFY_JOBS=3            how many checks run at the same time
//   --only=phone,weekly      only these checks (npm run verify -- --only=phone)
//   --slow                   as on a slow office laptop (npm run verify:slow, scripts/lib/slow-computer.cjs)
//   SKIP_IMAGE_GOLDENS=1     exported images are checked but not compared with the recorded ones,
//                            which need one exact browser and font set (docs/merge/BASELINE.md)
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const pages = resolve(root, 'dist/legacy');
const LIMIT_MS = 300_000;
const MIME = { '.html': 'text/html; charset=UTF-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv' };

// Four checks open a standalone page at the root of a server; the others serve dist/ themselves.
const serve = async (page) => {
  const from = resolve(pages, page);
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url || '/').split('?')[0]);
    const file = resolve(from, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(from + sep)) { response.writeHead(403); response.end(); return; }
    try { const body = readFileSync(file); response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }); response.end(body); } catch { response.writeHead(404); response.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
};
const [email, survey] = await Promise.all([serve('daily-email'), serve('customer-survey')]);
const slow = process.argv.includes('--slow') ? ['--require', resolve(root, 'scripts/lib/slow-computer.cjs')] : [];

const run = (script) => new Promise((done) => {
  const started = Date.now();
  let output = '';
  const child = spawn(process.execPath, [...slow, resolve(root, 'scripts', script)], { cwd: root, env: { ...process.env, BMC_PREVIEW_URL: email.url, SURVEY_URL: survey.url } });
  const timer = setTimeout(() => { output += `\nStopped after ${LIMIT_MS / 1000} s.`; child.kill('SIGKILL'); }, LIMIT_MS);
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk; });
  child.on('close', (code) => {
    clearTimeout(timer);
    console.log(`${code === 0 ? 'PASS' : 'FAIL'} ${script} (${Math.round((Date.now() - started) / 1000)} s)${code === 0 ? '' : '\n' + output.trim()}`);
    done(code === 0);
  });
});

// Every scripts/verify-*.mjs is included, so a new check cannot be forgotten.
const every = readdirSync(resolve(root, 'scripts')).filter((name) => /^verify-.*\.mjs$/.test(name) && name !== 'verify-all.mjs').sort();
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').map((name) => `verify-${name}.mjs`);
const unknown = only?.filter((name) => !every.includes(name)) ?? [];
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. There are: ${every.join(', ')}`);
const queue = only ?? every;
// The longest first, so that no worker starts one of them when the others have finished.
const LONG = ['export-scope', 'unified', 'phone', 'email-scope', 'delivery', 'survey', 'file-reading'].map((name) => `verify-${name}.mjs`);
queue.sort((a, b) => (LONG.indexOf(a) + 1 || 99) - (LONG.indexOf(b) + 1 || 99));
const total = queue.length;
const results = [];
const worker = async () => { while (queue.length) results.push(await run(queue.shift())); };
await Promise.all(Array.from({ length: Math.max(1, Number(process.env.VERIFY_JOBS) || 3) }, worker));
for (const { server } of [email, survey]) server.close();
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `${failed} of ${total} browser checks failed.` : only ? `${total} of ${every.length} browser checks ran and passed.` : `All ${total} browser checks passed.`);
process.exitCode = failed ? 1 : 0;
