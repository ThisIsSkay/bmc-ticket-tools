// What a report email contains with long links, many ticket types, blank values and line breaks in tickets
// (review of 2026-12-24: F15, F16, F17, F22d). The widths are measured by scripts/verify-email-content.mjs. Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPendingView} from '../lib/pending-report.mjs';
import {generateReport} from '../lib/report-core.mjs';
import {renderEmail,renderPendingEmail,renderPendingPlainText,renderPlainText} from '../lib/mail.mjs';
import {workbookSheets} from '../lib/workbook.mjs';

const ticket=(id,extra={})=>({id,created:'2026-12-24',resolved:null,modifiedRank:0,status:'Assigned',assigned:'Alex Example',group:'EXAMPLE_EUC',description:'Fictional ticket',kind:'Incident',contract:'CN-EXAMPLE-A',priority:'Low',rowIndex:0,...extra});
const reportOf=tickets=>generateReport(tickets,{reportDate:'2026-12-24'});
const viewOf=tickets=>buildPendingView(reportOf(tickets),{asAt:'2026-12-24'});
const decode=html=>html.replace(/<br[^>]*>/g,'\n').replace(/<[^>]*>/g,'').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(n)).replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&');
const LINK='https://reports.example.com/sites/ServiceDesk/Shared%20Documents/Reports/2026/December/Daily%20ticket%20dashboard%20for%20customer%20A.aspx?web=1&view=all';
const PATH='\\\\files.example.com\\ServiceDesk\\Reports\\2026\\December\\Daily ticket dashboard\\'+'archive\\'.repeat(12)+'latest.xlsx';
const BASE={greeting:'Hi Team,',intro:'Daily report.',pendingIntro:'Outstanding tickets.',emailSender:{name:'Alex Example',title:'IT Executive',company:'Example Pte Ltd',phone:'6000 0000'},signatures:[],signatureId:''};

test('F15: a link in a typed text is copied as it was typed, in every place',()=>{
 const report=reportOf([ticket('INC900000001')]),view=viewOf([ticket('INC900000001')]),emails=[(s,v)=>renderEmail(report,s,{},v),(s,v)=>renderPendingEmail(view,s,v)];
 const places={greeting:{greeting:`Hi, see ${LINK}\nThank you`},intro:{intro:`See ${LINK} please`,pendingIntro:`See ${LINK} please`},path:{greeting:`See ${PATH}`},
  ...Object.fromEntries(['name','title','company','phone'].map(key=>['sender '+key,{emailSender:{...BASE.emailSender,[key]:LINK}}])),
  signature:{signatureId:'s',signatures:[{id:'s',name:'S',content:'x',html:`<p>Alex Example<br><a href="${LINK.replace(/&/g,'&amp;')}">${LINK.replace(/&/g,'&amp;')}</a></p>`}]}};
 for(const [place,settings] of Object.entries(places))for(const [mode,email] of emails.entries())for(const variant of 'ABCD'){
  const what=`${place}, ${mode?'outstanding':'daily'}, theme ${variant}`,html=email({...BASE,...settings},variant);
  assert.ok(decode(html).includes(place==='path'?PATH.split(' ').pop():LINK),`${what}: no hidden characters inside the address`);
  assert.match(html,/<span style="word-break:break-all;">/,`${what}: newer mail programs may break it anywhere`);
 }
 // A shorter address, in a text that needs no break, was given hidden characters in the monthly introduction.
 const short='https://reports.example.com/december/customer-a';
 assert.ok(renderPendingEmail(view,{...BASE,pendingIntro:`See ${short}`},'A').includes(`See ${short}</p>`));
});
test('F15: other long words are broken like ticket values, ordinary texts stay as they are',()=>{
 const report=reportOf([]),view=viewOf([]),word='x'.repeat(200),paragraph=(html,start)=>html.match(new RegExp(`<p[^>]*>${start}[\\s\\S]*?</p>`))[0].replace(/^<p[^>]*>|<\/p>$/g,'');
 for(const html of [renderEmail(report,{...BASE,greeting:'Hi '+word},{},'A'),renderPendingEmail(view,{...BASE,greeting:'Hi '+word},'A')]){
  const chunks=paragraph(html,'Hi').slice(3).split('&#8203;');
  assert.equal(chunks.join(''),word);assert.ok(chunks.length>1&&chunks.every(chunk=>chunk.length<=100));
 }
 for(const variant of 'ABCD'){
  assert.equal(paragraph(renderEmail(report,{...BASE,greeting:'Hi <Team> & all,\n\nGood morning,'},{},variant),'Hi'),'Hi &lt;Team&gt; &amp; all,<br /><br />Good morning,');
  assert.equal(paragraph(renderPendingEmail(view,{...BASE,pendingIntro:'First line.\n\nSecond line.'},variant),'First'),'First line.<br /><br />Second line.','a blank line is a blank line');
 }
});

