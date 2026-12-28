BATON: Claude — owner handed over all building and checking on 2026-12-15; work queue in "Claude takes over" below (owner, 2026-12-23: publish only after the owner has reviewed and approved the change; this replaces the older standing instruction to push fixes live once the gate passes)

# Unified app merge — handoff

## The finished email for every Outlook — 2026-12-28 (Claude)

`main` is what is live; this section goes there with the owner's approval.

The owner asked whether the report could paste itself into Outlook, so that one click is enough. A web page may not
paste into another program, but an email file (`.eml`, marked as unsent) opens as a finished message. Email Reports
made such a file already and hid it for Classic Outlook. The owner got two test files with made-up data, without and with
the Excel details, was asked to open them in Outlook, and answered: "eml works fine, i will advise the team to
use EML moving forward". Which file, which PC and which Outlook, Classic or New, was not said.

- **Download .eml** is offered for Classic Outlook too and comes first; **Open in Outlook + paste report** stays as the
  second way.
- The `.eml` of an outstanding or monthly report has the Excel details attached: the bytes of **Download Excel details**.
  An outstanding report has none until an age reference date is chosen, and none above 5 MB. The email is made anyway, as
  before, and the page says that they are missing; the box above the buttons names both conditions beforehand.
- The layout is the one of the second test file, byte for byte but for the names of the separators. A test keeps it:
  Outlook cannot run here, so another layout has to be tried there first.
- **Why it was hidden:** the first version (`37c305f`, 10 November) left an empty line inside the headers when Cc or Bcc was
  empty, so a mail program had to show the rest as raw code. `212c45e` corrected that 16 minutes later, but the button
  was hidden (`2a8f265`) and the fault written down as a limit of Classic Outlook (`bb8267a`). Nobody can prove today what
  was seen that day.
- **Long lists:** from about 35 people on, To, Cc or Bcc was one line of more than 998 characters, which a mail program may
  cut. Each address has its own line then, as in the Survey. Shorter lists are written as before.
- **Names:** the `.eml` of an outstanding or monthly report says the day of the report, today when it has none, and also the day
  of the file when that is another one: `BMC_Outstanding_Tickets_2026-12-14_made_2026-12-16.eml`. Daily reports are called as before. All outstanding reports were called `BMC_Outstanding_Tickets.eml`,
  and Downloads keeps the oldest under the plain name. The Excel file inside is called as before.
- **An older date is said at the button.** The box asks for a reference date so that the Excel details come along; it is remembered
  and is an old one from the next day on. The box now says so too, not only the hint beside the date, far above.
- **Independent review, three rounds.** The first (`0d0485d`, CONDITIONAL GO) read 1,732 files with Python and 1,480 with Go without a
  relevant fault. It found the names, and notes that were not true in every state: a signature that nobody had chosen, Excel
  details in a daily report, no caution for New Outlook any more. The second (`a0eb7f8`, CONDITIONAL GO) found those corrected in 108
  states, but the names of several days still the same with a remembered date; that led to the two points above. The third
  (`0a6e246`) said GO: in 54 cases only the box and the name differ, and only with another date. `verify-eml` compares what the
  page says with what the file holds, for every client and report.
- **Left open:** two limits in docs/engineering-record.md (odd addresses, long subjects) and two questions for the owner there
  (contract in the names, signature of Outlook).
- **The Survey** has always offered its `.eml`, without a client to choose. Its label names New Outlook and Outlook on the
  web only; nothing was changed there.
- **Not known:** whether Outlook takes over a Bcc line and adds its own signature, and how it shows a message without a picture
  but with an Excel file. The note on the page asks people to check everything.

## Not a preview any more — 2026-12-28 (Claude), published 2026-12-28

The owner: the live tool is not a preview, so no name may say so. Removed "Unified preview" (bar), "prototype 0.1"
(Email Reports, header), "Pilot implementation" and "Reference project" (Email Reports, footer), and in the README pages every name and
plan of the time before the tools were one app.
The shell check now reads all three tabs and the three pages of their own, with tooltips and labels (U15 to U17). "Report preview" and "Email
preview" stay: they are parts of the tool. The folder `prototype/` keeps its name: the tool never shows it, and the build,
the tests and the links point to it.
An independent review found no other change: 54 exported files the same, the bar the same but for the missing line.

## Before the pause — 2026-12-28 (Claude): everything on `main`

The owner asked to clean up, to put everything on `main` for release and to archive the development branch.

- **Who started the tool:** five quick clicks on the B in the bar open a card with the owner's full name and the day of
  the first version, 9 September 2026 (`a1a2d61`). The owner asked for the full name to be shown there. Own file:
  src/unified/BrandMark.tsx. An independent review (7ce169a) could not break it; images, emails, the Excel file and the
  survey draft were the same as before, byte for byte. The tests also notice when the card saves or requests anything
  (U13, U14). Printing the browser page while the card is open prints the card.
- **Privacy check:** the owner's name also stands in the real exports. It may stand in that one file only, kept in the
  check as a hash. In any other file, or in a commit message, it still stops the push (P01).
- **Removed:** three finished one-off prompts for AI reviews (`CODEX_PROMPT.md`, `CLAUDE_REVIEW.md`,
  `CLAUDE_REVIEW_MONTHLY.md`). Everything else is used by the app, its checks or the notes. The guide scripts stay for
  when the visual guide comes back.
- **`main` is the one branch to use.** It holds every commit of `integration/unified-app`, which is archived.
  To continue later, create the branch again from `main` (AGENTS.md).

## Batch 10: a second independent release review of bb4fbe0 — 2026-12-25 (Claude), published 2026-12-25

The owner had the live version reviewed by another tool (Codex). It reported 21 findings. Each was repeated on
`bb4fbe0` and on `e59b60e` before anything was changed.

| | Finding | Since | Result |
|---|---|---|---|
| 01 | Email: customer A's contract saved again beside customer B's recipients; the next visit exported without a question | batch 8 | Asks before somebody gets the tickets of a contract for the first time in this browser. **Visible change, confirmed by the owner on 2026-12-25** |
| 02 | Survey: a refused customer address in To was saved and used for the next survey | before | Never saved; leaves with its contact list |
| 03 | Survey: contacts came from a hidden sheet although a visible one had another address | before | Visible sheets first; another address for the same name needs a check. In the real list 185 of 907 people have one; 2 of 391 requesters need one more Confirm |
| 04 | Survey: a short name in the Name column matches without a check | before | Kept: the list itself calls the person so. The notes said "every layout", which was wrong |
| 05 | All: times were rounded to the second, so the older row of a ticket could win and 23:59:59.7 became the next day | batch 7 | Read as written; only the few thousandths a program loses are corrected |
| 06 | Survey: forgotten texts came back from another window | batch 6 | Stay forgotten |
| 07 | Survey: a ticket that was cancelled later could still be confirmed by hand | before | Kept (every row can be reviewed), but it now names the status of the other row |
| 08 | Survey: a contact list with a damaged table deleted the confirmations | before | Changes nothing now. The claim in batch 6 was too wide |
| 09 | All: a date that does not exist (01/32/2026) decided how the others are read | before | Ignored as a proof |
| 10 | Survey: the chosen date order is used for the next file | before | Kept: the owner's choice of 2026-11-26 |
| 11 | All: the day follows the time zone of the computer | before | Kept: the owner's rule. Known limit |
| 12 | Email: a heading that stands twice made it choose another sheet | before | Corrected |
| 13 | WhatsApp: an old column choice is gone after the update | batch 7 | Known and on purpose, see below |
| 14 | WhatsApp: an image in the first second after midnight had the day before on it | before | One clock, checked again at the export |
| 15, 16 | Email: a signature typed when none was left, or a new name still in its box, was lost | before | Saved while typing |
| 17 | Survey: an apostrophe in an address blocked another mailbox | batch 6 | Corrected |
| 18 | Two description headings give different text | before | Known limit |
| 19 | A CSV renamed to .xlsx: only WhatsApp reads it | before | Kept. The review said that only Email refuses it; the Survey does too |
| 20 | A unit test failed with `CHROMIUM_PATH` set | batch 9 | Corrected |
| 21 | Survey: a quick second tap in the question was ignored without a word | batch 6 | The page says what to do |

**Independent review** (two reviewers who had not seen the work, on commit 566ae5d; both CONDITIONAL GO). Nothing worse
than the live version for recipients, days or figures. Their findings, each repeated before it was corrected:

| | Finding | Result |
|---|---|---|
| F1, F3 | Survey: with headings such as `Email_Address` the hidden old sheet still won (03), and an unusable list still deleted the confirmations (08) | Such headings count in the first row, where the page takes the columns from |
| F4, F5 | Survey: a workbook with one bad and one good sheet was refused; "Weiming Tan" on another sheet did not disturb "Wei Ming Tan" | Corrected |
| R1, U1 to U4, W1, W2 | Survey: the corrections of F1 looked for the heading row and the sheet in a new way. Four versions each read some odd lists worse than the live one: a line about somebody above the table, two rows of headings, a first person without an address, a later or hidden sheet with marked headings. Real but wrong addresses reached Bcc. Found in rounds 2 to 5, never published | Taken back: a list starts where it does in the live version. Only two things are new. A hidden sheet counts when no other sheet has contacts, that is a heading for the address with addresses below it; when others hold addresses, its people need a check. And when a row below the headings in use is such a row too, with other columns, the people below it need a check and the page names the row. Random lists of the reviewer with a known answer: none is read worse than in the live version, and no wrong address where that one has the right one |
| W3, W5, W6 | Survey: that check took a person called Last, notified by Email, for headings, warned about a contact line below everybody, and took 20 seconds for 100,000 people with "Email" as a value | A row counts as headings only with addresses below its heading; milliseconds |
| W7 | Survey: a title above unusable headings still took the list in use away; a contact person above a wider list was refused | A new list is refused only when none of its heading rows can be read. In 16,000 odd files one that cannot be used was loaded all the same: a remark "Email" with an address further down |
| X1 to X3 | Survey: a column "Preferred contact" with "Email" and real addresses counted as headings; addresses copied from Outlook (with a semicolon) on a visible sheet did not count; people on a first sheet with a title were not compared with those of the later sheet in use | For the list in use, a row with an address in the Email column is a person; addresses with a semicolon count, those inside a remark do not; people of such a sheet are compared too |
| R2 | Survey: a list of statuses beside unusable tickets counted as another sheet of tickets | Corrected |
| E1 | WhatsApp: a feedback number typed in the first second after midnight took yesterday's numbers into the new day | Saved with the day on screen. The first correction lost numbers when a second window had not noticed midnight (round 2, never published): the day now comes with the numbers |
| E2 | Email: Outlook took the recipients after the copy; with a slow clipboard those of a report chosen in between | Taken before the copy |
| E3, E4 | Email: with full browser storage the new question came before every export; a wrong OK could not be taken back | The answer counts for the visit; Clear saved scope takes it back |
| E5 | Email: tickets without a contract count as one contract in the question | Known limit, for the owner to know |
| | Text typed in Email settings is dropped without Save settings | As the README says |

**Published:** the owner approved it, with the new question in Email, and `main` was fast-forwarded from `bb4fbe0` to
`1247b70`. GitHub built it, passed all 22 browser checks and deployed that commit on 2026-12-25 at 21:41 Singapore time
(run 51793591693). To go back: `bb4fbe0`.

**Live site, checked by another tool** (ChatGPT's browser, Chrome 159 on Windows, 2026-12-25 22:06 to 22:18 Singapore time,
fictional data only): 14 steps passed, 0 failed, 2 blocked. All three tools with their expected figures, the question in
Email with OK, a second copy, another recipient and Cancel, copying on Windows, and all tabs at 390 px. Blocked were the
two addresses that show the version (that browser refuses script files). The question itself shows it: the version
before does not have it.

**Last verdicts:** Email, WhatsApp and the shell GO after round 3 (c1d0fea), on the condition that the owner confirms the
new question in Email (01), which happened. Survey and dates GO after round 7 (2e0a53b); the only code after it is one line that the
reviewer proposed and tested.

