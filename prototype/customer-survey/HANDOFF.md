# Customer Survey handoff

## Bug fix batches 2 to 5 — 2026-12-23 (Claude), live before the owner's review

Survey part: B06 (rows beyond the recorded sheet size), B18 (choice of worksheet), B24 (two windows),
B26 (dates that prove their order), B34 (a link with `$&`). Matching is unchanged. Details:
docs/merge/HANDOFF.md, "Bug fix batches 2 to 5".

## Surname not known: reordered names need a check — 2026-12-23 (Claude)

Owner's rule, in lib/match.mjs (`orderIsFree`, `writtenWords`). Details: docs/merge/HANDOFF.md,
"Surname not known".

## B02 regression: the surname comes from the Last Name column — 2026-12-23 (Claude)

"Wei Tan John" was a Unique proposal for First John, Middle Wei, Last Tan. Fixed in
lib/match.mjs (`surnameWords`, `otherOrders`). Details: docs/merge/HANDOFF.md, "B02 regression".

## Bug fix batch 1 — 2026-12-23 (Claude)

B02 (name order), B21 (double-click), B22 (apostrophe address in To), B23 (undecided count).
Details and tests: docs/merge/HANDOFF.md, "Bug fix batch 1".

## Classic Outlook .ps1 removed — 2026-12-17 (Claude)

Owner decision after a Codex review: "Classic Outlook draft helper (.ps1)"
(`#downloadPs1`), `renderSurveyPs1`, `psQuote` and the `.ps1` test are gone, because company
PCs block downloaded scripts. Open in Outlook (desktop app) replaces it; `downloadDraft()`
builds only the `.eml`. verify-survey checks the button is absent. test:survey 38 pass.
Details: docs/merge/HANDOFF.md.

## Select by default; company after the name; guessed names proposed — 2026-12-15 (Claude)

Owner (screenshots of a real review, not stored): "names like this the tools should try to
match and select for me by default". Changes:
- `personPart` (lib/match.mjs): "Name - Company", "Name – Company", "Name | Company" and
  "Name (Company)" add "Name" as an alias (tier 4), so the person still matches.
- Guessed names (from the email) are no longer downgraded: a clear match is a Unique
  proposal (evidence still says "name guessed from the email address").
- `defaultPick` (app.mjs): any row whose top candidate is the only candidate, or the only
  strong one (tier ≤ 5), arrives selected (not confirmed); Ambiguous rows and invalid
  records stay empty. Confirm all still covers Unique proposals only.
- Not changed: a surname-only overlap (e.g. a BMC name with the legal name vs a
  directory English name) stays No match; the directory needs that BMC name (Name or
  First/Last columns) to match it.
Tests: survey.checks (personPart, guessed now Unique proposal), verify-survey-phone
(single-candidate suggestion arrives selected; Confirm all still 2).

## Rows with only an email — 2026-12-15 (Claude)

Owner (screenshot of the real list, not stored): a normal First / Middle / Last / E-mail list
where some rows have no name, only the email. `directory()` now guesses per row whenever
the row gives no name (not only when no name column is mapped); such rows used to be
invalid ("Missing name"). The guessed name gets its reversed order as an alias, so with
the spacing-blind comparison `tan.weiming@` matches "Tan Wei Ming" and "Wei Ming
Tan". Still never a Unique proposal. The validation summary counts guessed rows.

## Email-only contact lists — 2026-12-15 (Claude)

Owner: "the contact list, there is no name just the email only". With no name column
mapped, `directory()` guesses each name with `nameFromEmail` (local part, `+tag`
dropped, `.`/`_`/`-`/digits split words, capitalised) and marks the entry `guessed`.
A guessed entry is never a Unique proposal: a strong match (tier ≤ 5) becomes Review
required with the reason "name guessed from the email address, check before
confirming"; weak ones stay Suggestion. So nothing is pre-selected or bulk-confirmed.
The directory may have one column (`tableFromRows(..., 1)`; `csvRows` reads a file with
no delimiter as one column; the BMC export still needs two). A bare list of addresses
with no heading gets an `Email` heading. With a name column mapped, nothing changes.
Tests: survey.checks (guessing, one-column CSV, statuses, ambiguity), verify-survey
(headerless list maps to Email and says names are guessed).

## Directory with First / Middle / Last Name and E-mail — 2026-12-15 (Claude)

