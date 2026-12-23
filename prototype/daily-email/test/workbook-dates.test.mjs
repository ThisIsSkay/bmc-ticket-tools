// Audit batch 5 (2026-12-23), B30: Submitted is a date without a hidden time, so it shows the same day everywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const code=`
 import {readFileSync} from 'node:fs';import vm from 'node:vm';
 import {buildWorkbook} from ${JSON.stringify(new URL('../lib/workbook.mjs',import.meta.url).href)};
 const page={Date};vm.runInNewContext(readFileSync(new URL('../vendor/xlsx.mini.min.js',${JSON.stringify(import.meta.url)}),'utf8'),page);const XLSX=page.XLSX;
 const ticket=(id,created)=>({id,created,kind:'Incident',status:'Pending',priority:'Low',group:'EXAMPLE_EUC',description:'Fictional',assigned:'Alex Example'});
 const view={total:2,asAt:'2026-11-10',groups:null,types:null,statuses:null,contractFilter:'All',tickets:[ticket('INC900000001','2026-11-09'),ticket('INC900000002','2026-01-01')]};
 const sheet=XLSX.read(buildWorkbook(view,false,XLSX),{type:'array',cellDates:false}).Sheets.Tickets;
 const rows=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true}),shown=XLSX.utils.sheet_to_json(sheet,{header:1,raw:false}),column=rows[0].indexOf('Submitted');
 console.log(JSON.stringify([rows.slice(1).map(row=>row[column]),shown.slice(1).map(row=>row[column])]));`;
for(const zone of ['Asia/Singapore','America/New_York','UTC'])test('B30: Submitted is a whole day in '+zone,()=>{
 const run=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',env:{...process.env,TZ:zone}});
 assert.equal(run.status,0,run.stderr);
 const serial=day=>(Date.parse(day)-Date.UTC(1899,11,30))/86400000;
 assert.deepEqual(JSON.parse(run.stdout),[[serial('2026-11-09'),serial('2026-01-01')],['2026-11-09','2026-01-01']]);
});
