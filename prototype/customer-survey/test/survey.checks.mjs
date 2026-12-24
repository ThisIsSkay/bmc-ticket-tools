import test from 'node:test';import assert from 'node:assert/strict';
import {decodeCsv,csvRows,tableFromRows} from '../lib/import.mjs';
import {directory,directoryName,nameFromEmail,personPart,matchRequester,matchBatch,requestsFromRows,keys} from '../lib/match.mjs';
const dir=rows=>directory(rows.map(([Name,Email,Company='',Department='',Aliases=''])=>({Name,Email,Company,Department,Aliases})),{name:'Name',email:'Email',company:'Company',department:'Department',alias:'Aliases'}).entries;
const request=name=>({name,company:'',department:''});
test('CSV handles BOM, Unicode, quoted multiline, escaped quotes and delimiters',()=>{
 const text='Name;Email\r\n"Example, Alex";alex@example.com\r\n"Jamie\n""Example""";jamie@example.com';assert.equal(csvRows(text)[2][0],'Jamie\n"Example"');assert.equal(tableFromRows(csvRows(text)).rows.length,2);
 const utf16=Buffer.concat([Buffer.from([255,254]),Buffer.from('Name\tEmail\nAlex\talex@example.com','utf16le')]);assert.equal(csvRows(decodeCsv(utf16))[1][0],'Alex');assert.throws(()=>decodeCsv(Buffer.from([255,255,255])));assert.throws(()=>csvRows('Name,Email\n"broken'));assert.throws(()=>tableFromRows([['Name','Name'],['A','B']]));
});
test('Name layers preserve characters and reorder only as a suggestion',()=>{
 assert.equal(keys('Ａｌｅｘ  Example').exact,'alex example');assert.equal(keys('李明').canonical,'李明');
 for(const [a,b,tier] of [[' Alex Example ','alex example',1],['José Example','Jose Example',2],['Example, Jamie','Jamie Example',3],['Mei-Ling Example','Meiling Example',5],['Jessica Example','Jessica Mei Example',6],['R Example','Ravi Example',7],['Weimin Example','Weiming Example',8]])assert.equal(matchRequester(request(a),dir([[b,'person@example.com']])).candidates[0].tier,tier);
 assert.equal(matchRequester(request('Tan Example'),dir([['Chen Example','person@example.com']])).status,'No match');assert.equal(matchRequester(request('李明'),dir([['Li Ming','person@example.com']])).status,'No match');
});
test('Ambiguity, invalid emails, shared email and contradictory evidence are explicit',()=>{
 const entries=dir([['Chris Example','one@example.com'],['Chris Example','two@example.com']]);assert.equal(matchRequester(request('Chris Example'),entries).status,'Ambiguous');
 assert.equal(matchRequester(request('Alex Example'),dir([['Alex Example','mailto:alex@example.com']])).status,'Review required');
 assert.equal(matchRequester(request('Alex Example'),dir([['Alex Example','shared@example.com'],['Jamie Example','shared@example.com']])).status,'Review required');
 assert.equal(matchRequester({...request('Alex Example'),department:'Finance'},dir([['Alex Example','alex@example.com','','Support']])).status,'Review required');
});
test('Aliases explicit; duplicate records merged without collapsing people',()=>{
 assert.equal(matchRequester(request('Alex Example'),dir([['Alexander Example','alex@example.com','','','Alex Example']])).candidates[0].tier,4);
 const d=directory([{n:'Alex',e:'a@example.com'},{n:'Alex',e:'a@example.com'},{n:'Alex',e:'b@example.com'}],{name:'n',email:'e'});assert.equal(d.entries.length,2);assert.equal(d.duplicates,1);
});
test('Reverse matches flag differing requesters and duplicate ticket rows remain separate',()=>{
 const r=matchBatch([request('Alex Example'),request('Example Alex')],dir([['Alex Example','alex@example.com']]));assert.equal(r[0].status,'Review required');assert.match(r[0].reverseWarning,/another requester/);
 const tickets=requestsFromRows([{n:'Alex',id:'INC-1'},{n:'Alex',id:'INC-1'}],{name:'n',ticket:'id'});assert.equal(tickets.length,2);assert.ok(tickets.every(t=>t.duplicateTicket));assert.notEqual(tickets[0].id,tickets[1].id);
});
test('Titles and adjacent letter transpositions remain suggestions',()=>{
 assert.equal(matchRequester(request('Dr Alex Example'),dir([['Alex Example','a@example.com']])).status,'Suggestion');
 assert.equal(matchRequester(request('Jmaie Example'),dir([['Jamie Example','j@example.com']])).status,'Suggestion');
 assert.equal(dir([['---','a@example.com']])[0].valid,false);
});
test('UTF16 big endian, malformed fields and empty sheets',()=>{
 const input=Buffer.from('Name;Email\nAlex;alex@example.com','utf16le');input.swap16();const decoded=decodeCsv(Buffer.concat([Buffer.from([254,255]),input]));assert.equal(csvRows(decoded)[1][1],'alex@example.com');
 assert.throws(()=>tableFromRows([]));assert.throws(()=>csvRows('Name,Email\n"Alex"bad,a@example.com'));assert.throws(()=>tableFromRows([['Name','Email'],['A','a@example.com','unexpected']]));
});
test('V1/V3 short near-namesakes and weak ties do not appear unique',()=>{
 const r=matchRequester(request('Tan Wei Ming'),dir([['Tan Wei Ming','one@example.com'],['Tan Wei Min','two@example.com']]));assert.equal(r.candidates.length,2);assert.equal(r.status,'Review required');assert.equal(r.candidates[1].tier,8);
 assert.equal(matchRequester(request('A Tan'),dir([['Alex Tan','a@example.com'],['Alan Tan','b@example.com'],['Amy Tan','c@example.com']])).status,'Ambiguous');
});
test('V4 organisation equivalence is narrow; genuine conflicts remain',()=>{
 assert.equal(matchRequester({...request('Alex Example'),company:'Example Co Pte Ltd',department:'IT'},dir([['Alex Example','a@example.com','Example Co','Information Technology']])).status,'Unique proposal');
 assert.equal(matchRequester({...request('Alex Example'),department:'Finance'},dir([['Alex Example','a@example.com','','Information Technology']])).status,'Review required');
});
test('V5/V6 invisible characters, Latin variants and reordered aliases',()=>{
 for(const [a,b] of [['Alex\u200b Example','Alex Example'],['“Alex” (Example)','Alex Example'],['Đan Ølsen','Dan Olsen']])assert.ok(matchRequester(request(a),dir([[b,'a@example.com']])).candidates.length);
 assert.equal(matchRequester(request('Jamie Example'),dir([['James Example','j@example.com','','','Example, Jamie']])).candidates[0].tier,4);
});
test('V7 explicit Windows-1252, empty trailing columns and source row offsets',()=>{
 const data=Buffer.from('Name,Email,\nJos\xe9 Example,j@example.com,','latin1');assert.throws(()=>decodeCsv(data),/Windows-1252/);const table=tableFromRows(csvRows(decodeCsv(data,'windows-1252')));assert.equal(table.rows[0].Name,'José Example');assert.equal(table.headers.length,2);
 const offset=tableFromRows([['Cover'],['Name','Email'],[],['Alex','a@example.com']],1);assert.deepEqual(offset.rowNumbers,[4]);assert.equal(requestsFromRows(offset.rows,{name:'Name'},offset.rowNumbers)[0].ticket,'Row 4');
});
test('V8/V9 mailbox formats and case-insensitive duplicate ticket IDs',()=>{
 for(const email of ['a@b..com','.a@example.com','a..b@example.com','a@-b.com','a@example.com;other@example.com'])assert.equal(dir([['Alex Example',email]])[0].valid,false,email);
 const e=dir([['Alex Example','Alex Example <alex@example.com>']])[0];assert.equal(e.email,'alex@example.com');assert.equal(e.valid,true);
 assert.ok(requestsFromRows([{id:'INC-1'},{id:'inc-1'}],{ticket:'id'}).every(r=>r.duplicateTicket));
});
test('V2 repeated requesters reuse matching work while preserving separate rows',()=>{
 const entries=dir([['Alex Example','a@example.com']]);let reads=0;const key=entries[0].keys;Object.defineProperty(entries[0],'keys',{get(){reads++;return key;}});
 const requests=Array.from({length:12000},(_,i)=>({...request('Alex Example'),id:i}));const matched=matchBatch(requests,entries);assert.equal(matched.length,12000);assert.equal(reads,1);assert.notEqual(matched[0],matched[1]);
});
test('First / Middle / Last Name directories (owner, 2026-12-15): full name, aliases, matching',()=>{
 const text='First Name\tMiddle Name\tLast Name\tE-mail\nMei Example\t\tLim\tmei.example@example.com\nJohn\tWei\tTan\tjohn.tan@example.com\nPriya\t\t\tpriya@example.com\n\t\tOnly-Last\tlast@example.com\n';
 const rows=csvRows(text),table=tableFromRows(rows);assert.deepEqual(table.headers,['First Name','Middle Name','Last Name','E-mail']);
 const map={first:'First Name',middle:'Middle Name',last:'Last Name',email:'E-mail'};
 assert.deepEqual(directoryName(table.rows[0],map),{name:'Mei Example Lim',aliases:[]});
 assert.deepEqual(directoryName(table.rows[1],map),{name:'John Wei Tan',aliases:[]});
 const d=directory(table.rows,map);assert.equal(d.invalid,0);assert.deepEqual(d.entries.map(e=>e.name),['Mei Example Lim','John Wei Tan','Priya','Only-Last']);
 // BMC writes the surname first: still a unique proposal (same name tokens).
 let m=matchRequester({name:'Lim Mei Example'},d.entries);assert.equal(m.status,'Unique proposal');assert.equal(m.candidates[0].entry.email,'mei.example@example.com');
 // BMC leaves out the middle name: listed for a check, because it may be another person (2026-12-24).
 m=matchRequester({name:'John Tan'},d.entries);assert.equal(m.status,'Suggestion');assert.equal(m.candidates[0].entry.email,'john.tan@example.com');
 m=matchRequester({name:'Tan John Wei'},d.entries);assert.equal(m.status,'Unique proposal','surname first');
 // Owner, 2026-12-23 (B02): swapped given names can be another person, so this needs its own check.
 m=matchRequester({name:'Tan Wei John'},d.entries);assert.equal(m.status,'Suggestion');assert.match(m.candidates[0].reason,/different order/);
 // A Name column wins as the display name; the joined parts become an alias.
 const both=directoryName({Name:'Angie Lim',F:'Mei Example',L:'Lim'},{name:'Name',first:'F',last:'L'});
 assert.deepEqual(both,{name:'Angie Lim',aliases:['Mei Example Lim']});
 const dd=directory([{Name:'Angie Lim',F:'Mei Example',L:'Lim',E:'mei.example@example.com'}],{name:'Name',first:'F',last:'L',email:'E'});
 assert.equal(matchRequester({name:'Lim Mei Example'},dd.entries).status,'Unique proposal');assert.equal(matchRequester({name:'Angie Lim'},dd.entries).status,'Unique proposal');
 // Two-column directories behave exactly as before.
 assert.deepEqual(directoryName({Name:'Alex Example'},{name:'Name'}),{name:'Alex Example',aliases:[]});
});
test('Email-only contact lists (owner, 2026-12-15): names guessed from the address; a clear match is proposed and says it was guessed',()=>{
 assert.equal(nameFromEmail('john.tan@example.com'),'John Tan');
 assert.equal(nameFromEmail('Mei_Example-LIM2+survey@example.com'),'Mei Example Lim');
 assert.equal(nameFromEmail('jtan@example.com'),'Jtan');assert.equal(nameFromEmail('12345@example.com'),'');
 // One column, no delimiter: still read, with a one-column header allowed for the directory.
 const rows=csvRows('Email\r\njohn.tan@example.com\r\nmei.example.lim@example.com\r\nj.lee@example.com\r\n12345@example.com\r\n');
 assert.deepEqual(rows.map(r=>r.length),[1,1,1,1,1]);
 assert.throws(()=>tableFromRows(rows),/at least two/,'the BMC export still needs two columns');
 const table=tableFromRows(rows,0,1);assert.deepEqual(table.headers,['Email']);
 const d=directory(table.rows,{email:'Email'});
 assert.deepEqual(d.entries.map(e=>[e.name,e.guessed,e.valid]),[['John Tan',true,true],['Mei Example Lim',true,true],['J Lee',true,true],['',true,false]]);
 // A clear guessed match is proposed (owner: select by default); the reason says the name was guessed.
 let m=matchRequester({name:'Tan John'},d.entries);assert.equal(m.status,'Unique proposal');assert.match(m.candidates[0].reason,/name guessed from the email address/);
 m=matchRequester({name:'Lim Mei Example'},d.entries);assert.equal(m.status,'Suggestion','three words, surname not known (owner, 2026-12-23)');
 // Weak guesses stay suggestions; strangers stay no match.
 assert.equal(matchRequester({name:'Jane Lee'},d.entries).status,'Suggestion');assert.equal(matchRequester({name:'Nobody Here'},d.entries).status,'No match');
 // Two addresses that give the same name are ambiguous.
 const two=directory([{E:'john.tan@example.com'},{E:'john.tan2@example.com'}],{email:'E'});
 assert.equal(matchRequester({name:'John Tan'},two.entries).status,'Ambiguous');
 // A list with names where some rows have only the email (owner, 2026-12-15): only those rows are guessed.
 const mixed=directory([
  {F:'Example',M:'',L:'Kai Wen',E:'example.kaiwen@example.com'},
  {F:'',M:'',L:'',E:'example.jiahui@example.com'},
  {F:'Zhi Hao',M:'',L:'Example',E:'example.zhihao@example.com'},
  {F:'',M:'',L:'',E:'lim.weiming@example.com'},
 ],{first:'F',middle:'M',last:'L',email:'E'});
 assert.deepEqual(mixed.entries.map(e=>[e.name,Boolean(e.guessed),e.valid]),[['Example Kai Wen',false,true],['Example Jiahui',true,true],['Zhi Hao Example',false,true],['Lim Weiming',true,true]]);
 assert.equal(mixed.invalid,0);
 assert.equal(matchRequester({name:'Kai Wen Example'},mixed.entries).status,'Unique proposal','named rows behave as before');
 // The guessed row matches BMC names with the given name split. In the other order a three-word name needs a check (owner, 2026-12-23).
 for(const [bmc,status] of [['Example Jia Hui','Unique proposal'],['Jia Hui Example','Suggestion'],['EXAMPLE JIAHUI','Unique proposal']]){const r=matchRequester({name:bmc},mixed.entries);assert.equal(r.status,status,bmc);assert.equal(r.candidates[0].entry.email,'example.jiahui@example.com');}
 for(const [bmc,status] of [['Lim Wei Ming','Unique proposal'],['Wei Ming Lim','Suggestion'],['Weiming Lim','Unique proposal']]){const r=matchRequester({name:bmc},mixed.entries);assert.equal(r.status,status,bmc);assert.equal(r.candidates[0].entry.email,'lim.weiming@example.com');}
 assert.equal(matchRequester({name:'Someone Else'},mixed.entries).status,'No match');
});
test('A company after the name in the directory (owner, 2026-12-15): the person part still matches',()=>{
 assert.equal(personPart('Budi Example - Example Productions'),'Budi Example');
 assert.equal(personPart('Budi Example – Example Productions'),'Budi Example');
 assert.equal(personPart('Budi Example | Example Productions'),'Budi Example');
 assert.equal(personPart('Budi Example (Example Productions)'),'Budi Example');
 assert.equal(personPart('Mary-Ann Example'),'','a hyphen inside a name is not a separator');
 assert.equal(personPart('Budi Example'),'');assert.equal(personPart('- Example Productions'),'');
 const d=directory([{N:'Budi Example - Example Productions',E:'budi@example.com'},{N:'Alex Example',E:'alex@example.com'}],{name:'N',email:'E'});
 assert.deepEqual(d.entries[0].aliases,['Budi Example']);assert.equal(d.entries[0].name,'Budi Example - Example Productions','the display name is kept');
 for(const bmc of ['Example Budi','Budi Example','BUDI EXAMPLE']){const m=matchRequester({name:bmc},d.entries);assert.equal(m.status,'Unique proposal',bmc);assert.equal(m.candidates[0].entry.email,'budi@example.com');}
});
test('CX-7: a duplicate Ticket ID is flagged even when its other copy is outside the scope',()=>{
 const all=[{T:'INC-0',N:'Alex Example'},{T:'INC-0',N:'Alex Example'},{T:'INC-1',N:'Jamie Example'}];
 const scoped=requestsFromRows([all[0],all[2]],{ticket:'T',name:'N'},[2,4],all.map(r=>r.T));
 assert.deepEqual(scoped.map(r=>r.duplicateTicket),[true,false]);
 assert.deepEqual(requestsFromRows([all[0],all[2]],{ticket:'T',name:'N'}).map(r=>r.duplicateTicket),[false,false],'without the full list (old call) nothing is flagged');
});

