import {chooseColumns,contactSheets,contactStarts,csvRows,decodeCsv,findContacts,findTickets,firstTable,holdsAddress,otherHeadings,readWorkbook,sheetNote,tableFromRows,unusable,withHeadings} from './lib/import.mjs';
import {directory,flagBelow,flagOtherAddresses,noteOtherRows,requestsFromRows,exact,keys,normaliseEmail,validEmail} from './lib/match.mjs';
import {isEucGroup,prepareScope,groupCounts,scopedIndexes,scopeProblem,groupLabel} from './lib/scope.mjs';
import {DEFAULT_DRAFT,LIMITS,addressesIn,bccText,uniqueRecipients,draftProblem,MAX_RECIPIENTS,gmailComposeUrl,mailtoComposeUrl,renderSurveyEml,draftFilename,usesLink,withoutCustomers} from './lib/draft.mjs';
import {SETTINGS_KEY,cleanSavedTo,loadSettings,saveSettings,forgetSettings} from './lib/settings.mjs';
const $=id=>document.getElementById(id),escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fields={ticket:{name:['Customer Name','Requester','Requester Name'],ticket:['Ticket ID','Incident ID'],status:['Status'],resolved:['Resolved Date','Resolved Date/Time','Last Resolved Date','Resolved'],group:['Assigned Group','Support Group','Assigned Support Group']},directory:{name:['Name','Display Name','Full Name'],first:['First Name','Given Name','Firstname','First'],middle:['Middle Name','Middlename','Middle'],last:['Last Name','Surname','Family Name','Lastname','Last'],email:['Email','Email Address','Mail','E-mail','E-mail Address','Email 1','E-mail 1','E-mail 1 Address']}};
// The directory name can be one column or First / Middle / Last Name columns (owner, 2026-12-15).
const NAME_PARTS=['first','middle','last'];
const directoryLabels={name:'Full name (optional)',first:'First name',middle:'Middle name (optional)',last:'Last name'};
const hasDirectoryName=(get)=>Boolean(get('name')||get('first')||get('last'));
// Email-only contact lists (owner, 2026-12-15): with no name column the name is guessed from the email.
const labels={name:'Name (required)',email:'Email (required)',ticket:'Ticket ID (optional)',status:'Ticket status (required for the survey)',resolved:'Resolved date (required for the survey)',group:'Assigned group (required for EUC)'};
let sources={},results=[],entries=[],decisions=new Map(),chosen=new Map(),searches=new Map(),rawSources={},generation=0,activeWorker=null,cancelMatching=null,page=0,versions={ticket:0,directory:0};
// Only draft text, group ticks and date order are remembered (lib/settings.mjs); never ticket or customer data.
const store=(()=>{try{return window.localStorage}catch{return null}})()
// Read by the unified app for its "Leave this page?" warning (owner, 2026-12-15): true while a file is loaded.
window.bmcHasData=()=>Object.values(sources).some(source=>source?.table); // CX-12: a rejected or unreadable file is not loaded data
const savedText=()=>{try{return store?.getItem(SETTINGS_KEY)??null;}catch{return null;}};
let settings=loadSettings(store),scope={prep:null,day:'',meta:[]};
// B24: what this window last read or saved, so two open windows keep each other's changes.
let savedCopy=structuredClone(settings);
let unsaved=''; // why the last change is not remembered, or ''
let kept=savedText()!==null; // whether something was saved when this window looked last
let forgotten=new Set(); // texts still on screen here that were forgotten in another window
// What is saved of the draft: never a customer in To, who would get into the next survey unnoticed, and no text that
// was forgotten in another window, until somebody writes it here again.
const toSave=()=>{const draft={...settings.draft};for(const key of forgotten)draft[key]=DEFAULT_DRAFT[key];draft.to=withoutCustomers(draft.to,directoryEmails());return {...settings,draft};};
const remember=()=>{const mine=toSave(),saved=saveSettings(store,mine,savedCopy);if(saved)savedCopy=structuredClone(mine);unsaved=saved?'':'This could not be saved in this browser: it is used now, but it is gone when you close the page.';otherDraft();};
// The draft of a window changes only through actions in that window, as in Email: with two windows for two customers,
// the recipients here would otherwise get the texts written there. A note offers what the other window saved.
function otherDraft(){
 const text=savedText(),saved=text?loadSettings(store).draft:null;
 if(!text&&kept)forgottenElsewhere();kept=text!==null;
 const same=draft=>JSON.stringify(draft)===JSON.stringify(saved);
 // The standard texts are what is saved after Forget; there is nothing to offer then.
 for(const note of document.querySelectorAll('.other-draft'))note.hidden=!saved||[settings.draft,savedCopy.draft,loadSettings(null).draft].some(same);
}
/** The texts here stay on screen, because somebody may be working on them, but they are not saved again by themselves. */
function forgottenElsewhere(){
 forgotten=new Set(Object.keys(settings.draft).filter(key=>settings.draft[key]!==DEFAULT_DRAFT[key]));savedCopy.draft={...DEFAULT_DRAFT};
 renderDraftText();
}
const unsavedNote=()=>unsaved||(forgotten.size?'The saved texts were forgotten in another window. What you see here stays until you close the page; only what you change from now on is saved.':'');
for(const button of document.querySelectorAll('.use-other-draft'))button.onclick=()=>{forgotten.clear();settings.draft=loadSettings(store).draft;savedCopy.draft=structuredClone(settings.draft);otherDraft();fillDraft();$('draftStatus').textContent='';renderDraftText();$($('draftDialog').open?'draftSubject':'editDraftInline').focus();};
addEventListener('storage',event=>{if(event.key!==SETTINGS_KEY&&event.key!==null)return;if(event.newValue===null)forgottenElsewhere();otherDraft();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)otherDraft();}); // a sleeping tab may have missed it
function message(text,error=false){$('message').textContent=text;$('message').className=error?'error':'';}
// The exact 'Reading ...' text each panel shows while a file is read (CX-11).
const readingText={ticket:'',directory:''};
// Fingerprint of each loaded file's contents (CX-5/CX-15): two exports can share a name, size and date.
const fileSig={ticket:'',directory:''};
// CX-14 (round 3): the version of the file being read for each panel (0 when none). While a
// replacement is read, the five delivery buttons are off: they would still use the old data.
const reading={ticket:0,directory:0};
const busyReading=()=>Object.keys(reading).some(kind=>reading[kind]&&reading[kind]===versions[kind]);
const DELIVERY=['downloadEml','openOutlook','openGmail','copyBcc'],BUSY_NOTE='A new file is loading. The send buttons come back when it has loaded; then check the recipients again.';
let beforeBusy=null; // the step 5 note shown before the read started; it comes back afterwards
function syncDelivery(){
 const busy=busyReading(),status=$('draftStatus');for(const id of DELIVERY)if($(id))$(id).disabled=busy;if(!status)return;
 if(busy){if(status.textContent!==BUSY_NOTE)beforeBusy={text:status.textContent,className:status.className};status.textContent=BUSY_NOTE;status.className='hint';}
 else{if(status.textContent===BUSY_NOTE){status.textContent=beforeBusy?.text||'';status.className=beforeBusy?.className||'';}beforeBusy=null;}
}
const waitForFile=()=>{if(!busyReading())return false;draftNotice(BUSY_NOTE,true);return true;};
async function contentSig(buffer,file){
 try{const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));return 'sha256:'+[...hash.slice(0,12)].map(b=>b.toString(16).padStart(2,'0')).join('');}
 catch{return `${file?.size}:${file?.lastModified}`;}
}
function invalidate(){generation++;if($('sendDialog')?.open)closeSend(); // CX-2: a pending Gmail/Outlook confirmation belongs to the old data
if(activeWorker){activeWorker.terminate();activeWorker=null;cancelMatching?.();cancelMatching=null;}searches.clear();results=[];entries=[];decisions.clear();chosen.clear();page=0;for(const id of ['review','preview','validation'])$(id).hidden=true;$('reviewRows').replaceChildren();$('confirmed').replaceChildren();$('validationRows').replaceChildren();$('match').disabled=!['ticket','directory'].every(k=>sources[k]?.table);
 $('draftStatus').textContent='';$('draftStatus').className=''; // a note about the old recipients no longer applies
 syncDelivery();renderDraftText();} // CX-21: the draft badge follows the loaded contact list
