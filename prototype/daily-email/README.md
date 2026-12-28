# BMC Daily Pivot & Email Report

The daily, monthly and outstanding email reports of [bmc-ticket-tools](https://github.com/ThisIsSkay/bmc-ticket-tools). It runs in the browser only and does **not** change the WhatsApp report.

## Open the tool

[Open the Daily / Monthly report](https://thisisskay.github.io/bmc-ticket-tools/legacy/daily-email/) (legacy standalone page; the same page is the Email Reports tab of [BMC Ticket Tools](https://thisisskay.github.io/bmc-ticket-tools/)).

Choose **Monthly pending tickets** under Report content, upload that day's raw
export and confirm **Reporting / export date**. This includes older outstanding
tickets, subject to your selected scope; it does not filter to tickets created
that month. Monthly subject and introduction are separate fields in Email settings.
The date is today unless you choose another one, also when the page stays open overnight: the first export of the new day
shows you the report as at today instead of exporting it. A date you chose earlier is kept and named, with a **Use today** button.
The outstanding/monthly ticket list is **newest submitted first** by default (same day: higher Ticket ID first; no submit date last). **Ticket list order** switches to oldest first, and **Group tickets by assigned group** lists each group together (A to Z) with a heading row such as "NCC_EUC · 12 tickets" in the email and plain text. The dashboard, email, plain text and Excel all use the same order; totals and summaries do not change. Both choices are remembered. Use **All ticket types** / **All outstanding statuses** to include new values on later uploads. Selecting a list narrows scope; excluded values are shown with counts. Use **Save report setup** to persist scope. The monthly reporting date is preserved across uploads and is separate from the weekly age reference date. Manual scope edits remain active across
uploads. The header logo panel supports square PNGs as well as wide logos and is
visible at the top of every report (daily, outstanding, monthly) in every theme: in theme C's logo slot, otherwise in a row above the greeting.

## Current functions
- Import a BMC `.xlsx`/`.csv` export with automatic worksheet and column identification. A notice names the sheet in use when it is hidden in the file or when another one has ticket columns too.
- Apply report date, assigned-group and one or more contract filters; exclude EVT monitoring by default.
- Pivot-style summaries by assigned group and ticket type; lists of tickets **created** and **closed/resolved** on the report date, plus current outstanding tickets.
- Avoid double-counting duplicate Ticket IDs. A ticket created and closed on the same date appears in both activity lists.
- **Lists in the daily email** (2026-12-15): under Report options, tick which lists the Daily activity email includes: **Tickets created on the day** (on by default, as before), **Tickets closed/resolved on the day**, and **Outstanding (pending) tickets**. The counts and summary tables are always included. The outstanding list uses the same group, contract and EVT scope as the Outstanding count, newest submitted first, with engineer, status/priority and submitted date. The choice is remembered in this browser and applies to the preview, copy, .html, .eml and Open in Outlook.
- First-run email settings: To, Cc, Bcc, subject template, greeting and introduction. Multiple editable rich-text signature presets with clipboard PNG/JPEG paste, logo uploads and formatted Outlook signatures; selectable per export. Stored locally in the browser; export/import as JSON.
- **Two open windows:** the report in a window keeps the recipients, texts, signature and logo of that window. When another window saves different Email settings, a notice above the recipients says so; open Email settings and press **Save settings** to use the new ones. When that would change To, Cc or Bcc of this window's report and you did not edit that box here, a question names both and saves nothing without an OK. **Cancel** puts this report's own settings back into the boxes, except what you typed.
- Select Classic Outlook, New Outlook or Gmail. For Outlook, **Download .eml** gives a finished, unsent message, with the Excel details inside for outstanding and monthly reports (2026-12-28). **Open in Outlook + paste report** is the second way: a new message with To, Cc, Bcc and the subject filled in; paste the copied report into the body. Every client has `.eml`, `.html` and rich clipboard export. The Classic Outlook `.ps1` draft helper was removed on 2026-12-17 (company PCs block downloaded scripts). No credential capture and **no automatic sending**.
- Includes fictional CSV sample data. The provided real Excel workbook is intentionally **not packaged**.

- Email themes A–D (`lib/email-themes.mjs`) follow `docs/email-design/reference/variant-{A,B,C,D}.html`. The sign-off is either the selected signature profile (rich HTML and logo) or, when none is selected, the **Sender details** (name, job title, company, office phone) from Email settings; blank lines are left out and the email panel warns while they are incomplete. The introduction may use `{date}`; otherwise " for <report date>." is appended. **Copy formatted email** also puts a plain-text version of the report on the clipboard.
- In-progress fix list and status: `HANDOFF.md` in this folder.

## Outstanding customer reports

1. Upload an export or load the fictional sample.
2. Under **02 / Report options**, set **Report content** to **Outstanding tickets**.
3. Select **All contracts** to include every contract, or uncheck it and choose one or more contracts. The selected contracts are shown in the report caption and carry into the email, Excel workbook, and Outlook draft. To choose specific teams, uncheck **All assigned
   groups**, then select the groups you need. Application groups appear using
   their exact names in the uploaded export; the built-in daily sample does not
   contain an Application group.
4. Engineer names are hidden by default. Enable **Include engineer names** only
   when wanted in the report.
5. Review totals and ticket details. Under **04 / Email preview & export**, choose
   theme A–D and use Download .eml, Open in Outlook + paste report, copy or HTML.
   The `.eml` has the Excel details inside when an age reference date is chosen. The date is
   remembered; from the next day on the box above the buttons says that it is an older one.

The email shows at most seven ticket types in a row: with more, the six largest have a column and the
others are added up as **Other types**. The page and the Excel details show every type.

Outstanding includes all current non-terminal statuses in the uploaded snapshot,
not just the literal Pending status. Closed, Resolved, Cancelled and Canceled
are excluded by the existing reporting rules. The selected daily date does not
limit outstanding tickets. No export timestamp or historical backlog is inferred.
Group selection applies after duplicate resolution, so reassigned tickets cannot
reappear under an older group. Selecting no groups produces an empty report.

The outstanding subject and introduction have separate fields in **Email settings**.
Mode, engineer visibility and these fields are saved locally and in settings backups.
Group and contract choices stay when a new file is loaded. A chosen group or contract that
the file does not have is named and stops the export until you untick it; tickets in groups
you have not ticked are listed. When all contracts are selected, with the box or one by one,
every export first asks you to check the customer; the question names the scope and every
recipient (To, Cc and Bcc), and starts on **Cancel**. With one or more contracts chosen, the
same question comes only when somebody in To, Cc or Bcc was not confirmed for that contract in
this browser before; after **OK** it does not come again for them, until **Clear saved scope**
(under Outstanding tickets) makes the page forget the answers. The scope notice is a
reminder to check the intended customer; a contract is not assumed to identify a
customer automatically. Drafts remain unsent until reviewed and sent in your client.

## Weekly ageing setup and Excel delivery

In Outstanding tickets, click **Use weekly ageing setup**, then enter the
**Age reference date**. The setup selects Incident and Service Request with raw
Assigned and Pending statuses. Change the multi-select lists to narrow or expand
that scope. The ageing bands are 0–7, 8–14, 15–30, 31–60 and over 60 calendar days
since submission, with separate unknown/future categories. This does not show
historical backlog or time spent in a status.

Weekly setup enables **Email summaries only**; full details are in **Download
Excel details**: download it and attach it to the email yourself. The workbook needs an
age reference date. Workbooks over 5 MB require a narrower scope.

Use Email settings to upload a PNG/JPEG header logo; it appears at the top of every report in every theme.
The saved thumbnail and status remain visible after the filename clears. Files
must be at most 8 MiB and are resized to fit 360×120; a roughly 3:1 image works
best in the 120×40 header slot. Failed saves retain your previous logo.
Other themes keep their approved header designs. Save settings, then **Export
settings** to save one report setup including current filters and recipients. The file gets
the scope on screen; the scope saved in the browser stays as it is.
Import restores it. A file with a damaged value or a wrong email address is refused with the
reason and changes nothing. A saved group or contract that the ticket file does not have stops the
export until you untick it or choose **Clear saved scope**, which returns to all contracts, groups,
types and statuses without monitoring (EVT) tickets and leaves the date alone. Multiple named report
presets are deferred. Imported tickets are never stored in the settings file.
Signatures and the header logo are saved as soon as you change them; everything else in Email settings
is saved with **Save settings**. The window closes with ×, Escape or a click outside it; what was typed
without Save settings is then dropped. Every upload button also works with the keyboard (Tab, then Enter).

## Run

Requires Node.js 20+; no npm installation or external dependencies.

```bash
npm run dev
# then visit http://localhost:4173
npm test
```

For a static site, the directory can also be hosted over HTTPS. Browsers differ in what they allow for the clipboard; Chrome or Edge is recommended.

This page uses **Assigned Group/Contract** scope; the WhatsApp report uses the selected engineers.

## Reporting rules

- Created = ticket's Submit Date matches selected report date (including cancelled, if submitted that day).
- Closed = current raw BMC status is Closed or Resolved **and** Resolved Date matches selected report date.
- Pending = current status is not Closed, Resolved or Cancelled. This is a **current snapshot**, not a historical as-of backlog.
- Ticket IDs deduplicate by Last Modified Date, then last row order in exported file.
- EVT events excluded by default; can be included.
- A completed ticket without a readable Resolved Date, or any ticket without a readable Submit Date, is in no daily figure; a notice says how many there are.
- A daily email for a date before the newest activity in the file (any contract or group, also Last Modified Date) says **Outstanding at export**, because that count is a current snapshot.
- The file is read by the same rules as in the other tabs: docs/whatsapp-report.md, "How the file is read".
- A file is refused, with the reason, when a column for Ticket ID, Submit Date, Status or Resolved Date is missing, when one of these or Contract, Assigned Group or Last Modified Date appears twice, or when it has no tickets. The report that is on screen stays.
- Emptying **Report date** changes nothing in the report: the last one stays, and a note asks for a date.

**Snapshot limitation:** a reopened ticket with a current status of Pending does not count as closed on an earlier date based on its old Resolved Date. Historical throughput requires BMC lifecycle audit data. Duplicate ordering can also be wrong if export rows aren't chronological and lack a modified timestamp; audit before operational use.

## Email client limitations

**Outlook, the finished email (2026-12-28):** press **Download .eml** and open the downloaded file. It is a new, unsent message with the recipients, the subject and the report as in the preview. An outstanding or monthly report also has the Excel details attached, the same file as **Download Excel details**. Those need an age reference date and may have up to 5 MB; otherwise the email is made without them and the page says so. Check the message, then press **Send**. Open the newest file: older ones stay in your Downloads folder with the older report, and hold ticket data. Delete them when you no longer need them. The name says the day of the report; when an older reference date is chosen, also the day on which the file was made.

- **Tried in Outlook** by the owner, with made-up data: it worked. **Not tried:** a Bcc line; check it in the message.
- Choose a signature in the tool: whether Outlook adds its own to such a message is not known.
- Some versions of New Outlook are [reported](https://learn.microsoft.com/en-gb/answers/questions/2242426/new-outlook-opening-eml-file-with-x-unsent-1-remov) to lose the text or the attachment of such a file. Then use the second way.
- Until 2026-12-28 the button was hidden for Classic Outlook, because of a note of 2026-11-10 that it can show such a file as raw code. The likely cause was the first version of the file and not Outlook: an empty Cc or Bcc left an empty line inside its headers. That was corrected on 2026-11-10, and a strict reader checks it now (`test/eml-file.test.mjs`).

**Outlook, the second way (2026-12-15):** click **Open in Outlook + paste report**. It copies the formatted report and, only when the copy has worked, opens a new message in your default email app with To, Cc, Bcc and the subject filled in; click in the body and press **Ctrl+V**. Attach the Excel details yourself when needed. Very long recipient lists do not fit in an Outlook link; the message then opens with the subject only.

**Classic Outlook script removed (2026-12-17):** the **Download Classic Outlook draft (.ps1)** button is gone. Company PCs blocked the downloaded script, so it did not work where the tool is used.

**Gmail:** use Copy formatted email into the signed-in compose window; Gmail does not open an `.eml` as a draft. No client receives automatic sign-in or sends from this static browser app. Client login credentials are neither requested nor stored.

**Long links:** a web or mail address in the greeting, an introduction, the sender details or a signature is never changed, so it can be copied and opened. New Outlook and Gmail break it at the edge of the email. Classic Outlook may ignore that, so there a link longer than about 90 characters can still widen the message.

## Privacy

- Raw BMC Excel/CSV is processed only in the current browser; ticket rows never enter localStorage.
- The real workbook is **not** part of this project or ZIP.
- Generated HTML and EML include ticket data. Review recipients and confidentiality before sending.
- No network API, tracking, or email delivery. Host on a trusted local or internal network for real customer data.

## Where it lives

The code is in `prototype/daily-email/`. The build copies it to `/legacy/daily-email/`, and the Email Reports tab of the app loads that page. Its saved settings live separately in browser storage.

### Rich signature images

The signature editor accepts formatted text and pasted PNG/JPEG images. A signature copied from Outlook keeps its line spacing and cell colours. One that was saved with gaps between the lines keeps them: paste it again to correct it. It also provides **Insert PNG/JPEG** for logos whose binary data is not included when copying an Outlook signature. Supported images are resized for safe local storage. HTML emails preserve rich formatting, and downloaded .eml files embed image bytes as inline Content-ID (CID) MIME attachments to avoid broken logo links.

Settings (including images) are stored in browser localStorage and can be backed up as JSON. Test in the intended email client before sending: EML draft editability and HTML clipboard image rendering vary by email client.

## Phones

Up to 760px wide (also inside the app): tables stack and scroll inside their own
boxes, buttons are at least 44px, form fields use 16px text (no zoom on iPhone),
the settings window fills the screen, and the email preview shows the whole 800px
email scaled to the screen width (the generated email is unchanged).
`npm run verify:phone` checks this with fictional data.

