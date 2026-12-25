const TITLES=new Set(['mr','mrs','ms','mdm','dr','encik','puan','cik']);
// Characters that nobody sees (text copied from Windows dialogs, chats and web pages carries them) and the other
// apostrophes must not make two equal names look different: a second person with the same name would stay hidden.
export const exact=value=>String(value??'').replace(/[`\u00B4\u02BC]/gu,"'").normalize('NFKC').replace(/\p{Cf}/gu,'').trim().replace(/\s+/gu,' ').toLowerCase();
// A surname may stand first or last ("Tan Wei Ming", "Wei Ming Tan"): the name with one end word moved to the
// other end. Only to list a person for review or to try both orders of an address, never to prove a match.
const surnameMoved=words=>words.length<2?[]:[[...words.slice(1),words[0]],[words.at(-1),...words.slice(0,-1)]];
export function keys(value){
 const original=exact(value),tokens=original.replace(/\p{P}/gu,' ').split(/\s+/u).filter(Boolean);
 const simple=tokens.map(t=>/^[\p{Script=Latin}\p{M}]+$/u.test(t)?t.normalize('NFD').replace(/\p{M}/gu,'').replace(/[đøłæœß]/gu,c=>({đ:'d',ø:'o',ł:'l',æ:'ae',œ:'oe',ß:'ss'}[c])):t);
 return {untitled:(TITLES.has(simple[0])?simple.slice(1):simple).join(' '),exact:original,tokens:simple,canonical:simple.join(' '),sorted:[...simple].sort().join(' '),compact:simple.join('')};
}
export function normaliseEmail(raw){const value=String(raw||'').trim();const display=/^(?:"[^"<>]*"|[^<>;,]+)\s*<([^<>]+)>$/.exec(value);return (display?display[1]:value).trim();}
export function validEmail(email){
 if(email.length>254||/[\s,;<>]/.test(email))return false;
 const parts=email.split('@');if(parts.length!==2)return false;const [local,domain]=parts;
 return !!local&&local.length<=64&&!local.startsWith('.')&&!local.endsWith('.')&&!local.includes('..')&&/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+$/.test(local)&&domain.includes('.')&&domain.split('.').every(label=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));
}
// Owner, 2026-12-15: a directory can give the name as First / Middle / Last Name columns
// (e.g. an Outlook contacts export) instead of, or as well as, one Name column.
// The full name is "First Middle Last". When a Name column is also mapped, the joined parts become an
// alias, so a BMC requester written either way still matches. Matching stays name-only. A name without its
// middle part (Muhammad Ismail for Muhammad Hafiz Bin Ismail) may be another person, so it is only a
// suggestion, as with one Name column (2026-12-24, to be confirmed by the owner).
const namePart=value=>/[\p{L}\p{N}]/u.test(String(value??''))?String(value).trim():''; // "-" for "no middle name" is not a name
const joinName=(...parts)=>parts.map(namePart).filter(Boolean).join(' ');
export function directoryName(row,map){
 const first=row[map.first],middle=row[map.middle],last=row[map.last];
 const full=joinName(first,middle,last),own=namePart(row[map.name]);
 const name=own||full||String(row[map.name]??'').trim();
 return {name,aliases:full&&exact(full)!==exact(name)?[full]:[]};
}
// The surname's words, when the directory has separate name columns: what is left of the person's name after
// First and Middle Name. Undefined when it isn't known: one Name column, an empty First or Last Name, or a
// company name that spilled into the columns.
function surnameWords(row,map){
 const given=keys(joinName(row[map.first],row[map.middle])).tokens,full=joinName(row[map.first],row[map.middle],row[map.last]);
 const surname=keys(personPart(full)||full).tokens.slice(given.length);
 return given.length&&surname.length?surname:undefined;
}
// The words of a name as people count them: "O'Neil" and "Mei-Ling" are one word each.
const writtenWords=k=>k.exact.split(/(?:\s|(?!['\u2018\u2019\u2010-])\p{P})+/u).filter(word=>/[\p{L}\p{N}]/u.test(word));
// Owner, 2026-12-23: when the surname is not known, a reordered name may count as the same person only if both
// names have two words. With three or more, nobody can tell which word is the surname; "Mei-Ling" is one word.
const orderIsFree=(a,b)=>[a,b].every(k=>writtenWords(k).length===2);
// The other order(s) in which the same person's name may be written. A known surname moves as a whole from the
// end where it stands, so the given and middle names keep their order. Otherwise two words change places, one of
// them without a hyphen or apostrophe (as before).
function otherOrders(k,surname){
 const words=k.tokens;
 if(!surname?.length){const split=words.length===2?1:keys(writtenWords(k)[0]).tokens.length;return split===1||split===words.length-1?[[...words.slice(split),...words.slice(0,split)]]:[];}
 const n=surname.length,front=words.slice(0,n),back=words.slice(-n),isSurname=part=>part.join(' ')===surname.join(' ');
 return [...(isSurname(back)?[[...back,...words.slice(0,-n)]]:[]),...(isSurname(front)?[[...words.slice(n),...front]]:[])];
}
// Owner, 2026-12-15: some contact-list rows have no name, only the email (or the whole list
// is emails). The name is then guessed from the address (john.tan@… → "John Tan"; separators
// . _ - and digits split words, +tags dropped). Guessed names are marked and the evidence
// says so; a clear match is still proposed (owner: select these by default). Addresses often join a given name into one
// word (tan.weiming@), so the name with the surname at the other end is added as an alias: with the
// spacing-blind comparison "Tan Wei Ming" matches, and "Wei Ming Tan" is listed for a check.
export function nameFromEmail(email){
 const local=String(email??'').split('@')[0].replace(/\+.*$/,'');
 return local.split(/[._\-\s]+|\d+/).filter(part=>/\p{L}/u.test(part)).map(part=>part[0].toUpperCase()+part.slice(1).toLowerCase()).join(' ');
}
function guessedName(email){
 const name=nameFromEmail(email),words=name.split(' ').filter(Boolean);
 return {name,aliases:[...new Set(surnameMoved(words).map(t=>t.join(' ')))]};
}
// Owner, 2026-12-15: display names often carry the company after the person, as in
// "Adi Example - Example Productions" or "Adi Example (Example Productions)". The part before
// " - ", " – ", " | " or a trailing "(…)" is added as an alias so the person still matches.
export function personPart(name){
 const value=String(name??'').trim();
 const cut=value.replace(/\s+[-–—|]\s+.*$/u,'').replace(/\s*\([^()]*\)\s*$/u,'').trim();
 return cut&&cut!==value&&/\p{L}/u.test(cut)?cut:'';
}
// A name written next to its address, as in an Outlook To line: Alex Example <alex@example.com>.
function shownName(cell){
 const shown=/^\s*(?:"([^"<>]*)"|([^<>;,]+))\s*<[^<>]+>\s*$/.exec(String(cell??'')),name=namePart(shown?.[1]??shown?.[2]);
 return name&&!name.includes('@')?{name,aliases:[]}:null;
}
/** rowNumbers: the row of the file for each row, for flagOtherHeadings. */
export function directory(rows,map,rowNumbers=[]){
 const entries=[],seen=new Map();let duplicates=0;
 for(const [n,row] of rows.entries()){const parts=directoryName(row,map),given=parts.name?parts:shownName(row[map.email]),guess=!given,named=given||guessedName(normaliseEmail(row[map.email])),person=personPart(named.name);if(person&&!named.aliases.includes(person))named.aliases=[...named.aliases,person];const name=named.name,email=normaliseEmail(row[map.email]),company=row[map.company]||'',department=row[map.department]||'',aliases=[...new Set([...(row[map.alias]||'').split(/[;|]/).map(x=>x.trim()).filter(Boolean),...named.aliases])];
 const surname=surnameWords(row,map),signature=JSON.stringify([exact(name),email.toLowerCase(),exact(company),exact(department),aliases]),twin=seen.get(signature);
 // A repeated row keeps the surname from whichever copy has it. If the copies disagree, no reordering can be checked: [].
 if(twin){if(surname)twin.surname=!twin.surname||twin.surname.join(' ')===surname.join(' ')?surname:[];duplicates++;continue;}
 const entry={id:entries.length,name,email,company,department,aliases,aliasKeys:aliases.map(keys),keys:keys(name),valid:/\p{L}/u.test(name)&&validEmail(email),warnings:[],...(guess?{guessed:true}:{}),...(surname?{surname}:{}),...(rowNumbers[n]?{row:rowNumbers[n]}:{})};
 entries.push(entry);seen.set(signature,entry);}
 const byName=new Map(),byEmail=new Map();for(const e of entries){for(const [map,key] of [[byName,exact(e.name)],[byEmail,e.email.toLowerCase()]]){if(!map.has(key))map.set(key,[]);map.get(key).push(e);}}
 const sharedEmails=new Set([...byEmail].filter(([,records])=>new Set(records.map(e=>exact(e.name))).size>1).map(([email])=>email));
 for(const e of entries){if(!e.valid)e.warnings.push('Missing name or invalid single email address');if(byName.get(exact(e.name)).length>1)e.warnings.push('Multiple directory records share this name');if(sharedEmails.has(e.email.toLowerCase()))e.warnings.push('Email shared by different names');}
 return {entries,duplicates,invalid:entries.filter(e=>!e.valid).length};
}
/**
 * Only one sheet of a contact list is used. A person who stands on another one with another address may have moved, or
 * be somebody else: that needs a check, as two such rows on one sheet do, also when the words are joined or in another
 * order. others: [{sheet, entries}].
 */
export function flagOtherAddresses(entries,others){
 const names=e=>new Set([e.keys,...e.aliasKeys].flatMap(k=>[k.sorted,k.compact,...surnameMoved(k.tokens).map(words=>words.join(''))])),address=e=>e.email.toLowerCase(),listed=new Map();
 for(const {sheet,entries:people} of others)for(const e of people)if(e.valid&&!e.guessed)for(const name of names(e)){if(!listed.has(name))listed.set(name,[]);listed.get(name).push([address(e),sheet]);}
 for(const e of entries){const found=[...names(e)].flatMap(name=>listed.get(name)||[]).find(([other])=>other!==address(e));if(found)e.warnings.push(`Another address for this name on sheet “${found[1]}”`);}
}
/** Below another row of headings (row: its number, or 0) the addresses may come from the wrong column: those people need a check. */
export function flagOtherHeadings(entries,row){
 if(row)for(const e of entries)if(e.row>row)e.warnings.push(`Row ${row} of the contact list has headings too: check the header row`);
}
function oneEdit(a,b){if(a.length===b.length){const differences=[...a].map((c,i)=>c===b[i]?-1:i).filter(i=>i>=0);if(differences.length===2&&differences[1]===differences[0]+1&&a[differences[0]]===b[differences[1]]&&a[differences[1]]===b[differences[0]])return true;}if(Math.abs(a.length-b.length)>1)return false;let i=0,j=0,edits=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}return edits+(i<a.length||j<b.length?1:0)===1;}
// Where the words of a name end, counted in letters. Joining or splitting words keeps the ends of one name among those of
// the other. "Adrian Ang" (6) and "Adriana Ng" (7) have the same letters, but are two people.
const wordEnds=k=>{let letters=0;return k.tokens.slice(0,-1).map(token=>letters+=token.length);};
const onlyJoined=(a,b)=>{const [x,y]=[wordEnds(a),wordEnds(b)];return x.every(end=>y.includes(end))||y.every(end=>x.includes(end));};
// movedJoined: the requester's name with one end word moved, without spaces, worked out once per requester.
function tier(a,b,aliases,movedJoined,{surname,guessed}){
 const isMoved=k=>k.sorted===a.sorted&&(surname?.length>0||orderIsFree(a,k))&&otherOrders(k,surname).some(words=>words.join(' ')===a.canonical);
 const isSpacing=k=>k.compact===a.compact&&onlyJoined(a,k),otherEnds=k=>k.compact===a.compact&&!onlyJoined(a,k),isMovedJoined=k=>movedJoined.includes(k.compact);
 const unsure=surname?.length?'':'; the contact list does not clearly show which word is the surname';
 if(!a.compact||!b.compact)return null; // a name needs a letter or number
 if(a.exact===b.exact)return [1,'Same name after case and whitespace normalisation'];
 if(a.canonical===b.canonical)return [2,'Same name ignoring punctuation or Latin accents'];
 if(isMoved(b))return [3,'Same name with the surname at the other end'];
 // The aliases of a guessed name are its other orders, made by guessedName, so the rule for reordered names applies.
 if(aliases.some(alias=>(alias.canonical===a.canonical||isMoved(alias)||isSpacing(alias))&&(!guessed||orderIsFree(a,alias))))return [4,'Matches an alias supplied in the directory'];
 if(isSpacing(b))return [5,'Same name with different spacing'];
 // B02: listed so the right person is never hidden, but each needs its own Confirm.
 if(a.sorted===b.sorted||aliases.some(k=>k.sorted===a.sorted))return [6,`Same words in a different order: may be another person${unsure}; review required`];
 if(otherEnds(b)||aliases.some(otherEnds))return [6,'Same letters, but the words end in other places: may be another person; review required'];
 if(isMovedJoined(b)||aliases.some(alias=>alias.compact===a.compact||isMovedJoined(alias)))return [6,`Words in a different order and different spacing: may be another person${unsure}; review required`];
 if(a.untitled&&a.untitled===b.untitled)return [6,'Same name without a leading title; review required'];
 const small=a.tokens.length<=b.tokens.length?a.tokens:b.tokens,big=small===a.tokens?b.tokens:a.tokens;
 if(small.length>=2&&small.every(t=>t.length>=2&&big.includes(t)))return [6,'Partial name; additional name parts differ'];
 if(a.tokens.length===b.tokens.length&&a.tokens.length>=2){let initials=0;const fit=a.tokens.every((t,i)=>{const u=b.tokens[i];if(t===u)return true;if((t.length===1||u.length===1)&&t[0]===u[0]){initials++;return true;}return false;});if(fit&&initials&&initials<a.tokens.length)return [7,'Initial matches; confirmation required'];
 const different=a.tokens.map((t,i)=>[t,b.tokens[i]]).filter(([t,u])=>t!==u);if(different.length===1&&different[0].every(t=>t.length>=3)&&oneEdit(...different[0]))return [8,'Possible one-letter spelling difference'];}
 return null;
}
export function evidenceKey(value,kind){const normalized=keys(value).canonical;
 if(kind==='company')return normalized.replace(/(?:\s+(?:pte|ltd|limited|inc|incorporated|co|company|llc))+$/u,'');
 return ({it:'information technology',hr:'human resources'})[normalized]||normalized;
}
export const identityKey=r=>JSON.stringify([exact(r.name),exact(r.company),exact(r.department)]);
export function matchRequester(request,entries){
 const name=keys(request.name),movedJoined=surnameMoved(name.tokens).map(t=>t.join(''));const candidates=[];
 for(const entry of entries){const result=tier(name,entry.keys,entry.aliasKeys||entry.aliases.map(keys),movedJoined,entry);if(!result)continue;const contradictions=['company','department'].filter(k=>exact(request[k])&&exact(entry[k])&&evidenceKey(request[k],k)!==evidenceKey(entry[k],k));candidates.push({entry,tier:result[0],reason:result[1]+(entry.guessed?'; name guessed from the email address':''),contradictions});}
 candidates.sort((a,b)=>a.tier-b.tier||a.entry.name.localeCompare(b.entry.name)||a.entry.id-b.entry.id);
 const strong=candidates.filter(c=>c.tier<=5),best=candidates[0];
 return {candidates,status:!name.compact?'Missing requester':!best?'No match':strong.length>1||candidates.filter(c=>c.tier===best.tier).length>1?'Ambiguous':!best.entry.valid||best.entry.warnings.length||best.contradictions.length?'Review required':best.tier<=5?(candidates.length>1?'Review required':'Unique proposal'):'Suggestion'};
}
export function matchBatch(requests,entries){const cache=new Map();const results=requests.map(r=>{const key=identityKey(r);if(!cache.has(key))cache.set(key,matchRequester(r,entries));return {...r,...cache.get(key)};});const reverse=new Map();for(const r of results)for(const c of r.candidates.filter(c=>c.tier<=5)){if(!reverse.has(c.entry.id))reverse.set(c.entry.id,new Set());reverse.get(c.entry.id).add(JSON.stringify([exact(r.name),exact(r.company),exact(r.department)]));}for(const r of results)if(r.status==='Unique proposal'&&reverse.get(r.candidates[0].entry.id)?.size>1){r.status='Review required';r.reverseWarning='This directory record also matches another requester identity.';}return results;}
// allIds (CX-7): every Ticket ID in the export, so a duplicate ID is flagged even when its other
// copy is outside the chosen day or groups.
export function requestsFromRows(rows,map,rowNumbers=[],allIds=null){
 // No eligibility rules or silent dedupe: every source row is reviewable.
 const requests=rows.map((row,i)=>({id:i,ticket:row[map.ticket]||`Row ${rowNumbers[i]||i+2}`,sourceRow:rowNumbers[i]||i+2,name:row[map.name]||'',company:row[map.company]||'',department:row[map.department]||'',status:row[map.status]||''}));
 const counts=new Map();for(const id of allIds||requests.map(r=>r.ticket))counts.set(exact(id),(counts.get(exact(id))||0)+1);return requests.map(r=>({...r,duplicateTicket:counts.get(exact(r.ticket))>1}));
}
/** A repeated ticket stays reviewable, but its warning names the status of the other rows: the ticket may have been reopened or cancelled since. */
export function noteOtherRows(requests,rows,map,rowNumbers){
 const byId=new Map();rows.forEach((row,i)=>{const id=exact(row[map.ticket]);if(!byId.has(id))byId.set(id,[]);byId.get(id).push([rowNumbers[i],row[map.status]||'no status']);});
 for(const r of requests)r.otherRows=r.duplicateTicket?(byId.get(exact(r.ticket))||[]).filter(([row])=>row!==r.sourceRow).map(([row,status])=>`row ${row}: ${status}`).join(', '):'';
}