function mapping(kind){return Object.fromEntries(Object.keys(fields[kind]).map(key=>[key,$(`${kind}-${key}`).value]));}
// File settings and column choices fold away on phones. They open when a required column
// is missing or the file cannot be read, and always on wide screens.
const REQUIRED={ticket:['name','status','resolved','group'],directory:['name','email']};
const wide=()=>matchMedia('(min-width: 761px)').matches;
function syncSettings(kind,fresh=false){
 const details=$(kind+'Settings'),state=$(kind+'SettingsState');
 if(!sources[kind]){state.textContent='';state.className='settings-state';details.open=wide();return;}
 if(!sources[kind].table){state.textContent=' · cannot read this sheet';state.className='settings-state missing';details.open=true;return;}
 const get=key=>$(`${kind}-${key}`)?.value;
 const missing=kind==='directory'?(get('email')?[]:['email']):REQUIRED[kind].filter(key=>!get(key));
 state.textContent=missing.length?` · choose ${missing.length} required column${missing.length===1?'':'s'}`:' · required columns found'+(kind==='directory'&&!hasDirectoryName(get)?' · no name column: names are guessed from the email addresses':'');
 state.className='settings-state'+(missing.length?' missing':'');
 if(missing.length)details.open=true;else if(fresh)details.open=wide();
}
function setTable(kind){invalidate();const source=sources[kind];if(!source)return;try{source.table=tableFromRows(source.sheets[$(kind+'Sheet').value],Number($(kind+'Header').value)-1,kind==='directory'?1:2);const detected=chooseColumns(source.table.headers,fields[kind]);
 // First / Middle / Last Name choices appear when the file has them or has no Name column.
 const showParts=kind==='directory'&&(NAME_PARTS.some(k=>detected[k])||(!detected.name&&source.table.headers.some(h=>h!==detected.email)));
 $(kind+'Map').innerHTML=Object.entries(fields[kind]).map(([key])=>{const selected=detected[key];const part=kind==='directory'&&NAME_PARTS.includes(key);return `<label${part?` class="name-part"${showParts?'':' hidden'}`:''}>${escape((kind==='directory'&&directoryLabels[key])||labels[key])}<select id="${kind}-${key}"><option value="">Choose column</option>${source.table.headers.map(h=>`<option ${h===selected?'selected':''} value="${escape(h)}">${escape(h)}</option>`).join('')}</select></label>`;}).join('');$(kind+'Info').textContent=`${source.name} · ${source.table.rows.length} rows`+(kind==='directory'?contactNotes(source):sheetNote(source.sheets,$('ticketSheet').value,source.hidden));message('Check column mappings, then find matches.');}catch(e){source.table=null;$(kind+'Map').replaceChildren();$(kind+'Info').textContent=source.name+' — '+e.message+' Check the worksheet and header row.';message(e.message,true);}invalidate();syncSettings(kind);if(kind==='ticket')refreshScope(true);}
/** Only one sheet is used. Says so when another one holds people who are not on it, or when it is hidden. */
function elsewhere(source){
 const used=$('directorySheet').value,addresses=rows=>rows.flat().map(value=>normaliseEmail(value).toLowerCase()).filter(validEmail);
 const known=new Set(addresses(source.sheets[used])),others=new Set(Object.entries(source.sheets).flatMap(([sheet,rows])=>sheet===used?[]:addresses(rows)).filter(address=>!known.has(address)));
 const unseen=source.hidden.includes(used);if(!unseen&&!others.size)return '';
 return ` from sheet “${used}”${unseen?', which is hidden in the file':''}.${others.size?` ${others.size===1?'1 address is only on another sheet and is':others.size+' addresses are only on another sheet and are'} not used.`:''}`;
}
/** A later row of the contact list with headings in other columns, or 0. */
const headingsBelow=()=>otherHeadings(sources.directory.sheets[$('directorySheet').value],Number($('directoryHeader').value),fields.directory);
/** Nobody is confirmed together with others when the row of the headings or the sheet is in doubt. */
function flagDoubts(entries){
 const {sheets,hidden}=sources.directory,used=$('directorySheet').value,row=headingsBelow();
 if(row)flagBelow(entries,row,`Row ${row} of the contact list has headings too: check the header row`);
 if(hidden.includes(used)&&Object.keys(sheets).some(sheet=>!hidden.includes(sheet)&&sheets[sheet].flat().some(holdsAddress)))flagBelow(entries,0,`Sheet “${used}” is hidden in the file: check the address`);
}
function contactNotes(source){const sheet=elsewhere(source),row=headingsBelow();return row?`${sheet||'.'} Row ${row} has headings too, in other columns. Check the header row in File settings and columns.`:sheet;}
/** The people on the other sheets that somebody who opens the file sees: [{sheet, entries}]. */
function peopleElsewhere(source){
 const used=$('directorySheet').value,found=[];
 for(const [sheet,rows] of Object.entries(source.sheets)){
  const at=sheet!==used&&(source.hidden.includes(used)||!source.hidden.includes(sheet))&&(findContacts({[sheet]:rows},fields.directory)?.header??contactStarts(rows,fields.directory)[0]?.row);if(!at)continue;
  try{const table=tableFromRows(rows,at-1,1);found.push({sheet,entries:directory(table.rows,chooseColumns(table.headers,fields.directory)).entries});}catch{/* a sheet that cannot be read says nothing about anybody */}
 }
 return found;
}
/** Where the data of a file starts: {sheet, header}, and known: whether its headings are ones that this page knows. */
function startOf(kind,name,sheets,hidden){
 const found=kind==='ticket'?findTickets(sheets):findContacts(sheets,fields.directory,hidden,/\.(xlsx|xlxs)$/i.test(name));if(found)return {...found,known:true};
 return {sheet:firstTable(sheets,kind==='ticket'?Object.keys(sheets):contactSheets(sheets,fields.directory,hidden)),header:1,known:false};
}
function addHeadings(kind,sheets){if(kind==='directory')for(const sheet of Object.keys(sheets))sheets[sheet]=withHeadings(sheets[sheet],fields.directory.email);}
/**
 * While another file is in use, one with known headings is refused when none of its tables can be read, so it changes
 * nothing. When one can be read, or no heading is known, the file is loaded and a person chooses.
 */
