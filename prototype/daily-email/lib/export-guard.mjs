import {contractLabel, missingContracts} from './contract-scope.mjs';
import {dedupeTickets} from './report-core.mjs';
import {dayNumber} from './ageing.mjs';

/**
 * Customer-scope safeguard shared by every export path (copy, .html, .eml,
 * Excel) in every report mode, and by the golden harness.
 * Pure: no DOM, no dialogs. Returns {block, confirm}:
 *  - block: a message; the export must not run.
 *  - confirm: a message to show in a confirmation dialog; the export runs only
 *    if the user accepts. It states the scope, recipients and ticket counts.
 * newPeople: recipients who never got the tickets of these contracts (lib/known-pairs.mjs).
 * Calculation rules are untouched: this only decides whether a delivery may
 * be produced from the report the user already sees.
 */
export const EMPTY_SCOPE_MESSAGE = 'No contract is selected. Select at least one contract, or All contracts, before exporting.';

const MODE_LABEL = {daily: 'Daily activity', pending: 'Outstanding tickets', monthly: 'Monthly pending tickets'};

/** Contracts present in the (deduplicated) export: nonblank values and the number of tickets without one. */
export function contractSummary(tickets) {
  const unique = dedupeTickets(tickets);
  const names = new Set(unique.map(ticket => ticket.contract).filter(Boolean));
  return {contracts: names.size, blank: unique.filter(ticket => !ticket.contract).length};
}

function countsLine(mode, counts) {
  if (!counts) return '';
  if (mode === 'daily') return `Tickets in this email: ${counts.created ?? 0} created, ${counts.closed ?? 0} closed/resolved, ${counts.pending ?? 0} outstanding.`;
  return `Tickets in this email: ${counts.total ?? 0} outstanding.`;
}

export function exportGuard({tickets = [], contracts = null, hasContractColumn = true, mode = 'daily', asAt = '', scopeError = '', to = '', cc = '', bcc = '', reportDate = '', counts = null, newPeople = []} = {}) {
  const missing = missingContracts(tickets, contracts);
  if (missing.length) return {block: 'Selected contracts are missing from this export: ' + contractLabel(missing) + '. Review the contracts before exporting.', confirm: null};
  if (Array.isArray(contracts) && contracts.length === 0) return {block: EMPTY_SCOPE_MESSAGE, confirm: null};
  if (mode === 'monthly' && dayNumber(asAt) === null) return {block: 'Choose the monthly reporting date.', confirm: null};
  if (mode !== 'daily' && scopeError) return {block: scopeError, confirm: null};
  const summary = contractSummary(tickets);
  // B33: ticking every contract by hand mixes customers just as All contracts does.
  const everyContract = Array.isArray(contracts) && dedupeTickets(tickets).every(ticket => !ticket.contract || contracts.includes(ticket.contract))
    && (summary.contracts > 1 || (summary.contracts > 0 && summary.blank > 0 && contracts.includes('')));
  const blank = summary.blank && (contracts === null || contracts.includes('')) ? `, plus ${summary.blank} ticket${summary.blank === 1 ? '' : 's'} with no contract` : '';
  const scope = !hasContractColumn
    ? 'Contracts: this export has no Contract column, so tickets cannot be limited to one customer.'
    : contracts === null ? `Contracts: All contracts (${summary.contracts} in this export${blank}).`
    : `Contracts: every contract in this export is selected (${summary.contracts}${blank}).`;
  const ask = (title, scopeLine, ...ending) => ({block: null, confirm: [
    title,
    '',
    `Report: ${MODE_LABEL[mode] || mode}${reportDate ? ' · ' + reportDate : ''}`,
    scopeLine,
    `To: ${String(to || '').trim() || '(not configured)'}`,
    ...[['Cc', cc], ['Bcc', bcc]].filter(([, value]) => String(value || '').trim()).map(([name, value]) => `${name}: ${String(value).trim()}`),
    countsLine(mode, counts),
    '',
    ...ending,
  ].filter((line, index, all) => line !== '' || (all[index - 1] !== '' && index > 0)).join('\n')});
  if (contracts !== null && hasContractColumn && !everyContract) return !newPeople.length ? {block: null, confirm: null}
    : ask('Check who gets these tickets.', `Contract: ${contractLabel(contracts)}`,
      `Not used together with ${contracts.length === 1 ? 'this contract' : 'these contracts'} in this browser before: ${newPeople.slice(0, 5).join(', ')}${newPeople.length > 5 ? ` and ${newPeople.length - 5} more` : ''}.`, '',
      'Select OK only if these tickets are for them; you are then not asked again. Select Cancel to choose another contract, or to change the recipients in Email settings.');
  return ask('Check the customer scope before exporting.', scope, 'Select OK only if every ticket belongs to the intended customer. Select Cancel to choose a contract.');
}
