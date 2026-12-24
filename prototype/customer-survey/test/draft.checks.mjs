// Survey draft: one unsent draft, confirmed recipients in BCC only, nothing sent;
// remembered settings hold no customer data. Fictional data only.
import test from 'node:test';import assert from 'node:assert/strict';
import {DEFAULT_DRAFT,MAX_RECIPIENTS,addressList,uniqueRecipients,draftProblem,messageText,messageHtml,renderSurveyEml,draftFilename,linkProblem,gmailComposeUrl,GMAIL_URL_LIMIT,mailtoComposeUrl,MAILTO_URL_LIMIT} from '../lib/draft.mjs';
import {SETTINGS_KEY,normalizeSettings,loadSettings,saveSettings,forgetSettings} from '../lib/settings.mjs';

const LINK='https://forms.example.com/r/survey?id=1&lang=en';
const people=['alex@example.com','Jamie@Example.com','jamie@example.com','chris.one@example.com'];
const decode=(eml,type)=>{const part=eml.split(/--bmc-survey-[a-z0-9]+/).find(p=>p.includes('Content-Type: '+type));return Buffer.from(part.split('\r\n\r\n')[1].replace(/\r\n/g,''),'base64').toString('utf8');};
const headers=eml=>eml.split('\r\n\r\n')[0];

