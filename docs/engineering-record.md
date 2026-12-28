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
| All | A ticket listed twice counts once: latest Last Modified Date, then the later row | 2026-12-23 * | readers-agree, reading-rules |
| All | A date typed as text is day first unless the file proves otherwise; the Survey asks | 2026-12-23 * | readers-agree, verify-file-reading |
| WhatsApp | A team is the engineers selected for it, never the group name | 2026-09 | aggregation, business-rules |
| WhatsApp | New leaves out cancelled tickets; Closed needs a Resolved Date of today | 2026-10-08 | business-rules |
| WhatsApp | The breakdown lines always add up to Pending; an unknown status is Pending | 2026-09-10 | business-rules |
| WhatsApp | Feedback numbers start at 0 each day | 2026-12-23 * | verify-whatsapp-setup |
| WhatsApp | A file without activity today gives a warning, not a block | 2026-12-23 * | verify-whatsapp-setup |
| Email | All contracts, or a file without contracts, asks before every export; no contract blocks | 2026-11-26 | verify-export-scope |
| Email | With chosen contracts, the page asks when somebody in To, Cc or Bcc was not confirmed for them in this browser before; after OK not again | 2026-12-25 | known-pairs tests, verify-email-windows |
| Email | Outstanding lists are newest first, optionally grouped by assigned group | 2026-11-27 | verify-pending-order |
| Email | Outstanding = every status except Closed, Resolved and Cancelled, as at the export | 2026-11-18 | report tests |
| Email, Survey | No Classic Outlook .ps1: company PCs block downloaded scripts | 2026-12-17 | verify-export-scope, verify-survey |
| Email | The .eml is the first way into Outlook, Classic and New; outstanding and monthly reports carry the Excel details in it. Pasting stays as the second way | 2026-12-28 | verify-eml, eml-file tests |
| Survey | Status exactly Resolved, Resolved date on one day, only ticked EUC groups | 2026-11-26, 2026-12-14 | scope checks |
| Survey | Names only. A reordered name matches by itself only when the surname moved as a whole; if the surname is not known, three or more words need a check | 2026-12-23 | survey checks, verify-delivery |
| Survey | A name without its middle part (First Last for First Middle Last) needs a check | 2026-12-24 * | recipients checks |
| Survey | One unsent draft, customers in BCC only, at most 500. The tool never sends | 2026-11-26 | draft checks, verify-delivery |
| Email, Survey | Recipients and texts of a window change only through actions in that window. A note offers what another window saved | 2026-12-24 * | verify-email-windows, verify-survey-recipients |
| WhatsApp | Engineers, rules and feedback numbers are one setup for the team: another window's change is used here at once | 2026-12-23 * | verify-whatsapp-setup |
| Shell | Five quick clicks on the B in the bar show who started the tool and when, with the owner's full name. It saves and sends nothing and never gets into an image, an email or a file. The privacy check allows this name in that one file only | 2026-12-26 | verify-shell, check-privacy.test |

\* Recommended by Claude and built in; the owner has not confirmed it yet.

## Mistakes that came back, and what stops them now

