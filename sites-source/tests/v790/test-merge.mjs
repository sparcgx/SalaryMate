import {from778} from './previous.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { patchMerge } from '../../scripts/v790/merge-patch.mjs';
const read=(file)=>fs.readFileSync(new URL(file,import.meta.url),'utf8');
const script=read('../../scripts/v790/merge.js');
const env={window:{},localStorage:{db:new Map(),getItem(k){return this.db.get(k)??null},setItem(k,v){this.db.set(k,v)},removeItem(k){this.db.delete(k)}}};
vm.runInNewContext(script,env);
const sm=env.window.SMMerge;
const local={
  companies:[{id:'c1',name:'測試公司'}],
  records:[{id:'p1',companyId:'c1',year:2026,month:12,baseSalary:50000,customEarnings:[{name:'加給',amount:700}]}],
  overtimeLogs:[{id:'ot1',companyId:'c1',date:'2026-12-05',hours:10,note:'<img src=x>'}],
  yearEndEstimates:[{companyId:'c1',year:2026,months:2.5}],
  sm79:{shifts:{work:'standard'},locks:{test:true}},
  stockPortfolio:{assets:[{id:'a1',symbol:'XXX'}],transactions:[{id:'t1',assetId:'a1',quantity:10}]}
};
const candidate=structuredClone(local);
candidate.overtimeLogs[0].hours=8;
candidate.overtimeLogs[0].note='安定';
candidate.overtimeLogs.push({id:'ot2',companyId:'c1',date:'2026-12-12',hours:4});
candidate.yearEndEstimates[0].months=2.1;
candidate.records[0].customEarnings[0].amount=200;
candidate.stockPortfolio.transactions[0].quantity=30;
const old=JSON.stringify(local),input=JSON.stringify(candidate);
const dd=sm.diff(local,candidate);
assert.equal(dd.length,5);
assert.equal(dd.filter(c=>c.take).length,1);
const result=sm.apply(candidate,dd,true);
assert.equal(result.result.overtimeLogs[0].hours,10);
assert.equal(result.result.overtimeLogs.length,2);
assert.equal(result.result.stockPortfolio.transactions[0].quantity,10);
assert.equal(result.result.yearEndEstimates[0].months,2.5);
assert.equal(result.result.records[0].customEarnings[0].amount,700);
assert.equal(JSON.stringify(local),old);
assert.equal(JSON.stringify(candidate),input);
const raw=sm.filterRaw(structuredClone(candidate),result.kept);
assert.equal(raw.stockPortfolio.transactions.length,0);
assert.equal(raw.overtimeLogs.length,1);
assert.equal(raw.yearEndEstimates.length,0);
assert.equal(raw.sm79,undefined);
dd.find(c=>c.k==='records').take=true;
assert.equal(sm.apply(candidate,dd,true).result.records[0].customEarnings[0].amount,200);
assert.equal(JSON.stringify(sm.apply(candidate,dd,false).result),input);
assert.equal(sm.diff(candidate,local).filter(c=>c.type==='移除').length,1);
assert.throws(()=>sm.diff(local,{...candidate,records:[local.records[0],local.records[0]]}),/重複/);
sm.checkpoint(local);
const key=[...env.localStorage.db.keys()][0];
assert.equal(JSON.stringify(JSON.parse(env.localStorage.getItem(key)).data),old);
const rollback=sm.checkpoint(candidate);
rollback();
assert.equal(JSON.stringify(JSON.parse(env.localStorage.getItem(key)).data),old);
sm.clear();
assert.equal(env.localStorage.db.size,0);
function preview(state){
 const handlers={},nodes={};
 const inner={querySelector:s=>nodes[s]??=(s==='.sm-d'?inner:{}),addEventListener:(name,fn)=>handlers[name]=fn};
 const dialog={...inner,open:true,close(){this.open=false;handlers.close();}};
 const api={state:()=>state,esc:s=>s.replaceAll('<','&lt;'),dialog:()=>dialog};
 const click=k=>handlers.click({target:{closest:()=>({matches:s=>s.split(',').includes('['+k+']')})}});
 return {api,click,handlers,nodes};
}
let box=preview(local);
let pending=sm.review(local,candidate,'merge',box.api);
assert(!box.nodes['.sm-d-items'].innerHTML.includes('<img'));
box.click('data-confirm');
assert.equal((await pending).result.overtimeLogs[0].hours,10);
box=preview(local);
pending=sm.review(local,candidate,'merge',box.api);
box.click('data-take');
box.click('data-confirm');
assert.equal((await pending).result.overtimeLogs[0].hours,8);
box=preview(local);
pending=sm.review(local,candidate,'replace',box.api);
box.nodes['[data-ack]']={checked:false};box.click('data-confirm');box.click('data-abort');
assert.equal(await pending,null);
box=preview(local);
pending=sm.review(local,candidate,'replace',box.api);
box.nodes['[data-ack]']={checked:true};box.click('data-confirm');
assert.equal(JSON.stringify((await pending).result),input);
box=preview(local);
pending=sm.review(local,candidate,'merge',box.api);
local.records[0].baseSalary++;
box.click('data-confirm');
assert.match(box.nodes['[role=alert]'].textContent,/資料已變更/);
box.handlers.close();assert.equal(await pending,null);
local.records[0].baseSalary--;
for(const v of [5,6,7,'shell','desktop']){
 const source=v==='desktop'?read('../../dist/dev/v5.0.0-dev.2/startup.js').replace(/\r\n/g,'\n'):from778(v);
 const s=patchMerge(source,v==='desktop'?5:v);
 for(const a of typeof v==='string'?[s]:Array.from(s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g),m=>m[1]))new vm.Script(a);
 console.log('Syntax',v,'pass');
 if(v!==6&&v!==7)continue;
 // Execute the actual modified event path including mode, cancellation and write rollback.
 const start=s.indexOf("} else if (e.target.id === 'jsonFileInput') {");
 const target=s.slice(start,s.indexOf('\n        }\n      });',start));
 const src='(async()=>{if(false){'+target+'}})()';
 const full={...local,investmentRecords:[],leaveRecords:[],compTimeCredits:[],compTimeSettlements:[],salaryAdjustments:[]};
 const incoming={...full,...candidate,sm79:{test:'old'},uiPreferences:{companyFilter:'ALL'}};
 for(const action of ['cancel','merge','replace','failed']){
   let writes=0;
   const ss={snapshotInput79:undefined,state:structuredClone(full),document:{},window:{SMMerge:{...sm,review:async(a,b,m)=>action==='cancel'?null:sm.apply(b,sm.diff(a,b),m==='merge')}},ui:{importMode:action==='replace'?'replace':'merge'},e:{target:{id:'jsonFileInput',files:[{text:async()=>JSON.stringify(incoming)}]}},restoreCalendarPreferences(){},localStorage:env.localStorage,STORAGE_KEY:'data',loadedLedgerText:null,validateLedgerFile(){},normalizeState:x=>x,saveToStorage:()=>{writes++;return action!=='failed'},showToast(){},renderApp(){}};
   await vm.runInNewContext(s.slice(s.indexOf('function mergeCompanyYears('),s.indexOf('function validateLedgerFile('))+s.slice(s.indexOf('function simKey('),s.indexOf('function simFor('))+src,ss);
   assert.equal(writes,action==='cancel'?0:1);
   assert.equal(ss.state.overtimeLogs[0].hours,action==='replace'?8:10);
   assert.equal(ss.state.overtimeLogs.length,action==='cancel'||action==='failed'?1:2);
   if(action==='merge')assert.equal(ss.state.sm79.shifts.work,'standard');
 }
}
console.log('PASS: field-level discrepancy, per-record preservation, old IDs, partial/whole import, JSON safety, snapshot rollback and real v6/v7 handlers');
// The classic handler must preserve the old import confirmation and checks before the new review.
const old5=patchMerge(from778(5),5);
const commit5=old5.slice(old5.indexOf('    const commitBackupImport = '),old5.indexOf('    const showBackupPreview = '));
const review5=old5.slice(old5.indexOf('      ui.confirmAction = async () => {',old5.indexOf('    const showBackupPreview = ')),old5.indexOf('      refresh();\n    };',old5.indexOf('    const showBackupPreview = ')));
for(const action of ['cancel','restore','overwrite','failed','stale','invalid']){
 const base={...structuredClone(local),compTimeCredits:[],compTimeSettlements:[],leaveRecords:[]};
 const next={...structuredClone(candidate),compTimeCredits:[],compTimeSettlements:[],leaveRecords:[]};
 let writes=0,validation=0;
 const mode=action==='restore'?'restore':'overwrite';
 const ctx={state:base,baseline:JSON.stringify(base),ui:{},planned:{next},form:{elements:{mode:{value:mode},restoreAck:{checked:true}},isConnected:true},button:{disabled:false},window:{SMMerge:{...sm,review:async(a,b,m)=>action==='cancel'?null:sm.apply(b,sm.diff(a,b),m==='overwrite')},SalaryMateCompTime:{ledger:()=>({violations:action==='invalid'?[1]:[]})},SalaryMateStocks:{validate(){}}},acquireOperationLock:()=>true,releaseOperationLock(){},clone:structuredClone,validateBackupCollections(){},showValidationSummary(){validation++},saveState(){writes++;return action!=='failed'},restoreUiPreferences(){},resetTransientUiAfterRestore(){},syncDataStatusFromState(){},setOperationStatus(){},closeDialog(){},renderAll(){},toast(){}};
 if(action==='stale')ctx.baseline='';
 await vm.runInNewContext(commit5+review5+';ui.confirmAction()',ctx);
 assert.equal(validation,['invalid','stale'].includes(action)?1:0);
 assert.equal(writes,['invalid','stale','cancel'].includes(action)?0:1);
 assert.equal(ctx.state.overtimeLogs[0].hours,action==='restore'?8:10);
 assert.equal(ctx.state.overtimeLogs.length,['restore','overwrite'].includes(action)?2:1);
}
console.log('PASS: 5.0 original confirmation, restore, selective merge, rollback, stale and linked comp-time failures');
