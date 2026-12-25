/** Reads an .xlsx export with the Excel library that this page loads for its own Excel download, so it reads every
 * workbook that the WhatsApp Report and the Survey read. No older .xls files and no protected workbooks.
 */
import {detectColumns,keyify,rowObject} from './report-core.mjs';
const TICKET_HEADINGS=['ticket id','submit date','status','assigned engineer'];
const filled=row=>row.some(v=>String(v??'').trim());
/** Names the sheet in use when another one holds tickets as well or when it is hidden: nobody would notice a wrong one. As sheetNotice in src/lib/import.ts. */
function sheetNote(sheets,used,hidden,known){
  // Two known headings: a list of statuses or engineers beside the tickets has one of them.
  const others=sheets.filter(s=>s!==used&&known(s)>1&&s.rows.length),shown=s=>`“${s.name}” (${s.rows.length.toLocaleString()} ${s.rows.length===1?'row':'rows'})`;
  if(!hidden&&!others.length)return '';
  const also=others.slice(0,3).map(shown).join(', ')+(others.length>3?` and ${others.length-3} more`:'');
  return `This report uses the sheet ${shown(used)}${hidden?', which is hidden in the file':''}.${others.length?` ${also} also ${others.length===1?'has':'have'} ticket columns. To use another sheet, save it as a file of its own and load that.`:''}`;
}
export async function parseXlsx(buffer,XLSX=globalThis.XLSX){
  if(!XLSX)throw new Error('Excel reader unavailable. Reload the page or save as CSV UTF-8.');
  const bytes=new Uint8Array(buffer);let book=null;
  // A protected workbook does not start like an .xlsx (PK). nodim: the rows that are there count, not the size a sheet claims (B06).
  if(bytes[0]===0x50&&bytes[1]===0x4b)try{book=XLSX.read(bytes,{type:'array',cellDates:false,cellText:false,cellHTML:false,cellFormula:false,dense:true,nodim:true});}catch{/* damaged */}
  if(!book)throw new Error('This is not a readable Excel file, or it is protected. Open it in Excel and save an unencrypted Excel Workbook (.xlsx).');
  const sheets=book.SheetNames.map(name=>{
    const [first=[],...data]=XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:true}).filter(filled);
    const headers=first.map(x=>String(x??'').trim());
    return {name,headers,rows:data.map(r=>{const row=rowObject(headers,r.map(v=>typeof v==='string'?v.replace(/\r\n/g,'\n'):v));delete row[''];return row;})};
  });
  // The same rule in all three tools (B18): the sheet with the most ticket headings, then the most rows.
  const known=s=>{const names=s.headers.map(keyify);return TICKET_HEADINGS.filter(heading=>names.includes(heading)).length;};
  const selected=[...sheets].sort((a,b)=>known(b)-known(a)||b.rows.length-a.rows.length)[0];
  // Workbooks from older Macs count days from 1904: 1,462 days later than the usual count.
  if(book.Workbook?.WBProps?.date1904){
    const {created,resolved,modified}=detectColumns(selected.headers);
    for(const row of selected.rows)for(const name of new Set([created,resolved,modified]))if(typeof row[name]==='number')row[name]+=1462;
  }
  return {...selected,sheetNote:sheetNote(sheets,selected,book.Workbook?.Sheets?.[sheets.indexOf(selected)]?.Hidden,known),worksheets:sheets.map(s=>({name:s.name,count:s.rows.length}))};
}
