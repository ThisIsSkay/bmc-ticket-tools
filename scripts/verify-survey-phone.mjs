// Customer Survey inside the app on phones (owner, 2026-12-14): the whole flow by touch with
// fictional data on an iPhone-size and a small Android screen (dark), checking no sideways
// scroll, tap targets of at least 44px, 16px fields, readable text and the BCC-only draft.
// Matching is by name only, with a two-column Name, Email directory.
//   npm run build:gh-pages && npm run stage:pages
//   NODE_PATH=<dir containing playwright> node scripts/verify-survey-phone.mjs   (SHOT_DIR=<dir> saves screenshots)
import assert from 'node:assert/strict';
import {SITE_BASE} from './site-base.mjs';
import {createRequire} from 'node:module';import {createServer} from 'node:http';import {readFileSync} from 'node:fs';import {resolve,extname,sep} from 'node:path';import {fileURLToPath} from 'node:url';
const ROOT=resolve(fileURLToPath(new URL('..',import.meta.url))),OUT=process.env.SHOT_DIR||'';
let playwright;for(const base of [ROOT,process.env.NODE_PATH,'/opt/node22/lib/node_modules'].filter(Boolean)){try{playwright=createRequire(resolve(base,'x.js'))('playwright');break;}catch{}}
if(!playwright)throw new Error('Playwright not found; set NODE_PATH.');const {chromium}=playwright;
const dist=ROOT+'/dist',BASE=SITE_BASE;const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.csv':'text/csv'};
const srv=createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(!u.startsWith(BASE)){r.writeHead(404);r.end();return;}u=u.slice(BASE.length);if(u===''||u.endsWith('/'))u+='index.html';const f=resolve(dist,u);if(!f.startsWith(dist+sep)){r.writeHead(403);r.end();return;}try{r.writeHead(200,{'Content-Type':MIME[extname(f)]||'application/octet-stream'});r.end(readFileSync(f))}catch{r.writeHead(404);r.end()}}).listen(0,'127.0.0.1');
await new Promise(ok=>srv.once('listening',ok));const origin='http://127.0.0.1:'+srv.address().port;
const BMC=`Ticket ID,Customer Name,Customer Company,Department,Status,Resolved Date,Assigned Group,Summary
INC900000101,Alex Example,Example Pte Ltd,Finance,Resolved,2026-12-11 09:10,NCC_EUC,Fictional laptop issue
INC900000102,"Example, Jamie",Example Pte Ltd,HR,Resolved,2026-12-11 10:20,NCC_EUC,Fictional printer issue
SRV900000103,Chris Example,Example Pte Ltd,Ops,Resolved,2026-12-11 11:30,NCCS_EUC,Fictional access request
INC900000104,Robin Exampel,Example Pte Ltd,Ops,Resolved,2026-12-11 13:00,NCC_EUC,Fictional typo name
INC900000105,Unknown Person,Example Pte Ltd,,Resolved,2026-12-11 14:00,NCC_EUC,Fictional no directory entry
INC900000106,Pat Example,Example Pte Ltd,IT,Resolved,2026-12-11 15:00,NCC_NETWORK,Fictional network ticket
INC900000107,Sam Example,Example Pte Ltd,IT,Closed,2026-12-11 15:30,NCC_EUC,Fictional closed ticket
INC900000108,Lee Example,Example Pte Ltd,IT,Resolved,2026-12-10 16:00,NCC_EUC,Fictional previous day
`;
const DIR=`Name,Email
Alex Example,alex@example.com
Jamie Example,jamie@example.com
Chris Example,chris.one@example.com
Chris Example,chris.two@example.com
Robin Example,robin@example.com
Pat Example,pat@example.com
`;
const b=await chromium.launch({args:['--no-sandbox']});const problems=[];
const check=(ok,what)=>{if(!ok)problems.push(what);console.log((ok?'ok  ':'BUG ')+what);};
for(const [name,vp,theme] of [['iphone',{width:390,height:844},'light'],['android',{width:360,height:780},'dark']]){
 const ctx=await b.newContext({viewport:vp,isMobile:true,hasTouch:true,deviceScaleFactor:2,acceptDownloads:true});
 await ctx.addInitScript(t=>{if(window===window.top)localStorage.setItem('bmc-report:theme:v1',t)},theme);
 await ctx.route(u=>!u.href.startsWith(origin)&&!u.href.startsWith('data:')&&!u.href.startsWith('blob:'),r=>r.abort());
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto(origin+BASE+'#/survey');const S=p.frameLocator('iframe[title="Customer Survey"]');await S.locator('#ticketSample').waitFor();
 await p.waitForFunction(()=>document.querySelector('iframe[title="Customer Survey"]')?.contentDocument?.getElementById('chooseTicket')?.onclick);
 const F=p.frames().find(f=>f.url().includes('/customer-survey/'));
 const audit=async(stage)=>{const r=await F.evaluate(()=>{const W=document.documentElement.clientWidth;const small=[],tinyText=[];
   for(const el of document.querySelectorAll('button,select,input:not([type=checkbox]):not([type=file]),textarea,summary,.checks label')){if(!el.checkVisibility())continue;const rc=el.getBoundingClientRect();if(rc.height<43.5)small.push(el.tagName+'#'+(el.id||'')+' "'+(el.innerText||el.value||'').trim().slice(0,24)+'" '+Math.round(rc.height));
    if(/INPUT|SELECT|TEXTAREA/.test(el.tagName)&&parseFloat(getComputedStyle(el).fontSize)<16)tinyText.push(el.tagName+'#'+el.id+' '+getComputedStyle(el).fontSize);}
   const wide=[...document.querySelectorAll('body *')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>W+1).slice(0,4).map(e=>e.tagName+'#'+e.id+'.'+[...e.classList].join('.'));
   const lum=c=>{const m=c.match(/[\d.]+/g);if(!m)return null;const [r,g,b]=m.slice(0,3).map(Number).map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;});return 0.2126*r+0.7152*g+0.0722*b;};
   const bgOf=el=>{for(let e=el;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;const a=(c.match(/[\d.]+/g)||[])[3];if(c&&!/transparent/.test(c)&&(a===undefined||+a>0.6))return c;}return getComputedStyle(document.body).backgroundColor;};
   const lowContrast=[];for(const el of document.querySelectorAll('body *')){if(!el.checkVisibility()||![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const f=lum(getComputedStyle(el).color),g=lum(bgOf(el));if(f==null||g==null)continue;const ratio=(Math.max(f,g)+0.05)/(Math.min(f,g)+0.05);if(ratio<4.5)lowContrast.push(el.tagName+'#'+el.id+' '+ratio.toFixed(2));}
   for(const el of document.querySelectorAll('[placeholder]')){if(!el.checkVisibility()||el.value)continue;const f=lum(getComputedStyle(el,'::placeholder').color),g=lum(bgOf(el)),ratio=(Math.max(f,g)+0.05)/(Math.min(f,g)+0.05);if(ratio<4.5)lowContrast.push('example text '+el.placeholder.slice(0,30)+' '+ratio.toFixed(2));}
   return {sw:document.documentElement.scrollWidth,W,small,tinyText,wide,lowContrast};});
  const top=await p.evaluate(()=>document.documentElement.scrollWidth);
  check(top===vp.width&&r.sw<=r.W&&!r.wide.length,`${name} ${stage}: no sideways scroll (page ${top}, frame ${r.sw}/${r.W}${r.wide.length?' wide: '+r.wide.join(','):''})`);
  check(!r.small.length,`${name} ${stage}: tap targets ≥ 44px${r.small.length?' — '+r.small.slice(0,6).join(' | '):''}`);
  check(!r.tinyText.length,`${name} ${stage}: fields use ≥ 16px text${r.tinyText.length?' — '+r.tinyText.join(' | '):''}`);
  check(!r.lowContrast.length,`${name} ${stage}: text contrast ≥ 4.5${r.lowContrast.length?' — '+r.lowContrast.slice(0,5).join(' | '):''}`);};
 await audit('empty');
 // Draft first (owner, 2026-12-14): the corner button opens the draft before any file is loaded; it is saved in this browser.
 check(/Link needed/.test(await S.locator('#draftBadge').innerText()),`${name}: corner badge says the survey link is needed (${await S.locator('#draftBadge').innerText()})`);
 await S.locator('#editDraft').tap();
 const dlg=await F.evaluate(()=>{const d=document.getElementById('draftDialog'),r=d.getBoundingClientRect();return {open:d.open,modal:d.matches(':modal'),l:r.left,t:r.top,w:r.width,h:r.height,W:innerWidth,H:innerHeight,focus:document.activeElement.id};});
 check(dlg.open&&dlg.modal&&dlg.l>=0&&dlg.t>=0&&dlg.w<=dlg.W&&dlg.h<=dlg.H+1&&dlg.focus==='draftSubject',`${name}: draft dialog opens full screen in the frame (${JSON.stringify(dlg)})`);
 check(/survey link/.test(await S.locator('#draftDialogStatus').innerText()),`${name}: dialog says what is missing (${await S.locator('#draftDialogStatus').innerText()})`);
 await audit('draft dialog');
 if(OUT)await p.screenshot({path:`${OUT}/pf-${name}-0-draft-dialog.png`});
 await S.locator('#draftLink').tap();await S.locator('#draftLink').fill('https://forms.example.com/survey');
 check(/^Ready$/.test(await S.locator('#draftBadge').innerText())&&!(await S.locator('#draftDialogStatus').innerText()),`${name}: badge turns Ready once the link is in`);
 await S.locator('#draftDone').tap();
 check(!(await F.evaluate(()=>document.getElementById('draftDialog').open)),`${name}: Done closes the dialog`);
 check(/forms\.example\.com\/survey/.test(await F.evaluate(()=>localStorage.getItem('bmc-customer-survey:settings:v1'))),`${name}: draft saved in this browser`);
 let fc=p.waitForEvent('filechooser');await S.locator('#chooseTicket').tap();(await fc).setFiles({name:'bmc-export.csv',mimeType:'text/csv',buffer:Buffer.from(BMC)});
 await S.locator('#scope').waitFor({state:'visible'});
 check(/bmc-export\.csv · 8 rows/.test(await S.locator('#ticketInfo').innerText()),`${name}: BMC export loaded (${await S.locator('#ticketInfo').innerText()})`);
 check(!(await F.evaluate(()=>document.getElementById('ticketSettings').open)),`${name}: ticket settings folded when all required columns found (${await S.locator('#ticketSettingsState').innerText()})`);
 fc=p.waitForEvent('filechooser');await S.locator('#chooseDirectory').tap();(await fc).setFiles({name:'directory.csv',mimeType:'text/csv',buffer:Buffer.from(DIR)});
 await p.waitForTimeout(300);
 check(/directory\.csv · 6 rows/.test(await S.locator('#directoryInfo').innerText()),`${name}: two-column directory loaded (${await S.locator('#directoryInfo').innerText()})`);
 check(!(await F.evaluate(()=>document.getElementById('directorySettings').open))&&(await F.evaluate(()=>[...document.querySelectorAll('#directoryMap select')].filter(s=>!s.closest('[hidden]')).length))===2,`${name}: directory has just Name and Email column choices, folded`);
 await audit('files loaded');
 if(OUT)await p.screenshot({path:`${OUT}/pf-${name}-1-files.png`});
 await S.locator('[data-group="NCC_EUC"]').tap();await S.locator('[data-group="NCCS_EUC"]').tap();
 check(/^5 tickets resolved on 2026-12-11 in NCC_EUC, NCCS_EUC/.test(await S.locator('#scopeSummary').innerText()),`${name}: scope ${await S.locator('#scopeSummary').innerText()}`);
 await S.locator('#match').tap();await S.locator('#review').waitFor({state:'visible'});
 const statuses=(await S.locator('#reviewRows tr td:nth-child(2)').allInnerTexts()).map(t=>t.split('\n')[1]||t.split('\n')[0]);
 console.log('    statuses:',statuses.join(' | '));
 if(OUT)await S.locator('#review').scrollIntoViewIfNeeded();if(OUT)await p.screenshot({path:`${OUT}/pf-${name}-2-review.png`});
 await audit('review');
 // confirm Alex (unique), Jamie (reordered name), Chris (pick the second)
 const confirm=async(i,pick)=>{const row=S.locator('#reviewRows tr').nth(i);await row.locator('[data-choice]').selectOption(pick);await row.locator('[data-action=confirm]').tap();};
 const rows=await S.locator('#reviewRows tr').count();check(rows===5,`${name}: 5 review cards (${rows})`);
 const chosen=await S.locator('#reviewRows [data-choice]').evaluateAll(sel=>sel.map(s=>s.value!==''));
 // 2026-12-15 (owner: select by default): the 2 unique proposals and the single-candidate suggestion; not the ambiguous row or no match.
 check(JSON.stringify(chosen)==='[true,true,false,true,false]',`${name}: rows with one clear candidate arrive selected (${JSON.stringify(chosen)})`);
 check(/\(2\)$/.test(await S.locator('#confirmUnique').innerText()),`${name}: Confirm all shows 2 (${await S.locator('#confirmUnique').innerText()})`);
 await S.locator('#confirmUnique').tap();
 check(/2 confirmed/.test(await S.locator('#counts').innerText())&&await S.locator('#confirmUnique').isDisabled(),`${name}: Confirm all confirmed the 2 unique proposals only`);
 await confirm(2,{index:2});
 check(/3 confirmed/.test(await S.locator('#counts').innerText()),`${name}: ${await S.locator('#counts').innerText()}`);
 check(/Survey link\s*https:\/\/forms\.example\.com\/survey/.test(await S.locator('#draftSummary').innerText()),`${name}: step 5 shows the draft set at the start`);
 if(OUT)await S.locator('#draft').scrollIntoViewIfNeeded();if(OUT)await p.screenshot({path:`${OUT}/pf-${name}-3-draft.png`});
 await audit('draft');
 const dl=p.waitForEvent('download',{timeout:5000}).catch(()=>null);await S.locator('#downloadEml').tap();const d=await dl;
 const eml=d?readFileSync(await d.path(),'utf8'):'';check(/^Bcc: alex@example.com,\r\n jamie@example.com,\r\n chris.two@example.com\r?$/m.test(eml),`${name}: .eml has the 3 confirmed people in Bcc only`);
 // Gmail (2026-12-15): opens a compose tab from inside the app's frame, customers in Bcc only.
 await ctx.route('https://mail.google.com/**',r=>r.fulfill({contentType:'text/html',body:'<title>Gmail stub</title>'}));
 const pop=ctx.waitForEvent('page',{timeout:5000}).catch(()=>null);await S.locator('#openGmail').tap();await audit('send dialog');if(OUT)await p.screenshot({path:`${OUT}/pf-${name}-4-send.png`});await S.locator('#sendConfirm').tap();
 // Two taps within half a second at one place count as a double tap: the page then asks for one more.
 if(/Press the button once more/.test(await S.locator('#sendNote').textContent()))await S.locator('#sendConfirm').tap();
 const gtab=await pop;
 const gurl=gtab?new URL(gtab.url()):null;
 check(gurl&&gurl.hostname==='mail.google.com'&&gurl.searchParams.get('view')==='cm'&&gurl.searchParams.get('bcc')==='alex@example.com,jamie@example.com,chris.two@example.com'&&!gurl.searchParams.get('to')&&!gurl.searchParams.get('cc'),`${name}: Open in Gmail opens a compose tab with the 3 people in Bcc only`);
 if(gtab)await gtab.close();
 check(errors.length===0,`${name}: no page errors ${errors.join(' | ')}`);await ctx.close();}
await b.close();srv.close();
assert.deepEqual(problems,[],'phone checks');
console.log('PASS: Customer Survey phone flow in the app (390px light, 360px dark): fits, 44px targets, 16px fields, contrast, name-only matching, BCC-only draft');
