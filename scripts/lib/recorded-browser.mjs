// The recorded WhatsApp images belong to one exact browser version (docs/merge/BASELINE.md).
// This finds that version among the browsers on this machine, so the comparison does not depend
// on which one Playwright starts by default.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const meta = fileURLToPath(new URL('../../docs/merge/golden/whatsapp/visual/meta.json', import.meta.url));
export const RECORDED_CHROMIUM = JSON.parse(readFileSync(meta, 'utf8')).chromium;

/** Browser programs in Playwright's browser folder (the parent of chromium-<build>). */
function installed(chromium) {
  let folder = resolve(chromium.executablePath());
  while (!/^chromium-\d+$/.test(basename(folder))) { const up = dirname(folder); if (up === folder) return []; folder = up; }
  const browsers = dirname(folder);
  try {
    return readdirSync(browsers, { recursive: true }).map((file) => join(browsers, String(file)))
      .filter((file) => /^(chrome|chromium|headless_shell|chrome-headless-shell)(\.exe)?$/i.test(basename(file)) && statSync(file).isFile());
  } catch { return []; }
}

/** Starts the recorded version if it is on this machine, otherwise Playwright's default (or CHROMIUM_PATH). */
export async function launchRecorded(chromium, options = {}, recorded = RECORDED_CHROMIUM) {
  const own = process.env.CHROMIUM_PATH || undefined;
  for (const executablePath of new Set([own, undefined, ...installed(chromium)])) {
    const browser = await chromium.launch({ ...options, ...(executablePath ? { executablePath } : {}) }).catch(() => null);
    if (browser?.version() === recorded) return browser;
    await browser?.close();
  }
  return chromium.launch({ ...options, ...(own ? { executablePath: own } : {}) });
}