**Checked on 22538fa:** the complete suite (278 WhatsApp and script tests, 82 Survey, 196 Email, 5 recorded outputs with the
images in Chromium 153, 22 browser checks, no real data), the 22 browser checks at the speed of a slow laptop, and GitHub's
run 51789143476 (build and browser checks). Every new or changed rule has a deliberate error that the tests notice.
Real exports, counts only: the WhatsApp and Email figures are equal to the live version on all 2,216 dates of seven files
(566ae5d; the code that calculates them has not changed since), and the contact list is read from the same sheet and row.
Not checked: see Known limits in docs/engineering-record.md (real Outlook, Edge on Windows, phones).

**One expectation changed:** verify-survey wanted a refused To address to be remembered after a reload. It now wants
it not to be; everything else in that test is kept.

## Independent review of the live version, and batches 6 to 9 — 2026-12-24 (Claude), published 2026-12-25

Batches 2 to 5 went live before anybody else had looked at them. Six reviewers who did not write the code
(Survey, WhatsApp, Email, architecture, interface, tests) then got the owner's rules and the code, not the
explanations. Every finding was proven by a run and repeated by the lead.

**Published:** the owner approved it, and `main` was fast-forwarded from `e59b60e` to `bb4fbe0`. GitHub built it,
passed all 22 browser checks and deployed that commit on 2026-12-25 at 05:17 Singapore time (run 51668036755).
GitHub does not compare the WhatsApp images exactly; that was done here with the recorded Chromium 153. To go
back: `e59b60e`.

**Serious, and live from 2026-12-23 until then:** with two Email Reports windows open, one window took over the
recipients that the other one saved, so the report of customer A could open addressed to customer B. The
correction for B24 of the day before had caused it.

| Batch | What it corrects |
|---|---|
| 6 Survey | Who may become a recipient without a check: equal letters with other word ends, characters nobody sees, a name without its middle part; contact lists without headings, with an empty first column or a second sheet; addresses in To; unfilled placeholders; texts at their limit; a file that cannot be used changes nothing (one case was missed: batch 10, 08) |
| 7 WhatsApp | No report while a column is missing or an engineer is in two teams, by any road; a column picked once no longer replaces the right one later; settings files apply completely or not at all; typed rules are kept; which sheet is used; tickets whose date cannot be read are named |
| 8 Email | Two windows (above); saving the scope; "at export" when any row of the file is later; the question names To, Cc and Bcc and starts on Cancel; the monthly date after midnight; settings files; signatures from Outlook |
| 9 All | A section that does not arrive says so after 20 seconds and can be tried again; the reason for a "!" is readable at every width; first screen 69 KB of scripts instead of 200; Email reads workbooks with the library the page already loads; only the deploy job may publish, and never an older commit |

**For the owner to confirm:** a contact with a middle name (Muhammad Hafiz Bin Ismail) and a requester
without it (Muhammad Ismail) are only a suggestion now, unless the Name column itself holds the short name. In the real
files this adds one Confirm for 1 of 391 requesters. The commit stands alone. The four choices of batches 2
to 5 below are still open too.

**Works differently on purpose:**

- WhatsApp and Email refuse a CSV whose rows would be read from the wrong columns: text after a closing
  quotation mark, or more values than headings.
- Outlook gets the copied Bcc list with semicolons, Gmail with commas.
- An imported settings file with an unknown or damaged value is refused as a whole.
- WhatsApp: a column chosen in the published version although the app had found another one (Closed Date
  instead of Resolved Date) must be chosen once more. Such old choices replaced the right column of other
  files. The owner's exports have one column for each, so nothing changes for them.
- WhatsApp asks before Clear and Use BMC suggestions remove names. Looking through the closed list of engineers
  with the arrow keys no longer adds every name on the way.
- What another window saved is offered, not taken over: the recipients in Email, the draft in the Survey.
- Find name matches in the Survey asks before it clears decisions.

**Release review, round 1** (a reviewer who had seen none of this, on commit 646024a): CONDITIONAL GO. The
serious fault above is corrected; 3,000 random files, 3,000 outstanding reports and 21,499 name matches gave no
wrong figure and no wrong person. Its findings:

| | Finding | Result |
|---|---|---|
| 1 | Two Survey windows: the draft written in one replaced the draft of the other, so customers of one survey could get the texts of another. The fault that batch 8 had corrected in Email only | Corrected, with a check for two customers |
| 2 | Two Email windows: correcting only the greeting took over the recipients that the other window had saved | Save settings asks first and names both. Cancel puts this report's own settings back, except what was typed |
| 3 | WhatsApp: an old column choice is gone after the update and nobody is told | Above, under "on purpose" |
| 4 | Survey: Find name matches deleted every decision without asking | Asks, as Clear all data does |
| 5 | Email and Survey did not say that the tickets come from a hidden sheet, or that another sheet has some too | Both say so, as WhatsApp |
| 6 | Survey: a group tick that could not be saved was not mentioned | Mentioned |

**Release review, round 2** (the same reviewer, on commit 0eb8e35): CONDITIONAL GO. Findings 1, 2, 4, 5 and 6 above
are corrected. 40 outputs of two working days, 16 files as WhatsApp images and 20 Outlook links are equal to the
published version, apart from the semicolons above; 1,200 random files and 2,672 name matches without a fault.

| | Finding | Result |
|---|---|---|
| 1 | WhatsApp: an engineer who was chosen, but not confirmed with the new Add button, was not in the report and nothing said so | Choosing is enough again, as published. The button is gone |
| 2 | Email: a signature written just before Save settings was lost when the question about recipients was answered with Cancel | It stays a change that is saved, also when storage was full |
| 3 | WhatsApp: the old column choice (finding 3 above) | Unchanged, for the owner to know |
| 4 | Four sentences in the documents that the program does not keep | Corrected |
| 5 | A browser check that failed on slow computers | Corrected |

Findings 1 and 2 came from corrections of this same day and were never published.

**Release review, round 3** (the same reviewer, only the corrections of round 2, on commit 3d9085a): GO. 57 random
sequences with two Email windows lost no signature and changed no recipients without a question.

| | Finding, all of them low | Result |
|---|---|---|
| 1 | WhatsApp: a name reached with the keyboard waits; after a reload or a dropped file it is not in the team and nothing said so | The page says "press Enter to add" while a name waits. The rest is a known limit |
| 2 | WhatsApp: the waiting name is added on a mouse press, the page moves, and the press can miss its button | Known limit: nobody wrong is added, a second press works |
| 3 | WhatsApp: typing "chen zed" could add Chen Test too, because of the space. As published, which adds three | Corrected |
| 4 | A browser check read too early after Escape and failed 7 of 23 times on a busy computer | Corrected: 12 of 12 with three at once |

Opening the list with the arrow keys and letters, so that nothing has to wait, was tried and dropped: the browser
then uses only the first letter of a typed name, which would mark the wrong engineer.

**Release review, round 4** (the same reviewer, the corrections of round 3, on commit aa177d6): GO for the whole
release. One low remark, a known limit now: a screen reader does not read the new hint out.

**The audit's small points that nobody had verified (2026-12-23), now all checked:**

| Tool | Confirmed and corrected | Confirmed, left as it is | Not a defect |
|---|---|---|---|
| Email | Clear saved scope kept two options; a message about a cancelled export vanished; imported recipients were not checked; full browser storage; more than seven ticket types; signatures from Outlook | | "Review the groups" could not be satisfied (closed in batch 2) |
| Survey | Bcc copied with commas; unknown placeholders went out as typed; contacts stayed in memory after Clear; messages cut at 5,000 characters; the page now says when a contact stands only on another sheet | Some name forms (Bte and Binte, Mohd) find no suggestion: 2 of 391 real requesters | |
| WhatsApp | A comma split a name in the Advanced box; "export completed" stayed | | Contract 000123 keeps its zeros |
| All | Small grey text; upload buttons that the keyboard could not reach | | |

**Checked, batches 6 to 9:**

- `npm run check`: 270 WhatsApp and script tests, 189 Email tests, 74 Survey tests, 5 groups of recorded outputs
  and 22 browser checks. The same on GitHub with Chromium 153, and all 22 browser checks as on a slow computer.
  Two failures of verify-whatsapp-setup on the way, both explained by a measurement. In a slow run while the reviewer
  kept every processor core busy, an image took more than 10 seconds (9.7 at 15 times slower). On GitHub the check
  exported between the new date and the new feedback numbers, up to a second apart, and the message about the image
  was taken away, as it should be. It waits for both now: 24 of 24 moments, before 22 of 24.
- `npm run prove`: all 196 deliberate errors are noticed (in several runs; the parts changed last on the final code).
- Real exports (counts only, this machine only): seven files. WhatsApp and Email figures equal the published
  version on all 2,216 dates; the Survey finds the same tickets, days and names.
- Recorded outputs that change on purpose: BASELINE.md, field by field. No image changed.
- Random sequences with two windows: Email 1,200 steps, Survey 168 steps, no wrong customer and nothing lost.
- **Not checked:** real Outlook, Gmail and Edge, a real phone, a screen reader, printing on paper.

## Bug fix batches 2 to 5 — 2026-12-23 (Claude), live before the owner's review

Owner: "can you fix all of them for me?", then "make it go live, before i review it, then i will
tell you what to fix". So the 30 findings left from the audit are fixed and published, and **the
owner's review is still to come**. This was a decision for these batches; the rule on line 1
stays for everything else. Each batch has one commit with failing tests and one with the fix, so
it can be reviewed or reverted by itself. The version before it is `90029c1`.

| Batch | Commits | Findings |
|---|---|---|
| 2 Email scope and dates | `bce1b4c`, `30cad27` | B05, B08, B09, B20, B24 |
| 3 WhatsApp silent errors | `4318b02`, `32ad22f` | B03, B04, B10 to B14, B16, B24 |
| 4 Reading the file | `b675670`, `c46ced1` | B06, B15, B17 to B19, B25, B26, B31 |
| 5 Smaller findings | `47e8865`, `3ef6afe`, `918b971`, `d593d1f` | B27 to B30, B32 to B36 |

The commit messages say what changed per finding. The reading rules that the three tabs now
share are in docs/whatsapp-report.md, "How the file is read".

**Four choices for the owner to confirm.** They were open, so the recommended answer is built in:

1. WhatsApp feedback numbers start at 0 each day.
2. When a ticket is in the file more than once, the row with the latest Last Modified Date counts.
3. WhatsApp warns when the export has no activity today. It does not block.
4. A date typed as text, such as 10/11/2026, is read day first unless the file proves otherwise.

**Works differently on purpose:**

- B03: a required column with a heading the app does not know must be chosen once. A choice
  saved by an older version may be asked for once more.
- B09: a chosen group that the file does not have stops the outstanding and monthly export and
  is named; unticking it clears that. The daily report keeps the group and shows a notice.
- B12: WhatsApp needs a Resolved Date column, as Email does.
- B13: Closed, Resolved and Cancelled are fixed words. Words added to Closed count everywhere.
- B14: filters clear with each new file. Feedback in a backup from another day is left out.
- B31: a required heading that appears twice is refused by Email; WhatsApp asks which one.
- B36: a keyword is a whole word. A shortened keyword of your own, such as "offboard", no longer
  finds "offboarding"; type each word you mean.

**Checked:**

- New browser checks: verify-email-scope, verify-whatsapp-setup, verify-file-reading and
  verify-interface. `npm run verify` runs all 16, and GitHub runs them before it publishes.
- Every new check failed on the code before its fix, except guards for what already worked.
- One older expectation changed: daily-sections.test.mjs now expects quotation marks inside a
  value to stay, which is stricter. The changed golden records are listed in BASELINE.md.
- Real exports (counts only, this machine only): seven files, 5,000 to 7,000 rows. All WhatsApp
  and Email figures equal the published version on every date, and no new notice appears.
  Two closed service requests are no longer categorised, by B36.

**Limits:** the Survey refuses a CSV with a quotation mark inside a value, and keeps every row of
a repeated Ticket ID (Confirm all skips them). Email reads comma-separated CSV only. Real Outlook
and Edge are untested. GitHub compares only the format and size of the two WhatsApp images.

## Surname not known: reordered names need a check — 2026-12-23 (Claude)

Built in `15246c0`; the owner reviewed it, including the changed tests and the one golden
record, and approved publishing it the same day. Owner's rule: "When the
surname cannot be reliably established and a name contains three or more words, any reordered
name must require individual manual confirmation."

