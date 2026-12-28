import {contractsFromSetup,contractLabel,missingContracts,generateContractReport} from './lib/contract-scope.mjs';
import {exportGuard,EMPTY_SCOPE_MESSAGE} from './lib/export-guard.mjs';
import {knownPairs} from './lib/known-pairs.mjs';
import {readHeaderLogo,logoDisplaySize,logoWarning,persistCandidate} from './lib/header-logo.mjs';
import {buildWorkbook} from './lib/workbook.mjs';
import {dayNumber} from './lib/ageing.mjs';
import {dateReading, decodeCsv, fileProblem, detectColumns, normalizeTickets, generateReport, availableFilterValues, lastActivityDate, parseCsv, updateReportWarnings} from './lib/report-core.mjs';
import {parseXlsx} from './lib/xlsx-lite.mjs';
import {renderEmail, renderEml, renderPlainText, renderPendingEmail, renderPendingPlainText, buildSubject, mailtoUrl, recipients, wrongAddresses} from './lib/mail.mjs';
import {normalizeSender, normalizeVariant, senderWarning} from './lib/email-themes.mjs';
import {sanitizeSignatureHtml, prepareSignatureHtml, plainToSignatureHtml, imageFileToDataUrl, signatureImageSize} from './lib/signature-html.mjs';
import {createDebouncedSaver, normalizeSettings, mergeSettings, sameValue, settingsProblem} from './lib/settings-persistence.mjs';

import {buildPendingView,pendingCaption,pendingColumns,pendingTicketValues,normalizeReportContent,futureDatedWarning,PENDING_SUBJECT,PENDING_INTRO} from './lib/pending-report.mjs';

