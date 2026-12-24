# WhatsApp Report: how it works

Reference for the **WhatsApp Report** tab of [BMC Ticket Tools](../README.md), which is also the original standalone page.

These sections moved here from the README in December 2026 and were corrected against the app on 2026-12-23.

## Daily workflow

1. Upload the fresh BMC `.xlsx`, `.xls`, or `.csv` export.
2. The app recommends the worksheet with the ticket columns: the one with the most of Ticket ID, Submit Date, Status and Assigned Engineer, then the one with the most rows. This is useful for the supplied **AsiaPac All Tickets Report - Dynamic Preview** workbook, where the raw ticket table is not the first worksheet.
3. Confirm the automatically detected BMC columns.
4. Select the engineers who belong to **EUC**, **System**, and **Network**.
5. Confirm/edit status and category rules.
6. Open **Report Dashboard** and save the report as JPEG.

The engineer selection is remembered in browser local storage for the next day's export.

## Engineer selection defines report ownership

The BMC system is shared with teams this report does not cover (for example application or NOC teams). Ownership is decided by **your explicit engineer selection**, never by group names, and no team name is hard-coded anywhere in the source.

**A ticket contributes to EUC/System/Network metrics only if its Assigned Engineer has been explicitly selected for one of those teams.**

- An engineer can be selected for EUC, System, or Network.
- Matching is case-insensitive and trims surrounding spaces.
- One engineer/alias cannot belong to multiple teams.
- **Add engineer** lists the names in the uploaded file. Choosing a name adds the engineer. A name reached with the keyboard on the closed list waits: press Enter, or go on to another part of the page.
- **Use BMC suggestions** is an explicit, optional action: it proposes engineers based on their dominant EUC/System/Network **Assigned Group** during the latest 90 days present in the workbook. Nothing is selected automatically on import. It and **Clear** ask first when they would remove names from the team they are in now, and say how many.
- Every engineer you do not select stays **Review / Unassigned / out of scope** and is excluded from all three team totals. This is how other BMC teams are kept out of the report without naming them in code.
- A blank Assigned Engineer is never auto-assigned from its Assigned Group; it stays out of scope.
- Advanced aliases/spelling variations can still be edited (one name per line; a comma is part of the name) and imported/exported as JSON or CSV. A CSV needs the columns `team` and `alias`, in any order; other columns are ignored.

### Out-of-scope transparency

Two diagnostics show exactly what the report excluded. Both live in the configuration UI only and never appear in the exported image:

- **Engineer Selection screen** — each unselected engineer with their ticket count and the Assigned Groups they work in.
- **Report Dashboard** — an *Out of Scope / Unassigned by Assigned Group* table (group name, ticket count).

## Internal daily clock

The dashboard contains a live device clock. The clock automatically determines the report day and rolls over when the local date changes.

The exported report uses these daily rules:

- **New Tickets** = unique tickets whose **Submit Date** is the report day, except tickets that are now **Cancelled**. A ticket may count as both New and Closed if it is raised and resolved on the same day.
- **Closed** = unique tickets whose status counts as Closed (**Closed**, **Resolved** and any status you add to the Closed rule) and whose **Resolved Date** is the report day. Cancelled/Canceled tickets are never Closed throughput.
- **On/Offboarding** = all active/non-terminal tickets categorized as **Onboarding** or **Offboarding** only.
- **Pending** = every other active/non-terminal ticket after Onboarding and Offboarding are separated. This includes New, Schedule/FSC work, Pending, Work in Progress/In Progress, Waiting User Reply, On Hold, and statuses the app does not know.
- **Closed** and **Cancelled** are terminal and never contribute to the current Pending bucket.

### Exported Pending Breakdown

The upper-right summary box for each team is intentionally tied to the same Pending number shown in the Pending & Closed chart/table.

For each team:

- **Pending Breakdown — Total** = the report's Pending total.
- **Work in Progress** = tickets normalized to Work in Progress.
- **Waiting User Reply** = tickets normalized to Waiting User Reply.
- **On Hold** = tickets normalized to On Hold.
- **Pending** = all remaining tickets in the report Pending population. This normally represents BMC Pending tickets, but also acts as the summary catch-all for any active status that does not have its own exported line, so the four breakdown lines always add back exactly to the Pending total.

The separate Report Dashboard diagnostic can still split the same Pending population by ticket kind (INC / SRV / other) and Assigned Group. That diagnostic is UI-only and is never included in the exported image.

