import {validHeaderLogo} from './header-logo.mjs';
/** Debounce expensive settings serialization while permitting an explicit save/flush. */
import {normalizeVariant,normalizeSender} from './email-themes.mjs';
import {normalizeReportContent,normalizeDailySections,PENDING_SUBJECT,PENDING_INTRO} from './pending-report.mjs';
/**
 * Merge stored or imported settings over the defaults. Unknown email variants
 * fall back to 'A' and sender details are always four trimmed strings, so the
 * UI, storage and renderer can never disagree about them.
 */
export function normalizeSettings(raw,defaults){
 const base=structuredClone(defaults);
 const source=raw&&typeof raw==='object'?raw:base;
 const pending={headerLogo:validHeaderLogo(source.headerLogo)?source.headerLogo:'',headerLogoName:typeof source.headerLogoName==='string'?source.headerLogoName:'',reportContent:normalizeReportContent(source.reportContent),showEngineer:source.showEngineer===true,pendingOrder:source.pendingOrder==='oldest'?'oldest':'newest',dailySections:normalizeDailySections(source.dailySections),pendingGroupBy:source.pendingGroupBy===true,pendingSubject:typeof source.pendingSubject==='string'&&source.pendingSubject.trim()?source.pendingSubject:PENDING_SUBJECT,pendingIntro:typeof source.pendingIntro==='string'&&source.pendingIntro.trim()?source.pendingIntro:PENDING_INTRO};
 if(!raw||typeof raw!=='object')return {...base,...pending,emailVariant:normalizeVariant(base.emailVariant),emailSender:normalizeSender(base.emailSender)};
 return {...base,...raw,...pending,emailVariant:normalizeVariant(raw.emailVariant),emailSender:normalizeSender(raw.emailSender),signatures:Array.isArray(raw.signatures)?raw.signatures:base.signatures};
}
/**
 * B24: two open windows share one saved copy. Returns what to store: the values changed in this
 * window (mine differs from base, what it last read or saved) over whatever is stored now, so an
 * older window cannot bring old recipients back. saved: settings that a person saves just now; they
 * are stored also when this window never saw another value (F2).
 */
export function mergeSettings(stored,base,mine,saved=[]){
 const merged={...stored};
 for(const key of new Set([...Object.keys(base),...Object.keys(mine),...saved])){
  if(!saved.includes(key)&&sameValue(mine[key],base[key]))continue;
  if(mine[key]===undefined)delete merged[key];
  else merged[key]=key==='signatures'?mergeSignatures(Array.isArray(stored[key])?stored[key]:base[key],base[key],mine[key]):mine[key];
 }
 return merged;
}
/** F12: one by one, by id. An edit wins over a removal, whichever window made it. */
function mergeSignatures(stored,base,mine){
 const find=(list,id)=>list.find(p=>p.id===id),changed=mine.filter(p=>!sameValue(p,find(base,p.id)));
 const kept=stored.filter(p=>find(mine,p.id)||!sameValue(p,find(base,p.id)));
 return [...kept.map(p=>find(changed,p.id)||p),...changed.filter(p=>!find(kept,p.id))];
}
export const sameValue=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createDebouncedSaver(persist, delay = 400, clock = { schedule: (fn, ms) => setTimeout(fn, ms), cancel: (id) => clearTimeout(id) }) {
  let pending = null;
  function queue() {
    if (pending !== null) clock.cancel(pending);
    pending = clock.schedule(() => { pending = null; persist(); }, delay);
  }
  function flush() {
    if (pending === null) return;
    clock.cancel(pending);
    pending = null;
    persist();
  }
  function cancel() {
    if (pending !== null) clock.cancel(pending);
    pending = null;
  }
  return { queue, flush, cancel };
}
