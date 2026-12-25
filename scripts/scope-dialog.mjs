// Answers the Email Reports customer-scope question (#scopeDialog) in the browser checks.
// It is part of the page (B01, 2026-12-23), so Playwright's page.on('dialog') never sees it.

import { PAIRS_KEY, knownPairs } from '../prototype/daily-email/lib/known-pairs.mjs';

/**
 * Click an export button and, if the page asks about the customer scope, answer with a real click.
 * locate: selector => locator (the page or a frame). Returns the question's text, or '' when not asked.
 */
export async function clickExport(locate, selector, { accept = true, tap = false } = {}) {
  const press = (locator) => (tap ? locator.tap() : locator.click());
  await press(locate(selector));
  const dialog = locate('#scopeDialog');
  if (!(await dialog.evaluate((element) => element.open))) return '';
  const question = await dialog.innerText();
  await press(locate(accept ? '#scopeOk' : '#scopeCancel'));
  return question;
}

/**
 * Storage for a browser in which these people were confirmed for these contracts before: {contract: [addresses]}. Email
 * Reports asks only the first time (lib/known-pairs.mjs); every other combination still opens the question.
 */
export function confirmedBefore(pairs) {
  let kept = null;
  const known = knownPairs({ getItem: () => kept, setItem: (_, value) => { kept = value; } });
  for (const [contract, people] of Object.entries(pairs)) known.confirm([contract], people);
  return { [PAIRS_KEY]: JSON.parse(kept) };
}
