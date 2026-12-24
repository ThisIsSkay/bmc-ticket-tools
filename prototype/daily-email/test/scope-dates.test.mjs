// Audit batch 2 (2026-12-23): B20 and B24. Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateReport,normalizeTickets} from '../lib/report-core.mjs';
import {generateContractReport} from '../lib/contract-scope.mjs';
import {renderEmail,renderPlainText} from '../lib/mail.mjs';
import * as persistence from '../lib/settings-persistence.mjs';

const ticket=(id,created,resolved=null,extra={})=>({id,created,resolved,modifiedRank:0,status:resolved?'Resolved':'Assigned',assigned:'Alex Example',group:'EXAMPLE_EUC',description:'Fictional',kind:'Incident',contract:'CN-EXAMPLE-A',priority:'Low',rowIndex:0,...extra});
const settings={to:'team@example.com',greeting:'Hi Team,',intro:'Daily report.',emailSender:{},signatures:[],signatureId:''};
const outputs=(tickets,options)=>{const report=generateReport(tickets,options);return [...'ABCD'].map(v=>renderEmail(report,settings,options,v).replace(/&#8203;/g,'')).concat(renderPlainText(report,settings,options));};

test('B20: a daily report before later activity says when Outstanding was counted',()=>{
 const tickets=[ticket('INC900000001','2026-11-10'),ticket('INC900000002','2026-11-12')];
 for(const text of outputs(tickets,{reportDate:'2026-11-10'})){
  assert.match(text,/Outstanding at export/);
  assert.match(text,/Figures cover tickets for 2026-11-10 \(SGT\), except outstanding tickets, which are counted at the time of the export\./);
 }
});
test('B20: a ticket closed later counts as later activity',()=>{
 for(const text of outputs([ticket('INC900000001','2026-11-10'),ticket('INC900000002','2026-11-09','2026-11-11')],{reportDate:'2026-11-10'}))assert.match(text,/Outstanding at export/);
});
test('B20: the report for the latest day is worded as before',()=>{
 for(const text of outputs([ticket('INC900000001','2026-11-09'),ticket('INC900000002','2026-11-10')],{reportDate:'2026-11-10'})){
  assert.doesNotMatch(text,/time of/);assert.match(text,/Figures cover tickets for 2026-11-10 \(SGT\) and include monitoring events\./);}
});
test('F3: later activity anywhere in the file matters, also outside the report scope',()=>{
 const own=ticket('INC900000001','2026-11-10'),later=(rows,options={},contracts=null)=>generateContractReport(rows,{reportDate:'2026-11-10',...options},contracts).laterActivity;
 const other=ticket('INC900000002','2026-11-12',null,{group:'EXAMPLE_NETWORK',contract:'CN-EXAMPLE-B'}),event=ticket('EVT900000003','2026-11-12',null,{kind:'Event'});
 assert.equal(later([own,other],{groupFilter:'EXAMPLE_EUC'}),true,'another group');
 assert.equal(later([own,other],{},['CN-EXAMPLE-A']),true,'another contract');
 assert.equal(later([own,event]),true,'a monitoring event that the report leaves out');
 // Only Last Modified Date is later: read from a file, as text and as an Excel date.
 const changed=modified=>normalizeTickets([{id:'INC900000001',created:'2026-11-10',modified,status:'Assigned'}],{id:'id',created:'created',modified:'modified',status:'status'});
 for(const modified of ['2026-11-11','2026-11-11 00:00','2026-11-12 09:30',46337])assert.equal(later(changed(modified)),true,'last modified '+modified);
 for(const modified of ['','2026-11-10','2026-11-10 23:59',46336.9999,'soon'])assert.equal(later(changed(modified)),false,'last modified '+modified);
 assert.equal(generateReport([own,other],{reportDate:'2026-11-12',contractFilter:'CN-EXAMPLE-A'}).laterActivity,false,'nothing is later than the last day');
});

test('B24: only what this window changed is written over the saved settings',()=>{
 const {mergeSettings}=persistence;
 const base={to:'old@example.com',emailVariant:'A',signatures:[{id:'a',name:'One'}]};
 const stored={to:'new@example.com',emailVariant:'A',signatures:[{id:'a',name:'One'}],cc:'copy@example.com'};
 assert.deepEqual(mergeSettings(stored,base,{...base,emailVariant:'C'}),{...stored,emailVariant:'C'});
 assert.deepEqual(mergeSettings(stored,base,{...base,to:'mine@example.com'}).to,'mine@example.com','the last person to change a value wins');
 assert.deepEqual(mergeSettings(stored,base,structuredClone(base)),stored,'nothing changed here');
 assert.deepEqual(mergeSettings({...stored,reportSetup:{}},{...base,reportSetup:{}},base),stored,'a removed setting is removed');
 const edited=structuredClone(base);edited.signatures[0].name='Two';
 assert.equal(mergeSettings(stored,base,edited).signatures[0].name,'Two','a change inside a list is a change');
});
test('F2: what a person saves is written, also when this window never saw another value',()=>{
 const {mergeSettings}=persistence;
 const scope=contract=>({groups:null,types:null,statuses:null,contracts:[contract],events:'exclude'});
 const here={to:'a@example.com',reportSetup:scope('CN-EXAMPLE-A')},stored={to:'b@example.com',reportSetup:scope('CN-EXAMPLE-B')};
 assert.deepEqual(mergeSettings(stored,here,here,['reportSetup']),{to:'b@example.com',reportSetup:scope('CN-EXAMPLE-A')},'the scope on screen is stored, the address of the other window stays');
 assert.deepEqual(mergeSettings(stored,{to:'a@example.com'},{to:'a@example.com'},['reportSetup']),{to:'b@example.com'},'and a cleared one is removed');
});
test('F12: signatures changed in two windows are merged one by one',()=>{
 const {mergeSettings}=persistence;
 const sig=(id,text)=>({id,name:id,content:text,html:text});
 const base=[sig('one','1'),sig('two','2')];
 for(const [what,mine,stored,expected] of [
  ['added here, edited there',[...base,sig('new','n')],[sig('one','1b'),sig('two','2')],[sig('one','1b'),sig('two','2'),sig('new','n')]],
  ['added in both',[...base,sig('mine','m')],[...base,sig('theirs','t')],[...base,sig('theirs','t'),sig('mine','m')]],
  ['edited here, removed there',[sig('one','1'),sig('two','2b')],[sig('one','1')],[sig('one','1'),sig('two','2b')]],
  ['removed here, edited there',[sig('one','1')],[sig('one','1'),sig('two','2b')],[sig('one','1'),sig('two','2b')]],
  ['removed here',[sig('one','1')],base,[sig('one','1')]],
  ['removed there',[sig('one','1b'),sig('two','2')],[sig('one','1')],[sig('one','1b')]],
  ['edited in both: the last person wins',[sig('one','mine'),sig('two','2')],[sig('one','theirs'),sig('two','2')],[sig('one','mine'),sig('two','2')]],
 ])assert.deepEqual(mergeSettings({signatures:stored},{signatures:base},{signatures:mine}).signatures,expected,what);
 // Settings stored without a list have the signatures this window started with.
 assert.deepEqual(mergeSettings({to:'a@example.com'},{signatures:base},{signatures:[...base,sig('new','n')]}).signatures,[...base,sig('new','n')]);
});
