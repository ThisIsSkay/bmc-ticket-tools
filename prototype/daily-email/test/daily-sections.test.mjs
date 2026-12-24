// Daily email lists (owner, 2026-12-15): created (default), closed/resolved and outstanding
// tickets can be chosen. The default output is unchanged. Fictional tickets only.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseCsv,detectColumns,normalizeTickets,generateReport} from '../lib/report-core.mjs';
import {renderEmail,renderPlainText} from '../lib/mail.mjs';
import {normalizeDailySections} from '../lib/pending-report.mjs';
import {normalizeSettings} from '../lib/settings-persistence.mjs';
const data=`Ticket ID,Submit Date,Resolved Date,Last Modified Date,Status,Assigned Engineer,Assigned Group,Description,Incident Type,Contract Number,Priority
INC001,2026-11-10,,,Pending,Alex,EUC,Printer offline,Incident,AAA,High
INC002,2026-11-09,2026-11-10,,Resolved,Alex,EUC,Password reset,Incident,AAA,Low
SRV003,2026-11-10,2026-11-10,,Closed,Jamie,NET,New laptop,Service Request,BBB,Medium
INC004,2026-11-01,,,In Progress,Jamie,NET,VPN <slow> & "drops",Incident,BBB,Medium
INC005,2026-11-05,,,Assigned,Chris,EUC,Monitor flicker,Incident,AAA,
`;
const {headers,rows}=parseCsv(data);const report=generateReport(normalizeTickets(rows,detectColumns(headers)),{reportDate:'2026-11-10'});
const base={greeting:'Hi',signatures:[],signatureId:''},filters={excludeEvents:true};
const VARIANTS=['A','B','C','D'];

test('settings: created on by default, the others off; only booleans survive',()=>{
 assert.deepEqual(normalizeDailySections(undefined),{created:true,closed:false,pending:false});
 assert.deepEqual(normalizeDailySections({created:false,closed:'yes',pending:true}),{created:false,closed:false,pending:true});
 assert.deepEqual(normalizeSettings({dailySections:{pending:true}},{}).dailySections,{created:true,closed:false,pending:true});
});
test('default choice gives exactly the original daily email',()=>{
 for(const v of VARIANTS){
  assert.equal(renderEmail(report,{...base,dailySections:{created:true,closed:false,pending:false}},filters,v),renderEmail(report,base,filters,v),v);
 }
 assert.equal(renderPlainText(report,{...base,dailySections:{created:true}},filters),renderPlainText(report,base,filters));
});
test('outstanding tickets: same scope as the KPI, newest first, escaped, Outlook-safe',()=>{
 for(const v of VARIANTS){
  const html=renderEmail(report,{...base,dailySections:{created:true,closed:false,pending:true}},filters,v);
  assert.match(html,new RegExp(`Outstanding tickets \\(${report.counts.pending}\\)`),v);
  const order=['INC001','INC005','INC004'].map(id=>html.lastIndexOf(id));
  assert.ok(order.every((n,i)=>n>0&&(i===0||n>order[i-1])),`${v}: newest submitted first ${order}`);
  assert.match(html,/VPN &lt;slow&gt; &amp; &quot;drops&quot;/);assert.doesNotMatch(html,/<slow>/);
  assert.match(html,/Priority: High/);
  // Every text-bearing cell has the Arial stack: the new lists add no cell without it
  // (the only font-less cells are the layout wrappers and spacers the original email has).
  const fontless=h=>new Set(h.match(/<(td|th|p|h1|h2)\b[^>]*>/g).filter(tag=>!/font-family:Arial,Helvetica,sans-serif;/.test(tag)));
  assert.deepEqual([...fontless(html)].sort(),[...fontless(renderEmail(report,base,filters,v))].sort(),v);
  assert.doesNotMatch(html,/<style|class=|display:\s*(flex|grid)|border-radius|position:|float:/i);
  assert.match(html,/<table role="presentation" width="800"/);
 }
});
test('closed/resolved list and turning the created list off',()=>{
 const html=renderEmail(report,{...base,dailySections:{created:false,closed:true,pending:false}},filters,'A');
 assert.match(html,new RegExp(`Tickets closed/resolved on 2026-11-10 \\(${report.counts.closed}\\)`));
 assert.doesNotMatch(html,/Tickets created on/);assert.doesNotMatch(html,/Outstanding tickets \(/);
 // The list holds the closed tickets, not the created ones: INC002 was submitted a day earlier, INC001 is open.
 assert.match(html,/INC002/);assert.match(html,/SRV003/);assert.doesNotMatch(html,/INC001/);
 assert.match(html,/Summary by assigned group/,'counts and summaries are always there');
 const none=renderEmail(report,{...base,dailySections:{created:false,closed:false,pending:false}},filters,'B');
 assert.doesNotMatch(none,/Tickets created on|Tickets closed\/resolved on|Outstanding tickets \(/);
});
test('plain text carries the same lists',()=>{
 const text=renderPlainText(report,{...base,dailySections:{created:true,closed:true,pending:true}},filters);
 assert.match(text,/Tickets closed\/resolved on 2026-11-10 \(2\)\n1\. INC002 .*\n2\. SRV003 /);
 assert.match(text,/Outstanding tickets \(3\)\nTicket ID \| Type \| Summary \| Assigned group \| Engineer \| Status \/ Priority \| Submitted\n1\. INC001/);
 assert.match(text,/Pending · Priority: High/);assert.match(text,/VPN <slow> & "drops"/,'plain text keeps the text as typed, quotation marks included (B25)');assert.doesNotMatch(text,/&lt;|<td|<p/);
});