function checkReplacement(kind,name,sheets,hidden=[]){
 if(!sources[kind]?.table)return;
 addHeadings(kind,sheets);
 const problem=({sheet,header})=>{try{tableFromRows(sheets[sheet],header-1,kind==='directory'?1:2);return '';}catch(e){return e.message;}};
 const start=startOf(kind,name,sheets,hidden);if(!problem(start))return;
 const others=Object.keys(sheets).filter(sheet=>!hidden.includes(sheet)).flatMap(sheet=>kind==='ticket'?[findTickets({[sheet]:sheets[sheet]},2)].filter(Boolean):contactStarts(sheets[sheet],fields.directory).map(({row})=>({sheet,header:row})));
 const known=[...(start.known?[start]:[]),...others];if(!known.length||others.some(other=>!problem(other)))return;
 throw Error(problem(known[0]).replace(/^Choose .* with /,'Its heading row needs '));
}
/** The contact list in use goes away. Its customers go out of To with it: nothing would recognise them there in the next survey. */
function leaveCustomers(kind){
 if(kind!=='directory')return '';
 const was=settings.draft.to,left=withoutCustomers(was,directoryEmails());if(left===was)return '';
 settings.draft.to=$('draftTo').value=left;
 const gone=was.split(/[;,\n]+/).map(x=>x.trim()).filter(x=>x&&!left.split('; ').includes(x));
 return ` Removed from To: ${gone.join(', ')}, ${gone.length===1?'a customer':'customers'} of the previous contact list.`;
}
function load(kind,name,sheets,raw=null,hidden=[]){
 addHeadings(kind,sheets);const {sheet,header}=startOf(kind,name,sheets,hidden);
 sources[kind]={name,sheets,raw,hidden};$(kind+'Sheet').innerHTML=Object.keys(sheets).map(s=>`<option value="${escape(s)}">${escape(s)}</option>`).join('');$(kind+'Sheet').value=sheet;$(kind+'Sheet').disabled=Object.keys(sheets).length<2;$(kind+'Header').value=String(header);
 // Now it is known who is a customer: not even a To line saved earlier may keep one.
 if(kind==='directory'){const clean=to=>withoutCustomers(to,directoryEmails());cleanSavedTo(store,clean);savedCopy.draft.to=clean(savedCopy.draft.to);otherDraft();}
 setTable(kind);syncSettings(kind,true);}
