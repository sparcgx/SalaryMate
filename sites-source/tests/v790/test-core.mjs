/* Synthetic tests for the shipped monthly guard and shared comp-time ledger.
   node tests/v790/test-core.mjs [path/to/SalaryMate_v7.9.0_offline.html] */
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read=p=>readFileSync(new URL('../../scripts/v790/'+p,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const html=process.argv[2]?readFileSync(process.argv[2],'utf8').replace(/\r\n?/g,'\n'):read('../../releases/web/v7.9.0/SalaryMate_v7.9.0_offline.html');
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const source=v=>JSON.parse(html.match(new RegExp('<script type="application/json" id="smx-ui-v'+v+'">(.*?)</script>','s'))[1]);
const core=read('core.js'),shifts=read('shifts.js');
const ledgerEnd=shell.indexOf('window.SM79Time=Object.freeze');
assert(ledgerEnd>0);
const ledger=shell.slice(shell.lastIndexOf('(() => {',ledgerEnd),shell.indexOf('})();',ledgerEnd)+5);
let checks=0;
const ok=(expr,note)=>{assert.ok(expr,note);checks++};
const eq=(value,expected,note)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(value)),expected,note);checks++};
// The 8.7.2 build adds exactly two UI hooks, with no changes to ledger logic.
const shippedCore=shell.includes('root.SMTools872.') ? core
 .replace('()=>closeMonth(api));',"()=>closeMonth(api));if(tab==='dashboard')root.SMTools872.pin(b);")
 .replace('root.SM79api=api;api.track();','root.SM79api=api;api.track();root.SMTools872.attach(api);') : core;