- **What changed (lib/match.mjs only):** without a known surname, words may change places only
  when both names have at most two words (`orderIsFree`). Same order, two words and a known
  surname match as before. The rule covers one Name column, guessed names, the part before a
  company, aliases, and rows whose name columns do not show the surname.
- **Other ways in, now closed:** an address that joins words (`john.weitan@` for "Wei Tan
  John"), and swapped words that spell the same without spaces ("Li Lili" / "Lili Li"), which
  counted as different spacing. The second also applied with a known surname.
- **Words are counted as written** (`writtenWords`): "O'Neil" and "Mei-Ling" are one word, so
  "O'Neil Pat" still matches "Pat O'Neil". Written with a space ("Mei Ling") it is three words.
- **Shown:** the person stays listed, and the reason says that the contact list does not
  clearly show which word is the surname. One candidate is a Suggestion; several are Ambiguous
  or Review required. None of these is part of Confirm all.
- **Real contact list (counts only):** 260 of 391 requester names were bulk-confirmable, now
  242. The 18: 17 from one Name column and 1 guessed from an address.
- **Tests:** six new unit tests, and verify-delivery follows three kinds of contact list
  from both files to the Bcc line. Older expectations that allowed one word to move were
  changed to the rule. One golden record changed (BASELINE.md).
- **Separate task, not started:** let the WhatsApp image check choose its browser (Chromium 153,
  as recorded). This machine's default is now 158; all eight images are byte-identical in both.

## B02 regression: the surname comes from the Last Name column — 2026-12-23 (Claude)

An independent review found it in the published `e6071db`. Fixed in `5e4650c`; the owner
reviewed the findings and approved publishing the same day ("Publish B02 correction").

- **Defect:** for First John, Middle Wei, Last Tan, the requester "Wei Tan John" was a Unique
  proposal, so Confirm all could put the wrong person in BCC.
- **Root cause:** `directory()` joined First, Middle and Last Name into one string and dropped
  which words are the surname. `surnameMoved()` then accepted a word moved from either end.
- **Fix (lib/match.mjs only):** `surnameWords` keeps the surname as `entry.surname`, and
  `otherOrders` moves exactly those words, together, from the end where they stand. It applies
  to the name and every alias. Rows listed twice keep the surname from either copy; if the
  copies disagree, only the same order is unique. A company name that spilled into the columns
  is not a surname (matches as before).
- **Same family, also fixed:** a name guessed from a four-part address could have two words
  moved (its aliases were moved a second time). The old text "Surname at the other end and
  different spacing" claimed what the tool had not checked; it now says the words are in a
  different order.
- **Now also unique, by the owner's rule:** a surname of several words moved as a whole
  ("Dela Cruz Maria Luz" for Maria / Luz / Dela Cruz). It used to be a Suggestion.
- **Tests:** five unit tests and two browser runs (`surname`, `surnameApp` in verify-delivery,
  files to the Bcc line), committed first and failing on the published code. Goldens unchanged.
- **Then open, since decided by the owner:** names whose surname is not known; see "Surname not
  known" above.

## Bug fix batch 1: wrong person or wrong report — 2026-12-23 (Claude)

Owner: "Fix batch 1", after an investigate-only audit (36 defects, B01 to B36; this batch
is B01, B02, B07, B21, B22, B23 plus the automatic browser checks). Built in `3985fa1`; the
owner approved publishing it the same day ("Publish batch 1").

- **B01, Email: the previous report could be pasted.** The scope question was a native
  `confirm()`. Browsers allow a clipboard write for only about 5 seconds after a click, so
  reading the question for longer made the copy fail while Outlook still opened. The
  question is now in the page (`#scopeDialog`, `askScope`), so OK is a fresh click.
  Outlook opens only after the copy has worked (`writeReport`, 4-second limit); otherwise
  a message says why. A new file or a changed report cancels an open question.
- **B02, Survey: another person could be confirmed in bulk.** Any word order used to count
  as the same name. Owner's rule: only a surname moved from one end to the other
  (`surnameMoved`, lib/match.mjs). Every other order is a Suggestion, and a name with two
  such readings is Ambiguous. One older test expected the wide rule and was corrected:
  for John Wei Tan, "Tan John Wei" is unique and "Tan Wei John" is a Suggestion.
- **B07, Email: hidden characters inside ticket IDs.** IDs over 14 characters (SRV) got an
  invisible break, so a copied ID was not found in BMC. The Ticket ID column is now exempt
  (`ticketTable`); the table stays 736 px and the ID stays on one line.
- **B21, Survey:** the second click of a double-click no longer confirms the next row.
- **B22, Survey:** the "customer in To" guard now reads addresses with an apostrophe
  (`addressesIn`, lib/draft.mjs).
- **B23, Survey:** step 5 and every send question say how many tickets are undecided and
  not included.
- **Browser checks before publishing:** `npm run verify` (scripts/verify-all.mjs) runs every
  `scripts/verify-*.mjs`. deploy.yml has a `browser` job, and `deploy` needs `build` and
  `browser`. GitHub's fonts differ, so there `SKIP_IMAGE_GOLDENS=1` compares only the
  format and size of the two WhatsApp images; the exact comparison stays local. The job's
  steps passed in a clean copy here; the first
  run on GitHub (`f6690a8`) passed 11 of 12 and published nothing. verify-header-logo did not
  wait for the settings import, so on a slower machine the import finished after saving was
  allowed again: a fault in the check, not in the app. Slowing every file read by 40 and
  150 ms showed the same weakness in outstanding, weekly, export-scope, unified and survey;
  all six now wait until the page has read the file. After `setInputFiles`, always wait for a
  sign that the new file was read, never for something the old file already shows.
- New: verify-delivery (B01, B02, B21, B22, B23), test/ticket-id-text.test.mjs (B07). Each fix
  was undone in turn to confirm that a check fails without it.
- Goldens: two reason texts in `survey/match.json`, noted in BASELINE.md. Nothing else.
- Left as it was: a guessed `john.tan2@` still reads as John Tan, and names that differ
  only in spacing ("Li Na" / "Lina") stay unique when there is no other candidate.
- Not tested: real Outlook and Edge. Batches 2 to 5 of the audit: see the section above.

## README guide taken out — 2026-12-18 (Claude)

Owner: "Remove the guide at the front first", because the tools may change (the owner may
be able to export customer email from BMC, for a weekly NCC ageing report). The README now
has the app link, daily routine, Privacy, Legacy and developer sections only; the
step-by-step guide, troubleshooting table and `docs/guide/img/` are removed. The last
version is at `df6e4ec`; `scripts/guide/capture.mjs` stays to retake the screenshots
(docs/development.md, "Guide screenshots (paused)"). The owner's private Claude guide
page and PDF are separate and unchanged.

## Classic Outlook .ps1 removed — 2026-12-17 (Claude)

Owner: "the download classic outlook draft .ps1 doesnt work, should i remove it?" Codex
gave a read-only opinion and recommended removing both downloads; the owner chose
"Remove both". Main reason: company PCs block downloaded scripts, so the helper could not
run where the tools are used. Codex's notes on the scripts, for the record (not fixed;
the scripts are gone): PS-01 curly apostrophes broke `psQuote`; PS-02 a failed `.msg`
save skipped `Display()`; PS-03 `Attachments.Add` ignores the display name for HTML, so
the attachment got a temp-file name; PS-04 the draft was saved before the attachments
were added; PS-05 the troubleshooting text claimed more than the script could know.

- Survey: the "Classic Outlook draft helper (.ps1)" button (`#downloadPs1`) and its hint
  are gone (index.html), as are `renderSurveyPs1` and `psQuote` (lib/draft.mjs);
  `downloadDraft()` builds only the `.eml`. Send buttons: Open in Outlook (desktop app),
  Open in Gmail, Download .eml, Copy BCC addresses.
- Email Reports: "Download Classic Outlook draft (.ps1)" (`#downloadClassic`),
  `lib/classic-outlook.mjs` and `workbookAttachment()` are gone. Classic Outlook shows
  Open in Outlook + paste report, Copy formatted email and Download .html (`.eml` stays
  hidden for Classic, as before). The Classic note says to attach **Download Excel
  details** yourself for outstanding and monthly reports; that file used to ride along
  in the script.
- Tests: the `.ps1` tests are removed; "BUG 6" (commas and new lines become semicolons)
  now tests the Open in Outlook link (`mailtoUrl`). test:survey 38 pass; test:email 150
  pass (was 152).
- Browser checks assert the buttons are absent: verify-survey (`#downloadPs1`),
  verify-export-scope, verify-outstanding and verify-weekly (`#downloadClassic`).
  verify-unified's delivery list and the guide script's markers no longer include them.
- Goldens, intentional change (BASELINE.md has the note): the email group no longer
  records `.ps1`. Recorded to a separate folder and compared: the 26
  `email/core/*/*.ps1` files removed, nothing added, every other file byte-identical,
  `matrix.json` equal to the old one minus the `ps1` field in all 507 entries.
  `golden:check --skip-visual` passes (survey 4, email 88, storage 2, whatsapp-data 9).
- Docs: README (Email step 4, Survey step 8 numbering, a troubleshooting row, and a new
  "attach the Excel yourself" line in the monthly and outstanding steps), both tool
  READMEs and the survey AGENTS.md.
- Screenshots retaken: e03, e04, e05, e07b, e08b, v07 and v08 changed (the others were
  identical apart from JPEG noise and were kept as they were). The page footers in them
  now show the new repository name too. `scripts/guide/capture.mjs`: without the `.ps1`
  button the e04 tool bar fits on one row, and marker 2 landed on the "Email client"
  label; four extra spots (inside the top and bottom corners) are now tried last, so
  markers that already sat clear keep their place. The script now prints a WARNING when
  a marker covers visible text (text cut off with "…" does not count), instead of a note
  only above 200 px².
- An `.eml` that carries the Excel file as an attachment: built on 2026-12-28, see above.

## New addresses and site name — 2026-12-17 (Claude)

Owner chose "new site name" (old links may stop working): the app moves to the site's main
address, the three standalone pages move under `/legacy/`, and the repository is renamed
(example given: `bmc-ticket-tools`).

- Layout: `index.html` (was `app/index.html`) = BMC Ticket Tools at `<site>`;
  `legacy/whatsapp/index.html` (was `index.html`) = original WhatsApp page; the prototypes
  are staged to `dist/legacy/daily-email/` and `dist/legacy/customer-survey/`; the app's
  frames load `./legacy/…`. `/app/`, `/daily-email/` and `/customer-survey/` no longer exist.
- `scripts/site-base.mjs`: the site path is `/<repository name>/`, from `GITHUB_REPOSITORY`
  in CI (fallback name for local builds and every browser check), so the rename needs only
  a redeploy. Golden outputs are unchanged (the image golden now loads `legacy/whatsapp/`).
- Rename: **done 2026-12-17** by the owner in the browser (this session's and Codex's GitHub
  integrations both get 403 on repository renames). Links switched in `4af08fa`, deployed
  under the new name. The site is now https://thisisskay.github.io/bmc-ticket-tools/ with
  `legacy/whatsapp/`, `legacy/daily-email/` and `legacy/customer-survey/`; every
  `…/bmc-ticket-report-generator/…` Pages link is dead (accepted by the owner). GitHub
  redirects the old repository URL for git and the web page.

## README and visual guide — 2026-12-17 (Claude)

Owner: clean up the root README, put the three standalone tools under Legacy, and put the
visual guide in the README.

- `README.md` now opens with the app link and the daily routine, then a step-by-step visual
  guide for all three tabs (getting started, WhatsApp Report, Email Reports, Customer
  Survey, phone, troubleshooting), then Privacy, **Legacy standalone tools** and developer
  pointers. The tool sections fold open (`<details>`).
- Moved unchanged out of the README: the WhatsApp report rules to `docs/whatsapp-report.md`;
  development, deployment and project structure to `docs/development.md`.
- Screenshots: `docs/guide/img/*.jpg`, made-up data only, from `scripts/guide/capture.mjs`
  (+ `fake-data.mjs`). Retake them after a visible UI change; the script stops if a marker
  target disappears, and the numbered markers must still match the numbered points in the
  README. Markers are placed where they cover no text.
