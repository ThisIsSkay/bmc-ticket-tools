/**
 * Survey email draft (owner instruction, 2026-11-26): ONE unsent draft with the
 * confirmed recipients in BCC, so customers never see each other's addresses.
 * Outputs: an .eml file (X-Unsent) for New Outlook / Outlook on the web, and Gmail and
 * Outlook (mailto) compose links (below). The Classic Outlook PowerShell helper was
 * removed on 2026-12-17 (owner): company PCs block downloaded scripts.
 * Nothing here sends mail, calls a network service or stores data.
 */
import {validEmail} from './match.mjs';
export const DEFAULT_DRAFT = Object.freeze({
  to: '',
  subject: 'Customer satisfaction survey',
  link: '',
  message: 'Dear Customer,\n\nYour recent IT support ticket has been resolved. We would appreciate a few minutes of your time to tell us about your experience:\n\n{link}\n\nThank you.\nIT Service Desk',
});
export const MAX_RECIPIENTS = 500; // Exchange Online's default per-message recipient limit.
// One address rule for matching and for the draft (CX-8, 2026-12-15): an address the directory
// accepts (e.g. alex.o'neil@…) must reach BCC, never vanish between review and draft.
const ADDRESS = {test: (value) => validEmail(String(value ?? ''))};
const F = 'font-family:Arial,Helvetica,sans-serif;';
const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** Split a To line into valid and invalid addresses. */
export function addressList(text) {
  const items = String(text || '').split(/[;,\n]+/).map((x) => x.trim()).filter(Boolean);
  return {valid: items.filter((x) => ADDRESS.test(x)), invalid: items.filter((x) => !ADDRESS.test(x))};
}

/**
 * Every email address inside one contact-list cell, in lower case (B22, 2026-12-23). An apostrophe
 * can be part of an address (pat.o'neil@…) or a quote around it ('alex@…'), so both readings count:
 * the To guard must never miss a customer.
 */
export function addressesIn(value) {
  const found = String(value ?? '').replace(/mailto:/gi, ' ').match(/[^\s<>;,"()[\]]+@[^\s<>;,"()[\]]+/g) || [];
  return [...new Set(found.flatMap((x) => [x, x.replace(/^'+|'+$/g, '')]).filter(Boolean).map((x) => x.toLowerCase()))];
}

/** Each address once (case-insensitive), first spelling and order kept. */
export function uniqueRecipients(emails) {
  const seen = new Set(), out = [];
  for (const email of emails) {
    const value = String(email ?? '').trim();
    if (!ADDRESS.test(value) || seen.has(value.toLowerCase())) continue;
    seen.add(value.toLowerCase());
    out.push(value);
  }
  return out;
}

export function linkProblem(link) {
  const value = String(link ?? '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || /\s/.test(value)) throw Error();
  } catch { return 'The survey link must be a full web address starting with https://'; }
  return '';
}

/** Why the draft cannot be made yet, or ''. */
export function draftProblem({recipients = [], customers = [], to = '', subject = '', link = '', message = ''} = {}) {
  if (!recipients.length) return 'Confirm at least one recipient first.';
  if (recipients.length > MAX_RECIPIENTS) return `${recipients.length} recipients is over ${MAX_RECIPIENTS}, the usual Outlook limit for one email. Tick fewer groups.`;
  const toLine = addressList(to);
  if (toLine.invalid.length) return 'The To line has an address that is not valid: ' + toLine.invalid.join(', ');
  // CX-1/CX-13: a customer in To would be visible to every surveyed customer. Customers go in BCC
  // only, so To may hold no BCC recipient and no address from the loaded customer contact list.
  const inBcc = new Set([...recipients, ...customers].map((r) => String(r).toLowerCase()));
  const clash = toLine.valid.filter((x) => inBcc.has(x.toLowerCase()));
  if (clash.length) return `The To line has a customer address (${clash.join(', ')}). Customers go in BCC only: remove it from To, or leave To empty. Any address in the customer contact list counts as a customer.`;
  if (!String(subject).trim()) return 'Add a subject.';
  if (!String(message).trim()) return 'Add a message.';
  const problem = linkProblem(link);
  if (problem) return problem;
  if (String(message).includes('{link}') && !String(link).trim()) return 'Add the survey link, or remove {link} from the message.';
  return '';
}

/** Plain-text body: {link} becomes the link; without the placeholder the link goes at the end. */
export function messageText(message, link) {
  const text = String(message ?? '').replace(/\r\n?/g, '\n');
  const url = String(link ?? '').trim();
  if (text.includes('{link}')) return text.replaceAll('{link}', () => url); // a function: $& in a link is just text (B34)
  return url ? text.replace(/\s*$/, '') + '\n\n' + url : text;
}

/** Outlook-safe HTML body: one table, inline Arial on every text element, escaped text. */
export function messageHtml(message, link, subject = '') {
  const url = String(link ?? '').trim();
  const anchor = url ? `<a href="${escapeHtml(url)}" style="${F}color:#0B5CAD;text-decoration:underline;">${escapeHtml(url)}</a>` : '';
  let text = String(message ?? '').replace(/\r\n?/g, '\n');
  if (!text.includes('{link}') && url) text = text.replace(/\s*$/, '') + '\n\n{link}';
  const paragraphs = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean)
    .map((block) => `<p style="margin:0 0 14px 0;${F}font-size:14px;line-height:21px;color:#1F2933;">${escapeHtml(block).replaceAll('{link}', () => anchor).replace(/\n/g, '<br />')}</p>`);
  return `<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8" /><title>${escapeHtml(subject)}</title></head><body style="margin:0;padding:0;background-color:#FFFFFF;"><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;border-collapse:collapse;"><tbody><tr><td style="padding:16px 24px;${F}font-size:14px;line-height:21px;color:#1F2933;">${paragraphs.join('')}</td></tr></tbody></table></body></html>`;
}

