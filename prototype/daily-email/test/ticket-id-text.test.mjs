// B07 (2026-12-23): a ticket ID copied out of the email must be exactly the ID in BMC.
// Classic Outlook needs hidden break characters in long unbroken values, but never in an ID.
// Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv, detectColumns, normalizeTickets, generateReport} from '../lib/report-core.mjs';
import {buildPendingView} from '../lib/pending-report.mjs';
import {renderEmail, renderPendingEmail} from '../lib/mail.mjs';

const IDS = ['INC000000900001', 'SRV000000900002', 'FSC000000900003', 'EVT000000900004', 'WWW000000900005'];
const csv = 'Ticket ID,Submit Date,Resolved Date,Status,Assigned Group,Description\n'
  + IDS.map((id) => `${id},2026-12-10,,Pending,EXAMPLE_EUC,Fictional outstanding\n${id.replace('9', '8')},2026-12-22,2026-12-22,Resolved,EXAMPLE_EUC,Fictional closed\n`).join('');
const {headers, rows} = parseCsv(csv);
const report = generateReport(normalizeTickets(rows, detectColumns(headers)), {reportDate: '2026-12-22', excludeEvents: false});
const settings = {greeting: 'Hi', intro: 'x', pendingIntro: 'x', signatures: [], dailySections: {created: true, closed: true, pending: true}};

for (const variant of ['A', 'B', 'C', 'D']) {
  test(`theme ${variant}: every 15-character ticket ID can be copied and searched as it is`, () => {
    const daily = renderEmail(report, settings, {reportDate: '2026-12-22', excludeEvents: false}, variant);
    for (const id of IDS) for (const value of [id, id.replace('9', '8')]) assert.ok(daily.includes(value), `daily ${value}`);
    for (const showEngineer of [false, true]) for (const groupBy of [false, true]) for (const monthly of [false, true]) {
      const view = {...buildPendingView(report, {asAt: '2026-12-22', excludeEvents: false, groupBy}), monthly};
      const html = renderPendingEmail(view, {...settings, showEngineer}, variant);
      for (const id of IDS) assert.ok(html.includes(id), `${monthly ? 'monthly' : 'outstanding'} engineer=${showEngineer} grouped=${groupBy} ${id}`);
    }
  });
}

test('an over-long value in the ID column can still wrap, so the email keeps its width', () => {
  const long = 'X'.repeat(60);
  const odd = parseCsv(`Ticket ID,Submit Date,Resolved Date,Status,Assigned Group,Description\n${long},2026-12-10,,Pending,EXAMPLE_EUC,Fictional\n`);
  const r = generateReport(normalizeTickets(odd.rows, detectColumns(odd.headers)), {reportDate: '2026-12-22', excludeEvents: false});
  const html = renderPendingEmail(buildPendingView(r, {asAt: '2026-12-22'}), settings, 'A');
  assert.ok(!html.includes(long) && html.replace(/&#8203;/g, '').includes(long));
});
