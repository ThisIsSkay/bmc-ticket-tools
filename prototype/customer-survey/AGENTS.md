# Customer Survey guidance

Read HANDOFF.md and README.md. Owner rules (2026-11-26): the survey covers tickets
with status exactly Resolved whose Resolved date is the chosen day (default: latest),
restricted to explicitly ticked EUC Assigned Group values (2026-12-14); the output is ONE unsent Outlook
draft (.eml, a mailto: new message in the desktop mail app, or a
Gmail compose tab opened in this browser — owner, 2026-12-15; the Classic Outlook .ps1
was removed on 2026-12-17) with confirmed recipients
in BCC only. Open actions confirm in the in-page #sendDialog, never confirm(). Never
send, never put customers in To or Cc, no cooldown or other eligibility rules
without a new owner instruction. Matching uses the name only. A 'Unique proposal'
arrives with its person pre-selected but not confirmed; it is confirmed per row or
with the owner-approved 'Confirm all unique proposals' button (asks first, skips
duplicate ticket IDs). Owner, 2026-12-15: any row with one clear candidate (the only
candidate, or the only strong one) also arrives selected; it still needs its own Confirm.
A reordered name may be a Unique proposal only when the surname moved from one end to
the other (owner, 2026-12-23); any other order is a Suggestion. With First and Last Name
filled in, the Last Name words are the surname (`entry.surname`) and only they may move.
When the surname is not known, a reordered name of three or more words (in either file) is
always a Suggestion, whatever path finds it: Name column, guessed name, alias or spacing.
A name without its middle part (First Last for First Middle Last) is a Suggestion, also when the
parts stand in columns of their own (2026-12-24, still to be confirmed by the owner). Exception: when
the Name column itself holds the short name, that is the name. The same letters
with other word ends (Adrian Ang, Adriana Ng) are another person until somebody confirms them.
Ambiguous rows stay empty. Every non-unique row needs an explicit per-row decision.
The To line may hold no address from any sheet or column of the loaded contact list; such an address is never
saved and leaves together with its list. Delivery stays off while a replacement file is read, and a file that
cannot be used changes nothing. Contacts come from a visible sheet when there is one; a person with another address
on another sheet needs a check. Texts that were forgotten in one window are not saved again by another.
Use fictional fixtures only. Never commit customer exports, directory data or
stakeholder names. Render source fields as text or HTML-escaped strings.
Keep source data and decisions in tab memory; do not add tracking or external APIs.
The only outside hand-offs are the user-clicked Gmail compose link and mailto: link
(lib/draft.mjs gmailComposeUrl, mailtoComposeUrl): it passes Bcc, To, subject and message to the user's own Gmail and
never sends; too-long lists leave Bcc out of the link and copy it for pasting.
Only lib/settings.mjs may write storage: draft text, survey link, To line, group
ticks and date order. Never store ticket rows, names, directory records or decisions.
Preserve src/ and the separately maintained daily/monthly report prototype.
Run npm run test:survey, npm test, npm run typecheck and npm run build:gh-pages.
Use scripts/verify-survey.mjs for browser flows. Main changes trigger deployment;
follow the owner's current authorization and coordinate with the shared repository.
