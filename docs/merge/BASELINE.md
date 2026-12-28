# Phase 0 baseline

Recorded on 2026-11-26 from `main` at `1a74ff4` (on `integration/unified-app`) and
from `feature/daily-pivot-email-report` at `3fcc777` (a separate read-only
worktree). Later phases must reach at least these counts.

## Environment

| Item | Version |
|---|---|
| Node.js | v22.23.4 |
| npm | 10.9.9 |
| Playwright | 1.63.0 |
| Chromium (Playwright build 1243) | 153.0.8010.12 |
| OS | Linux (cloud container), headless |

## Test counts

### `main` at `1a74ff4`

| Command | Result | Time |
|---|---|---|
| `npm ci` | OK | — |
| `npm test` (Vitest) | **61/61 passed** (6 files) | 1.3 s |
| `npm run typecheck` | OK | 0.6 s |
| `npm run build:gh-pages` | OK (existing warning: a chunk over 500 kB) | 2.0 s |
| `npm run test:survey` | **13/13 passed** | 0.3 s |
| `scripts/verify-survey.mjs` (server: `python3 -m http.server 4180 --bind 127.0.0.1 --directory prototype/customer-survey`) | **3/3 runs passed** | — |

### `feature/daily-pivot-email-report` at `3fcc777`

| Command | Result |
|---|---|
| `node --test prototype/daily-email/test/*.test.mjs` | **117/117 passed** (0.5 s) |
| `node --check` on every `prototype/daily-email/**/*.mjs` | 18 files, 0 failures |
| `scripts/verify-weekly.mjs` | **3/3 runs passed** |
| `scripts/verify-outstanding.mjs` | **2/3 runs passed.** Run 3 timed out waiting for a download at `scripts/verify-outstanding.mjs:47` (`download()` at line 23). This is the harness flake already recorded in `prototype/daily-email/HANDOFF.md` (R7 "only partly fixed"), not a new app failure. |
| `scripts/verify-header-logo.mjs` | **3/3 runs passed** |

The email verify scripts need `node prototype/daily-email/server.mjs`
(port 4177; override with `BMC_PREVIEW_URL`), Playwright on `NODE_PATH`, and a
resolvable `xlsx` package. `CHROMIUM_PATH` is optional.

Note: `node --test prototype/daily-email/test/` (a directory argument) fails on
Node 22 with `MODULE_NOT_FOUND`. Pass the files with a glob, as above.

## Storage inventory

All three tools are served from one GitHub Pages origin
(`thisisskay.github.io`), so they share one `localStorage` quota (usually about
5 MB per origin). The email settings can be large because signatures and the
header logo are stored inline as data URLs.

### WhatsApp report (`src/lib/storage.ts`)

| Key | Read | Write | Value | Typical size |
|---|---|---|---|---|
| `bmc-report:config:v2` | `loadConfig` :34-35, `hasSavedWorkflowSetup` :103 | `saveConfig` :66-67 | JSON `AppConfig`: `teams` {EUC, System, Network: string[]}, `statuses` {8 report statuses: alias[]}, `categories` {Onboarding, Offboarding, Schedule, Incident: keyword[]} | about 1–3 KB |
| `bmc-report:config:v1` (legacy) | `loadConfig` :35 fallback, `hasSavedWorkflowSetup` :103 | never (read-only migration) | Same shape. On load, `cancelled`/`canceled` aliases are stripped from Closed, and the six old placeholder team names reset the teams | about 1 KB |
| `bmc-report:column-mapping:v2` | `loadColumnMapping` :70-71, `hasSavedWorkflowSetup` :102 | `saveColumnMapping` :75-76 | JSON `ColumnMapping`: 9 keys → source header names | under 0.5 KB |
| `bmc-report:column-mapping:v1` (legacy) | `loadColumnMapping` :71 fallback, :102 | never | Same shape | under 0.5 KB |
| `bmc-report:feedback:v1` | `loadFeedback` :79-80 | `saveFeedback` :84-85 | JSON {EUC, System, Network: number} | under 0.1 KB |
| `bmc-report:theme:v1` | `loadTheme` :88-90 | `saveTheme` :96-97 | plain string `light` or `dark` (not JSON) | 5 bytes |

