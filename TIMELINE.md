# Project timeline

How BMC Ticket Tools grew from one WhatsApp report page into one browser app with three tools, from the first commit on **9 September 2026** to **28 December 2026**.

This timeline is built from the git history of `main` and the project's handoff notes ([docs/merge/](docs/merge/), [prototype/daily-email/HANDOFF.md](prototype/daily-email/HANDOFF.md), [prototype/customer-survey/HANDOFF.md](prototype/customer-survey/HANDOFF.md)). Dates are commit dates. The short IDs in brackets are commits: `git show <id>` shows each one. As everywhere in this repository, no real names, tickets or customer data appear here; the one exception is the owner's own name on the card behind the B, at the owner's request.

## At a glance

| When | What happened |
| --- | --- |
| 9 Sep | The WhatsApp report generator is published on GitHub Pages |
| 10 Sep – 8 Oct | Report rules settle (Pending, Closed, duplicates, cancelled tickets); new look and dark mode |
| 10 – 23 Nov | Email reports prototype: Outlook-safe themes, Outlook drafts, outstanding, weekly and monthly reports |
| 16 Nov | Personal references removed from the files and the history |
| 20 Nov | Customer Survey matching page |
| 26 – 27 Nov | Merge plan, safety baseline and the unified app; published to `main` |
| 14 Dec | Customer Survey made ready for real use; phone layouts |
| 15 Dec | Claude takes over building and checking; one upload for all three tabs; Codex bug checks |
| 17 Dec | Last bug fixes, visual guide, app at the main address, repository renamed to `bmc-ticket-tools`, clean-up, Classic Outlook `.ps1` removed |

## September 2026: the WhatsApp report

- **9 Sep** The first version is uploaded: a browser-only React and TypeScript app that turns the daily BMC export into the 1800×950 Excel-style report and saves it as a JPEG for WhatsApp (`a1a2d61`, `2476dc5`, `adfaaec`). The GitHub Pages deploy is set up the same day (`713b1a6`, `564ad46`).
  - A red accent theme is tried and reverted to the original look (`942db2b` to `b67973e`); labels and capitalisation are cleaned up (`ca09d33`).
  - **Closed** now means resolved on the report day, by Resolved Date (`1df1ea9`, with a test in `e416433`).
- **10 Sep** **Pending** is defined as every remaining active ticket. The top summary and the new Pending Breakdown both add up to it, and the rule is documented (`e262df5`, `87ba83b`, `36ba5ca`, `6b1cb77`).
- **12 Sep** The app's look is rebuilt to the approved design, with a light orange palette (`c70ca98` to `cb90e1f`).
- **13 Sep** Dark mode toggle, remembered settings and a faster daily import (`83c33b1`, `1800f9f`).
- **17 Sep** Reopened tickets: a duplicate Ticket ID now resolves to its latest row (`dcd97c4`).
- **22 Sep** Pending and closed ticket lists on the dashboard, stacked in one column (`d9a79bd`, `47dcb5b`).

## October 2026

- **6 Oct** Pending tickets grouped by team (`2e297e1`).
- **8 Oct** Cancelled tickets no longer count as New (`51bb2be`).

## November 2026: email reports, the survey, and the merge

### Email reports prototype (its own branch, `feature/daily-pivot-email-report`)

- **10 Nov** A standalone "Daily Pivot & Email Report" page is published at `/daily-email/`, next to the WhatsApp page (`37c305f`, `f360823`).
  - Rich signatures with PNG/JPEG logos embedded in the email (`f102d46` to `4a40c19`).
  - A Classic Outlook helper (`.ps1`) that opens an unsent draft (`ca54ba7` to `8144ef9`).