Owner: "i want the customer contact list to be able to read this format too: First Name
Middle Name Last Name E-mail". `fields.directory` gains `first`, `middle`, `last` and more
email headings (`E-mail`, `E-mail Address`, `Email 1`, …). `directoryName` (lib/match.mjs)
builds the name: the Name column if mapped and filled, else "First Middle Last"; "First
Last" and (with a Name column) the joined parts become aliases (tier 4, still a unique
proposal). The First / Middle / Last choices only show when the file has them or has no
Name column, so a two-column file still offers just Name and Email. XLSX title rows are
skipped when name parts + email headings are found. Matching stays name-only.
Tests: survey.checks (parts, middle-name alias, surname first, Name + parts), verify-survey
(tab-separated parts file maps itself; two-column file shows two choices).

## Codex round 3 — 2026-12-17 (Claude)

CX-13: `directoryEmails()` now returns every address in the loaded contact list's Email
column (cached per table + column), so a remembered To address that is any customer is
refused whatever the day, groups or matches. CX-14: `reading`/`busyReading()`/`syncDelivery()`
keep the five delivery buttons off while a replacement is read; each delivery path also
refuses. CX-20: the failed-CSV path re-checks the version before writing `rawSources`.
CX-21: the draft badge is refreshed from `invalidate()` and `render()`. Details and tests:
docs/merge/HANDOFF.md.

## Open in Outlook (desktop app) and in-page send dialog — 2026-12-15 (Claude)

Owner: the Classic Outlook .ps1 did not work. Added `mailtoComposeUrl` (lib/draft.mjs)
and the primary **Open in Outlook (desktop app)** button: a new, unsent message in the
default mail app, customers in Bcc only (`;`-joined), the To line, subject and the
plain-text message (CRLF). Over `MAILTO_URL_LIMIT` (1900) Bcc is copied for pasting.
Gmail and Outlook now confirm in `#sendDialog` (in-page) instead of `confirm()`, so the
Open click is a fresh user action and the browser never blocks the tab or mail app.
Downloads (.eml/.ps1) keep `confirm()`.

## Shared BMC export from /app/ — 2026-12-15 (Claude)

`window.bmcLoadTicketFile(file)` lets the /app/ shell load the tool-bar file through
`importFile('ticket', …)` (copied into this frame's realm first). A MutationObserver
on `#ticketInfo` reports `{type:'bmc-ticket-file', name, ok, detail}` to the parent,
and `{type:'bmc-ready'}` is posted at start-up. Standalone page: no parent, nothing
sent. The directory is still uploaded here (owner keeps it on SharePoint).

## Gmail in the same browser — 2026-12-15 (Claude)

Owner: "add in Gmail too, so it can open up gmail from the same browsers to bcc all
the users". Step 5 adds **Open in Gmail (this browser)** and **Copy BCC addresses**.
`gmailComposeUrl` (lib/draft.mjs) builds
`https://mail.google.com/mail/?view=cm&fs=1&tf=1&bcc=…&to=…&su=…&body=…` (plain-text
body from `messageText`, `%20` for spaces, To only from valid To-line addresses, no
Cc, nothing that sends). The same checks and confirmation as the Outlook downloads
apply; Cancel opens nothing; the tab is opened without `opener`. Above
`GMAIL_URL_LIMIT` (6000 characters, about 200 addresses) Bcc is left out of the link
and copied to the clipboard first (the clipboard needs page focus), with a message
to paste it into Bcc. Gmail uses the browser's default signed-in account.
Privacy: clicking it hands recipients, subject and message to Google (the user's own
mail service); nothing else leaves the browser. Tests: draft.checks (link fields,
hostile subject, long-list fallback), verify-survey (cancel, popup URL, no opener,
copy), verify-survey-phone (tap in /app/ on both phones); a 264-person run in /app/
confirmed the copy fallback.

## Survey draft in a corner button — 2026-12-14 (Claude)

Owner: "the survey draft should be in a button at the corner so the person using can
edit right at the start and cache it in the browser". `#editDraft` (header, top right)
opens a modal dialog with To, Subject, Survey link and Message (same ids as before);
the badge reads Ready, Link needed or Check. Saved as you type through
lib/settings.mjs (unchanged; no ticket or customer data). Step 5 shows a summary
(`#draftSummary`) and `#editDraftInline`; Forget saved survey settings moved into the
dialog. A download blocked by a text problem opens the dialog focused on that field;
recipient problems (none confirmed, over 500) do not. Phones: the dialog fills the
frame. Tests: verify-survey (badge, dialog opens at the link field, Escape returns
focus, summary, corner button after reload) and verify-survey-phone (draft set up
first from the corner before any file, then used in step 5).

## Pre-selected unique proposals and Confirm all — 2026-12-14 (Claude)

Owner (testing real files): "how come it doesn't match?" It did: every row was a
Unique proposal, but nothing was pre-selected, so each needed a pick and a
Confirm. Owner chose: pre-select unique proposals and add "Confirm all unique
proposals" (count in the label, asks first, skips duplicate ticket IDs and rows
already decided). Ambiguous, suggestion, review and no-match rows are unchanged.
Checked locally on the owner's files (counts only; files not stored or
committed). Tests: verify-survey (pre-selection, Reset then Confirm asks for a
person), verify-survey-phone (only unique rows pre-selected, Confirm all = 2).

