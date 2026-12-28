/* Run from the extracted project. No browser storage or network is used. */
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../../scripts/v790/forecast.js',import.meta.url),'utf8');
import {from778 as read} from './previous.mjs';
const v5=read(5),v7=read(7),shell=read('shell');
const fun=(source,name)=>source.match(new RegExp('function '+name+'\\([^\\n]*?\\{[\\s\\S]*?\\n      \\}'))[0];
const threshold=shell.match(/function threshold\(year\)\{[^}]*\};\s*\}/)[0];
let checks=0;
const eq=(a,b,label)=>{assert.deepEqual(a,b,label);checks++};
const window={SalaryMatePeriods:{threshold:vm.runInNewContext('('+threshold+')')}};
vm.runInNewContext(code,{window},{timeout:1000});
const fc=window.SMForecast;
function apiFor(view,period){
 const c={id:'A',name:'甲&乙',employmentStartDate:'2024-01-01',employmentMode:'monthly',baseSalary:40000,mealAllowance:3000,positionAllowance:500,attendanceBonus:500,nightAllowance:1000,fixedEarnings:[{amount:200}],laborIns:1000,healthIns:500,taxWithheld:200,fixedDeductions:[{amount:100}],payrollPeriodType:period,payrollCycleStartDay:26,payrollCycleEndDay:25};
 const log=(id,date,hours=2,type='weekday')=>({id,companyId:'A',date,hours,type,hourlyRate:200});
 const state={
   companies:[c], records:[{companyId:'A',year:2026,month:12,baseSalary:30000},{companyId:'B',year:2027,month:1,baseSalary:50000}],
   overtimeLogs:[log('a','2026-12-15'),log('b','2026-12-16'),log('c','2026-12-26'),log('d','2027-01-15'),log('e','2027-01-16'),log('f','2027-01-25'),log('g','2027-01-26'),log('h','2027-01-31',1,'holiday'),{...log('x','2027-01-01'),companyId:'B'}],
   compTimeCredits:[{companyId:'A',sourceId:'d',hours:2}],yearEndEstimates:[],sm79:{shifts:[{companyId:'A'}],locks:{test:1}}};
 const num=v=>Number.isFinite(+v)?+v:0;
 const ctx={num,state,clamp:(v,m,M)=>Math.min(M,Math.max(m,+v)),pad2:v=>String(v).padStart(2,'0'),numberValue:num,calculationCache:{creditHours:new Map([['index',new Map([[JSON.stringify(['A','d']),2]])]])},overtimeHourlyRate:o=>o.hourlyRate};
 const run=s=>vm.runInNewContext(s,ctx,{timeout:500});
 const periodFn=run('('+fun(v7,'getPayrollPeriodBounds')+')');
 const otPay=view===5?run('('+v5.match(/const overtimeAmount = ((?:.|\n)*?\n    \});/)[1]+')'):run('('+fun(read(view),'calcOvertimePay')+')');
 let captured={};
 const model={view,state:()=>state,company:()=>c,year:()=>2027,month:()=>1,net:r=>r.baseSalary,
 profile:(co,end)=>({...co,fixedEarnings:co.fixedEarnings.concat([{id:'smx-night',amount:1000},{id:'smx-attendance',amount:500}])}),
 yearEnd:()=>9876,otPay,otTotal:logs=>Math.round(logs.reduce((s,o)=>s+otPay(o),0)),period:(co,y,m)=>periodFn(y,m,co),
 leave:(co,y,m)=>y===2027&&m===1?400:0,hourly:()=>200,commit:fn=>{fn(state);return true},toast:()=>{},locked:()=>false,
 esc:s=>String(s).replaceAll('&','&amp;'),dialog:()=>({querySelector:()=>({
    set innerHTML(t){captured={template:t}},
    querySelector:(k)=>captured[k]??={value:'',checked:false,checkValidity:()=>true}
   })}),
 get:()=>captured};
 return model;
}
for (const view of [5,6,7]) {
 for(const [type,ot,hrs] of [['calendar',2008,9],['prev16',1072,6],['custom',1608,8]]){
   const api=apiFor(view,type), c=api.company(),state=api.state();
   const r=fc.monthData(api,c,2027,1);
   eq(r.hours,hrs);eq(r.extended,8);eq(r.overtime,ot);
   eq(r.fixed,45200);eq(r.deductions,1800);eq(r.leave,400);eq(r.net,43000+ot);
   eq(fc.summary(api).net,r.net);eq(fc.summary(api).diff,null);
   eq(fc.simulate(api,c,r,'weekday',10).increase,2680);
   eq(fc.simulate(api,c,r,'restday',10).increase,3608);
   eq(fc.simulate(api,c,r,'restday',4).increase,1204);
   const before=JSON.stringify(state);fc.open(api);
   eq(JSON.stringify(state),before);eq(api.get().template.includes('甲&amp;乙'),true);
   eq(api.get()['[data-sf-stats]'].innerHTML.includes('30,000'),true);
   api.get()['[data-sf-field="extra"]'].value='2000';
   api.get()['[data-sf-field="deduct"]'].value='500';
   api.get()['[data-sf-field="target"]'].value='52000';
   api.get()['[data-sf-field="target"]'].oninput();
   eq(api.get()['[data-sf-gap]'].textContent.includes((52000-r.net-1500).toLocaleString('zh-TW')),true);
   api.get()['.sf-go'].onclick();
   eq(fc.summary(api).net,r.net+1500);
   eq(state.sm79.shifts[0].companyId,'A');eq(state.sm79.locks.test,1);
   api.get()['[data-sf-back]'].onclick();
   eq(api.get().template.includes('2026-12'),true);
   state.records.push({companyId:'A',year:2027,month:1,baseSalary:50000});
   eq(fc.summary(api).diff,50000-r.net-1500);
   const a=fc.annual(api,c,2027);
   eq(a.posted,1);eq(a.paid,50000);eq(a.planned,11);eq(a.total,50000+a.estimate);
   eq(a.bonus,null);
   state.yearEndEstimates.push({companyId:'A',year:2027,months:2.5,baseMode:'base',rate:5},{companyId:'A',year:2027,id:'v5',fixedMonths:1});
   eq(fc.annual(api,c,2027).bonus,view===5?9876:95000);
   eq(fc.annual(api,c,2027).total,a.total);
   fc.open(api);
   const extra=api.get()['[data-sf-field="bonus"]'];
   extra.value='10000';extra.oninput();
   const yearBox=api.get()['[data-sf-year]'];
   eq(yearBox.innerHTML.includes('未另加年終'),true);
   eq(yearBox.innerHTML.includes((a.total+10000).toLocaleString('zh-TW')),true);
   const include=api.get()['[data-sf-include]'];include.checked=true;include.onchange();
   eq(yearBox.innerHTML.includes('若年終尚未入帳'),false);
   eq(yearBox.innerHTML.includes((a.total+10000).toLocaleString('zh-TW')),true);
   c.employmentMode='dispatch_hourly';c.baseHourlyRate=200;c.defaultRegularHours=156;
   eq(fc.monthData(api,c,2027,1).base,31200);
   c.employmentStartDate='2027-06-01';
   eq(fc.monthData(api,c,2027,1).net,0);
   eq(fc.annual(api,c,2027).planned,7);
 }
}
console.log('Passed '+checks+' assertions across 3 layouts × 3 payroll periods, plus dialog events with simulated DOM.');

