// The image comparison must use the recorded browser when it is installed, and say so when it is not.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { environmentProblem } from '../golden/groups/whatsapp-visual.mjs';
import { RECORDED_CHROMIUM, launchRecorded } from '../lib/recorded-browser.mjs';

let folder;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'browsers-'));
  for (const file of ['chromium-1/linux/chrome', 'kept/chrome-headless-shell', 'kept/readme.txt', 'broken/chrome']) { mkdirSync(join(folder, file, '..'), { recursive: true }); writeFileSync(join(folder, file), ''); }
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));
beforeEach(() => vi.stubEnv('CHROMIUM_PATH', '')); // whoever runs the suite may have set it
afterEach(() => vi.unstubAllEnvs());

/** Playwright's chromium, with a version per program. */
function fake(versions) {
  const open = new Set();
  const own = join(folder, 'chromium-1/linux/chrome');
  return {
    open,
    executablePath: () => own,
    launch: async ({ executablePath = own }) => {
      const version = versions[executablePath.slice(folder.length + 1)];
      if (!version) throw new Error('cannot start');
      const browser = { version: () => version, path: executablePath.slice(folder.length + 1), close: async () => { open.delete(browser); } };
      open.add(browser);
      return browser;
    },
  };
}

describe('recorded browser', () => {
  it('is found among the installed ones, and the others are closed', async () => {
    const chromium = fake({ 'chromium-1/linux/chrome': '200.0.0.1', 'kept/chrome-headless-shell': '100.0.0.1' });
    const browser = await launchRecorded(chromium, {}, '100.0.0.1');
    expect(browser.path).toBe('kept/chrome-headless-shell');
    expect([...chromium.open]).toEqual([browser]);
  });

  it('falls back to the default browser when it is not installed', async () => {
    const chromium = fake({ 'chromium-1/linux/chrome': '200.0.0.1', 'kept/chrome-headless-shell': '199.0.0.1' });
    const browser = await launchRecorded(chromium, {}, '100.0.0.1');
    expect(browser.path).toBe('chromium-1/linux/chrome');
    expect([...chromium.open]).toEqual([browser]);
  });

  it('CHROMIUM_PATH decides when no installed browser is the recorded one', async () => {
    vi.stubEnv('CHROMIUM_PATH', join(folder, 'kept/chrome-headless-shell'));
    const chromium = fake({ 'chromium-1/linux/chrome': '200.0.0.1', 'kept/chrome-headless-shell': '199.0.0.1' });
    expect((await launchRecorded(chromium, {}, '100.0.0.1')).path).toBe('kept/chrome-headless-shell');
  });

  it('another version is named as the reason for no verdict', () => {
    const images = (chromium) => new Map([['whatsapp/visual/meta.json', JSON.stringify({ chromium })]]);
    expect(environmentProblem(images(RECORDED_CHROMIUM))).toBe('');
    expect(environmentProblem(images('200.0.0.1'))).toContain('200.0.0.1');
  });
});
