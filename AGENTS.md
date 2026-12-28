# Project guidance

BMC Ticket Tools: one browser-only app with three tools (WhatsApp Report, Email Reports, Customer
Survey) for an IT service desk in Singapore. Read [docs/engineering-record.md](docs/engineering-record.md)
first (decisions, repeated mistakes, open findings), then the newest section of docs/merge/HANDOFF.md.
The Survey has its own rules in prototype/customer-survey/AGENTS.md; the email tool's history is in
prototype/daily-email/HANDOFF.md.

## How we work (owner, 2026-12-24)

Own a task from the requirement to the verified result, without reminders or routine questions. The
method follows [pstack](https://github.com/cursor/plugins/tree/main/pstack).

1. **Understand.** Name the acceptance criteria and what could break. For a defect, reproduce it in the
   built app and find the cause first. A fix without evidence is a guess and does not ship.
2. **Failing test first**, in its own commit, failing for the reason you expect.
3. **Smallest change** that meets the criteria. Then look for the same mistake in the other two tools:
   they share rules, not code.
4. **Verify what the user gets:** the screen, the image, the clipboard, the bytes of the .eml, the cells
   of the .xlsx. A test that passes is not that proof by itself.
5. **Try to break it:** other files, other order, twice, interrupted, slow (`npm run verify:slow`), two
   windows, settings saved by an older version, midnight, the end of a month or year.
6. **Independent review** by subagents who get the owner's requirement and the code, not your
   explanation. A finding counts when a run proves it; run it again yourself. Without subagents, make
   separate passes and call them self-review. The author alone never declares the work correct.
7. **Repeat** until the criteria hold. After two failed fixes with one idea, test the idea itself. After
   three, start again from the facts.
8. **Record** decisions, limits and open findings in docs/engineering-record.md. When a mistake happens
   twice, build a check that stops it; do not write another warning.

**Ask the owner only** about an unclear or conflicting business rule, a visible change nobody approved,
publishing, anything irreversible, sensitive data, messages to other people, or missing access. Give the
problem, why it matters, the options with their consequences, and your recommendation. Continue with
everything that does not depend on the answer.

**Never:** update `main` or publish without the owner's approval; rewrite history; weaken, skip or delete
a test, or record an expected output again, to get a pass; use real tickets, names or addresses in files,
tests or messages (only exception: the owner's own name in src/unified/BrandMark.tsx, at their request); call a skipped, blocked or inconclusive check a pass.

### Gates

Give each one PASS, FAIL, BLOCKED, INCONCLUSIVE or NOT APPLICABLE before calling a task done, and explain
everything that is not PASS. A failed gate sends the task back to its step.

1 requirements understood · 2 acceptance criteria · 3 existing behaviour understood · 4 root cause ·
5 implementation complete · 6 tests pass · 7 new tests proven (they fail without the change) · 8 real app
checked · 9 independent review · 10 data correct · 11 nothing unintended changed · 12 documentation ·
13 ready for release

End a batch with: defects resolved and discovered, files, tests with real results, how the tests were
proven, your own corrections, risks, what is not verified, what remains, and the verdict **GO**,
**CONDITIONAL GO** or **NO-GO**.

### Rules and what enforces them

| Rule | Enforced by |
|---|---|
| No real data in files or commit messages | `check:privacy` before every push (scripts/hooks) and first on GitHub. With real exports at hand: `git config privacy.exports <folder>` |
| Everything passes on the exact commit; nothing skipped counts as a pass | `npm run check`; GitHub runs `build` and `browser` on the development branch and before each deploy |
| No test disappears | `atLeast` in scripts/check-all.mjs; every scripts/verify-*.mjs runs automatically |
| Tests notice mistakes | `npm run prove`: one deliberate error per rule (scripts/test/deliberate-errors.mjs). Add one with every new rule |
| The three tools read a file alike | scripts/test/readers-agree.test.mjs |
| Outputs change only on purpose | `golden:check`. A changed file needs a field-by-field proof in docs/merge/BASELINE.md (judgement) |
| Images are compared in the recorded browser | scripts/lib/recorded-browser.mjs |
| Only `main` is published | deploy.yml, `deploy` job. When: the owner decides (judgement) |
| Nothing leaves the browser, no customer data is stored | verify-unified, verify-survey |
| Email HTML is safe for Classic Outlook | prototype/daily-email/test/report.test.mjs, all themes and modes |
| The .eml has the layout that worked in Outlook | prototype/daily-email/test/eml-file.test.mjs, verify-eml. Another layout is tried there by the owner first (judgement) |
| Customers only in BCC, only after confirming | Survey tests, verify-survey, verify-delivery (reads the .eml) |

### Commands

```sh
npm run check          # the complete suite, about 1 minute; needs NODE_PATH=<dir containing playwright>
npm run verify:slow    # browser checks as on a slow laptop
npm run prove -- --only=survey    # do the tests notice deliberate errors? Works on throwaway copies
npm run check:privacy -- --against=<folder of real exports, outside the project>
```

Building, testing and publishing in detail: docs/development.md. Work on `integration/unified-app`; when
only `main` exists, create that branch from `main` first: GitHub then checks each push without publishing it;
publishing means fast-forwarding `main` to the approved commit and confirming the deployed commit.

## Email HTML rules

Generated daily report emails must remain safe for the Classic Outlook Word
renderer. Use tables for layout, keep all styles inline, and set
`font-family:Arial,Helvetica,sans-serif` on every text-bearing `p`, `h1`,
`h2`, `td`, and `th`. Use solid hexadecimal backgrounds and 1px solid
borders. Do not add classes, `<style>` blocks, web fonts, flexbox, grid,
float, position, border radius, gradients, shadows, SVG, or background images.
Keep the outer table at 800px and the content table at 736px. Use `bgcolor`
alongside `background-color` for filled cells, preserve the Outlook-safe
spacer-cell and accent-bar patterns, and escape every ticket value before
inserting it into HTML. Missing values render as `—`.
