// Runs the browser checks as on a slow office laptop: every file read takes 150 ms longer and pages
// get a third of the processor. A check that only passes on a fast machine fails here.
//   npm run verify:slow                                                              every check
//   node --require ./scripts/lib/slow-computer.cjs scripts/verify-<name>.mjs         one check
const READ_DELAY_MS = Number(process.env.SLOW_READ || 150);
const PROCESSOR_DIVIDED_BY = Number(process.env.SLOW_CPU || 3);
let playwright;
try { playwright = require('playwright'); } catch { /* a process without a browser, such as npm */ }

if (playwright) {
  const launch = playwright.chromium.launch.bind(playwright.chromium);
  playwright.chromium.launch = async (options) => {
    const browser = await launch(options);
    for (const name of ['newContext', 'newPage']) {
      const make = browser[name].bind(browser);
      browser[name] = async (settings) => {
        const made = await make(settings), context = name === 'newPage' ? made.context() : made;
        await context.addInitScript((delay) => {
          for (const read of ['arrayBuffer', 'text']) {
            const original = Blob.prototype[read], wait = window.setTimeout.bind(window);
            Blob.prototype[read] = async function () { await new Promise((go) => wait(go, delay)); return original.call(this); };
          }
        }, READ_DELAY_MS);
        const slowDown = async (page) => { try { await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: PROCESSOR_DIVIDED_BY }); } catch { /* the page has closed */ } };
        for (const page of context.pages()) await slowDown(page);
        context.on('page', slowDown);
        return made;
      };
    }
    return browser;
  };
}
