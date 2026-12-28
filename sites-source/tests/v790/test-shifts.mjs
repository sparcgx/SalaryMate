// Run from any directory with node tests/v790/test-shifts.mjs. Synthetic, isolated fixtures.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const raw=readFileSync(new URL('../../scripts/v790/shifts.js',import.meta.url),'utf8');
const tests=[];
const window={crypto:globalThis.crypto,SalaryMateReference:{govRows(y){return y===2026?[
  ['2026-12-05',true,''],['2026-12-12',true,''],['2026-12-19',true,'放假日'],['2026-12-25',true,'行憲紀念日'],['2026-12-26',true,'行憲紀念日補假']
]:null}}};
runInNewContext(raw.replace('root.SMShifts=Object.freeze({open,shiftFor});','root.SMShifts=Object.freeze({open,shiftFor,validSchedule,profile,saveProfile,scope,monthDays,quick,plan,storeBatch,undoCheck,undo});'),{window});
const lib=window.SMShifts;
const check=(value,label)=>{assert.ok(value,label);tests.push(label)};
const eq=(v,e,label)=>{assert.deepEqual(JSON.parse(JSON.stringify(v)),e,label);tests.push(label)};
function fixture(view){
 const c={id:'company-A',name:'公司甲'};
 const state={companies:[c,{id:'company-B'}],records:[{companyId:c.id,id:'R1'}],overtimeLogs:[
  {date:'2026-12-03',id:'legacy',companyId:c.id},
  {date:'2026-12-04',id:'other',companyId:'company-B'}],leaveRecords:[
    {companyId:c.id,startDate:'2026-12-07',endDate:'2026-12-09',durationMode:'range',status:'confirmed'},
    {companyId:c.id,startDate:'2026-12-24',status:'planned'},
    {companyId:c.id,startDate:'2026-12-16',status:'cancelled'},
    {companyId:c.id,startDate:'2026-12-12',durationMode:'half_pm',status:'confirmed'}],compTimeCredits:[],
   sm79:{locks:{},goals:{example:1000}}};
 const api={view,company:()=>c,year:()=>2026,month:()=>12,state:()=>state,
  hourly:(_,date)=>date>'2026-12-24'?200.9988:179.167,
  period:(_,y,m)=>({start:new Date(Date.UTC(y,m-2,26)).toISOString().slice(0,10),end:new Date(Date.UTC(y,m-1,25)).toISOString().slice(0,10)}),
  locked:(id,y,m)=>Boolean(state.sm79.locks[id+'-'+y+'-'+m]),
  commit:fn=>{fn(state);return true}
 };
 return {api,c,state};
}
for(const view of [5,6,7]){
 const {api,c,state:s}=fixture(view);
 const day='2026-12-', def={type:'auto',hours:10,rate:'',note:'加班'};
 const days=()=>lib.monthDays(api,c,2026,12,lib.profile(s,c.id).schedule);
 const plan=(ds,patch={})=>lib.plan(api,c,days(),new Set(ds.map(d=>day+d)),{...def,...patch});
 eq(days().length,31,'calendar length');
 eq(lib.monthDays(api,c,2028,2).length,29,'leap year length');
 eq(lib.scope(api,c,day+'25'),{month:'2026-12',locked:false},'cutoff inclusive');
 eq(lib.scope(api,c,day+'26'),{month:'2027-01',locked:false},'cutoff cross year');
 check(lib.quick(days(),'week').includes(day+'04'),'different companies allowed');
 check(lib.quick(days(),'week').includes(day+'16'),'cancel ignored');
 for(const n of ['03','07','08','09','24','25'])check(!lib.quick(days(),'week').includes(day+n),'skip nonwork '+n);
 eq(lib.quick(days(),'sat'),[day+'05',day+'19'],'Saturday selection');
 check(plan(['12']).special,'half-day extra confirmation');
 check(plan(['25']).special,'holiday extra confirmation');
 eq(plan(['25','26']).entries.map(x=>x.type),['holiday','holiday'],'holiday suggestion');
 eq(plan(['02','05','27']).entries.map(x=>x.type),['weekday','restday','restday'],'default suggestions');
 check(plan(['01'],{hours:1.1}).issues.length,'invalid steps');
 check(plan(['05'],{hours:12.5}).issues.length,'rest day cap');
 check(plan(['03']).issues.length,'duplicate');
 check(plan(['05'],{rate:'0'}).issues.length,'invalid wage');
 check(plan(['32']).issues.length,'invalid date');
 eq(plan(['02','29']).entries.map(x=>x.hourlyRate),[179.167,200.999],'daily wage');
 eq(plan(['05'],{rate:'230.56'}).entries[0].hourlyRate,230.56,'override wage');
 const original=s.overtimeLogs.slice();
 const rows=plan(['02','05','29']).entries;
 check(lib.storeBatch(api,c,rows),'save batch');
 eq(s.overtimeLogs.length,5,'batch count');
 eq(new Set(s.overtimeLogs.map(x=>x.id)).size,5,'unique ids');
 const batchId=s.overtimeLogs[2].id;
 s.compTimeCredits.push({sourceId:batchId});check(!lib.undo(api,c),'do not orphan credits');s.compTimeCredits=[];
 s.overtimeLogs[2].hours=8;check(!lib.undo(api,c),'edited hours');s.overtimeLogs[2].hours=10;
 s.sm79.locks[c.id+'-2027-1']=true;
 check(!lib.undo(api,c),'protect locked months from undo');
 check(plan(['28']).issues.length,'protect locked month selection');
 check(!lib.quick(days(),'week').includes(day+'28'),'protected month excluded');
 s.sm79.locks={};
 check(lib.undo(api,c),'undo succeeds');
 eq(s.overtimeLogs,original,'preserve previous rows');
 check(!lib.undo(api,c),'prevent repeated undo');
 eq(s.sm79.goals,{example:1000},'preserve goals');
 const sets=[['four','日日休休夜夜休休','夜夜休休日日休休夜夜休休'],['two','日日休休','日日休休日日休休日日休休'],['custom','夜日休','休夜日休夜日休夜日休夜日'],['day','日','日日休休日日日日日休休日'],['night','夜','夜夜休休夜夜夜夜夜休休夜']];
 for(const [mode,cycle,expected] of sets){
  const schedule={mode,cycle,anchor:'2026-12-07'};
  lib.saveProfile(s,c.id,{schedule});
  const persisted=JSON.parse(JSON.stringify(s));
  const dates=Array.from({length:12},(_,n)=>new Date(Date.UTC(2026,11,n+3)).toISOString().slice(0,10));
  eq(dates.map(d=>lib.shiftFor(persisted,c.id,d)).join(''),expected,'cycle '+mode);
  eq(lib.shiftFor(persisted,'company-B',day+'03'),'','company isolation');
 }
 check(!lib.validSchedule({mode:'custom',anchor:'2026-02-29',cycle:'日休'}),'invalid schedule date');
 check(!lib.validSchedule({mode:'custom',anchor:'2026-02-21',cycle:'abc'}),'invalid cycle');
}
console.log('PASS',tests.length,'batch, schedule, lock and undo assertions across 3 view fixtures.');
// Optional full release input proves that undo signatures survive the three real normalizers.
if(process.argv[2]){
 const release=readFileSync(process.argv[2],'utf8');
 const normalizers=[];
 for(const view of [5,6,7]){
  const markup=JSON.parse(release.split('id="smx-ui-v'+view+'">')[1].split('</script>')[0]);
  const src=view===5?markup.match(/const normalizeOvertime = \(log\) => \(\{[\s\S]*?\}\);/)[0]+'\nraw.overtimeLogs.map(normalizeOvertime)':
    markup.match(/const otRaw = raw\.overtimeLogs[\s\S]*?base\.overtimeLogs =[\s\S]*?\}\)\) : \[\];/)[0]+'\nbase.overtimeLogs';
  normalizers.push(logs=>runInNewContext(src,{raw:{overtimeLogs:logs},base:{},numberValue:Number,num:Number},{timeout:500}));
 }
 for(const view of [5,6,7]){
  const {api,c,state}=fixture(view);
  state.overtimeLogs.length=0;
  const dates=new Set(['2026-12-01','2026-12-05','2026-12-25']);
  const p=lib.plan(api,c,lib.monthDays(api,c,2026,12),dates,{type:'auto',rate:'',hours:10,note:'早晚日班與國定假日批次檢查'});
  assert.equal(p.issues.length,0);assert.equal(p.special,true);
  assert.ok(lib.storeBatch(api,c,p.entries));
  const original=JSON.parse(JSON.stringify(state.overtimeLogs));
  for(const normalize of normalizers){
   state.overtimeLogs=normalize(state.overtimeLogs);
   assert.deepEqual(JSON.parse(JSON.stringify(state.overtimeLogs)),original);
   assert.equal(lib.undoCheck(api,c).ids.size,3);
  }
  assert.ok(lib.undo(api,c));
  assert.equal(state.overtimeLogs.length,0);
 }
 console.log('PASS 3 fixture batches × 3 actual release normalizers; full row and undo roundtrip.');
}