ok(shell.includes(shippedCore.trim()),'embedded guard must be up-to-date');
ok(shell.includes(shifts.trim()),'embedded shifts must be up-to-date');
for(const v of [5,6,7]){
  const s=source(v);
  for(const anchor of ['window.SM79.connect({','window.SM79.ext(raw)','window.SM79api?.before()','window.SM79api?.track()'])
    ok(s.includes(anchor),v+' '+anchor);
  if(v===5){
    ok(s.includes('window.SalaryMateCompTime=window.SM79Time;'),'classic ledger binding');
    const retry=s.slice(s.indexOf('const retryAppLoad ='),s.indexOf('const emptyPanel =',s.indexOf('const retryAppLoad =')));
    ok(/loadState\(\)[\s\S]*?window\.SM79api\?\.track\(\)/.test(retry),'successful retry refreshes classic baseline');
  }
  else ok(s.includes('window.SM79.compSummary(state,companyId,todayIso()'),'shared ledger '+v);
}
const timers=[];
const ctx={window:{crypto:globalThis.crypto},document:{querySelector:()=>null},setTimeout:f=>timers.push(f)};
const run=s=>vm.runInNewContext(s,ctx,{timeout:800});
run(ledger);run(core);
run(shifts.replace('{open,shiftFor});','{open,shiftFor,storeBatch,undo,undoCheck});'));
const {SM79:lib,SMShifts:shift,SM79Time}=ctx.window;
const {ext,period,protect,compSummary,connect}=lib;
const clone=x=>JSON.parse(JSON.stringify(x));
const stamp=()=>({actual:{net:40000},reviewed:true,reason:'已入帳',savedAt:'2026-01-05T01:23:00.000Z'});
const log=(id,date,companyId='A',hours=2)=>({id,date,companyId,type:'weekday',hours,hourlyRate:200,note:''});
const credit=(id,sourceId,earnedAt,expiresAt,hours,companyId='A')=>({id,companyId,sourceId,earnedAt,expiresAt,hours});
const leave=(id,date,hours=1,companyId='A')=>({id,companyId,type:'compensatory',status:'confirmed',compTimeLinked:true,startDate:date,endDate:date,date,hours});
const rec=(id,companyId,year,month)=>({id,companyId,year,month,baseSalary:40000,customDeductions:[{id:'i',name:'扣項',amount:100}],reconciliation:stamp()});
const fixture=(type='calendar')=>({
  companies:['A','B'].map(id=>({id,name:'測試'+id,payrollPeriodType:type,payrollCycleStartDay:26,payrollCycleEndDay:25})),
  records:[rec('r1','A',2027,1),rec('r2','A',2026,12),rec('r3','B',2027,1),rec('r4','A',2027,2)],
  overtimeLogs:[],leaveRecords:[],compTimeCredits:[],compTimeSettlements:[],
  sm79:{history:[],locks:[],goals:{trial:{target:50000}},shifts:[{companyId:'A',schedule:{cycle:'日日休休'}}]}
});
for(const v of [undefined,null,[],1,'text',true])eq(ext({sm79:v}),{},'invalid extension');
const snapshot=fixture();
const detached=ext(snapshot);detached.goals.trial.target=1;
eq(snapshot.sm79.goals.trial.target,50000,'extension must be detached');
eq(ext(JSON.parse(JSON.stringify(snapshot))),snapshot.sm79,'extension survives roundtrip');
const days=(iso,n)=>new Date(Date.parse(iso)+n*86400000).toISOString().slice(0,10);
const lock={companyId:'A',year:2027,month:1};
const lockKey=JSON.stringify(['A',2027,1]);
for(const extra of [{year:1000000},{year:1899},{year:2027.2},{month:2.5},{month:0},{month:13},{companyId:'missing'}]){
 const old=fixture(),badLock={...lock,...extra};
 old.sm79.locks=[badLock];
 const next=clone(old);next.sm79.locks=[];
 eq(protect(old,next),0,'invalid or orphaned lock must not prevent recovery');
 const api=connect({state:()=>old});
 ok(!api.locked(badLock.companyId,badLock.year,badLock.month),'invalid lock ignored by UI');
}
for(const [type,start,end] of [['calendar','2027-01-01','2027-01-31'],['prev16','2026-12-16','2027-01-15'],['custom','2026-12-26','2027-01-25']]){
 const base=fixture(type),c=base.companies[0],oldNotice=clone(base.records[0].reconciliation);
 eq(period(c,2027,1),{start,end},type);
 eq(period(c,2026,12).end,days(start,-1),'previous end');
 eq(period(c,2027,2).start,days(end,1),'following start');
 const logAt=(date,companyId='A')=>s=>s.overtimeLogs.push(log('a',date,companyId));
 const cases=[
   ['base pay',s=>s.records[0].baseSalary++,['r1']],
   ['deduction amount',s=>s.records[0].customDeductions[0].amount++,['r1']],
   ['annotation',s=>s.records[0].note='帳務備註',[],true],
   ['other company',logAt(start,'B'),['r3']],
   ['other company pay',s=>s.records[2].baseSalary++,['r3']],
   ['same period start',logAt(start),['r1']],
   ['same period end',logAt(end),['r1']],
   ['previous period',logAt(days(start,-1)),['r2']],
   ['next period',logAt(days(end,1)),['r4']],
   ['crossing leave',s=>s.leaveRecords.push({...leave('l',days(start,-1)),endDate:start}),['r1','r2']],
   ['record move',s=>s.records[0].month=2,['r1','r4']],
   ['record company',s=>s.records[0].companyId='B',['r1','r3']],
   ['leave',s=>s.leaveRecords.push(leave('l',end)),['r1']],
   ['credit',s=>s.compTimeCredits.push(credit('ct','',start,end,1)),['r1']],
   ['settlement',s=>s.compTimeSettlements.push({id:'set',companyId:'A',date:end,hours:1}),['r1']],
   ['review detail',s=>s.records[0].reconciliation.reason='補充',[],true],
   ['presentation',s=>s.uiPreferences={palette:'horizon'},[]],
   ['unrelated goals',s=>s.sm79.goals.trial.target++,[]]
 ];
 for(const [label,mutate,expected,restricted=false] of cases){
   const next=clone(base);mutate(next);
   eq(protect(base,next),expected.length,type+' '+label+' changes');
   eq(next.records.filter(r=>!r.reconciliation.reviewed).map(r=>r.id),expected,type+' '+label+' ids');
   for(const id of expected){
     const changed=next.records.find(r=>r.id===id).reconciliation;
     eq(changed.actual,oldNotice.actual,'preserve actual');
     ok(Number.isFinite(Date.parse(changed.changedAt)),'timestamp');
   }
   eq(base.records[0].reconciliation,oldNotice,'do not mutate old state');
   const locked=clone(base);locked.sm79.locks.push(lock);
   const trySave=clone(locked);mutate(trySave);
   if(expected.includes('r1')||restricted){
     assert.throws(()=>protect(locked,trySave),e=>e.smClosed===true&&e.message.includes('2027-01'),type+' locked '+label);checks++;
   }else eq(protect(locked,trySave),expected.length,type+' allowed '+label);
 }
 const locked=clone(base);locked.sm79.locks=[lock];
 const remove=clone(locked);remove.sm79.locks=[];
 assert.throws(()=>protect(locked,remove),e=>!!e.smClosed);checks++;
 eq(protect(locked,remove,lockKey),0,'specific unlock permission');
 remove.records[0].baseSalary++;
 assert.throws(()=>protect(locked,remove,lockKey),e=>!!e.smClosed);checks++;
 for(const mutate of [s=>s.records.shift(),s=>s.companies.shift(),s=>s.records.push(rec('new','A',2027,1))]){
   const x=clone(locked);mutate(x);assert.throws(()=>protect(locked,x),e=>!!e.smClosed);checks++;
 }
 let state=clone(base),api,writable=true;
 const adapter={state:()=>state,period,net:r=>r.baseSalary,valid:r=>r.reconciliation?.actual?.net===r.baseSalary,
   restore:s=>state=s,render(){},save(){api.before();if(!writable)return false;api.track();return true}};
 api=connect(adapter);
 const extra=rec('bonus','A',2027,1);extra.baseSalary=2500;extra.reconciliation.actual.net=2500;
 for(const [label,prepare] of [
   ['no payslip',s=>s.records.shift()],
   ['review missing',s=>delete s.records[0].reconciliation],
   ['unchecked',s=>s.records[0].reconciliation.reviewed=false],
   ['net mismatch',s=>s.records[0].reconciliation.actual.net++],
   ['second payslip unchecked',s=>s.records.push({...extra,reconciliation:{...extra.reconciliation,reviewed:false}})],
   ['second payslip invalid',s=>s.records.push({...extra,baseSalary:2200})]
 ]){
   state=clone(base);prepare(state);api.track();
   const unchanged=clone(state);
   ok(!api.changeLock('A',2027,1,true),type+' blocked '+label);
   eq(state,unchanged,type+' no side effect for '+label);
   ok(!api.locked('A',2027,1),type+' still editable after '+label);
 }
 state=clone(base);state.records[0].baseSalary=Infinity;state.records[0].reconciliation.actual.net=Infinity;api.track();
 ok(!api.changeLock('A',2027,1,true),'reject non-finite amount');
 eq(state.sm79.history,[],'invalid amount not recorded');
 state=clone(base);state.records.push(clone(extra));api.track();
 ok(api.changeLock('A',2027,1,true),'close with all slips reviewed');
 ok(!api.changeLock('A',2027,1,true),'no duplicate close');
 eq(state.sm79.locks[0].net,42500,'lock total from both payslips');
 ok(api.changeLock('A',2027,1,false),'unlock with multiple payslips');
 ok(!api.changeLock('A',2027,1,false),'no duplicate unlock');
 eq(state.sm79.history.map(h=>[h.lock,h.net]),[[true,42500],[false,42500]],'history uses computed pay');
 state=clone(base);api.track();
 const batch=[log('1',days(start,-1)),log('2',start),log('3',end)];
 ok(shift.storeBatch(api,c,batch),'batch insert');
 eq(state.records.map(r=>r.reconciliation.reviewed),[false,false,true,true],'both monthly reviews cleared');
 ok(api.commit(s=>s.records.forEach(r=>r.reconciliation=stamp())),'re-stamp');
 ok(api.changeLock('A',2027,1,true),'close');
 ok(api.locked('A',2027,1),'closed');
 const beforeUndo=clone(state);
 ok(!shift.undo(api,c),'blocked batch undo');
 eq(state,beforeUndo,'no partial rollback');
 ok(!api.commit(s=>s.overtimeLogs.splice(0)), 'direct batch deletion blocked');
 eq(state,beforeUndo,'direct deletion is atomic');
 ok(api.changeLock('A',2027,1,false),'unlock');
 ok(shift.undo(api,c),'revert batch after unlock');
 eq(state.overtimeLogs,[],'no leftovers');
 eq(state.records.map(r=>r.reconciliation.reviewed),[false,false,true,true],'undo clears both reviews again');
 eq(state.sm79.history.map(r=>r.lock),[true,false],'lock history');
 eq(state.sm79.goals.trial.target,50000,'unrelated fields preserved');
 const restore=clone(state);writable=false;
 ok(!api.commit(s=>s.records[0].baseSalary++),'failed storage');
 eq(state,restore,'failed storage rollback');
}
eq(period({payrollPeriodType:'calendar'},2028,2).end,'2028-02-29','leap year');