| Mistake | Where it happened | What stops it |
|---|---|---|
| The same rule is written three times and drifts apart | Reading files, dates, duplicates (B06, B15, B17 to B19, B25, B26, B31, and 11 more on 2026-12-24) | scripts/test/readers-agree.test.mjs gives 70 odd and 300 random files to the three readers of the pages |
| Something from the previous file, day or window stays | B08, B10, B14, B24, B35 | verify-whatsapp-setup, verify-email-scope, verify-interface |
| A correction brings a worse fault | B24 (two windows) let one window's customer into the other window's report; it was live for a day. On 2026-12-24 a new Add button lost engineers, and a new Cancel lost signatures; the second release review found both before publishing. On 2026-12-25 a cleverer rule for headings read other lists wrongly, four times, until it was taken back, and a correction of the feedback numbers lost them with two windows open | Review by somebody else before publishing, after the last correction and not before it. A new step for the person needs an answer to: what if it is forgotten? |
| A fault is corrected in one tool and stays in another | The same two-window fault stood in the Survey after Email was corrected; the release reviewer found it (2026-12-24) | Both have a check with two windows for two customers now. Before a fault is called corrected, reproduce it in the other two tools and write down the result |
| Success is shown without looking at the result | B01 (Outlook opened, nothing copied), B12 (Closed 0, "clear"), B28 ("…" for ever) | Browser checks read the clipboard, the downloads and the tab badges |
| A test passes and cannot notice the fault | Wrong titles, whole-number dates, only calculations tested. Of 212 deliberate errors, 104 were noticed, 98 were real gaps and 10 harmless (2026-12-24) | Failing test first; `npm run prove` |
| A test compares wording instead of behaviour | The deploy workflow and a settings window: a harmless change failed, a harmful one could pass | Tests run the rule. Text is compared only where the text is the rule |
| Information is lost before the rule that needs it | Three rounds on names (B02): the import joined the name columns. Rounding times to the second made the older of two rows win (2026-12-24, live for a few hours) | verify-delivery follows contact lists from file to Bcc; reading-rules: a value is corrected by a few thousandths of a second or not at all |
| Something the page refuses is kept, and used later | A customer's address in To (Survey) was refused, but saved; the next survey used it. A contact list that could not be used took the confirmations with it | verify-survey-recipients: refuse first, then reload or load the next file, and read the draft |
| A check looks before the page is ready | Charts, a message that comes after another one ("Reading …" before "Could not read …"), .eml downloads (twice): fails once in many runs, and looks like a fault | Wait for the thing itself, never for time. `verify:slow` and `npm run prove` (three copies at once) bring it out |
| Checks that someone must remember to run | Browser checks before 2026-12-23; privacy scans | GitHub and the pre-push hook run them |
| A default is widened without the owner | "new hire" as an Onboarding word | category-keywords test: new defaults may only take matches away |
| A result depends on this machine | Fonts, browser version, speed, a short time limit in the unit tests. On 2026-12-24 only GitHub's run (Chromium 153, other fonts) showed that Try again failed and a text was cut off | recorded-browser.mjs, `verify:slow`, GitHub's run on the development branch: look at it before calling a batch done |

## Methods that found real defects

- **A second calculation.** Figures worked out from the export by separate code, compared for every date.
- **Old against new.** The published version and the change, given the same files; every difference must be
  explained by the requirement. A wider rule may add to what is found today, not replace it: random files with a
  known answer show it (contact lists, 2026-12-25). Whoever writes the rule also writes lists that fit it:
  the reviewer's lists found what 120,000 of the author's did not.
- **From the file to the last byte.** Load both files, press the button, decode the .eml or read the
  clipboard. Checks that stop at a function missed most delivery faults.
- **Real exports, counts only.** On a machine that has them. Print numbers, never names, IDs or text.
- **Deliberate errors** in a throwaway copy: a check that stays green is not a check.
- **A slow computer:** `npm run verify:slow`.
- **Reviewers who did not write the code**, with the requirement but without the explanation.
- **Our own file first.** Before a limit of another program is written down, read what it got as strictly as it may, and try
  again with a corrected file. The .eml was hidden for Classic Outlook for seven weeks; the likely cause was an empty line
  inside its headers, corrected on the first day without anybody noticing what it had done.

## Known limits

- **Not tested here:** real Outlook, Edge on Windows, Firefox, Safari, Gmail and WhatsApp themselves, real
  phones, screen readers. The checks read the links, the clipboard and the .eml byte by byte in Chromium.
  The owner tried the .eml of Email Reports in Outlook on 2026-12-28 and it worked. Nobody has tried one with a Bcc line.
- **Which customer a contract belongs to** is not known to the app. It shows the recipients and the scope;
  the person checks that they fit.
- **Contact list:** one sheet is used. The page says how many addresses stand only on other sheets. When a person has to
  choose the heading row of a new list, the earlier confirmations are gone, as with every new list.
- **Odd contact lists** (Survey), read as before: when the first sheet has a heading for the name or the address that the
  page does not know and a later sheet has the usual headings, the later one is used, also when it is an old list. Below a line about a contact
  person, a table whose address heading is unknown (Work email) is read with the columns of that line. In a workbook
  with several sheets the page names the one it uses.
- **Addresses in Email settings:** quotes around an address ('team@example.com'), `mailto:` in front of it and characters nobody
  sees, or a dot after it, are accepted and go into the message, which may then not arrive. The Survey refuses all of them.
  Correcting it needs care: an address that is refused must be named, also when it was saved earlier.
