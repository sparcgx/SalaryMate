// Exercise the production dividend forecast engine with synthetic cache and ledger data.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {webcrypto as crypto} from 'node:crypto';
import vm from 'node:vm';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.3.0/SalaryMate.html',import.meta.url));
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const source=read(new URL('./div.js',import.meta.url)).trim();
if(html.includes('v8.3.0'))assert(shell.includes(source),'new module included');
function part(anchor,scope='window'){
 const i=shell.indexOf(anchor),end='})('+scope+');';
 assert(i>0);return shell.slice(shell.lastIndexOf('(function (root) {',i),shell.indexOf(end,i)+end.length)
}
const code=[part('root.SalaryMatePortfolio = Object.freeze','globalThis'),part('root.SalaryMateMarket = Object.freeze'),part('root.SM8Money=Object.freeze'),source].join('\n;');
function setup(view=7,cache={}){
 const w={crypto,localStorage:{getItem:k=>k==='salarymate_market_cache'?JSON.stringify(cache):null}};
 w.window=w;
 vm.runInNewContext(code,w);
 const s={companies:[],records:[],sm79:{invest83:{history:['stable']}},investmentRecords:[],stockPortfolio:{assets:[],transactions:[]}};
 const p=s.stockPortfolio;
 for(const id of ['one','two']){
   p.assets.push({id,market:'TW',symbol:'0050',currency:'TWD',name:'測試',account:id,quoteFx:1,quotePrice:120,quoteDate:'2026-12-29'});
   p.transactions.push({id:'b'+id,type:'buy',assetId:id,date:'2026-01-10',time:'09:00',quantity:100,price:100,fee:0,tax:0,fx:1})
 }
 const api={view,state:()=>s,today12:()=>'2026-12-29',year:()=>2026,month:()=>12,commit(fn){return fn(s)!==false}};
 return {w,api,p,s,d:w.SMDiv83}
}
const inp={assetId:'one',date:'2026-12-25',amount:200,fee:2,tax:5,fx:1,ack:true};
for(const v of [5,6,7])test('v'+v+' · one gross cash dividend, net receipt, difference and reinvestment',()=>{
 const {w,api,p,s,d}=setup(v);
 d.plan(api,d.base(s),'one','2026-12-12','2026-12-24',190,true);
 assert.equal(d.summary(api).dueCount,1);
 const f=d.model(api).year[0],token=d.base(s);
 assert.throws(()=>d.record(api,token,{...inp,ack:false},f),/核對/);
 const t=d.record(api,token,inp,f);
 const m=d.model(api),r=m.year[0];
 assert.equal(m.received,193);assert.equal(m.expected,0);assert.equal(m.dueCount,0);assert.equal(r.diff,3);
 assert.equal(w.SM8Money.summary(api).flow,193);
 assert.equal(s.sm79.invest83.history[0],'stable');
 assert.throws(()=>d.record(api,d.base(s),inp,f),/相符/);
 p.transactions.push({id:'buy3',type:'buy',assetId:'one',price:100,quantity:1,fx:1,date:'2026-12-26',time:'12:30',fee:2,tax:0});
 assert.throws(()=>d.reconcile(api,d.base(s),r,190,'buy3',103),/成本/);
 assert.throws(()=>d.reconcile(api,d.base(s),r,190,'btwo',10),/成本/);
 d.reconcile(api,d.base(s),r,190,'buy3',100);
 assert.equal(d.model(api).reinvest,100);assert.equal(p.transactions.length,4);
 p.transactions=p.transactions.filter(x=>x.id!==t.id);
 assert.equal(d.summary(api).dueCount,1);
 assert.equal(d.model(api).reinvest,0)
});
test('Public announcements for two accounts, historical receipts and no automatic writes',()=>{
 const events=[
  {exDate:'2026-12-03',payDate:'2026-12-20',cash:2,src:'FinMind'},
  {exDate:'2026-12-26',payDate:'2027-01-08',cash:1,src:'FinMind'},
  {exDate:'2027-01-25',payDate:'2027-02-10',cash:1.2,src:'FinMind'}
 ];
 const {d,s,p,api}=setup(7,{div:{'0050':{at:111,events}}});
 const before=JSON.stringify(s),model=d.model(api);
 assert.equal(JSON.stringify(s),before);
 assert.equal(model.dueCount,2);
 assert.equal(model.rows.filter(x=>x.status==='ex').length,2);
 assert.equal(model.rows.filter(x=>x.status==='announce').length,2);
 assert.equal(model.yields.length,2);
 p.transactions.push({...inp,id:'actual',date:'2026-12-20',type:'dividend',time:'09:00'});
 const result=d.model(api);
 assert.equal(result.dueCount,1);assert.equal(result.received,193);
 assert.equal(result.year.find(x=>x.tx)?.auto,true);
 assert.equal(result.year.find(x=>x.status==='due').asset.id,'two');
 assert.equal(d.model(api,2027).received,0)
});
test('Future transactions, invalid amounts and stale edits',()=>{
 const {d,p,s,api}=setup();
 for(const changes of [{fx:0},{fx:2},{fee:201},{date:'2026-12-30'},{tax:-1},{amount:0}])assert.throws(()=>d.record(api,d.base(s),{...inp,...changes}));
 const prev=d.base(s);
 p.transactions.push({...inp,id:'scheduled',type:'dividend',date:'2026-12-31'});
 assert.throws(()=>d.record(api,prev,inp),/變更/);
 assert.equal(d.summary(api).received,0);
 assert.equal(d.summary(api).expected,193);
 assert.equal(d.model(api).year[0].status,'future');
 assert.throws(()=>d.plan(api,d.base(s),'one','2026-02-29','2026-03-03',50,true));
 assert.throws(()=>d.plan(api,d.base(s),'one','2026-03-01','2026-02-27',50,true));
 d.plan(api,d.base(s),'one','2026-12-30','2027-01-02',50,false);
 assert.equal(d.model(api,2027).year[0].status,'forecast');
 assert.equal(d.model(api,2027).expected,50);
 assert.equal(d.model(api,2027).dueCount,0)
});
test('Foreign currency, zero goal, retained data and cross-year date',()=>{
 const {w,d,s,p,api}=setup();
 Object.assign(p.assets[0],{market:'US',symbol:'US1',currency:'USD',quoteFx:32});
 s.sm79.invest83.dividends={goals:{2026:5000}};
 d.record(api,d.base(s),{...inp,fx:32,amount:100,tax:30,fee:2});
 assert.equal(d.summary(api).received,2176);
 assert.equal(w.SM8Money.summary(api).flow,2176);
 assert.equal(d.summary(api).goal,5000);assert.equal(d.model(api,2027).goal,0);
 assert.equal(d.model(api,2027).received,0)
})