All dashboard blocks use the same normalized ticket records. Duplicate Ticket IDs are counted once in report metrics: the row with the latest **Last Modified Date** counts, or the later row in the export when that column is missing or the dates are equal. IDs that differ only in capital letters are the same ticket. This is settled before the dashboard filters, and every raw row stays visible in the detail screen. Email Reports uses the same rule.

## BMC raw export compatibility

The column detector is tuned for the supplied AsiaPac raw export and recognizes these mappings automatically:

| Report field | AsiaPac/BMC column |
| --- | --- |
| Ticket ID | `Ticket ID` |
| Assigned To | `Assigned Engineer` |
| Status | `Status` |
| Ticket type/category | `Incident Type` |
| Summary/description | `Description` |
| Created date | `Submit Date` |
| Closed date | `Resolved Date` |
| Support group | `Assigned Group` |
| Contract | `Contract Number` / `Contract ID+` |

The mapping screen remains available in case BMC changes column names in a future export. Capitals, spaces, line breaks and marks such as `_` or `*` in a heading do not matter. When a file has both `Ticket ID` and `Display ID`, Ticket ID counts. Ticket ID, Assigned To, Status, Summary/description, Created date and Closed date are required: without the description, On/Offboarding would silently read 0. The app fills a required column only when it knows the heading; otherwise you choose the column once, and the choice is remembered at once. It counts again only in files where the app finds the same as when you chose it (nothing, or the column you replaced). A heading the app knows therefore always wins in a normal export. A settings backup brings its own choices and replaces yours. `Last Modified Date` needs no mapping.

### How the file is read

WhatsApp, Email and Survey read an export by the same rules:

- **Rows:** all rows in the sheet count, also when the file records a smaller sheet size.
- **Dates:** real Excel dates are read as they are. A date typed as text, such as `10/11/2026`, follows the order that other dates in the file prove (`13/11/2026` can only be day first). Without proof the day comes first and a notice says so. The Survey asks instead.
- **Times in text:** `21:15`, `21.15`, `9:15PM` and `9:15 p.m.` mean the same. A time zone such as `Z` or `+08:00` is turned into the computer's local time. When only the time cannot be read, the day still counts.
- **Not guessed:** a day that does not exist (30 February) and digits in any other shape, such as `Sat 05/12/2026` or `20261205`. The ticket then has no readable date. Five digits, such as `46380`, are an Excel day number.
- **CSV,** also a text file that is only named `.xls`: UTF-8, UTF-16 and older Windows text (in the Survey, choose Windows-1252 for it), with commas, semicolons or tabs. A first line such as `sep=;` names the separator and is not a row. Leading zeros stay. A quotation mark inside a value, such as `24" monitor`, is ordinary text.
- **A damaged CSV is refused**, because rows would be lost or read from the wrong columns: a quotation mark that opens a value and never closes, text after a closing quotation mark, or a row with more values than there are headings.

## Ticket type and category classification

The **Ticket ID prefix** is authoritative — it is the most reliable indicator BMC provides, and it beats any wording found in the description.

| Ticket ID prefix | Ticket type | Category |
| --- | --- | --- |
| `INC…` | Incident | **Incident**, always |
| `SRV…` | Service Request | **Onboarding** / **Offboarding** / **Schedule** from keywords in the description, otherwise **Other**. The type counts only for Schedule (below) |
| `FSC…` | Forward Schedule | **Schedule**, always |
| `EVT…` | Event | **Other** (monitoring noise, not reportable engineer workload) |
| anything else | Unknown | **Other**, and the prefix is reported in validation rather than guessed at |

Prefix matching is case-insensitive and ignores surrounding whitespace.

An INC ticket stays an Incident even when its description contains words such as "onboarding", "offboarding" or "schedule". Schedule work comes from either an `FSC` ticket or an SRV ticket that matches the schedule rules; only SRV tickets can become Onboarding or Offboarding.

Default description keyword rules for service requests (editable in the UI). A keyword matches whole words, so `schedule` is not found in `schedules`; capitals and punctuation do not matter:

- **Onboarding:** onboarding, new joiner, joiner, onboard staff, onboard user, onboard new staff, onboard new user
- **Offboarding:** offboarding, terminate access, leaver, resignation, staff termination, user termination, account termination, termination of access
- **Schedule:** forward schedule, preventive maintenance, schedule, scheduled, scheduling, planned work
- **Incident:** incident, outage, unavailable, error, failure (retained for configuration; the INC prefix decides incidents)