async function importFile(kind,file){
 // Nothing is replaced until the new file has been read and accepted: a rejected file
 // keeps the current one, its column mapping, the review and every decision.
 cancelPendingSend(); // CX-14: a new file is on its way; the pending Gmail/Outlook confirmation belongs to the old data
 const version=++versions[kind],info=$(kind+'Info'),previous=sources[kind]?.name;
 const still=()=>previous?' Still using '+previous+'.':'';
 const isCsv=/\.(csv|txt)$/i.test(file.name);
 let buffer=null,sig='';
 info.textContent=readingText[kind]='Reading '+file.name+'…';
 reading[kind]=version;syncDelivery();
 try{
  if(file.size>20*1024*1024)throw Error('Maximum file size is 20 MiB.');
  buffer=await file.arrayBuffer();
  if(version!==versions[kind])return;
  if(!buffer.byteLength)throw Error('This file is empty.');
  $(kind+'Encoding').value='auto'; // chosen for the file before; this one says itself how it is written, or asks
  sig=await contentSig(buffer,file);
  if(version!==versions[kind])return;
  let sheets,raw=null,hidden=[];
  if(/\.xlsx$/i.test(file.name)||(kind==='directory'&&/\.xlxs$/i.test(file.name))){
   const bytes=new Uint8Array(buffer);
   if(bytes[0]!==0x50||bytes[1]!==0x4b)throw Error('This is not a readable Excel file, or it is protected. Open it in Excel and save an unencrypted Excel Workbook (.xlsx).');
   if(!globalThis.XLSX)throw Error('Excel reader unavailable. Reload the page or save as CSV UTF-8.');
   const book=readWorkbook(XLSX,buffer);
   sheets=book.sheets;hidden=book.hidden;
   if(kind==='ticket')raw=book.raw; // Preserve Excel date serials.
  }else if(isCsv){
   sheets={CSV:csvRows(decodeCsv(buffer,$(kind+'Encoding').value))};
  }else throw Error('Choose a CSV, TXT or Excel Workbook (.xlsx).');
  const problem=unusable(kind,sheets);if(problem)throw Error(problem);
  checkReplacement(kind,file.name,sheets,hidden);
  // Accepted: now replace the current file.
  if(isCsv)rawSources[kind]={name:file.name,buffer,sig};else delete rawSources[kind];
  const gone=leaveCustomers(kind);
  delete sources[kind];invalidate();
  fileSig[kind]=sig;
  load(kind,file.name,sheets,raw,hidden);if(gone)message($('message').textContent+gone,$('message').className==='error');
 }catch(e){
  if(version!==versions[kind])return;
  // A CSV that cannot be decoded can be retried with another CSV encoding.
  if(isCsv&&buffer){
   const failedSig=sig||await contentSig(buffer,file);
   if(version!==versions[kind])return; // CX-20: a newer file arrived meanwhile; it owns the retry data
   rawSources[kind]={name:file.name,buffer,sig:failedSig};
  }
  info.textContent=file.name+' — '+e.message+still();
  message(e.message+still(),true);
 }finally{
  if(reading[kind]===version)reading[kind]=0;
  syncDelivery();
 }
}
// Unified app shared upload (owner, 2026-12-15): the shell loads one BMC export into every
// tab through bmcLoadTicketFile and shows each tab's result from these reports.
// On the standalone page there is no parent, so nothing is sent.
function reportTicketFile(){
 if(window.parent===window)return;
 const detail=$('ticketInfo').textContent;if(detail===readingText.ticket)return; // CX-11: not every name starting with "Reading " is our message
 const name=sources.ticket?.name||'',missing=$('ticketSettingsState').classList.contains('missing'); // CX-18: one detail, with the reason
 try{window.parent.postMessage({type:'bmc-ticket-file',name,sig:name?fileSig.ticket:'',rows:sources.ticket?.table?.rows.length,ok:Boolean(name)&&/ · [\d,]+ rows/.test(detail)&&!missing,detail:missing?detail+$('ticketSettingsState').textContent:detail},location.origin);}catch{}
}
// A File from the parent window is copied into this page first: its ArrayBuffer would
// otherwise belong to the parent, and the Excel reader does not recognise it.
window.bmcLoadTicketFile=(file)=>importFile('ticket',new File([file],file.name,{type:file.type,lastModified:file.lastModified}));
if(window.parent!==window){new MutationObserver(reportTicketFile).observe($('ticketInfo'),{childList:true,characterData:true,subtree:true});try{window.parent.postMessage({type:'bmc-ready'},location.origin);}catch{}}
const PANELS={ticket:{panel:'tickets',button:'chooseTicket',one:'Drop one BMC export at a time.'},directory:{panel:'directory',button:'chooseDirectory',one:'Drop one directory file at a time.'}};
for(const [kind,{panel:id,button,one}] of Object.entries(PANELS)){
 const panel=$(id);
 $(button).onclick=()=>$(kind+'File').click();
 panel.addEventListener('dragover',event=>{
  if(!event.dataTransfer?.types.includes('Files'))return;
  event.preventDefault();event.dataTransfer.dropEffect='copy';panel.classList.add('dragging');
 });
 panel.addEventListener('dragleave',event=>{if(!panel.contains(event.relatedTarget))panel.classList.remove('dragging');});
 panel.addEventListener('drop',event=>{
  event.preventDefault();panel.classList.remove('dragging');
  const files=event.dataTransfer.files;
  if(files.length!==1){message(one,true);$(kind+'Info').textContent=one+' '+(sources[kind]?.name?'Still using '+sources[kind].name:'No file loaded.');return;}
  importFile(kind,files[0]);
 });
}
for(const kind of ['ticket','directory']){
 $(kind+'File').addEventListener('change',event=>{
  const file=event.target.files[0];if(!file)return;
  event.target.value=''; // Allow picking the same file again after editing it.
  importFile(kind,file);
 });
 $(kind+'Encoding').addEventListener('change',()=>{const raw=rawSources[kind];if(!raw||/\.xlsx$/i.test(raw.name))return;cancelPendingSend();versions[kind]++;syncDelivery();let sheets;
  // Decode first; a failed retry keeps whatever is loaded now.
  try{sheets={CSV:csvRows(decodeCsv(raw.buffer,$(kind+'Encoding').value))};const problem=unusable(kind,sheets);if(problem)throw Error(problem);checkReplacement(kind,raw.name,sheets);}catch(e){const still=sources[kind]?.name?' Still using '+sources[kind].name+'.':'';$(kind+'Info').textContent=raw.name+' — '+e.message+still;message(e.message+still,true);return;}
  leaveCustomers(kind);delete sources[kind];invalidate();fileSig[kind]=raw.sig||'';load(kind,raw.name,sheets);}); // CX-16: the retried file keeps its own fingerprint
 $(kind+'Sheet').addEventListener('change',()=>setTable(kind));$(kind+'Header').addEventListener('change',()=>setTable(kind));$(kind+'Map').addEventListener('change',()=>{invalidate();syncSettings(kind);if(kind==='ticket'){refreshScope(true);reportTicketFile();}message('Mapping changed. Run matching again; previous decisions were cleared.');});
}
$('ticketSample').onclick=()=>{versions.ticket++;delete rawSources.ticket;fileSig.ticket='';load('ticket','Fictional tickets',{Sample:[['Ticket ID','Customer Name','Customer Company','Department','Status','Resolved Date','Assigned Group'],['INC-EXAMPLE-1','Alex Example','Example Company','Support','Resolved','2026-11-10 09:30','NCC_EUC'],['SRV-EXAMPLE-2','Example, Jamie','Example Company','Finance','Resolved','2026-11-10 11:00','NCCS_EUC'],['INC-EXAMPLE-3','Chris Example','Example Company','','Resolved','2026-11-10 14:15','NCC_EUC'],['INC-EXAMPLE-4','Unknown Person','Example Company','','Resolved','2026-11-10 16:40','EXAMPLE_SYSTEM'],['INC-EXAMPLE-5','Alex Example','Example Company','Support','Closed','2026-11-10 10:00','NCC_EUC'],['INC-EXAMPLE-6','Jamie Example','Example Company','Finance','Resolved','2026-11-09 15:00','NCC_EUC'],['INC-EXAMPLE-7','Pat Example','Example Company','','Assigned','','EXAMPLE_NETWORK']]});};
$('directorySample').onclick=()=>{leaveCustomers('directory');versions.directory++;delete rawSources.directory;load('directory','Fictional directory',{Sample:[['Name','Email'],['Alex Example','alex@example.com'],['Jamie Example','jamie@example.com'],['Chris Example','chris.one@example.com'],['Chris Example','chris.two@example.com']]});};
$('match').onclick=async()=>{if(decisions.size&&!confirm(`Find matches again and clear your ${decisions.size} decision${decisions.size===1?'':'s'}?\n\nThis cannot be undone.`))return;let runId;try{invalidate();runId=generation;const tm=mapping('ticket'),dm=mapping('directory');if(!tm.name||!dm.email)throw Error('Map the requester name and the directory email first.');if(['name',...NAME_PARTS].some(key=>dm[key]&&dm[key]===dm.email))throw Error('Name and email must use different columns.');const groups=activeGroups(),problem=scopeProblem(scope.prep||{ready:false,reason:'Load a BMC export first.'},scope.day,groups);if(problem)throw Error(problem);const table=sources.ticket.table,picked=scopedIndexes(scope.prep,scope.day,groups),byIndex=new Map(scope.prep.tickets.map(t=>[t.index,t]));scope.meta=picked.map(i=>byIndex.get(i));const data=directory(sources.directory.table.rows,dm,sources.directory.table.rowNumbers);entries=data.entries;const requests=requestsFromRows(picked.map(i=>table.rows[i]),tm,picked.map(i=>table.rowNumbers[i]),tm.ticket?table.rows.map(row=>row[tm.ticket]):null);noteOtherRows(requests,table.rows,tm,table.rowNumbers);flagOtherAddresses(entries,peopleElsewhere(sources.directory));flagDoubts(entries);message(`Matching ${requests.length} ticket rows resolved on ${scope.day} against ${entries.length} directory records… You can clear or replace files to cancel.`);$('match').disabled=true;results=await new Promise((resolve,reject)=>{const worker=new Worker(new URL('./lib/worker.mjs',import.meta.url),{type:'module'});activeWorker=worker;cancelMatching=()=>reject(Error('Matching cancelled.'));worker.onmessage=event=>{if(runId!==generation)return;worker.terminate();activeWorker=null;cancelMatching=null;if(event.data.error)reject(Error(event.data.error));else resolve(event.data.results);};worker.onerror=()=>{if(runId!==generation)return;worker.terminate();activeWorker=null;cancelMatching=null;reject(Error('Matching worker failed. Narrow the files and try again.'));};worker.postMessage({requests,entries});});if(runId!==generation)return;$('validation').hidden=false;const guessedCount=entries.filter(e=>e.guessed).length;$('validationSummary').textContent=`${entries.length} directory records${guessedCount?` (${guessedCount===entries.length?'no names: every name':`${guessedCount} without a name: ${guessedCount===1?'that name':'those names'}`} guessed from the email address)`:''}; ${data.duplicates} identical duplicate rows merged; ${data.invalid} invalid records cannot be confirmed.`;$('validationRows').innerHTML=entries.filter(e=>e.warnings.length).slice(0,100).map(e=>`<p>${escape(e.name)} — ${escape(e.email)}: ${escape(e.warnings.join('; '))}</p>`).join('')+(entries.filter(e=>e.warnings.length).length>100?'<p>First 100 warnings shown. Correct the directory and re-upload.</p>':'');$('review').hidden=false;// Owner, 2026-12-14: a unique proposal arrives with its person pre-selected (not confirmed).
 for(const r of results){const pick=defaultPick(r);if(pick)chosen.set(r.id,pick.entry.id);}
 message('The likely person is selected where there is one clear candidate; nothing is confirmed yet. Confirm all unique proposals covers the strongest matches; check and confirm the others row by row.');render();}catch(e){if(runId===generation)message(e.message,true);}finally{if(runId===generation)$('match').disabled=false;}};