// B02 (owner, 2026-12-23): only a surname moved from one end to the other may be confirmed in bulk, and with
// three or more words only when the contact list says which words are the surname (First / Last Name columns).
test('B02: reorderings of a name in one column need a check, except two words changing places',()=>{
 const status=(name,rows)=>{const m=matchRequester(request(name),dir(rows));return [m.status,...m.candidates.map(c=>c.entry.email)];};
 // The surname may be first or last, but one column does not say which word it is: listed, not unique.
 assert.deepEqual(status('EXAMPLE Wei Ming',[['Wei Ming Example','right@example.com']]),['Suggestion','right@example.com']);
 assert.deepEqual(status('Wei Ming Example',[['Example Wei Ming','right@example.com']]),['Suggestion','right@example.com']);
 assert.deepEqual(status('Example, Jamie',[['Jamie Example','right@example.com']]),['Unique proposal','right@example.com']);
 // Swapped given names, and a parent's name against the child's: listed, never unique.
 for(const [name,other] of [['EXAMPLE Wei Ming','Ming Wei Example'],['Example Wei Ming','Example Ming Wei'],['Ahmad bin Example','Example bin Ahmad']]){
  const m=matchRequester(request(name),dir([[other,'other@example.com']]));assert.equal(m.status,'Suggestion',name);assert.match(m.candidates[0].reason,/different order: may be another person/);
 }
 // The same rule for names given as an alias.
 assert.equal(status('Example Wei Ming',[['W Example','other@example.com','','','Ming Wei Example']])[0],'Suggestion');
 assert.equal(status('Example Wei Ming',[['W Example','right@example.com','','','Wei Ming Example']])[0],'Suggestion');
 assert.equal(status('Wei Ming Example',[['W Example','right@example.com','','','Wei Ming Example']])[0],'Unique proposal');
});
test('B02: the right person is listed even when the surname moved and the spacing differs',()=>{
 const m=matchRequester(request('EXAMPLE Wei Ming'),dir([['Ming Wei Example','wrong@example.com'],['Weiming Example','right@example.com']]));
 assert.equal(m.status,'Ambiguous');assert.deepEqual(m.candidates.map(c=>c.entry.email).sort(),['right@example.com','wrong@example.com']);
 for(const [a,b] of [['Weiming Example','Example Wei Ming'],['Example Weiming','Wei Ming Example']])assert.equal(matchRequester(request(a),dir([[b,'one@example.com']])).status,'Suggestion',a);
 // Two people whose names are only reordered: neither is better. A clear match with a close alternative goes to review.
 assert.equal(matchRequester(request('EXAMPLE Wei Ming'),dir([['Wei Ming Example','one@example.com'],['Ming Wei Example','two@example.com']])).status,'Ambiguous');
 assert.equal(matchRequester(request('Wei Ming Example'),dir([['Wei Ming Example','one@example.com'],['Ming Wei Example','two@example.com']])).status,'Review required');
});
test('B02: a name guessed from the address follows the same order rule',()=>{
 const d=directory([{E:'example.wei.ming@example.com'}],{email:'E'}).entries;
 assert.equal(matchRequester({name:'Example Wei Ming'},d).status,'Unique proposal');
 for(const name of ['Wei Ming Example','Ming Wei Example'])assert.equal(matchRequester({name},d).status,'Suggestion',name);
});