// Leave/settlement event tests exercise the actual 5.0 ledger reused by all three layouts.
const classic=source(5).match(/<script data-module="comp-time.js">([\s\S]*?)<\/script>/)[1];
const prior={window:{}};vm.runInNewContext(classic,prior,{timeout:500});
const legacy=prior.window.SalaryMateCompTime;
const data=fixture();
data.overtimeLogs=[log('old','2026-12-01','A',8),log('open','2026-12-31','A',2),log('future','2027-01-10','A',3),log('other','2026-12-21','B',4)];
data.compTimeCredits=[
 credit('a','old','2026-12-01','2026-12-31',8),
 credit('b','open','2026-12-31','2027-06-30',2),
 credit('c','future','2027-01-10','2027-06-30',3),
 credit('d','other','2026-12-21','2027-06-30',4,'B')
];
const entries=l=>[{date:l.date,hours:l.hours}];
const runLedger=(s,day,company='A')=>compSummary(s,company,day,entries);
for(const [day,available,expired,upcoming] of [
 ['2026-12-30',8,0,5],['2026-12-31',10,0,3],['2027-01-01',2,8,3],
 ['2027-01-09',2,8,3],['2027-01-10',5,8,0],['2027-07-01',0,13,0]
]){
 const r=runLedger(data,day);
 eq([r.remaining,r.available,r.expired,r.upcoming,r.invalid,r.issues],[available,available,expired,upcoming,0,0],day);
 const payload={credits:data.compTimeCredits,logs:data.overtimeLogs,today:day};
 eq(SM79Time.ledger(payload),clone(legacy.ledger(payload)),'same as original classic ledger for overtime-backed credits');
 const all=runLedger(data,day,'ALL');
 eq(all.remaining,r.remaining+runLedger(data,day,'B').remaining,'sum of companies');
 eq(all.earned,all.used+all.settled+all.invalid+all.expired+all.upcoming+all.remaining,'conservation');
}
const events=clone(data);
events.leaveRecords=[leave('c1','2026-12-31',3),leave('c2','2027-01-01',1),
 {...leave('skip1','2027-01-01'),status:'planned'},{...leave('skip2','2027-01-01'),status:'cancelled'},
 {...leave('skip3','2027-01-01'),compTimeLinked:false},{...leave('skip4','2027-01-01'),type:'annual'},
 leave('c3','2027-01-01',2,'B')];