Every read is wrapped in try/catch. The writes (`save*`) are not, so a full or
blocked storage throws to the caller.

### Email reports (`prototype/daily-email/`, at `3fcc777`)

| Key | Read | Write | Value | Typical size |
|---|---|---|---|---|
| `bmc-daily-email-report:settings:v1` | `loadSettings` `app.mjs:19`; usage meter `app.mjs:111`; first-run modal check `app.mjs:295` | `storeSettings` `app.mjs:20` (debounced through `createDebouncedSaver`, `lib/settings-persistence.mjs`); `commitSettings` → `persistCandidate` `app.mjs:114`, `lib/header-logo.mjs:7` | JSON object normalised by `normalizeSettings` (`lib/settings-persistence.mjs:10`). Fields: `to`, `cc`, `bcc`, `subject`, `greeting`, `intro`, `client`, `reportContent` (daily / pending / monthly), `showEngineer`, `summaryOnly`, `pendingSubject`, `pendingIntro`, `monthlySubject`, `monthlyIntro`, `asAt`, `monthlyAsAt`, `emailVariant` (A–D, unknown → A), `emailSender` {name, title, company, phone}, `signatureId`, `signatures` [{id, name, content, html?}], `headerLogo` (data URL), `headerLogoName`, `reportSetup` {groups, types, statuses, contracts, events} | 1 KB without images; can reach hundreds of KB to MB with signature images and a logo |

Settings import/export uses a downloaded `settings.json` file (`app.mjs:277`)
with the same shape.

### Customer survey (`prototype/customer-survey/`, at `1a74ff4`)

No `localStorage`, `sessionStorage`, IndexedDB, cookies, caches or service
worker (searched `app.mjs`, `lib/*.mjs`, `index.html`). Files and decisions
live in tab memory only. `scripts/verify-survey.mjs` asserts that both storage
lengths stay 0.

### Fixtures for later migration tests

`docs/merge/fixtures/storage/` holds one fictional value per key, named after
the key with `:` replaced by `.`:

- `bmc-report.config.v2.json`, `bmc-report.column-mapping.v2.json`,
  `bmc-report.feedback.v1.json`, `bmc-report.theme.v1.txt` (raw string);
- `bmc-report.config.v1.legacy-cancelled-under-closed.json` and
  `bmc-report.config.v1.legacy-placeholder-teams.json`, the two legacy cases
  `loadConfig` rewrites;
- `bmc-report.column-mapping.v1.legacy.json`: an older mapping without the
  `contract` key (added in Phase 0.1);
- `bmc-daily-email-report.settings.v1.json`: every field, a signature with an
  inline PNG, a header logo, a monthly scope with two contracts and variant C;
- `bmc-daily-email-report.settings.v1.minimal-legacy.json`: an older,
  sparse value with an invalid variant `Z`, which loads as variant A.

Both email fixtures were loaded through the tool's own `normalizeSettings` at
`3fcc777`. The full fixture keeps variant C, the logo, monthly mode and both
contracts. Since Phase 0.1, the `storage` golden group loads every fixture
automatically (see below).

## Golden outputs

The harness (`scripts/golden/`) regenerates every output with each tool's own
code and compares it with `docs/merge/golden/`. It uses fictional inputs only
and makes no network requests: the browser blocks every outside host.

### Commands