test('Matching a delayed imported receipt never adds a second transaction',()=>{
 const {d,p,s,api}=setup();
 d.plan(api,d.base(s),'one','2026-12-01','2026-12-07',195,true);
 p.transactions.push({...inp,type:'dividend',id:'import',time:'13:30'});
 const before=d.model(api),paid=before.year.find(t=>t.tx);
 assert.equal(before.dueCount,1);assert.equal(before.received,193);
 const n=p.transactions.length;
 d.reconcile(api,d.base(s),{...paid,exDate:'2026-12-01'},195,'',0);
 const result=d.model(api);
 assert.equal(result.dueCount,0);assert.equal(result.received,193);assert.equal(result.year[0].diff,-2);
 assert.equal(p.transactions.length,n)
});
test('Passive-income overlap needs a separate explicit confirmation, repeated receipt is blocked',()=>{
 const {d,s,api}=setup();
 s.investmentRecords.push({date:inp.date,amount:193,name:'房租'});
 assert.throws(()=>d.record(api,d.base(s),inp),/同日同額/);
 d.record(api,d.base(s),{...inp,separate:true});
 assert.throws(()=>d.record(api,d.base(s),{...inp,separate:true}),/相符/);
 assert.equal(d.summary(api).received,193)
});
test('Calendar opens without ledger writes, crosses year, escapes imported names and has a usable empty state',()=>{
 const {d,p,s,api}=setup(),box={};
 p.assets[0].name='<h1>標記</h1>';
 api.esc=v=>String(v).replaceAll('<','&lt;').replaceAll('>','&gt;');
 api.dialog=()=>({querySelector(){return box},open:true});
 d.plan(api,d.base(s),'one','2026-12-01','2026-12-07',195,true);
 const prev=JSON.stringify(s);
 d.open(api);
 assert.match(box.innerHTML,/&lt;h1&gt;/);assert.doesNotMatch(box.innerHTML,/<h1>/);
 assert.equal((box.innerHTML.match(/data-dv="day"/g)||[]).length,31);
 box.onclick({target:{closest:()=>({dataset:{dv:'next'}})}});
 assert.match(box.innerHTML,/2027 年 1 月/);
 assert.equal(prev,JSON.stringify(s));
 p.transactions=[];p.assets=[];
 d.open(api);
 assert.match(box.innerHTML,/尚無股息紀錄/)
})
