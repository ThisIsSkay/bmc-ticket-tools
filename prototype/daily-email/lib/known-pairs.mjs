/**
 * Who was confirmed for which contract in this browser. The recipients and the report setup are saved separately, also
 * by two windows, so the next visit can put the contract of one customer beside the recipients of another. The page
 * therefore asks before somebody gets the tickets of a contract for the first time (lib/export-guard.mjs). Kept is a
 * code per pair, not the contract or the address. Without storage the page only asks again.
 */
export const PAIRS_KEY='bmc-daily-email-report:confirmed:v1';
const MOST=5000;
/** 53 bits (cyrb53): enough to recognise a pair. */
function codeOf(contract,address){
 let a=0xdeadbeef,b=0x41c6ce57;
 for(const c of JSON.stringify([contract,address.toLowerCase()])){const n=c.codePointAt(0);a=Math.imul(a^n,2654435761);b=Math.imul(b^n,1597334677);}
 a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
 return (4294967296*(2097151&b)+(a>>>0)).toString(36);
}
function readPairs(storage){try{const list=JSON.parse(storage.getItem(PAIRS_KEY));return Array.isArray(list)?list:[];}catch{return [];}}
/** The people who were not confirmed for every one of these contracts. */
export function newRecipients(storage,contracts,people){const known=new Set(readPairs(storage));return people.filter(address=>contracts.some(contract=>!known.has(codeOf(contract,address))));}
export function confirmPairs(storage,contracts,people){
 const pairs=contracts.flatMap(contract=>people.map(address=>codeOf(contract,address)));
 try{storage.setItem(PAIRS_KEY,JSON.stringify([...new Set([...readPairs(storage),...pairs])].slice(-MOST)));}catch{/* asked again next time */}
}
