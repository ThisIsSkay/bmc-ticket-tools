/**
 * Survey scope (owner rule, 2026-11-26): a ticket is in scope when its status is
 * exactly "Resolved" (case and surrounding spaces ignored) and its Resolved date
 * falls on the chosen day. Assigned groups narrow it further; null means all
 * groups and [] means none. Pure: no DOM, no storage.
 */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
// The shapes of a written date, the same as in the other two tools (scripts/test/readers-agree.test.mjs compares them).
const SLASH = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/;
const YEAR_FIRST = /^(\d{4})([/.-])(\d{1,2})\2(\d{1,2})(?!\d)/;
/** 5 Dec 2026, 05-Dec-26, Dec 5, 2026, also after the name of the day. */
const NAMED = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:(\d{4}|\d{1,2})[\s.,/'-]*([a-z]{3,9})|([a-z]{3,9})\.?[\s.,/'-]*(\d{1,2})(?!\d))[\s.,/'-]*(\d{4}|\d{1,2})(?![\d:]|\.\d)/i;
/** A time that names its time zone: T17:30:00Z, 5:30 PM GMT, 17:30 +0800. */
const ZONED = /^[\sT,-]*(\d{1,2})[:.](\d{2})(?:[:.]\d{2}(?:[.,]\d+)?)?(?:\s*([ap])\.?\s?m\b\.?)?\s*(?:Z\b|(?:UTC|GMT)?([+-])(\d{1,2}):?(\d{2})?(?!\d)|(?:UTC|GMT)\b)/i;

export const isResolved = (status) => String(status ?? '').trim().toLowerCase() === 'resolved';
// Match complete team names only. A substring like NON_EUC must never qualify.
export const isEucGroup = name => /^(?:NCC_|NCCS_)?EUC$/i.test(name.trim());
export const groupLabel = (group) => group || '(no assigned group)';

function day(y, m, d) {
  if (y < 100) y += 2000;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}
/** The written day, or the day it was on this computer's clock when the time after it names a time zone. */
function localDay(y, m, d, after) {
  const written = day(y, m, d), time = written && ZONED.exec(after);
  if (!time) return written;
  const [, hour, minute, half = '', sign, hours = 0, minutes = 0] = time, morning = /a/i.test(half);
  const ahead = (sign === '-' ? -1 : 1) * (hours * 60 + +minutes), clock = half && hour <= 12 ? hour % 12 + (morning ? 0 : 12) : +hour;
  if (clock > 23 || minute > 59 || (morning && hour > 12) || Math.abs(ahead) > 840) return written; // no real time: the day still counts
  return parseDay(new Date(Date.parse(written) + (clock * 60 + +minute - ahead) * 60000));
}

/** Milliseconds as they were written: a day number loses a few thousandths of a second, more than that is meant (as in src/lib/clock.ts). */
function asWritten(ms) {
  const second = Math.round(ms / 1000) * 1000;
  return Math.abs(ms - second) <= 5 ? second : Math.round(ms);
}

/**
 * 'YYYY-MM-DD' or null. Numbers are Excel serial dates (XLSX cells). Text may be
 * ISO, a slash/dot/dash date, or use a month name. order ('dmy' | 'mdy' | null)
 * settles slash dates whose day and month could be swapped; without it they are
 * unreadable rather than guessed.
 */
export function parseDay(value, order = null) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 1 || value > 2958465) return null;
    return new Date(EXCEL_EPOCH + asWritten(value * 86400000)).toISOString().slice(0, 10);
  }
  if (value instanceof Date) return Number.isNaN(+value) ? null : day(value.getFullYear(), value.getMonth() + 1, value.getDate());
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (/^\d{5}(?:\.\d+)?$/.test(text)) return parseDay(+text); // an Excel day number, as a CSV shows a date without a format
  let m = YEAR_FIRST.exec(text);
  if (m) return localDay(+m[1], +m[3], +m[4], text.slice(m[0].length));
  m = SLASH.exec(text);
  if (m) {
    const a = +m[1], b = +m[2], y = +m[3];
    const effective = a > 12 ? 'dmy' : b > 12 ? 'mdy' : order, after = text.slice(m[0].length);
    if (!effective) return null;
    return effective === 'dmy' ? localDay(y, b, a, after) : localDay(y, a, b, after);
  }
  // "Sat Dec 05 21:15:00 SGT 2026", as Java writes a date: the year goes before the time.
  const named = text.replace(/^(\D+\d{1,2})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s+[a-z]{3,4})?)\s+(\d{4})$/i, '$1 $3 $2');
  m = NAMED.exec(named);
  if (!m) return null;
  const [first, name, last] = [m[1] ?? m[4], m[2] ?? m[3], m[5]], month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1, after = named.slice(m[0].length);
  return first.length === 4 ? localDay(+first, month, +last, after) : localDay(+last, month, +first, after);
}

