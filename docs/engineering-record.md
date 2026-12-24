# Engineering record

What stays true between sessions: the owner's decisions, mistakes that came back, how defects are really
found, limits, and what is still open. The story of each change is in
[merge/HANDOFF.md](merge/HANDOFF.md); how we work is in [AGENTS.md](../AGENTS.md). Keep this page short:
correct a line instead of adding a second one.

## Owner decisions in force

A decision changes only when the owner says so. "Checked by" names the test that fails if it is broken.

| Area | Decision | Date | Checked by |
|---|---|---|---|
| All | Ticket data stays in the browser. Real exports never enter the repository | 2026-09 | check:privacy, verify-unified |
| All | Publish only after the owner approves that change | 2026-12-23 | deploy.yml (only `main`), otherwise judgement |
| All | One upload feeds the three tabs; the contact list is uploaded each time | 2026-12-15 | verify-unified |
| All | A ticket listed twice counts once: latest Last Modified Date, then the later row | 2026-12-23 * | reading-rules, report tests |
| All | A date typed as text is day first unless the file proves otherwise; the Survey asks | 2026-12-23 * | verify-file-reading |
| WhatsApp | A team is the engineers selected for it, never the group name | 2026-09 | aggregation, business-rules |
| WhatsApp | New leaves out cancelled tickets; Closed needs a Resolved Date of today | 2026-10-08 | business-rules |
| WhatsApp | The breakdown lines always add up to Pending; an unknown status is Pending | 2026-09-10 | business-rules |
| WhatsApp | Feedback numbers start at 0 each day | 2026-12-23 * | verify-whatsapp-setup |
| WhatsApp | A file without activity today gives a warning, not a block | 2026-12-23 * | verify-whatsapp-setup |
| Email | All contracts, or a file without contracts, asks before every export; no contract blocks | 2026-11-26 | verify-export-scope |
| Email | Outstanding lists are newest first, optionally grouped by assigned group | 2026-11-27 | verify-pending-order |
| Email | Outstanding = every status except Closed, Resolved and Cancelled, as at the export | 2026-11-18 | report tests |
| Email, Survey | No Classic Outlook .ps1: company PCs block downloaded scripts | 2026-12-17 | verify-export-scope, verify-survey |
| Survey | Status exactly Resolved, Resolved date on one day, only ticked EUC groups | 2026-11-26, 2026-12-14 | scope checks |
| Survey | Names only. A reordered name matches by itself only when the surname moved as a whole; if the surname is not known, three or more words need a check | 2026-12-23 | survey checks, verify-delivery |
| Survey | One unsent draft, customers in BCC only, at most 500. The tool never sends | 2026-11-26 | draft checks, verify-delivery |

\* Recommended by Claude and built in; the owner has not confirmed it yet.

## Mistakes that came back, and what stops them now

| Mistake | Where it happened | What stops it |
|---|---|---|
| The same rule is written three times and drifts apart | Reading files, dates, duplicates (B06, B15, B17 to B19, B25, B26, B31) | verify-file-reading gives the same files to all three tabs |
| Something from the previous file, day or window stays | B08, B10, B14, B24, B35 | verify-whatsapp-setup, verify-email-scope, verify-interface |
| Success is shown without looking at the result | B01 (Outlook opened, nothing copied), B12 (Closed 0, "clear"), B28 ("…" for ever) | Browser checks read the clipboard, the downloads and the tab badges |
| A test passes and cannot notice the fault | Wrong titles, whole-number dates, only calculations tested | Failing test first |
| Information is lost before the rule that needs it | Three rounds on names (B02): the import joined the name columns | verify-delivery follows contact lists from file to Bcc |
| Checks that someone must remember to run | Browser checks before 2026-12-23; privacy scans | GitHub and the pre-push hook run them |
| A default is widened without the owner | "new hire" as an Onboarding word | category-keywords test: new defaults may only take matches away |
| A result depends on this machine | Fonts, browser version, speed | recorded-browser.mjs, `verify:slow`, GitHub's run on another machine |

## Methods that found real defects

- **A second calculation.** Figures worked out from the export by separate code, compared for every date.
- **Old against new.** The published version and the change, given the same files; every difference must be
  explained by the requirement.
- **From the file to the last byte.** Load both files, press the button, decode the .eml or read the
  clipboard. Checks that stop at a function missed most delivery faults.
- **Real exports, counts only.** On a machine that has them. Print numbers, never names, IDs or text.
- **Deliberate errors** in a throwaway copy: a check that stays green is not a check.
- **A slow computer:** `npm run verify:slow`.
- **Reviewers who did not write the code**, with the requirement but without the explanation.
