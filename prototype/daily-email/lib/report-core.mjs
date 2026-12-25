/** Pure ticket processing. No network requests, no browser dependencies. */
// Dates and status: the same names in the same order as columnSynonyms in src/config/defaults.ts, so that both tools use the same column.
const columnNames = {
  id: ['ticket id', 'display id', 'incident id', 'request id'],
  created: ['submit date', 'submitted date', 'created date', 'create date', 'creation date', 'created'],
  resolved: ['resolved date', 'closed date', 'close date', 'closure date'],
  modified: ['last modified date', 'modified date', 'updated date'],
  status: ['status', 'status value', 'ticket status'],
  assigned: ['assigned engineer', 'assigned to', 'assignee'],
  group: ['assigned group', 'support group', 'assignment group'],
  description: ['description', 'summary', 'title'],
  kind: ['incident type', 'ticket type', 'request type'],
  contract: ['contract number', 'contract id+', 'contract id'],
  priority: ['priority', 'incident priority'],
};

export function keyify(value) { return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*[^a-z\d+ ]+\s*/g, ' ').trim(); }
export function detectColumns(headers) {
  const clean = headers.map(x=>keyify(x));
  return Object.fromEntries(Object.entries(columnNames).map(([key, aliases]) => {
    const exact = aliases.map(a => clean.findIndex(x => x === keyify(a))).find(i=>i>=0);
    return [key, exact == null ? '' : headers[exact]];
  }));
}
export const mandatoryColumns = ['id','created','status','resolved'];
/** Headings the report depends on that appear more than once: which column is right is not guessed (B31). */
export function repeatedColumns(headers,mapping) {
  const clean = headers.map(x=>keyify(x));
  return [...mandatoryColumns,'contract','group','modified'].map(key=>mapping[key]).filter(name=>name&&clean.filter(x=>x===keyify(name)).length>1);
}
/** Why this file cannot be reported on, or ''. Asked before it replaces the report on screen (F18). */
export function fileProblem(headers,rows) {
  const mapping=detectColumns(headers),names={id:'Ticket ID',created:'Submit Date',status:'Status',resolved:'Resolved Date'};
  const missing=mandatoryColumns.filter(key=>!mapping[key]).map(key=>names[key]),repeated=repeatedColumns(headers,mapping);
  if(missing.length)return `There is no column for ${missing.join(', ')}. Use the complete BMC export.`;
  if(repeated.length)return `The heading ${repeated.join(', ')} appears more than once. Keep one column with that name, then load the file again.`;
  return rows.length?'':'It has column headings but no tickets.';
}
const SLASH=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/;
/**
 * How text dates such as 10/11/2026 are read in this file; the same rule as the WhatsApp Report
 * (src/lib/normalize.ts). A date that exists in one order only, such as 25/11/2026, proves the order for the whole file.
 * Without proof the day comes first, and unproven gives an example for the notice on screen.
 */