// The search is for people the matching did not find, so it takes every spelling the matching takes: words in any
// order, joined or split, without accents. People who fit exactly as typed come first.
const SHOWN=20;
function search(query){
 const typed=exact(query),{tokens,compact}=keys(query),asTyped=e=>exact(`${e.name} ${e.email} ${e.company} ${e.department}`).includes(typed);
 const alike=e=>compact!==''&&[e.keys,...e.aliasKeys].some(k=>k.compact.includes(compact)||tokens.every(t=>k.tokens.some(word=>word.startsWith(t))));
 const first=[],then=[];for(const e of entries)if(asTyped(e))first.push(e);else if(alike(e))then.push(e);
 return [...first,...then];
}
/** The recipient list of a row and what to say about the search. */
function choices(r){
 const query=searches.get(r.id)||'',found=query?search(query):null;
 return {options:candidateOptions(r,found),note:!found?'':!found.length?'Nobody found.':found.length>SHOWN?`${SHOWN} of ${found.length} people shown. Type more of the name.`:''};
}
function candidateOptions(r,found){
 const selected=chosen.get(r.id);const candidates=found?found.slice(0,SHOWN):r.candidates.slice(0,5).map(c=>c.entry);if(selected!==undefined&&!candidates.some(e=>e.id===selected))candidates.push(entries[selected]);
 return '<option value="">Choose a recipient</option>'+candidates.map(e=>`<option value="${e.id}" ${selected===e.id?'selected':''}>${escape(e.name)} — ${escape(e.email)}${e.valid?'':' (invalid)'}</option>`).join('');
}
function render(){const filter=$('filter').value,visible=results.filter(r=>filter==='All'||(decisions.get(r.id)?.status||r.status)===filter);const pages=Math.max(1,Math.ceil(visible.length/30));page=Math.min(page,pages-1);$('counts').textContent=`${results.length} ticket rows · ${[...decisions.values()].filter(d=>d.status==='Confirmed').length} confirmed · ${visible.length} shown by filter`;
 $('reviewRows').innerHTML=visible.slice(page*30,page*30+30).map(r=>{const decision=decisions.get(r.id),{options,note}=choices(r);return `<tr data-id="${r.id}"><td><strong>${escape(r.ticket)}</strong><small>Source row ${r.sourceRow}</small><br>${escape(r.name||'(blank requester)')}<small>${escape([r.company,r.department,r.status,scope.meta[r.id]?.day&&'Resolved '+scope.meta[r.id].day,scope.meta[r.id]?.group].filter(Boolean).join(' · '))}</small>${r.duplicateTicket?'<strong class="error">Duplicate ticket ID: verify this source row'+(r.otherRows?` (${escape(r.otherRows)})`:'')+'</strong>':''}</td><td>${escape(decision?.status||r.status)}<small>${escape(r.reverseWarning||'')}</small>${r.candidates.slice(0,5).map(c=>`<p>${escape(c.entry.name)}<small>${escape(c.reason)}${c.contradictions.length?' · Different '+escape(c.contradictions.join(', ')):''} ${escape(c.entry.warnings.join('; '))}</small></p>`).join('')}${r.candidates.length>5?'<small>More candidates exist. Search the directory below.</small>':''}</td><td><label>Search all directory records<input data-search aria-label="Search directory for ${escape(r.ticket)}" placeholder="Name or email" value="${escape(searches.get(r.id)||'')}"></label><label>Recipient<select data-choice>${options}</select></label><small data-more role="status">${note}</small><small data-evidence></small></td><td><button data-action="confirm">Confirm selected person</button><button data-action="exclude">Exclude ticket</button><button data-action="none">No suitable match</button><button data-action="reset">Reset decision</button></td></tr>`;}).join('');
 for(const tr of $('reviewRows').rows)showEvidence(tr);
 $('page').textContent=`Page ${page+1} of ${pages}`;$('previous').disabled=page===0;$('next').disabled=page+1>=pages;
 const confirmed=results.filter(r=>decisions.get(r.id)?.status==='Confirmed');$('preview').hidden=!confirmed.length;$('confirmed').innerHTML=confirmed.map(r=>{const e=entries[decisions.get(r.id).entryId];return `<p>${escape(r.ticket)} — ${escape(r.name)} → ${escape(e.name)} &lt;${escape(e.email)}&gt;</p>`;}).join('');
 renderDraftStatus();renderDraftText();
 const bulk=uniqueToConfirm();$('confirmUnique').disabled=!bulk.length;$('confirmUnique').textContent=`Confirm all unique proposals (${bulk.length})`;
}
function showEvidence(tr){const entry=entries[chosen.get(Number(tr.dataset.id))];tr.querySelector('[data-evidence]').textContent=entry?[entry.email,...entry.warnings].filter(Boolean).join(' · '):'No recipient selected.';}
$('reviewRows').addEventListener('input',event=>{if(!event.target.matches('[data-search]'))return;const tr=event.target.closest('tr'),r=results.find(r=>r.id===Number(tr.dataset.id));searches.set(r.id,event.target.value);const {options,note}=choices(r);tr.querySelector('[data-choice]').innerHTML=options;tr.querySelector('[data-more]').textContent=note;});
$('reviewRows').addEventListener('change',event=>{if(!event.target.matches('[data-choice]'))return;const tr=event.target.closest('tr'),id=Number(tr.dataset.id);if(event.target.value==='')chosen.delete(id);else chosen.set(id,Number(event.target.value));decisions.delete(id);render();focusRow(id,0,'[data-choice]');});
// render() builds the rows anew, so the keyboard would start again at the first ticket. It goes back to the same
// control. If a filter took the ticket away, it goes to the choice box of the next one, where Enter decides nothing.
function focusRow(id,at,control){
 const rows=[...$('reviewRows').rows],same=rows.find(tr=>Number(tr.dataset.id)===id);
 (same?.querySelector(control)||rows[Math.min(at,rows.length-1)]?.querySelector('[data-choice]'))?.focus({preventScroll:true});
}
// B21: under a filter a decided row leaves the list and the next one moves under the pointer, so the
// second half of a double-click (detail 2) would decide a ticket nobody looked at. Keyboard clicks have detail 0.
$('reviewRows').addEventListener('click',event=>{const action=event.target.dataset.action;if(!action||event.detail>1)return;const id=Number(event.target.closest('tr').dataset.id),at=event.target.closest('tr').sectionRowIndex;if(action==='confirm'){const entry=entries[chosen.get(id)];if(!entry?.valid){message('Choose a directory record with a valid single email address.',true);return;}decisions.set(id,{status:'Confirmed',entryId:entry.id});}else if(action==='reset'){decisions.delete(id);chosen.delete(id);}else decisions.set(id,{status:action==='exclude'?'Excluded':'No suitable match'});message('Decision updated for this ticket row only.');render();focusRow(id,at,`[data-action="${action}"]`);});
// Unique proposals not yet decided, with a valid pre-selected (or chosen) person; duplicate ticket IDs need a look first.
// Owner, 2026-12-15 ("select for me by default"): the top candidate is selected whenever it
// is the one clear choice: the only candidate, or the only strong one (tiers 1-5). Ambiguous
// rows and invalid records are left empty. Selecting never confirms; Confirm all still
// covers Unique proposals only.
function defaultPick(r){
 const best=r.candidates[0];if(!best?.entry?.valid||r.status==='Ambiguous')return null;
 const strong=r.candidates.filter(c=>c.tier<=5);
 return r.candidates.length===1||(best.tier<=5&&strong.length===1)?best:null;
}
// CX-3: only rows still showing the proposed person; a row where someone else was picked needs its own Confirm.
function uniqueToConfirm(){return results.filter(r=>r.status==='Unique proposal'&&!r.duplicateTicket&&!decisions.has(r.id)&&chosen.get(r.id)===r.candidates[0]?.entry.id&&entries[chosen.get(r.id)]?.valid);}
$('confirmUnique').onclick=()=>{
 const rows=uniqueToConfirm();if(!rows.length)return;
 if(!confirm(`Confirm ${rows.length} unique proposal${rows.length===1?'':'s'}?\n\nEach requester has one match in the directory: the same name, allowing for a surname at the other end, different spacing or punctuation, or an alias. Names alone do not prove identity: check the list in step 5 before creating the draft.`))return;
 for(const r of rows)decisions.set(r.id,{status:'Confirmed',entryId:entries[chosen.get(r.id)].id});
 message(`${rows.length} unique proposal${rows.length===1?'':'s'} confirmed. Check the list in step 5.`);render();
};
$('filter').onchange=()=>{page=0;render();};$('previous').onclick=()=>{page--;render();};$('next').onclick=()=>{page++;render();};
$('clear').onclick=()=>{if(decisions.size&&!confirm(`Clear both files and your ${decisions.size} decision${decisions.size===1?'':'s'}?\n\nThis cannot be undone.`))return;for(const kind of ['ticket','directory']){versions[kind]++;$(kind+'File').value='';$(kind+'Encoding').value='auto';$(kind+'Sheet').replaceChildren();$(kind+'Sheet').disabled=true;$(kind+'Header').value='1';$(kind+'Map').replaceChildren();$(kind+'Info').textContent='No file loaded.';}leaveCustomers('directory');sources={};rawSources={};invalidate();syncSettings('ticket');syncSettings('directory');refreshScope(false);message('All uploaded data and decisions cleared.');};