- The owner also has a PDF of the guide, kept outside the repository by choice.

## Codex bug check of `e17accc` — findings and fixes (2026-12-15)

Codex (read-only, fictional data) reported 12 findings; Claude verified each and fixed all
twelve. The `verify:unified` / `verify:phone` image mismatches Codex saw are environment
only (its fonts): its own phone vs desktop exports were pixel-identical, and both checks
pass here against the goldens.

| # | Severity | Finding | Fix |
|---|---|---|---|
| CX-1 | High | Survey: a customer address in To also in BCC | `draftProblem` refuses any To address that is a BCC recipient (all outputs). |
| CX-2 | High | Survey: an open Gmail/Outlook confirmation survived new data | `invalidate()` closes `#sendDialog`; launch re-checks the generation it was opened for. |
| CX-3 | High | Survey: Confirm all confirmed a person picked by hand | `uniqueToConfirm` only counts rows still showing the proposed person. |
| CX-4 | High | Email: a failed upload let the old report come back silently | Last good report kept (as in Survey) with a warning that stays: "Could not read X … still uses Y". |
| CX-5 | Medium | Shell: same-named different file showed ✓ | Tabs report size + modified time (`sig`); the shell flags a mismatch. |
| CX-6 | Medium | Shell: a slower, older read overwrote a newer file | Newest-file-wins guards in WhatsApp (`importSeq`) and Email (`importSeq`); Survey already had one. |
| CX-7 | Medium | Survey: duplicate Ticket ID hidden by the group/day scope | `requestsFromRows(..., allIds)` counts IDs across the whole export. |
| CX-8 | Medium | Survey: `o'neil@` accepted in review, dropped from BCC | Draft uses the matcher's `validEmail`; PowerShell quoting covers `'`. |
| CX-9 | Medium | Shell: unrelated CSV showed ✓ | WhatsApp and Survey report ✓ only when required columns are mapped. |
| CX-10 | Low | Survey: over-long message blamed the recipients | Builders return `tooLong`; the app refuses with the real reason. |
| CX-11 | Low | Survey: a file named "Reading …" stuck on … | Status skips only the exact reading message it showed. |
| CX-12 | Low | Leave-page asked after an unreadable workbook | `bmcHasData` counts only files with a usable table. |

Tests: `verify-unified` check 14 (CX-2/4/5/6/9/11/12, slow reads simulated), `verify-survey`
(CX-1/3/8/10), unit tests (CX-1/7/8/10).

**Round 2 (Codex retest of `0c3fed7`):** CX-1…CX-12 confirmed fixed; 7 new findings, all fixed:

| # | Severity | Finding | Fix |
|---|---|---|---|
| CX-13 | High | Survey: a customer address in To survived when that customer was excluded (and after reload) | To may hold no customer of the loaded export (every matched candidate, pick or decision), not only BCC recipients; checked live in the draft window. A team mailbox in an M365 contact list stays allowed. |
| CX-14 | High | Survey: open confirmation survived a rejected or slow replacement | `cancelPendingSend()` when any replacement (or encoding retry) STARTS, success or not. |
| CX-15 | Medium | Same name + size + date, different content showed ✓ | Content fingerprint (SHA-256, `src/lib/fileSignature.ts`; same code in the Email and Survey pages). |
| CX-16 | Medium | Survey encoding retry showed "different file" | The retried bytes keep their fingerprint (`rawSources.sig`). |
| CX-17 | Low | Slow demo download replaced a newer Email file | `loadDemo` re-checks after its last await. |
| CX-18 | Low | Survey "!" did not name the missing column | Single `detail` with the reason. |
| CX-19 | Low | Test picked two file inputs | Selectors scoped to `.tool-pane-native`. |

Tests: `verify-unified` check 14 extended (CX-14/15/16/17/18), `verify-survey` (CX-13), unit test
(CX-13); the round-1 code fails them (CX-14 and CX-13 first). Proven to fail on the old code (CX-9 and CX-6 with
the old shell/Email code, CX-5 with the size check removed, CX-3 with the old Survey code).

**Round 3 (Codex retest of `bbe53eb`, 2026-12-17):** CX-15…CX-19 confirmed fixed; CX-13 and
CX-14 partly; 2 new findings. All four fixed:

| # | Severity | Finding | Fix |
|---|---|---|---|
| CX-13 | High | Survey: a remembered To address that is a customer from another day, group or export reached the next draft (all four methods) | To may hold **no address from the loaded customer contact list** (every address in its Email column, display-name form and any case), whatever the day, groups or matches. Replaces the round-2 rule (customers of the current matches only). An address not in the list (e.g. a team mailbox) stays allowed; one that is in the list must come out of To (To can be empty). Real list: 22 of 907 rows look like shared mailboxes (count only). |
| CX-14 | High | Survey: the old recipients could still be copied, opened or downloaded while a replacement file was being read | `reading[kind]` tracks the read in progress; `syncDelivery()` turns the five delivery buttons off with a note until it ends (accepted or rejected), and every delivery path (incl. the send dialog's Open) refuses while `busyReading()`. |
| CX-20 | Medium | Survey: an older CSV failing while a newer one loaded took back the encoding-retry data (and its error) | The catch path reuses the fingerprint already computed and re-checks the version after any await before writing `rawSources`. |
| CX-21 | Low | Survey draft badge stayed Ready with a customer in To | `renderDraftText()` runs from `invalidate()` and `render()`, so the badge follows the contact list and decisions. |

Also: `invalidate()` clears the step 5 note (a note about the old recipients no longer applies).
Tests: `verify-survey` (CX-13 across days and after reload, all four methods; CX-21; team
mailbox allowed), `verify-unified` check 14 (CX-14 with a slow rejected and a slow accepted
replacement, buttons forced on by hand; CX-20 with a slow fingerprint). Each fails on the
`bbe53eb` code, and CX-13 and CX-20 each fail with only their own fix undone.

## Email Reports: lists in the daily email — 2026-12-15 (Claude)

Owner: the daily email can now include, by choice, tickets closed/resolved on the day and
the outstanding (pending) tickets list, besides the created list (default unchanged).
Intentional golden update: `storage/email.json` gains the `dailySections` default only.
Details in prototype/daily-email/HANDOFF.md.

## Survey: select by default — 2026-12-15 (Claude)

Owner: rows with one clear candidate should arrive selected. Company suffixes in directory
names are ignored for matching and email-guessed names are proposed like any other.
Details in prototype/customer-survey/HANDOFF.md.

## Survey directory: emails only — 2026-12-15 (Claude)

Owner: contact-list rows (or whole lists) may have no name, only the email. Names are guessed from the address
and every such match needs a manual check (never pre-selected). Details in
prototype/customer-survey/HANDOFF.md.

## Survey directory: First / Middle / Last Name and E-mail — 2026-12-15 (Claude)

Owner request; details in prototype/customer-survey/HANDOFF.md. Name-only matching is
unchanged; the name can now come from name-part columns (Outlook contacts style).

## Classic Outlook without a script; second bug hunt — 2026-12-15 (Claude)

Owner: "the PS1 file for outlook classic doesnt work". Both generated scripts were
reviewed line by line and are valid PowerShell (BOM, CRLF, here-string guard, no Send);
running PowerShell here was not permitted, so no live run. Likely causes on the owner's
PC: double-clicking a .ps1 opens Notepad; downloaded scripts blocked by execution policy
/ Mark of the Web (the window flashes and closes before the script runs); or Outlook
automation locked down. Workarounds that need no script:
- **Survey: "Open in Outlook (desktop app)"** (now the primary button): a `mailto:` link
  (`mailtoComposeUrl`, lib/draft.mjs) opens a new, unsent message in the default mail
  app with customers in Bcc (`;`-joined), the To line, subject and plain-text message.
  Over `MAILTO_URL_LIMIT` (1900 characters, Outlook drops longer links) Bcc is copied
  for pasting, like Gmail.
- **Email Reports: "Open in Outlook + paste report"** (Classic and New Outlook): copies
  the formatted report (same clipboard content as Copy formatted email) and opens a new
  message with To, Cc, Bcc and the preview subject (`mailtoUrl`, lib/mail.mjs); the user
  presses Ctrl+V in the body. The copy starts before the launch in the same click.
- The .ps1 stays; its hints now say right-click → Run with PowerShell and what a
  flashing window means.
- Bug found while doing this: Gmail/Outlook were opened after a native `confirm()`.
  Browsers allow opening a tab or mail app for only a few seconds after a click, so a
  user who read the box slowly could get a blocked Gmail tab, or (from the /app/ frame)
  a mail app that silently never opens. The survey now confirms in an in-page dialog
  (`#sendDialog`); its Open button is a fresh click. Headless Chromium never blocks
  pop-ups, so this could not be reproduced here; it is a robustness fix.
Second bug hunt, also fixed: the shared file could be delivered twice to a frame if its
`bmc-ready` message arrived after the load event (now tracked per document); the
survey's phone header squeezed "Survey draft / Link needed" onto two lines. Checked and
fine: background-loaded WhatsApp dashboard fits on phones; each tab gets the file once;
tool-bar contrast ≥ 4.5 in light and dark; the owner's real files end to end (counts
only). Tests: verify-survey (in-page dialog, mailto), verify-unified check 13 (Email
Open in Outlook), survey/email unit tests, phone audit of the send dialog.

## One BMC export for all three tabs — 2026-12-15 (Claude)

Owner asked for UX item 1 (upload once). Built in the shell, without rebuilding the
Email and Survey pages (so their outputs and goldens are untouched):
- Tool bar: **Load BMC export** button (choose or drop). `UnifiedApp.tsx` keeps the
  file in memory, mounts every section and hands the file to each section's OWN
  import: WhatsApp through the `sharedFile` prop (`openFile`, same as its upload),
  Email and Survey through `window.bmcLoadTicketFile(file)` in their frames
  (`importFile`). Each frame copies the File into its own realm first: a parent-realm
  ArrayBuffer is not recognised by SheetJS (the Survey misread the workbook).
- Frames post `{type:'bmc-ready'}` once their hook exists (load events alone raced
  with module start-up) and `{type:'bmc-ticket-file', name, ok, detail}` after each
  ticket import (Email from `importRows`/the import error; Survey by observing
  `#ticketInfo`). WhatsApp reports through `onFileStatus`. Messages are accepted only
  from this origin and from the app's own frames.
- Tabs show ✓ / ! / … badges (tooltip says why); the button's second line says
  "Loaded in all three tabs · time" or "Check <tab>: …". A tab that loads a different
  file through its own upload shows !. Phones: the button sits in the top row, tab
  icons hide to fit the badges.
- Checked: fictional BMC-shaped export (same headers, data on sheet 4, real dates) at
  1366/1180/390 px, light and dark; drop onto the button; the owner's real export
  locally (counts only): the same number of rows in each tab, no errors, no outside
  requests. `verify-unified` check 12 (background load, replace, other-file flag,
  unreadable file).
- Not done (owner: KIV): sticky survey send bar, styled confirmation panel. Directory
  stays a per-session upload (owner keeps it on SharePoint for the team).

## Owner answers on the open questions — 2026-12-15

- **P0-2 date order: no change needed for the owner's exports.** Six real BMC
  exports (checked locally, structure only; never committed) store Submit,
  Resolved and Last Modified dates as real Excel dates (format
  `dd/mm/yyyy hh:mm:ss`), and all three tools read the Excel date value itself
  (WhatsApp: `cellDates`; Email: serial numbers; Survey: raw serials), not the
  displayed text, so day and month cannot swap. Month-first only applies to dates
  typed as text (e.g. a CSV); revisit if the owner ever uses CSV exports.
- **R3-1 "Leave this page?": on.** `/app/` asks before a reload or close only while
  a file is loaded in any section (WhatsApp `onDataChange` prop; Email and Survey
  expose `window.bmcHasData()` read from the shell). Switching tabs never asks;
  Survey "Clear all data" removes the question. Test: `verify-unified` check 11
  (proved to fail with the warning disabled).
- **Phase 3 (rebuild):** explained to the owner that `/app/` is the merged app, with
  Email and Survey shown as their original pages inside it; waiting on whether
  separate uploads per tab bother them.
- **Header row (R4): closed.** The six current exports all have their column names in
  row 1; nothing to fix. Reopen only if an export with a title row turns up.