export function dateReading(rows,mapping) {
  let dayFirst=false,monthFirst=false,example='';
  for(const column of [mapping.created,mapping.resolved,mapping.modified].filter(Boolean))for(const row of rows){
    const match=typeof row[column]==='string'&&SLASH.exec(row[column].trim());if(!match)continue;
    const [text,a,b,year]=match,full=+year+(year.length===2?2000:0),byDay=midnightOf(full,+b,+a),byMonth=midnightOf(full,+a,+b);
    if(byDay&&!byMonth)dayFirst=true;else if(byMonth&&!byDay)monthFirst=true;else if(byDay&&!example&&a!==b)example=text;
  }
  return {order:monthFirst&&!dayFirst?'mdy':'dmy',unproven:dayFirst!==monthFirst?'':example};
}
const YEAR_FIRST=/^(\d{4})([\/.-])(\d{1,2})\2(\d{1,2})(?!\d)/;
const MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
/** 5 Dec 2026, 05-Dec-26, Dec 5, 2026 or 2026-Dec-05, also after the name of the day. */
const NAMED=/^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:(\d{4}|\d{1,2})[\s.,\/'-]*([a-z]{3,9})|([a-z]{3,9})\.?[\s.,\/'-]*(\d{1,2})(?!\d))[\s.,\/'-]*(\d{4}|\d{1,2})(?![\d:]|\.\d)/i;
/** 21:15, 21.15, 9:15PM, 9:15:30 p.m., T21:15:30.000+08:00 or 13:15 UTC. What follows it, such as SGT or hrs, does not matter. */
const TIME=/^[\sT,-]*(?<hour>\d{1,2})[:.](?<minute>\d{2})(?!\d)(?:[:.](?<second>\d{2})(?!\d)(?:[.,](?<fraction>\d+))?)?(?:\s*(?<half>[ap])\.?\s?m\b\.?)?\s*(?<zone>Z\b|(?:UTC|GMT)?[+-]\d{1,2}(?::?\d{2})?(?!\d)|(?:UTC|GMT)\b)?/i;
// Text dates follow the same rules as in the WhatsApp Report (src/lib/normalize.ts dayIn and timeIn); the table in
// src/test/reading-rules.test.ts keeps the two in step. Digits count only in the shapes above. The browser is never
// asked: it reads the month first and turns 30 February into 2 March.
/** Local midnight, or null for a day that does not exist. */
function midnightOf(year,month,day){const at=new Date(year,month-1,day);return at.getFullYear()===year&&at.getMonth()===month-1&&at.getDate()===day?at:null;}
/** The day at the start of the text and what follows it. order settles 05/12/2026. */
function dayIn(text,order) {
  const found=(match,year,month,day)=>({year:+year+(year.length===2?2000:0),month,day:+day,rest:text.slice(match[0].length)});
  const yearFirst=YEAR_FIRST.exec(text);if(yearFirst)return found(yearFirst,yearFirst[1],+yearFirst[3],yearFirst[4]);
  const slash=SLASH.exec(text);if(slash){const [,a,b,year]=slash;return +a>12||(+b<=12&&order==='dmy')?found(slash,year,+b,a):found(slash,year,+a,b);}
  const named=NAMED.exec(text);if(!named)return null;
  const [first,name,last]=[named[1]??named[4],named[2]??named[3],named[5]],month=MONTHS.indexOf(name.slice(0,3).toLowerCase())+1;
  return first.length===4?found(named,first,month,last):found(named,last,month,first);
}
/** The time at the start of the text, and how many minutes its time zone is ahead of UTC (null: it names none). */
function timeIn(text) {
  const found=TIME.exec(text)?.groups;if(!found)return null;
  const half=found.half?.toLowerCase(),minute=+found.minute,second=+(found.second??0);let hour=+found.hour;
  if(half==='a'&&hour>12)return null;
  if(half&&hour<=12)hour=hour%12+(half==='p'?12:0);
  if(hour>23||minute>59||second>59)return null;
  const offset=/([+-])(\d{1,2}):?(\d{2})?$/.exec(found.zone??''),ahead=offset?(offset[1]==='-'?-1:1)*(offset[2]*60+ +(offset[3]??0)):0;
  return {clock:[hour,minute,second,Math.floor(`0.${found.fraction??0}`*1000)],ahead:found.zone&&Math.abs(ahead)<=840?ahead:null};
}
function readDateText(text,order) {
  // "Sat Dec 05 21:15:00 SGT 2026", as Java writes a date: the year goes before the time.
  const found=dayIn(text.replace(/^(\D+\d{1,2})\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s+[a-z]{3,4})?)\s+(\d{4})$/i,'$1 $3 $2'),order);if(!found)return null;
  const {year,month,day,rest}=found,midnight=midnightOf(year,month,day),time=midnight&&timeIn(rest);
  if(!time)return midnight; // when only the time cannot be read, the day still counts
  return time.ahead===null?new Date(year,month-1,day,...time.clock):new Date(Date.UTC(year,month-1,day,...time.clock)-time.ahead*60000);
}
/** Milliseconds as they were written: a day number loses a few thousandths of a second, more than that is meant (as in src/lib/clock.ts). */
const asWritten=ms=>{const second=Math.round(ms/1000)*1000;return Math.abs(ms-second)<=5?second:Math.round(ms);};
/** Any kind of cell in local time, or null. order settles a slash date that could be read both ways. */
function momentOf(value,order) {
  if(value instanceof Date)return Number.isNaN(+value)?null:new Date(asWritten(+value));
  if(typeof value==='number') {
    const at=new Date(Date.UTC(1899,11,30)+asWritten(value*86400000));
    return Number.isNaN(+at)?null:new Date(at.getUTCFullYear(),at.getUTCMonth(),at.getUTCDate(),at.getUTCHours(),at.getUTCMinutes(),at.getUTCSeconds(),at.getUTCMilliseconds());
  }
  const text=String(value??'').trim();
  // Five digits are an Excel day number, as a CSV shows a date cell without a format.
  return /^\d{5}(?:\.\d+)?$/.test(text)?momentOf(+text):readDateText(text,order);
}
/** The day as YYYY-MM-DD, or null. Without proof of another order the day comes first (owner's rule). */
export function dateOnly(value,order='dmy') {
  const at=momentOf(value,order);
  return at&&`${at.getFullYear()}-${String(at.getMonth()+1).padStart(2,'0')}-${String(at.getDate()).padStart(2,'0')}`;
}
/** Local time in days, so the newest of two rows with the same Ticket ID can be found (B15); 0 when there is none. */
export function dateTimeSortValue(value,order='dmy') { return (momentOf(value,order)?.getTime()??0)/86400000; }
export function typeOfTicket(id, rawKind) {
  const prefix=/^[A-Za-z]+/.exec(String(id??'').trim())?.[0]?.toUpperCase();
  return ({INC:'Incident',SRV:'Service Request',FSC:'Forward Schedule',EVT:'Event'})[prefix] || String(rawKind??'Other').trim() || 'Other';
}
export function normalizeTickets(rows,mapping) {
  const {order}=dateReading(rows,mapping);
  return rows.map((row,index) => {
    const g=(k)=>row[mapping[k]]??'';
    const status=String(g('status')).trim();
    const id=String(g('id')).trim();
    return {id, created:dateOnly(g('created'),order), resolved:dateOnly(g('resolved'),order), modifiedRank:dateTimeSortValue(g('modified'),order), status, assigned:String(g('assigned')).trim(), group:String(g('group')).trim()||'Unassigned',description:String(g('description')).trim(),kind:typeOfTicket(id,g('kind')), contract:String(g('contract')).trim(), priority:String(g('priority')).trim(),rowIndex:index};
  });
}
export function dedupeTickets(tickets) {
  const byId=new Map();
  for (const ticket of tickets) {
    const id=ticket.id.toUpperCase()||`__empty_${ticket.rowIndex}`;
    const prev=byId.get(id);
    if(!prev||ticket.modifiedRank>prev.modifiedRank||(ticket.modifiedRank===prev.modifiedRank && ticket.rowIndex>prev.rowIndex)) byId.set(id,ticket);
  }
  return [...byId.values()];
}
const completed = new Set(['closed','resolved']);
const terminal=new Set(['closed','resolved','cancelled','canceled']);
const knownStatuses=new Set([...terminal,'new','assigned','created','pending','work in progress','in progress','wip','waiting user reply','awaiting user','pending user','waiting for user','on hold','hold']);
/** B20, F3: true when any row of the file is later than the report date, whatever the scope of the report:
 * then its Outstanding figure is the one of the export, not of that date. */