// ---- Survey scope: status Resolved, Resolved date on the chosen day, ticked Assigned Groups ----
function activeGroups(){
 // Older settings can include other teams or All. Never inherit those recipients.
 return (settings.groups||[]).filter(isEucGroup);
}
/** A column as it was read: numbers for real Excel dates, whose text only shows how the cell is formatted. */
function valuesOf(column){const source=sources.ticket,table=source.table,sheet=$('ticketSheet').value,raw=source.raw?.[sheet],index=source.sheets[sheet][Number($('ticketHeader').value)-1].findIndex(h=>String(h??'').trim()===column);
 return table.rows.map((row,i)=>{const value=raw?raw[table.rowNumbers[i]-1]?.[index]:undefined;return typeof value==='number'?value:row[column];});}
function refreshScope(resetDay){
 const table=sources.ticket?.table;
 if(!table||!$('ticket-status')){scope.prep=null;scope.day='';$('scope').hidden=true;return;}
 const map=mapping('ticket'),otherDates=table.headers.filter(h=>h!==map.resolved&&/\bdate\b/i.test(h));
 scope.prep=prepareScope(table.rows,map,map.resolved?valuesOf(map.resolved):[],settings.dateOrder,otherDates.flatMap(valuesOf));
 if(resetDay||!scope.day)scope.day=scope.prep.latest||'';
 $('scope').hidden=false;$('scopeDay').value=scope.day;$('dateOrder').value=settings.dateOrder;
 $('dateOrderRow').hidden=!(scope.prep.ready&&['ambiguous','conflict'].includes(scope.prep.detected)); // dates that prove their order leave nothing to choose (B26)
 const groups=activeGroups(),legend='<legend>EUC assigned groups</legend>';
 const counts=groupCounts(scope.prep,scope.day).filter(g=>isEucGroup(g.name));
 const missing=groups.filter(name=>!counts.some(g=>g.name===name));
 $('scopeGroups').innerHTML=legend;
 if(scope.prep.ready&&scope.prep.hasGroups){
  $('scopeGroups').innerHTML+=counts.length
   ? counts.map(g=>`<label><input type="checkbox" data-group="${escape(g.name)}" ${groups.includes(g.name)?'checked':''}>${escape(g.name)}<small>${g.count} on this day</small></label>`).join('')
   : '<p class="hint">No Resolved tickets in EUC, NCC_EUC or NCCS_EUC were found in this export.</p>';
  if(missing.length)$('scopeGroups').innerHTML+=`<p class="hint">Saved groups absent from this export: ${escape(missing.join(', '))}</p>`;
 }
 const picked=scope.prep.ready?scopedIndexes(scope.prep,scope.day,groups):[],plural=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
 $('scopeSummary').textContent=scope.prep.ready?`${plural(picked.length,'ticket')} resolved on ${scope.day||'(no day chosen)'}${' in '+(groups.length?groups.map(groupLabel).join(', '):'no group')} will be matched. The export has ${plural(scope.prep.resolvedCount,'Resolved ticket')}${scope.prep.unreadable?`; ${scope.prep.unreadable} without a readable Resolved date (left out)`:''}.`:'';
 $('scopeProblem').textContent=scopeProblem(scope.prep,scope.day,groups);
}
$('scopeDay').addEventListener('change',()=>{scope.day=$('scopeDay').value;invalidate();refreshScope(false);message('Survey day changed. Find matches again; previous decisions were cleared.');});
$('dateOrder').addEventListener('change',()=>{settings.dateOrder=$('dateOrder').value;remember();invalidate();refreshScope(true);message(`Date order changed. Check the survey day, then find matches. ${unsaved}`.trim(),Boolean(unsaved));});
$('scopeGroups').addEventListener('change',event=>{
 const input=event.target,name=input.dataset.group;
 if(!name||!isEucGroup(name))return;
 const set=new Set(activeGroups());
 if(input.checked)set.add(name);else set.delete(name);
 settings.groups=[...set];remember();invalidate();refreshScope(false);
 for(const field of $('scopeGroups').querySelectorAll('input'))if(field.dataset.group===name)field.focus();
 message(`Groups changed. Find matches again. Previous decisions were cleared. ${unsaved}`.trim(),Boolean(unsaved));
});