// B02 regression (independent review, 2026-12-23): with First / Middle / Last Name columns the surname is
// known, so only those words may move, together, and the given and middle names keep their order.
const PARTS={name:'N',first:'F',middle:'M',last:'L',email:'E'};
const person=(F,M,L,more={})=>({F,M,L,E:'one@example.com',...more});
const reviewed=(rows,name)=>matchBatch([request(name)],directory(rows,PARTS).entries)[0].status;
const expectEach=(rows,expected)=>{for(const [name,status] of Object.entries(expected))assert.equal(reviewed(rows,name),status,name);};
test('B02 regression: all six orders of John Wei Tan when Last Name says Tan',()=>{
 const expected={
  'John Wei Tan':'Unique proposal', // as in the directory
  'Tan John Wei':'Unique proposal', // the surname moved to the front
  'Wei Tan John':'Suggestion', // the surname is in the middle (the reported defect)
  'John Tan Wei':'Suggestion','Wei John Tan':'Suggestion','Tan Wei John':'Suggestion',
 };
 expectEach([person('John','Wei','Tan')],expected);
 // The same person with a Name column too, in either order.
 expectEach([person('John','Wei','Tan',{N:'John Wei Tan'})],expected);
 expectEach([person('John','Wei','Tan',{N:'Tan John Wei'})],expected);
 // The person stays listed for a manual choice, and the reason says what differs.
 const [listed]=matchRequester(request('Wei Tan John'),directory([person('John','Wei','Tan')],PARTS).entries).candidates;
 assert.equal(listed.entry.email,'one@example.com');assert.match(listed.reason,/^Same words in a different order: may be another person/);
});
test('B02 regression: a surname of several words moves as a whole; a given name of several words stays in order',()=>{
 expectEach([person('Maria','','Dela Cruz')],{'Maria Dela Cruz':'Unique proposal','Dela Cruz Maria':'Unique proposal','Cruz Maria Dela':'Suggestion','Dela Maria Cruz':'Suggestion'});
 expectEach([person('Maria','Luz','Dela Cruz')],{'Dela Cruz Maria Luz':'Unique proposal','Cruz Maria Luz Dela':'Suggestion','Luz Dela Cruz Maria':'Suggestion','Dela Cruz Luz Maria':'Suggestion',
  'Dela Cruz Maria':'Suggestion','Cruz Maria Dela':'Suggestion'}); // without the middle name (2026-12-24)
 expectEach([person('Wei Ming','','Tan')],{'Wei Ming Tan':'Unique proposal','Tan Wei Ming':'Unique proposal','Ming Tan Wei':'Suggestion','Tan Ming Wei':'Suggestion'});
 expectEach([person('John','','Tan')],{'John Tan':'Unique proposal','Tan John':'Unique proposal'});
});
test('B02 regression: the known surname also decides for a Name column that differs and for a company after the name',()=>{
 expectEach([person('Mei Example','','Lim',{N:'Angie Lim'})],{'Lim Angie':'Unique proposal','Lim Mei Example':'Unique proposal','Example Lim Mei':'Suggestion'});
 expectEach([person('Mei Example','','Lim',{N:'Lim Angie Kai'})],{'Angie Kai Lim':'Unique proposal','Kai Lim Angie':'Suggestion'});
 expectEach([person('John Wei','','Tan - Example Co')],{'John Wei Tan':'Unique proposal','Tan John Wei':'Unique proposal','Wei Tan John':'Suggestion'});
 // A company name split over the columns is not a surname: such a row matches as before (owner, 2026-12-15).
 expectEach([person('Adi','Example - Example','Productions')],{'Adi Example':'Unique proposal','Example Adi':'Unique proposal'});
});
test('B02 regression: the same person listed twice keeps the known surname; if the rows disagree, a reordered name needs a check',()=>{
 const whole=person('John Wei Tan','',''),split=person('John Wei','','Tan');
 for(const rows of [[whole,split],[split,whole]]){assert.equal(directory(rows,PARTS).entries.length,1);expectEach(rows,{'Tan John Wei':'Unique proposal','Wei Tan John':'Suggestion'});}
 for(const rows of [[split,person('John','','Wei Tan')],[person('John','','Wei Tan'),split,whole]])expectEach(rows,{'John Wei Tan':'Unique proposal','Tan John Wei':'Suggestion','Wei Tan John':'Suggestion'});
 // Two people who share the words: never bulk-confirmed.
 const two=[person('John','Wei','Tan'),person('Wei','Tan','John',{E:'two@example.com'})];
 for(const name of ['John Wei Tan','Wei Tan John','Tan John Wei'])assert.notEqual(reviewed(two,name),'Unique proposal',name);
});
test('B02 regression: a four-part name guessed from the address is unique only in its own order',()=>{
 expectEach([{E:'example.wei.ming.alex@example.com'}],{'Example Wei Ming Alex':'Unique proposal','Wei Ming Alex Example':'Suggestion','Alex Example Wei Ming':'Suggestion','Ming Alex Example Wei':'Suggestion'});
});

