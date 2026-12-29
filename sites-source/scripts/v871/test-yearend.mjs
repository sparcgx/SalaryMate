import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const page=readFileSync(process.argv[2]||new URL('../../releases/web/v8.7.1/SalaryMate.html',import.meta.url),'utf8');
const js=page.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const section=(start,end)=>{
  const i=js.indexOf(start),j=js.indexOf(end,i+start.length);
  assert(i>=0&&j>i,start);
  return js.slice(i,j);
};
const root={};
root.SalaryMatePeriods={threshold:vm.runInNewContext('('+js.match(/function threshold\(year\)\{[^}]*\};\s*\}/)[0]+')')};
vm.runInNewContext(section('(function installYearEnd871','// Company-scoped'),{window:root});
const engine=root.SMYearEnd871;
const company=Object.freeze({id:'main',baseSalary:34000,mealAllowance:3000,positionAllowance:3000,
  attendanceBonus:1000,nightAllowance:800,fixedEarnings:[{id:'other',amount:1200}],healthIns:700,taxWithheld:500,bonus:99000});
const referenceCalls=[];
root.SalaryMateReference={insurance(w,category,year){referenceCalls.push([w,category,year]);return {healthGrade:w===43000?43900:48200}}};
const slip=(year,month,payDate,bonus,companyId='main')=>Object.freeze({year,month,payDate,bonus,companyId});
const state=Object.freeze({records:[
  slip(2026,12,'2027-01-05',106600),slip(2026,11,'2026-12-05',225000),
  slip(2027,1,'2027-01-06',200000,'other'),slip(2027,2,'2027-02-12',70000),
  slip(2027,1,'2027-02-11',80000)
],yearEndEstimates:[{companyId:'main',year:2026,months:2,baseMode:'meal',paymentDate:'2027-02-11'}]});
const calc=(over={},data=state,c=company)=>engine.simulation(data,c,{months:2,baseMode:'meal',paymentDate:'2027-02-11',...over},2026);
test('all views embed the calculator, original versions and company options',()=>{
  for (const id of [5,6,7]){
    const v=JSON.parse(page.split('id="smx-ui-v'+id+'">')[1].split('</script>')[0]);
    assert.match(v,/8\.7\.1/); assert.match(v,/8\.7\.0/);
    assert(v.includes('SMYearEnd871.preferred(company)'));
    assert(v.includes('SMYearEnd871.remember('));assert(v.includes('SMYearEnd871.options('));
    assert(v.includes('健保補充保費'));
  }
  assert(js.includes('年終獎金試算修正'));
});
test('new or missing preferences use meal, remember only the selected company',()=>{
  const a={annualPayTables:{years:{2026:{raise:1}}}},b={};
  assert.equal(engine.preferred(a),'meal');
  engine.remember(a,'base');engine.remember(b,'fixed');
  assert.equal(engine.preferred(a),'base');assert.equal(engine.preferred(b),'fixed');
  assert.equal(a.annualPayTables.years[2026].raise,1);
  engine.remember(b,'custom');assert.equal(engine.preferred(b),'fixed');
  assert.equal(engine.preferred(JSON.parse(JSON.stringify(a))),'base');
});
test('fixed, base and meal rates isolate extras, zero, missing and above-exemption meals',()=>{
  for(const [baseMode,v] of [['base',34000],['fixed',43000],['meal',37000]])assert.equal(calc({baseMode}).basis,v);
  for(const mealAllowance of [0,undefined,1850,3500,5800])
    assert.equal(calc({},state,{...company,mealAllowance}).basis,34000+(mealAllowance||0));
  assert.equal(calc({},state,{...company,employmentMode:'dispatch_hourly',baseHourlyRate:250,defaultRegularHours:130}).basis,35500);
  assert.equal(calc({months:0}).net,0);
});
test('bonus year salary and payment month insurance use different effective dates',()=>{
  const data={salaryAdjustments:[
    {...company,companyId:'main',id:'1',effectiveDate:'2027-01-01',baseSalary:39000},
    {...company,companyId:'other',id:'2',effectiveDate:'2026-12-11',baseSalary:90000},
    {...company,companyId:'main',id:'3',effectiveDate:'2026-09-01',baseSalary:33000,mealAllowance:2300}
  ]};
  const value=calc({},data);
  assert.equal(value.basis,35300);
  assert.deepEqual(referenceCalls.at(-1),[48000,'一般勞工',2027]);
  assert.equal(value.ctx.insured,48200);
});
test('six acceptance amounts at $37,000 and both payment years',()=>{
  for(const year of [2026,2027])for(const [months,gross,tax,net] of [
    [.5,18500,0,18500],[1,37000,0,37000],[1.5,55500,0,55500],[2,74000,0,74000],
    [2.5,92500,4625,87875],[3,111000,5550,105450]]){
    const v=calc({months,priorBonus:0,paymentDate:year+'-12-31'});
    assert.deepEqual([v.gross,v.tax,v.premium,v.net],[gross,tax,0,net]);
  }
});
test('resident withholding is inclusive and drops fractions on the entire payment',()=>{
  for (const y of [2026,2027]) {
    const t=root.SalaryMatePeriods.threshold(y);
    assert.equal(t.known,true);assert.equal(t.value,90501);
    for(const [gross,expected] of [[90500,0],[90501,4525],[90519,4525],[90520,4526],[111000,5550]])
      assert.equal(engine.deductions(gross,t.value,5).tax,expected);
  }
  assert(!root.SalaryMatePeriods.threshold(2028).known);
  assert.equal(root.SalaryMatePeriods.threshold(2025).value,88501);
});
test('prior bonuses use pay date, reset in January, exclude other employers and same-day, future or unposted amounts',()=>{
  assert.equal(calc().ctx.prior,106600);
  assert.equal(calc().ctx.insured,43900);
  assert.equal(calc().premium,106);
  assert.equal(calc().net,73894);
  assert.equal(calc({paymentDate:'2027-01-01'}).ctx.prior,0);
  assert.equal(calc({paymentDate:'2026-12-31'}).ctx.prior,225000);
  assert.equal(calc({paymentDate:'2027-02-13'}).ctx.prior,256600);
  assert.equal(calc({priorBonus:0}).premium,0);
  assert.equal(calc({insuredAmount:48200}).premium,0);
});
test('NHI threshold, rounding, per-payment ceiling and manual override',()=>{
  for(const [priorBonus,months,base,premium] of [[101600,2,0,0],[101601,2,1,0],[106600,2,5000,106],[200000,1,37000,781]]){
    const v=calc({priorBonus,months});
    assert.deepEqual([v.feeBase,v.premium],[base,premium]);
  }
  assert.equal(engine.deductions(20000000,90501,5,calc().ctx).premium,211000);
  const form=new Map([['paymentDate','2026-12-31'],['insuredAmount','43900'],['priorBonus','120000']]);
  assert.equal(engine.inputs(form,{},2026).priorBonus,120000);
  assert.equal(engine.inputs(form,{paymentDate:'2027-01-01'},2026).priorBonus,'');
});
test('grade table and annual forecast use the same net payment exactly once',()=>{
  const grade=vm.runInNewContext('('+section('function estimate(base, fixed, merit, threshold, rate, ctx)','function bonusValues')+')',{root});
  const t=grade(37000,1.5,.5,90501,5,calc().ctx);
  assert.deepEqual([t.gross,t.premium,t.net],[74000,106,73894]);
  assert.equal(grade(37000,null,1,90501,5,calc().ctx).net,null);
  const yearBonus=vm.runInNewContext('('+section('function yearBonus(api,c,y)','function annual(api,c,y,selected,entry)')+')',{root,list:x=>x,n:Number});
  for(const view of [5,6,7]){
    const api={view,state:()=>({...state,yearEndEstimates:[...state.yearEndEstimates,{...state.yearEndEstimates[0],id:'c'}]}),yearEnd:()=>73894};
    assert.equal(yearBonus(api,company,2026),null);
    assert.equal(yearBonus(api,company,2027),73894);
    assert.equal(yearBonus(api,{id:'other'},2027),null);
  }
});
