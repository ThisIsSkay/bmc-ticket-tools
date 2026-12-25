// Independent review of 2026-12-24 (batch 6): the right person, or a check by a person; nobody left out or shown to
// others without a word. Each test failed on the code before its correction. Fictional names and addresses only.
import test from 'node:test';import assert from 'node:assert/strict';
import {chooseColumns,contactSheets,findContacts,otherHeadings,tableFromRows,withHeadings} from '../lib/import.mjs';
import {directory,flagOtherAddresses,matchRequester,noteOtherRows,requestsFromRows} from '../lib/match.mjs';
import {parseDay,prepareScope,scopeProblem} from '../lib/scope.mjs';
import {LIMITS,addressesIn,bccText,draftProblem,gmailComposeUrl,mailtoComposeUrl,messageHtml,messageText,withoutCustomers} from '../lib/draft.mjs';
import {loadSettings,saveSettings} from '../lib/settings.mjs';

const oneColumn=(...names)=>directory(names.map((Name,i)=>({Name,Email:`p${i}@example.com`})),{name:'Name',email:'Email'}).entries;
const parts=(...rows)=>directory(rows.map(([First,Middle,Last,Name=''],i)=>({Name,First,Middle,Last,Email:`p${i}@example.com`})),{name:'Name',first:'First',middle:'Middle',last:'Last',email:'Email'}).entries;
const status=(name,entries)=>matchRequester({name},entries).status;

test('the same letters with other word ends are another name until a person confirms it',()=>{
 for(const [asked,listed] of [['Adrian Ang','Adriana Ng'],['Pat Example','Pate Xample'],['Sam Pleton','Samp Leton'],['Jo Nexample','Jon Example'],['Kim Exa Mple','Kim Ex Ample']]){
  const words=listed.split(' ');
  for(const [layout,entries] of [['Name column',oneColumn(listed)],['name parts',parts([words.slice(0,-1).join(' '),'',words.at(-1)])],['company after the name',oneColumn(`${listed} - Example Productions`)],['guessed from the address',directory([{E:`${words.join('.').toLowerCase()}@example.com`}],{email:'E'}).entries]]){
   const m=matchRequester({name:asked},entries);
   assert.equal(m.status,'Suggestion',`${asked} / ${listed}, ${layout}`);assert.match(m.candidates[0].reason,/^Same letters, but the words end in other places/);
  }
 }
 assert.equal(status('Adrian Ang',oneColumn('Adrian Ang','Adriana Ng')),'Review required','both are listed: no automatic choice');
});
test('words that are only joined or split stay the same name',()=>{
 for(const [asked,listed] of [['Tan Weiming','Tan Wei Ming'],['Tan Wei Ming','Tan Weiming'],['TanWeiMing','Tan Wei Ming'],['Mei Ling Example','Meiling Example'],['De La Cruz Ana','Delacruz Ana']])assert.equal(status(asked,oneColumn(listed)),'Unique proposal',`${asked} / ${listed}`);
 assert.equal(status('Tan Wei Ming',directory([{E:'tan.weiming@example.com'}],{email:'E'}).entries),'Unique proposal');
});
test('a name without its middle part is listed for a check, in every layout of the contact list',()=>{
 for(const [asked,[first,middle,last]] of [['Muhammad Ismail',['Muhammad','Hafiz Bin','Ismail']],['Nur Rahman',['Nur','Aisyah Binte','Rahman']],['Tan Ming',['Tan','Jia','Ming']],['John Tan',['John','Wei','Tan']]]){
  for(const [layout,entries] of [['name parts',parts([first,middle,last])],['Name column',oneColumn(`${first} ${middle} ${last}`)]]){
   const m=matchRequester({name:asked},entries);
   assert.equal(m.status,'Suggestion',`${asked}, ${layout}`);assert.equal(m.candidates[0].reason,'Partial name; additional name parts differ');
  }
  assert.equal(status(asked,parts([first,middle,last,asked])),'Unique proposal','the short name stands in the Name column, so it is this person');
 }
});
test('a dash or dot is not a name',()=>{
 assert.equal(status('-',parts(['-','','-','Alex Example'])),'Missing requester','a ticket without a customer name selects nobody');
 assert.equal(status('...',oneColumn('---')),'Missing requester');
 for(const [first,middle,last] of [['Muhammad Hafiz','-','Ismail'],['Tan Wei','–','Ming'],['Mary Ann','.','Example']]){
  const entries=parts([first,middle,last]);
  assert.equal(entries[0].name,`${first} ${last}`);assert.equal(status(first,entries),'Suggestion',`half of "${first} ${last}"`);assert.equal(status(`${first} ${last}`,entries),'Unique proposal');
 }
});
test('characters that nobody sees do not hide a second person or change a name',()=>{
 for(const mark of ['\u200b','\u200e','\u200f','\u00ad','\u2060','\ufeff'])assert.equal(status('Alex Example',oneColumn(`Alex Exam${mark}ple${mark}`)),'Unique proposal',`U+${mark.codePointAt(0).toString(16)}`);
 for(const [open,close] of [['\u202a','\u202c'],['\u2068','\u2069']])assert.equal(status('Alex Example',oneColumn('Alex Example',`${open}Alex Example${close}`)),'Ambiguous','two people with the same visible name');
});
test('an apostrophe is an apostrophe, whichever key or program wrote it',()=>{
 for(const mark of ['\u2019','\u2018','`','\u00b4','\u02bc'])for(const [asked,listed] of [[`Pat O${mark}Neil`,"Pat O'Neil"],["Pat O'Neil",`Pat O${mark}Neil`]])assert.equal(status(asked,oneColumn(listed)),'Unique proposal',`${asked} / ${listed}`);
});
test('the halves of one hyphenated name do not change places',()=>{
 for(const [asked,listed] of [['Ling Mei','Mei-Ling'],['Paul Jean','Jean-Paul']])for(const [a,b] of [[asked,listed],[listed,asked]])assert.equal(status(a,oneColumn(b)),'Suggestion',`${a} / ${b}`);
 assert.equal(status('Tan Mei-Ling',oneColumn('Mei-Ling Tan')),'Unique proposal','two words may');
});
test('a name written next to the address is used before one is guessed',()=>{
 const entries=directory([{E:'Alex Example <staff1@example.com>'},{E:'"Example, Jamie" <staff2@example.com>'},{E:'chris.example@example.com'},{E:'pat@example.com <pat@example.com>'}],{email:'E'}).entries;
 assert.deepEqual(entries.map(e=>[e.name,e.email,Boolean(e.guessed),e.valid]),[['Alex Example','staff1@example.com',false,true],['Example, Jamie','staff2@example.com',false,true],['Chris Example','chris.example@example.com',true,true],['Pat','pat@example.com',true,true]]);
 assert.equal(status('Alex Example',entries),'Unique proposal');
});

