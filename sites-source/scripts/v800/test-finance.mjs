// node test-finance.mjs [path/to/SalaryMate.html]
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.0.0/SalaryMate.html',import.meta.url));
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const p=shell.indexOf('root.SalaryMatePortfolio = Object.freeze(');
const begin=shell.lastIndexOf('(function (root) {',p),end=shell.indexOf('})(globalThis);',p);
assert(begin>=0&&end>begin,'Cannot extract shared portfolio engine');
const src=read(new URL('./finance.js',import.meta.url));
if(shell.includes('root.SM8Money='))assert(shell.includes(src.trim()),'The offline build should use this exact module');
const ctx=createContext({confirm:()=>true});
runInContext(shell.slice(begin,end+'})(globalThis);'.length),ctx);
runInContext('globalThis.window=globalThis;\n'+src.replace('Object.freeze({open,summary,validate})','Object.freeze({open,summary,validate,compute,change})'),ctx);
const {summary,validate,compute,change,open}=ctx.SM8Money;
const date='2027-01-13',companyId='a';
const row=(id,kind,amount,name='記帳')=>({id,kind,name,date,amount,category:'一般'});
const init=()=>({companies:[{id:'a',name:'本業'},{id:'b',name:'兼職'}],records:[],sm79:{finance8:{accounts:[],entries:[]},reminders:{backup:14}}});
const clone=x=>JSON.parse(JSON.stringify(x));
const api=s=>({state:()=>s,today12:()=>date,month:()=>1,year:()=>2027,net:r=>r.baseSalary-r.tax,commit(fn){return fn(s)!==false}});
test('Balances, cash flow and transfers are separate; whole cents are stable',()=>{
 const s=init(),f=s.sm79.finance8;
 f.accounts.push(row('a','asset',9300.26),row('b','debt',360.04),row('c','asset',21.29));
 f.entries.push(row('a1','expense',0.10),row('a2','expense',0.20),row('a3','transfer',7700),row('a4','income',0.32));
 const original=clone(s);
 const r=summary(api(s));assert.deepEqual(clone(r),{year:2027,month:1,income:.32,expense:.30,flow:.02,assets:9321.55,debts:360.04,net:8961.51,estimated:0,incomplete:false});
 assert.deepEqual(s,original);
 assert.equal(compute(api(s)).entries.length,4);
 assert.equal(compute(api(s),2026,12).annual.flow,0);
 assert.equal(summary(api({})).assets,0)
});
test('Pay-date cross-year attribution; actual, duplicate, missing and future pay; no extra side income',()=>{
 const s=init(),r={id:'jan',companyId,payDate:'2027-01-03',year:2026,month:12,baseSalary:5000,tax:50,sideIncome:100,reconciliation:{reviewed:true,actual:{net:4920}}};
 s.records.push(r,clone(r),{...r,id:'b',month:1,year:2027,companyId:'b',sideIncome:0,reconciliation:{reviewed:false,actual:{net:9999}}},{...r,id:'future',sideIncome:0,payDate:'2027-02-03'},{...r,id:'missing',sideIncome:0,year:2027,payDate:''});
 const result=compute(api(s));assert.equal(result.report.income,9870);assert.equal(result.missing,1);assert.equal(result.future,1);assert.equal(result.annual.income,9870);
 assert.equal(compute(api(s),2026,12).report.income,100);
 s.investmentRecords=[{id:'legacy-investment-jan',kind:'舊副業收入',date:'2026-12-01',amount:100}];
 assert.equal(compute(api(s),2026,12).report.income,100);
 s.records[0].sideIncome=0;
 assert.equal(compute(api(s),2026,12).report.income,100)
});
test('Combined reconciled salaries do not duplicate legacy side income in layouts 6/7',()=>{
 const s=init();
 s.records.push({id:'bonus',companyId,payDate:date,year:2027,month:1,baseSalary:1000,tax:30,sideIncome:100,reconciliation:{reviewed:true,actual:{net:1070}}});
 assert.equal(summary(api(s)).income,1070);
 s.records[0].reconciliation.actual.net=970;
 assert.equal(summary(api(s)).income,1070)
});
test('Shared FIFO engine, classic and newer split representations, FX, dividend receipts and missing-price fallback',()=>{
 for(const split of [{ratio:2},{quantity:2}]){
   const s=init(),assetId='us';
   s.stockPortfolio={assets:[{id:assetId,symbol:'AB',currency:'USD',quotePrice:12,quoteFx:32,quoteDate:'2027-01-07'}],transactions:[
     {id:'opening',assetId,date:'2026-12-31',type:'opening',quantity:10,price:20,fx:31},
     {id:'split',assetId,date:'2027-01-01',type:'split',...split},
     {id:'sale',assetId,date:'2027-01-02',type:'sell',quantity:5,price:13,fx:30},
     {id:'div',assetId,date,type:'dividend',amount:100,tax:3,fee:1,fx:31},
     {id:'future',assetId,date:'2027-12-31',type:'sell',quantity:10,price:10,fx:30}
   ]};
   s.investmentRecords=[{id:'auto',sourceTransactionId:'div',date,amount:2976},{id:'deposit',date,amount:100.25,kind:'利息'}];
   const initial=clone(s),result=compute(api(s));
   assert.equal(result.report.assets,5760);assert.equal(result.report.income,3076.25);assert.equal(result.report.estimated,0);
   assert.deepEqual(initial,s);
   s.stockPortfolio.assets[0].quotePrice=null;
   assert.equal(summary(api(s)).assets,4650);assert.equal(summary(api(s)).estimated,1);
   s.stockPortfolio.transactions[2].quantity=50;
   assert(summary(api(s)).incomplete);
 }
});
test('Reject malformed sync payloads including repeated IDs and invalid decimal or calendar values',()=>{
 const f=init().sm79.finance8;assert(validate(f));assert(validate(undefined));
 for(const item of [null,[],{}, {...f,extra:1},{...f,accounts:null}])assert(!validate(item));
 const x=row('x','asset',0),z=row('z','expense',1);
 assert(validate({accounts:[x],entries:[z]}));
 for(const attrs of [{id:'__proto__'},{kind:'toString'},{amount:-5},{amount:NaN},{amount:Infinity},{amount:'5'},{amount:.055},{amount:1e13},{name:' '},{id:''},{date:'2027-02-29'},{date:'2026-04-31'},{category:'x'.repeat(25)},{extra:0},{kind:'income'}]){
   assert(!validate({accounts:[{...x,...attrs}],entries:[]}),JSON.stringify(attrs))
 }
 assert(!validate({accounts:[x],entries:[{...z,id:'x'}]}));assert(!validate({accounts:[],entries:[{...z,amount:0}]}));
 const r=summary(api({sm79:{finance8:{entries:[z]}}}));assert(r.incomplete);assert.equal(r.expense,0)
});
test('Optimistic add, change and delete reject stale or invalid updates, preserve other state',()=>{
 const s=init(),a=api(s),x=row('id','asset',500),y={...x,amount:250};
 delete s.sm79.finance8;
 assert(change(a,null,x));assert(!change(a,null,x));assert(change(a,x,y));assert(!change(a,x,null));assert(!change(a,y,{...x,amount:-1}));
 assert.equal(summary(a).assets,250);assert(change(a,y,null));assert.equal(summary(a).assets,0);assert.equal(s.sm79.reminders.backup,14);
 assert(!change(a,null,null))
});
test('Dialog callbacks: add, escape, edit, duplicate warning, transactional failure and removal',()=>{
 const s=init(),a=api(s),cb={},status={};
 const host={innerHTML:'',addEventListener(k,fn){cb[k]=fn},querySelector(){return null}};
 Object.assign(a,{dialog(){return {querySelector:()=>host}},toast(){},esc:t=>String(t).replaceAll('<','&lt;')});
 const click=(money,index=0)=>cb.click({target:{closest:()=>({dataset:{money,index},tagName:'BUTTON'})},preventDefault(){}});
 const submit=fields=>cb.submit({preventDefault(){},stopPropagation(){},target:{querySelector:()=>status,elements:{namedItem:k=>({value:fields[k]})}}});
 const fields={date,name:'<i>',category:'存款',amount:'120.75'};
 open(a,'assets');click('add-asset');submit(fields);assert.equal(summary(a).assets,120.75);assert(host.innerHTML.includes('&lt;i>'));
 click('edit');submit({...fields,amount:'256'});assert.equal(summary(a).assets,256);
 click('delete');submit();assert.equal(summary(a).assets,0);
 click('flow');click('add-income');submit({...fields,category:'利息'});assert.equal(summary(a).income,120.75);
 ctx.confirm=()=>false;
 click('add-income');submit({...fields,category:'利息'});assert.equal(summary(a).income,120.75);
 click('cancel');click('add-expense');a.commit=()=>false;submit({...fields,category:'餐飲'});assert.match(status.textContent,/儲存失敗/);assert.equal(summary(a).expense,0)
});