export function hasLaterActivity(allTickets,reportDate) {
  const [y,m,d]=String(reportDate).split('-').map(Number),nextDay=new Date(y,m-1,d+1).getTime()/86400000;
  return allTickets.some(t=>t.created>reportDate||t.resolved>reportDate||t.modifiedRank>=nextDay);
}
export function generateReport(allTickets,options) {
  const {reportDate, groupFilter='All',contractFilter='All',excludeEvents=true} = options;
  const deduped=dedupeTickets(allTickets);
  let unique=deduped;
  if(groupFilter!=='All') unique=unique.filter(t=>t.group===groupFilter);
  if(contractFilter!=='All') unique=unique.filter(t=>t.contract===contractFilter);
  if(excludeEvents) unique=unique.filter(t=>t.kind!=='Event');
  const created=unique.filter(t=>t.created===reportDate);
  const closed=unique.filter(t=>completed.has(t.status.toLowerCase()) && t.resolved===reportDate);
  const pending=unique.filter(t=>!terminal.has(t.status.toLowerCase()));
  // B19: these tickets cannot be counted on any day, so the page says how many there are.
  const missingDates={resolved:unique.filter(t=>completed.has(t.status.toLowerCase())&&!t.resolved).length,created:unique.filter(t=>!t.created).length};
  const laterActivity=hasLaterActivity(allTickets,reportDate);
  // Unknown statuses retain the existing pending-count behaviour but are now visible.
  const unknownByName=new Map();
  for(const ticket of unique){
    const name=String(ticket.status||'').trim();
    const key=name.toLowerCase();
    if(!knownStatuses.has(key)){
      const current=unknownByName.get(key)||{status:name||'(blank)',count:0};
      current.count++;
      unknownByName.set(key,current);
    }
  }
  const unknownStatuses=[...unknownByName.values()].sort((a,b)=>b.count-a.count||a.status.localeCompare(b.status));
  const groupMap=new Map();
  const getGroup=(g)=>{if(!groupMap.has(g))groupMap.set(g,{group:g,created:0,closed:0,pending:0});return groupMap.get(g)};
  for(const t of created)getGroup(t.group).created++;
  for(const t of closed)getGroup(t.group).closed++;
  for(const t of pending)getGroup(t.group).pending++;
  const pivot=[...groupMap.values()].sort((a,b)=>(b.created+b.closed+b.pending)-(a.created+a.closed+a.pending)||a.group.localeCompare(b.group));
  const typeMap=new Map();
  const typeRow=(k)=>{if(!typeMap.has(k))typeMap.set(k,{group:k,created:0,closed:0,pending:0});return typeMap.get(k)};
  for (const t of created) typeRow(t.kind).created++;
  for (const t of closed) typeRow(t.kind).closed++;
  for (const t of pending) typeRow(t.kind).pending++;
  const byType=[...typeMap.values()].sort((a,b)=>a.group.localeCompare(b.group));
  created.sort((a,b)=>a.group.localeCompare(b.group)||a.id.localeCompare(b.id));
  closed.sort((a,b)=>a.group.localeCompare(b.group)||a.id.localeCompare(b.id));
  return {reportDate,created,closed,pending,pivot,byType,totalUnique:unique.length,counts:{created:created.length,closed:closed.length,pending:pending.length},rawCount:allTickets.length,duplicateCount:allTickets.length-deduped.length,unknownStatuses,laterActivity,missingDates};
}
/** Show out-of-scope/unknown status diagnostics without changing the report totals. */
export function updateReportWarnings(banner, baseWarnings = [], unknownStatuses = []) {
  const notices = [...baseWarnings];
  if(unknownStatuses.length) {
    const labels = unknownStatuses.map(({status,count}) => status + ' (' + count + ')');
    notices.push('Unrecognized BMC status values (currently counted as Outstanding): ' + labels.join(', '));
  }
  const text = notices.join(' · ');
  banner.hidden = notices.length === 0;
  if(banner.textContent !== text) banner.textContent = text; // a screen reader reads it out again whenever it is set
  return notices;
}
/** One row as an object. When a heading appears twice, the first column is read, as in the WhatsApp Report. */
export function rowObject(headers,values) {
  const row={};headers.forEach((name,i)=>{if(!Object.hasOwn(row,name))row[name]=values[i]??'';});return row;
}
export function availableFilterValues(tickets,kind) {
  return [...new Set(tickets.map(t=>t[kind]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
}
export function lastActivityDate(tickets) {return [...tickets.flatMap(t=>[t.created,t.resolved])].filter(Boolean).sort().at(-1)||'';}
/** UTF-8 with or without a marker, UTF-16 with one, otherwise the older Windows encoding. */
export function decodeCsv(buffer) {
  const bytes=new Uint8Array(buffer),marker=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'';
  if(marker)return new TextDecoder(marker).decode(bytes);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return new TextDecoder('windows-1252').decode(bytes);}
}
/** The rows of a CSV text, by the same rules as the WhatsApp Report (src/lib/csv.ts); src/test/reading-rules.test.ts keeps
 * the two in step. A quotation mark is special only at the start of a value (24" monitor is text); one that does not close
 * there means a damaged file (B25). */
function rowsOf(text,delimiter,headingsOnly=false) {
  const out=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c!=='"')field+=c;
      else if(text[i+1]==='"'){field+='"';i++;}
      else if([delimiter,'\r','\n',undefined].includes(text[i+1]))quoted=false;
      else throw new Error('text follows a closing quotation mark in this CSV, so rows could be lost. Export it again, or save it as .xlsx.');
    }
    else if(c==='"'&&field==='')quoted=true;
    else if(c===delimiter){row.push(field);field='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);out.push(row);if(headingsOnly&&row.some(x=>x.trim()))return out;row=[];field='';}
    else field+=c;
  }
  if(quoted)throw new Error('a quotation mark in this CSV never closes, so rows would be lost. Export it again, or save it as .xlsx.');
  row.push(field);if(row.some(x=>x.trim()))out.push(row);
  return out;
}
/** The separator is the mark that divides the headings into the most columns, unless a first line such as "sep=;" names it. */
export function csvRows(source) {
  const text=source.replace(/^\uFEFF/,''),named=/^"?sep=([,;\t])"?[ ]*(?:\r\n|\r|\n|$)/i.exec(text);
  const columns=mark=>{try{return rowsOf(text,mark,true).at(-1)?.length??0;}catch{return 0;}};
  const rows=named?rowsOf(text.slice(named[0].length),named[1]):rowsOf(text,[',',';','\t'].reduce((best,mark)=>columns(mark)>columns(best)?mark:best));
  // An unquoted separator inside a value moves the rest of its row into the wrong columns.
  const headings=rows.find(row=>row.some(x=>x.trim()))?.length??0,long=rows.findIndex(row=>row.slice(headings).some(x=>x.trim()));
  if(long>=0)throw new Error(`row ${long+1} of this CSV has more values than there are headings, so they would be in the wrong columns. Export it again, or save it as .xlsx.`);
  return rows;
}
export function parseCsv(text) {
  const out=csvRows(text).filter(row=>row.some(x=>x.trim()));
  if(!out.length)return {headers:[],rows:[]};
  const headers=out.shift().map(v=>v.trim());
  const rows=out.map(r=>rowObject(headers,r));
  return {headers,rows};
}
