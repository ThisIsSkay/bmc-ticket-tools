// Audit batch 4 (2026-12-23), B19: completed tickets without a readable Resolved Date are reported.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,detectColumns,normalizeTickets,generateReport} from '../lib/report-core.mjs';
const HEAD='Ticket ID,Submit Date,Resolved Date,Status,Assigned Group,Incident Type\n';
const report=(rows,options={})=>{const {headers,rows:data}=parseCsv(HEAD+rows.join('\n'));return generateReport(normalizeTickets(data,detectColumns(headers)),{reportDate:'2026-12-22',...options});};
test('B19: unreadable and blank dates are counted',()=>{
 const rows=['INC900000001,2026-12-01,2026-12-22,Resolved,EXAMPLE_EUC,','INC900000002,2026-12-01,soon,Closed,EXAMPLE_EUC,','INC900000003,2026-12-01,,Resolved,EXAMPLE_NETWORK,','INC900000004,,,Assigned,EXAMPLE_EUC,','INC900000005,2026-12-01,,Cancelled,EXAMPLE_EUC,'];
 const result=report(rows);
 assert.deepEqual([result.counts.closed,result.missingDates],[1,{resolved:2,created:1}]);
 assert.deepEqual(report(rows,{groupFilter:'EXAMPLE_NETWORK'}).missingDates,{resolved:1,created:0},'only the report scope');
 assert.deepEqual(report(rows.slice(0,1)).missingDates,{resolved:0,created:0});
});
