# Customer Survey — matching preview

[Open the matching preview](https://thisisskay.github.io/bmc-ticket-tools/legacy/customer-survey/) (legacy standalone page; the same page is the Customer Survey tab of [BMC Ticket Tools](https://thisisskay.github.io/bmc-ticket-tools/)).
It picks the tickets resolved on one day, matches their requesters to your
directory for review, and prepares one unsent Outlook draft with the confirmed
customers in BCC. It never sends email and keeps no survey history.

## Workflow

**Matching uses the name only** (owner, 2026-12-14). The customer directory has two columns, **Name** and **Email**, or (owner, 2026-12-15) **First Name**, **Middle Name**, **Last Name** and **E-mail** columns, for example an Outlook contacts export; CSV, tab-separated TXT and Excel all work. The parts are joined as "First Middle Last"; a name without its middle part is only a suggestion, a surname written at the other end counts as the same name (Tan Wei Ming = Wei Ming Tan; any other word order is only a suggestion, because it may be another person). Words may be joined or split (Tan Weiming = Tan Wei Ming), but the same letters with other word ends are two people (Adrian Ang, Adriana Ng). With a **Last Name** column those words are the surname and move together, so Wei Tan John is only a suggestion for John / Wei / Tan. When the surname is not known (one Name column, a name guessed from the address, or an empty First or Last Name), two words may still change places, but a reordered name of three or more words is only a suggestion (owner, 2026-12-23). Also, when a Name column is present, the joined parts count as an alias. Email headings `Email`, `E-mail`, `Email Address`, `E-mail Address` and `Mail` are recognised. **Rows with only an email** (no name filled in) also work, and so does a list of emails only (an Email column, or one address per line with no heading). A name in the same cell is used (`Alex Example <alex@…>`); otherwise the name is guessed from the address (`john.tan@…` → John Tan; `.`, `_`, `-` and digits split words), and `tan.weiming@…` finds Tan Wei Ming; Wei Ming Tan is listed as a suggestion. Guessed names match like any other name (the evidence says the name was guessed). A company after a directory name (`Adi Example - Example Productions`, `… | …`, or `(…)` at the end) is ignored for matching. Wherever a row has one clear candidate, that person arrives selected; Unique proposals can be confirmed together with Confirm all, the others with their own Confirm. The BMC export's Customer Company and Department columns are not used.

Under **1 / BMC export** and **2 / Customer directory**, click **Choose BMC export** / **Choose directory file** or drop one XLSX, CSV or TXT file anywhere in that panel. Check the displayed filename and row count. Encoding, worksheet, header row and column choices are under **File settings and columns**: on phones it stays folded unless a required column is missing; on wider screens it is open. For Excel the tool looks for Name and Email headings in the first 30 rows of each sheet. You can also select the worksheet and header row manually. Only one sheet is used; the panel says how many addresses stand only on another one. A list without a heading row works too: when its first row is already a person, headings are added. When a row further down has an Email heading with addresses below it in other columns, the panel names that row and the people below it need a check: choose the right header row, or check their addresses.

To start from a blank file, choose **Download CSV template** (headers
`Name,Email`), add one person per row and save as CSV UTF-8 or Excel.

1. Upload BMC CSV/TXT/XLSX and a customer directory CSV/TXT/XLSX, or use both
   fictional sample buttons. CSV supports UTF-8 and BOM-marked UTF-16, comma,
   semicolon and tab separators. Maximum 20 MiB and 100,000 rows per file. Select Windows-1252 explicitly for older Windows Excel CSVs that are not UTF-8; decoding errors explain this choice, and the next file starts with Auto again. Empty columns are ignored. The worksheet with the most ticket columns is selected automatically, and original logical row numbers are retained.
2. Select worksheet and header row. Map BMC Customer Name to Name, not Submitter
   or assigned engineer. Verify that it identifies the actual requester in your
   export. Map directory Name and Email. The page names the sheet it uses when that sheet is hidden
   in the file or when another one has tickets too. Contacts come from a visible sheet when there is one;
   a person who has another address on another sheet needs a check of their own.
3. Survey tickets: status **Resolved** only (Closed, Cancelled and open tickets
   are left out) with a Resolved date on the chosen day, which starts on the
   latest Resolved date in the export. Under **EUC assigned groups**, tick the groups you want.
   The tool recognises EUC, NCC_EUC and NCCS_EUC as whole names, ignoring case.
   Only requesters of tickets in the ticked groups can reach review. Map the
   Assigned Group column before matching. The tool remembers your ticks and
   ignores older All groups and non-EUC selections. XLSX date cells are read from their stored
   value, so the display format does not matter; for CSV dates such as 03/04/2026
   the page asks whether they are day-first or month-first unless any date column of the file shows it, which counts more than the remembered choice.
   Changing the day, groups or date order clears matches and decisions. Find matches does too, and asks first.
4. Find matches. A **Unique proposal** (the name matches exactly one directory person;
   a surname may be at the other end when the directory shows which words it is, or when
   the name has only two words)
   arrives with that person pre-selected but not confirmed; **Confirm all unique
   proposals** confirms them in one step after asking (rows with a duplicate ticket ID
   are left for you). Everything else is chosen and confirmed per row. A unique
   proposal is not identity verification: check the list in step 5.
5. Review explanations, duplicate/conflict warnings and supporting details. Search
   the whole directory manually if the top five suggestions are unsuitable.
   The search takes words in any order, joined or split, without accents; it shows 20 people
   and says when there are more.
6. Confirm, exclude, mark no suitable match, or reset each ticket row. The final
   preview shows only confirmed records. A change in recipient choice invalidates
   that row's previous confirmation. Input or mapping changes clear all decisions.
7. Survey draft: set the subject, survey link and message (`{link}` is replaced
   by the link; without it the link goes at the end) and an optional To line such
   as your team mailbox. To can never hold an address from the loaded customer
   contact file, whatever its column or sheet (customers go in BCC only), and such an address is not saved; leave To empty if your mailbox is in it.
   Any other placeholder, such as `{name}`, stops the draft, because nothing would fill it in. Use the **Survey draft** button in the top corner at any
   time, even before loading files; its badge says Ready or Link needed, and the
   text is saved in this browser as you type. With two Survey windows, each keeps its own draft: when the
   other one saved a different text, a note offers it (**Use the other draft**). Step 5 shows a summary with an Edit
   survey draft button; if something is missing when you download, the draft
   window opens at that field. Download the .eml (New Outlook / Outlook on the web: open
   it and it appears as a draft; the Classic Outlook .ps1 helper was removed on
   2026-12-17 because company PCs block downloaded scripts), **Open in Outlook (desktop app)**
   (no script: a new, unsent message in your default email app with the customers in
   Bcc; over about 50 people the Bcc list is copied for pasting), or **Open in Gmail** (a new, unsent
   Gmail message in a new tab, for the Gmail account signed in to this browser; very
   long lists, over about 200 people, are copied for you to paste into Bcc). **Copy
   BCC addresses** copies the list for any other mail app, separated by semicolons as Outlook expects. Confirmed addresses go in BCC only,
   each person once; at most 500 per draft. A confirmation shows the day, groups,
   recipient count, To and subject first; Cancel gives no file. While a new file is
   being read, the send and copy buttons are off until it has loaded. Check the BCC line
   before sending.
A file that cannot be used (wrong type, locked or broken workbook, over 20 MiB,
   unreadable encoding, no tickets or no addresses in it) is rejected without touching what is loaded: the current
   file, its mapping, the review and every confirmation stay, and the panel says
   "Still using …".
8. Clear all data when done; it asks first if you have decided anything. Reload also discards files and decisions. The To line,
   subject, link, message, group ticks and date order are remembered in this browser
   (key `bmc-customer-survey:settings:v1`); "Forget saved survey settings" removes them. Another
   Survey window keeps its texts on screen, but saves them only after you change them there.

## Matching rules and limits

Exact case/whitespace, punctuation/Latin accents, reordered tokens and compact
spacing produce stronger proposals. Partial names, initials,
leading titles and one-letter edits/transpositions generate weaker suggestions (including short syllables of at least three characters when the other name parts agree). Exact matches with competing near-namesakes require review; tied weak candidates are ambiguous.
No cross-script transliteration, phonetic mapping, guessed nicknames, or percentage confidence. Common invisible formatting characters, punctuation and Latin letter variants are normalised only for proposals; original names remain visible. Supplied aliases support reordered and compact name keys. Company legal suffixes and IT/HR department expansions are narrowly normalised; other conflicts still require review.
Other-script characters are preserved. Directory conflicts (two people with one
name, one address shared by different names) and reverse matches across requester
identities require review.

Directory records have separate in-memory IDs even if names or addresses coincide.
Identical records collapse; conflicting records remain visible. Invalid addresses
cannot be confirmed. All BMC source rows remain separate; duplicate ticket IDs are
flagged rather than silently choosing a revision. Decisions never propagate to a
same-name person or another ticket. Ticket eligibility and deduplication policy
must be agreed before draft generation is added.

Matching is cached per distinct requester name, with separate per-ticket decisions. A cancellable background worker supports up to 50 million distinct-requester/directory comparisons. Large inputs with few repeated names may still need narrowing.
Review is paginated at 30 ticket rows. Validation displays the first 100 warnings
with a notice if more exist. There is no saved directory, matching-decision file,
network matching service or automated sending. Survey cooldown (someone surveyed
last week) is not applied.

## Development

From the repository root:

```sh
npm run test:survey
python3 -m http.server 4180 --bind 127.0.0.1 --directory prototype/customer-survey
```

Optional browser checks require Playwright installed separately:
`NODE_PATH=/path/to/node_modules CHROMIUM_PATH=/path/to/chromium node scripts/verify-survey.mjs`.
Omit CHROMIUM_PATH to use Playwright's installed Chromium; SURVEY_URL overrides
localhost. SheetJS mini 0.20.3 is copied from the repository's existing vendor
archive; its licence is included. No CDN is used.

## Phones

On screens up to 760px wide (also inside the app): one column, full-width buttons
of at least 44px, 16px form fields (no zoom on iPhone when typing), folded file
settings, and one card per ticket in the review with the four decisions in a 2×2
grid. `npm run verify:survey-phone` runs the whole flow by touch on an iPhone-size
and a small Android screen with fictional data.