test('the best heading wins, wherever its column stands',()=>{
 const fields={name:['Customer Name','Requester'],resolved:['Resolved Date','Last Resolved Date'],group:['Assigned Group']};
 for(const headers of [['Requester','Customer Name','Last Resolved Date','Resolved Date'],['Resolved Date','Last Resolved Date','Customer Name','Requester']])assert.deepEqual(chooseColumns(headers,fields),{name:'Customer Name',resolved:'Resolved Date',group:''});
 assert.equal(chooseColumns([' requester '],fields).name,' requester ','spelling of the file, whatever its capitals and spaces');
});
test('an empty column is only layout',()=>{
 const table=tableFromRows([['','Name','','Email'],['','Alex Example','','alex@example.com']]);
 assert.deepEqual([table.headers,table.rows],[['Name','Email'],[{Name:'Alex Example',Email:'alex@example.com'}]]);
 assert.throws(()=>tableFromRows([['','Name','Email'],['x','Alex Example','alex@example.com']]),/nonblank column names/,'a column with values needs a heading');
});
test('a contact list without headings loses nobody',()=>{
 assert.deepEqual(withHeadings([['Alex Example','alex@example.com'],['Jamie Example','jamie@example.com']]),[['Name','Email'],['Alex Example','alex@example.com'],['Jamie Example','jamie@example.com']]);
 assert.deepEqual(withHeadings([['jamie@example.com'],[''],['alex@example.com']]),[['Email'],['jamie@example.com'],['alex@example.com']],'a list of addresses, as before');
 assert.deepEqual(withHeadings([['Alex Example <alex@example.com>'],['Jamie Example <jamie@example.com>']])[0],['Email'],'also when each address has its name in the same cell');
 assert.deepEqual(withHeadings([['alex@example.com',''],['Jamie Example','jamie@example.com'],['Chris Example','chris@example.com']])[0],['Name','Email'],'one row that is different does not decide for the others');
 assert.deepEqual(withHeadings([['Tan','Wei Ming','wm@example.com'],['Lim','Mei','mei@example.com']])[0],['Column 1','Column 2','Email'],'more columns: a person chooses');
 for(const rows of [[['Name','Email'],['Alex Example','alex@example.com']],[['support@example.com'],['Name','Email'],['Alex Example','alex@example.com']],[]])assert.equal(withHeadings(rows),rows,'a list with headings stays as it is');
});

