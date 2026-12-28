// The email file that opens in Outlook as a finished, unsent message (owner, 2026-12-28), read as strictly as a mail program
// may (scripts/lib/read-eml.mjs). Fictional data only.
import test from 'node:test';import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';import {readFileSync} from 'node:fs';import vm from 'node:vm';
import {renderEml} from '../lib/mail.mjs';
import {buildWorkbook} from '../lib/workbook.mjs';
import {readEml,reportEmail} from '../../../scripts/lib/read-eml.mjs';

const XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PICTURES=[['png','iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Ol0AAAAASUVORK5CYII='],['jpeg','/9j/4AAQSkZJRgABAQEASABIAAD/2Q==']];
const page=count=>'<p>Report \u2014 caf\u00e9 \u2713</p>'+PICTURES.slice(0,count).map(([type,data])=>`<img alt="Logo" src="data:image/${type};base64,${data}">`).join('');
const file=length=>({name:'BMC_Example_2026-12-16.xlsx',bytes:Uint8Array.from({length},(_,i)=>(i*7+length)%256).buffer});
/** Every combination of the given lists. */
const every=(...lists)=>lists.reduce((all,list)=>all.flatMap(one=>list.map(item=>[...one,item])),[[]]);
const people=every(['','team@example.com','team@example.com; lead@example.com'],['','cc@example.com'],['','bcc@example.com'],[0,1,2]);
const headers=(cc,bcc)=>['x-unsent','mime-version','date','to',cc&&'cc',bcc&&'bcc','subject','content-type'].filter(Boolean);
const written=(html,[to,cc,bcc],attached)=>renderEml(html,{to,cc,bcc,subject:'Report \u2014 {date}'},'2026-12-16',attached);

test('an .eml without a file is a correct email, whoever is left out',()=>{
 for(const [to,cc,bcc,count] of people){
  const html=page(count),mail=reportEmail(written(html,[to,cc,bcc]));
  assert.deepEqual(Object.keys(mail.headers),[...headers(cc,bcc),...(count?[]:['content-transfer-encoding'])]);
  assert.deepEqual([mail.headers['x-unsent'],mail.headers.to,mail.headers.cc??'',mail.headers.bcc??''],['1',to.replace('; ',', '),cc,bcc]);
  assert.equal(mail.type,count?'multipart/related':'text/html');
  assert.deepEqual([mail.html,Object.keys(mail.images).length,mail.files.length],[html,count,0]);
 }
});

test('an .eml with the Excel details is the same email with the file attached, byte for byte',()=>{
 for(const [[to,cc,bcc,count],length] of every(people,[1,2,3,57,8191,8192,8193,20000])){
  const html=page(count),attached=file(length),mail=reportEmail(written(html,[to,cc,bcc],attached));
  assert.deepEqual(Object.keys(mail.headers),headers(cc,bcc));
  assert.equal(mail.type,'multipart/mixed');
  assert.deepEqual([mail.html,Object.keys(mail.images).length,mail.files.length],[html,count,1]);
  const [excel]=mail.files;
  assert.deepEqual([excel.type,excel.name,excel.headers['content-disposition']],[XLSX,attached.name,`attachment; filename="${attached.name}"`]);
  assert.ok(excel.bytes.equals(Buffer.from(attached.bytes)),`${length} bytes`);
 }
});

test('a long list of recipients stays whole, and no line is longer than a mail program must read (998)',()=>{
 for(const count of [1,2,29,30,31,34,35,36,100,500]){
  const list=Array.from({length:count},(_,i)=>`person.number${i}@example.com`);
  const {headers:sent}=readEml(renderEml('<p>x</p>',{to:list.join('; '),cc:list.join('\n'),bcc:list.join(','),subject:'S'},'2026-12-16'));
  assert.deepEqual([sent.to,sent.cc,sent.bcc],Array(3).fill(list.join(', ')),`${count} people`);
 }
});

test('Excel details above 5 MB are refused with the reason that the page shows',()=>{
 vm.runInThisContext(readFileSync(new URL('../vendor/xlsx.mini.min.js',import.meta.url),'utf8')); // sets XLSX, as in the page
 // Every text is random, so each ticket still takes about 32 kB after packing.
 const view=count=>({total:count,asAt:'2026-12-16',groups:null,types:null,statuses:null,contractFilter:'All',tickets:Array.from({length:count},(_,i)=>({id:`INC90000${i}`,created:'2026-12-01',kind:'Incident',status:'Pending',priority:'Low',group:'EXAMPLE_EUC',description:randomBytes(24000).toString('base64')}))});
 assert.ok(buildWorkbook(view(150),false,globalThis.XLSX).byteLength>4.5*1024*1024);
 assert.throws(()=>buildWorkbook(view(170),false,globalThis.XLSX),/^Error: Workbook exceeds 5 MB\. Narrow the report scope\.$/);
});

// Outlook itself cannot run here. The owner got a file with exactly this layout (and one without the Excel file), was asked to
// open them in Outlook, and answered that the .eml works. Another layout has to be tried there again before it is published.
test('the layout is the one that worked in Outlook on 2026-12-28',t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-16T17:30:00+08:00')});
 const eml=renderEml('<p>Hi Team</p><img src="data:image/png;base64,QUJD">',{to:'team@example.com',cc:'lead@example.com',subject:'Report {date}'},'2026-12-16',{name:'BMC_Example.xlsx',bytes:Uint8Array.of(80,75,3,4)});
 const mark=Date.now().toString(36);
 assert.equal(eml,['X-Unsent: 1','MIME-Version: 1.0','Date: Wed, 16 Dec 2026 09:30:00 GMT','To: team@example.com','Cc: lead@example.com','Subject: Report 2026-12-16',
  `Content-Type: multipart/mixed; boundary="bmc-with-details-${mark}"`,'',
  `--bmc-with-details-${mark}`,`Content-Type: multipart/related; boundary="bmc-inline-images-${mark}"`,'',
  `--bmc-inline-images-${mark}`,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from('<p>Hi Team</p><img src="cid:bmc-signature-1@local.invalid">').toString('base64').replace(/.{76}(?=.)/g,'$&\r\n'),
  `--bmc-inline-images-${mark}`,'Content-Type: image/png; name="signature-1.png"','Content-Transfer-Encoding: base64','Content-ID: <bmc-signature-1@local.invalid>','Content-Disposition: inline','','QUJD',
  `--bmc-inline-images-${mark}--`,
  `--bmc-with-details-${mark}`,`Content-Type: ${XLSX}; name="BMC_Example.xlsx"`,'Content-Transfer-Encoding: base64','Content-Disposition: attachment; filename="BMC_Example.xlsx"','','UEsDBA==',
  `--bmc-with-details-${mark}--`,''].join('\r\n'));
});

test('the strict reader stops at the faults that a mail program would show as raw code',()=>{
 const good=written(page(1),['team@example.com','','']);
 assert.doesNotThrow(()=>readEml(good));
 assert.throws(()=>readEml(good.replace('Subject:','\r\nSubject:')),/no Content-Type/,'an empty line inside the headers');
 assert.throws(()=>readEml(good.replace(/\r\n/g,'\n')),/line end/);
 assert.throws(()=>readEml(good.slice(0,-10)),/not closed/,'a file that was cut off');
 assert.throws(()=>readEml(good.replace('iVBORw0KGgo','iVBORw0KGg')),/damaged base64/);
});
