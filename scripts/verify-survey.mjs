import {createRequire} from 'node:module';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});const page=await browser.newPage({acceptDownloads:true});const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));const base=process.env.SURVEY_URL||'http://127.0.0.1:4180/';page.on('request',r=>{if(new URL(r.url()).origin!==new URL(base).origin)external.push(r.url());});
try{
 await page.goto(base);
 const workbook=await page.evaluate(()=>{
  const book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Cover','Instructions'],['1','See contacts']]),'Cover');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Directory'],['Full Name','Email Address'],['Alex Example','alex@example.com']]),'Contacts');
  return [...new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'}))];
 });
 const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#chooseDirectory').click()]);
 await picker.setFiles({name:'contacts.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(workbook)});
 await page.locator('#directory-email').waitFor();
 assert.equal(await page.locator('#directorySheet').inputValue(),'Contacts');
 assert.equal(await page.locator('#directoryHeader').inputValue(),'2');
 assert.equal(await page.locator('#directory-email').inputValue(),'Email Address');
 const drop=async(name,bytes)=>page.locator('#directory').evaluate((panel,{name,bytes})=>{
  const dt=new DataTransfer();dt.items.add(new File([new Uint8Array(bytes)],name));
  return ['dragover','drop'].map(type=>!panel.dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true})));
 },{name,bytes});
 for(const name of ['drop.xlsx','typo.xlxs']){
  assert.deepEqual(await drop(name,workbook),[true,true]);
  await page.waitForFunction(file=>document.getElementById('directoryInfo').textContent.startsWith(file+' · 1 rows'),name);
 }
 const mapped=await page.locator('#directoryMap select').count();
 await drop('broken.xlsx',[1,2,3]);
 await page.locator('#directoryInfo').filter({hasText:'unencrypted'}).waitFor();
 // 2026-12-14: a rejected file keeps the loaded directory (and any review) instead of clearing it.
 assert.match(await page.locator('#directoryInfo').textContent(),/Still using typo\.xlxs\.$/);
 assert.equal(await page.locator('#directoryMap select').count(),mapped);
 assert.ok(await page.locator('#match').isDisabled()); // no BMC export loaded yet
 const [template]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download CSV template'}).click()]);
 const header=readFileSync(await template.path(),'utf8');
 assert.equal(header.replace(/^\uFEFF/,'').trim(),'Name,Email'); // 2026-12-14: name-only matching, two columns
 const filled=header.trimEnd()+'\r\n"Example, Zoë",zoe@example.com\r\n';
 await page.locator('#directoryFile').setInputFiles({name:template.suggestedFilename(),mimeType:'text/csv',buffer:Buffer.from(filled)});
 // The previous directory stays until the new file is accepted, so wait for the new name.
 await page.waitForFunction(name=>document.getElementById('directoryInfo').textContent.startsWith(name+' · '),template.suggestedFilename());
 // Only Name and Email are offered for a two-column file; First / Middle / Last stay hidden.
 assert.deepEqual(await page.locator('#directoryMap select').evaluateAll(items=>items.filter(item=>item.checkVisibility()).map(item=>item.value)),['Name','Email']);
 assert.equal(await page.locator('#directoryMap label.name-part[hidden]').count(),3);
 assert.match(await page.locator('#directoryInfo').textContent(),/1 rows/);
 // First / Middle / Last Name and E-mail columns (owner, 2026-12-15), tab-separated as copied from Excel.
 const parts='First Name\tMiddle Name\tLast Name\tE-mail\nZoë\tAnn\tExample\tzoe.parts@example.com\n';
 await page.locator('#directoryFile').setInputFiles({name:'contacts.txt',mimeType:'text/plain',buffer:Buffer.from(parts)});
 await page.waitForFunction(()=>document.getElementById('directoryInfo').textContent.startsWith('contacts.txt · 1 rows'));
 assert.deepEqual(await page.locator('#directoryMap select').evaluateAll(items=>items.filter(item=>item.checkVisibility()).map(item=>[item.id,item.value])),[['directory-name',''],['directory-first','First Name'],['directory-middle','Middle Name'],['directory-last','Last Name'],['directory-email','E-mail']]);
 assert.match(await page.locator('#directorySettingsState').textContent(),/required columns found/);
 // Emails only, no heading row (owner, 2026-12-15): read as an Email column, names guessed.
 await page.locator('#directoryFile').setInputFiles({name:'emails.txt',mimeType:'text/plain',buffer:Buffer.from('zoe.example@example.com\r\nalex.example@example.com\r\n')});
 await page.waitForFunction(()=>document.getElementById('directoryInfo').textContent.startsWith('emails.txt · 2 rows'));
 assert.equal(await page.locator('#directory-email').inputValue(),'Email');assert.equal(await page.locator('#directory-name').inputValue(),'');
 assert.match(await page.locator('#directorySettingsState').textContent(),/required columns found · no name column: names are guessed from the email addresses/);
 assert.equal(await page.locator('#directoryMap label.name-part[hidden]').count(),3,'no First/Middle/Last choices for a one-column list');
 await page.locator('#directoryFile').setInputFiles({name:template.suggestedFilename(),mimeType:'text/csv',buffer:Buffer.from(filled)});
 await page.waitForFunction(name=>document.getElementById('directoryInfo').textContent.startsWith(name+' · '),template.suggestedFilename());
 await page.locator('#ticketSample').click();await page.locator('#directorySample').click();
 assert.equal(await page.locator('[data-group]:checked').count(),0);
 assert.equal(await page.locator('[data-group]').count(),2);
 await page.locator('[data-group="NCC_EUC"]').check();
 await page.locator('#match').click();
 await page.locator('#review').waitFor({state:'visible'});
 assert.equal(await page.locator('#reviewRows tr').count(),2);
 assert.doesNotMatch(await page.locator('#reviewRows').textContent(),/SRV-EXAMPLE-2|INC-EXAMPLE-4/);
 await page.locator('[data-group="NCCS_EUC"]').check();
 assert.ok(await page.locator('#review').isHidden());
 await page.locator('#match').click();await page.locator('#review').waitFor({state:'visible'});
 assert.equal(await page.locator('#reviewRows tr').count(),3);assert.match(await page.locator('#counts').textContent(),/0 confirmed/);assert.match(await page.locator('#reviewRows tr').nth(2).textContent(),/Ambiguous/);
 const first=page.locator('#reviewRows tr').first();
 // 2026-12-14: unique proposals arrive pre-selected; after Reset nothing is chosen and Confirm asks for a person.
 assert.notEqual(await first.locator('[data-choice]').inputValue(),'');assert.equal(await page.locator('#reviewRows tr').nth(2).locator('[data-choice]').inputValue(),'','ambiguous rows are not pre-selected');
 await first.locator('[data-action=reset]').click();await first.locator('[data-action=confirm]').click();assert.match(await page.locator('#message').textContent(),/Choose a directory/);
 await page.locator('#reviewRows tr').nth(1).locator('[data-search]').fill('jamie');await first.locator('[data-choice]').selectOption('0');assert.equal(await page.locator('#reviewRows tr').nth(1).locator('[data-search]').inputValue(),'jamie');await first.locator('[data-action=confirm]').click();assert.match(await page.locator('#confirmed').textContent(),/alex@example.com/);
 await page.locator('#reviewRows tr').nth(2).locator('[data-search]').fill('jamie');await page.locator('#reviewRows tr').nth(2).locator('[data-choice]').selectOption('1');await page.locator('#reviewRows tr').nth(2).locator('[data-action=confirm]').click();assert.match(await page.locator('#counts').textContent(),/2 confirmed/);
 await page.locator('#directory-name').selectOption('');assert.ok(await page.locator('#review').isHidden());await page.locator('#directory-name').selectOption('Name');await page.locator('#match').click();await page.locator('#review').waitFor({state:'visible'});assert.match(await page.locator('#counts').textContent(),/0 confirmed/);
 const hostile='Name,Email\n"<img src=x onerror=alert(1)>",evil@example.com\n"Alex Example",not-an-email';await page.locator('#directoryFile').setInputFiles({name:'fictional.csv',mimeType:'text/csv',buffer:Buffer.from(hostile)});await page.waitForFunction(()=>document.getElementById('directoryInfo').textContent.startsWith('fictional.csv · '));await page.locator('#match').click();await page.locator('#review').waitFor({state:'visible'});assert.equal(await page.locator('#validation img').count(),0);await page.locator('#reviewRows tr').first().locator('[data-choice]').selectOption('1');await page.locator('#reviewRows tr').first().locator('[data-action=confirm]').click();assert.match(await page.locator('#message').textContent(),/valid single email/);
 const xlsx=await page.evaluate(()=>{const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Cover']]),'Cover');XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Fictional export'],['Ticket ID','Customer Name','Status','Resolved Date','Assigned Group'],['INC-XLSX','Alex Example','Resolved',new Date(2026,10,10,9,30),'NCC_EUC'],['INC-XLSX-OLD','Alex Example','Resolved',new Date(2026,10,9,9,30),'NCC_EUC']]),'Data');return Array.from(new Uint8Array(XLSX.write(book,{type:'array',bookType:'xlsx'})));});
 await page.locator('#ticketFile').setInputFiles({name:'fictional.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(xlsx)});await page.waitForFunction(()=>document.getElementById('ticketSheet').options.length===2);await page.locator('#ticketSheet').selectOption('Data');await page.locator('#ticketHeader').fill('2');await page.locator('#ticketHeader').dispatchEvent('change');assert.equal(await page.locator('#scopeDay').inputValue(),'2026-11-10','XLSX date cells give the Resolved day from the serial, not the m/d/yy text');assert.ok(await page.locator('#dateOrderRow').isHidden());await page.locator('#directorySample').click();await page.locator('#match').click();await page.locator('#review').waitFor({state:'visible'});assert.equal(await page.locator('#reviewRows tr').count(),1);assert.match(await page.locator('#reviewRows').textContent(),/INC-XLSX.*Resolved 2026-11-10/);
 await page.selectOption('#ticket-group','');
 assert.match(await page.locator('#scopeProblem').textContent(),/Map Assigned Group/);
 await page.locator('#match').click();
 assert.ok(await page.locator('#review').isHidden());
 const legacy=Buffer.from('Name;Email;\nJos\xe9 Example;jose@example.com;','latin1');await page.locator('#directoryFile').setInputFiles({name:'legacy.csv',mimeType:'text/csv',buffer:legacy});await page.waitForFunction(()=>document.getElementById('message').textContent.includes('Windows-1252'));await page.selectOption('#directoryEncoding','windows-1252');assert.match(await page.locator('#directoryInfo').textContent(),/1 rows/);
 const bigTickets='Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\n'+Array.from({length:12000},(_,i)=>`INC-${i},Alex Example,Resolved,2026-11-10 10:00,NCC_EUC`).join('\n');const bigDirectory='Name,Email\nAlex Example,alex@example.com\n'+Array.from({length:4999},(_,i)=>`Person${i} Example,p${i}@example.com`).join('\n');
 await page.locator('#ticketFile').setInputFiles({name:'large-tickets.csv',mimeType:'text/csv',buffer:Buffer.from(bigTickets)});await page.waitForFunction(()=>document.getElementById('ticketInfo').textContent.includes('12000 rows'));await page.locator('#directoryFile').setInputFiles({name:'large-directory.csv',mimeType:'text/csv',buffer:Buffer.from(bigDirectory)});await page.waitForFunction(()=>document.getElementById('directoryInfo').textContent.includes('5000 rows'));await page.locator('#match').click();await page.locator('#review').waitFor({state:'visible'});assert.match(await page.locator('#counts').textContent(),/12000 ticket rows/);
 // ---- Survey scope and draft (owner rules 2026-11-26) ----
 await page.locator('#ticketSample').click();await page.locator('#directorySample').click();
 assert.match(await page.locator('#scopeSummary').textContent(),/^3 tickets resolved on 2026-11-10 in NCC_EUC, NCCS_EUC will be matched\. The export has 5 Resolved tickets\.$/);
 await page.locator('[data-group="NCC_EUC"]').uncheck();await page.locator('[data-group="NCCS_EUC"]').uncheck();assert.match(await page.locator('#scopeProblem').textContent(),/No assigned group is selected/);
 await page.locator('#match').click();assert.match(await page.locator('#message').textContent(),/No assigned group is selected/);assert.ok(await page.locator('#review').isHidden());
 await page.locator('[data-group="NCC_EUC"]').check();await page.locator('[data-group="NCCS_EUC"]').check();
 assert.match(await page.locator('#scopeSummary').textContent(),/^3 tickets resolved on 2026-11-10 in NCC_EUC, NCCS_EUC/);
 await page.locator('#scopeDay').fill('2026-11-09');await page.locator('#scopeDay').dispatchEvent('change');assert.match(await page.locator('#scopeSummary').textContent(),/^1 ticket resolved on 2026-11-09/);
 await page.locator('#scopeDay').fill('2026-11-10');await page.locator('#scopeDay').dispatchEvent('change');
 await page.locator('#match').click();await page.locator('#review').waitFor({state:'visible'});assert.equal(await page.locator('#reviewRows tr').count(),3);
 assert.doesNotMatch(await page.locator('#reviewRows').textContent(),/INC-EXAMPLE-4|INC-EXAMPLE-5|INC-EXAMPLE-6|INC-EXAMPLE-7/,'System group, Closed, other day and open tickets are left out');
 const confirmRow=async(n,choice)=>{const row=page.locator('#reviewRows tr').nth(n);await row.locator('[data-search]').fill('example');await row.locator('[data-choice]').selectOption(choice);await row.locator('[data-action=confirm]').click();};
 await confirmRow(0,'0');await confirmRow(1,'1');
 assert.match(await page.locator('#draftRecipients').textContent(),/^2 recipients in BCC from 2 confirmed tickets\. 1 ticket is still undecided and not included\.$/);
 let dialogs=[];let answer='dismiss';page.on('dialog',d=>{dialogs.push(d.message());return answer==='accept'?d.accept():d.dismiss();});
 assert.equal(await page.locator('#draftBadge').textContent(),'Link needed');
 await page.locator('#downloadEml').click();assert.match(await page.locator('#draftStatus').textContent(),/Add the survey link, or remove \{link\}/);assert.equal(dialogs.length,0);
 // A text problem opens the draft dialog at the field to fix (corner-button draft editor, 2026-12-14).
 assert.ok(await page.locator('#draftDialog').evaluate(d=>d.open&&d.matches(':modal')));assert.equal(await page.evaluate(()=>document.activeElement.id),'draftLink');
 assert.match(await page.locator('#draftDialogStatus').textContent(),/Add the survey link/);
 await page.locator('#draftLink').fill('https://forms.example.com/r/survey');await page.locator('#draftSubject').fill('How did we do?');
 assert.equal(await page.locator('#draftDialogStatus').textContent(),'');assert.equal(await page.locator('#draftBadge').textContent(),'Ready');
 await page.keyboard.press('Escape');assert.ok(await page.locator('#draftDialog').evaluate(d=>!d.open),'Escape closes the dialog');assert.equal(await page.evaluate(()=>document.activeElement.id),'downloadEml','focus returns to the button');
 assert.match(await page.locator('#draftSummary').innerText(),/Subject\s*How did we do\?[\s\S]*Survey link\s*https:\/\/forms\.example\.com\/r\/survey/);
 const noFile=page.waitForEvent('download',{timeout:1500}).catch(()=>null);await page.locator('#downloadEml').click();assert.equal(await noFile,null,'Cancel gives no file');
 assert.match(dialogs[0],/Tickets resolved on 2026-11-10 · Groups: NCC_EUC, NCCS_EUC\nRecipients in BCC: 2 \(from 2 confirmed tickets\)/);
 answer='accept';
 const emlDl=page.waitForEvent('download');await page.locator('#downloadEml').click();const eml=await emlDl;assert.equal(eml.suggestedFilename(),'Customer_Survey_Draft_2026-11-10.eml');
 const emlText=readFileSync(await eml.path(),'utf8');assert.match(emlText,/^X-Unsent: 1\r\n/);assert.match(emlText,/^Bcc: alex@example.com,\r\n jamie@example.com\r\n/m);assert.doesNotMatch(emlText,/^To:/m);assert.match(emlText,/^Subject: How did we do\?$/m);
 // 2026-12-17 (owner): the Classic Outlook PowerShell helper is gone; Open in Outlook replaces it.
 assert.equal(await page.locator('#downloadPs1').count(),0,'no PowerShell helper');
 // Gmail in this browser (2026-12-15): a new unsent compose tab, customers in Bcc only; Cancel opens nothing.
 await page.context().route('https://mail.google.com/**',r=>r.fulfill({contentType:'text/html',body:'<title>Gmail stub</title>'}));
 const noTab=page.waitForEvent('popup',{timeout:1500}).catch(()=>null);const nativeBefore=dialogs.length;await page.locator('#openGmail').click();
 // The summary is an in-page dialog (a fresh click opens the tab), never a native confirm().
 assert.ok(await page.locator('#sendDialog').evaluate(d=>d.open&&d.matches(':modal')));assert.equal(dialogs.length,nativeBefore,'no native confirm before opening');
 assert.equal(await page.locator('#sendDialogTitle').textContent(),'Open a new Gmail message in this browser?');assert.match(await page.locator('#sendSummary').innerText(),/BCC\s*2 recipients \(from 2 confirmed tickets\)/);assert.match(await page.locator('#sendNote').textContent(),/Nothing is sent/);
 await page.locator('#sendCancel').click();assert.equal(await noTab,null,'Cancel opens no Gmail tab');assert.ok(await page.locator('#sendDialog').evaluate(d=>!d.open));
 const tabWait=page.waitForEvent('popup');await page.locator('#openGmail').click();await page.locator('#sendConfirm').click();const tab=await tabWait;await tab.waitForLoadState();
 const gm=new URL(tab.url());assert.equal(gm.origin+gm.pathname,'https://mail.google.com/mail/');assert.equal(gm.searchParams.get('view'),'cm');
 assert.equal(gm.searchParams.get('bcc'),'alex@example.com,jamie@example.com');assert.equal(gm.searchParams.get('to'),null);assert.equal(gm.searchParams.get('cc'),null);
 assert.equal(gm.searchParams.get('su'),'How did we do?');assert.match(gm.searchParams.get('body'),/https:\/\/forms\.example\.com\/r\/survey/);assert.doesNotMatch(gm.searchParams.get('body'),/\{link\}/);
 assert.equal(await tab.evaluate(()=>window.opener),null,'the Gmail tab cannot reach back into this page');await tab.close();
 assert.match(await page.locator('#draftStatus').textContent(),/^Gmail opened in a new tab with 2 recipients in Bcc/);
 // Outlook desktop via mailto (2026-12-15): captured instead of launching a mail app.
 await page.evaluate(()=>{window.__mailto=[];const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.href.startsWith('mailto:'))window.__mailto.push(this.href);else click.call(this);};});
 await page.locator('#openOutlook').click();assert.equal(await page.locator('#sendConfirm').textContent(),'Open in Outlook');await page.keyboard.press('Escape');assert.deepEqual(await page.evaluate(()=>window.__mailto),[],'Escape opens nothing');
 assert.equal(await page.locator('#sendDialogTitle').textContent(),'Open a new message in Outlook?');
 await page.locator('#openOutlook').click();await page.locator('#sendConfirm').click();const mailto=(await page.evaluate(()=>window.__mailto))[0];
 const mq=new URLSearchParams(mailto.slice(mailto.indexOf('?')+1));assert.match(mailto,/^mailto:\?/,'no To when the To line is empty');
 assert.equal(mq.get('bcc'),'alex@example.com;jamie@example.com');assert.equal(mq.get('cc'),null);assert.equal(mq.get('subject'),'How did we do?');assert.match(mq.get('body'),/https:\/\/forms\.example\.com\/r\/survey/);
 assert.match(await page.locator('#draftStatus').textContent(),/^A new Outlook message should now be open with 2 recipients in Bcc/);
 await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(base).origin});
 await page.locator('#copyBcc').click();await page.waitForFunction(()=>/copied/.test(document.getElementById('draftStatus').textContent));
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'alex@example.com; jamie@example.com','Classic Outlook separates people with semicolons');
 page.removeAllListeners('dialog');
 const saved=await page.evaluate(()=>({keys:Object.keys(localStorage),value:localStorage.getItem('bmc-customer-survey:settings:v1')}));
 assert.deepEqual(saved.keys,['bmc-customer-survey:settings:v1'],'one settings key only');
 assert.deepEqual(JSON.parse(saved.value).groups,['NCC_EUC','NCCS_EUC']);assert.match(saved.value,/forms\.example\.com/);
 assert.doesNotMatch(saved.value,/Alex|Jamie|Chris|INC-|alex@|jamie@|Example Company/,'no ticket or customer data is stored');
 assert.equal(await page.evaluate(()=>sessionStorage.length),0);
 await page.reload();assert.equal(await page.locator('#draftLink').inputValue(),'https://forms.example.com/r/survey');assert.equal(await page.locator('#draftBadge').textContent(),'Ready');
 await page.locator('#editDraft').click();assert.ok(await page.locator('#draftDialog').evaluate(d=>d.open),'corner button opens the draft before any file is loaded');await page.locator('#draftDone').click();assert.equal(await page.locator('#draftSubject').inputValue(),'How did we do?');
 await page.locator('#ticketSample').click();assert.equal(await page.locator('[data-group]:checked').count(),2,'group ticks are remembered');assert.ok(await page.locator('[data-group="NCC_EUC"]').isChecked());assert.equal(await page.locator('[data-group="EXAMPLE_SYSTEM"]').count(),0);
 await page.locator('#forgetSettings').evaluate(b=>b.click());assert.equal(await page.evaluate(()=>localStorage.length),0);assert.equal(await page.locator('#draftBadge').textContent(),'Link needed');assert.equal(await page.locator('#draftSubject').inputValue(),'Customer satisfaction survey');assert.equal(await page.locator('[data-group]:checked').count(),0);
 await page.locator('#directorySample').click();await page.locator('#match').click();await page.locator('#clear').click();await page.waitForTimeout(100);assert.ok(await page.locator('#match').isDisabled());assert.ok(await page.locator('#review').isHidden());assert.equal(await page.locator('#confirmed').textContent(),'');
 assert.equal(await page.evaluate(()=>localStorage.length),0);assert.equal(await page.evaluate(()=>sessionStorage.length),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await page.locator('#ticketSample').click();await page.locator('#directorySample').click();await page.reload();assert.ok(await page.locator('#match').isDisabled());
 // Codex bug check (2026-12-15): CX-1 customer in To, CX-3 Confirm all after a manual change, CX-8 apostrophe address, CX-10 over-long message.
 {
  const T=`Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\nINC-CX-1,Alex Example,Resolved,2026-11-10 09:00,NCC_EUC\nINC-CX-2,Jamie Example,Resolved,2026-11-10 10:00,NCC_EUC\nINC-CX-3,Robin Example,Resolved,2026-11-10 11:00,NCC_EUC\n`;
  const D=`Name,Email\nAlex Example,alex.o'neil@example.com\nJamie Example,jamie@example.com\nRobin Example,robin@example.com\n`;
  await page.locator('#ticketFile').setInputFiles({name:'cx.csv',mimeType:'text/csv',buffer:Buffer.from(T)});await page.waitForFunction(()=>/^cx\.csv · 3 rows/.test(document.getElementById('ticketInfo').textContent));
  await page.locator('#directoryFile').setInputFiles({name:'cx-dir.csv',mimeType:'text/csv',buffer:Buffer.from(D)});await page.waitForFunction(()=>/^cx-dir\.csv · 3 rows/.test(document.getElementById('directoryInfo').textContent));
  await page.locator('[data-group="NCC_EUC"]').check();await page.locator('#match').click();await page.locator('#review').waitFor();
  // CX-3: row 3 is changed from Robin to Jamie by hand: Confirm all leaves it for its own Confirm.
  const third=page.locator('#reviewRows tr').nth(2);await third.locator('[data-search]').fill('jamie');await third.locator('[data-choice]').selectOption({label:'Jamie Example — jamie@example.com'});
  assert.match(await page.locator('#confirmUnique').innerText(),/\(2\)$/,'CX-3: the changed row is not counted');
  page.once('dialog',d=>d.accept());await page.locator('#confirmUnique').click();
  assert.match(await page.locator('#counts').innerText(),/2 confirmed/);assert.equal(await third.locator('[data-choice]').inputValue()!=='',true,'the manual choice stays selected');
  // CX-8: the apostrophe address reaches BCC (2 people, nothing silently dropped).
  assert.match(await page.locator('#draftRecipients').textContent(),/^2 recipients in BCC from 2 confirmed tickets\. 1 ticket is still undecided and not included\.$/);
  await page.locator('#editDraft').click();await page.locator('#draftLink').fill('https://forms.example.com/r/cx');
  // CX-1: a customer in To is refused.
  await page.locator('#draftTo').fill('team@example.com; JAMIE@example.com');await page.locator('#draftDone').click();
  await page.locator('#openOutlook').click();assert.match(await page.locator('#draftStatus').textContent(),/To line has a customer address \(JAMIE@example\.com\)/,'CX-1');
  await page.locator('#draftClose').click();
  // CX-13: excluding Jamie does not make his address acceptable in To; the draft window warns too.
  page.once('dialog',d=>d.accept());await page.locator('#reviewRows tr').nth(1).locator('[data-action=exclude]').click();
  await page.locator('#openOutlook').click();assert.match(await page.locator('#draftStatus').textContent(),/To line has a customer address \(JAMIE@example\.com\)/,'CX-13');
  assert.equal(await page.locator('#draftBadge').textContent(),'Check');
  // The draft window opened by itself at the To field.
  assert.ok(await page.locator('#draftDialog').evaluate(d=>d.open));assert.equal(await page.evaluate(()=>document.activeElement.id),'draftTo');
  assert.match(await page.locator('#draftDialogStatus').textContent(),/customer address/);await page.locator('#draftTo').fill('');
  // CX-10: a message too long for a link is refused with the real reason.
  await page.locator('#draftMessage').fill('调查'.repeat(500)+' {link}');await page.locator('#draftDone').click();
  await page.locator('#openGmail').click();assert.match(await page.locator('#draftStatus').textContent(),/message is too long to open in Gmail/,'CX-10');
  assert.ok(await page.locator('#sendDialog').evaluate(d=>!d.open));
  await page.locator('#forgetSettings').evaluate(b=>b.click());
 }
 // Codex round 3 (2026-12-17): CX-13 a remembered To address that is a customer from another
 // day or export, and CX-21 the draft badge after the files load.
 {
  page.removeAllListeners('dialog'); // a one-time handler left by the exclude step above
  await page.locator('#clear').click();await page.locator('#forgetSettings').evaluate(b=>b.click());
  // The draft is set up before any file is loaded: To holds a customer address.
  await page.locator('#editDraft').click();await page.locator('#draftLink').fill('https://forms.example.com/r/cx');await page.locator('#draftTo').fill('alex@example.com');await page.locator('#draftDone').click();
  assert.equal(await page.locator('#draftBadge').textContent(),'Ready','nothing loaded yet: no customer list to check against');
  const D=`Name,Email\nAlex Example,alex@example.com\nJamie Example,jamie@example.com\n"Example, Robin",Robin Example <ROBIN@example.com>\n`;
  await page.locator('#directoryFile').setInputFiles({name:'cx3-dir.csv',mimeType:'text/csv',buffer:Buffer.from(D)});await page.waitForFunction(()=>/^cx3-dir\.csv · 3 rows/.test(document.getElementById('directoryInfo').textContent));
  assert.equal(await page.locator('#draftBadge').textContent(),'Check','CX-21: the badge reacts as soon as the contact list loads');
  // Only Jamie is in today's tickets; Alex is a customer from another day.
  const T=`Ticket ID,Customer Name,Status,Resolved Date,Assigned Group\nINC-CX3-1,Jamie Example,Resolved,2026-11-11 10:00,NCC_EUC\nINC-CX3-2,Alex Example,Resolved,2026-11-10 10:00,NCC_EUC\n`;
  await page.locator('#ticketFile').setInputFiles({name:'cx3.csv',mimeType:'text/csv',buffer:Buffer.from(T)});await page.waitForFunction(()=>/^cx3\.csv · 2 rows/.test(document.getElementById('ticketInfo').textContent));
  await page.locator('[data-group="NCC_EUC"]').check();assert.equal(await page.locator('#scopeDay').inputValue(),'2026-11-11');
  await page.locator('#match').click();await page.locator('#review').waitFor();
  page.once('dialog',d=>d.accept());await page.locator('#confirmUnique:not([disabled])').click();await page.waitForFunction(()=>/ 1 confirmed/.test(document.getElementById('counts').textContent));
  assert.match(await page.locator('#draftRecipients').textContent(),/^1 recipient in BCC from 1 confirmed ticket\.$/);
  assert.equal(await page.locator('#draftBadge').textContent(),'Check','CX-21');
  // CX-13: every delivery method refuses it.
  let files=0,tabs=0,asked=0;const onDownload=()=>files++,onPopup=()=>tabs++,onDialog=d=>{asked++;d.dismiss().catch(()=>{});};page.on('download',onDownload);page.on('popup',onPopup);page.on('dialog',onDialog);
  for(const id of ['openOutlook','openGmail','downloadEml']){
   await page.locator('#'+id).click();
   assert.match(await page.locator('#draftStatus').textContent(),/To line has a customer address \(alex@example\.com\)/,'CX-13: '+id);
   assert.ok(await page.locator('#sendDialog').evaluate(d=>!d.open));
   if(await page.locator('#draftDialog').evaluate(d=>d.open))await page.locator('#draftClose').click();
  }
  // A display-name address in the list ("Name <address>") counts too, whatever its case.
  await page.locator('#editDraft').click();await page.locator('#draftTo').fill('robin@EXAMPLE.com');
  assert.match(await page.locator('#draftDialogStatus').textContent(),/customer address \(robin@EXAMPLE\.com\)/);await page.locator('#draftClose').click();
  page.off('download',onDownload);page.off('popup',onPopup);page.off('dialog',onDialog);assert.equal(files+tabs,0,'nothing was downloaded or opened');assert.equal(asked,0,'no draft question was asked for a refused draft');
  // An address refused as a customer's is not remembered (release review of bb4fbe0, finding 02).
  await page.reload();assert.equal(await page.locator('#draftTo').inputValue(),'','a refused address is not remembered');
  // One typed before any list is loaded is remembered after a reload: the next contact list flags it straight away.
  await page.locator('#editDraft').click();await page.locator('#draftTo').fill('robin@EXAMPLE.com');await page.locator('#draftClose').click();
  await page.reload();assert.equal(await page.locator('#draftTo').inputValue(),'robin@EXAMPLE.com');
  await page.locator('#directoryFile').setInputFiles({name:'cx3-dir.csv',mimeType:'text/csv',buffer:Buffer.from(D)});await page.waitForFunction(()=>/^cx3-dir\.csv · 3 rows/.test(document.getElementById('directoryInfo').textContent));
  assert.equal(await page.locator('#draftBadge').textContent(),'Check','CX-13/CX-21 after a reload');
  // An address outside the contact list (a team mailbox) stays allowed.
  await page.locator('#ticketFile').setInputFiles({name:'cx3.csv',mimeType:'text/csv',buffer:Buffer.from(T)});await page.waitForFunction(()=>/^cx3\.csv · 2 rows/.test(document.getElementById('ticketInfo').textContent));
  await page.locator('#match').click();await page.locator('#review').waitFor();page.once('dialog',d=>d.accept());await page.locator('#confirmUnique:not([disabled])').click();await page.waitForFunction(()=>/ 1 confirmed/.test(document.getElementById('counts').textContent));
  await page.locator('#editDraft').click();await page.locator('#draftTo').fill('servicedesk@example.org');await page.locator('#draftDone').click();
  assert.equal(await page.locator('#draftBadge').textContent(),'Ready');
  await page.locator('#openOutlook').click();assert.ok(await page.locator('#sendDialog').evaluate(d=>d.open),'a team mailbox in To is fine');await page.locator('#sendCancel').click();
  await page.locator('#clear').click();await page.locator('#forgetSettings').evaluate(b=>b.click());
 }
 console.log('PASS: sample imports, ambiguity, deliberate per-row confirmation, manual search, stale decision clearing, hostile text, invalid emails, Resolved-day and group scope, BCC draft (.eml/Gmail/Outlook, no PowerShell helper, cancel gives no file or tab), remembered settings without customer data, clear/reload, no external requests');
}finally{await browser.close();}
