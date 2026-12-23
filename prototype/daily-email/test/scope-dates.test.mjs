// Audit batch 2 (2026-12-23): B20 and B24. Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateReport} from '../lib/report-core.mjs';
import {generateContractReport} from '../lib/contract-scope.mjs';
import {renderEmail,renderPlainText} from '../lib/mail.mjs';
import * as persistence from '../lib/settings-persistence.mjs';

const ticket=(id,created,resolved=null,extra={})=>({id,created,resolved,modifiedRank:0,status:resolved?'Resolved':'Assigned',assigned:'Alex Example',group:'EXAMPLE_EUC',description:'Fictional',kind:'Incident',contract:'CN-EXAMPLE-A',priority:'Low',rowIndex:0,...extra});
const settings={to:'team@example.com',greeting:'Hi Team,',intro:'Daily report.',emailSender:{},signatures:[],signatureId:''};
const outputs=(tickets,options)=>{const report=generateReport(tickets,options);return [...'ABCD'].map(v=>renderEmail(report,settings,options,v).replace(/&#8203;/g,'')).concat(renderPlainText(report,settings,options));};

test('B20: a daily report before later activity says when Outstanding was counted',()=>{
 const tickets=[ticket('INC900000001','2026-11-10'),ticket('INC900000002','2026-11-12')];
 for(const text of outputs(tickets,{reportDate:'2026-11-10'})){
  assert.match(text,/Outstanding \(at time of export\)/);
  assert.match(text,/Figures cover tickets for 2026-11-10 \(SGT\), except outstanding tickets, which are counted at the time of the export\./);
 }
});
test('B20: a ticket closed later counts as later activity',()=>{
 for(const text of outputs([ticket('INC900000001','2026-11-10'),ticket('INC900000002','2026-11-09','2026-11-11')],{reportDate:'2026-11-10'}))assert.match(text,/at time of export/);
});
test('B20: the report for the latest day is worded as before',()=>{
 for(const text of outputs([ticket('INC900000001','2026-11-09'),ticket('INC900000002','2026-11-10')],{reportDate:'2026-11-10'})){
  assert.doesNotMatch(text,/time of/);assert.match(text,/Figures cover tickets for 2026-11-10 \(SGT\) and include monitoring events\./);}
});
test('B20: only later activity inside the report scope matters',()=>{
 const tickets=[ticket('INC900000001','2026-11-10'),ticket('INC900000002','2026-11-12',null,{group:'EXAMPLE_NETWORK',contract:'CN-EXAMPLE-B'}),ticket('EVT900000003','2026-11-12',null,{kind:'Event'})];
 assert.equal(generateReport(tickets,{reportDate:'2026-11-10',groupFilter:'EXAMPLE_EUC'}).laterActivity,false);
 assert.equal(generateReport(tickets,{reportDate:'2026-11-10'}).laterActivity,true);
 assert.equal(generateContractReport(tickets,{reportDate:'2026-11-10'},['CN-EXAMPLE-A']).laterActivity,false);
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