An SRV ticket whose structured Incident Type is `Forward Schedule / Preventive Maintenance` is also classified as Schedule regardless of its description.

## Status defaults

- **New:** new, assigned, created
- **Pending:** pending
- **Closed:** closed, resolved (these two always count as Closed; you can add more)
- **Work in Progress:** work in progress, in progress, wip
- **Waiting User Reply:** waiting user reply, awaiting user, pending user, waiting for user
- **On Hold:** on hold, hold
- **Cancelled:** cancelled, canceled (always) — a separate status that never contributes to Closed throughput or outstanding backlog
- Anything else becomes **Other** until mapped.

Configurations saved by earlier versions that listed cancelled/canceled under Closed are migrated automatically on load. Keyword lists that nobody changed get the current defaults; changed lists stay. **Reset rules to defaults** restores every list.

The supplied AsiaPac raw workbook currently contains BMC values such as Closed, Cancelled, Pending, and Resolved; the editable mapping remains in place for future exports that contain additional states.

## Reference dashboard layout

The export canvas is fixed at **1800×950**, matching the wide proportions of the supplied Excel screenshot:

- upper-left: **New Tickets** column chart;
- lower-left: **Pending & Closed Tickets** chart;
- upper-right: stacked EUC, System, and Network summary boxes;
- lower-right: New Tickets input, Pending and Closed tickets input, and Feedback Form.

The chart panels use the same Excel-like white/grey gradient appearance and team colors:

- EUC — green
- System — dark blue/teal
- Network — purple/magenta

Summary/input blocks use thin black Excel-style borders and compact grey/white cells.

## Image export

The report canvas is the only DOM section captured. Buttons, filters, browser controls, and surrounding application UI are excluded.

- JPEG: **1800×950 × 1.5 = 2700×1425**
- PNG export
- Copy image to clipboard where supported
- Print / Save as PDF
- White background
- Filename: `BMC_Ticket_Report_YYYY-MM-DD.jpg`

## Screens

1. Upload Data
2. Column Mapping
3. Engineer Selection
4. Status & Category Rules
5. Report Dashboard
6. Detailed Ticket Data
7. Configuration Export / Import

Every screen and every newly loaded file starts at the top of the page, where the heading and the notices are. Everything can be used with the keyboard, also choosing a file, and screen readers announce errors, missing columns and finished exports.

## Validation behavior

- Empty and invalid workbooks show a clear import error. An earlier report stays in use. A notice names the file that failed and the one still in use: above the report, on Upload Data and in the tool bar.
- The worksheet with the ticket columns is selected automatically, but can be changed on Upload Data; a sheet picked there is loaded at once. A notice above the report names the sheet in use when another one has ticket columns too, or when it is hidden in the file. A sheet that cannot be used leaves the report as it is, with the same notice as a file that cannot be read.
- Missing required columns block processing.
- The button at the top is green (**Validation clear**) only when there is a report and nothing to review. Otherwise it gives the number of items, or says that no file is loaded, a required column is missing or an engineer is in two teams.
- Invalid dates are flagged.
- A notice above the report says when no engineer is selected, so that every ticket figure is 0, when the export has no ticket submitted or resolved today, when selected engineers have no ticket in the file, when dates can be read two ways, and how many tickets of the three teams have no readable Submit Date or, if completed, no readable Resolved Date: these miss in New and Closed on every day.
- The four export buttons are off while a new file is being read. The message that an export is completed goes away when the report changes.
- When the browser cannot save a setting, because its storage is full or blocked, a notice on every screen says so: the change counts until the page is closed.
- Filters clear with each new file, and the feedback numbers start at 0 each day.
- Blank Assigned Engineer values remain unclassified.
- Duplicate engineer aliases across teams block the report until resolved.
- An imported settings file or engineer list is applied completely, or refused with a message that names the problem: a team, list or word the app does not know or cannot use. Lists that are not in the file stay as they are.
- A word in the Closed box counts as Closed, also when another box holds it. The Rules screen names every word that has no effect in the box where it stands.
- Unknown statuses become Other.
- Service requests matching no category keyword become Other and are counted separately from Event/unknown tickets, which are Other by design.
- Unrecognized Ticket ID prefixes are listed with their counts instead of being treated as INC or SRV.
- Duplicate Ticket IDs remain visible but count once in report totals.
- The detail table retains the original imported columns and rows.