- **11 – 12 Nov** Import and Outlook fixes: spacing in Excel cells, shared date reading, unknown BMC statuses shown as warnings, and signatures that never lose an edit (`8e25757` to `c21d6c9`).
- **13 Nov** Four selectable Outlook-safe email themes, A to D (`e6f9cfa`). Personal references are removed from the prototype's docs (`4a49874`).
- **15 Nov** An independent review finds 13 bugs in the themes (H1, H2, M1 to M7, L1 to L4). All are fixed with a test each, and the theme tests are hardened (`aba2b64` to `adfa8b5`). Owner decisions: the prototype stays on its branch; it is a skeleton for automation, with a person checking every email before it is sent.
- **16 Nov** Personal data is replaced with made-up names in the files and in the history of both branches, by an owner-approved history rewrite (`497c00f`, `0cd198b`, `d72e0f3`).
- **18 – 19 Nov** Codex builds the Outstanding tickets report, the weekly ageing setup with an Excel attachment, the header logo and the Monthly pending report. Claude reviews each release (findings R1 to R8, W1 to W5, N1 to N4), and all are corrected (`7a2dae9`, `1f503e1`, `4c5d4d5`, `4900232`, `e05128e`).
- **23 Nov** Several contracts can be chosen as the report's customer scope (`3fcc777`).

### Customer Survey

- **20 Nov** The Customer Survey page goes live at `/customer-survey/`. It matches ticket requesters to a customer directory for a person to review, and never sends email (`9fd8046`). After Claude's review, fixes follow the same day: ambiguous names, large exports, older Windows CSV files (`1a74ff4`).

### Merging the three tools into one app (26 – 27 Nov)

- **26 Nov** The merge plan is agreed ([docs/merge/PLAN.md](docs/merge/PLAN.md)).
  - **Phase 0:** test counts, an inventory of everything the browser stores, and "golden" copies of every output of all three tools, so any change in a report would be caught. Rollback tags `pre-merge/main-1a74ff4` and `pre-merge/email-3fcc777` mark the starting point (`50a7120` to `232527f`).
  - A ChatGPT review finds six gaps in the golden checks; they are closed in Phase 0.1 (`15ca475`, `f73be7e`).
  - **Owner decisions D1 to D6:** a fast first version (the Email and Survey pages run unchanged inside the app); separate uploads first; the menu names; the old pages stay until sign-off; live at `/app/`; Claude builds and Codex checks.
- **26 Nov** **Phase 1** merges the email branch and makes the deploy self-contained (`f8336a6`). **Phase 2** adds the unified app at `/app/`: one tool bar, one light/dark theme (`c731b0f`). Claude's bug check fixes B-1 to B-6: frames under the dev server, full or blocked browser storage, a missing page, a dark-mode flash, stray file drops (`8e612de` to `2e23da3`).
- **26 Nov** ChatGPT tests the owner's real export privately and finds RD-01 to RD-04:
  - a customer-scope confirmation on every email export (`4659a9c`);
  - future-dated tickets shown in every outstanding and monthly output (`dcffb97`);
  - a worksheet whose size is recorded wrongly (`b27b4d0`).
  The same day, the Survey gets its Resolved-day scope, group ticks and a BCC-only Outlook draft (`161bcb4`).
- **27 Nov**
  - The header logo appears in every report and theme (`f25fe61`, `40d6e67`).
  - Everything is published to `main`, with the owner's approval (`d7becad`).
  - Standing instruction from the owner: push fixes live once the full check suite passes (`54e6600`).
  - Outstanding and monthly lists become newest first, with optional grouping by assigned group (`7db277d`), and the Report options panel is tidied (`7d1067b`).

## December 2026

### 14 Dec: the Customer Survey, ready for real use

- A blank CSV template, and matching limited to the ticked EUC groups (`b60f08c`, `01a3d33`). Contact lists can be dropped as Excel files, with clear import feedback (`fc5ab6e`).
- A rejected file no longer wipes what is loaded; layouts for phones in all three tabs (`d1f24b3`, `20e1528`, `cff4db8`).
- Matching by name only, with a two-column Name / Email contact list (`20e1528`).
- Clear matches arrive pre-selected, with **Confirm all** (`f4969c8`). The survey email can be edited from a corner button at any time (`26623b3`).