// Owner, 2026-12-23: when the surname cannot be reliably established and a name has three or more words, any
// reordered name needs its own Confirm. Same order, two words and a known surname stay as they were.
const SIX=['John Wei Tan','John Tan Wei','Wei John Tan','Wei Tan John','Tan John Wei','Tan Wei John'];
const onlyInOrder=(rows,own='John Wei Tan')=>expectEach(rows,Object.fromEntries(SIX.map(name=>[name,name===own?'Unique proposal':'Suggestion'])));
test('Surname not known: all six orders of a three-word name, wherever the name comes from',()=>{
 onlyInOrder([{N:'John Wei Tan',E:'one@example.com'}]); // one Name column
 onlyInOrder([{N:'Tan, John Wei',E:'one@example.com'}],'Tan John Wei'); // a comma is not proof: "Tan Wei Ming, John" is also written
 onlyInOrder([{E:'john.wei.tan@example.com'}]); // guessed from the address
 onlyInOrder([{N:'John Wei Tan - Example Co',E:'one@example.com'}]); // the part before a company
 onlyInOrder([{N:'J Tan',F:'John Wei Tan',E:'one@example.com'}]); // alias from the name columns, surname missing
 onlyInOrder([person('John Wei Tan','','')]);onlyInOrder([person('','','John Wei Tan')]);onlyInOrder([person('John','Wei Tan','')]);onlyInOrder([person('','John Wei Tan','')]);
 for(const name of SIX)assert.equal(matchRequester(request(name),dir([['J Tan','one@example.com','','','John Wei Tan']])).status,name==='John Wei Tan'?'Unique proposal':'Suggestion',name); // alias column
});
test('Surname not known: longer names and compound surnames',()=>{
 expectEach([{N:'Tan Wei Ming Alex',E:'one@example.com'}],{'Tan Wei Ming Alex':'Unique proposal','Wei Ming Alex Tan':'Suggestion','Alex Tan Wei Ming':'Suggestion','Ming Alex Tan Wei':'Suggestion','Tan Alex Wei Ming':'Suggestion'});
 expectEach([{N:'Maria Dela Cruz',E:'one@example.com'}],{'Maria Dela Cruz':'Unique proposal','Dela Cruz Maria':'Suggestion','Cruz Maria Dela':'Suggestion'});
 expectEach([{N:'Maria Luz Dela Cruz',E:'one@example.com'}],{'Dela Cruz Maria Luz':'Suggestion','Cruz Maria Luz Dela':'Suggestion'});
});
test('Surname not known: a reordered name cannot get in through joined words',()=>{
 // The address joins two of the words, so the names agree only without spaces.
 expectEach([{E:'john.weitan@example.com'}],{'John Wei Tan':'Unique proposal','Wei Tan John':'Suggestion'});
 expectEach([{E:'tan.wei.mingalex@example.com'}],{'Tan Wei Ming Alex':'Unique proposal','Wei Ming Alex Tan':'Suggestion','Ming Alex Tan Wei':'Suggestion'});
 expectEach([{E:'tan.weiming.kaialex@example.com'}],{'Tan Wei Ming Kai Alex':'Unique proposal','Kai Alex Tan Wei Ming':'Suggestion'});
 // Swapped words that spell the same without spaces are a different order, not different spacing.
 expectEach([{N:'Li Lili Tan',E:'one@example.com'}],{'Li Lili Tan':'Unique proposal','Lilili Tan':'Unique proposal','Lili Li Tan':'Suggestion'});
 expectEach([person('Li Lili','','Tan')],{'Tan Li Lili':'Unique proposal','Lili Li Tan':'Suggestion','Tan Lili Li':'Suggestion'});
});
test('Surname not known: two words may still change places, also with a hyphen or an apostrophe',()=>{
 expectEach([{N:'John Tan',E:'one@example.com'}],{'John Tan':'Unique proposal','Tan John':'Unique proposal','Tan, John':'Unique proposal'});
 expectEach([{E:'john.tan@example.com'}],{'John Tan':'Unique proposal','Tan John':'Unique proposal'});
 expectEach([{N:'Li Lili',E:'one@example.com'}],{'Lili Li':'Unique proposal'});
 expectEach([{N:"Pat O'Neil",E:'one@example.com'}],{"O'Neil Pat":'Unique proposal','O’Neil, Pat':'Unique proposal','Neil Pat O':'Suggestion'});
 expectEach([{N:'Mei-Ling Tan',E:'one@example.com'}],{'Tan Mei-Ling':'Unique proposal','Tan Mei Ling':'Suggestion','Ling Tan Mei':'Suggestion'});
 expectEach([{N:'Tan Mei Ling',E:'one@example.com'}],{'Tan Mei-Ling':'Unique proposal','Mei-Ling Tan':'Suggestion'}); // three words in the contact list
 expectEach([{N:"Mei-Ling O'Neil",E:'one@example.com'}],{"Mei-Ling O'Neil":'Unique proposal',"O'Neil Mei-Ling":'Suggestion'}); // as before
 expectEach([{E:'tan.meiling@example.com'}],{'Meiling Tan':'Unique proposal','Mei-Ling Tan':'Unique proposal','Mei Ling Tan':'Suggestion'});
});
test('Surname not known: the person stays listed and the reason says why a check is needed',()=>{
 const listed=(row,name)=>{const m=matchRequester(request(name),directory([row],PARTS).entries);assert.equal(m.candidates.length,1,name);return m.candidates[0].reason;};
 const why=/may be another person; the contact list does not clearly show which word is the surname; review required/;
 assert.match(listed({N:'John Wei Tan',E:'one@example.com'},'Wei Tan John'),new RegExp('^Same words in a different order: '+why.source+'$'));
 assert.match(listed({E:'john.wei.tan@example.com'},'Wei Tan John'),new RegExp('^Same words in a different order: '+why.source+'; name guessed from the email address$'));
 assert.match(listed({E:'john.weitan@example.com'},'Wei Tan John'),new RegExp('^Words in a different order and different spacing: '+why.source+'; name guessed from the email address$'));
 // With a known surname the order itself is the reason.
 assert.equal(listed(person('John','Wei','Tan'),'Wei Tan John'),'Same words in a different order: may be another person; review required');
});
test('Surname not known: repeated contacts, several candidates and both orders in one export',()=>{
 const one={N:'John Wei Tan',E:'one@example.com'},other={N:'Wei Tan John',E:'two@example.com'};
 onlyInOrder([one,one]); // the same row twice is one contact
 expectEach([one,{...one,E:'two@example.com'}],{'John Wei Tan':'Ambiguous','Wei Tan John':'Ambiguous'});
 expectEach([one,other],{'John Wei Tan':'Review required','Wei Tan John':'Review required','Tan John Wei':'Ambiguous','Tan Wei John':'Ambiguous'});
 // One copy without and one with the columns is one contact, and the surname of the second copy is known.
 expectEach([one,person('John','Wei','Tan')],{'John Wei Tan':'Unique proposal','Tan John Wei':'Unique proposal','Wei Tan John':'Suggestion','Tan Wei John':'Suggestion'});
 assert.deepEqual(matchBatch(['John Wei Tan','Wei Tan John'].map(name=>request(name)),directory([one],PARTS).entries).map(r=>r.status),['Unique proposal','Suggestion']);
});
