# BMC Ticket Tools

One browser app for the daily BMC ticket work: the WhatsApp report image, the daily, monthly and outstanding email reports, and the customer satisfaction survey. Your ticket files never leave the browser.

### [Open BMC Ticket Tools →](https://thisisskay.github.io/bmc-ticket-tools/)

Works in Edge or Chrome, on a computer or a phone. Nothing to install.

**Contents:** [Daily routine](#the-daily-routine) · [Privacy](#privacy) · [Legacy standalone tools](#legacy-standalone-tools) · [For developers](#for-developers)

## The daily routine

1. **Export from BMC:** the All Tickets report, as Excel (`.xlsx`).
2. **Load it once:** open the app and press **Load BMC export**. All three tabs get it.
3. **WhatsApp:** Dashboard → **Save as JPEG** or **Copy image** → post in the group.
4. **Email:** check the date → **Open in Outlook + paste report** → <kbd>Ctrl</kbd>+<kbd>V</kbd> → Send.
5. **Survey:** load the contact list → **Find name matches** → Confirm → **Open in Outlook** → Send.

## Privacy

- Ticket files are read in your browser only. There is no server and nothing is uploaded; closing or reloading the tab clears them.
- The browser remembers settings only: column choices, engineer teams, rules, feedback counts and the theme (WhatsApp); recipients, wording, sender details, signatures, the logo and a code for each recipient you confirmed for a contract (Email); the draft text, survey link, To line, group ticks and date order (Survey). Never ticket rows, contact lists or survey decisions.
- Nothing is sent for you. Every email opens as an unsent draft that you check and send yourself.
- The app makes no requests outside this site (fonts are bundled or system fonts). The only hand-offs are the ones you click: opening Outlook or Gmail with a draft.
- The app is hosted on public GitHub Pages. Your files are still read only in your browser, but check your organization's rules before using real customer information.
- This repository holds fictional sample data only. Never commit a real BMC export, a contact list, real names or screenshots of real tickets.

## Legacy standalone tools

Before the unified app, each tool had its own page. They now live under `/legacy/`, still work and are kept for reference, but use **[BMC Ticket Tools](https://thisisskay.github.io/bmc-ticket-tools/)** for daily work: it has the same three tools plus one shared upload.

| Tool | Standalone page | More information |
| --- | --- | --- |
| WhatsApp report (the original NCC dashboard) | [Open](https://thisisskay.github.io/bmc-ticket-tools/legacy/whatsapp/) | [How the report counts tickets](docs/whatsapp-report.md) |
| Daily Pivot & Email Report | [Open](https://thisisskay.github.io/bmc-ticket-tools/legacy/daily-email/) | [prototype/daily-email/README.md](prototype/daily-email/README.md) |
| Customer Survey matching | [Open](https://thisisskay.github.io/bmc-ticket-tools/legacy/customer-survey/) | [prototype/customer-survey/README.md](prototype/customer-survey/README.md) |

Only these separate pages are legacy. The app's tabs run the same code: the WhatsApp Report tab is the original page's code (`src/`), and its report image is byte-identical to the original page's (checked automatically). The Email Reports and Customer Survey tabs load the `prototype/` pages inside the app. None of that code can be removed.

## For developers

Requirements: Node.js 22, as on GitHub.

```bash
npm ci
npm test && npm run test:email && npm run test:survey && npm run typecheck
npm run dev        # http://localhost:5173/ (the app) and /legacy/whatsapp/ (old WhatsApp page)
```

- Builds, browser checks, deployment and project structure: [docs/development.md](docs/development.md)
- How the WhatsApp report counts tickets (rules, column mapping, classification, export): [docs/whatsapp-report.md](docs/whatsapp-report.md)
- How the project got here, from the first commit to today: [TIMELINE.md](TIMELINE.md)
- Owner decisions, repeated mistakes, known limits and open findings: [docs/engineering-record.md](docs/engineering-record.md)
- Work in progress and the golden baseline: [docs/merge/](docs/merge/), starting with [HANDOFF.md](docs/merge/HANDOFF.md)
