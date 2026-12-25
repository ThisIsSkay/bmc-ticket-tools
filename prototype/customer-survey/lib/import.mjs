import {exact,normaliseEmail,validEmail} from './match.mjs';
export function decodeCsv(buffer,requested='auto'){
 const bytes=new Uint8Array(buffer);let encoding=requested==='auto'?'utf-8':requested;
 if(!['utf-8','utf-16le','utf-16be','windows-1252'].includes(encoding))throw Error('Unsupported encoding.');
 if(bytes[0]===255&&bytes[1]===254)encoding='utf-16le';
 if(bytes[0]===254&&bytes[1]===255)encoding='utf-16be';
 let text;try{text=new TextDecoder(encoding,{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');}catch{throw Error('Could not decode this CSV. Choose Windows-1252 for older Windows Excel exports, or re-export as UTF-8.');}
 if(text.includes('\0')||text.includes('\uFFFD'))throw Error('Unrecognised text encoding. Export as UTF-8 CSV or UTF-16 with a BOM.');
 return text;
}
/** The same rules as in the other two tools: a first line sep=; names the separator, and a quotation mark is special only at the start of a value (24" monitor is text). */
export function csvRows(text){
 const named=/^sep=([,;\t])\r?\n/i.exec(text);if(named)text=text.slice(named[0].length);
 const first=text.split(/\r?\n/).find(line=>line.trim())||'';
 const counts={',':0,';':0,'\t':0};let quote=false;
 for(let i=0;i<first.length;i++){const c=first[i];if(c==='"'){if(quote&&first[i+1]==='"')i++;else quote=!quote;}else if(!quote&&c in counts)counts[c]++;}
 // No comma, semicolon or tab on the first line: a one-column file (e.g. a list of emails, 2026-12-15).
 let delimiter=named?.[1]||Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
 if(!named&&!counts[delimiter])delimiter=null;
 const rows=[];let row=[],field='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
 if(c==='"'&&!field&&!closed)quoted=true;
 else if(c===delimiter){row.push(field);field='';closed=false;}
 else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';closed=false;}
 else {if(closed)throw Error('Unexpected text after a closing CSV quote.');field+=c;}}
 if(quoted)throw Error('Unclosed CSV quote.');row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
/**
 * The rows of every sheet, as text and as raw values (Excel date numbers). nodim: the rows that are
 * there count, not the size a sheet claims to have (B06). Workbooks from older Macs count days from
 * 1904, 1,462 days later than usual (B31).
 */
export function readWorkbook(XLSX,buffer){
 const book=XLSX.read(buffer,{type:'array',cellDates:false,nodim:true}),late=book.Workbook?.WBProps?.date1904?1462:0;
 const rows=raw=>Object.fromEntries(book.SheetNames.map(name=>[name,XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw})]));
 const raw=rows(true);
 if(late)for(const row of Object.values(raw).flat())row.forEach((value,i)=>{if(typeof value==='number')row[i]=value+late;});
 return {sheets:rows(false),raw,hidden:book.SheetNames.filter((_,i)=>book.Workbook?.Sheets?.[i]?.Hidden)};
}
const TICKET_HEADINGS=['ticket id','submit date','status','assigned engineer'];
/** Headings are compared as in the other two tools: capitals, spaces, line breaks and marks such as _ * : do not matter. */
const headingKey=value=>exact(value).replace(/\s*[^a-z\d+ ]+\s*/g,' ').trim();
function ticketSheets(sheets){
 const text=value=>String(value??'').trim();
 return Object.entries(sheets).map(([sheet,rows])=>{
  const filled=rows.filter(row=>row.some(text)),names=(filled[0]||[]).map(headingKey);
  return {sheet,header:rows.indexOf(filled[0])+1,known:TICKET_HEADINGS.filter(name=>names.includes(name)).length,count:filled.length};
 }).filter(found=>found.known).sort((a,b)=>b.known-a.known||b.count-a.count);
}
/**
 * Where the tickets are: {sheet, header} with the 1-based heading row, or null when no sheet has a known
 * heading. The same rule in all three tools (B18): the sheet with the most ticket headings, then the most rows.
 * least: how many of them it needs; a list of statuses or engineers beside the tickets has one.
 */
export function findTickets(sheets,least=1){
 const best=ticketSheets(sheets).find(({known})=>known>=least);return best?{sheet:best.sheet,header:best.header}:null;
}
/** Names the sheet in use when another one holds tickets as well or when it is hidden: nobody would notice a wrong one. As sheetNotice in src/lib/import.ts. */
export function sheetNote(sheets,used,hidden=[]){
 // Two known headings: a list of statuses or engineers beside the tickets has one of them.
 const others=ticketSheets(sheets).filter(({sheet,known,count})=>sheet!==used&&known>1&&count>1),unseen=hidden.includes(used);
 if(!unseen&&!others.length)return '';
 const also=others.slice(0,3).map(({sheet,count})=>`“${sheet}” (${(count-1).toLocaleString('en-US')} ${count===2?'row':'rows'})`).join(', ')+(others.length>3?` and ${others.length-3} more`:'');
 return ` from sheet “${used}”${unseen?', which is hidden in the file':''}.${others.length?` ${also} also ${others.length===1?'has':'have'} ticket columns; choose the sheet in File settings and columns.`:''}`;
}
const cell=value=>String(value??'').trim(),isAddress=value=>validEmail(normaliseEmail(value));
/** Also two addresses, or one with a semicolon as copied from Outlook, but not an address inside a text (cc boss@example.com). */
export const holdsAddress=value=>{const text=String(value??'');return text.includes('@')&&text.split(/[;,]/).some(part=>validEmail(normaliseEmail(part)));};
/** Every heading of the file that belongs to a field, the best name first (fields: {key: [names]}), or ''. */
export function chooseColumns(headers,fields){
 return Object.fromEntries(Object.entries(fields).map(([key,names])=>[key,names.map(name=>headers.find(h=>headingKey(h)===headingKey(name))).find(Boolean)||'']));
}
/**
 * The rows with a heading for the address and an address somewhere below it: [{row, columns}], 1-based, with the column
 * of each name and address heading (-1: none). A person who is notified by "Email", or a line about a contact person
 * (Email, hr@example.com), has no address below that word. until: the last row to look at. used: the column of the
 * addresses in use; a row with an address there is a person.
 */
function contactHeadings(rows,{email,name,first,last},until=rows.length,used=-1){
 const known=new Set(email.map(headingKey)),lowest=[],found=[];
 for(let n=rows.length-1;n>=0;n--){
  const row=rows[n];
  if(n<until&&!holdsAddress(row[used])&&row.some((value,column)=>lowest[column]&&/mail/i.test(value)&&known.has(headingKey(value)))){
   const columns=Object.fromEntries(Object.entries(chooseColumns(row,{email,name,first,last})).map(([key,heading])=>[key,heading?row.indexOf(heading):-1]));
   found.unshift({row:n+1,columns});
  }
  row.forEach((value,column)=>{if(!lowest[column]&&holdsAddress(value))lowest[column]=true;});
 }
 return found;
}
const HEAD_ROWS=30;
/** The heading rows near the top of a sheet that a contact list can start with, as in contactHeadings. */
export const contactStarts=(rows,fields)=>contactHeadings(rows,fields,HEAD_ROWS);
/** The sheets that count for a contact list. One that is hidden in the file counts only when no other has contacts: nobody would notice an old list. */
export function contactSheets(sheets,fields,hidden=[]){
 const all=Object.keys(sheets),seen=all.filter(name=>!hidden.includes(name));
 return seen.some(name=>contactStarts(sheets[name],fields).length)?seen:all;
}
/** The first of the sheets (names) that holds a table, for a file without known headings. */
export function firstTable(sheets,names=Object.keys(sheets)){
 const size=row=>row.filter(cell).length;
 return names.find(name=>sheets[name].filter(size).length>1&&sheets[name].some(row=>size(row)>=2))||names.find(name=>sheets[name].some(size))||names[0];
}
/**
 * Where a contact list starts: {sheet, header} with the 1-based heading row, or null when a person has to choose. In a
 * workbook, cover sheets and title rows are skipped; headings for a name and an address count before a list of
 * addresses only. Otherwise the first table counts, with headings in its first row; there they may have marks, such as
 * Email_Address. Do not guess more here: each attempt read some lists worse (2026-12-25). otherHeadings asks for a check.
 */
export function findContacts(sheets,fields,hidden=[],workbook=true){
 const names=contactSheets(sheets,fields,hidden);
 for(const test of workbook?[has=>has('email')&&(has('name')||has('first')||has('last')),has=>has('email')]:[])for(const sheet of names){
  const rows=sheets[sheet],at=rows.slice(0,HEAD_ROWS).findIndex(row=>{const found=new Set(row.map(exact));return test(key=>(fields[key]||[]).some(name=>found.has(exact(name))));});
  if(at>=0&&at+1<rows.length)return {sheet,header:at+1};
 }
 const sheet=firstTable(sheets,names),rows=sheets[sheet]||[];
 return rows.length>1&&chooseColumns(rows[0],{email:fields.email}).email?{sheet,header:1}:null;
}
/**
 * The number of a row below the heading row in use that has headings in other columns, or 0. The addresses below it may
 * come from the wrong column, for example when a line about somebody above the table (Name, HR desk, Email, ext. 1234)
 * is taken for the headings: a person decides.
 */
export function otherHeadings(rows,header,fields){
 const {email,name,first,last}=fields,heading=rows[header-1]||[],used=chooseColumns(heading,{email,name,first,last});
 return contactHeadings(rows,fields,rows.length,used.email?heading.indexOf(used.email):-1).find(({row,columns})=>row>header&&Object.entries(columns).some(([key,column])=>column>=0&&column!==(used[key]?heading.indexOf(used[key]):-1)))?.row||0;
}
/**
 * A contact list whose first row is already a person gets headings, so that nobody is taken for one: Email where
 * the addresses are, Name when one other column is filled. With more columns a person chooses them. A list
 * with headings (emailNames), also below a title, is returned as it is.
 */
export function withHeadings(rows,emailNames=['Email']){
 const filled=rows.filter(row=>row.some(cell)),known=new Set(emailNames.map(exact));
 if(!filled[0]?.some(isAddress)||filled.slice(0,30).some(row=>row.some(value=>known.has(exact(value)))))return rows;
 if(filled.every(row=>row.filter(cell).length===1))return [['Email'],...filled.map(row=>[cell(row.find(cell))])];
 const used=[],found=[];
 for(const row of filled)row.forEach((value,n)=>{if(cell(value))used[n]=(used[n]||0)+1;if(isAddress(value))found[n]=(found[n]||0)+1;});
 const email=found.reduce((best,count,n)=>count>(found[best]||0)?n:best,0),others=Object.keys(used).filter(n=>Number(n)!==email);
 return [Array.from({length:used.length},(_,n)=>n===email?'Email':others.length===1&&used[n]?'Name':`Column ${n+1}`),...filled];
}
/** Why a file has nothing to offer, or ''. Asked before it replaces the file in use. */
export function unusable(kind,sheets){
 const any=test=>Object.values(sheets).some(test);
 if(kind==='directory')return any(rows=>rows.some(row=>row.some(value=>cell(value).includes('@'))))?'':'No email address was found in this file.';
 return any(rows=>rows.filter(row=>row.filter(cell).length>1).length>1)?'':'No tickets were found in this file: it needs a row of headings and at least one ticket.';
}
/** A column without a heading and without values is only layout, such as an empty column A; it is left out. */
export function tableFromRows(rows,headerIndex=0,minColumns=2){
 const names=(rows[headerIndex]||[]).map(cell);while(names.length&&!names.at(-1))names.pop();
 const body=rows.slice(headerIndex+1),columns=names.map((_,n)=>n).filter(n=>names[n]||body.some(row=>cell(row[n]))),headers=columns.map(n=>names[n]);
 if(headers.length<minColumns||headers.some(x=>!x)||new Set(headers.map(x=>x.toLowerCase())).size!==headers.length)throw Error(minColumns<2?'Choose the header row (for example Email) with unique, nonblank column names.':'Choose a header row with at least two unique, nonblank column names.');
 const rowNumbers=[];const data=rows.slice(headerIndex+1).flatMap((row,i)=>{if(!row.some(x=>String(x??'').trim()))return [];rowNumbers.push(headerIndex+i+2);
 if(row.length>names.length&&row.slice(names.length).some(x=>String(x??'').trim()))throw Error(`Row ${headerIndex+i+2} has more values than the header.`);
 return [Object.fromEntries(headers.map((h,n)=>[h,cell(row[columns[n]])]))];});
 if(data.length>100000)throw Error('Maximum 100,000 rows per file. Narrow the export.');
 return {headers,rows:data,rowNumbers};
}