### 15 Dec: Claude takes over building and checking

- The owner hands all building and checking to Claude; Codex becomes a read-only bug checker. The fonts are bundled with the site instead of loaded from Google Fonts (`fcfc23d`).
- A full bug check of the app (`98124e9`).
- The Survey email can open in Gmail in the same browser (`7aa31c4`).
- "Leave this page?" asks first while a file is loaded (`48b3a57`).
- The rollback tags are pushed to GitHub (`804e6d6`).
- **One upload for all three tabs:** "Load BMC export" in the tool bar feeds WhatsApp, Email and Survey at once, with a ✓ or ! per tab (`fb9f632`).
- **Outlook without a script:** the `.ps1` helper did not run on the owner's PC, so "Open in Outlook" now opens a new message directly. Sending is confirmed in the page, and a second bug hunt follows (`32e1aff`).
- **More contact-list formats:** First / Middle / Last Name and E-mail columns; rows with only an email, with the name guessed from the address; a company name after a person's name ignored; and the clear candidate selected by default (`e299180`, `9a2f73d`, `9e0411e`, `033a346`).
- **Daily email lists:** choose which ticket lists the daily email includes (`e17accc`).
- **Codex bug checks:** round 1 finds 12 issues (CX-1 to CX-12), all fixed (`0c3fed7`). Round 2 finds 7 more (CX-13 to CX-19), all fixed (`bbe53eb`).

### 17 Dec: last fixes, the guide, the new address and a clean-up

- **Codex round 3** finds 4 more, fixed (`a61502e`):
  - no address from the contact list may go in the survey email's To line;
  - nothing can be sent while a new file is loading;
  - a failed CSV can't overwrite a newer upload;
  - the draft badge shows a problem correctly.
- **A visual guide** with numbered screenshots of made-up data. The README is rebuilt around it, the three standalone pages move to a "Legacy" section, and the technical notes move unchanged to `docs/` (`3876813`, `aa39e0f`).
- **The app moves to the site's main address**, and the old pages to `/legacy/`. The site's path now follows the repository's name automatically (`e36174e`).
- **Repository renamed** from `bmc-ticket-report-generator` to `bmc-ticket-tools`. The owner did this in the browser, because Claude's and Codex's GitHub access cannot rename repositories. Links switched (`4af08fa`, `803c093`). The old `…/bmc-ticket-report-generator/…` site links stopped working, as agreed.
- **Clean-up:**
  - no "/app/" wording left, and the package renamed (`f322b98`);
  - 13 old branches deleted from GitHub: 10 were fully merged, and 3 held early experiments and alternative versions that were never merged, removed by the owner's decision;
  - leftover local copies and branches removed.
- **License:** the MIT License was added and withdrawn the same day (`59dadd9`, `8d76aff`). The repository has no license, so others may use the tools only with the owner's written permission.
- **Classic Outlook `.ps1` removed** from Email Reports and the Survey (`c8b1fe6`). The owner reported that it did not work, and Codex reviewed it and recommended removing it: company PCs block downloaded scripts. **Open in Outlook** replaces it. The golden outputs lost their 26 `.ps1` files on purpose; every other file stayed byte-identical.
- **18 Dec: the README guide is taken out** while the tools change (`df6e4ec` has the last version).

### 23 Dec: an audit of every tab, and the fixes

- **Audit, investigate only:** 36 findings (B01 to B36), found with made-up files. Real exports were used on one machine only, for counts.
- **Batch 1, published** (`3985fa1`): Outlook opens only after the new report is on the clipboard, the Survey no longer bulk-confirms another person, and a ticket ID copied from an email can be searched in BMC. GitHub now runs the browser checks before it publishes.
- **Names in the Survey, published** (`5e4650c`, `15246c0`): an independent review found that a middle name could still pass for the surname. Owner's rule: when the surname is not known, a reordered name of three or more words is confirmed by hand.
- **Batches 2 to 5, published at the owner's request before their review** (`30cad27`, `32ad22f`, `c46ced1`, `3ef6afe`): the other 30 findings. The three tabs read a file by the same rules, saved choices change only when someone changes them, and problems are shown instead of passing silently.
- **Publishing:** a change now goes live only when the owner says so, normally after their review.

