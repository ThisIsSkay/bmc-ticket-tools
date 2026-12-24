# Development

How to build, test and deploy [BMC Ticket Tools](../README.md). Decisions, repeated mistakes and open findings are in the [engineering record](engineering-record.md); how we work is in [AGENTS.md](../AGENTS.md); work in progress and the golden baseline are in [docs/merge/](merge/).

## Development

Requirements: Node.js 22, as on GitHub.

```bash
npm ci
npm test                 # WhatsApp report (Vitest)
npm run test:email       # email reports
npm run test:survey      # customer survey
npm run golden:check     # every output still matches docs/merge/golden (see docs/merge/BASELINE.md)
npm run dev              # http://localhost:5173/ (the app) and /legacy/whatsapp/ (old WhatsApp page)
```

For a full local preview of every page, including the email and survey pages inside the app:

```bash
npm run build:gh-pages && npm run stage:pages
npx vite preview --mode github-pages      # then open /bmc-ticket-tools/
```

### Complete suite

```bash
export NODE_PATH=<dir containing playwright>
npm run check                             # everything that guards a release, on the code as it is now (about 1 minute)
npm run verify                            # only the browser checks, on the last build
npm run verify:slow                       # the same as on a slow office laptop (about 3 minutes)
npm run prove                             # breaks one rule at a time in throwaway copies; the tests must notice
npm run prove -- --only=S09,browser:shell # by number, check or file
```

`npm run check` names the revision it checked and ends with ALL PASSED only when every part ran completely. A skipped test, fewer tests than before (`atLeast` in `scripts/check-all.mjs`) and a machine that cannot give a verdict are named and count as not passed. The WhatsApp images are compared in the browser they were recorded with; the check finds it among Playwright's installed browsers, or uses `CHROMIUM_PATH`.

### Real data stays out

`scripts/check-privacy.mjs` refuses email addresses outside `example.com`, `.net` and `.org`, ticket numbers that do not look made up, NRIC and phone numbers, and any new spreadsheet, document or picture. It runs before every push (`npm ci` turns on `scripts/hooks`) and as the first step on GitHub. On a machine that has real exports, let it compare with them too. It prints file and line, never the value:

```bash
git config privacy.exports <folder outside the project>
```

`package-lock.json` is committed so that CI and local installs are reproducible; use `npm ci` rather than `npm install` unless you are intentionally changing dependencies.

### SheetJS

The project uses **SheetJS 0.20.3**, vendored at `vendor/xlsx-0.20.3.tgz` and referenced from `package.json` as `"xlsx": "file:vendor/xlsx-0.20.3.tgz"`, so `npm ci` installs reproducibly without contacting `cdn.sheetjs.com` on every build.

The committed tarball is the official SheetJS distribution. Its checksum matches the one published by SheetJS:

```bash
md5sum vendor/xlsx-0.20.3.tgz
# aac39517149362ea8123d8a303486c3c
```

Re-verify that checksum after any future dependency update; the npm registry's `xlsx` package is outdated and is deliberately not used.

### Guide screenshots (paused)

The visual guide was taken out of the README on 2026-12-18 while the tools change (owner). Its last version, with the screenshots in `docs/guide/img/`, is in the git history at `df6e4ec`. To bring it back, restore that README section and retake the screenshots with `scripts/guide/capture.mjs`, which loads made-up data only (`scripts/guide/fake-data.mjs`) into the built site and writes `docs/guide/img/*.jpg`:

```bash
npm run build:gh-pages && npm run stage:pages
NODE_PATH=<dir containing playwright> node scripts/guide/capture.mjs
```

The script stops if a marker can no longer find its target and warns if a marker covers text. Check that the numbers in the pictures still match the numbered points in the text.


## GitHub Pages

A workflow is included at `.github/workflows/deploy.yml`.

1. Push the repository to GitHub.
2. In **Settings → Pages**, choose **GitHub Actions** as the source.
3. Push to `main` or run the deployment workflow manually.

A push to `integration/unified-app` runs the same checks and publishes nothing. On `main` the workflow tests everything (including the golden check), builds the app and the original WhatsApp page with Vite, then copies the email and survey pages into `dist/legacy/` with `scripts/stage-pages.mjs`. Everything is published from this one branch.

Manual build:

```bash
npm ci
npm test
npm run build:gh-pages
npm run stage:pages
```

Published addresses (`<site>` is `https://<owner>.github.io/<repository name>/`):

| Page | Address | Source |
| --- | --- | --- |
| BMC Ticket Tools (the app) | `<site>` | `index.html`, `src/unified/` |
| Original WhatsApp report page | `<site>legacy/whatsapp/` | `legacy/whatsapp/index.html`, `src/` |
| Email reports page (also the app's Email tab) | `<site>legacy/daily-email/` | `prototype/daily-email/` |
| Customer survey page (also the app's Survey tab) | `<site>legacy/customer-survey/` | `prototype/customer-survey/` |

The site's path follows the repository's name: CI builds read it from `GITHUB_REPOSITORY` (`scripts/site-base.mjs`), so after renaming the repository a new deploy is enough. Then update the fallback name in `scripts/site-base.mjs` (used by local builds and the browser checks) and the absolute links in the READMEs.

## Netlify

- Build command: `npm run build && npm run stage:pages`
- Publish directory: `dist`
- No backend functions or environment variables required.

## Vercel

- Framework preset: Vite
- Build command: `npm run build && npm run stage:pages`
- Output directory: `dist`

## Project structure

```text
src/
  components/ReportCanvas.tsx   Fixed Excel-style export canvas
  config/defaults.ts            BMC column synonyms + default rules
  lib/clock.ts                  Automatic local report date/time
  lib/csv.ts                    CSV text: encoding, separators and quotation marks
  lib/import.ts                 SheetJS parsing + worksheet recommendation
  lib/normalize.ts              Team suggestions, classification and normalization
  lib/report.ts                 Daily report formulas, filters and validation
  lib/export.ts                 JPEG/PNG/clipboard/print capture
  screens/                      Seven application screens
  test/                         Unit tests
  unified/                      The app's shell (main address): tool bar, sections, theme bridge
index.html                      BMC Ticket Tools page (the main address)
legacy/whatsapp/index.html      Original WhatsApp report page (/legacy/whatsapp/)
prototype/
  daily-email/                  Email reports (daily, outstanding, monthly): /legacy/daily-email/ and the Email tab
  customer-survey/              Customer survey matching: /legacy/customer-survey/ and the Survey tab
scripts/
  check-all.mjs                 The complete suite (npm run check)
  check-privacy.mjs             No real data in files or commit messages; hooks/ runs it before a push
  golden/                       Golden output checks (docs/merge/BASELINE.md)
  stage-pages.mjs               Copies the prototype pages into dist/legacy/
  site-base.mjs                 The site's path: /<repository name>/
  verify-*.mjs                  Browser checks; verify-all.mjs runs them all, and publishing waits for it
  test/                         Tests of the checks themselves (part of npm test)
  guide/                        Guide screenshots (paused; made-up data only)
docs/merge/                     Unified app plan, handoff and baseline
docs/whatsapp-report.md         How the WhatsApp report counts tickets
public/
  sample-bmc-export.xlsx        Fictional sample data only
  default-team-mapping.json
  default-rules.json
```

The uploaded real BMC workbook is **not** bundled into this repository; the included sample workbook remains fictional.
