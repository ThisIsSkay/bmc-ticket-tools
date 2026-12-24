// A settings file is used as a whole or not at all, and a stored setting of the wrong kind never reaches the
// page (review of 2026-12-24: F21, architecture F7). Fictional data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {contractsFromSetup} from '../lib/contract-scope.mjs';
import {buildPendingView} from '../lib/pending-report.mjs';
import {generateReport} from '../lib/report-core.mjs';
import {mailtoUrl,renderEmail,renderEml,renderPendingEmail,renderPlainText} from '../lib/mail.mjs';
import {senderWarning} from '../lib/email-themes.mjs';
import * as persistence from '../lib/settings-persistence.mjs';

const DEFAULTS={to:'',cc:'',bcc:'',subject:'Daily {date}',greeting:'Hi Team,',intro:'Daily report.',client:'classic',monthlySubject:'Monthly {date}',monthlyIntro:'Monthly report.',signatureId:'',signatures:[{id:'support',name:'Support',content:'Regards'}]};
const scope={groups:['EXAMPLE_EUC'],types:['Incident'],statuses:null,contracts:['CN-EXAMPLE-A'],events:'exclude'};
const FILE={...DEFAULTS,to:'to@example.com; second@example.com',cc:'cc@example.com',bcc:'',pendingSubject:'Outstanding {date}',pendingIntro:'Outstanding.',asAt:'2026-12-10',monthlyAsAt:'',headerLogo:'',headerLogoName:'',reportContent:'pending',emailVariant:'B',pendingOrder:'oldest',showEngineer:true,pendingGroupBy:false,summaryOnly:false,dailySections:{created:true,closed:true,pending:false},emailSender:{name:'Alex Example',title:'',company:'',phone:''},reportSetup:scope,signatures:[{id:'team',name:'Team',content:'Regards',html:'Regards'}],signatureId:'team'};
const isText=value=>typeof value==='string',isList=value=>Array.isArray(value)&&value.every(isText);
const TEXT=['to','cc','bcc','subject','greeting','intro','client','monthlySubject','monthlyIntro','pendingSubject','pendingIntro','asAt','monthlyAsAt','signatureId','headerLogo','headerLogoName','reportContent','emailVariant','pendingOrder'];
const YES_NO=['showEngineer','pendingGroupBy','summaryOnly'];
// [setting, value of the wrong kind], for every setting that the page saves.
const WRONG=[{},[],[1],[null],5,true,'text'];
const damaged=[
 ...TEXT.flatMap(key=>WRONG.filter(value=>!isText(value)).map(value=>[key,value])),
 ...YES_NO.flatMap(key=>WRONG.filter(value=>value!==true).map(value=>[key,value])),
 ...['dailySections','emailSender','reportSetup'].flatMap(key=>[[],[1],5,true,'text'].map(value=>[key,value])),
 ...['groups','types','statuses','contracts'].flatMap(part=>[{},[1],[null],5,true,'text'].map(value=>['reportSetup',{...scope,[part]:value}])),
 ...[{},5,true,'text',[null],[5],['text'],[{name:'No id'}],[{id:5}],[{id:'a',name:{}}],[{id:'a',content:5}],[{id:'a',html:[]}]].map(value=>['signatures',value]),
];

test('every setting has a value of the kind that the page expects, whatever is stored',()=>{
 assert.deepEqual([...TEXT,...YES_NO,'dailySections','emailSender','reportSetup','signatures'].sort(),Object.keys(FILE).sort(),'this table covers every setting');
 const ticket={id:'INC900000001',created:'2026-12-10',resolved:null,modifiedRank:0,status:'Assigned',assigned:'Alex Example',group:'EXAMPLE_EUC',description:'Fictional',kind:'Incident',contract:'CN-EXAMPLE-A',priority:'Low',rowIndex:0};
 const report=generateReport([ticket],{reportDate:'2026-12-10'});
 for(const [key,value] of [...damaged,...Object.keys(FILE).map(name=>[name,null])]){
  const what=`${key} = ${JSON.stringify(value)}`,s=persistence.normalizeSettings({...FILE,[key]:value},DEFAULTS);
  for(const name of TEXT)assert.ok(s[name]===undefined||isText(s[name]),`${what}: ${name} is ${JSON.stringify(s[name])}`);
  assert.ok(s.signatures.every(p=>isText(p.id)&&[p.name,p.content,p.html].every(v=>v===undefined||isText(v))),what);
  const setup=s.reportSetup;
  assert.ok(setup===undefined||['groups','types','statuses','contracts'].every(part=>setup[part]==null||isList(setup[part])),what);
  assert.ok(contractsFromSetup(setup)===null||isList(contractsFromSetup(setup)),what);
  // The page and every export can be made with them.
  const view=buildPendingView(report,{asAt:'2026-12-10',types:setup?.types??null,statuses:setup?.statuses??null,groups:setup?.groups??null});
  const made=[renderEmail(report,s,{},s.emailVariant),renderPlainText(report,s),renderPendingEmail(view,s,s.emailVariant),renderEml('<p></p>',s,'2026-12-10'),mailtoUrl(s,'2026-12-10').url,senderWarning(s)].join('\n');
  assert.doesNotMatch(made,/\[object|undefined|%5Bobject/,what);
 }
 const whole=persistence.normalizeSettings(FILE,DEFAULTS);
 for(const [key,value] of Object.entries(FILE))assert.deepEqual(whole[key],value,`${key}: a good value stays as it is`);
 // One damaged signature does not cost the others.
 assert.deepEqual(persistence.normalizeSettings({...FILE,signatures:[null,...FILE.signatures,{id:5}]},DEFAULTS).signatures,FILE.signatures);
});
test('a signature can be saved over a stored list with a damaged entry',()=>{
 const [team]=FILE.signatures,added={id:'new',name:'New',content:'New',html:'New'};
 assert.deepEqual(persistence.mergeSettings({signatures:[null,team,{id:5}]},{signatures:[team]},{signatures:[team,added]}).signatures,[team,added]);
});
test('a settings file with a damaged value is refused, and the reason names the setting',()=>{
 const {settingsProblem}=persistence;
 assert.equal(settingsProblem(FILE),'','a file made by the tool');
 for(const file of [{signatures:[]},{to:'a@example.com',signatures:[{id:'support',name:'Support',content:'Regards'}],reportSetup:{groups:null,types:['Incident'],statuses:null,contract:'All',events:'include'}},{...FILE,signatures:[{id:'a'}],newerSetting:{any:1}}])assert.equal(settingsProblem(file),'','older and newer files: '+JSON.stringify(file).slice(0,60));
 for(const [key,value] of damaged)assert.match(settingsProblem({...FILE,[key]:value}),new RegExp(`\\b${key}\\b`),`${key} = ${JSON.stringify(value)}`);
});
test('F21: a settings file with a wrong address is refused, and the address is named',()=>{
 const {settingsProblem}=persistence;
 assert.match(settingsProblem({...FILE,to:'Alex Example <alex@example.com>; sam@example.com'}),/To: Alex Example <alex@example\.com> is not an email address/);
 assert.match(settingsProblem({...FILE,cc:'jamie@example'}),/Cc: jamie@example is not/);
 assert.match(settingsProblem({...FILE,bcc:'sam@example.com\nnobody'}),/Bcc: nobody is not/);
 assert.equal(settingsProblem({...FILE,to:'a@example.com, b@example.com\nc@example.com;',cc:' '}),'','every separator that Email settings accept');
});