const utf8Base64 = (text) => { const bytes = new TextEncoder().encode(text); let data = ''; for (let i = 0; i < bytes.length; i += 8192) data += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(data); };
const fold76 = (s) => s.match(/.{1,76}/g)?.join('\r\n') || '';
const oneLine = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
const header = (v) => /^[\x20-\x7e]*$/.test(oneLine(v)) ? oneLine(v) : `=?UTF-8?B?${utf8Base64(oneLine(v))}?=`;
// One address per folded line keeps every header line far below the 998-character limit.
const addressHeader = (name, list) => list.length ? [`${name}: ${list.join(',\r\n ')}`] : [];

/** RFC 5322 unsent draft. Recipients go in Bcc only; To holds only the optional To line. */
export function renderSurveyEml({to = '', bcc = [], subject = '', message = '', link = '', now = new Date()} = {}) {
  const recipients = uniqueRecipients(bcc);
  const boundary = 'bmc-survey-' + now.getTime().toString(36);
  return [
    'X-Unsent: 1',
    'MIME-Version: 1.0',
    'Date: ' + now.toUTCString(),
    ...addressHeader('To', addressList(to).valid),
    ...addressHeader('Bcc', recipients),
    'Subject: ' + header(subject),
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    fold76(utf8Base64(messageText(message, link))),
    '--' + boundary,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    fold76(utf8Base64(messageHtml(message, link, oneLine(subject)))),
    '--' + boundary + '--',
    '',
  ].join('\r\n');
}

export const draftFilename = (day, extension) => `Customer_Survey_Draft_${String(day || 'undated').replace(/[^0-9A-Za-z-]/g, '_')}.${extension}`;

/**
 * Gmail in the browser (owner request, 2026-12-15): a compose link for the Gmail
 * account signed in to this browser. It opens a NEW, unsent message; the user
 * checks it and presses Send. Customers go in Bcc only. Opening it hands the
 * recipients, subject and message to Google (the user's own mail service), so it
 * runs only when the user clicks the Gmail button.
 * Very long links fail at Google, so above GMAIL_URL_LIMIT the Bcc is left out of
 * the link and `bccInUrl` is false: the caller copies the Bcc list for pasting.
 */
export const GMAIL_URL_LIMIT = 6000;
const GMAIL_BASE = 'https://mail.google.com/mail/?view=cm&fs=1&tf=1';
export function gmailComposeUrl({to = '', bcc = [], subject = '', message = '', link = ''} = {}) {
  const enc = encodeURIComponent; // %20 for spaces: Gmail does not turn + into a space
  const recipients = uniqueRecipients(bcc);
  const toLine = addressList(to).valid;
  const rest = (toLine.length ? '&to=' + enc(toLine.join(',')) : '') + '&su=' + enc(oneLine(subject)) + '&body=' + enc(messageText(message, link));
  const withBcc = GMAIL_BASE + (recipients.length ? '&bcc=' + enc(recipients.join(',')) : '') + rest;
  if (withBcc.length <= GMAIL_URL_LIMIT) return {url: withBcc, bccInUrl: true, recipients};
  // CX-10: the message alone can be too long for a link; then nothing is opened.
  const url = GMAIL_BASE + rest;
  return {url, bccInUrl: false, recipients, tooLong: url.length > GMAIL_URL_LIMIT};
}

/**
 * Outlook desktop without a script (owner, 2026-12-15: the Classic Outlook .ps1 did
 * not work on the owner's PC). A mailto: link opens a NEW, unsent message in the
 * default mail app (Classic Outlook when it is the default): customers in Bcc, the
 * optional To line, subject and the plain-text message. Nothing is sent.
 * Outlook drops very long mailto links, so above MAILTO_URL_LIMIT the Bcc is left out
 * and `bccInUrl` is false: the caller copies the Bcc list for pasting.
 * Addresses are joined with ';', which Classic Outlook always accepts.
 */
export const MAILTO_URL_LIMIT = 1900;
export function mailtoComposeUrl({to = '', bcc = [], subject = '', message = '', link = ''} = {}) {
  const enc = encodeURIComponent;
  const recipients = uniqueRecipients(bcc);
  const toLine = addressList(to).valid;
  const body = messageText(message, link).replace(/\n/g, '\r\n');
  const tail = 'subject=' + enc(oneLine(subject)) + '&body=' + enc(body);
  const base = 'mailto:' + toLine.map(enc).join(';') + '?';
  const withBcc = base + (recipients.length ? 'bcc=' + recipients.map(enc).join(';') + '&' : '') + tail;
  if (withBcc.length <= MAILTO_URL_LIMIT) return {url: withBcc, bccInUrl: true, recipients};
  const url = base + tail;
  return {url, bccInUrl: false, recipients, tooLong: url.length > MAILTO_URL_LIMIT};
}