- **A long subject with a dash or an accent** (over about 45 characters) is one encoded word of more than 75 characters in the
  .eml of Email Reports and of the Survey, which the mail rules do not allow. Python and Go read it; Outlook has not been tried
  (the owner's two test files had 72).
- **People on a hidden sheet** are not found by themselves when a visible sheet has addresses under an Email heading
  (desks), or in its first line. The page then finds no match, and the sheet can be chosen.
- **Tickets:** a file with a title line above headings that cannot be used takes the tickets in use away, as before.
- **CSV:** the Survey needs Windows-1252 chosen by hand for older Windows files; the other two find it.
- **Another spelling of a heading** than the known ones: WhatsApp and the Survey ask for the column, Email
  refuses the file.
- **Open in Gmail** leaves the customers' addresses in the browser history of that computer. Outlook does not.
- **Summary and Description** both in one file: WhatsApp shows the Summary, Email the Description. The figures
  are the same.
- **Survey:** another group tick or day clears the decisions made so far. The page says so, but does not ask.
- **Days follow the clock of the computer** (owner's rule). On a computer set to another time zone, "today" and the
  days of an ISO time with a zone are those of that place. In an Excel cell of the type date the zone is ignored:
  the day is the one that stands there.
- **Text dates in the Survey:** the chosen order (day or month first) is remembered. It is used, and shown, when the
  dates of the next file prove no order or contradict each other. Dates that prove one order are read that way.
- **A customer in To that no loaded list knows** (Survey): saved by an earlier version, or typed in a window
  without a contact list, the address stays until a list with that person is loaded. The last question shows To.
- **A WhatsApp column chosen before 2026-12-25** although the app had found another one must be chosen once more.
  The app does not say so; the old choice replaced the right column of other files.
- **Tickets without a contract** count as one contract in Email's question about recipients: after OK, those of the next
  file go to the same people without a question. In the real exports 8 of 100 tickets have none.
- **A contact whose Name column holds the short name** (John Tan, with Middle Name Wei beside it) matches John Tan
  without a check: the list itself calls the person so. In the real list no row is like that.
- **A ticket listed twice in the Survey** with another status later stays in the review, because every row does. It
  names the other row and its status, and Confirm all leaves it out.
- **Email on a phone:** the message at the bottom touches the left edge of the screen.
- **Engineer Selection by keyboard:** a name that waits for Enter is not added when the page is reloaded or a new
  file is dropped. The page says "press Enter to add", but a screen reader does not read it out. A mouse press
  right after it adds the name, and must be repeated when the page moved.

## Technical debt

| Debt | Cost today | What would remove it |
|---|---|---|
| Three readers of one file, three ways of saving settings | Every rule is corrected three times; tests keep them in step | One shared module for dates, headings and CSV; later for saving |
| No Content-Security-Policy | "Nothing leaves the browser" is tested, not enforced | A strict policy; only Print needs a small change |
| Code that only tests use: the old layout in `renderEmail`, `pendingDiagnostics`, `availableAssignees`, `mappingFingerprint` | Tests of it look like tests of the app | Remove with their tests, one commit |
| Very long lines in the two `app.mjs` | Changes and reviews are harder | Split when a part changes anyway |

- **Privacy check, two gaps found on 2026-12-28:** a real name in a *file name* that a later commit removes, and one put
  in while a merge is resolved and removed right after, are not reported. Current files and normal commits are.
- **`verify-email-windows` failed once, cause unknown** (2026-12-28): 1 of its 28 jobs, on a busy machine, in a reviewer's copy
  with another mistake built in; the message was not kept. It passed in every run since, also slowly and with 24 busy programs
  on four cores. When it happens again: keep the message first.

## Waiting for the owner

| Question | Why it matters | Recommendation |
|---|---|---|
| Is a requester without the middle name of a contact (First Last for First Middle Last) only a suggestion? | One more Confirm for 1 of 391 real requesters; the other way round, another person could be confirmed in bulk | Yes, as built |
| The four choices of batches 2 to 5 marked * above | They are live | Keep |
| Should the names of the .eml and the Excel file contain the contract? | Reports for two customers made on one day have the same names; Windows adds (1) to the second. The recipients would see it in the name of the Excel file | Only when one contract is chosen, and first in the .eml, which nobody else sees |
| Does Outlook add its own signature to the .eml? | The choice "No signature / use email client signature" promises it, and nobody has tried. Without it nobody's name stands below "Best regards," | Try one file; then correct the text of the choice |
| May Email ask the first time somebody gets the tickets of a contract? | Recipients and scope are saved separately: customer A's saved scope and customer B's address can meet at the next visit. Everybody is asked once per contract and recipient after the update | Yes, as built. The commit stands alone |
| Should Open in Gmail stop putting the customers' addresses into the link? | They stay in the browser history of that computer | Keep on a personal computer; copy the list instead on a shared one |