const $=id=>document.getElementById(id);
const CONFIG_KEY='bmc-daily-email-report:settings:v1';
const confirmed=knownPairs((()=>{try{return window.localStorage;}catch{return null;}})());
const MONTHLY={monthlySubject:'Monthly pending tickets — {date}',monthlyIntro:'Please find below the monthly pending ticket report as at {date}.'};
const DEFAULTS={...MONTHLY,to:'',cc:'',bcc:'',subject:'Daily BMC Ticket Report – {date}',greeting:'Hi Team,',intro:'Please find below the daily BMC ticket activity report.',client:'classic',reportContent:'daily',showEngineer:false,pendingSubject:PENDING_SUBJECT,pendingIntro:PENDING_INTRO,emailVariant:'A',emailSender:{name:'',title:'',company:'',phone:''},signatureId:'',signatures:[{id:'support',name:'IT Support Team',content:'Best regards,\nIT Support Team'}]};
const state={contracts:null,groups:null,file:null,rows:[],tickets:[],mapping:{},date:'',report:null,pendingView:null,settings:loadSettings(),sourceInfo:'',dataWarnings:[]};
// Read by the unified app for its "Leave this page?" warning (owner, 2026-12-15); true once a file is loaded.
window.bmcHasData=()=>state.rows.length>0;
function loadSettings(){try{return normalizeSettings(JSON.parse(localStorage.getItem(CONFIG_KEY)),DEFAULTS);}catch{return normalizeSettings(null,DEFAULTS)}}
/** What this or another window saved last; null when nothing is stored. */
function readStored(){try{const stored=JSON.parse(localStorage.getItem(CONFIG_KEY));return stored&&typeof stored==='object'?stored:null;}catch{return null;}}
// Two open windows (B24, F1): the settings of a window change only through actions in that window, so a report
// never gets the recipients of another customer. savedCopy is what this window last read or saved: only what
// was changed here since then is written over what is stored now.
let savedCopy=structuredClone(state.settings);
/** Throws when browser storage is full or blocked; the settings in use are then unchanged. saved: what a person saves just now (F2). */
function writeSettings(candidate,{replace=false,saved=[]}={}){
 persist(candidate,savedCopy,saved,replace?null:readStored());
 state.settings=normalizeSettings(candidate,DEFAULTS);savedCopy=structuredClone(state.settings);otherWindowNotice();
}
function persist(candidate,base,saved,stored=readStored()){persistCandidate(localStorage,CONFIG_KEY,stored?mergeSettings(stored,base,candidate,saved):candidate);}
const NOT_SAVED='Cannot save settings: reduce logo size or back up other profiles.';
function storeSettings(saved){try{writeSettings(state.settings,{saved});return true;}catch{toast(NOT_SAVED);return false;}}
// Email settings show what was saved last, also by another window; the report here keeps its own settings until
// Save settings. box is what they show, boxStart what they were filled with (F6).
let box=structuredClone(state.settings),boxStart=structuredClone(box);
const readBox=()=>normalizeSettings(readStored()||structuredClone(state.settings),DEFAULTS);
/** Saves Email settings and then uses these changes here. False, and nothing in use has changed, when that fails (F8). */
function saveBox(candidate,changes={}){
 try{persist(candidate,boxStart,Object.keys(changes));}catch{toast(NOT_SAVED);return false;}
 box=candidate;boxStart=structuredClone(box);Object.assign(state.settings,structuredClone(changes));
 Object.assign(savedCopy,structuredClone({...changes,signatures:state.settings.signatures}));otherWindowNotice();
 if(!sameValue(state.settings,savedCopy))storeSettings(); // a choice on the page that was refused earlier
 return true;
}
/** Another window saved settings that this one does not use: a notice stays until they are the same again (F1). */
function otherWindowNotice(){
 const last=readBox(),differs=key=>!sameValue(last[key],state.settings[key])&&!sameValue(last[key],savedCopy[key]);
 $('otherWindowNotice').hidden=!SHARED.some(differs);state.otherSetup=differs('reportSetup');scopeStatus();
}
/** Another window saved: open Email settings show it, except what is being edited here. */
function otherWindowSaved(){otherWindowNotice();if($('modal').open)showInBox(readBox());}
/** After Cancel they show what this report uses. A signature here that is not stored yet stays a change to be saved. */
function showOwnSettings(){
 if(profileShown()!==profileStart)syncProfile();
 showInBox(mergeSettings(structuredClone(state.settings),box,boxStart));
}
/** Open Email settings show these settings, except what is being edited here. */
function showInBox(next){
 if(profileShown()!==profileStart)syncProfile();
 const editing=()=>JSON.stringify(box.signatures.find(p=>p.id===editingProfileId)),was=editing(),logo=box.headerLogo;
 box=mergeSettings(next,boxStart,box);boxStart=structuredClone(next);
 fillForm();profileOptions(editing()===was);if(box.headerLogo!==logo)updateLogoPanel();
}
const signaturePersistence=createDebouncedSaver(()=>saveBox(box),400);
/** Writes only what changed: a screen reader reads a note out again whenever it is written (F14). */
function text(id,value){const place=$(id),next=String(value??'');if(place.textContent!==next)place.textContent=next;}
function h(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
/** The open settings window covers everything outside it, so messages are shown inside it then (F12). */
function placeToast(){const place=$('modal').open?$('modal'):document.body;if($('toast').parentElement!==place)place.append($('toast'));}
/** A message stays its full time, and as long as it takes to read it (3 words a second): a later one is added below
 *  it, so that a cancelled export is never missed (F11, F19). */
function toast(msg,ms=4000){
 placeToast();const list=$('toast'),line=document.createElement('div');line.textContent=msg;
 for(const same of [...list.children])if(same.textContent===msg)same.remove();
 list.append(line);list.classList.add('show');setTimeout(()=>{line.remove();list.classList.toggle('show',list.childElementCount>0);},Math.max(ms,msg.split(/\s+/).length/3*1000));
}
function fileDownload(contents,name,mime='text/plain;charset=utf-8'){
 const blob=new Blob([contents],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function safeFilename(v){return String(v).replace(/[^a-zA-Z0-9._-]/g,'_')}
function dateDefault(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function makeTable(headers,rows,opts={}){
 const names=headers.map(x=>`<th>${h(x)}</th>`).join('');
 if(!rows.length)return '<div class="empty">No matching tickets.</div>';
 return `<table class="report-table"><thead><tr>${names}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((val,i)=>`<td class="${opts.textCols?.includes(i)?'text wrap':''}">${h(val===undefined||val===null||val===''?'—':val)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function pivotRows(rows){return rows.map(r=>[r.group,r.created,r.closed,r.pending]);}
const FORM={monthlySubjectInput:'monthlySubject',monthlyIntroInput:'monthlyIntro',toInput:'to',ccInput:'cc',bccInput:'bcc',subjectInput:'subject',pendingSubjectInput:'pendingSubject',pendingIntroInput:'pendingIntro',greetingInput:'greeting',introInput:'intro'};
const SENDER={senderName:'name',senderTitle:'title',senderCompany:'company',senderPhone:'phone'};
const SHARED=[...Object.values(FORM),'emailSender','signatures','headerLogo','headerLogoName']; // what Email settings hold
let formStart={};
/** Fills the boxes; one that was edited since they were opened stays as it is (F6). */
function fillForm(){
 const sender=normalizeSender(box.emailSender),values=[...Object.entries(FORM).map(([id,key])=>[id,box[key]||MONTHLY[key]||'']),...Object.entries(SENDER).map(([id,key])=>[id,sender[key]])];
 for(const [id,value] of values)if(!(id in formStart)||$(id).value===formStart[id]){$(id).value=value;formStart[id]=$(id).value;}
 settingsNote();
}
function settingsNote(){
 const own=SHARED.every(key=>sameValue(box[key],state.settings[key]));
 text('settingsStatus',$('otherWindowNotice').hidden?'Signatures and the header logo are saved at once. Everything else is saved with Save settings.':own?'These are this report’s own settings. Press Save settings to keep them.':'Another window saved these settings. Press Save settings to use them here.');
}
const ADDRESS_BOXES=[['toInput','To','to'],['ccInput','Cc','cc'],['bccInput','Bcc','bcc']];
/** The address boxes that hold something else, as [box, name, what is wrong]. */
const wrongBoxes=()=>ADDRESS_BOXES.map(([id,name])=>[id,name,wrongAddresses($(id).value)]).filter(([,,wrong])=>wrong.length);
/** F23: a box that nobody edited here may hold the recipients of another customer, saved by another window. The
 *  question to ask before this report uses them; '' when nothing changes for anybody. */
function recipientQuestion(){
 const people=list=>recipients(list).map(x=>x.toLowerCase()).sort().join(),show=list=>recipients(list).join('; ')||'none';
 const changed=ADDRESS_BOXES.filter(([id,,key])=>$(id).value===formStart[id]&&people($(id).value)!==people(state.settings[key]));
 return changed.length?['Another window saved other recipients.',...changed.map(([id,name,key])=>`${name}: ${show($(id).value)} (this report uses ${show(state.settings[key])} now).`),'','OK saves the settings, and this report then goes to these recipients. Cancel saves nothing and puts this report’s own settings back; what you typed stays.'].join('\n'):'';
}
function saveLocalSettings(){const candidate={...box,monthlySubject:$('monthlySubjectInput').value,monthlyIntro:$('monthlyIntroInput').value,to:$('toInput').value,cc:$('ccInput').value,bcc:$('bccInput').value,subject:$('subjectInput').value,pendingSubject:$('pendingSubjectInput').value.trim()||PENDING_SUBJECT,pendingIntro:$('pendingIntroInput').value.trim()||PENDING_INTRO,greeting:$('greetingInput').value,intro:$('introInput').value,emailSender:normalizeSender({name:$('senderName').value,title:$('senderTitle').value,company:$('senderCompany').value,phone:$('senderPhone').value})};if(!saveBox(candidate,Object.fromEntries(SHARED.map(key=>[key,candidate[key]]))))return;signaturePersistence.cancel();updateSignatureSelector();refreshReport();$('modal').close();toast('Settings saved to this browser.');}
let editingProfileId='';
function profileOptions(keepEditor=false){
 const list=$('profileList');
 list.innerHTML=box.signatures.map(p=>'<option value="'+h(p.id)+'">'+h(p.name)+'</option>').join('');
 if(!box.signatures.length){$('profileName').value='';$('profileEditor').innerHTML='';profileStart=profileShown();return;}
 if(!box.signatures.some(p=>p.id===editingProfileId)){editingProfileId=box.signatures[0].id;keepEditor=false;}
 list.value=editingProfileId;if(!keepEditor)populateEditingProfile();
}
function populateEditingProfile(){
 const profile=box.signatures.find(p=>p.id===editingProfileId);
 $('profileName').value=profile?.name||'';
 $('profileEditor').innerHTML=sanitizeSignatureHtml(profile?.html??plainToSignatureHtml(profile?.content||''));
 profileStart=profileShown();
}
let profileStart='';
const profileShown=()=>JSON.stringify([$('profileName').value,$('profileEditor').innerHTML]);
/** A new, empty signature, open for editing. */
function addProfile(){const profile={id:'sig-'+Math.random().toString(36).slice(2,10),name:'New signature',content:''};box.signatures.push(profile);editingProfileId=profile.id;return profile;}
function syncProfile(){
 // With no signature left, what is typed is a new one: it would be lost otherwise.
 if(!box.signatures.length&&profileShown()!==profileStart)addProfile();
 const profile=box.signatures.find(p=>p.id===editingProfileId),used=state.settings.signatures;
 if(profile){
   profile.name=$('profileName').value.trim()||'Unnamed signature';
   profile.html=sanitizeSignatureHtml($('profileEditor').innerHTML);
   profile.content=$('profileEditor').innerText||'';
   // The report here uses an edit at once; the other signatures stay as it has them (F1).
   state.settings.signatures=used.some(p=>p.id===profile.id)?used.map(p=>p.id===profile.id?{...profile}:p):[...used,{...profile}];
   profileStart=profileShown();profileOptions(true);signaturePersistence.queue();updateSignatureSelector();refreshReport();
 }
}
function editorSelection(){
 const sel=window.getSelection();
 return sel?.rangeCount&&$('profileEditor').contains(sel.anchorNode)?sel.getRangeAt(0).cloneRange():null;
}
function insertSignatureHtml(markup,savedRange){
 const editor=$('profileEditor');editor.focus();const selection=window.getSelection();
 let range=savedRange?.cloneRange();
 if(!range||!editor.contains(range.commonAncestorContainer)){
   range=document.createRange();range.selectNodeContents(editor);range.collapse(false);
 }
 range.deleteContents();
 const fragment=range.createContextualFragment(sanitizeSignatureHtml(markup)),last=fragment.lastChild;
 range.insertNode(fragment);
 if(last){range.setStartAfter(last);range.collapse(true);selection.removeAllRanges();selection.addRange(range);}
 syncProfile();
}
async function addSignatureImages(files,markup='',selectionRange){
 const images=[];for(const file of files)images.push(await imageFileToDataUrl(file));
 let output=markup,replaced=0;
 if(output){
   const doc=new DOMParser().parseFromString(output,'text/html');
   for(const img of doc.querySelectorAll('img')){if(replaced>=images.length)break;img.setAttribute('src',images[replaced++]);}
   output=doc.body.innerHTML;
 }
 output+=images.slice(replaced).map(src=>{const size=signatureImageSize(src);return '<div><img src="'+src+'" alt="Signature logo"'+(size?' width="'+size.width+'" height="'+size.height+'"':'')+' style="max-width:100%;height:auto"></div>';}).join('');
 insertSignatureHtml(output,selectionRange);
 toast('Signature image inserted.');
}
async function handleSignaturePaste(event){
 const board=event.clipboardData;if(!board)return;
 const files=[...board.items].filter(item=>item.kind==='file'&&['image/png','image/jpeg'].includes(item.type)).map(item=>item.getAsFile()).filter(Boolean);
 const html=prepareSignatureHtml(board.getData('text/html')),plain=board.getData('text/plain');
 if(files.length){
   event.preventDefault();const selection=editorSelection();
   try{await addSignatureImages(files,html||plainToSignatureHtml(plain),selection);}
   catch(err){toast(err.message||'Cannot paste image.');}
   return;
 }
 if(html){
   event.preventDefault();const hadImages=/<img\b/i.test(html),clean=sanitizeSignatureHtml(html);
   insertSignatureHtml(clean,editorSelection());
   if(hadImages&&!/<img\b/i.test(clean))toast('Outlook did not provide image bytes. Use Insert PNG/JPEG for the logo.');
 }
}
function updateSignatureSelector(){const choice=$('signatureChoice');const previous=state.settings.signatureId;
 choice.innerHTML='<option value="">No signature / use email client signature</option>'+state.settings.signatures.map(p=>`<option value="${h(p.id)}">${h(p.name)}</option>`).join('');choice.value=state.settings.signatures.some(p=>p.id===previous)?previous:'';state.settings.signatureId=choice.value;}
function updateLogoPanel(message='',error=false){
 const src=box.headerLogo,size=logoDisplaySize(src),image=$('headerLogoThumbnail');
 image.hidden=!size;if(size){image.src=src;image.width=size.width;image.height=size.height;}else image.removeAttribute('src');
 const pixels=signatureImageSize(src);
 text('headerLogoInfo',size?`${box.headerLogoName||'Saved logo'} · ${pixels.width} × ${pixels.height} pixels · ${(src.length/1024).toFixed(1)} KiB encoded`:'No header logo saved.');
 text('headerLogoWarning',logoWarning(src));text('headerLogoStatus',message);$('headerLogoStatus').style.color=error?'var(--danger-ink,#b42318)':'var(--sage-700,#176b3a)';
 let used=0;try{used=(localStorage.getItem(CONFIG_KEY)||'').length*2/1024;}catch{text('settingsStorageUse','Browser storage is unavailable.');return;}
 text('settingsStorageUse',`Approximate saved settings size: ${used.toFixed(0)} KiB. Browser storage limits vary.${used>3072?' Consider exporting a settings backup and reducing image sizes.':''}`);
}
const NOT_REPLACED='Not saved: browser storage is full or unavailable. Previous logo and saved settings were kept.';
function commitSettings(candidate,options){try{writeSettings(candidate,options);return true;}catch{updateLogoPanel(NOT_REPLACED,true);toast(NOT_SAVED);return false;}}
function saveLogo(logo){const done=saveBox({...box,...logo},logo);if(!done)updateLogoPanel(NOT_REPLACED,true);return done;}
function showModal(){signaturePersistence.flush();otherWindowNotice();box=readBox();boxStart=structuredClone(box);formStart={};updateLogoPanel();fillForm();profileOptions();if(!$('modal').open)$('modal').showModal();placeToast();}
// B09: a chosen group that this file does not have stays selected; the report must not turn into All groups.
function fillSelect(id,options,label){const sel=$(id),was=sel.value,values=was==='All'||options.includes(was)?options:[...options,was];sel.innerHTML=`<option value="All">${label}</option>`+values.map(v=>`<option value="${h(v)}">${h(v)}${options.includes(v)?'':' (not in this export)'}</option>`).join('');sel.disabled=values.length===0;sel.value=was;}
function importRows(headers,rows,filename,meta,sheetNote=''){state.file=filename;state.rows=rows;state.mapping=detectColumns(headers);
 const missingOptional=['assigned','group','description','kind','contract'].filter(k=>!state.mapping[k]);
 const warnings=sheetNote?[sheetNote]:[];
 if(missingOptional.length)warnings.push('Optional column(s) not found: '+missingOptional.join(', '));
 const {unproven}=dateReading(rows,state.mapping);
 if(unproven)warnings.push(`Dates such as ${unproven} can be read two ways. This file does not prove which, so the day was read first.`);
 state.dataWarnings=warnings;
 updateReportWarnings($('fileWarning'),state.dataWarnings);
 state.tickets=normalizeTickets(rows,state.mapping);
 fillSelect('groupFilter',availableFilterValues(state.tickets,'group'),'All groups');
 fillContracts();
 fillPendingGroups();applySetup();restoreReferenceDate();
 $('latestBtn').disabled=!state.tickets.length;
 state.date=lastActivityDate(state.tickets)||dateDefault();$('dateInput').value=state.date;
 text('fileLabel',filename);text('sourceMeta',state.sourceInfo=meta||`${rows.length.toLocaleString()} rows loaded`);reportTicketFile(true,`${filename} · ${rows.length.toLocaleString()} rows`);text('importInfo',`Source: ${filename} · ${rows.length.toLocaleString()} rows · ${headers.length} columns · ${state.tickets.length.toLocaleString()} records normalized`);
 refreshReport();
}
// CX-6 (2026-12-15): only the newest file chosen may load; a slower, older read is dropped.
let importSeq=0;
// Fingerprint of the file's contents (CX-15); same rule as the unified app (src/lib/fileSignature.ts).
async function contentSig(file){try{const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));return 'sha256:'+[...hash.slice(0,12)].map(b=>b.toString(16).padStart(2,'0')).join('');}catch{return `${file.size}:${file.lastModified}`;}}
/** B35: until a new file has been read, the report on screen is the earlier one, so it cannot be exported. */
function setReading(name){for(const id of ['copyHtml','openOutlook','downloadHtml','downloadEml','downloadWorkbook'])$(id).disabled=Boolean(name);text('sourceMeta',name?`Reading ${name}…`:state.sourceInfo);}
async function importFile(file){if(!file)return;const seq=++importSeq;setReading(file.name);try{cancelScopeQuestion('A new file is loading, so the export was cancelled. Check the new report, then export again.');const name=file.name;let book;
 if(/\.csv$/i.test(name)){const text=decodeCsv(await file.arrayBuffer());if(seq!==importSeq)return;book=parseCsv(text);book.name='CSV';book.worksheets=[{name:'CSV',count:book.rows.length}];}
 else if(/\.xlsx$/i.test(name)){const buffer=await file.arrayBuffer();if(seq!==importSeq)return;book=parseXlsx(buffer);book=await book;if(seq!==importSeq)return;}
 else throw new Error('Choose an .xlsx or .csv file.');
 const sig=await contentSig(file);if(seq!==importSeq)return;
 const problem=fileProblem(book.headers,book.rows);if(problem)throw new Error(problem); // F18: before anything is replaced
 state.importError='';state.fileSig=sig;
 importRows(book.headers,book.rows,name,`${book.rows.length.toLocaleString()} rows · worksheet: ${book.name}`,book.sheetNote);
 }catch(error){if(seq!==importSeq)return;
  // CX-4 (2026-12-15): a rejected file never silently hands over to the previous one. The last good
  // report stays (as in the Survey) and a warning that stays on screen says which file it uses.
  const reason=(error?.message||'the file is damaged').replace(/([^.!?])$/,'$1.');
  state.importError=`Could not read ${file?.name||'the selected file'}: ${reason}${state.file?` The report below still uses ${state.file}.`:''}`;
  toast('Import failed.');reportTicketFile(false,state.importError,file?.name);
  if(state.file)refreshReport();else{$('result').hidden=true;updateReportWarnings($('fileWarning'),[state.importError]);}
 }finally{if(seq===importSeq)setReading('');}}
// Unified app shared upload (owner, 2026-12-15): the shell loads one BMC export into every tab
// and shows each tab's result. On the standalone page there is no parent, so nothing is sent.
function reportTicketFile(ok,detail,name=state.file){if(window.parent===window)return;try{window.parent.postMessage({type:'bmc-ticket-file',name:name||'',sig:ok?state.fileSig||'':'',rows:state.rows.length,ok,detail},location.origin);}catch{}}
// A File from the parent window is copied into this page first (its ArrayBuffer would belong to the parent).
window.bmcLoadTicketFile=(file)=>importFile(new File([file],file.name,{type:file.type,lastModified:file.lastModified}));
if(window.parent!==window){try{window.parent.postMessage({type:'bmc-ready'},location.origin);}catch{}}
function fillContracts(){
 const available=[...new Set(state.tickets.map(ticket=>ticket.contract))];
 const values=[...new Set([...available,...(state.contracts||[])])].sort((a,b)=>a.localeCompare(b));
 $('contractChoices').innerHTML=values.map(value=>`<label><input type="checkbox" value="${h(value)}"${state.contracts?.includes(value)?' checked':''}> ${h(value||'(blank)')}</label>`).join('');
 updateContractSelection();
}
function updateContractSelection(){
 $('allContracts').checked=state.contracts===null;
 text('contractSelection',state.contracts===null?'All contracts':state.contracts.length===1?contractLabel(state.contracts):`${state.contracts.length} contracts selected`);
}
function contractScopeError(){
 if(Array.isArray(state.contracts)&&state.contracts.length===0)return EMPTY_SCOPE_MESSAGE;
 const missing=missingContracts(state.tickets,state.contracts);
 return missing.length?'Selected contracts are missing from this export: '+contractLabel(missing)+'. Review the contracts before exporting.':'';
}
function filters(){return {reportDate:$('dateInput').value||state.date,groupFilter:$('groupFilter').value,contractFilter:contractLabel(state.contracts),excludeEvents:$('eventFilter').value==='exclude'};}
/** The note is the same for every report, so it leaves to the box above the buttons (updatePendingDashboard) whether the Excel details are in the file. */
function updateClientNotes(){const c=$('clientChoice').value;const outlook=(name,caution='')=>`${name} Outlook: Download .eml, then open the downloaded file. A finished message opens, with the recipients, the subject and the report as in the preview. For outstanding and monthly reports, the box above says whether the Excel details are in it. Check everything, also Bcc, then press Send.${caution} If something is missing, use Open in Outlook + paste report: it opens a new message in your default email app; press Ctrl+V in the message body and, for outstanding and monthly reports, attach the downloaded Excel details yourself.`;const messages={classic:outlook('Classic'),new:outlook('New',' Some versions of New Outlook are reported to lose the text or the attachment.'),gmail:'Gmail: use Copy formatted email to paste into a signed-in compose window. .eml is an archive-compatible output, not a Gmail draft.'};$('openOutlook').hidden=c==='gmail';text('clientNote',messages[c]||'');}
function emailSettings(){return {...state.settings,...(isMonthly()?{pendingIntro:state.settings.monthlyIntro||'Please find below the monthly pending ticket report as at {date}.',reportContent:'monthly'}:{}),signatureId:$('signatureChoice').value,signatures:state.settings.signatures.map(p=>({...p,html:sanitizeSignatureHtml(p.html??plainToSignatureHtml(p.content))}))};}
function updateSenderWarning(){const message=senderWarning({...state.settings,signatureId:$('signatureChoice').value});$('senderWarning').hidden=!message;text('senderWarning',message);}
const isPending=()=>['pending','monthly'].includes(state.settings.reportContent);
const isMonthly=()=>state.settings.reportContent==='monthly';
function fillPendingGroups(){$('allPendingTypes').checked=true;$('allPendingStatuses').checked=true;
 for(const [id,key] of [['pendingTypes','kind'],['pendingStatuses','status']])$(id).innerHTML=[...new Set([...generateReport(state.tickets,{...filters(),groupFilter:'All',contractFilter:'All',excludeEvents:false}).pending.map(ticket=>ticket[key]),...(state.activeSetup?.[key==='kind'?'types':'statuses']||state.settings.reportSetup?.[key==='kind'?'types':'statuses']||[])])].map(value=>`<option selected value="${h(value)}">${h(value||'(blank)')}</option>`).join('');
 for(const id of ['pendingTypes','pendingStatuses'])$(id).size=Math.min(6,Math.max(3,$(id).options.length));
 fillGroups();
}
// B09: state.groups (null = all groups) is the choice; the boxes only show it. A chosen group that this
// export does not have stays chosen and listed, so another filter or file cannot drop it silently.
function fillGroups(){
 const available=availableFilterValues(state.tickets,'group'),values=[...new Set([...available,...(state.groups||[])])].sort((a,b)=>a.localeCompare(b));
 $('allPendingGroups').checked=state.groups===null;
 $('pendingGroups').innerHTML=values.map(group=>`<label><input type="checkbox" value="${h(group)}"${state.groups===null?' checked disabled':state.groups.includes(group)?' checked':''}> ${h(group)}${available.includes(group)?'':' (not in this export)'}</label>`).join('');
}
function selectedPendingGroups(){return state.groups===null?null:[...state.groups];}
function missingGroups(){if(!state.tickets.length||state.groups===null)return [];const available=availableFilterValues(state.tickets,'group');return state.groups.filter(group=>!available.includes(group));}
function syncReportControls(){scopeStatus();
 $('reportContent').value=state.settings.reportContent;$('asAt').parentElement.firstChild.textContent=isMonthly()?'Reporting / export date':'Age reference date (calendar days since submission)';
 $('showEngineer').checked=state.settings.showEngineer;$('summaryOnly').checked=state.settings.summaryOnly===true;$('pendingOrder').value=state.settings.pendingOrder==='oldest'?'oldest':'newest';$('pendingGroupBy').checked=state.settings.pendingGroupBy===true;
 for(const id of ['dailyDateControl','dailyGroupControl','latestBtn'])$(id).hidden=isPending();
 // Daily email lists (owner, 2026-12-15).
 const sections=state.settings.dailySections||{created:true};$('dailyCreated').checked=sections.created!==false;$('dailyClosed').checked=sections.closed===true;$('dailyPending').checked=sections.pending===true;$('dailyOptions').hidden=isPending();
 $('pendingOptions').hidden=!isPending();$('downloadWorkbook').hidden=!isPending();$('exportScope').hidden=!isPending();
 $('dailySummary').hidden=isPending();$('pendingSummary').hidden=!isPending();
}
/** The box above the export buttons. */
function updateExportScope(){const v=state.pendingView,older=olderDate();if(v)text('exportScope',(state.scopeError?state.scopeError+' ':'')+`To: ${state.settings.to||'(not configured)'} · Contract: ${v.contractFilter} · ${v.total} tickets. ${older?`The report is as at ${older}. `:''}${v.asAt?'The .eml contains the Excel details (up to 5 MB); when you copy or paste the report, attach them yourself.':isMonthly()?'Choose the monthly reporting date.':'Choose an age reference date if the .eml should contain the Excel details.'}`);}
function updatePendingDashboard(){
 const v=state.pendingView,columns=pendingColumns(state.settings.showEngineer);
 $('pendingSummary').querySelector('h2').textContent=isMonthly()?'03 / Monthly pending tickets':'03 / Outstanding tickets';
 text('pendingCaption',(isMonthly()?`Reporting date: ${v.asAt}. Includes older pending tickets in this export. `:'')+pendingCaption(v)+` · Excluded by type: ${v.excludedType}; by status: ${v.excludedStatus}`);const futureWarning=futureDatedWarning(v);text('futureDatedWarning',futureWarning);$('futureDatedWarning').hidden=!futureWarning;text('outstandingTotal',v.total);text('outstandingIncidents',v.incidents);text('outstandingOther',v.other);
 $('weeklyBreakdowns').innerHTML=[['Group by type',v.groupType],['Type by priority',v.typePriority]].map(([title,m])=>`<h3>${title}</h3><div class="table-scroll">${makeTable(['',...m.columns,'Total'],[...m.rows.map(r=>[r.name,...r.counts,r.counts.reduce((a,b)=>a+b,0)]),['TOTAL',...m.columns.map((_,i)=>m.rows.reduce((n,r)=>n+r.counts[i],0)),v.total]])}</div>`).join('')+(v.asAt?`<h3>Age since submitted (days), as at ${h(v.asAt)}</h3>${makeTable(['Age band','Tickets'],v.byAge.map(r=>[r.name,r.count]))}`:'');
 const summary=(rows,label)=>makeTable([label,'Outstanding'],[...rows.map(row=>[row.name,row.count]),['TOTAL',v.total]],{textCols:[0]});
 $('pendingGroupTable').innerHTML=summary(v.byGroup,'Assigned group');
 $('pendingStatusTable').innerHTML=summary(v.byStatus,'Status');
 $('pendingTicketTable').innerHTML=v.total?makeTable(columns.map(c=>c.label),v.tickets.map(ticket=>pendingTicketValues(ticket,state.settings.showEngineer)),{textCols:columns.map((_,i)=>i)}):'<div class="empty">There are no outstanding tickets for this selection.</div>';
 updateExportScope();
 const contract=filters().contractFilter;
 text('customerScopeNote',!state.mapping.contract?'No Contract column was detected. Check that this export contains only the intended customer’s tickets.':state.contracts===null?'All contracts are selected. Check the customer scope before copying or downloading.':`Contract: ${contract}. Check that this selection matches the intended customer.`);
}
function deliverySettings(){if(isMonthly())return {...state.settings,subject:state.settings.monthlySubject||'Monthly pending tickets — {date}'};return isPending()?{...state.settings,subject:state.settings.pendingSubject==='BMC Outstanding Tickets'?PENDING_SUBJECT:state.settings.pendingSubject}:state.settings;}
function deliveryDate(){return isPending()?state.pendingView.asAt||'current snapshot':state.report.reportDate;}
function exportBase(){if(isMonthly())return 'BMC_Monthly_Pending_'+safeFilename(deliveryDate());return isPending()?'BMC_Outstanding_Tickets':`BMC_Daily_Report_${safeFilename(state.report.reportDate)}`;}
/** Downloads keeps older files, so the name says the day of the report (today without one) and, when that is another day, the day of the file. */
function emlName(){const today=dateDefault(),day=isPending()&&state.pendingView.asAt||today;return exportBase()+(isPending()&&!isMonthly()?'_'+day:'')+(day!==today?'_made_'+today:'')+'.eml';}
function makeEmail(){const variant=normalizeVariant($('emailVariant')?.value||state.settings.emailVariant);return isPending()?renderPendingEmail(state.pendingView,emailSettings(),variant):renderEmail(state.report,emailSettings(),filters(),variant);}
function groupScopeError(){const missing=missingGroups();return missing.length?`Assigned groups missing from this export: ${missing.join(', ')}. Untick them, or load an export that has them, before exporting.`:'';}
/** B08: an older reference date stays only because someone chose it, and the page says so: beside the date and above the export buttons. */
function olderDate(){const chosen=$('asAt').value,today=dateDefault();return dayNumber(chosen)!==null&&chosen!==today?`${chosen}, not today (${today})`:'';}
function updateDateNote(){const older=olderDate();$('asAtNote').hidden=!older;text('asAtNoteText',older&&`Using ${older}.`);updateExportScope();}
function fileNotices(){const group=$('groupFilter').value,{resolved=0,created=0}=(!isPending()&&state.report?.missingDates)||{},some=(n,one,many)=>n===1?`1 ${one}`:`${n.toLocaleString()} ${many}`;return [state.importError,...state.dataWarnings,
 resolved?`${some(resolved,'completed ticket has','completed tickets have')} no readable Resolved Date, so ${resolved===1?'it is':'they are'} not in any Closed figure.`:'',
 created?`${some(created,'ticket has','tickets have')} no readable Submit Date, so ${created===1?'it is':'they are'} not in any Created figure.`:'',
 !isPending()&&state.tickets.length&&group!=='All'&&!state.tickets.some(ticket=>ticket.group===group)?`Assigned group ${group} has no tickets in this export. Choose another group, or All groups.`:''].filter(Boolean);}
function refreshReport(){cancelScopeQuestion('The report changed, so the export was cancelled. Check the report, then export again.');state.scopeError=groupScopeError();updateDateNote();syncReportControls();scopeStatus();
 const undated=state.tickets.length>0&&!isPending()&&!$('dateInput').value; // F19: the last report stays
 text('dateNote',undated?`Choose a report date. The report still shows ${state.date}.`:'');$('dateNote').hidden=!undated;
 if(!state.tickets.length){$('result').hidden=true;return;}
 const contractError=contractScopeError();text('contractWarning',contractError);$('contractWarning').hidden=!contractError;
 const options=filters();state.date=options.reportDate;state.report=generateContractReport(state.tickets,isPending()?{...options,groupFilter:'All'}:options,state.contracts);const r=state.report;
 state.pendingView=isPending()?buildPendingView(r,{...options,groups:selectedPendingGroups(),types:typeSelection(),statuses:statusSelection(),asAt:$('asAt').value,order:state.settings.pendingOrder,groupBy:state.settings.pendingGroupBy===true}):null;
 if(isPending()){const scoped=buildPendingView(r,{...options,groups:selectedPendingGroups()});const notices=[];for(const [key,selected] of [['kind',typeSelection()],['status',statusSelection()]])if(selected!==null){const counts=new Map();for(const ticket of scoped.tickets)if(!selected.includes(ticket[key]))counts.set(ticket[key],(counts.get(ticket[key])||0)+1);for(const [value,count] of counts)notices.push(`${value||'(blank)'} (${count})`);}const others=new Map();if(state.groups!==null)for(const ticket of r.pending)if(!state.groups.includes(ticket.group))others.set(ticket.group,(others.get(ticket.group)||0)+1);text('newScopeValues',[notices.length?'Values outside your selected setup: '+notices.join(', '):'',others.size?'Outstanding tickets in groups you have not ticked: '+[...others].map(([group,count])=>`${group} (${count})`).join(', '):''].filter(Boolean).join('. '));state.pendingView.monthly=isMonthly();updatePendingDashboard();}
 const unknown=isPending()?r.unknownStatuses.map(row=>({...row,count:state.pendingView.tickets.filter(ticket=>(ticket.status.trim()||'(blank)').toLowerCase()===row.status.toLowerCase()).length})).filter(row=>row.count):r.unknownStatuses;
 updateReportWarnings($('fileWarning'),fileNotices(),unknown);
 $('result').hidden=false;text('reportCaption',`Report date ${r.reportDate} · Created and resolved activity from one exported snapshot${r.laterActivity?'. Outstanding is counted at the time of the export, not on the report date':''}`);
 text('createdCount',r.counts.created.toLocaleString());text('closedCount',r.counts.closed.toLocaleString());text('pendingCount',r.counts.pending.toLocaleString());text('uniqueCount',r.totalUnique.toLocaleString());
 $('pivotTable').innerHTML=makeTable(['Assigned group','Created','Closed','Outstanding'],[...pivotRows(r.pivot),['TOTAL',r.counts.created,r.counts.closed,r.counts.pending]],{textCols:[0]});
 $('typeTable').innerHTML=makeTable(['Ticket type','Created','Closed','Outstanding'],[...pivotRows(r.byType),['TOTAL',r.counts.created,r.counts.closed,r.counts.pending]],{textCols:[0]});
 $('createdTable').innerHTML=makeTable(['Ticket ID','Type','Summary','Engineer','Group','Status'],r.created.map(t=>[t.id,t.kind,t.description,t.assigned,t.group,t.status]),{textCols:[2]});
 $('closedTable').innerHTML=makeTable(['Ticket ID','Type','Summary','Engineer','Group','Status'],r.closed.map(t=>[t.id,t.kind,t.description,t.assigned,t.group,t.status]),{textCols:[2]});
 const html=makeEmail();$('emailFrame').srcdoc=html;fitPreview();updateSenderWarning();
 text('previewTo',state.settings.to||'(not configured)');text('previewCc',state.settings.cc||'—');text('previewBcc',state.settings.bcc);$('previewBccLine').hidden=!state.settings.bcc?.trim();text('previewSubject',buildSubject(deliverySettings().subject,deliveryDate()));text('previewScope',previewScopeText());updateClientNotes();
}
// B01 (2026-12-23): browsers may hold a clipboard write back without an error, for example behind a
// permission question. Without a limit the user would paste whatever was copied before.
const COPY_LIMIT_MS=4000,COPY_WAITING='The browser has not copied the report. If it asks to use the clipboard, choose Allow, then press the button again.';
function withCopyLimit(writing){let timer;return Promise.race([writing,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(COPY_WAITING)),COPY_LIMIT_MS);})]).finally(()=>clearTimeout(timer));}
/** Copies the report on screen. Returns 'formatted' or 'plain'; throws when nothing was copied. */
async function writeReport(){if(!state.report)throw Error('Load a report first.');const html=makeEmail();const plain=isPending()?renderPendingPlainText(state.pendingView,emailSettings()):renderPlainText(state.report,emailSettings(),filters());
 if(navigator.clipboard?.write&&typeof ClipboardItem!=='undefined'){await withCopyLimit(navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]));return 'formatted';}
 if(navigator.clipboard?.writeText){await withCopyLimit(navigator.clipboard.writeText(plain));return 'plain';}
 throw Error('Clipboard unavailable. Download HTML instead.');}