test('each person once; invalid addresses never become recipients',()=>{
 assert.deepEqual(uniqueRecipients([...people,'not-an-email','',' alex@example.com ']),['alex@example.com','Jamie@Example.com','chris.one@example.com']);
 assert.deepEqual(uniqueRecipients(['jamie@example.com','JAMIE@example.com']),['jamie@example.com']);
 assert.deepEqual(addressList('me@example.com; bad, you@example.com\n'),{valid:['me@example.com','you@example.com'],invalid:['bad']});
});
test('the draft is blocked until it is complete and safe',()=>{
 const ok={recipients:['a@example.com'],subject:'Survey',message:'Hi {link}',link:LINK};
 assert.equal(draftProblem(ok),'');
 assert.match(draftProblem({...ok,recipients:[]}),/Confirm at least one recipient/);
 const many=n=>Array.from({length:n},(_,i)=>`p${i}@example.com`);
 assert.equal(draftProblem({...ok,recipients:many(MAX_RECIPIENTS)}),'');
 assert.match(draftProblem({...ok,recipients:many(MAX_RECIPIENTS+1)}),/over 500/);
 assert.match(draftProblem({...ok,subject:'  '}),/Add a subject/);
 assert.match(draftProblem({...ok,message:''}),/Add a message/);
 assert.match(draftProblem({...ok,link:''}),/Add the survey link, or remove \{link\}/);
 assert.equal(draftProblem({...ok,message:'No placeholder',link:''}),'');
 assert.match(draftProblem({...ok,to:'me@example.com; nope'}),/not valid: nope/);
 for(const bad of ['javascript:alert(1)','forms.example.com/x','https://exa mple.com','ftp://example.com'])assert.match(linkProblem(bad),/https:\/\//,bad);
});
test('the .eml is an unsent draft: recipients in Bcc only, To only from the To line',()=>{
 const eml=renderSurveyEml({to:'',bcc:people,subject:'Customer satisfaction survey',message:DEFAULT_DRAFT.message,link:LINK,now:new Date('2026-11-11T01:00:00Z')});
 const h=headers(eml);
 assert.match(h,/^X-Unsent: 1\r\n/);
 assert.doesNotMatch(h,/^To:/m,'no To header when the To line is empty');
 assert.match(h,/^Bcc: alex@example.com,\r\n Jamie@Example.com,\r\n chris.one@example.com\r\n/m);
 assert.ok(h.split('\r\n').every(line=>line.length<=998));
 assert.match(h,/^Subject: Customer satisfaction survey$/m);
 assert.match(h,/^Date: Wed, 11 Nov 2026 01:00:00 GMT$/m);
 assert.match(decode(eml,'text/plain'),/experience:\n\nhttps:\/\/forms\.example\.com\/r\/survey\?id=1&lang=en\n\nThank you\./);
 const html=decode(eml,'text/html');
 assert.match(html,/<a href="https:\/\/forms\.example\.com\/r\/survey\?id=1&amp;lang=en" style="font-family:Arial,Helvetica,sans-serif;color:#0B5CAD;text-decoration:underline;">/);
 const withTo=headers(renderSurveyEml({to:'servicedesk@example.com',bcc:people,subject:'S',message:'M',link:''}));
 assert.match(withTo,/^To: servicedesk@example.com$/m);
 assert.doesNotMatch(withTo,/^To:.*alex@example\.com/m,'customers are never in To');
});
test('header injection and non-ASCII subjects are handled',()=>{
 const h=headers(renderSurveyEml({bcc:['a@example.com'],subject:'Survey\r\nBcc: attacker@example.com',message:'M'}));
 assert.equal(h.match(/^Bcc:/gm).length,1);assert.doesNotMatch(h,/^ ?attacker/m,'no injected header or folded address line');
 assert.match(h,/^Subject: Survey Bcc: attacker@example\.com$/m,'line breaks in the subject become spaces, so the text stays in the subject');
 assert.match(headers(renderSurveyEml({bcc:['a@example.com'],subject:'Umfrage — Kundenzufriedenheit',message:'M'})),/^Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/m);
 assert.deepEqual(uniqueRecipients(['a@example.com\r\nBcc: x@example.com']),[]);
});
test('message text is escaped in HTML and keeps line breaks',()=>{
 const html=messageHtml('Hi <b>team</b> & "all"\nLine two\n\n{link}',LINK,'S');
 assert.match(html,/Hi &lt;b&gt;team&lt;\/b&gt; &amp; &quot;all&quot;<br \/>Line two<\/p>/);
 assert.doesNotMatch(html,/<b>|<style|class=/);
 assert.equal(messageText('Please answer.',LINK),'Please answer.\n\n'+LINK,'link goes last when there is no {link}');
 assert.match(messageHtml('Please answer.',LINK),/Please answer\.<\/p><p [^>]*><a href=/);
 for(const p of html.match(/<(p|td)\b[^>]*>/g))assert.match(p,/font-family:Arial,Helvetica,sans-serif;/);
});
test('file names and remembered settings',()=>{
 assert.equal(draftFilename('2026-11-10','eml'),'Customer_Survey_Draft_2026-11-10.eml');
 const store=new Map();const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 assert.deepEqual(loadSettings(storage),{draft:{...DEFAULT_DRAFT},groups:null,dateOrder:'auto'});
 assert.ok(saveSettings(storage,{draft:{subject:'S',link:LINK,message:'M',to:''},groups:['EXAMPLE_EUC','EXAMPLE_NETWORK'],dateOrder:'dmy',tickets:['INC-1'],names:['Alex Example']}));
 const saved=JSON.parse(store.get(SETTINGS_KEY));
 assert.deepEqual(Object.keys(saved),['draft','groups','dateOrder'],'only draft text, group ticks and date order are stored');
 assert.deepEqual(loadSettings(storage).groups,['EXAMPLE_EUC','EXAMPLE_NETWORK']);
 assert.ok(forgetSettings(storage));assert.equal(store.size,0);
 assert.deepEqual(normalizeSettings('{not json').groups,null);
 assert.equal(normalizeSettings({dateOrder:'ydm'}).dateOrder,'auto');
 const broken={getItem(){throw Error('blocked')},setItem(){throw Error('full')},removeItem(){throw Error('blocked')}};
 assert.equal(loadSettings(broken).dateOrder,'auto');assert.equal(saveSettings(broken,{}),false);assert.equal(forgetSettings(broken),false);
});
test('Gmail compose link: unsent, customers in Bcc only, long lists fall back to pasting',()=>{
 const g=gmailComposeUrl({to:'team@example.com; not-an-address',bcc:people,subject:'Survey & more\nBcc: evil@example.com',message:'Hi +1,\n\nRate us: {link}\n\nThanks',link:LINK});
 const u=new URL(g.url);assert.equal(u.origin+u.pathname,'https://mail.google.com/mail/');
 assert.equal(u.searchParams.get('view'),'cm');assert.equal(u.searchParams.get('fs'),'1');
 assert.equal(g.bccInUrl,true);assert.equal(u.searchParams.get('bcc'),'alex@example.com,Jamie@Example.com,chris.one@example.com');
 assert.equal(u.searchParams.get('to'),'team@example.com','only valid To addresses');assert.equal(u.searchParams.get('cc'),null);
 assert.equal(u.searchParams.get('su'),'Survey & more Bcc: evil@example.com','subject is one line; & cannot start a new parameter');
 assert.equal(u.searchParams.get('body'),'Hi +1,\n\nRate us: '+LINK+'\n\nThanks','{link} replaced, + kept, line breaks kept');
 assert.doesNotMatch(g.url,/\+/,'spaces are %20, never +');
 assert.ok(!/[?&](send|ui=2&.*act)=/i.test(g.url),'nothing in the link sends');
 assert.equal(new URL(gmailComposeUrl({bcc:people,subject:'S',message:'M'}).url).searchParams.get('to'),null,'no To when the To line is empty');
 const many=Array.from({length:400},(_,i)=>`person.number${i}@example.com`);
 const long=gmailComposeUrl({bcc:many,subject:'S',message:'M {link}',link:LINK});
 assert.equal(long.bccInUrl,false);assert.equal(new URL(long.url).searchParams.get('bcc'),null);assert.ok(long.url.length<=GMAIL_URL_LIMIT);assert.equal(long.recipients.length,400);
});
test('Outlook desktop mailto: unsent new message, customers in Bcc only, long lists fall back to pasting',()=>{
 const m=mailtoComposeUrl({to:'team@example.com; bad address',bcc:people,subject:'Survey & more\nCc: evil@example.com',message:'Hi,\n\nRate us: {link}\n\nThanks',link:LINK});
 assert.match(m.url,/^mailto:team%40example\.com\?bcc=/);assert.equal(m.bccInUrl,true);
 const q=new URLSearchParams(m.url.slice(m.url.indexOf('?')+1));
 assert.equal(q.get('bcc'),'alex@example.com;Jamie@Example.com;chris.one@example.com');assert.equal(q.get('cc'),null);
 assert.equal(q.get('subject'),'Survey & more Cc: evil@example.com','one-line subject; & and newline cannot add fields');
 assert.equal(q.get('body'),'Hi,\r\n\r\nRate us: '+LINK+'\r\n\r\nThanks','{link} replaced; CRLF line breaks');
 assert.doesNotMatch(m.url,/\+/,'spaces are %20');
 assert.match(mailtoComposeUrl({bcc:people,subject:'S',message:'M'}).url,/^mailto:\?bcc=/,'empty To line: no To');
 const many=Array.from({length:120},(_,i)=>`person.number${i}@example.com`);
 const long=mailtoComposeUrl({bcc:many,subject:'S',message:'M {link}',link:LINK});
 assert.equal(long.bccInUrl,false);assert.ok(!/bcc=/.test(long.url));assert.ok(long.url.length<=MAILTO_URL_LIMIT);assert.equal(long.recipients.length,120);
});
test('Codex bug check (2026-12-15): To vs BCC, one address rule, over-long links',()=>{
 // CX-1: a customer in To is blocked, whatever the case.
 assert.match(draftProblem({recipients:['alex@example.com','jamie@example.com'],to:'Team@example.com; Alex@Example.com',subject:'S',message:'M {link}',link:LINK}),/To line has a customer address \(Alex@Example.com\)\. Customers go in BCC only/);
 assert.equal(draftProblem({recipients:['alex@example.com'],to:'team@example.com',subject:'S',message:'M {link}',link:LINK}),'');
 // CX-8: an address the directory accepts reaches BCC.
 assert.deepEqual(uniqueRecipients(["alex.o'neil@example.com",'jamie@example.com']),["alex.o'neil@example.com",'jamie@example.com']);
 const eml=renderSurveyEml({bcc:["alex.o'neil@example.com"],subject:'S',message:'M',link:''});assert.match(eml,/^Bcc: alex\.o'neil@example\.com\r?$/m);
 assert.equal(new URL(gmailComposeUrl({bcc:["alex.o'neil@example.com"],subject:'S',message:'M'}).url).searchParams.get('bcc'),"alex.o'neil@example.com");
 assert.deepEqual(uniqueRecipients(['bad address@example.com','a@b','x@example.com;y@example.com']),[],'still rejects unsafe values');
 // CX-10: a message too long for a link is refused, not blamed on the recipients.
 const long='调查'.repeat(500);
 const g=gmailComposeUrl({bcc:['alex@example.com'],subject:'S',message:long}),m=mailtoComposeUrl({bcc:['alex@example.com'],subject:'S',message:long});
 assert.equal(g.tooLong,true);assert.equal(m.tooLong,true);
 assert.equal(gmailComposeUrl({bcc:['alex@example.com'],subject:'S',message:'short'}).tooLong,undefined);
});
test('CX-13: To may hold no customer of the loaded export, even one excluded from the survey',()=>{
 const base={recipients:['alex@example.com'],subject:'S',message:'M {link}',link:LINK};
 assert.match(draftProblem({...base,customers:['alex@example.com','jamie@example.com'],to:'Jamie@Example.com'}),/To line has a customer address \(Jamie@Example.com\)/);
 assert.equal(draftProblem({...base,customers:['alex@example.com','jamie@example.com'],to:'team@example.com'}),'','a team mailbox is fine');
});

// B22 (2026-12-23): the To guard must see every contact-list address, whatever characters it holds.
test('B22: contact-list addresses with an apostrophe, quotes or a display name all count as customers',async()=>{
 const {addressesIn}=await import('../lib/draft.mjs');assert.equal(typeof addressesIn,'function');
 const list=["pat.o'neil@example.com","'quoted@example.com'",'"Alex Example" <alex@example.com>','one@example.com; Two@Example.com','mailto:mail@example.com','no address here',''].flatMap(addressesIn);
 for(const address of ["pat.o'neil@example.com",'quoted@example.com','alex@example.com','one@example.com','two@example.com','mail@example.com'])assert.ok(list.includes(address),address);
 assert.match(draftProblem({recipients:['alex@example.com'],customers:list,to:"Pat.O'Neil@example.com",subject:'S',message:'M',link:LINK}),/To line has a customer address/);
 assert.equal(draftProblem({recipients:['alex@example.com'],customers:list,to:'team@example.com',subject:'S',message:'M',link:LINK}),'','a team mailbox is still allowed');
});

test('B34: a survey link with $& or $1 is used exactly as typed',()=>{
 const link="https://example.com/survey?a=$&b=$1&c=$$&d=$'";
 assert.equal(messageText('Open {link} today',link),`Open ${link} today`);
 const html=messageHtml('Open {link} today',link),shown=link.replaceAll('&',()=>'&amp;').replaceAll("'",()=>'&#39;');
 assert.equal(html.split(shown).length-1,2,'once as the address and once as the text');assert.ok(!html.includes('{link}'));
});