- **Rollback tags: on GitHub** (pushed by Codex for the owner, verified by Claude):
  `pre-merge/main-1a74ff4` → `1a74ff4`, `pre-merge/email-3fcc777` → `3fcc777`.

## Survey: Open in Gmail — 2026-12-15 (Claude)

Owner request: open Gmail in the same browser with all confirmed customers in BCC.
Added "Open in Gmail (this browser)" and "Copy BCC addresses" to survey step 5;
details in prototype/customer-survey/HANDOFF.md.

## Claude takes over — 2026-12-15 (owner)

Owner: "i want you to take over the work from now". Claude now builds **and**
checks; Codex/ChatGPT no longer hold the baton (D6 updated below). The "Codex
bug-check brief" is now Claude's checklist. Rules are unchanged: fictional data
only, never re-record goldens, full gate before publishing, push fixes live.

Work queue (in order):
1. [x] P0-1 / R3-2: the standalone WhatsApp page bundles Figtree (`@fontsource/figtree` 5.3.1, OFL) instead of loading Google Fonts; checked: no outside requests on `/` or `/app/`, `/app/` unchanged.
   **Intentional golden update, checked field by field:** in
   `golden/whatsapp/visual/meta.json` only `blockedExternalHosts` changes, from
   `["fonts.googleapis.com"]` to `[]` in each of the 4 cases (the page no longer asks
   for Google Fonts). All 8 export images (PNG and JPEG) are byte-identical to the
   recorded goldens, so the report image is unchanged. Nothing was re-recorded; the
   field was edited by hand. In this container the group still reports the
   recorded `chromium` version (P0-7, environment only; CI skips visual goldens).
2. [x] P0-4: not reproduced in 16 runs (10 one at a time, 6 in parallel) on 2026-12-15. No speculative fix: `download()` now fails within 20 s with the button state, toast text, client and mode, so the next occurrence names its cause (proved by blocking the button on purpose).
3. [x] Bug check of `/app/` (the former Codex brief), 2026-12-15, fictional data, built site:
   - All three sections loaded at once (WhatsApp sample on the dashboard, Email demo
     result, Survey review with the draft window open), then switched around: every
     section kept its state; the open survey draft window survived switching.
   - Theme toggle with the survey draft window open: the window turns dark.
   - Back/forward follow the tabs. Desktop → 390px → desktop: the WhatsApp report and
     the Email preview return exactly to their desktop size (1800px; 1230px, zoom 1).
   - Storage: one shared origin; keys are per tool (`bmc-report:*`,
     `bmc-customer-survey:settings:v1`, email settings); no customer data stored.
     Survey "Clear all data" leaves WhatsApp and Email untouched.
   - No page errors, no outside requests. `verify:unified` now also proves the
     standalone `/` loads the bundled Figtree, exports the golden PNG/JPEG, and makes
     no outside requests (the old Google Fonts allowance is removed).
   - No new bugs found. Suggestion only (not a bug): the survey could detect a title
     row above the headers in an export by itself; today the user sets Header row 2.
4. Done 2026-12-15: one BMC export for all three tabs (see top). KIV by the owner: sticky survey send bar, styled confirmation panel. Phase 3–4 React rebuild only if the owner asks.

## Survey: draft editor in a corner button — 2026-12-14 (Claude)

Owner request: the survey draft should be editable at the start from a corner button
and cached in the browser. The To/Subject/Survey link/Message fields moved into a modal
`<dialog id="draftDialog">` opened by `#editDraft` (header, top right, with a Ready /
Link needed badge) or `#editDraftInline` in step 5, which now shows a read-only summary.
Storage is unchanged (lib/settings.mjs, already remembered). A download with a text
problem opens the dialog at the field to fix. Field ids are unchanged. Checked end to
end in /app/ with fictional data (desktop and phones) and, counts only, the owner's
local files. See prototype/customer-survey/HANDOFF.md.

## Survey: pre-selected unique proposals, Confirm all — 2026-12-14 (Claude)

Owner choice after testing real files: unique proposals arrive pre-selected and a
"Confirm all unique proposals" button confirms them after asking. See
prototype/customer-survey/HANDOFF.md.

## WhatsApp and Email sections on phones — 2026-12-14 (Claude)

Owner (screenshots from a phone): the WhatsApp and Email tabs were not optimised.
- WhatsApp (src/index.css, phones ≤760px only; desktop untouched): body minimum
  width lifted; one column; the sidebar becomes a swipeable row of tabs that keeps
  the current one in view (App.tsx); import status card hidden (the status bar
  shows the row count); status bar wraps and does not stick; Tailwind 2/3-column
  grids stack; 44px buttons, 16px fields; dashboard actions and filters full
  width; Engineer Selection header stacks (`screen-header`/`screen-actions`) and
  chip remove buttons get a 44px tap area (`chip-remove`). The 1800×950 report
  preview is scaled to fit by a wrapper in DashboardScreen (`report-fit`); the
  canvas itself is untouched, so a PNG/JPEG saved on a phone is byte-identical to
  the desktop golden (checked). The "OR" divider on Upload is darker (2.5→4.8:1).
- Email (prototype/daily-email): summary tables stack and scroll inside their own
  boxes (the 470px tables pushed the page to ~500px), the Monthly age table drops
  its minimum width, 44px controls, 16px fields, full-width actions, full-screen
  settings window, and `fitPreview()` scales the whole 800px email preview to the
  screen (the email HTML is unchanged).
- Shell: the two-row tool bar now applies on every section; tabs are 44px; the
  bar is 112px on phones.
- Tests: new `npm run verify:phone` (120 checks: every WhatsApp screen and Email
  settings/daily/outstanding/monthly at 390px light and 360px dark, by touch,
  plus phone export = desktop golden). Existing desktop greys between 3:1 and
  4.5:1 are listed as notes (some are shared with the report image, which must
  not change). verify-survey: the template step now waits for the new file name
  (a race exposed by keeping the old directory until the new one is accepted).
- Known flaky, not caused by this change: scripts/verify-outstanding.mjs times out
  on the .eml download about 1 run in 3, also on the previous main build.

## Customer Survey on phones, name-only matching — 2026-12-14 (Claude)

Owner: optimise the survey for phones; match by name only with a two-column
Name, Email directory. Details in prototype/customer-survey/HANDOFF.md.
New check `npm run verify:survey-phone`; verify-survey and verify-unified
updated (two-column template; the BMC panel now takes drops). Goldens
unchanged (the survey golden covers the libraries, which did not change).

## Customer Survey bug check in /app/ — 2026-12-14 (Claude)

Owner asked for a bug check of the survey inside the unified app only.
- B-1 (medium) Rejected file wiped loaded data: see
  prototype/customer-survey/HANDOFF.md. Fixed in `app.mjs` (`importFile`,
  encoding retry).
- B-2 (medium) Phones: the WhatsApp page's global `body { min-width: 1180px }`
  (src/index.css) and a one-line tool bar made every /app/ section scroll
  sideways at phone width. Fixed: UnifiedApp sets `html[data-tool]`;
  unified.css lifts the minimum for Email and Survey only and, below 760px,
  gives those sections a two-row tool bar with short tab labels ("WhatsApp",
  "Email", "Survey"; `short` in tools.ts) and `--tool-bar-h: 100px`. The
  WhatsApp section is unchanged at every width.
- Tests: verify-unified checks 9 and 10 (rejected files keep data; 400px fit);
  check 9 fails on the previous code. verify-survey's broken-drop step now
  expects the directory to be kept.
- Gate: all suites, goldens except whatsapp-visual, all verify scripts pass.
  whatsapp-visual fails in this container before and after the change
  (Chromium rendering, as noted below); CI skips visual goldens.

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

2026-12-14 — Added the blank directory CSV download to Customer Survey on both routes. Matching and draft rules are unchanged. Local WhatsApp image references differed even on clean 7d1067b with Chromium 153. The before/after unified PNG and JPEG were byte-identical here. All nonvisual goldens passed. Reference files unchanged.

Read this file and [PLAN.md](PLAN.md) before doing anything. Trust these files,
not chat history. Keep this file current after every commit.

## Purpose

Merge the WhatsApp report app, the email reports prototype and the customer
survey preview into one app, in phases 0–6 (see PLAN.md). Phase 0 records the
"before" state so later phases can prove they changed no output.

## Rules (condensed)

- Only the baton holder pushes. Fetch and check the baton line before pushing;
  set the next holder in your last commit.
- **Owner standing instruction (2026-11-27; replaced 2026-12-23, see the top line): push fixes live.** Commit on
  `integration/unified-app`; once the full gate passes (all suites,
  `golden:check`, `build:gh-pages`, `stage:pages`, the `verify:*` browser
  checks), fast-forward `main` to it so the live site updates, and confirm
  the Pages deploy succeeded. Never push to
  `feature/daily-pivot-email-report`. No PRs opened, merged or closed.
- Never rewrite history: no force-push, rebase, or amend of pushed commits.
- Phase 0 changes only `docs/merge/**` and `scripts/golden/**`.
- Fictional data only. If sensitive data is found in Git history, stop and
  report it.
- Business rules stay separate per tool. Suspected bugs are recorded here,
  not fixed, during Phase 0.
- `node scripts/golden/check.mjs` must pass after every later change.
  **Never re-record goldens to make a check pass.**

## Branch and tags

- Working branch: `integration/unified-app`, created from `main` at
  `1a74ff4`.
- Tags: `pre-merge/main-1a74ff4` → `1a74ff4`;
  `pre-merge/email-3fcc777` → `3fcc777`.
  **On GitHub since 2026-12-15** (pushed by Codex for the owner; verified). Earlier note, kept for history: the tags existed only in Claude's local clone. The
  session's git access refused the tag push (HTTP 403), while the branch push
  succeeded. The commits themselves are safe because `main` and
  `feature/daily-pivot-email-report` still contain them. **Owner action:**
  create the two tags (GitHub → Releases → "Draft a new release" → choose a tag
  → target the commit), or run, in any clone with push rights:
  `git tag -a pre-merge/main-1a74ff4 1a74ff4 -m "Rollback point" && git tag -a pre-merge/email-3fcc777 3fcc777 -m "Rollback point" && git push origin pre-merge/main-1a74ff4 pre-merge/email-3fcc777`
- Phase 0 reads the email tool through a separate worktree pinned to
  `3fcc777`. That branch is not merged in Phase 0.

## Roles

Codex was unavailable, so the owner asked Claude to lead Phase 0 as the
builder. The independent review is open: Codex (when available) or the owner.
A reviewer should follow the "Claude — Phase 0 review" steps in the owner's
sync message, with the roles swapped: re-run the baseline, run `check.mjs`
twice from a clean checkout, prove each group can fail, check coverage and
privacy, and record findings below.

## Phase checklist

- [x] **Phase 0 — Freeze and baseline** (owner approved by asking Claude to complete the merge)
  - [x] Step 1: branch, tags (local only, see above), PLAN.md, HANDOFF.md
  - [x] Step 2: baseline test counts (BASELINE.md)
  - [x] Step 3: storage inventory and fixtures
  - [x] Step 4: goldens (WhatsApp, email, survey) and determinism check
  - [x] Step 5: handover
- [x] Phase 0.1 — harness fixes from the ChatGPT review
- [x] Phase 1 — merge feature branch, self-contained deploy (`f8336a6`)
- [x] Phase 2 (fast version, owner decision) — unified app at `/app/`: tool bar, WhatsApp section native, Email and Survey pages in themed same-origin frames, one theme (`c731b0f`)
- [x] Publish — `integration/unified-app` fast-forwarded to `main`; Pages deploys `/`, `/app/`, `/daily-email/`, `/customer-survey/`
- [ ] **Bug check of the live `/app/`** — now Claude's (see "Claude takes over"; brief below)
- [ ] Phase 3 — rebuild the Email screens natively in React (3a, 3b, 3c) — later, after the bug check
- [ ] Phase 4 — rebuild the Survey screens natively in React — later
- [~] Phase 5 — one upload **done 2026-12-15** (shell hands one BMC export to every section); one Clear all data and one settings backup — not started
- [ ] Phase 6 — hardening and switch-over (retire old pages after sign-off; keep them until then)

## Phase 0 results

