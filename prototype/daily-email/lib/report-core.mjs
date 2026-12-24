/** Pure ticket processing. No network requests, no browser dependencies. */
const columnNames = {
  id: ['ticket id', 'display id', 'incident id', 'request id'],
  created: ['submit date', 'submitted date', 'created date', 'creation date'],
  resolved: ['resolved date', 'closed date', 'closure date'],
  modified: ['last modified date', 'modified date', 'updated date'],
  status: ['status', 'ticket status'],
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
  return mandatoryColumns.map(key=>mapping[key]).filter(name=>name&&clean.filter(x=>x===keyify(name)).length>1);
}
export function serialDate(ser) {
  if (typeof ser !== 'number' || !Number.isFinite(ser)) return null;
  const millis = Date.UTC(1899,11,30) + ser*86400000;
  const dt = new Date(millis);
  return Number.isFinite(dt.getTime()) ? dt.toISOString().slice(0,10) : null;
}
const SLASH=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/;
/**
 * How text dates such as 10/11/2026 are read in this file; the same rule as the WhatsApp Report
 * (src/lib/normalize.ts). A first or second number above 12 proves the order for the whole file.
 * Without proof the day comes first, and unproven gives an example for the notice on screen.
 */
export function dateReading(rows,mapping) {
  let dayFirst=false,monthFirst=false,example='';
  for(const column of [mapping.created,mapping.resolved,mapping.modified].filter(Boolean))for(const row of rows){
    const match=typeof row[column]==='string'&&SLASH.exec(row[column].trim());if(!match)continue;
    if(+match[1]>12)dayFirst=true;else if(+match[2]>12)monthFirst=true;else if(!example&&match[1]!==match[2])example=match[0];
  }
  return {order:monthFirst&&!dayFirst?'mdy':'dmy',unproven:dayFirst!==monthFirst?'':example};
}
/** order settles a slash date that could be read both ways; without a file to prove it, the month comes first. */
export function dateOnly(value,order='mdy') {
  if (value instanceof Date && !Number.isNaN(+value)) return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
  if (typeof value === 'number') return serialDate(value);
  const s=String(value??'').trim(); if(!s) return null;
  const iso=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const dmy=SLASH.exec(s);
  let y,mo,d;
  if (iso) { y=+iso[1];mo=+iso[2];d=+iso[3]; }
  else if (dmy) {const first=+dmy[1],second=+dmy[2];y=+dmy[3]+(dmy[3].length===2?2000:0);const dayFirst=first>12||(second<=12&&order==='dmy');mo=dayFirst?second:first;d=dayFirst?first:second;}
  else {const parsed = new Date(s);return Number.isNaN(+parsed)?null:`${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}`;}
  const dt = new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCFullYear()!==y || dt.getUTCMonth()!==mo-1 || dt.getUTCDate()!==d)return null;
  return dt.toISOString().slice(0,10);
}
/** Local time in days, for any kind of cell, so the newest of two rows with the same Ticket ID can be found (B15). */
export function dateTimeSortValue(value,order='mdy') {
  if (typeof value === 'number') {
    const at=new Date(Date.UTC(1899,11,30)+Math.round(value*86400000));
    return Number.isNaN(+at)?0:new Date(at.getUTCFullYear(),at.getUTCMonth(),at.getUTCDate(),at.getUTCHours(),at.getUTCMinutes(),at.getUTCSeconds(),at.getUTCMilliseconds()).getTime()/86400000;
  }
  if (value instanceof Date) return value.getTime()/86400000;
  const text=String(value??'').trim(),slash=SLASH.exec(text);
  // A slash date follows this file's order. A date without a time is midnight here; Date.parse alone would read it as UTC.
  const time=slash?text.slice(slash[0].length).replace(/^,/,'').trim():/^\d{4}-\d{1,2}-\d{1,2}$/.test(text)?'':null;
  const parsed=Date.parse(time===null?text:`${dateOnly(text,order)} ${time||'00:00'}`);
  return Number.isNaN(parsed)?0:parsed/86400000;
}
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
  // B20: true when the export has newer activity, so pending is not the figure of the report date.
  const laterActivity=unique.some(t=>t.created>reportDate||t.resolved>reportDate);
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
  banner.hidden = notices.length === 0;
  banner.textContent = notices.join(' · ');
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