```sh
# Phase 0: the email tool is read from a worktree pinned to the pre-merge commit
git worktree add --detach ../email-3fcc777 3fcc777
npm ci
NODE_PATH=<dir containing playwright> node scripts/golden/check.mjs --email-root=../email-3fcc777/prototype/daily-email --expect-email-commit=3fcc777

# After Phase 1 merges the email tool into this branch, --email-root can be omitted
node scripts/golden/check.mjs

# Options
#   --only=survey,email,storage,whatsapp-data,whatsapp-visual   check some groups
#   --skip-visual                 no browser (e.g. CI without Playwright, or a different Chromium/fonts)
#   --expect-email-commit=<sha>   fail unless the email tool is that commit with no local changes
#   GOLDEN_EMAIL_ROOT=<path>      same as --email-root
```

Each group runs in its own Node process (`scripts/golden/lib/child.mjs`). The
results therefore don't depend on group order or on library state left behind
by another group. Phase 0.1 found that SheetJS keeps a process-wide
number-format table (finding P0-15).

`record.mjs` takes the same options and rewrites the goldens. Use it only from
the pre-merge commits, to move the goldens to a new environment, and note it in
`HANDOFF.md`. **Never re-record to make a failing check pass.**

The harness sets `TZ=Asia/Singapore`. Wherever a tool reads the current time it
sees 2026-11-10 09:00 SGT: a `Date` stub in Node, and `page.clock` in the
browser. With the clock fixed, the `.eml` `Date:` header and MIME boundary are
deterministic, so **no output needs normalising**. Files are compared byte for
byte, except as listed below.

### What is covered

| Group | Files | Source of truth | Comparison |
|---|---|---|---|
| `survey/` | 4 | `prototype/customer-survey/lib` at `1a74ff4` | JSON text |
| `email/` | 114 + 429 hashed combinations (with export guards) | `prototype/daily-email/lib` at `3fcc777` | text bytes; `.xlsx` by parsed cell values and cell types |
| `storage/` | 2 | `src/lib/storage.ts` at `1a74ff4`; the email tool's `normalizeSettings`, `persistCandidate` and signature sanitiser at `3fcc777` | JSON text |
| `whatsapp/data/` | 9 | `src/lib/*.ts` at `1a74ff4` (loaded through Vite SSR), starting from the app's own `parseWorkbookFile()` | JSON text |
| `whatsapp/visual/` | 8 images + `meta.json` | production build of `src/` at `1a74ff4`, exported with the app's own Save as PNG / Save as JPEG buttons | PNG: every pixel, including transparency; JPEG: 2700×1425 and at most 0.1% of pixels off by more than 16 levels in R, G or B |

Total: 138 files (132 in Phase 0, plus 6 added in Phase 0.1).

**2026-12-17, intentional change (owner decision):** the Classic Outlook `.ps1`
download was removed from both tools, so the email group no longer records it.
The 26 `email/core/*/*.ps1` files and the `ps1` field of all 507 `matrix.json`
entries were removed; `email/` now has 88 files (112 in total). Verified by
recording the email group to a separate folder and comparing: no file added,
every other file byte-identical, and `matrix.json` equal to the old one minus
its `ps1` fields. Details: HANDOFF.md, "Classic Outlook .ps1 removed".

**2026-12-28, no recorded file changed:** the `.eml` of an outstanding or monthly report now
carries the Excel details (owner decision). The email group records the message without that
attachment, and the workbook by its cells. That both are together in the downloaded file, byte
for byte, is checked in the browser by `scripts/verify-eml.mjs`.

**2026-12-23, intentional change (owner decision):** a reordered name counts as the
same person only when the surname moved from one end to the other. In
`survey/match.json` exactly two texts changed (`results[5]` and `results[10]`,
`candidates[0].reason`): "Same name tokens in a different order" is now "Same name
with the surname at the other end". Verified by recording the survey group to a
separate folder and comparing: no status or candidate changed, and the other three
survey files are byte-identical. Details: HANDOFF.md, "Bug fix batch 1".