## Phones and name-only matching — 2026-12-14 (Claude)

Owner: optimise for phones; match by name only; the directory has two columns,
Name and Email.
- Name only: `fields.directory` is Name and Email; the BMC Customer Company and
  Department are no longer mapped (lib/match.mjs unchanged: missing fields are
  empty, so no company/department evidence). Template CSV and fictional
  directory are two columns; the review shows the chosen person's email.
- Phones (≤760px): both panels have a big Choose button and accept drops
  (the BMC panel is now a drop zone too); encoding, worksheet, header row and
  columns fold into "File settings and columns" (open when a required column
  is missing or the sheet cannot be read, always open on wide screens);
  44px targets, 16px fields, full-width actions; review rows become cards
  with labelled parts and a 2×2 decision grid. Dark-mode overrides in
  src/unified/embed-theme.css.
- Tests: new `npm run verify:survey-phone` (390px light, 360px dark, by
  touch); verify-survey and verify-unified updated for two columns and the
  BMC drop zone.

## Bug check of the survey in /app/ — 2026-12-14 (Claude)

- Fixed: a rejected file (wrong type, locked/broken .xlsx, too large, CSV that
  cannot be decoded, on either panel, by picker or drop) used to clear the
  loaded file, its mapping, the review and all confirmations before failing.
  `importFile` now reads and checks first and replaces only on success; the
  encoding retry does the same. The panel says "Still using …". This reverses
  the earlier verify-survey expectation that a broken drop empties the
  directory mapping (updated; owner can ask to restore the old behaviour).
- Fixed in the shell: on phones every /app/ section scrolled sideways (see
  docs/merge/HANDOFF.md).
- Checked and fine inside /app/: template download, EUC group scope and
  remembered ticks (non-EUC ignored), directory drops (CSV, Excel with cover
  sheet and title rows, two files, wrong type, fake .xlsx), drops on the BMC
  panel ignored, Excel ticket dates, picker re-selecting the same file name,
  pagination and filters, ambiguous date order, unmapped group column, BCC-only
  .eml download from the frame, state across tabs, clear, reload, dark-mode
  contrast, 400px width.

## Customer directory uploads — 2026-12-14

The directory panel accepts a file from the picker or a drop. It shows the
filename, import errors and row count next to the button. Excel directory
imports look for both headings across sheets before falling back to manual
mapping. The survey browser check exercises both routes and malformed files.

## EUC customer survey — 2026-12-14

Survey review now requires an Assigned Group mapping and an explicit EUC
selection. The recognised names are EUC, NCC_EUC and NCCS_EUC (case insensitive).
Old All and non-EUC selections cannot expand the scope. The resolved day,
recipient confirmation and BCC-only draft rules are unchanged. The existing
WhatsApp image discrepancy is tracked below. Use the clean local build for
a before/after comparison without updating the recorded images.

## 2026-12-14

The directory panel links to a blank UTF-8 CSV. The survey browser check downloads it, fills a fictional row and verifies all five mappings. Keep the CSV in the stage-pages list.

## Resolved-day scope, groups and BCC draft — 2026-11-26

Owner instructions (Claude, branch `integration/unified-app`, not on `main`):
- Survey tickets: status exactly Resolved, Resolved date on one chosen day
  (default: the latest Resolved date in the export). Closed is NOT included.
- Groups: tick Assigned Group values from the export (null = All, [] = none,
  which blocks matching). Without a mapped group column, all groups.
- Output: one unsent Outlook draft, confirmed recipients in BCC, as .eml and a
  Classic Outlook .ps1 helper (Save + Display, no Send).
- Remember draft text, survey link, To line, group ticks and date order in this
  browser. No customer or ticket data is stored.