const day=(rows,order,others)=>prepareScope(rows.map(Resolved=>({Status:'Resolved',Resolved})),{status:'Status',resolved:'Resolved'},[],order,others);
test('dates elsewhere in the file prove how its Resolved dates are read',()=>{
 const unclear=['12/10/2026','10/11/2026'],proof=['28/09/2026','30/10/2026'];
 for(const remembered of ['auto','mdy','dmy'])assert.deepEqual([day(unclear,remembered,proof).latest,scopeProblem(day(unclear,remembered,proof),'2026-11-10')],['2026-11-10',''],`remembered: ${remembered}`);
 assert.equal(day(unclear,'mdy',[]).latest,'2026-12-10','without proof the remembered answer counts');
 assert.match(scopeProblem(day(unclear,'auto',['03/04/2026']),''),/could be day-first or month-first/,'another doubtful date proves nothing');
 assert.match(scopeProblem(day(unclear,'auto',['28/09/2026','09/28/2026']),''),/could be day-first or month-first/,'nor do dates that contradict each other');
 assert.equal(day(['09/28/2026','10/11/2026'],'auto',proof).latest,'2026-10-11','the Resolved dates themselves count first');
 assert.equal(scopeProblem(day(['2026-11-10'],'auto',['03/04/2026']),'2026-11-10'),'','dates that are clear need no answer');
});
test('a time with a time zone counts on the day of this computer, as in the other tabs',()=>{
 for(const text of ['2026-12-21T17:30:00Z','2026-12-21T17:30:00.000Z','2026-12-21 17:30:00+0000','2026-12-22T01:30:00+08:00']){
  const at=new Date(Date.UTC(2026,11,21,17,30)),local=[at.getFullYear(),at.getMonth()+1,at.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
  assert.equal(parseDay(text),local,text);
 }
 assert.equal(parseDay('2026-12-21T17:30:00'),'2026-12-21','without a zone the text says the day');assert.equal(parseDay('2026-02-30T08:00:00Z'),null);
});

const ready={recipients:['alex@example.com'],subject:'Survey',message:'Please answer: {link}',link:'https://forms.example.com/r/1'};
test('no address of the contact list gets into To, however it is written',()=>{
 for(const cell of ['pat@example.com/jamie@example.com','jamie@example.com|pat@example.com','pat@example.com\u200b','\u200epat@example.com','pat@example.com.','Email:pat@example.com','\u201cpat@example.com\u201d','pat\uff20example.com','pat @example.com','PAT@Example.com','mailto:pat@example.com','Pat Example <pat@example.com>',"'pat@example.com'"])
  assert.match(draftProblem({...ready,to:'pat@example.com',customers:addressesIn(cell)}),/customer address/,JSON.stringify(cell));
 for(const to of ["'pat@example.com",'servicedesk@example.com; Pat@Example.com'])assert.match(draftProblem({...ready,to,customers:['pat@example.com']}),/customer address/,to);
 assert.match(draftProblem({...ready,to:"pat.o'neil@example.com",customers:addressesIn("pat.o'neil@example.com")}),/customer address/);
 assert.equal(draftProblem({...ready,to:'servicedesk@example.com',customers:addressesIn('pat@example.com/jamie@example.com')}),'','a team mailbox stays allowed');
});
test('only {link} is filled in; any other placeholder stops the draft',()=>{
 for(const [change,named] of [[{message:'Dear {name},\n{link}'},/The message contains \{name\}/],[{subject:'Ticket {ticket}'},/The subject contains \{ticket\}/],[{subject:'Survey {link}'},/The subject contains \{link\}/],[{message:'Dear {First Name}, {link}'},/\{First Name\}/]])assert.match(draftProblem({...ready,...change}),named);
 assert.equal(draftProblem({...ready,message:'Rate us {1-5} or {}: {link}'}),'','other braces are text');
 for(const placeholder of ['{link}','{Link}','{ LINK }']){
  assert.equal(messageText(`Go: ${placeholder}.`,ready.link),`Go: ${ready.link}.`);assert.match(messageHtml(`Go: ${placeholder}.`,ready.link),/Go: <a href="https:\/\/forms\.example\.com\/r\/1"/);
  assert.match(draftProblem({...ready,message:placeholder,link:''}),/Add the survey link/);
 }
});
test('a text at its limit is named, so its end is never missing without a word',()=>{
 assert.ok(LIMITS.message>=20000,'long enough for any message');
 for(const [key,name] of [['to','To line'],['subject','subject'],['link','survey link'],['message','message']])assert.match(draftProblem({...ready,[key]:'x'.repeat(LIMITS[key])}),new RegExp(`^The ${name} has reached its limit of [\\d,]+ characters`),name);
});
test('copied addresses are separated the way the mail app expects',()=>{
 assert.equal(bccText(['a@example.com','b@example.com']),'a@example.com; b@example.com');assert.equal(bccText(['a@example.com','b@example.com'],'gmail'),'a@example.com, b@example.com');
});
test('half an emoji does not stop the Outlook and Gmail links',()=>{
 for(const build of [mailtoComposeUrl,gmailComposeUrl])assert.match(build({bcc:['a@example.com'],subject:'Thanks \ud83d',message:'Hi \ude00'}).url,/Thanks%20%EF%BF%BD/);
});
test('two windows: a group ticked in one is not unticked by the other',()=>{
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 const start=loadSettings(storage),one=structuredClone(start),two=structuredClone(start);
 one.groups=['EUC'];saveSettings(storage,one,start);two.groups=['NCC_EUC'];saveSettings(storage,two,start);
 assert.deepEqual(loadSettings(storage).groups,['EUC','NCC_EUC']);
 const later=structuredClone(one);later.groups=[];saveSettings(storage,later,one);
 assert.deepEqual(loadSettings(storage).groups,['NCC_EUC'],'unticking takes away only that group');
 const long={...later,draft:{...later.draft,message:'x'.repeat(6000)}};saveSettings(storage,long,later);
 assert.equal(loadSettings(storage).draft.message.length,6000,'a long message is kept whole');
});

// Release review of 2026-12-25 (bb4fbe0).
const CONTACT_FIELDS={name:['Name'],first:['First Name'],last:['Last Name'],email:['Email']};
test('the contacts come from a sheet that people see, unless every one is hidden',()=>{
 const list=(...rows)=>[['Name','Email'],...rows],sheets={Archive:list(['Alex Example','past@example.com']),Cover:[['Contacts'],[]],Current:[['Exported today'],...list(['Alex Example','current@example.com'])],Addresses:[['Email'],['only@example.com']]};
 assert.deepEqual(findContacts(sheets,CONTACT_FIELDS),{sheet:'Archive',header:1});
 assert.deepEqual(findContacts(sheets,CONTACT_FIELDS,['Archive']),{sheet:'Current',header:2});
 assert.deepEqual(findContacts(sheets,CONTACT_FIELDS,['Archive','Current']),{sheet:'Addresses',header:1},'a list without names that people see, before a hidden one with names');
 assert.deepEqual(findContacts(sheets,CONTACT_FIELDS,['Archive','Current','Addresses']),{sheet:'Archive',header:1});
 assert.equal(findContacts({Cover:[['Contacts']],Empty:[['Name','Email']]},CONTACT_FIELDS),null);
 // Headings with marks, such as Email_Address, count in the first row, where the page takes the columns from.
 const marked={Archive:[['Name:','Email_'],['Alex Example','past@example.com']],Current:[['Name:','Email_'],['Alex Example','current@example.com']]};
 assert.deepEqual(findContacts(marked,CONTACT_FIELDS,['Archive']),{sheet:'Current',header:1});
 assert.deepEqual(findContacts({Archive:sheets.Archive,Current:marked.Current},CONTACT_FIELDS,['Archive']),{sheet:'Current',header:1},'before a hidden sheet with the usual headings');
 assert.deepEqual(findContacts({Marked:marked.Current,Usual:sheets.Archive},CONTACT_FIELDS),{sheet:'Usual',header:1},'but not before one that people see');
 // A person chooses, instead of a hidden or a later sheet taking the place of one with contacts.
 const titled=[['Contacts',''],...marked.Current],unknown=[['Contact','Mailbox'],['Alex Example','current@example.com']];
 for(const Archive of [sheets.Archive,marked.Archive]){const book={Archive,Current:titled};assert.equal(findContacts(book,CONTACT_FIELDS,['Archive']),null);assert.deepEqual(contactSheets(book,CONTACT_FIELDS,['Archive']),['Current']);}
 assert.equal(findContacts({Current:unknown,Before:marked.Archive},CONTACT_FIELDS),null,'a later sheet with marked headings');
 assert.equal(findContacts({Current:unknown,Archive:marked.Archive},CONTACT_FIELDS,['Archive']),null);
 assert.deepEqual(findContacts({Archive:sheets.Archive,Current:[['Name','Email'],['Alex Example','current@example.com;']]},CONTACT_FIELDS,['Archive']),{sheet:'Current',header:1},'an address as copied from Outlook counts');
 assert.deepEqual(findContacts({Meaning:[['Email','Meaning'],['x','sent']],Archive:sheets.Archive},CONTACT_FIELDS,['Archive']),{sheet:'Archive',header:1},'a sheet without addresses is no contact list');
});
// Where a list starts is not guessed anew: three attempts to do it better each read some lists worse (2026-12-25).
test('a list starts where it always did, and a second row of headings with other columns asks for a check',()=>{
 const people=[['Alex Example','alex@example.com','boss@example.com'],['Jamie Example','jamie@example.com','boss@example.com']],usual=['Name','Email','Manager Email'];
 const starts=(rows,workbook=true)=>findContacts({List:rows},CONTACT_FIELDS,[],workbook)?.header,again=(rows,header)=>otherHeadings(rows,header,CONTACT_FIELDS);
 assert.deepEqual([starts([['Contacts'],usual,...people]),starts([['Contacts'],usual,...people],false)],[2,undefined],'a title: found in a workbook; in a CSV a person chooses the row');
 assert.deepEqual([starts([usual,['Nama','Email',''],...people]),again([usual,['Nama','Email',''],...people],1)],[1,0],'headings in two languages');
 assert.deepEqual([starts([usual,['Alex Example','n/a',''],usual,people[1]]),again([usual,['Alex Example','n/a',''],usual,people[1]],1)],[1,0],'the same headings repeated');
 assert.deepEqual([starts([['Name','Email','hr@example.com'],...people]),starts([['Contact','Email'],...people,['Name','Email'],people[0]],false)],[1,1]);
 for(const cell of ['hr@example.com','hr@example.com; it@example.com','ext. 1234','']){
  const line=mark=>[`Name${mark}`,'HR desk',`Email${mark}`,cell];
  assert.equal(starts([line(':'),usual,...people]),2,'a line about somebody above the table');
  for(const [rows,workbook] of [[[line(''),usual,...people],true],[[line(':'),usual,...people],false],[[line(''),['Full Name','First Name','Email_'],...people],true]]){assert.equal(starts(rows,workbook),1);assert.equal(again(rows,1),2,'its addresses come from another column: a check');}
 }
 assert.equal(again([usual,...people,['Name','Site','Email'],['Sam Example','North','sam@example.com']],1),4,'also far below');
 assert.equal(again([usual,['Email','team@example.com',''],['Name','','']],1),0,'a row of the list itself');
 const notify=[['First Name','Last Name','Email','Notify by'],['Kim','Last','kim@example.com','Email'],['Alex','Example','alex@example.com','Email']];
 assert.equal(again(notify,1),0,'a person called Last who is notified by Email');
 assert.equal(again([['Name','Email','Preferred contact'],['Alex Example','alex@example.com','Email'],['Jamie Example','jamie@example.com','private@example.com']],1),0,'a person who prefers Email, above one with a second address');
 assert.equal(again([['Name','Email','Remarks'],['Alex Example','','Email'],['Jamie Example','jamie@example.com','cc boss@example.com']],1),0,'an address inside a remark');
 assert.equal(again([['Name','HR desk','Email','ext. 1234'],['Customer Name','Email','Manager Email',''],...people],1),2,'the name heading need not be known');
 assert.equal(again([usual,...people,['Questions','Name','Email'],['','HR desk','']],1),0,'a line below the people concerns nobody');
});
test('another address for the same name on another sheet needs a check',()=>{
 const people=(...rows)=>directory(rows.map(([Name,Email])=>({Name,Email})),{name:'Name',email:'Email'}).entries;
 const flagged=(own,...other)=>{const entries=people(...own);flagOtherAddresses(entries,[{sheet:'Old list',entries:people(...other)}]);return entries;};
 const [alex,jamie,sam]=flagged([['Alex Example','alex@example.com'],['Jamie Example','jamie@example.com'],['Sam Example','sam@example.com']],['Example, Alex','alex.old@example.com'],['Jamie Example','JAMIE@example.com'],['Pat Example','pat@example.com']);
 assert.deepEqual([alex,jamie,sam].map(e=>e.warnings),[['Another address for this name on sheet “Old list”'],[],[]]);
 assert.equal(status('Alex Example',[alex,jamie,sam]),'Review required');assert.equal(status('Jamie Example',[alex,jamie,sam]),'Unique proposal');
 for(const other of ['Weiming Tan','Tan Weiming','Tan Wei Ming'])assert.equal(flagged([['Wei Ming Tan','wm@example.com']],[other,'other@example.com'])[0].warnings.length,1,`${other}: a check, as on one sheet`);
 assert.equal(flagged([['Wei Ming Tan','wm@example.com']],['Wei Ling Tan','other@example.com'])[0].warnings.length,0,'another name');
 assert.deepEqual(flagged([['Alex Example','alex@example.com']],['','alex.example@example.org'],['Alex Example','not an address'])[0].warnings,[],'a name guessed from an address, or no address, says nothing');
});
test('nothing of a customer stays in To for the next survey',()=>{
 const customers=['alex@example.com',"pat.o'neil@example.com"];
 for(const [to,left] of [['alex@example.com',''],['ALEX@example.com',''],['desk@example.com; alex@example.com','desk@example.com'],['Alex <alex@example.com>, desk@example.com','desk@example.com'],["'alex@example.com",''],["pat.o'neil@example.com",''],['desk@example.com;  team@example.com','desk@example.com;  team@example.com'],['alex@example.com.test','alex@example.com.test'],['','']])assert.equal(withoutCustomers(to,customers),left,to);
});
test('an apostrophe inside an address does not make a second address',()=>{
 for(const text of ["ada.o'neil@example.com","Ada <ada.o'neil@example.com>","d'arc@example.com"])assert.equal(addressesIn(text).includes('neil@example.com')||addressesIn(text).includes('arc@example.com'),false,text);
 assert.equal(draftProblem({recipients:["ada.o'neil@example.com"],customers:addressesIn("ada.o'neil@example.com"),to:'neil@example.com',subject:'Survey',message:'Hello'}),'');
 // Quotes around an address, or a mark between two, still give every address: a customer must never be missed.
 for(const text of ["'alex@example.com'","'alex@example.com","Alex 'alex@example.com'","mail'alex@example.com'","x/alex@example.com","pat@example.com'alex@example.com"])assert.ok(addressesIn(text).includes('alex@example.com'),text);
 assert.ok(addressesIn("home/ada.o'neil@example.com").includes("ada.o'neil@example.com"));
});
test('a repeated ticket names what its other rows say',()=>{
 const map={ticket:'T',status:'S'},all=[{T:'INC1',S:'Resolved'},{T:'inc1 ',S:'Cancelled'},{T:'INC2',S:'Resolved'},{T:'INC2',S:'resolved'},{T:'INC3',S:'Resolved'}];
 const requests=requestsFromRows([all[0],all[2],all[4]],map,[2,4,6],all.map(row=>row.T));noteOtherRows(requests,all,map,[2,3,4,5,6]);
 assert.deepEqual(requests.map(r=>[r.duplicateTicket,r.otherRows]),[[true,'row 3: Cancelled'],[true,'row 5: resolved'],[false,'']]);
});
