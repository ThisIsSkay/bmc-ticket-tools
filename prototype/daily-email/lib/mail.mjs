/** Client-neutral HTML email and RFC 5322 .eml generation. Never sends anything. */
import {renderThemedEmail,normalizeVariant} from './email-themes.mjs';
export {renderPlainText,renderPendingEmail,renderPendingPlainText} from './email-themes.mjs';
const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tableCell='border:1px solid #d8dfe7;padding:7px 9px;font-size:12px;vertical-align:top;line-height:1.45';
const thCell=`${tableCell};background:#f1f4f8;color:#223248;text-align:left;font-weight:600`;
const tdCell=`${tableCell};color:#273648;`;
const nbsp='—';
function table(headers,rows,blankLabel){
  if(!rows.length) return `<p style="font-size:12px;color:#667085;margin:6px 0 18px">${escapeHtml(blankLabel)}</p>`;
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;max-width:100%;margin:7px 0 20px;background:white;font-family:Arial,sans-serif"><thead><tr>${headers.map(h=>`<th style="${thCell}">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>`<td style="${tdCell}">${escapeHtml(c===null||c===undefined||c===''?nbsp:c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const title=t=>`<h2 style="font:600 14px/1.4 Arial,sans-serif;color:#142c45;margin:22px 0 7px">${escapeHtml(t)}</h2>`;
const safeText=v=>escapeHtml(v).replace(/\r?\n/g,'<br>');
function renderLegacyEmail(report,settings,filters={}) {
  const date=report.reportDate;
  const caption=['Daily ticket activity', filters.groupFilter!=='All'&&filters.groupFilter?`Group: ${filters.groupFilter}`:null,filters.contractFilter!=='All'&&filters.contractFilter?`Contract: ${filters.contractFilter}`:null,filters.excludeEvents?'Monitoring events excluded':null].filter(Boolean).join(' · ');
  const pivotRows=report.pivot.map(row=>[row.group,row.created,row.closed,row.pending]);
  const typeRows=report.byType.map(row=>[row.group,row.created,row.closed,row.pending]);
  const totals=['TOTAL',report.counts.created,report.counts.closed,report.counts.pending];
  const kpi=(label,count)=>`<td style="padding:12px 14px;border:1px solid #d8dfe7;width:33%;background:#f7f9fb"><div style="font-size:11px;color:#637083">${label}</div><div style="font-size:21px;font-weight:700;color:#142c45;margin-top:3px">${count}</div></td>`;
  const profile=settings.signatures?.find(s=>s.id===settings.signatureId);
  const signature=profile?.html || (profile?.content ? safeText(profile.content) : '');
  const intro=settings.intro||'Please find below the daily BMC ticket activity report.';
  const html=`<!doctype html><html><head><meta charset="UTF-8"><title>Daily BMC report ${escapeHtml(date)}</title></head><body style="margin:0;background:#ffffff;color:#273648;font:12px/1.55 Arial,Helvetica,sans-serif"><div style="max-width:1050px;margin:0 auto;padding:22px 16px 36px"><p style="font-size:12px;margin:0 0 16px">${safeText(settings.greeting||'Hi Team,')}</p><p style="font-size:12px;margin:0 0 17px">${safeText(intro)}</p><h1 style="font:600 19px/1.3 Arial,sans-serif;color:#142c45;margin:0 0 4px">BMC Daily Ticket Report — ${escapeHtml(date)}</h1><p style="font-size:11px;color:#718096;margin:0 0 13px">${escapeHtml(caption)}</p><table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin:0 0 20px"><tbody><tr>${kpi('Created on date',report.counts.created)}${kpi('Closed / resolved on date',report.counts.closed)}${kpi('Current outstanding',report.counts.pending)}</tr></tbody></table>${title('Summary by assigned group')}${table(['Assigned group','Created','Closed','Outstanding'],[...pivotRows,totals],'No tickets matched the selected scope.')}${title('Summary by ticket type')}${table(['Ticket type','Created','Closed','Outstanding'],[...typeRows,totals],'No tickets matched the selected scope.')}${title(`Tickets created on ${date} (${report.counts.created})`)}${table(['Ticket ID','Type','Summary','Assignee','Assigned group','Current status'],report.created.map(t=>[t.id,t.kind,t.description,t.assigned,t.group,t.status]),'No tickets were created on the selected date.')}${title(`Tickets closed / resolved on ${date} (${report.counts.closed})`)}${table(['Ticket ID','Type','Summary','Assignee','Assigned group','Current status'],report.closed.map(t=>[t.id,t.kind,t.description,t.assigned,t.group,t.status]),'No tickets were closed on the selected date.')}${signature?`<div style="font-size:12px;color:#273648;margin-top:22px">${signature}</div>`:''}<p style="color:#7c8793;font-size:10px;border-top:1px solid #e6eaef;padding-top:10px;margin-top:24px">Draft report generated from a locally uploaded BMC export. Please verify the figures before sending.</p></div></body></html>`;
  return html;
}
export function renderEmail(report,settings,filters={},variant='legacy') {
  // Only an omitted variant (or the explicit 'legacy') gets the legacy layout; any other value, valid or not, is a themed variant and unknown ones fall back to A.
  return variant===undefined||variant==='legacy'?renderLegacyEmail(report,settings,filters):renderThemedEmail(report,settings,filters,normalizeVariant(variant));
}
const bytesBase64=bytes=>{let data='';for(let i=0;i<bytes.length;i+=8192){data+=String.fromCharCode(...bytes.subarray(i,i+8192))}return btoa(data)};
const utf8Base64=text=>bytesBase64(new TextEncoder().encode(text));
const foldBase64=s=>s.match(/.{1,76}/g)?.join('\r\n')||'';
const addressParts=text=>String(text||'').split(/[;,\n]+/).map(x=>x.trim()).filter(Boolean),isAddress=x=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x);
export function recipients(text){return addressParts(text).filter(isAddress);}
/** What recipients() would leave out. */
export function wrongAddresses(text){return addressParts(text).filter(x=>!isAddress(x));}
const stripNewlines=v=>String(v??'').replace(/[\r\n]+/g,' ').trim();
const rfcHeader = v => /^[\x20-\x7e]*$/.test(stripNewlines(v))?stripNewlines(v):`=?UTF-8?B?${utf8Base64(stripNewlines(v))}?=`;
export function buildSubject(template,date){return String(template||'Daily BMC Ticket Report - {date}').replaceAll('{date}',date)};
/**
 * Outlook desktop without a script (owner, 2026-12-15: the Classic Outlook .ps1 (removed 2026-12-17) did not
 * work on the owner's PC). A mailto: link opens a NEW, unsent message in the default mail
 * app with To, Cc, Bcc and the subject; the report itself is pasted from the clipboard
 * (mailto cannot carry HTML). Addresses joined with ';', which Classic Outlook accepts.
 * Outlook drops very long links: above MAILTO_URL_LIMIT the recipients are left out
 * (`recipientsInUrl` false) and the caller says so.
 */