**2026-12-23, intentional change (owner's rule for names with no known surname):** in
`survey/match.json` one record changed, `results[5]`, a three-word name with its first word
moved to the end: `status` "Review required" is now "Ambiguous", and in `candidates[0]`
`tier` 3 is now 6 and `reason` gives the new explanation. Neither status could be confirmed
in bulk. Verified field by field against a separate recording; the other three survey files
are byte-identical. Details: HANDOFF.md, "Surname not known".
- **Batch 2, B20 (2026-12-23, live before the owner's review):** 14 email records changed: the
  `hostile` daily outputs (its report date is before its newest ticket) and `matrix.json`. Only two
  texts differ: "Outstanding" → "Outstanding at export", and the footer sentence that says when
  outstanding tickets are counted. Shown by applying just those two replacements to the published
  code's full output for all 507 combinations: 247 outputs then match byte for byte, the other
  2,288 are unchanged, and nothing else differs. No figure changed.
- **Batch 4, slash dates and CSV reading (2026-12-23, live before the owner's review):** seven
  WhatsApp records changed: `data/hostile/{explicit,inferred,none}.json`,
  `data/hostile-csv/{explicit,inputs}.json` and `visual/hostile-light.export.{png,jpg}`.
  - One figure moved. `INC200000010` has the text date `10/11/2026`; another ticket in the same
    fixture (`13/11/2026`) proves day first, so it is now 10 November instead of 11 October. New
    (Network) is therefore 1 instead of 0 on 2026-11-10, and 0 instead of 1 on 2026-10-11.
  - Each ticket has a new field, `modifiedDate`, used to choose between duplicate rows.
  - `hostile-csv` holds the text of the file instead of values converted by SheetJS, and
    "JosÃ©" is now "José".
  - Verified field by field: the previous code, with that one date corrected by hand in the fixture,
    gives the same JSON apart from the last two points, and the same image bytes.
- **Batch 5, Excel dates, customer question and keyword lists (2026-12-23, live before the owner's
  review):** five email records and one storage record changed.
  - `email/core/{sample,hostile}/{pending,monthly}-workbook.json`, and the workbook hashes in
    `email/matrix.json`: dates in the Excel details are whole days. They held 08:00, the time
    difference of the computer, which the date format hid.
  - `email/matrix.json`: in the 13 `contract-multi/hostile` combinations every contract of the file
    is ticked, so `guards.confirm` now holds the customer question. It was `null`.
  - `storage/whatsapp.json`: the three new default keyword lists, in 48 places. The older settings
    key, and a browser that is full, keep what they held, as before.
  - Verified: the previous code's complete output for 507 combinations, with only these changes
    applied, equals the new output: 2,266 parts the same, 256 workbooks with only dates moved,
    13 questions, nothing else. In the storage record nothing else differs either.
- **Batches 7 and 8, corrections after the independent review (2026-12-24, published 2026-12-25):** every
  other output is the same, also all images.
  - `email/core/hostile/{pending,monthly}-*` (26 files) and the hashes of the 144 combinations with these
    tickets: a ticket without a priority stands under "—" instead of "(blank)" in "Ticket type by
    priority" (AGENTS.md: missing values render as —). Shown by applying only that replacement to the
    published code's 2,535 outputs, with the parts of the .eml files decoded: 1,971 are identical, 560
    then match exactly, and the remaining four are the next point.
  - `email/matrix.json`: the preview of the four combinations `contract-none-selected/hostile/daily`
    (themes A to D; never exported, because no contract is chosen). Later activity now counts for the
    whole file, so "Outstanding" is "Outstanding at export" and the footer says when those tickets are
    counted. Compared as complete text; nothing else differs.
  - `storage/whatsapp.json`: feedback numbers saved without a date are not today's, so `loadFeedback`
    gives 0 instead of 2 and 1 in three cases.
  - `whatsapp/data/{hostile,hostile-csv}/inputs.json`: `mappingWithSavedMapping.summary` is
    `Description` instead of `Customer Company`. A column chosen by hand no longer replaces a known
    heading in another kind of file.
  - `whatsapp/data/sample/explicit.json`: five created times end at the full minute instead of
    `59.999` seconds, because day numbers are rounded to the second. No day changed.
  - The image cases now save their feedback numbers with a date; the images are the same.

- **Survey:**
  - CSV import: UTF-8 with quotes and multi-line values, UTF-8 BOM with
    semicolons, UTF-16 LE and BE, Windows-1252 (requested and auto-detected),
    trailing blank column, malformed quote, extra values, CR-only lines;
  - directory validation: duplicates, shared email, invalid and angle-bracket
    addresses, hostile name;
  - 24 requesters through `matchBatch`: exact, case-only duplicate ticket,
    ambiguous, near-namesake, reordered, alias (normal and reversed),
    initials, accents, CJK, punctuation variants, zero-width space, title,
    blank, hostile, no match;
  - XLSX upload read exactly as `prototype/customer-survey/app.mjs:13` does
    (`cellDates:false`; `sheet_to_json` with `header:1`, `defval:''`,
    `raw:false`). It has a cover sheet, the header on row 2, and leading-zero
    IDs (`000123`, `00007`) that must survive.

  The browser-only behaviour (worker matching and cancelling it, replacing a
  file, Clear all data) stays covered by `scripts/verify-survey.mjs`.
- **Email:**
  - fixtures: the tool's sample CSV, an adversarial CSV (hostile markup and
    quotes, 260-character unbroken text, accented and CJK text, cancelled,
    reopened, duplicate, monitoring event, forward schedule, future-dated,
    blank fields, unknown status, markup in a group name), and the same
    adversarial rows read through `xlsx-lite`;
  - core outputs stored in full, for 2 fixtures × daily (legacy, A–D),
    outstanding (A–D) and monthly (A–D): HTML, plain text, `.eml`, Classic
    Outlook `.ps1` (with the embedded workbook) and the workbook cells;
  - `matrix.json`: sha256 of every output for 15 one-setting-at-a-time
    variations across every mode and variant: no sender; plain, no or logo
    signature; no header logo; group filter; single, multiple and
    none-selected contracts; events included; engineer column; summary only;
    type/status scope; no age reference; intro without a period; no
    recipients. Also the XLSX-read path;
  - `sample-data/`: variants A–D from `docs/email-design/sample-data.json`,
    adapted exactly as the existing M4 test does;
  - export guards (Phase 0.1), mirroring `app.mjs` `confirmScope()` :227,
    `contractScopeError()` :149, `workbookBytes()` :228 and the download
    handlers :249 and :291-293. A delivery the app refuses is recorded as
    `BLOCKED: <the app's message>`, never as a file. Every matrix entry also
    records `guards`: `exportBlocked`, `workbookBlocked`, and
    `contractConfirmation` (the "All contracts are selected…" confirm
    dialog). The email preview is always recorded, because the app always
    renders it.

    These guards are re-implemented from `app.mjs`, which can't run outside a
    browser. A change to the guard *text* in `app.mjs` is therefore not
    detected; a change to the library rules they call (`missingContracts`,
    `dayNumber`) is. Phase 3 moves the guards into testable modules.
- **Saved settings (`storage/`, Phase 0.1):**
  - every fixture loaded through the tools' own code;
  - the WhatsApp app: empty storage, current keys, both legacy config cases,
    legacy-only column mapping, v2 and v1 both present (v2 wins), malformed
    JSON in every key, storage unavailable (every call throws), storage full
    (writes throw). For each it records `loadConfig`, `loadColumnMapping`,
    `loadFeedback`, `loadTheme`, `hasSavedWorkflowSetup` and the result of
    saving;
  - the email tool: full, minimal-legacy, missing, malformed and non-object
    settings through `normalizeSettings`, the rendered signature HTML (the
    PNG must survive the sanitiser), header-logo validity, and a save into a
    full quota (must throw and leave the stored value untouched).
- **WhatsApp data:**
  - fixtures: the bundled sample, and an adversarial export with the real
    BMC header names, three empty sheets first, all ticket prefixes,
    cancelled, reopened, blank engineer, ambiguous, day-first and invalid
    dates, and markup;
  - team mappings: explicit, inferred and none;
  - recorded: worksheet choice, column detection, normalised tickets,
    validation and, for several report dates, the aggregated metrics,
    out-of-scope counts, both pending diagnostics, pending and
    closed-on-date ticket lists, and a narrowed filter;
  - since Phase 0.1:
    - every fixture enters through the app's own
      `parseWorkbookFile(new File(...))`;
    - the adversarial rows are also read as a `.csv`;
    - column detection is recorded with and without a saved mapping (one
      saved entry matches a header, but the known heading wins since
      2026-12-24; one names a removed header and falls back to detection);
    - `parser-cases.json` records the parser's outcome for a wrong
      extension, an empty file, a corrupt file and an upper-case `.XLSX`;
    - the fixture's worksheet names are neutral (`1-Export` … `4-All
      Tickets`).
- **WhatsApp visual:** sample light, sample dark, sample on a second date,
  adversarial export. The bundled sample's six placeholder engineer names are
  renamed to fictional people, because `loadConfig()` deliberately resets
  those names, so a saved selection could not reach the dashboard. All other
  cells are unchanged.

### Determinism and sensitivity

- `check.mjs` was run twice in a row on 2026-11-26 after recording. All 132
  files passed both times, in about 13 s per run.
- Each group was then shown to fail on a deliberate, reverted change:
  - one email colour (`#1B3A5C` → `#1B3A5D`): email FAIL, reported at the
    exact column;
  - one survey reason string: survey FAIL;
  - New Tickets counted twice in `aggregateTickets`: whatsapp-data and
    whatsapp-visual FAIL;
  - report canvas top padding +1 px: whatsapp-visual FAIL (268,186 PNG
    pixels).

  A +1 px change to the canvas *bottom* padding did not change the export. The
  canvas has a fixed height and content does not move, so this is correct.
- **Phase 0.1 re-run (2026-11-26):**
  - Before re-recording, the check showed only the intended differences.
    All 113 stored full email outputs, all hostile WhatsApp data and every
    image were unchanged.
  - In `email/matrix.json`, 1,838 output hashes were identical. The only
    changes were 110 deliveries the app refuses, now recorded as `BLOCKED`
    (78 because the sample fixture has no `CN-EXAMPLE-*` contract, 24 because
    the monthly date is missing, 8 because the age reference date is
    missing), plus 16 workbook entries removed for those blocked cases.
  - After re-recording, `check.mjs --expect-email-commit=3fcc777` passed
    twice in a row (138 files).
  - Each new check failed on a deliberate, reverted change:
    - the default theme in `storage.ts`: storage FAIL;
    - the empty-file message in `import.ts`: whatsapp-data FAIL;
    - `missingContracts()` returning nothing: email FAIL;
    - the survey row-number offset: survey FAIL;
    - a PNG differing only in transparency: the comparison reports 16 of 16
      pixels.
- The dark-theme export is byte-identical to the light-theme export, so the
  app theme does not leak into the image.
- The JPEG is byte-identical with Google Fonts blocked or allowed. The report
  canvas uses Arial.

### Environment dependence

Image pixels depend on the Chromium build and the installed fonts. Here Arial
resolves to Liberation Sans. The visual goldens are valid for the environment
listed at the top of this file. A GitHub-hosted runner has different fonts, so
Phase 1 should either run the visual group in a pinned container (the
Playwright image for Chromium 153) or run only `--skip-visual` in CI and the
full check locally. Data, email and survey goldens do not depend on the
environment.