Code: `lib/scope.mjs` (status rule, day parsing incl. Excel serials and
day/month order detection, group counts), `lib/draft.mjs` (.eml/.ps1, BCC,
de-duplication, link check, 500-recipient cap), `lib/settings.mjs` (the only
storage), `app.mjs` (new mappings, raw XLSX values for the Resolved date,
matching on in-scope rows only, draft section), `index.html`, `style.css`.
Tests: `test/scope.checks.mjs` (8), `test/draft.checks.mjs` (7),
`scripts/verify-survey.mjs` (updated: XLSX/CSV flows now carry Status and
Resolved Date; new scope, draft and storage checks).
Not yet verified: opening the .eml and running the .ps1 in real Outlook (the
owner must check with test addresses that BCC is kept and nothing is in To).

## 2026-11-20

## Corrections after Claude review of 9fd8046

Owner supplied Claude’s review summary and authorized fixes. The full review was
not pushed by Claude; its local commit e6294c1 is not available here. No attempt
was made to overwrite Claude’s branch. Summary and implemented corrections:

- V1/V3: short near-namesakes are shown; an exact result with competing candidates
  is Review required, and tied weak candidates are Ambiguous. No auto-confirm.
- V2: cache once per name/company/department while retaining per-row decisions;
  background worker keeps UI responsive and supports cancellation/replacement.
  Limits are 100,000 rows/file, 20 MiB/file and 50 million unique comparisons.
- V4: narrowly normalise company legal suffixes and IT/HR expansions; retain genuine
  company/department contradictions for review.
- V5/V6: common invisible characters, punctuation, Latin letter variants, and
  reordered/compact supplied aliases produce explainable proposals.
- V7: explicit Windows-1252 selection and readable decoding errors; ignore empty
  trailing columns; choose usable sheets; show actionable import status.
- V8–V11: stricter email syntax, single display-name mailbox extraction, case-insensitive
  duplicate ticket IDs, source row offsets, persistent per-row search text.

Validation: 13 survey regression groups, 61 main tests, typecheck/build. Browser
flow additionally checks Windows-1252, preserved search text, 12,000 ticket rows
against 5,000 directory records, background matching cancellation, and data clearing.
The scale fixture repeats a requester; it does not establish worst-case performance
for 12,000 distinct requesters. Real customer data and mail delivery remain untested.
All confirmation and matching-only constraints remain in force.

## Original release


Owner authorized building the matching-only first release and committing directly
to main, followed by Claude review before user interaction testing. Work starts
from main 0cd198b; the daily/monthly feature branch is not merged or changed.

Implemented:
- Separate /customer-survey/ static page, staged by the existing Pages workflow.
- CSV/TXT UTF-8 and BOM UTF-16, comma/semicolon/tab parsing; XLSX sheet and header
  selection using the repository's existing SheetJS mini distribution/licence.
- Explicit requester/directory mapping, optional company/department/aliases.
- Directory validation, exact duplicate collapse, same-name and shared-email flags.
- Tiered explainable suggestions, multilingual preservation, conservative partial/
  initial/spelling matching and reverse-collision checks. No scores or auto-confirm.
- Per-source-row confirmation/exclusion/no-match/reset and full-directory search.
  Invalid directory records cannot be confirmed. All input/mapping changes clear
  prior decisions; candidate changes clear the affected confirmation.
- Confirmed-recipient preview, fictional samples, pagination, Clear all data.
- No storage writes, network matching, survey sending, drafts or recipient exports.

Deliberate first-release boundaries:
- No stable-ID mapping yet, no group-wide decisions or saved mappings.
- All ticket rows are reviewed, regardless of status/date. Duplicate ticket IDs
  are flagged and retained. Eligibility/deduplication for surveys is not yet agreed.
- No cooldown, offboarding/generic-name exclusions or domain allowlist policy yet.
- The actual customer files have not been inspected; confirm headers and requester
  semantics with the owner. This is not validation of matching accuracy on real data.

Validation: seven Node regression groups cover parsing, tiers, ambiguity, aliases,
reverse matches, invalid addresses, repeated tickets, and Unicode. Main's 61 tests,
typecheck and Pages build pass. Browser flow covers samples, confirmation gating,
manual search, invalid emails, hostile text, mapping reset, XLSX sheet/header choice,
clear/reload, no local/session storage writes, and no external requests.
Main dashboard src/ unchanged. Existing daily/monthly publishing step unchanged.

Claude review: done (the request was removed on 2026-12-28). Owner will evaluate interaction after review;
report defects first, with concrete reproduction steps and severity. Do not send
messages/emails or add business rules without owner direction.