events.compTimeSettlements=[{id:'st',creditId:'a',companyId:'A',hours:2,date:'2027-01-02'}];
const post=runLedger(events,'2027-01-02');
eq([post.used,post.settled,post.expired,post.remaining,post.upcoming,post.issues],[4,2,3,1,3,0],'FIFO use plus settlement');
eq(runLedger(events,'2027-01-02','ALL').remaining,3,'multiple companies');
const manual=fixture();
manual.compTimeCredits=[credit('m1','','2026-10-11','2026-12-31',1),credit('m2','','2026-10-11','2027-01-30',2),credit('m3','','2026-10-11','2027-01-30',0.5)];
const rManual=runLedger(manual,'2027-01-01');
eq([rManual.issues,rManual.expired,rManual.remaining],[0,1,2.5],'multiple manual credits');
for(const invalid of [
 credit('gone','missing','2026-12-31','2027-03-01',1),credit('badco','other','2026-12-21','2027-01-01',1),
 credit('wrong','','2026-12-31','2026-12-30',1),credit('broken','','2026-12-00','2027-01-30',1)
]){
 const damaged=clone(data);damaged.compTimeCredits.push(invalid);
 const r=runLedger(damaged,'2027-01-01');
 eq([r.remaining,r.invalid,r.issues],[2,1,1],'invalid credit isolated');
}
const dup=clone(data);dup.compTimeCredits.push({...dup.compTimeCredits[1],id:'b2'});
const bad=runLedger(dup,'2027-01-01');eq([bad.issues,bad.invalid,bad.remaining],[2,4,0],'duplicate source');
const over=clone(data);over.leaveRecords=[leave('tooMuch','2027-01-01',8)];
eq(runLedger(over,'2027-01-01').issues,1,'expired and future credits cannot pay current leave');

// The 5.0 importer must not match unrelated manual credits by their empty source ID.
const backup=source(5).match(/<script data-module="backup.js">([\s\S]*?)<\/script>/)[1];
const classicEnv={TextEncoder,TextDecoder,structuredClone,SalaryMateStocks:{validate(){}},SalaryMateCompTime:SM79Time};
vm.runInNewContext(backup,classicEnv,{timeout:500});
const importCase=(companyId,id,hours)=>({
  ...fixture(),companies:[{id:companyId,name:'測試'+companyId}],records:[],investmentRecords:[],yearEndEstimates:[],salaryAdjustments:[],
  stockPortfolio:{assets:[],transactions:[]},compTimeCredits:[credit(id,'','2026-12-02','2027-05-01',hours,companyId)]
});
for(const [companyId,id,expected] of [
 ['B','new',[['A','old',6],['B','new',2]]],
 ['A','new',[['A','old',6],['A','new',2]]],
 ['A','old',[['A','old',2]]]
]){
 const result=classicEnv.SalaryMateBackup.merge(importCase('A','old',6),importCase(companyId,id,2),'overwrite','test');
 eq(result.next.compTimeCredits.map(c=>[c.companyId,c.id,c.hours]),expected,'manual credit import identity');
}
console.log('PASS '+checks+' assertions, shipped core / period guard / transaction rollback / shared comp-time ledger.');