/** Day/month order of the slash dates in a column: none, dmy, mdy, ambiguous or conflict. A date that does not exist (01/32/2026) says nothing. */
export function detectDateOrder(values) {
  let dmy = false, mdy = false, slash = false;
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const m = SLASH.exec(value.trim());
    const byDay = m && day(+m[3], +m[2], +m[1]), byMonth = m && day(+m[3], +m[1], +m[2]);
    if (!byDay && !byMonth) continue;
    slash = true;
    if (!byMonth) dmy = true;
    if (!byDay) mdy = true;
  }
  if (!slash) return 'none';
  return dmy && mdy ? 'conflict' : dmy ? 'dmy' : mdy ? 'mdy' : 'ambiguous';
}

/**
 * Prepare the Resolved tickets of an imported table.
 * rows: table rows (objects); map: {status, resolved, group} column names;
 * resolvedValues[i]: the Resolved date of row i as read (number for XLSX dates);
 * dateOrder: 'auto' | 'dmy' | 'mdy'; otherDates: the other dates of the file as read,
 * which prove the order when the Resolved dates do not (28/09/2026 is day first).
 */
export function prepareScope(rows, map, resolvedValues = [], dateOrder = 'auto', otherDates = []) {
  if (!map.status || !map.resolved) return {ready: false, reason: 'Map Ticket status and Resolved date to choose survey tickets.'};
  const resolved = [];
  rows.forEach((row, index) => { if (isResolved(row[map.status])) resolved.push(index); });
  const valueOf = (index) => resolvedValues[index] ?? row(rows, index, map.resolved);
  const own = detectDateOrder(resolved.map(valueOf)), file = own === 'ambiguous' ? detectDateOrder(otherDates) : own;
  const detected = file === 'dmy' || file === 'mdy' ? file : own;
  // B26: dates that prove their own order win; a remembered choice only settles a file that proves nothing.
  const order = detected === 'dmy' || detected === 'mdy' ? detected : dateOrder === 'dmy' || dateOrder === 'mdy' ? dateOrder : null;
  const needsOrder = dateOrder === 'auto' && (detected === 'ambiguous' || detected === 'conflict');
  const tickets = resolved.map((index) => ({index, day: parseDay(valueOf(index), order), group: map.group ? String(rows[index][map.group] ?? '').trim() : ''}));
  const days = [...new Set(tickets.map((t) => t.day).filter(Boolean))].sort().reverse();
  return {ready: true, detected, order, needsOrder, hasGroups: Boolean(map.group), tickets, resolvedCount: tickets.length, unreadable: tickets.filter((t) => !t.day).length, days, latest: days[0] || ''};
}
const row = (rows, index, key) => rows[index]?.[key] ?? '';

/** Every assigned group among Resolved tickets, with its count on the chosen day. */
export function groupCounts(prep, chosenDay) {
  const counts = new Map();
  for (const ticket of prep.tickets || []) {
    if (!counts.has(ticket.group)) counts.set(ticket.group, 0);
    if (ticket.day === chosenDay) counts.set(ticket.group, counts.get(ticket.group) + 1);
  }
  return [...counts].map(([name, count]) => ({name, count})).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** Indexes of the rows in scope, in source order. */
export function scopedIndexes(prep, chosenDay, groups = null) {
  if (!prep.ready || !chosenDay || (!prep.hasGroups && groups !== null)) return [];
  return prep.tickets.filter((t) => t.day === chosenDay && (groups === null || groups.includes(t.group))).map((t) => t.index);
}

/** Why matching cannot start yet, or '' when the scope is usable. */
export function scopeProblem(prep, chosenDay, groups = null) {
  if (!prep.ready) return prep.reason;
  if (prep.needsOrder) return prep.detected === 'conflict'
    ? 'Resolved dates mix day-first and month-first forms. Choose the date order, then check the tickets.'
    : 'Resolved dates such as 03/04/2026 could be day-first or month-first. Choose the date order.';
  if (!prep.resolvedCount) return 'This export has no tickets with status Resolved.';
  if (!chosenDay) return 'Choose the resolved day.';
  if (!prep.hasGroups && groups !== null) return 'Map Assigned Group in the BMC export before matching customers by group.';
  if (prep.hasGroups && Array.isArray(groups) && !groups.length) return 'No assigned group is selected. Tick an EUC group to continue.';
  if (!scopedIndexes(prep, chosenDay, groups).length) return `No Resolved tickets on ${chosenDay} in the selected groups.`;
  return '';
}