async function copyEmail(){try{if(!await confirmScope())return;toast(await writeReport()==='plain'?'Formatted clipboard unsupported: copied plain text.':'Formatted email copied.');}catch(err){toast(err.message||'Copy failed. Use Download HTML.',12000);}}
async function loadDemo(){const seq=++importSeq;setReading('fictional-tickets.csv');try{const res=await fetch('./samples/fictional-tickets.csv');if(seq!==importSeq)return;if(!res.ok)throw Error('Demo file unavailable');const text=await res.text();if(seq!==importSeq)return; // CX-17: a newer file chosen meanwhile wins
 state.importError='';state.fileSig='';const csv=parseCsv(text);importRows(csv.headers,csv.rows,'fictional-tickets.csv','Fictional sample only · contains no customer data');
 }finally{if(seq===importSeq)setReading('');}}
function typeSelection(){return $('allPendingTypes').checked?null:[...$('pendingTypes').selectedOptions].map(o=>o.value);}
function statusSelection(){return $('allPendingStatuses').checked?null:[...$('pendingStatuses').selectedOptions].map(o=>o.value);}
function scopeStatus(){text('setupStatus',state.otherSetup?'Another window changed the saved setup':state.activeSetup&&JSON.stringify(state.activeSetup)!==JSON.stringify(state.settings.reportSetup?{groups:state.settings.reportSetup.groups,types:state.settings.reportSetup.types,statuses:state.settings.reportSetup.statuses,contracts:contractsFromSetup(state.settings.reportSetup),events:state.settings.reportSetup.events}:undefined)?'Unsaved scope changes':state.settings.reportSetup?'Saved setup':'All types/statuses (default scope)');}
function restoreReferenceDate(){const value=isMonthly()?state.settings.monthlyAsAt:state.settings.asAt;$('asAt').value=dayNumber(value)!==null?value:isMonthly()?dateDefault():'';}
/** F9: Monthly follows the day also while the page stays open. True when the report has just moved on to today. */
function followToday(){
 if(!isMonthly()||dayNumber(state.settings.monthlyAsAt)!==null||$('asAt').value===dateDefault()){updateDateNote();return false;}
 restoreReferenceDate();refreshReport();return true;
}
function readScope(){return {groups:selectedPendingGroups(),types:typeSelection(),statuses:statusSelection(),contracts:state.contracts===null?null:[...state.contracts],events:$('eventFilter').value};}
function captureActiveSetup(){state.activeSetup=readScope();scopeStatus();}
function applySetup(){
 const setup=state.activeSetup||state.settings.reportSetup;state.contracts=contractsFromSetup(setup);state.groups=Array.isArray(setup?.groups)?setup.groups.filter(group=>typeof group==='string'):null;fillContracts();fillGroups();scopeStatus();$('eventFilter').value=setup?.events==='include'?'include':'exclude';if(!setup)return;
 for(const [id,key] of [['pendingTypes','types'],['pendingStatuses','statuses']]){$(id==='pendingTypes'?'allPendingTypes':'allPendingStatuses').checked=!Array.isArray(setup[key]);if(Array.isArray(setup[key])){for(const value of setup[key])if(![...$(id).options].some(o=>o.value===value))$(id).add(new Option(value,value));for(const option of $(id).options)option.selected=setup[key].includes(option.value);}}
}
function previewScopeText(){
 if(Array.isArray(state.contracts)&&state.contracts.length===0)return 'No contract selected: exports are blocked until you select one.';
 if(state.contracts!==null&&state.mapping.contract)return 'Contract: '+contractLabel(state.contracts);
 return state.mapping.contract?'All contracts: you will be asked to confirm the customer scope when exporting.':'No Contract column: you will be asked to confirm the customer scope when exporting.';
}
// B01 (2026-12-23): the question is asked in the page, never with confirm(). Browsers allow a clipboard
// write only for about 5 seconds after a click; a native question read for longer used that time up,
// so the copy never ran and Ctrl+V pasted the previous report. Pressing OK here is a fresh click.
let answerScope=null,askedAbout='';
/** about: what is not done without an OK. */
function askScope(question,about='exported'){
 const dialog=$('scopeDialog'),[title,...lines]=question.split('\n');askedAbout=about;
 text('scopeTitle',title);text('scopeText',lines.join('\n').trim());
 return new Promise(resolve=>{answerScope=answer=>{answerScope=null;dialog.close();resolve(answer);};dialog.showModal();$('scopeCancel').focus();}); // F10: a hurried second Enter exports nothing
}
/** Only an export depends on the report: the question about recipients (F23) stays open when it changes. */
function cancelScopeQuestion(reason){if(answerScope&&askedAbout==='exported'){answerScope(false);toast(reason,12000);}}
/** Resolves to true when the export may run: never a report that was not on screen (F9). */
async function confirmScope(){return !dayPassed()&&await scopeConfirmed()&&!dayPassed();}
function dayPassed(){const moved=followToday();if(moved)toast(`The monthly report is now as at ${$('asAt').value}, today’s date. Nothing was exported: check the report, then export again.`,12000);return moved;}
async function scopeConfirmed(){
 // RD-01: one safeguard for every export path and every report mode (lib/export-guard.mjs).
 const mode=isMonthly()?'monthly':isPending()?'pending':'daily';
 const counts=isPending()?(state.pendingView?{total:state.pendingView.total}:null):(state.report?state.report.counts:null);
 const one=Boolean(state.mapping.contract)&&state.contracts!==null,people=ADDRESS_BOXES.flatMap(([,,key])=>recipients(state.settings[key]));
 const guard=exportGuard({newPeople:one?confirmed.strangers(state.contracts,people):[],tickets:state.tickets,contracts:state.contracts,hasContractColumn:Boolean(state.mapping.contract),mode,asAt:$('asAt').value,scopeError:state.scopeError,to:state.settings.to,cc:state.settings.cc,bcc:state.settings.bcc,reportDate:isPending()?($('asAt').value||'current snapshot'):(state.report?.reportDate||''),counts});
 if(guard.block){toast(guard.block);return false;}
 if(!guard.confirm)return true;
 const yes=await askScope(guard.confirm);if(yes&&one)confirmed.confirm(state.contracts,people);return yes;
}
function workbookBytes(){if(dayNumber($('asAt').value)===null)throw Error('Choose an age reference date before exporting Excel.');return buildWorkbook(state.pendingView,state.settings.showEngineer,globalThis.XLSX);}
/** The Excel details for the email file, or why they are not in it: the email itself is complete without them. */
function emlDetails(){if(!isPending())return {};try{return {file:{name:exportBase()+'.xlsx',bytes:workbookBytes()}};}catch(e){return {missing:e.message};}}
function init(){
 state.sourceInfo=$('sourceMeta').textContent;
 // B05: the page shows the saved scope before a file is loaded, so nothing can save an empty page over it.
 fillPendingGroups();applySetup();
 $('contractFilter').addEventListener('change',event=>{
   if(event.target.id==='allContracts'){state.contracts=event.target.checked?null:[];for(const input of $('contractChoices').querySelectorAll('input'))input.checked=false;}
   else state.contracts=[...$('contractChoices').querySelectorAll('input:checked')].map(input=>input.value);
   updateContractSelection();captureActiveSetup();refreshReport();
 });
 for(const [id,all] of [['pendingTypes','allPendingTypes'],['pendingStatuses','allPendingStatuses']]){
 $(id).addEventListener('change',()=>{$(all).checked=false;});
 $(all).addEventListener('change',()=>{if($(all).checked)for(const option of $(id).options)option.selected=true;captureActiveSetup();refreshReport();});}

 // Before captureActiveSetup, which reads state.groups.
 $('allPendingGroups').addEventListener('change',event=>{state.groups=event.target.checked?null:availableFilterValues(state.tickets,'group');fillGroups();});
 $('pendingGroups').addEventListener('change',()=>{state.groups=[...$('pendingGroups').querySelectorAll('input:checked')].map(input=>input.value);});
 for(const id of ['pendingTypes','pendingStatuses','pendingGroups','allPendingGroups','eventFilter'])$(id).addEventListener('change',captureActiveSetup);
 restoreReferenceDate();
 // B08: only the date box itself saves a date.
 for(const id of ['pendingTypes','pendingStatuses'])$(id).addEventListener('change',refreshReport);
 const saveReferenceDate=value=>{state.settings[isMonthly()?'monthlyAsAt':'asAt']=value;storeSettings();refreshReport();};
 $('asAt').addEventListener('change',()=>saveReferenceDate($('asAt').value));
 $('asAtToday').addEventListener('click',()=>{const today=dateDefault();$('asAt').value=today;saveReferenceDate(isMonthly()?'':today);}); // monthly follows today by itself
 $('saveReportSetup').addEventListener('click',()=>{const candidate={...state.settings,reportSetup:readScope()};if(commitSettings(candidate,{saved:['reportSetup']})){state.activeSetup=readScope();text('setupStatus','Setup saved');}});
 $('resetSetup').addEventListener('click',()=>{delete state.settings.reportSetup;delete state.activeSetup;confirmed.forget();const done=storeSettings(['reportSetup']);fillPendingGroups();applySetup();refreshReport();if(done)toast('Saved scope cleared. The report has all contracts, groups, types and statuses, without monitoring (EVT) tickets. The date stays. The page asks again who may get the tickets of a contract.',8000);});
 $('summaryOnly').addEventListener('change',()=>{state.settings.summaryOnly=$('summaryOnly').checked;storeSettings();refreshReport()});
 $('pendingOrder').addEventListener('change',()=>{state.settings.pendingOrder=$('pendingOrder').value;storeSettings();refreshReport()});
 $('pendingGroupBy').addEventListener('change',()=>{state.settings.pendingGroupBy=$('pendingGroupBy').checked;storeSettings();refreshReport()});
 for(const id of ['dailyCreated','dailyClosed','dailyPending'])$(id).addEventListener('change',()=>{state.settings.dailySections={created:$('dailyCreated').checked,closed:$('dailyClosed').checked,pending:$('dailyPending').checked};storeSettings();refreshReport();});
 $('weeklySetup').addEventListener('click',()=>{state.settings.summaryOnly=true;$('allPendingTypes').checked=false;$('allPendingStatuses').checked=false;for(const [id,values] of [['pendingTypes',['Incident','Service Request']],['pendingStatuses',['Assigned','Pending']]]){for(const value of values)if(![...$(id).options].some(o=>o.value===value))$(id).add(new Option(value,value));for(const o of $(id).options)o.selected=values.includes(o.value);}captureActiveSetup();refreshReport();if(!$('asAt').value)toast('Choose an age reference date before exporting the weekly report.');});
 $('downloadWorkbook').addEventListener('click',async()=>{try{if(!await confirmScope())return;fileDownload(workbookBytes(),exportBase()+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}catch(e){toast(e.message)}});
 $('headerLogo').addEventListener('change',async event=>{const input=event.target,file=input.files[0];if(!file)return;input.disabled=true;$('clearHeaderLogo').disabled=true;$('importSettings').disabled=true;updateLogoPanel('Processing image…');try{const logo={headerLogo:await readHeaderLogo(file),headerLogoName:file.name};if(saveLogo(logo)){updateLogoPanel('Logo saved. It appears at the top of every report email.');refreshReport();}}catch(e){updateLogoPanel(e.message,true);}finally{input.value='';input.disabled=false;$('clearHeaderLogo').disabled=false;$('importSettings').disabled=false;}});
 $('clearHeaderLogo').addEventListener('click',()=>{if(saveLogo({headerLogo:'',headerLogoName:''})){updateLogoPanel('Header logo removed.');refreshReport();}});$('dateInput').value=dateDefault();$('clientChoice').value=state.settings.client||'classic';$('emailVariant').value=normalizeVariant(state.settings.emailVariant);syncReportControls();updateSignatureSelector();updateClientNotes();
 const closeSettings=()=>{signaturePersistence.flush();$('modal').close();};
 $('settingsBtn').addEventListener('click',showModal);$('modalClose').addEventListener('click',closeSettings);
 $('modal').addEventListener('close',()=>{signaturePersistence.flush();placeToast();}); // a moment later, and the only word of Escape
 // F3: a click outside closes the window only when it was pressed and released there, not at the end of selecting text.
 let outside=false;const onLayer=e=>e.target===$('modal');
 $('modal').addEventListener('pointerdown',e=>{outside=onLayer(e);});$('modal').addEventListener('pointerup',e=>{outside=outside&&onLayer(e);});
 $('modal').addEventListener('click',e=>{if(onLayer(e)&&outside)closeSettings();});
 window.addEventListener('storage',event=>{if(event.key===CONFIG_KEY)otherWindowSaved();});
 window.addEventListener('pagehide',()=>signaturePersistence.flush());
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')signaturePersistence.flush();else{otherWindowSaved();followToday();}}); // a sleeping tab may have missed both
 const notAddress='Not an email address: ';
 for(const id of ['toInput','ccInput','bccInput'])$(id).addEventListener('input',()=>{if($('settingsStatus').textContent.startsWith(notAddress)&&!wrongBoxes().length)settingsNote();});
 /** answered: the question that was answered with OK; another window may have saved something else meanwhile. */
 const saveForm=async(answered='')=>{const wrong=wrongBoxes();if(wrong.length){text('settingsStatus',notAddress+wrong.map(([,name,[first,...more]])=>`${name} "${first.length>40?first.slice(0,40)+'…':first}"${more.length?` and ${more.length} more`:''}`).join(', ')+'. Correct it, then save.');$(wrong[0][0]).focus();return;}
  const question=recipientQuestion();if(question&&question!==answered){if(await askScope(question,'saved'))saveForm(question);else showOwnSettings();return;}
  if(profileShown()!==profileStart)syncProfile();saveLocalSettings();};
 $('saveSettings').addEventListener('click',()=>saveForm());
 $('profileList').addEventListener('change',e=>{editingProfileId=e.target.value;populateEditingProfile();});
 $('profileName').addEventListener('input',syncProfile);
 $('profileEditor').addEventListener('input',syncProfile);
 $('profileEditor').addEventListener('paste',handleSignaturePaste);
 $('signatureImage').addEventListener('change',async event=>{
   const files=[...(event.target.files||[])];
   if(files.length){try{await addSignatureImages(files,'',editorSelection());}catch(err){toast(err.message||'Cannot insert image.');}}
   event.target.value='';
 });
 for(const [id,cmd] of [['sigBold','bold'],['sigItalic','italic'],['sigUnderline','underline']]){
   $(id).addEventListener('mousedown',event=>event.preventDefault());
   $(id).addEventListener('click',()=>{$('profileEditor').focus();document.execCommand(cmd,false);syncProfile();});
 }
 $('sigLink').addEventListener('mousedown',event=>event.preventDefault());
 $('sigLink').addEventListener('click',()=>{
   const url=prompt('Enter https:// or mailto: link');
   if(url&&/^(https?:\/\/|mailto:)/i.test(url)){$('profileEditor').focus();document.execCommand('createLink',false,url);syncProfile();}
 });
 $('addSignature').addEventListener('click',()=>{addProfile();profileOptions();$('profileName').focus();});
 $('removeSignature').addEventListener('click',()=>{const others=list=>list.filter(s=>s.id!==editingProfileId);if(!saveBox({...box,signatures:others(box.signatures)},{signatures:others(state.settings.signatures)}))return;profileOptions();updateSignatureSelector();refreshReport();});
 $('exportSettings').addEventListener('click',()=>{const scope=state.tickets.length?{reportSetup:readScope()}:{};fileDownload(JSON.stringify({version:1,settings:{...state.settings,...scope}},null,2),'bmc-daily-email-settings.json','application/json');});
 $('importSettings').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{let settings;try{settings=JSON.parse(await f.text()).settings;}catch{}const problem=settingsProblem(settings);if(problem)throw Error(`Settings file not used. ${problem} Nothing was changed.`);const candidate=normalizeSettings({...settings,signatures:settings.signatures.map(p=>({...p,html:sanitizeSignatureHtml(prepareSignatureHtml(p.html??plainToSignatureHtml(p.content)))}))},DEFAULTS);if(!commitSettings(candidate,{replace:true})){e.target.value='';return;}signaturePersistence.cancel();$('emailVariant').value=state.settings.emailVariant;$('clientChoice').value=state.settings.client||'classic';delete state.activeSetup;syncReportControls();restoreReferenceDate();fillPendingGroups();applySetup();showModal();updateSignatureSelector();refreshReport();updateLogoPanel('Settings and header logo saved.');toast('Settings imported.');}catch(ex){text('settingsStatus',ex.message);toast(ex.message,8000);}e.target.value='';});
 $('demoBtn').addEventListener('click',()=>loadDemo().catch(e=>toast(e.message)));
 $('fileInput').addEventListener('change',async e=>{const f=e.target.files?.[0];if(f)await importFile(f);e.target.value='';});
 ['dateInput','groupFilter','eventFilter'].forEach(k=>$(k).addEventListener('change',refreshReport));
 $('latestBtn').addEventListener('click',()=>{const val=lastActivityDate(state.tickets);if(val){$('dateInput').value=val;refreshReport()}});
 $('reportContent').addEventListener('change',event=>{state.settings.reportContent=normalizeReportContent(event.target.value);restoreReferenceDate();storeSettings();refreshReport()});
 $('showEngineer').addEventListener('change',event=>{state.settings.showEngineer=event.target.checked;storeSettings();refreshReport()});
 $('allPendingGroups').addEventListener('change',refreshReport);
 $('pendingGroups').addEventListener('change',refreshReport);
 $('detailsToggle').addEventListener('click',()=>{const was=$('ticketLists').hidden;$('ticketLists').hidden=!was;$('detailsToggle').textContent=was?'Hide ticket lists':'Show ticket lists';});
 $('clientChoice').addEventListener('change',e=>{state.settings.client=e.target.value;storeSettings();updateClientNotes()});
 $('emailVariant').addEventListener('change',e=>{state.settings.emailVariant=normalizeVariant(e.target.value);storeSettings();refreshReport()});
 $('signatureChoice').addEventListener('change',e=>{state.settings.signatureId=e.target.value;storeSettings();refreshReport()});
 $('downloadEml').addEventListener('click',async()=>{if(!state.report||!await confirmScope())return;const {file,missing}=emlDetails(),eml=renderEml(makeEmail(),deliverySettings(),deliveryDate(),file);fileDownload(eml,emlName(),'message/rfc822');
  toast(missing?'EML downloaded without the Excel details. '+missing:`EML downloaded${file?' with the Excel details attached':''}; review before sending.`,missing?12000:4000);});
 $('downloadHtml').addEventListener('click',async()=>{if(!state.report||!await confirmScope())return;fileDownload(makeEmail(),`${exportBase()}.html`,'text/html;charset=utf-8')});
 $('copyHtml').addEventListener('click',copyEmail);
 // detail 2 is the second half of a double-click on the export button, not an answer.
 $('scopeOk').addEventListener('click',event=>{if(event.detail<2)answerScope?.(true);});
 const cancelled=()=>{if(answerScope){answerScope(false);toast(`Cancelled: nothing was ${askedAbout}.`);}};$('scopeCancel').addEventListener('click',cancelled);$('scopeDialog').addEventListener('close',()=>{if(!$('scopeDialog').open)cancelled();}); // Escape; open again: the late event of the question before
 // F10: a key that is held down repeats; only its first press may press a button.
 document.addEventListener('keydown',event=>{if(event.repeat&&['Enter',' '].includes(event.key)&&event.target.closest?.('button'))event.preventDefault();});
 // Outlook desktop without a script (owner, 2026-12-15): copy the formatted report, then open
 // a new message with the recipients and subject; the user pastes the report with Ctrl+V.
 $('openOutlook').addEventListener('click',async()=>{if(!state.report||!await confirmScope())return;
  // B01: copy first, and open Outlook only when the copy has worked, so Ctrl+V can never paste an
  // older report. COPY_LIMIT_MS keeps the launch inside the browser's time limit for this click.
  // The message is for the people who were asked about, also when somebody goes on working during the copy.
  const m=mailtoUrl(deliverySettings(),deliveryDate());let copied;try{copied=await writeReport();}catch(err){toast('Outlook was not opened, because the report could not be copied. '+(err.message||'Use Copy formatted email or Download HTML.'),12000);return;}
  const a=document.createElement('a');a.href=m.url;a.rel='noopener';document.body.append(a);a.click();a.remove();
  if(copied==='plain')toast('Only plain text was copied, because this browser cannot copy the formatted report. For the full format, use Download HTML.',15000);
  else toast((m.recipientsInUrl?'Report copied. A new Outlook message should be open with the recipients and subject: click in the body and press Ctrl+V.':'Report copied. The recipient list is too long for an Outlook link: a new message opens with the subject only; add the recipients from Email settings, then press Ctrl+V in the body.')+(isPending()?' Attach the Excel details (Download Excel details) if needed.':'')+' If nothing opened, Outlook is not your default email app: open a new message yourself and paste.',15000);});
 if(!localStorage.getItem(CONFIG_KEY))setTimeout(showModal,250);
}
init();
// The contracts list behaves like a dropdown: it opens over the page and closes on an outside click or Escape.
document.addEventListener('click',event=>{const menu=$('contractFilter');if(menu.open&&!menu.contains(event.target))menu.open=false;});
document.addEventListener('keydown',event=>{const menu=$('contractFilter');if(event.key==='Escape'&&menu.open){menu.open=false;$('contractSelection').focus();}});
// Phones: show the whole 800px-wide email, scaled down to the preview's width
// (the email HTML itself is unchanged; this only sizes the preview frame).
function fitPreview(){
 const frame=$('emailFrame'),parent=frame.parentElement;
 const css=parent?getComputedStyle(parent):null;
 const box=parent?parent.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight):0;
 // 806px = the 800px email, the frame's two 1px borders and a little room so no inner scrollbar appears.
 if(!matchMedia('(max-width: 760px)').matches||box<=0||box>=806){frame.style.zoom='';frame.style.width='';frame.style.height='';return;}
 const scale=box/806;frame.style.width='806px';frame.style.zoom=String(scale);frame.style.height=Math.round(560/scale)+'px';
}
addEventListener('resize',fitPreview);
// Also when the result section first appears (it is hidden, width 0, when the report is built).
if(typeof ResizeObserver!=='undefined'&&$('emailFrame').parentElement)new ResizeObserver(fitPreview).observe($('emailFrame').parentElement);