### 24 Dec: a working method, and reviews by others than the author

- **How we work:** the owner asked for the pstack method: failing test first, independent reviewers, proof instead of statements, 13 gates before a task is done. It is in `AGENTS.md`; decisions and repeated mistakes are in `docs/engineering-record.md`.
- **Independent reviews of the live version:** six reviewers found what the author had missed. Most serious: with two Email Reports windows open, one customer's report could open addressed to another customer. The correction of the day before had caused it.
- **Batches 6 to 9, published on 25 December with the owner's approval** (`bb4fbe0`): about 80 corrections in all three tools and in the bar around them.
- **Tests that are tested:** 212 rules were broken on purpose, one at a time; the tests noticed 104. The gaps have tests now, and `npm run prove` repeats this for 196 rules.
- **A second outside review, by another tool:** 21 findings on the version that had just gone live. Seven came with batches 6 to 9 themselves, among them times rounded to the second. All were repeated first; most are corrected in batch 10, a few follow the owner's rules and stay. The deliberate errors grew to 274 by 28 December.
- **A guard against real data:** every push compares the files and commits with the real exports on the machine that has them. On its first day it stopped a push: a made-up name in a test was a real one.
- **28 Dec, a finished email in one file:** the owner got two `.eml` test files, without and with the Excel details, and wrote that the `.eml` works fine. Email Reports now offers it for Classic Outlook too. It had been hidden there since 10 November, most likely because of a fault in the first version of our own file.

## Who did the work

- **September – October:** commits under the owner's GitHub account. The history does not record which tools were used.
- **November:**
  - Codex built most of the email reports (outstanding, weekly ageing, monthly) and the first Survey release.
  - Claude reviewed those, fixed the theme bugs, built the merge (Phases 0 to 2) and the real-data fixes.
  - ChatGPT reviewed Phase 0 and tested the owner's real export privately.
- **December:**
  - Claude builds and checks (from 15 December), and Codex runs independent bug checks.
  - The owner decides, tests with real data on their own PC, and does the GitHub steps the agents cannot: renaming the repository and deleting branches.

## Where things stand (28 December 2026)

- **Live:** BMC Ticket Tools at https://thisisskay.github.io/bmc-ticket-tools/. The legacy pages are at `legacy/whatsapp/`, `legacy/daily-email/` and `legacy/customer-survey/`.
- **Before every publish:** unit tests, type check, build, golden outputs and 23 browser checks on desktop and phone, then the owner's approval. GitHub repeats them, except the exact comparison of the two WhatsApp images.
- **On GitHub:** `main` holds everything. The development branch `integration/unified-app` ended on 28 December and is archived; `main` contains all of its commits. Two rollback tags from before the merge: `pre-merge/main-1a74ff4` and `pre-merge/email-3fcc777`.

## Still open

- **Merge plan:**
  - Phase 3 and Phase 4 (rebuilding the Email and Survey screens natively in React) have not started.
  - Phase 5 is half done: the shared upload is finished, while one "Clear all data" and one settings backup for all tabs are not started.
  - Phase 6 (final hardening, and retiring the legacy pages after the owner signs off) has not started.
- **Batches 2 to 5:** the owner's review of the live version, including four choices listed in docs/merge/HANDOFF.md. One of them is P0-2: a date typed as text, such as 10/11/2026, is read day first unless the file proves otherwise.
- **Survey ideas on hold:** a sticky send bar and a styled confirmation panel.
- **Owner checks:** the Survey draft (`.eml`) in Outlook on the work PC, and an email file with a Bcc line.
