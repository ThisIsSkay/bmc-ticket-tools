// Answers the Email Reports customer-scope question (#scopeDialog) in the browser checks.
// It is part of the page (B01, 2026-12-23), so Playwright's page.on('dialog') never sees it.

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
