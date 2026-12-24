// Proves that the complete suite cannot call an incomplete run a pass. The parts are stand-ins that
// print what the real tools print.
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const suite = resolve(fileURLToPath(new URL('../check-all.mjs', import.meta.url)));
const temporary = [];
afterAll(() => temporary.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const say = (text, code = 0) => ({ text, code });
const nodeTest = (pass, fail = 0, skipped = 0) => say(`# tests ${pass + fail + skipped}\n# pass ${pass}\n# fail ${fail}\n# cancelled 0\n# skipped ${skipped}\n# todo 0`, fail ? 1 : 0);
const GROUPS = ['survey', 'email', 'storage', 'whatsapp-data', 'whatsapp-visual'].map((name) => `PASS ${name}: 9 files checked (5 ms)`);
const GOOD = {
  'build:gh-pages': say('built'), 'stage:pages': say('staged'), 'check:privacy': say('No real data found'),
  test: say(' Test Files  13 passed (13)\n      Tests  900 passed (900)'), 'test:survey': nodeTest(900), 'test:email': nodeTest(900),
  'golden:check': say(GROUPS.join('\n')), verify: say('PASS verify-unified.mjs (3 s)\nAll 900 browser checks passed.'),
};

function run(changes = {}, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'suite-'));
  temporary.push(dir);
  const scripts = {};
  Object.entries({ ...GOOD, ...changes }).forEach(([name, { text, code, also = '' }], i) => {
    writeFileSync(join(dir, `part-${i}.cjs`), `${also}\nconsole.log(${JSON.stringify(text)}); process.exitCode = ${code};`);
    scripts[name] = `node part-${i}.cjs`;
  });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'stand-in', scripts }));
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args]);
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'Stand-ins');
  return new Promise((done) => execFile(process.execPath, [suite, `--root=${dir}`], { env: { ...process.env, SKIP_IMAGE_GOLDENS: '', ...env } },
    (error, stdout, stderr) => done({ code: error?.code ?? 0, output: stdout + stderr })));
}

describe.concurrent('complete suite', { timeout: 30_000 }, () => {
  it('passes when every part ran and passed, and names the revision', async () => {
    const { code, output } = await run();
    expect(output).toMatch(/^Checking exactly [0-9a-f]{7,}\./);
    expect(output).toContain('ALL PASSED');
    expect(output.match(/^PASS /gm)).toHaveLength(7);
    expect(code).toBe(0);
  });

  it.each([
    ['a failing test', { 'test:email': nodeTest(899, 1) }, 'FAIL Email tests'],
    ['tests that are gone', { 'test:survey': nodeTest(3) }, 'FAIL Survey tests: 3 passed: only 3 of at least'],
    ['no test at all', { test: say('no tests') }, 'FAIL WhatsApp and script tests: only 0 of at least'],
    ['a skipped test', { test: say('      Tests  900 passed | 2 skipped (902)') }, 'SKIPPED WhatsApp and script tests: 900 passed, 2 skipped'],
    ['a skipped Node test', { 'test:email': nodeTest(900, 0, 1) }, 'SKIPPED Email tests: 900 passed, 1 skipped'],
    ['a changed output', { 'golden:check': say(`${GROUPS.slice(1).join('\n')}\nFAIL survey: 4 files checked`, 1) }, 'FAIL recorded outputs and images'],
    ['another browser', { 'golden:check': say(`${GROUPS.slice(0, 4).join('\n')}\nINCONCLUSIVE whatsapp-visual: 9 files checked`, 1) }, 'INCONCLUSIVE recorded outputs and images'],
    ['a missing group', { 'golden:check': say(GROUPS.slice(0, 4).join('\n')) }, 'FAIL recorded outputs and images: 4 passed: only 4 of at least 5 ran'],
    ['a failing browser check', { verify: say('FAIL verify-phone.mjs (3 s)\n1 of 16 browser checks failed.', 1) }, 'FAIL browser checks'],
    ['real data', { 'check:privacy': say('FAIL notes.md:1: a ticket number', 1) }, 'FAIL no real data in the files'],
  ])('does not pass with %s', async (_what, changes, expected) => {
    const { code, output } = await run(changes);
    expect(output).toContain(expected);
    expect(output).toContain('NOT PASSED');
    expect(output).not.toContain('ALL PASSED');
    expect(code).toBe(1);
  });

  it('does not pass when the images were not compared', async () => {
    const { code, output } = await run({}, { SKIP_IMAGE_GOLDENS: '1' });
    expect(output).toContain('SKIPPED browser checks');
    expect(code).toBe(1);
  });

  it('stops after a failed build, because the browser checks would test the old one', async () => {
    const { code, output } = await run({ 'build:gh-pages': say('error TS2322', 2) });
    expect(output).toContain('error TS2322');
    expect(output).toContain('NOT RUN everything after the build');
    expect(output).not.toContain('browser checks:');
    expect(code).toBe(1);
  });

  it('gives no verdict when the files change during the run', async () => {
    const { code, output } = await run({ 'test:email': { ...nodeTest(900), also: "require('fs').writeFileSync('changed.txt', 'x');" } });
    expect(output).toContain('INCONCLUSIVE the files changed during the run');
    expect(code).toBe(1);
  });
});