export const MAILTO_URL_LIMIT=1900;
export function mailtoUrl(settings,reportDate){
 const enc=encodeURIComponent,list=v=>recipients(v).map(enc).join(';');
 const subject='subject='+enc(stripNewlines(buildSubject(settings.subject,reportDate)));
 const cc=list(settings.cc),bcc=list(settings.bcc);
 const full='mailto:'+list(settings.to)+'?'+(cc?'cc='+cc+'&':'')+(bcc?'bcc='+bcc+'&':'')+subject;
 return full.length<=MAILTO_URL_LIMIT?{url:full,recipientsInUrl:true}:{url:'mailto:?'+subject,recipientsInUrl:false};
}
/** The addresses of one header. In a long list each has a line of its own: a mail program may cut a line after 998 characters. */
const addresses=text=>{const list=recipients(text),line=list.join(', ');return line.length>900?list.join(',\r\n '):line;};
/**
 * An email file that opens as an unsent message. file ({name, bytes}) is the workbook of the Excel details; it is attached.
 * Outlook cannot run in the tests: this layout worked there for the owner on 2026-12-28, and test/eml-file.test.mjs keeps it.
 */
export function renderEml(html,settings,reportDate,file){
 const to=addresses(settings.to),cc=addresses(settings.cc),bcc=addresses(settings.bcc);
 const subject=rfcHeader(buildSubject(settings.subject,reportDate));
 // Use CID-referenced multipart images instead of fragile data: URLs in .eml.
 const images=[];
 const htmlWithCids=html.replace(/<img\b[^>]*>/gi,tag=>{
   const match=/src=(['"])data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)\1/i.exec(tag);
   if(!match)return tag;
   const [, ,type,data]=match;
   if(data.length>1800000)return '<span>[Signature image omitted: exceeds export size limit]</span>';
   const prior=images.find(image=>image.data===data&&image.type===type.toLowerCase());
   let cid=prior?.cid;
   if(!cid){
     cid='bmc-signature-'+(images.length+1)+'@local.invalid';
     images.push({cid,type:type.toLowerCase(),data});
   }
   return tag.replace(match[0],'src="cid:'+cid+'"');
 });
 const body=foldBase64(utf8Base64(htmlWithCids));
 const base=['X-Unsent: 1','MIME-Version: 1.0','Date: '+new Date().toUTCString(),'To: '+to,cc&&'Cc: '+cc,bcc&&'Bcc: '+bcc,'Subject: '+subject].filter(Boolean);
 let message=['Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',body];
 if(images.length){
  const boundary='bmc-inline-images-'+Date.now().toString(36);
  message=['Content-Type: multipart/related; boundary="'+boundary+'"','','--'+boundary,...message];
  for(const [index,image] of images.entries())message.push('--'+boundary,
    'Content-Type: image/'+image.type+'; name="signature-'+(index+1)+(image.type==='jpeg'?'.jpg"':'.png"'),
    'Content-Transfer-Encoding: base64','Content-ID: <'+image.cid+'>','Content-Disposition: inline','',foldBase64(image.data));
  message.push('--'+boundary+'--');
 }
 if(file){
  const boundary='bmc-with-details-'+Date.now().toString(36);
  message=['Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,...message,'--'+boundary,
    'Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet; name="'+file.name+'"',
    'Content-Transfer-Encoding: base64','Content-Disposition: attachment; filename="'+file.name+'"','',foldBase64(bytesBase64(new Uint8Array(file.bytes))),'--'+boundary+'--'];
 }
 return [...base,...message,''].join('\r\n');
}