- **Baseline:**
  - main: 61/61 Vitest, typecheck OK, `build:gh-pages` OK, 13/13 survey
    checks, `verify-survey` 3/3;
  - email branch: 117/117 node tests, 18 files pass `node --check`,
    `verify-weekly` 3/3, `verify-header-logo` 3/3, `verify-outstanding` 2/3
    (known harness flake).

  Details are in BASELINE.md.
- **Goldens:** 132 files plus 429 hashed email combinations in Phase 0;
  138 files and five groups after Phase 0.1. `check.mjs` passed twice in a
  row each time, and from a clean checkout of the pushed branch. Every group
  fails on a deliberate one-line change.
- **Only `docs/merge/**` and `scripts/golden/**` changed:**
  `git diff --stat origin/main..integration/unified-app` lists nothing else.

## Findings recorded during Phase 0 (not fixed)

| # | Severity | Finding | Where | Suggested phase |
|---|---|---|---|---|
| P0-1 | Medium (privacy/network) | The WhatsApp app loads Google Fonts (Figtree) for its app chrome on every visit. During an export, html-to-image requests the font CSS and files again (`cacheBust: true`). No ticket data is sent, but this is a third-party request the README privacy section doesn't mention, and it conflicts with "no new network calls" once all tools share the page. The report image itself uses Arial and is byte-identical with the fonts blocked. | `index.html:7-9`, `src/index.css:39`, `src/lib/export.ts:3-9` | Phase 2 (self-host the font or use system fonts) and the Phase 6 audit |
| P0-2 | Medium (business decision) | Ambiguous slash dates are read month-first: `10/11/2026` becomes 11 Oct 2026 in the WhatsApp app (golden fixture `INC200000010`). Singapore exports are usually DD/MM. Already an open owner decision; recorded so later phases don't "fix" it silently. **Changed in bug fix batch 4 (2026-12-23, live before the owner's review):** the file's own dates decide, otherwise the day comes first and a notice says so. | `src/lib/normalize.ts` `parseFlexibleDate`; the email tool's `dateOnly` has the same rule | Owner decision before Phase 5 (shared upload) |
| P0-3 | Low | The bundled sample workbook uses the six placeholder engineer names that `loadConfig()` resets, so a saved engineer selection never reaches the dashboard for the sample. The first-time UI flow (Load bundled sample → Engineer Selection) still works. The visual golden renames them to fictional people. | `public/sample-bmc-export.xlsx`, `src/lib/storage.ts` `isOldPlaceholderTeams` | Phase 5 (shared sample data) |
| P0-4 | Low (test harness) | `scripts/verify-outstanding.mjs` times out waiting for a download about 1 run in 3 (`:47` → `download()` `:23`). This is the existing R7 flake. | email branch | Phase 1 (make the wait robust; never skip it) |
| P0-5 | Info | `node --test prototype/daily-email/test/` (a directory argument) fails on Node 22. Use `node --test prototype/daily-email/test/*.test.mjs`. | email branch docs | Phase 1 (`package.json` script) |
| P0-6 | Info | The goldens use npm `xlsx` 0.20.3 (the vendored tarball). The email app uses its vendored `xlsx.mini.min.js` of the same version, so workbooks are compared by cell values, not bytes. | `scripts/golden/groups/email.mjs` | Phase 2 (one SheetJS copy) |
| P0-7 | Info | Visual goldens depend on Chromium 153 (Playwright build 1243) and on Arial resolving to Liberation Sans. GitHub-hosted runners differ. | BASELINE.md "Environment dependence" | Phase 1 CI design |
| P0-14 | Medium-low (robustness) | Every WhatsApp-app save runs in a React `useEffect` with no try/catch. If the browser blocks storage or the quota is full, `saveConfig`, `saveColumnMapping`, `saveFeedback` and `saveTheme` throw inside the effect, which can crash the whole app. Loading already falls back safely. Recorded by the `storage` golden (scenarios `storage-unavailable` and `storage-full`). | `src/App.tsx:69-75`, `src/lib/storage.ts` `save*` | Phase 2 (shared storage helper with error handling) |
| P0-15 | Medium (merge risk) | SheetJS keeps a process-wide number-format table. A workbook read or written earlier with custom formats (e.g. `00000`, `yyyy-mm-dd`) changes the `styles.xml` bytes of later workbooks in the same page or process. Cell values are unchanged. Today each tool has its own SheetJS copy and page, so nothing leaks. Once Phase 2 shares one copy across all tools, the email tool's Excel attachment bytes could depend on what the user opened earlier in the session. The golden harness now runs each group in its own process. | `node_modules/xlsx` (SSF table) | Phase 2 (isolate or reset the format table; compare workbooks by cells) |

## Phase 0 review (ChatGPT, 2026-11-26)

ChatGPT reviewed Phase 0 by reading the source only. Its environment couldn't
reach GitHub with git and had no Playwright, so it ran no tests, golden checks
or mutation tests. Its verdict, "FAIL — verification incomplete", means
"not independently executed", not a failing result. It agreed with P0-1 to
P0-7 (P0-4 partly, since the flake wasn't reproduced) and raised six new
findings. Claude checked each one against the code and fixed all six in
Phase 0.1 (test harness only, no product code):

| # | Finding | Status after Phase 0.1 |
|---|---|---|
| P0-8 | Email goldens recorded outputs the app refuses to export (e.g. `.ps1` with no age reference date) | **Fixed.** The harness mirrors `confirmScope()`, `contractScopeError()` and `workbookBytes()`. Refused deliveries are recorded as `BLOCKED: <message>`. Every matrix entry records its `guards`. This was wider than reported: it also covered every selected-contract case on the sample fixture, whose only contract is `SAMPLE-CONTRACT` (110 outputs in total). |
| P0-9 | WhatsApp data harness bypassed `parseWorkbookFile()` and saved-mapping precedence | **Fixed.** Every fixture goes through `parseWorkbookFile(new File(...))`. Added a `.csv` fixture, saved-mapping precedence and fallback, and parser outcomes for wrong-extension, empty, corrupt and upper-case-extension files. |
| P0-10 | No fixture for `bmc-report:column-mapping:v1`; fixtures never actually loaded | **Fixed.** Added the fixture and the `storage` golden group (WhatsApp `load*`/`save*` across 9 scenarios; email `normalizeSettings`, signature sanitising, logo validity, full-quota save). |
| P0-11 | Survey goldens lacked XLSX, header-row and leading-zero cases | **Fixed** for the data path (`survey/xlsx-upload.json`). Worker matching, cancelling, replacing a file and Clear all data are browser behaviour, still covered by `scripts/verify-survey.mjs` (3/3). |
| P0-12 | PNG comparison ignored transparency | **Fixed.** Alpha is compared for PNG. Proven with a transparency-only difference (16 of 16 pixels reported). |
| P0-13 | Nothing enforced the pinned email commit | **Fixed.** Optional `--expect-email-commit=3fcc777` fails on another commit or on local changes. |
| Privacy | "AsiaPac" sheet names in a fixture | **Fixed.** The worksheets are now `1-Export` … `4-All Tickets`. The "NCC" group names and the people in `docs/email-design/sample-data.json` predate this work, are marked fictional, and belong to the email tool's files. Phase 0 doesn't change them. |

An independent **executed** review is still outstanding. The owner can run the
non-browser groups on Windows:
`node scripts/golden/check.mjs --skip-visual --email-root=..\email-3fcc777\prototype\daily-email --expect-email-commit=3fcc777`
(run it twice; every line should say PASS).

## Owner decisions (2026-11-26)

The owner asked Claude to complete the merge and publish a live page, then
have Codex check it for bugs. Answers given:

- **D1:** fast first. The Email and Survey pages run unchanged inside the new
  app, restyled to the WhatsApp theme. The React rebuild comes later.
- **D2:** separate uploads per section first. The shared upload comes after
  the bug check.
- **D3:** "WhatsApp Report · Email Reports · Customer Survey".
- **D4:** old pages stay available, unchanged, until the owner signs off.
- **D5:** live page at `/app/`, linked first in the README.
- **D6:** Claude builds, Codex checks for bugs. **Changed 2026-12-15:** Claude builds and checks.
- **P0-2 (date order):** not decided then. Built in batch 4 (2026-12-23), see the top of this file.

## How the unified app works (Phase 2, fast version)

- `app/index.html` → `src/unified/main.tsx` → `UnifiedApp.tsx`. Vite builds it
  as a second page (`vite.config.ts` `build.rollupOptions.input`). The live
  page `index.html` is unchanged.
- **Tool bar:** three sections with hash routes `#/whatsapp`, `#/email` and
  `#/survey`, plus one theme toggle stored under `bmc-report:theme:v1`.
  Sections mount on first visit and stay mounted, so switching keeps state.
- **WhatsApp section:** `src/App.tsx`, lazy-loaded. App gained optional
  `theme` / `onThemeChange` props; without them, as on the live page, it
  behaves exactly as before.
- **Email and Survey sections:** the published `../daily-email/` and
  `../customer-survey/` pages in same-origin iframes
  (`allow="clipboard-read; clipboard-write"`).
  - `src/unified/frameTheme.ts` injects `src/unified/embed-theme.css` into the
    frame and sets `html.bmc-embedded` and `data-theme`.
  - All rules are scoped to `html.bmc-embedded`, so the standalone pages look
    exactly as before.
  - The email preview (`#emailFrame`) and the signature editor keep white
    backgrounds, because they show real email HTML.
- **No web fonts and no outside requests on `/app/`.** The live root page
  still loads Google Fonts (P0-1).
- **Deploy:** `scripts/stage-pages.mjs` copies the browser files of both
  prototypes into `dist/`. CI runs every test suite and
  `golden:check --skip-visual`.
- **Browser checks:** `scripts/verify-unified.mjs` (9 checks, passed 3/3
  locally). Among them:
  - the PNG and JPEG exported inside `/app/` are byte-identical to the
    standalone goldens;
  - the Email `.html` download equals the preview, and no theme leaks into
    the email HTML;
  - the Survey samples match;
  - switching sections keeps state;
  - the theme reaches every section;
  - deep links and lazy loading work;
  - the standalone pages are unchanged;
  - no outside requests and no page errors.

## Real-data findings RD-01 to RD-04 (ChatGPT QA, 2026-11-26)

ChatGPT tested the owner's real BMC export locally (logic level, not in a
browser). Its report stays **private**: no real names, ticket IDs, contracts
or counts go into this repository. Fixtures are fictional.

Owner decisions (2026-11-26):
- An explicitly **empty contract selection blocks every export**.
- Fixes stayed on `integration/unified-app` until the owner approved
  (published 2026-11-27; since then the standing instruction above applies).

