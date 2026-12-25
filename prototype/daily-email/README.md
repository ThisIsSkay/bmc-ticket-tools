# BMC Daily Pivot & Email Report (prototype)

A local-only starter project for the **Daily Pivot & Email Report** navigation item that will sit beneath the existing NCC **Report Dashboard** in [bmc-ticket-tools](https://github.com/ThisIsSkay/bmc-ticket-tools). This prototype is a standalone proof of concept; it does **not** change the existing report generator. Customer email design is **provisional** until the reference design is approved.

## Test the prototype

[Open the live Daily / Monthly report prototype](https://thisisskay.github.io/bmc-ticket-tools/legacy/daily-email/) (legacy standalone page; the same page is the Email Reports tab of [BMC Ticket Tools](https://thisisskay.github.io/bmc-ticket-tools/)).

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
- Select Classic Outlook, New Outlook or Gmail. **Classic Outlook** uses **Open in Outlook + paste report** (a new message with To, Cc, Bcc and the subject filled in; paste the copied report into the body); **New Outlook/Gmail** also offer `.eml`; every client has `.html` and rich clipboard export. The Classic Outlook `.ps1` draft helper was removed on 2026-12-17 (company PCs block downloaded scripts). No credential capture and **no automatic sending**.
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
   theme A–D and use Open in Outlook + paste report, copy, HTML or EML.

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

## Next integration into existing sidebar

In `src/App.tsx` of the original BMC generator, under **Report**, display:

1. **Report Dashboard** — existing NCC screenshot/JPEG report, unchanged.
2. **Daily Pivot & Email Report** — the new feature here.
3. **Ticket Data** — existing detail view, unchanged.

Both screens should share the normalized import data and configuration. The current standalone prototype uses **Assigned Group/Contract** scope, whereas the original NCC screenshot report defines team scope through selected engineers. Before integrating, make the scope selectable and ensure the email summary totals use the same filters as its detail tables. Do not merge into the original dashboard until the customer email format and reporting rules are approved.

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

`.eml` is portable but not guaranteed to open as a ready-to-edit draft in all clients. In particular, **Classic Outlook can display the raw MIME headers/Base64 as a plain-text message rather than import an editable email**. Do not use `.eml` as the Classic Outlook primary flow.

**Classic Outlook without a script (2026-12-15):** choose Classic Outlook (or New Outlook) and click **Open in Outlook + paste report**. It copies the formatted report and, only when the copy has worked, opens a new message in your default email app with To, Cc, Bcc and the subject filled in; click in the body and press **Ctrl+V**. Attach the Excel details yourself when needed. Very long recipient lists do not fit in an Outlook link; the message then opens with the subject only.

**Classic Outlook script removed (2026-12-17):** the **Download Classic Outlook draft (.ps1)** button is gone. Company PCs blocked the downloaded script, so it did not work where the tool is used. Use **Open in Outlook + paste report** above, or **Copy formatted email** into a new Outlook message. For outstanding and monthly reports, attach the file from **Download Excel details** yourself.

**New Outlook:** `.eml` may open but draft editability varies; use Copy formatted email when necessary. **Gmail:** use Copy formatted email into the signed-in compose window. Neither client receives automatic sign-in or sends from this static browser app. Client login credentials are neither requested nor stored.

**Long links:** a web or mail address in the greeting, an introduction, the sender details or a signature is never changed, so it can be copied and opened. New Outlook and Gmail break it at the edge of the email. Classic Outlook may ignore that, so there a link longer than about 90 characters can still widen the message.

## Privacy

- Raw BMC Excel/CSV is processed only in the current browser; ticket rows never enter localStorage.
- The real workbook is **not** part of this project or ZIP.
- Generated HTML and EML include ticket data. Review recipients and confidentiality before sending.
- No network API, tracking, or email delivery. Host on a trusted local or internal network for real customer data.

## Handoff for Claude

Read `README.md`, `lib/report-core.mjs`, `lib/mail.mjs`, `lib/xlsx-lite.mjs` and tests first. Keep existing screenshot export unchanged. Once the desired customer email sample is approved, adjust `renderEmail` to match it. Priorities: integrate as **Daily Pivot & Email Report** beneath **Report Dashboard**; preserve signed-in Outlook workflow without credentials; align team and contract rules with the parent app; test rich signature branding across email clients; test the same-day created+closed case, reopened tickets, time zones, duplicates and blank assignees. Do not include genuine BMC data in Git.

## Working branch and preview

This prototype is developed on `feature/daily-pivot-email-report` inside the existing repository, stored under `prototype/daily-email/`. The main NCC screenshot report remains unchanged. GitHub Pages copies the prototype into `/daily-email/` for stakeholder testing; its saved settings live separately in browser storage.

### Rich signature images

The signature editor accepts formatted text and pasted PNG/JPEG images. A signature copied from Outlook keeps its line spacing and cell colours. One that was saved with gaps between the lines keeps them: paste it again to correct it. It also provides **Insert PNG/JPEG** for logos whose binary data is not included when copying an Outlook signature. Supported images are resized for safe local storage. HTML emails preserve rich formatting, and downloaded .eml files embed image bytes as inline Content-ID (CID) MIME attachments to avoid broken logo links.

Settings (including images) are stored in browser localStorage and can be backed up as JSON. Test in the intended email client before sending: EML draft editability and HTML clipboard image rendering vary by email client.

## Phones

Up to 760px wide (also inside the app): tables stack and scroll inside their own
boxes, buttons are at least 44px, form fields use 16px text (no zoom on iPhone),
the settings window fills the screen, and the email preview shows the whole 800px
email scaled to the screen width (the generated email is unchanged).
`npm run verify:phone` checks this with fictional data.

