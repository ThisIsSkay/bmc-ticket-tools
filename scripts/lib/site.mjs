// Shared by the newer browser checks: serves dist/ the way GitHub Pages does and opens a section.
// Everything outside the local server is blocked. Fictional data only.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_BASE as BASE } from '../site-base.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const dist = resolve(root, 'dist');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv' };
let playwright;
for (const base of [root, process.env.NODE_PATH, '/opt/node22/lib/node_modules'].filter(Boolean)) { try { playwright = createRequire(resolve(base, 'x.js'))('playwright'); break; } catch { /* next */ } }
if (!playwright) throw new Error('Playwright not found; set NODE_PATH.');

const SECTIONS = {
  email: { hash: '#/email', page: 'legacy/daily-email/', frame: 'iframe[title="Email Reports"]', part: '/daily-email/' },
  survey: { hash: '#/survey', page: 'legacy/customer-survey/', frame: 'iframe[title="Customer Survey"]', part: '/customer-survey/' },
  whatsapp: { hash: '#/whatsapp', page: 'legacy/whatsapp/' },
};

/** hold(path) may return a promise: the file is sent only when it settles (false = 404). */
export async function openSite({ hold } = {}) {
  const server = createServer(async (request, response) => {
    let url = decodeURIComponent((request.url || '/').split('?')[0]);
    if (!url.startsWith(BASE)) { response.writeHead(404); response.end(); return; }
    url = url.slice(BASE.length); if (url === '' || url.endsWith('/')) url += 'index.html';
    const file = resolve(dist, url);
    if (!file.startsWith(dist + sep)) { response.writeHead(403); response.end(); return; }
    if (hold && await hold(url) === false) { response.writeHead(404); response.end(); return; }
    try { const body = readFileSync(file); response.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' }); response.end(body); } catch { response.writeHead(404); response.end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await playwright.chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--no-sandbox'] });

  /** One browser profile: pages opened in it share saved settings, as two windows do.
   *  storage: settings saved before the first page opens. */
  const profile = async ({ storage, ...options } = {}) => {
    const context = await browser.newContext({ acceptDownloads: true, timezoneId: 'Asia/Singapore', ...options });
    await context.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:') && !u.href.startsWith('blob:'), (route) => route.abort());
    if (storage) await context.addInitScript((entries) => { if (window !== window.top || localStorage.getItem('check-seeded')) return; localStorage.setItem('check-seeded', '1'); for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value)); }, storage);
    /** target: 'app' or 'standalone'. now: a fixed clock, as an ISO time. */
    const open = async (section, target = 'standalone', { now, query = '' } = {}) => {
      const { hash, page: path, frame, part } = SECTIONS[section];
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const setNow = (time) => page.clock.setFixedTime(new Date(time));
      if (now) await setNow(now);
      const framed = target === 'app' && frame;
      await page.goto(origin + BASE + (target === 'app' ? query + hash : path + query));
      const L = (selector) => (framed ? page.frameLocator(frame).locator(selector) : page.locator(selector));
      const F = () => (framed ? page.frames().find((f) => f.url().includes(part)) : page.mainFrame());
      // The Email Reports settings open by themselves on a first visit (after 250 ms).
      const ready = async () => {
        // The Survey page exists before its script does; a file chosen earlier would be ignored.
        if (section === 'survey') { await L('#ticketFile').waitFor({ state: 'attached' }); await F().waitForFunction(() => typeof window.bmcLoadTicketFile === 'function'); }
        if (section !== 'email') return;
        await L('#clientNote:not(:empty)').waitFor({ state: 'attached' });
        if (await F().evaluate(() => localStorage.getItem('bmc-daily-email-report:settings:v1') === null)) await L('#modal').waitFor({ state: 'visible' });
        if (await L('#modalClose').isVisible()) await L('#modalClose').click();
      };
      await ready();
      return { page, L, F, errors, setNow, reload: async () => { await page.reload(); await ready(); } };
    };
    return { context, open, close: () => context.close() };
  };
  return { origin, base: BASE, browser, profile, close: async () => { await browser.close(); server.close(); } };
}

/** Runs independent jobs a few at a time and reports every failure. */
export async function inParallel(jobs, limit = 4) {
  const queue = [...jobs], failures = [];
  await Promise.all(Array.from({ length: limit }, async () => { while (queue.length) { const [name, job] = queue.shift(); try { await job(); } catch (error) { failures.push(`${name}: ${error.message}`); } } }));
  if (failures.length) throw new Error(`${failures.length} of ${jobs.length} failed\n${failures.join('\n\n')}`);
}