Checklist (continue from the first unticked item):
- [x] RD-01 (High) Customer-scope safeguard for every export path, daily
  included. "All contracts" or a missing Contract column asks for
  confirmation, showing the scope, recipients and counts; cancel means no
  clipboard write and no download. Empty selection is blocked. The guard
  logic moves into a tested module that the app and the golden harness
  share. Golden `email/matrix.json` guards change intentionally (owner
  request).
  - Reproduced: `confirmScope()` returned early for daily reports, so a
    daily export with All contracts went out with no prompt; an empty
    selection fell back to All in daily mode.
  - Fix: `prototype/daily-email/lib/export-guard.mjs` (pure, no DOM);
    `app.mjs:234` `confirmScope()` now calls it for every mode; call sites
    are copy (`app.mjs:209`, before the clipboard write), Excel (`:263`),
    .ps1/.eml/.html (`:305-307`). `contractScopeError()` (`:150`) reports
    an empty selection first. The preview header shows a new Scope line
    (`index.html:58`, `previewScopeText()` at `app.mjs:229`).
  - Tests: `test/export-guard.test.mjs` (8 tests);
    `npm run verify:export-scope` (44 browser checks, standalone
    `/daily-email/` and `/app/#/email`, fictional CN-EXAMPLE-A/B/blank
    CSV): Cancel gives no download and leaves the clipboard untouched for
    copy, .html, .eml, .ps1 and Excel in daily, outstanding and monthly;
    OK produces each output; a selected contract exports only its tickets
    with no prompt; an empty selection is blocked with no prompt; a missing
    Contract column prompts and says why.
  - Golden: only `email/matrix.json`, only the `contract-none-selected`
    scenario's outputs (26 cases): 78 deliveries are now `BLOCKED: No
    contract is selected…` and 16 Excel entries are gone (blocked). Every
    other output hash is unchanged; the 113 full-output files are
    byte-identical. The guards record changed shape in all 429 entries
    (`contractConfirmation` → `{exportBlocked, workbookBlocked, confirm}`);
    343 now carry the confirm text. Re-recorded with
    `node scripts/golden/record.mjs --only=email` after that diff was
    checked field by field.
- [x] RD-03 (Medium) A worksheet whose `<dimension>` says `A1` but holds
  many rows. Fictional regression fixture, tested against the email
  `xlsx-lite` reader, the WhatsApp import (SheetJS) and the survey import.
  Fix any parser that truncates.
  - **Corrected 2026-12-23 (B06): this conclusion was wrong.** Only a recorded size of `A1` was
    tested, which SheetJS ignores. With any other size that is too small, WhatsApp and the Survey
    dropped the rows beyond it. Fixed in batch 4 (`nodim: true`); verify-file-reading covers it.
  - Result at the time: no parser truncates; no code change needed. `xlsx-lite`
    (`prototype/daily-email/lib/xlsx-lite.mjs:29` `cellsFromXML`) never
    reads `<dimension>`; SheetJS 0.20.3 (WhatsApp `src/lib/import.ts:11`,
    survey vendored `xlsx.mini.min.js` read at
    `prototype/customer-survey/app.mjs:20`) widens the sheet range to the
    cells it finds. Each tool picks the populated fourth sheet.
  - Fixture: `scripts/fixtures/dimension-a1.mjs` builds, at test time, a
    fictional workbook (three empty sheets, then 12 BMC-style rows × 13
    columns, dates as numeric serials, IDs with leading zeros) in a
    well-formed copy and a copy that differs only in
    `<dimension ref="A1"/>` on the populated sheet. Nothing binary is
    committed.
  - Tests: `prototype/daily-email/test/xlsx-dimension.test.mjs` (3),
    `prototype/customer-survey/test/xlsx-dimension.checks.mjs` (2, using
    the vendored bundle the page loads), `src/test/xlsx-dimension.test.ts`
    (3; passed under UTC, Asia/Singapore and America/Los_Angeles). Each
    asserts the fourth sheet, every row and column, dates, IDs, explicit
    totals (email 6 created / 4 closed / 6 outstanding on 2026-11-10;
    WhatsApp 6 new EUC, 12 unique), and equality with the well-formed copy.
    Browser: `npm run verify:xlsx-dimension` uploads both copies into all
    three sections of `/app/` and compares what each shows.
  - Golden: no change.
  - Should the email tool ever move to SheetJS, these tests guard the
    switch.
- [x] RD-02 (Medium) Monthly/outstanding reference date earlier than the
  snapshot: show the future-dated count prominently in the UI and in the
  email HTML and plain text. Counting rules unchanged. Reports with no
  future-dated tickets must stay byte-identical.
  - Reproduced (fictional): two outstanding tickets, one submitted before
    and one after 2026-10-31; reference date 2026-10-31 keeps both
    counted, one Future-dated. Before: the only sign was a short clause in
    the dashboard caption; the email, plain text and Excel said nothing.
  - Fix: `futureDatedCount()`/`futureDatedWarning()` in
    `lib/pending-report.mjs:34-36` (empty string when the count is 0 or no
    reference date is set). Shown in the dashboard as a warning box above
    the figures (`index.html:49`, `app.mjs:178`, replacing the caption
    clause); in the email HTML as an Outlook-safe row under the title, all
    four themes (`lib/email-themes.mjs:234`, `:308`); in the plain text
    (`:326`); and as a `Warning` row in the Excel Summary sheet
    (`lib/workbook.mjs:6`). Text: "Warning: N of M outstanding tickets
    were submitted after DATE (shown as Future-dated). These figures show
    current status in the uploaded export, not the backlog as at DATE. To
    report that date, use an export taken on it." No counting change, no
    filtering.
  - Tests: `test/future-dated.test.mjs` (5): totals unchanged when the
    date moves, warning in HTML (4 themes, above the KPIs), text and
    Excel, Outlook-safe row, and no warning when nothing is future-dated or
    no date is set. `npm run verify:future-dated` (48 browser checks,
    standalone and `/app/`, light and dark, text contrast ≥ 4.5:1): the
    box shows for 2026-10-31, hides for 2026-11-12, the total stays 2, and
    the preview matches.
  - Golden (intentional, owner-requested): `email/core/hostile/
    {pending,monthly}-{A,B,C,D}.{html,txt,eml,ps1}`,
    `{pending,monthly}-workbook.json` and `email/matrix.json` (120 hostile
    outstanding/monthly outputs; the hostile fixture has one ticket
    submitted after 2026-11-10). Verified: with the warning switched off,
    all 114 email golden files match the previous golden byte for byte;
    each changed .html/.txt is the old file plus the warning only; each
    workbook differs only by the inserted Summary row (cells below it move
    down one row). Unchanged as required: every daily output, the sample
    fixture, `no-age-reference` (no date) and `contract-none-selected`.
  - Not done (owner decision): an extra export acknowledgement for
    monthly reports with future-dated tickets. It would change the export
    guards (RD-01), so it needs owner approval first.
- [x] RD-04 (Info) No change; P0-2 stays open.

### Completion report (RD-01 to RD-04)

- Commits on `integration/unified-app` (not on `main`): RD-01 `4659a9c`,
  RD-03 `b27b4d0`, RD-02/RD-04 in the commit that adds this report.
- Gate, all passing on the final tree: `npm test` 64 (was 61),
  `test:survey` 15 (was 13), `test:email` 133 (was 117), `typecheck`,
  `golden:check` (all five groups), `build:gh-pages`, `stage:pages`,
  `verify:unified` 11, `verify:export-scope` 44,
  `verify:xlsx-dimension` (3 sections × 2 workbooks; 6/6 repeat runs
  after a test-side wait for the survey frame's script),
  `verify:future-dated` 48. The older `scripts/verify-outstanding.mjs`
  (127) and `scripts/verify-weekly.mjs` also pass.
- Golden changes: email only, both intentional and owner-requested,
  listed under RD-01 and RD-02 above. Storage, survey and WhatsApp
  goldens unchanged.
- Data: fixtures and tests are fictional (Example names, CN-EXAMPLE
  contracts, INC9… IDs). No real workbook, names, IDs, contracts,
  descriptions or counts from the private report are in the repository.
- Still for the owner (browser acceptance with the real export, kept on
  the owner's PC only, per the findings file section 4): upload the real
  workbook in `/app/#/email` and check the default date and counts;
  try the four themes and both app themes; HTML, EML, Excel and the Classic
  Outlook helper (run the helper only in your own Outlook; it must leave
  an unsent draft); clipboard, signature and logo, settings backup; the
  survey match with the private dummy directory, sending nothing.
- Owner decisions open: export acknowledgement for future-dated monthly
  reports (RD-02); whether to publish this work to `main`.

## Customer Survey: Resolved-day scope, groups, BCC draft (owner, 2026-11-26)

Owner decisions: survey tickets are status **Resolved** only (not Closed) with a
Resolved date on one day, defaulting to the latest; groups are ticked from the
Assigned Group column; the output is one unsent Outlook draft with confirmed
customers in BCC (.eml and Classic Outlook .ps1); draft text, survey link, To
line, group ticks and date order are remembered in the browser (no customer
data). Details: `prototype/customer-survey/HANDOFF.md` and `README.md`.

- Tests: `test:survey` 30 (was 15: +8 scope, +7 draft/settings);
  `scripts/verify-survey.mjs` updated and passing; `verify:unified` passing
  (the survey sample still matches 4 rows on its default day).
- Goldens: unchanged (the survey golden covers the import and matching
  libraries, which did not change).
- Owner check still needed: open a downloaded .eml in New Outlook / Outlook
  on the web and run the .ps1 in Classic Outlook with two test addresses;
  confirm both land in BCC, To is empty (or your own line), and nothing sends.

## Email header logo in every report and theme (owner, 2026-11-27)

Owner report: a saved header logo did not appear in the email. Cause: it was
only used in outstanding/monthly theme C; daily theme C showed a grey "LOGO"
placeholder and themes A, B, D had no logo at all.
- Fix (`lib/email-themes.mjs`, `logoImg`/`placeLogo`/`logoRow`): theme C puts
  the logo in its top-bar slot for all three reports; A, B, D get an
  Outlook-safe logo row above the greeting. Same 120 × 40 scaling as before.
  The .eml and Classic Outlook .ps1 already embed it as an inline image.
  Label and status text in Email settings updated; README updated.
- Unchanged: no logo saved (theme C still shows its placeholder box), plain
  text, the legacy layout, outstanding/monthly theme C.
- Follow-up (owner: grey border around a small logo): with a logo saved,
  theme C's slot loses the placeholder fill, border and fixed 36px height;
  the logo sits left-aligned on white. No-logo output keeps the placeholder.
  Golden: only theme C outputs with a logo, only that cell.
- Tests: `test/header-logo-everywhere.test.mjs` (4).
- Golden (intentional, owner-requested): `email/core/*/daily-{A,B,C,D}` and
  `{pending,monthly}-{A,B,D}` .html/.eml/.ps1, and `email/matrix.json` for
  scenarios with a logo. Each changed .html is the old file plus the logo
  row (or the placeholder replaced by the image) and nothing else;
  `no-header-logo`, plain text, legacy and outstanding/monthly theme C are
  byte-identical.

## Published to main (2026-11-27)

Owner approved publishing everything on `integration/unified-app` to `main`
(fast-forward, no history rewrite): RD-01 export scope check, RD-02
future-dated warning, RD-03 XLSX regression tests, the Customer Survey
Resolved-day scope / group ticks / BCC draft, and the header logo fixes.
Full gate passed on the published commit. Still for the owner: open an .eml
and run a .ps1 from the live site with test addresses (logo, BCC, nothing
sent), and the real-data browser checks listed under RD-01 to RD-04.

## Outstanding/monthly ticket order (owner, 2026-11-27)

Owner: list outstanding tickets newest first, with an option to group them by
assigned group (e.g. EUC, Network), each group newest first.
- `buildPendingView` takes `order` ('newest' default, 'oldest') and `groupBy`;
  same-day tickets follow the Ticket ID in the same direction; no submit date
  goes last. Grouped emails get a heading row per group (`groupRuns`,
  `groupHeading`, `ticketTable(..., groupStarts)`); plain text gets a heading
  line. Dashboard, email, text and Excel share the order. Settings
  `pendingOrder` / `pendingGroupBy` are remembered; controls sit under
  "Email summaries only".
- Tests: `test/pending-order.test.mjs` (7); `report.test.mjs` outstanding test
  now expects newest first and checks oldest on request;
  `npm run verify:pending-order` (18 browser checks, standalone and /app/).
- Golden (intentional, owner-requested): outstanding/monthly outputs reorder
  (`email/core/*/{pending,monthly}-*`, workbooks, `matrix.json`; three new
  scenarios order-oldest, grouped-newest, grouped-oldest); storage golden gains
  the two default settings. Proof: with the old order (grouped, oldest first)
  and headings off, all 114 email golden files matched byte for byte. Daily
  outputs unchanged.

## Email Reports: tidier Report options panel (owner, 2026-11-27)

Owner: the "02 / Report options" panel looked messy with everything open.
- Contracts is now a real dropdown: same label and control style as the
  other fields, opens over the page (no row stretching), closes on an outside
  click or Escape.
- One label style; checkboxes sit on the same line as their text (the global
  `label input` rule no longer stretches checkboxes).
- Outstanding/monthly: action buttons in one bar with the status beside them;
  date, ticket types and raw statuses in one aligned row (lists sized to
  their options); assigned groups; then an "Email layout" box with list
  order, grouping, summaries only and engineer names.
- All element IDs and control types unchanged; outputs unchanged (all
  goldens pass); every browser script passes, light and dark, standalone,
  in /app/ and at phone width.

## Claude bug check of /app/ (started 2026-11-26)

