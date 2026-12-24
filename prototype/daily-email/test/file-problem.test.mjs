// F18 and F22b (review of 2026-12-24): a file is checked before it replaces the report on screen. Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../lib/report-core.mjs';

const HEAD=['Submit Date','Resolved Date','Last Modified Date','Ticket ID','Description','Status','Incident Type','Assigned Engineer','Assigned Group','Contract Number','Priority'];
const problem=(headers,rows=[{}])=>core.fileProblem(headers,rows);
test('F18: a file without a needed column or without tickets is refused, and the reason says what to do',()=>{
 assert.equal(problem(HEAD),'');
 assert.equal(problem(HEAD.filter(name=>name!=='Status')),'There is no column for Status. Use the complete BMC export.');
 assert.equal(problem(['Colour','Size']),'There is no column for Ticket ID, Submit Date, Status, Resolved Date. Use the complete BMC export.');
 assert.equal(problem([],[]),'There is no column for Ticket ID, Submit Date, Status, Resolved Date. Use the complete BMC export.','an empty file');
 assert.equal(problem(HEAD,[]),'It has column headings but no tickets.');
 assert.equal(problem(['Ticket ID','Submit Date','Status','Resolved Date']),'','other columns are optional');
});
test('F22b: a repeated heading is refused when the report depends on that column',()=>{
 for(const name of ['Ticket ID','Submit Date','Status','Resolved Date','Contract Number','Assigned Group','Last Modified Date']){
  const reason=`The heading ${name} appears more than once. Keep one column with that name, then load the file again.`;
  assert.equal(problem([...HEAD,name]),reason);assert.equal(problem([name.toUpperCase(),...HEAD]),reason.replace(name,name.toUpperCase()),'also in other capitals');
 }
 for(const name of ['Description','Priority','Notes'])assert.equal(problem([...HEAD,name,name]),'',name);
});