const NAMES=['Problem Investigation','Known Error','Infrastructure Change','Work Order','Task','User Service Restoration','Infrastructure Restoration','Infrastructure Event','Security Incident','Maintenance'];
/** n types; the first ones have the most tickets. */
const typed=n=>['Incident','Service Request',...NAMES].slice(0,n).flatMap((kind,i)=>Array.from({length:20-i},(_,k)=>ticket(`REQ9${String(i).padStart(2,'0')}0000${String(k).padStart(2,'0')}`,{kind,group:k%3?'EXAMPLE_EUC':'EXAMPLE_NETWORK',priority:['Low','High'][k%2]})));
/** The rows of the table under this heading, as text. */
const table=(html,heading)=>[...html.slice(html.indexOf(`>${heading}</h2>`)).match(/<table[\s\S]*?<\/table>/)[0].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(row=>[...row[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(cell=>decode(cell[1]).replace(/\u200b/g,'')));
const number=rows=>rows.map(row=>row.slice(1).map(Number));
test('F16: up to seven ticket types have a column each, as before',()=>{
 for(const n of [1,4,7]){
  const view=viewOf(typed(n)),expected=[['Assigned group by ticket type',...view.groupType.columns,'Total'],...view.groupType.rows.map(r=>[r.name,...r.counts.map(String),String(r.counts.reduce((a,b)=>a+b,0))])];
  for(const variant of 'ABCD')assert.deepEqual(table(renderPendingEmail(view,BASE,variant),'Assigned group by ticket type').slice(0,-1),expected,`${n} types, theme ${variant}`);
 }
});
test('F16: with more types the six largest have a column and the others are added up',()=>{
 const view=viewOf(typed(12)),largest=['Incident','Service Request',...NAMES.slice(0,4)].sort((a,b)=>a.localeCompare(b));
 for(const variant of 'ABCD'){
  const [head,...rows]=table(renderPendingEmail(view,BASE,variant),'Assigned group by ticket type'),figures=number(rows);
  assert.deepEqual(head,['Assigned group by ticket type',...largest,'Other types','Total'],variant);
  for(const row of figures)assert.equal(row.slice(0,-1).reduce((a,b)=>a+b,0),row.at(-1),'every row adds up');
  assert.deepEqual(figures.at(-1),[...largest.map(kind=>view.tickets.filter(t=>t.kind===kind).length),view.tickets.filter(t=>!largest.includes(t.kind)).length,view.total],'and so do the columns');
  // The second table still names every type, so no figure is lost.
  assert.deepEqual(table(renderPendingEmail(view,BASE,variant),'Ticket type by priority').slice(1,-1).map(row=>row[0]),view.typePriority.rows.map(r=>r.name));
 }
 const lines=renderPendingPlainText(view,BASE).split('\n'),at=lines.indexOf('Group by type');
 assert.equal(lines[at+1],['',...largest,'Other types','Total'].join(' | '),'the plain-text copy has the same columns');
 assert.ok(workbookSheets(view).Summary.some(row=>row[0]==='Group by type'&&row.length===14),'the Excel details have a column for every type');
 const many=viewOf(Array.from({length:18},(_,i)=>ticket('INC90000000'+i,{priority:`Priority ${i%9}`})));
 assert.deepEqual(table(renderPendingEmail(many,BASE,'A'),'Ticket type by priority')[0].slice(-2),['Other priorities','Total'],'many priorities as well');
});
test('F17: a missing value reads "—" in the tables, and the caption names a chosen blank status',()=>{
 const rows=[ticket('INC900000001',{status:'Pending'}),ticket('INC900000002',{status:''}),ticket('INC900000003',{status:'',priority:''})],report=reportOf(rows);
 const chosen=statuses=>buildPendingView(report,{asAt:'2026-12-24',statuses}),view=chosen(['']);
 assert.equal(view.total,2);
 for(const variant of 'ABCD'){
  const html=renderPendingEmail(view,BASE,variant);
  assert.match(decode(html),/· Statuses: \(no status\) ·/,variant);
  assert.deepEqual(table(html,'Ticket type by priority')[0],['Ticket type by priority','Low','—','Total'],variant);
  assert.deepEqual(table(html,'Outstanding by status')[1],['—','2'],variant);
  assert.doesNotMatch(html,/\(blank\)/,variant);
 }
 const plain=renderPendingPlainText(view,BASE),{Summary,Scope}=workbookSheets(view);
 assert.match(plain,/· Statuses: \(no status\) ·/);assert.match(plain,/^ \| Low \| — \| Total$/m);
 assert.deepEqual(Scope.find(row=>row[0]==='Raw statuses'),['Raw statuses','(no status)']);
 assert.deepEqual(Summary.find(row=>row[0]==='Type by priority'),['Type by priority','Low','—','Total']);
 assert.doesNotMatch(plain+JSON.stringify([Summary,Scope]),/\(blank\)/);
 // The other captions stay as they are.
 for(const [statuses,caption] of [[null,'All'],[[],'None'],[['Pending'],'Pending'],[['','Pending'],'(no status), Pending']])assert.ok(renderPendingPlainText(chosen(statuses),BASE).includes(`· Statuses: ${caption} ·`),caption);
});
test('F22d: one ticket is one line in every plain-text list',()=>{
 for(const end of ['\n','\r\n','\r','\n\n',' \n ']){
  const text=['Printer fault','2. INC900000009 | Incident | inside ticket 1'].join(end),odd={description:text,group:'EXAMPLE'+end+'EUC',assigned:'Alex'+end+'Example',kind:'Known'+end+'Error',status:'On'+end+'Hold'};
  const rows=[ticket('REQ900000001',odd),ticket('REQ900000002',{...odd,status:'Resolved',resolved:'2026-12-24'})],settings={...BASE,showEngineer:true,dailySections:{created:true,closed:true,pending:true}};
  const daily=renderPlainText(reportOf(rows),settings),outstanding=renderPendingPlainText(viewOf(rows),settings),numbered=plain=>plain.split(/[\r\n]+/).filter(line=>/^\d+\. /.test(line));
  assert.equal(numbered(daily).length,4,'2 created, 1 closed and 1 outstanding');assert.equal(numbered(outstanding).length,1);
  for(const line of [...numbered(daily),...numbered(outstanding)])assert.match(line,/Printer fault 2\. INC900000009 \| Incident \| inside ticket 1/);
  assert.match(outstanding,/^1\. .* \| EXAMPLE EUC \| Alex Example \| On Hold · Priority: Low \| 2026-12-24$/m,'status and priority as before');
  for(const plain of [daily,outstanding])assert.match(plain,/^- EXAMPLE EUC: /m,'summaries too');
 }
});