// ---- Survey draft: one unsent draft, confirmed recipients in BCC; nothing is sent ----
const draftFields={draftTo:'to',draftSubject:'subject',draftLink:'link',draftMessage:'message'};
function fillDraft(){for(const [id,key] of Object.entries(draftFields))$(id).value=settings.draft[key];}
for(const [id,key] of Object.entries(draftFields))$(id).maxLength=LIMITS[key]; // draftProblem says when a text reaches it
for(const [id,key] of Object.entries(draftFields))$(id).addEventListener('input',()=>{settings.draft[key]=$(id).value;forgotten.delete(key);remember();$('draftStatus').textContent='';renderDraftText();});
// The draft text can be edited at any time from the corner button (owner request, 2026-12-14), before or after loading files.
// A placeholder recipient lets draftProblem check only the text, link and To line here.
const textProblem=()=>draftProblem({...settings.draft,recipients:['check@example.com'],customers:directoryEmails()});
// CX-13 (round 3): every address in the loaded customer contact list counts as a customer,
// whatever the day, groups or matches, so a remembered To address cannot reach the next
// survey once the scope changes. That holds for every column and sheet of the file (a second address, another
// department). Addresses not in the file (a team mailbox) stay allowed. Kept per file: gone with the file.
const contactAddresses=new WeakMap();
function directoryEmails(){
 const source=sources.directory;if(!source)return [];
 if(!contactAddresses.has(source))contactAddresses.set(source,[...new Set(Object.values(source.sheets).flat(2).filter(value=>/[@＠]/.test(value)).flatMap(addressesIn))]);
 return contactAddresses.get(source);
}
function dialogNotice(text,error=true){$('draftDialogStatus').textContent=text;$('draftDialogStatus').className=error?'error':'hint';}
function renderDraftText(){
 const problem=textProblem(),badge=$('draftBadge');
 badge.textContent=problem?(problem.includes('survey link')?'Link needed':'Check'):'Ready';badge.className='badge '+(problem?'missing':'ready');
 $('editDraft').title=problem||'Draft text is ready.';
 if($('draftDialog').open)dialogNotice(problem||unsavedNote());
 const row=(label,value,empty,needed)=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value.trim()||empty;if(!value.trim())dd.className=needed?'missing':'muted';return [dt,dd];};
 $('draftSummary').replaceChildren(...row('To',settings.draft.to,'(empty, optional)'),...row('Subject',settings.draft.subject,'Not set',true),...row('Survey link',settings.draft.link,'Not set',usesLink(settings.draft.message)));
}
const fieldFor=(problem)=>/To line/.test(problem)?'draftTo':/subject/.test(problem)?'draftSubject':/^(Add a|The) message/.test(problem)?'draftMessage':'draftLink';
let draftOpener=null;
function openDraft(focusId){
 const dialog=$('draftDialog');draftOpener=document.activeElement;
 if(!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}
 dialogNotice(textProblem()||unsavedNote());$(focusId||'draftSubject').focus();
}
function closeDraft(){const dialog=$('draftDialog');if(typeof dialog.close==='function')dialog.close();else{dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'));}}
$('draftDialog').addEventListener('close',()=>{if(draftOpener?.isConnected)draftOpener.focus();draftOpener=null;});
$('editDraft').onclick=()=>openDraft();$('editDraftInline').onclick=()=>openDraft();
$('draftDone').onclick=closeDraft;$('draftClose').onclick=closeDraft;
function draftData(){const rows=results.filter(r=>decisions.get(r.id)?.status==='Confirmed');return {...settings.draft,rows,recipients:uniqueRecipients(rows.map(r=>entries[decisions.get(r.id).entryId].email)),customers:directoryEmails()};}
// B23: tickets nobody has decided yet; they are left out of the draft, so every draft step says so.
function undecidedText(){const n=results.filter(r=>!decisions.has(r.id)).length;return n?`${n} ticket${n===1?' is':'s are'} still undecided and not included`:'';}
function renderDraftStatus(){const d=draftData(),repeated=d.rows.length-d.recipients.length;$('draftRecipients').textContent=`${d.recipients.length} recipient${d.recipients.length===1?'':'s'} in BCC from ${d.rows.length} confirmed ticket${d.rows.length===1?'':'s'}${repeated?` (${repeated} repeated address${repeated===1?'':'es'} counted once)`:''}.${undecidedText()?` ${undecidedText()}.`:''}`;}
function draftNotice(text,error=false){$('draftStatus').textContent=text;$('draftStatus').className=error?'error':'';message(text,error);}
function downloadDraft(){
 if(waitForFile())return;
 const d=draftData(),problem=draftProblem(d);if(problem){draftNotice(problem,true);if(d.recipients.length&&d.recipients.length<=MAX_RECIPIENTS)openDraft(fieldFor(problem));return;}
 const groups=activeGroups();
 if(!confirm(['Create an unsent survey draft?','',`Tickets resolved on ${scope.day} · Groups: ${groups.map(groupLabel).join(', ')}`,`Recipients in BCC: ${d.recipients.length} (from ${d.rows.length} confirmed tickets)`,...(undecidedText()?[`Not decided: ${undecidedText()}`]:[]),`To: ${d.to.trim()||'(empty)'}`,`Subject: ${d.subject.trim()}`,'','Customers will not see each other\'s addresses. Nothing is sent: check the draft in Outlook, then send it yourself.'].join('\n')))return;
 const content=renderSurveyEml({...d,bcc:d.recipients});
 const url=URL.createObjectURL(new Blob([content],{type:'message/rfc822'})),a=document.createElement('a');
 a.href=url;a.download=draftFilename(scope.day,'eml');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 draftNotice('Draft .eml downloaded. Open it, check the BCC line and the message, then send it from Outlook.');
}
$('downloadEml').onclick=()=>downloadDraft();
// Gmail (owner, 2026-12-15): open a new, unsent Gmail message in this browser; the user presses Send.
function copyText(text){try{return navigator.clipboard?.writeText(text)??Promise.reject(Error('no clipboard'));}catch(error){return Promise.reject(error);}}
// Gmail (owner, 2026-12-15) and Outlook desktop via mailto (owner, 2026-12-15: the .ps1
// did not work; it was removed on 2026-12-17): both open a new, unsent message; the user
// checks it and presses Send.
const COMPOSE={
 gmail:{build:gmailComposeUrl,app:'Gmail',where:'a new tab',passed:'The recipients, subject and message are passed to Gmail in the link.'},
 outlook:{build:mailtoComposeUrl,app:'your email app',where:'your email app (Classic Outlook if it is your default)',passed:'Your email app (Classic Outlook if it is your default) opens a new message.'},
};
// A key that is held down repeats. It must not answer a question that has just opened under it.
addEventListener('keydown',event=>{if(event.repeat&&(event.key==='Enter'||event.key===' ')&&event.target.closest?.('button'))event.preventDefault();},true);
// The summary is an in-page dialog, not confirm(): the click on its Open button is a fresh
// user action, so the browser always lets it open the Gmail tab or the mail app. After a
// native confirm() read for more than a few seconds, browsers may block both.
let pendingCompose=null;
function openCompose(kind){
 if(waitForFile())return;
 const c=COMPOSE[kind],d=draftData(),problem=draftProblem(d);if(problem){draftNotice(problem,true);if(d.recipients.length&&d.recipients.length<=MAX_RECIPIENTS)openDraft(fieldFor(problem));return;}
 const g=c.build({...d,bcc:d.recipients}),name=kind==='gmail'?'Gmail':'Outlook';
 if(g.tooLong){draftNotice(`The message is too long to open in ${name} from a link. Shorten the message, or use the .eml draft instead.`,true);return;}
 $('sendDialogTitle').textContent=kind==='gmail'?'Open a new Gmail message in this browser?':'Open a new message in Outlook?';
 const row=(label,value)=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;return [dt,dd];};
 $('sendSummary').replaceChildren(...row('Resolved on',scope.day),...row('Groups',activeGroups().map(groupLabel).join(', ')),...row('BCC',`${d.recipients.length} recipient${d.recipients.length===1?'':'s'} (from ${d.rows.length} confirmed ticket${d.rows.length===1?'':'s'})`),...(undecidedText()?row('Not decided',undecidedText()):[]),...row('To',d.to.trim()||'(empty)'),...row('Subject',d.subject.trim()));
 $('sendNote').textContent=[g.bccInUrl?c.passed:`The list is too long for one ${name} link: the BCC addresses will be copied so you can paste them into Bcc.`,`Nothing is sent: check the message in ${name}, then press Send yourself.`].join(' ');
 $('sendConfirm').textContent=kind==='gmail'?'Open in Gmail':'Open in Outlook';
 pendingCompose={kind,g,generation};
 const dialog=$('sendDialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 $('sendCancel').focus(); // a second, hasty Enter then opens nothing
}
function closeSend(){const dialog=$('sendDialog');pendingCompose=null;if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
// CX-14: close an open confirmation and void any pending one (safe before the page has finished starting).
function cancelPendingSend(){if($('sendDialog')?.open){closeSend();draftNotice('A new file is loading, so the open Gmail/Outlook confirmation was cancelled. Check the recipients again when it has loaded.',true);}}
function launchCompose(){
 if(!pendingCompose)return;const {kind,g,generation:openedFor}=pendingCompose;closeSend();
 if(waitForFile())return;
 // CX-2: files, mappings or decisions changed while the dialog was open: start again from the review.
 if(openedFor!==generation){draftNotice('The tickets or recipients changed while this was open. Check the confirmed recipients, then open the draft again.',true);return;}
 // Copy before opening: the clipboard needs this page to have focus.
 const copying=g.bccInUrl?null:copyText(bccText(g.recipients,kind));
 if(kind==='gmail'){const tab=window.open(g.url,'_blank');if(!tab){draftNotice('The browser blocked the Gmail tab. Allow pop-ups for this site and try again.',true);return;}try{tab.opener=null;}catch{}}
 else{const a=document.createElement('a');a.href=g.url;a.rel='noopener';document.body.append(a);a.click();a.remove();}
 const opened=kind==='gmail'?'Gmail opened in a new tab':'A new Outlook message should now be open';
 const fallback=kind==='gmail'?'':' If nothing opened, Outlook is not your default email app: use Copy BCC addresses and paste into a new Outlook message, or set Outlook as the default email app in Windows Settings.';
 if(g.bccInUrl){draftNotice(`${opened} with ${g.recipients.length} recipient${g.recipients.length===1?'':'s'} in Bcc. Check the Bcc line, then press Send.${fallback}`);return;}
 copying.then(()=>draftNotice(`${opened}. The ${g.recipients.length} BCC addresses are copied: click Bcc, paste them, check, then press Send.${fallback}`),
  ()=>draftNotice(`${opened}, but the BCC addresses could not be copied. Come back here, press Copy BCC addresses, then paste them into Bcc.${fallback}`,true));
}
// Not the second half of a double-click on the button behind it. The page says so: on a phone two quick taps are often meant.
$('sendConfirm').onclick=event=>{const again=' Press the button once more to open it.';if(event.detail<2)launchCompose();else if(!$('sendNote').textContent.endsWith(again))$('sendNote').textContent+=again;};
$('sendCancel').onclick=$('sendClose').onclick=()=>{closeSend();draftNotice('Nothing was opened.');};
$('sendDialog').addEventListener('close',()=>{if(!$('sendDialog').open)pendingCompose=null;}); // open again: the late event of the question before
$('openGmail').onclick=()=>openCompose('gmail');
$('openOutlook').onclick=()=>openCompose('outlook');
$('copyBcc').onclick=()=>{
 if(waitForFile())return;
 const d=draftData(),n=d.recipients.length;if(!n||n>MAX_RECIPIENTS){draftNotice(draftProblem(d),true);return;}
 copyText(bccText(d.recipients)).then(()=>draftNotice(`${n} BCC address${n===1?'':'es'} copied. Paste them into the Bcc line only, never To or Cc.${undecidedText()?` ${undecidedText()}.`:''}`),()=>draftNotice('Could not copy. Your browser blocked the clipboard.',true));
};
$('forgetSettings').onclick=()=>{const before=JSON.stringify([settings.groups,settings.dateOrder]);forgetSettings(store);kept=false;forgotten.clear();settings=loadSettings(null);savedCopy=structuredClone(settings);otherDraft();fillDraft();renderDraftText();if(JSON.stringify([settings.groups,settings.dateOrder])!==before){invalidate();refreshScope(true);}draftNotice('Saved survey settings forgotten; defaults restored.');if($('draftDialog').open)dialogNotice('Saved survey settings forgotten; defaults restored.',false);};
fillDraft();renderDraftText();
syncSettings('ticket');syncSettings('directory');