The owner asked Claude to bug-check and fix until its usage runs out. If this
stops mid-way, **continue from the first unticked item**. Rules:
- Fixes go to `integration/unified-app`, then fast-forward to `main`, only
  after the full gate passes: all suites, `golden:check`, `build:gh-pages`,
  `stage:pages`, `verify:unified`.
- Never re-record goldens.
- Each finding is logged below with a `B-` number, severity, reproduction,
  fix commit (or "open").

Checklist (in order of risk):
- [x] B-scan-1 Dark/light readability scan: every visible text element in
  each section and state (settings window open, results, modals), for text
  contrast below 3:1 and for light boxes left in dark mode.
- [x] B-scan-2 Layout under the tool bar: sticky sidebar and status strip,
  validation panel, sticky table headers, modals/overlays, print.
- [x] B-scan-3 Every Email export from inside /app/ (.ps1, .eml, .xlsx, copy
  to clipboard) against the same steps on /daily-email/.
- [x] B-scan-4 Navigation: back/forward, unknown hash, deep links, reload,
  keyboard focus order, window title.
- [x] B-scan-5 WhatsApp section workflows inside /app/ (Engineer Selection,
  Rules, Configuration import/export, copy and print).
- [x] B-scan-6 Survey inside /app/ (XLSX upload, Clear all data, worker).
- [x] B-scan-7 Dev experience: `npm run dev` serves the email and survey
  pages for /app/.
- [x] B-scan-8 Edge cases: narrow and very wide windows, storage blocked,
  frame load failure.

Round 2 (after all eight scans):
- [x] R2-1 Read through the shell code (hash handling, theme on frame
  load, state per section): no logic errors found.
- [x] R2-2 README local preview (`vite preview --mode github-pages`): every
  page serves.
- [x] R2-3 Email settings inside the frame: header logo upload, save,
  reload, logo and sender in the theme C email, settings export. All work.
- [x] R2-4 File drag-and-drop: see B-6 (fixed).
- [x] R2-5 `npm run dev` in a browser: both frames load and are themed, and
  the survey worker matches (confirms B-1).
- [x] R2-6 Background cost: with the WhatsApp dashboard mounted but
  hidden, the Email tab uses about 4 ms of script per second (under 0.5%
  CPU). Not an issue.

**Status at hand-over:** B-1 to B-6 fixed and published. `main` = `2e23da3`;
every gate passed before each publish (61 Vitest, 117 email, 13 survey,
typecheck, all golden groups, build, stage, `verify:unified` 11 checks).

Round 3 (not started; continue here):
- [x] R3-1 (on, 2026-12-15) Owner decision: warn before closing or reloading /app/ while any
  section has loaded data? It would protect work across three sections,
  but it changes behaviour and can annoy.
- [ ] R3-2 P0-1: stop the live root page loading Google Fonts (self-host
  Figtree or use system fonts). Changes the root page's look slightly, but
  not the report image.
- [ ] R3-3 Manual checks that can't run here: Edge/Firefox/Safari, a real
  Classic Outlook run of a `.ps1` downloaded from /app/, a real BMC export
  compared between /app/ and the original pages.
- [ ] R3-4 P0-15 before any shared SheetJS copy (full Phase 2): reset or
  isolate the number-format table, and compare workbooks by cells.
- [x] R3-5 A bare `/app`, `/daily-email` or `/customer-survey` (no
  trailing slash) now redirects under `npm run dev` and `vite preview`, as
  on GitHub Pages. The same plugin serves both prototype pages in preview
  even before `stage:pages`.
- [ ] R3-6 Later phases from PLAN.md: rebuild the Email and Survey screens in
  React, one shared upload, retire the old pages after sign-off.

Scan results:
- **B-scan-1:** 16 states × 2 themes (WhatsApp upload, dashboard, validation
  panel, Ticket Data, Engineer Selection, Rules, Configuration, Column
  Mapping; Email first-run window, daily, contract menu, outstanding,
  monthly, settings; Survey review; tool bar). No text below 3:1 contrast
  except one disabled button (expected). No light boxes in dark mode
  outside the email preview and signature editor, which are white on
  purpose. The scanner caught both planted test failures, so the clean
  result is real.
- **B-scan-2:** every sticky table header sits inside its own scroll box,
  print uses its own window, and the sidebar and status strip sit below the
  tool bar. No issues.
- **B-scan-4:** back/forward follow the tabs and update the title; an
  unknown hash falls back to WhatsApp; `#/survey/extra?x=1` opens Survey;
  Tab reaches the tool bar tabs, Enter switches, and focus is visible.
- **B-scan-5:** the bundled sample, Engineer Selection, Configuration
  export and re-import, Copy image (clipboard PNG 2250×1187) and Print
  (2160×1140 image in its own window) behave identically on / and inside
  /app/, with no errors.
- **B-scan-6:** inside /app/, an XLSX with a cover sheet and the header on
  row 2 works; leading zeros are kept; 3,000 rows match in the worker in
  about 0.6 s; Clear all data resets everything; the survey writes nothing
  to storage.
- **B-scan-8:** no horizontal overflow at 900, 1180 or 2560 px
  (`body { min-width: 1180px }` applies, as on the live page). Blocked and
  full storage: see B-3. A missing framed page: see B-4.
- **B-scan-3:** done in a browser with a fixed clock. `.ps1`, `.eml`,
  `.html`, clipboard (HTML and plain text) for themes A and C in daily,
  outstanding and monthly modes, plus both `.xlsx` files: **28 of 28
  byte-identical** between /app/ and /daily-email/. Clipboard copy works
  inside the frame. The "All contracts" confirm dialog appears in both.

Findings:
| # | Severity | Finding | Fix |
|---|---|---|---|
| B-1 | Medium (developers) | Under `npm run dev`, the Email and Survey sections showed the **WhatsApp app** inside their frames: Vite's SPA fallback answered `/daily-email/` and `/customer-survey/` with `index.html`. Production was not affected. | `scripts/vite-prototype-pages.mjs`, a dev-only plugin serving both prototype folders at their published paths (bare path → 301; `test/` and traversal refused). |
| B-3 | **High** (robustness) | With browser storage full or blocked, **/app/ rendered a blank page**. The WhatsApp section's save calls (`saveConfig`, `saveTheme`, …) threw inside React effects with no error boundary, so React unmounted everything, including the tool bar and the Email/Survey sections. This is realistic because all tools share one storage quota and the email tool stores images and a logo there. The same throw crashed the standalone WhatsApp page (P0-14). | `src/lib/storage.ts`: every save goes through `writeItem`, which catches, warns and returns `false`; the report keeps working for the visit. `SectionBoundary` wraps the WhatsApp section, so any future crash stays inside its section with a Reload button. **Intentional golden update:** `storage/whatsapp.json` save results only (`null`→`true` on success, throw→`false` when blocked or full); every load result and stored value is unchanged, and `email.json` is identical. Regression: `verify-unified` check 10. Closes P0-14. |
| B-4 | Low | If a framed page is missing (a host where `stage:pages` was not run), the section showed a bare "404". | The shell checks for a page-specific element after load (`readySelector`) and shows "Email Reports could not be loaded" with the fix to run. |
| B-5 | Low (cosmetic) | In dark mode, /app/ flashed the light theme until React started. | Inline script in `app/index.html` applies the saved theme before the first paint (verified with JavaScript delayed 800 ms). |
| B-6 | Medium (data loss) | Dropping a file anywhere that doesn't accept it (Email and Survey pages beside their file inputs, the tool bar, empty areas) makes the browser open the file in place of the page. In /app/ that throws away the work in **all three sections** at once. | `guardFileDrops()` on the /app/ window and on each frame ignores file drops that nothing handles. File inputs and the WhatsApp drop zone, which handle drops themselves, keep working (verified: a dropped workbook still reaches the dashboard). Regression: `verify-unified` check 11. |
| B-2 | Low (cosmetic) | In dark mode, the Email multi-select lists (ticket types, statuses) showed the browser's grey selected rows. | `embed-theme.css`: selected rows use the accent tint. |

## Codex bug-check brief (superseded 2026-12-15: Claude runs it)

Codex: you hold the baton. Check the LIVE unified app at
https://thisisskay.github.io/bmc-ticket-report-generator/app/ and the code on
`main`. Fictional data only. Don't change product code in this check: record
severity-ranked findings, with reproduction steps and file:line, in a new
section "## Codex bug check (<date>)" here, then set
`BATON: Owner — review Codex findings`.

1. Run `npm ci`, `npm test`, `npm run test:email`, `npm run test:survey`,
   `npm run typecheck`, `npm run golden:check` (add `--skip-visual` if your
   Chromium or fonts differ from BASELINE.md),
   `npm run build:gh-pages && npm run stage:pages`, and
   `NODE_PATH=… npm run verify:unified`.
2. In a browser, try every section with its fictional samples, in light and
   dark. Switch sections mid-task, reload, open deep links (`#/email`,
   `#/survey`), and test narrow and very wide windows and keyboard navigation.
3. **Email inside `/app/`:**
   - first-run settings window;
   - Email settings: save and import/export;
   - signature with an image, header logo;
   - every report mode and theme A–D;
   - Copy formatted email (clipboard inside a frame), `.html`, `.eml`,
     Classic Outlook `.ps1`, Excel;
   - compare each with the same steps on `/daily-email/`.
4. **Survey inside `/app/`:** XLSX and CSV uploads, header row, matching,
   confirm/exclude, Clear all data, and the worker on large fictional files.
5. **WhatsApp inside `/app/`:** the full workflow, including Engineer
   Selection, Rules, Configuration import/export, and JPEG/PNG/copy/print.
6. Look for:
   - theme gaps: unreadable text or white boxes in dark mode;
   - layout overlaps with the tool bar (sticky sidebar and status strip);
   - state lost when switching;
   - storage conflicts between sections;
   - anything the standalone pages do that `/app/` doesn't.

## Notes for next agent (Phase 1, historical)

- Merge `feature/daily-pivot-email-report` into `integration/unified-app`
  with a merge commit; no rebase, no squash. Expected conflicts:
  - `.github/workflows/deploy.yml`, which must no longer check out another
    branch at build time;
  - `README.md` (keep the live dashboard link first);
  - `AGENTS.md`, `vite.config.ts` (keep the Vitest `prototype/**` exclude
    from the email branch) and `package.json` (keep `test:survey`).
- Three SheetJS copies will exist after the merge (npm tarball, and the
  vendored minified copies in both prototypes). Leave them until Phase 2.
- After the merge, `prototype/daily-email/` exists in this branch.
  `check.mjs` must then pass without `--email-root`. If it doesn't, the merge
  changed an output: find out why, don't re-record.
- `.gitignore` ignores `*.csv`. The email tool's
  `samples/fictional-tickets.csv` is whitelisted by
  `prototype/daily-email/.gitignore`; confirm it survives the merge.
- Add to `package.json`: `test:email` (node test glob), `golden:check`.
  Add to CI: `golden:check --skip-visual` at minimum; the visual group needs
  the pinned environment (P0-7).
- Fix the existing deploy concurrency issue (`cancel-in-progress: true` with
  PR runs) when touching `deploy.yml` (Phase 6 at the latest).

## Open owner decisions

D1–D6 as listed in PLAN.md. Not yet answered. P0-2 (date order) also needs
an owner decision.

## Commit log

| Date | Commit | Summary |
|---|---|---|
| 2026-11-26 | `50a7120` | Plan and handoff |
| 2026-11-26 | `0b61c4e` | Baseline test counts, storage inventory, storage fixtures |
| 2026-11-26 | `1553faf` | Golden harness (`scripts/golden/`) |
| 2026-11-26 | `311b36d` | Recorded goldens (132 files) |
| 2026-11-26 | `232527f` | BASELINE golden section, Phase 0 results and findings, baton to owner |
| 2026-11-26 | `15ca475` | Phase 0.1 harness fixes |
| 2026-11-26 | `f73be7e` | Phase 0.1 goldens re-recorded (only intended changes) and review responses |
| 2026-11-26 | `f8336a6` | Phase 1: merge of `feature/daily-pivot-email-report` (`3fcc777`), self-contained deploy, CI runs email tests and golden check |
| 2026-11-26 | `c731b0f` | Phase 2: unified app at `/app/` |
| 2026-11-26 | (this commit) | README link and unified-app docs, Codex bug-check brief; then fast-forwarded to `main` |
