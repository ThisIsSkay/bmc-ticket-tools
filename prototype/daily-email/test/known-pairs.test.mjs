// Release review of 2026-12-25 (bb4fbe0), finding 01: the saved recipients of one customer met the saved contract of
// another, and nobody was asked. Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {exportGuard} from '../lib/export-guard.mjs';
import {PAIRS_KEY, confirmPairs, newRecipients} from '../lib/known-pairs.mjs';

const storage = () => { const kept = new Map(); return {getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value)}; };
const ticket = (id, contract) => ({id, contract, rowIndex: 0, modifiedRank: 0});
const report = {tickets: [ticket('INC900000001', 'CN-EXAMPLE-A'), ticket('INC900000002', 'CN-EXAMPLE-B')], mode: 'pending', asAt: '2026-12-22', reportDate: '2026-12-22', counts: {total: 3}, contracts: ['CN-EXAMPLE-A'], to: 'team@customer-b.example; boss@example.com', cc: 'copy@customer-b.example'};

test('somebody who never got the tickets of this contract is named in a question', () => {
  assert.deepEqual(exportGuard({...report, newPeople: []}), {block: null, confirm: null});
  const {block, confirm} = exportGuard({...report, newPeople: ['team@customer-b.example', 'copy@customer-b.example']});
  assert.equal(block, null);
  assert.deepEqual(confirm.split('\n'), ['Check who gets these tickets.', '', 'Report: Outstanding tickets · 2026-12-22', 'Contract: CN-EXAMPLE-A', 'To: team@customer-b.example; boss@example.com', 'Cc: copy@customer-b.example', 'Tickets in this email: 3 outstanding.', '',
    'Not used together with this contract in this browser before: team@customer-b.example, copy@customer-b.example.', '', 'Select OK only if these tickets are for them; you are then not asked again. Select Cancel to choose another contract, or to change the recipients in Email settings.']);
  assert.match(exportGuard({...report, newPeople: Array.from({length: 7}, (_, i) => `p${i}@example.com`)}).confirm, /before: p0@example\.com, p1@example\.com, p2@example\.com, p3@example\.com, p4@example\.com and 2 more\./);
});

test('the other questions stay as they are', () => {
  assert.match(exportGuard({...report, contracts: null, newPeople: ['x@example.com']}).confirm, /^Check the customer scope before exporting\./);
  assert.match(exportGuard({...report, hasContractColumn: false, newPeople: ['x@example.com']}).confirm, /no Contract column/);
  assert.match(exportGuard({...report, contracts: ['CN-EXAMPLE-C'], newPeople: ['x@example.com']}).block, /missing from this export/);
});

test('only a person and a contract that were confirmed together are known', () => {
  const kept = storage(), a = 'to@customer-a.example', b = 'to@customer-b.example';
  assert.deepEqual(newRecipients(kept, ['CN-A'], [a, b]), [a, b]);
  confirmPairs(kept, ['CN-A'], [a]); confirmPairs(kept, ['CN-B'], [b]);
  assert.deepEqual(newRecipients(kept, ['CN-A'], ['TO@customer-a.example']), []);
  assert.deepEqual(newRecipients(kept, ['CN-A'], [a, b]), [b]);
  assert.deepEqual(newRecipients(kept, ['CN-A', 'CN-B'], [a, b]), [a, b], 'every contract counts');
  confirmPairs(kept, ['CN-A', 'CN-B'], [a, b]);
  assert.deepEqual(newRecipients(kept, ['CN-B'], [a, b]), []);
  assert.deepEqual(newRecipients(kept, [''], [a]), [a], 'tickets without a contract too');
});

test('what is remembered shows neither the contract nor the address', () => {
  const kept = storage();
  confirmPairs(kept, ['CN-EXAMPLE-A'], ['team@example.com']);
  assert.match(kept.getItem(PAIRS_KEY), /^\["[a-z0-9]+"\]$/);
  assert.doesNotMatch(kept.getItem(PAIRS_KEY), /example|CN-/i);
});

test('browser storage that is blocked, full or damaged only means another question', () => {
  const blocked = {getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }};
  confirmPairs(blocked, ['CN-A'], ['a@example.com']);
  assert.deepEqual(newRecipients(blocked, ['CN-A'], ['a@example.com']), ['a@example.com']);
  assert.deepEqual(newRecipients(undefined, ['CN-A'], ['a@example.com']), ['a@example.com']);
  for (const damaged of ['{', 'null', '{"a":1}', '"text"']) assert.deepEqual(newRecipients({getItem: () => damaged}, ['CN-A'], ['a@example.com']), ['a@example.com']);
});
