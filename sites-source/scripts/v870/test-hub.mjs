// Run in memory. The release supplies the FIFO, net-worth, sync and older investment engines.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto as crypto} from 'node:crypto';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.7.0/SalaryMate.html',import.meta.url));
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const finalBuild=html.includes('v8.7.0')||shell.includes('root.SMHub87=Object.freeze');
function source(name){
 const js=read(new URL('./'+name+'.js',import.meta.url)).trim();
 if(finalBuild)assert(shell.includes(js),'Release does not contain current '+name+'.js');
 return js
}
function part(anchor,scope='window'){
 const i=shell.indexOf(anchor),end='})('+scope+');';
 const start=Math.max(shell.lastIndexOf('(function (root) {',i),shell.lastIndexOf('(function(root){',i));
 const stop=shell.indexOf(end,i);
 assert(i>start&&start>=0&&stop>i,'Missing module '+anchor);
 return shell.slice(start,stop+end.length)
}
const code=[
 part('root.SalaryMatePortfolio = Object.freeze','globalThis'),part('root.SalaryMateMarket = Object.freeze'),
 ...['SM8Money','SM8Sync','SMPerf83','SMDiv83','SMInvest83'].map(k=>part('root.'+k+'=Object.freeze')),
 ...['brokers','allocation','alerts','hub'].map(source)
].join('\n;');
function ui(view){
 const id='id="smx-ui-v'+view+'">',i=html.indexOf(id);
 assert(i>=0);return JSON.parse(html.slice(i+id.length,html.indexOf('</script>',i)))
}
const today='2027-01-10',dec='2026-12-31',jan='2027-01-04';
const plain=a=>JSON.parse(JSON.stringify(a));
const stock=(id,extra={})=>({id,account:'測試戶',symbol:'2330',market:'TW',name:'測試',currency:'TWD',quotePrice:120,quoteDate:today,quoteFx:1,...extra});
const tx=(id,assetId,type,quantity,price,extra={})=>({id,assetId,type,quantity,price,time:'09:30',date:jan,fee:0,tax:0,fx:1,...extra});
const cash=(id,kind,category,amount,date=jan)=>({id,kind,category,amount,date,name:category});
const plan=(assetId='a',txId='buy')=>({id:'plan',name:'每月',day:4,start:'2026-12',end:'2027-02',
 items:[{assetId,amount:1300}],links:[{assetId,txId,month:'2027-01'}]});
const goal=(kind='manual')=>({id:'goal',name:'目標',kind,target:12000,amount:1000,due:'2028-01'});
function setup(view=7){
 const s={companies:[{id:'co',name:'公司'}],records:[],investmentRecords:[],stockPortfolio:{assets:[],transactions:[]},sm79:{preserve:'legacy'}};
 const w={crypto,SM79:{connect:api=>api},localStorage:{getItem:()=>null}};
 w.window=w;runInNewContext(code,w);
 const api=w.SM79.connect({view,state:()=>s,year:()=>2027,month:()=>1,today12:()=>today,net:r=>r.base,commit:fn=>fn(s)!==false});
 const h=w.SMHub87,month=(y=2027,m=1)=>h.month(api,y,m);
 return {s,w,api,h,p:s.stockPortfolio,month}
}
for(const view of [5,6,7])test('v'+view+' · payroll receipts cross years, transfers and matched dividends count once, purchases match one schedule',()=>{
 const text=ui(view);
 assert(text.includes('SM79.connect(')&&text.includes('SM8Sync?.mix('));
 const {s,w,p,api,month}=setup(view);
 s.records=[
   {id:'nov',companyId:'co',year:2026,month:11,payDate:dec,base:41000,reconciliation:{reviewed:false,actual:{net:41300}}},
   {id:'dec',companyId:'co',year:2026,month:12,payDate:jan,base:49000,sideIncome:3000,reconciliation:{reviewed:true,actual:{net:50000}}},
   {id:'future',companyId:'co',year:2027,month:1,payDate:'2027-01-11',base:48000}
 ];
 if(view===5)s.investmentRecords.push({id:'legacy-investment-dec',sourceRecordId:'dec',amount:3000,date:'2026-12-01'});
 s.investmentRecords.push({id:'linked',amount:31,date:jan,sourceTransactionId:'payout'});
 s.sm79.finance8={accounts:[],entries:[
   cash('out','expense','居家',4000),cash('extra','income','利息',100),cash('tr','transfer','證券交割',1002)
 ]};
 p.assets.push(stock('a'),stock('b',{market:'US',symbol:'ABC',currency:'USD',quoteFx:32,quoteFxDate:today,quotePrice:10}));
 p.transactions.push(
   tx('open','a','opening',10,90,{date:dec}),tx('split','a','split',view===5?0:2,0,{date:'2027-01-02',ratio:2}),
   tx('buy','a','buy',10,100,{fee:2,fx:7}),tx('sell','a','sell',1,120,{date:'2027-01-05',fee:1,tax:3}),
   tx('foreign','b','buy',2,8,{fx:30,fee:1}),tx('payout','b','dividend',0,0,{amount:2,tax:1,fx:31}),
   tx('later','a','buy',1,555,{date:'2027-01-11'})
 );
 s.sm79.invest87={plans:[plan()],budgets:{'2026-12':{rate:20,reserve:1000}}};
 const before=JSON.stringify(s),prior=month(2026,12),current=month();
 assert.equal(prior.salary,41000);assert.equal(prior.flow,44000);assert.equal(prior.net,0);assert.equal(prior.paid,0);
 assert.equal(current.key,'2027-01');assert.equal(current.salary,50000);assert.equal(current.report.income,50131);
 assert.equal(current.flow,46131);assert.equal(current.buys,1512);assert.equal(current.sales,116);
 assert.equal(current.net,1396);assert.equal(current.div,31);assert.equal(current.fees,67);
 assert.equal(current.cap,10000);assert.equal(current.room,8604);assert.equal(current.after,43735);
 assert.equal(current.planned,1300);assert.equal(current.paid,1002);assert.equal(current.unmatched,298);
 assert.equal(current.report.stock,4120);assert.equal(current.report.net,4120);
 assert.equal(w.SM8Money.summary(api).flow,current.flow);
 const future=month(2027,2);assert.equal(future.planned,1300);assert.equal(future.room,null);
 assert.equal(month(2027,3).planned,0);
 assert.equal(JSON.stringify(s),before,'Reporting must never write derived values or receipts to a ledger');
 s.records[1].reconciliation.actual.net=52000;
 assert.equal(month().salary,49000,'Reviewed total containing legacy side income does not move side income across years');
 assert.equal(month(2026,12).flow,44000);
});
test('Budget inheritance, smaller cash limit, net sales and concurrent changes',()=>{
 const {h,s,api,p,month}=setup();
 s.records=[{id:'dec',base:10000,payDate:jan,year:2026,month:12}];
 assert.equal(month().room,10000);
 const old={rate:25,reserve:1500},key='2027-01',current={rate:60,reserve:5500};
 assert(h.save(api,'budgets',undefined,old,'2026-12'));assert.equal(month().room,2500);
 assert(h.save(api,'budgets',undefined,current,key));assert.equal(month().room,4500);
 assert.equal(h.budgetAt(s,'2026-11').rate,null);assert.equal(h.budgetAt(s,'2028-03').since,key);
 p.assets.push(stock('a'));p.transactions.push(tx('open','a','opening',20,90),tx('sale','a','sell',10,100,{time:'11:00'}));
 assert.equal(month().net,-1000);assert.equal(month().room,4500);assert.equal(month().after,5500);
 assert(!h.save(api,'budgets',old,null,key));
 assert(h.save(api,'budgets',current,null,key));assert.equal(month().room,2500);
 for(const row of [{rate:-1,reserve:2},{rate:101,reserve:1},{rate:5,reserve:1.005},{rate:5,reserve:Infinity}])
   assert(!h.save(api,'budgets',undefined,row,key));
 assert(!h.save(api,'budgets',undefined,current,'2027-13'));
 assert(h.save(api,'budgets',undefined,{rate:0,reserve:0},key));assert.equal(month().room,0);
 assert.equal(s.sm79.preserve,'legacy')
});
test('Missing salary dates, invalid trades and invalid finance metadata withhold available funds',()=>{
 const {month,s,p}=setup();
 s.records.push({id:'missing',year:2027,month:1,base:500,payDate:''});
 assert.equal(month().missing,1);assert.equal(month().room,null);s.records.length=0;
 p.assets.push(stock('a'));p.transactions.push(tx('bad','a','sell',5,100));
 assert.equal(month().room,null);p.transactions.length=0;
 s.sm79.finance8={accounts:[],entries:[{}]};
 assert.equal(month().room,null);assert.equal(month().report.incomplete,true)
});
test('Goals use net assets, stocks, savings or manual balances, including overdue and incomplete cases',()=>{
 const {h,s,api,p,month}=setup();
 s.sm79.finance8={accounts:[cash('bank','asset','存款',2600),cash('cash','asset','現金',300),cash('home','asset','房地產',6000),cash('debt','debt','房貸',900)],entries:[]};
 p.assets.push(stock('a'));p.transactions.push(tx('open','a','opening',10,90));
 const r=month(),progress=(g,report=r.report)=>h.progress(g,s,report,r.current);
 for(const [kind,total] of [['net',9200],['stock',1200],['savings',2900],['manual',1000]]){
   const g=goal(kind),a=progress(g);
   assert.equal(a.total,total);assert.equal(a.months,13);
   assert.equal(a.need,Math.ceil((g.target-total)/13));
   assert.equal(progress({...g,due:'2026-12'}).need,null);
   assert.equal(progress({...g,due:'2026-12',target:1}).need,0);
   assert.equal(progress(g,{...r.report,incomplete:true}).total,kind==='manual'?1000:null)
 }
 const old=goal(),edited={...old,name:'新目標'};
 assert(h.save(api,'goals',null,old));assert(!h.save(api,'goals',null,old));assert(h.save(api,'goals',old,edited));
 assert(!h.save(api,'goals',old,null));assert(h.save(api,'goals',edited,null));
 for(const bad of [{name:'  '},{kind:'constructor'},{due:'2027-00'},{target:0},{amount:-1}])assert(!h.save(api,'goals',null,{...old,...bad}));
 assert.equal(s.sm79.invest87.goals.length,0)
});
function bundle(tag,n){
 const own={id:tag,value:n},shared={id:'shared',value:n};
 const entries=()=>[{...own},{...shared}],map=()=>({[tag]:{...own},shared:{...shared}});
 return {sm79:{preserve:tag,finance8:{accounts:[cash('bank','asset','存款',n)],entries:[]},
   invest83:{history:[{date:jan,value:n}]},
   invest87:{brokers:map(),targets:map(),budgets:map(),csv:map(),plans:entries(),alerts:entries(),goals:entries()}}}
}
for(const mode of ['merge','overwrite','copy'])test(mode+' · layered sync respects conflict policy, preserves sources and is idempotent',()=>{
 const {w}=setup(),left=bundle('left',1),right=bundle('right',2),before=JSON.stringify([left,right]);
 const merged=w.SM8Sync.mix(left,right,{},mode),s=merged.sm79,x=s.invest87,n=mode==='copy'?1:2;
 assert.equal(s.preserve,'left');assert.equal(s.finance8.accounts[0].amount,n);assert.equal(s.invest83.history[0].value,n);
 for(const k of ['brokers','targets','budgets','csv']){
   assert.equal(x[k].shared.value,n);assert.equal(x[k].left.value,1);assert.equal(x[k].right.value,2)
 }
 for(const k of ['plans','alerts','goals']){
   assert.equal(x[k].length,3);assert.equal(x[k].find(v=>v.id==='shared').value,n)
 }
 assert.deepEqual(plain(w.SM8Sync.mix(merged,right,{},mode)),plain(merged));
 assert.equal(JSON.stringify([left,right]),before)
});
test('Restore and replace remove metadata absent in older backups. A merge retains existing preferences.',()=>{
 const {w}=setup(),left=bundle('left',1),right=bundle('right',2);
 for(const k of ['restore','replace']){
   assert.deepEqual(plain(w.SM8Sync.mix(left,right,{},k)),right);
   assert.deepEqual(plain(w.SM8Sync.mix(left,{}, {},k)),{sm79:{}})
 }
 assert.deepEqual(plain(w.SM8Sync.mix(left,{}, {},'merge')),left)
});
for(const mode of ['copy','overwrite'])test('v5 · '+mode+' remaps plans, linked trades, alerts, settlements and account targets together',async()=>{
 const {w}=setup(5);
 const modules=new Map([...ui(5).matchAll(/<script data-module="([^"]+)">([\s\S]*?)<\/script>/g)].map(m=>[m[1],m[2]]));
 for(const k of ['comp-time.js','stocks.js','backup.js']){
   let js=modules.get(k);assert(js,'Missing '+k);
   if(k==='backup.js'&&!finalBuild)js=(await import('./upgrade.mjs')).apply87Backup(js);
   runInNewContext(js,w)
 }
 const base=id=>({companies:[],records:[],leaveRecords:[],overtimeLogs:[],compTimeCredits:[],compTimeSettlements:[],
   salaryAdjustments:[],yearEndEstimates:[],investmentRecords:[],sm79:{},
   stockPortfolio:{assets:[stock(id)],transactions:[tx('buy-'+id,id,'buy',10,100)]}});
 const left=base('local'),right=base('remote'),account='測試戶';
 const change={id:'credit',kind:'cash',account,amount:1000,currency:'TWD',date:jan};
 right.sm79.invest87={
   brokers:w.SMBrokers87.remap([change,{...change,kind:'check',assetId:'remote'},{...change,kind:'settle',txId:'buy-remote'}]),
   targets:{account:{ratios:[{key:account,percent:100}],budget:0}},
   plans:[plan('remote','buy-remote')],
   alerts:[{id:'settings',concentration:90,deviation:5,stale:7},{id:'rule',assetId:'remote',kind:'above',value:90,enabled:true}]
 };
 const before=JSON.stringify([left,right]),copy=mode==='copy';
 const candidate=w.SalaryMateBackup.merge(left,right,mode,'check');
 const merged=w.SM8Sync.mix(left,candidate.incoming83,candidate.next,mode);
 const {assets,transactions}=merged.stockPortfolio,ext=merged.sm79.invest87;
 const a=assets.at(-1),t=transactions.find(t=>t.assetId===a.id),p=ext.plans[0],r=ext.alerts.find(a=>a.id!=='settings');
 assert.equal(assets.length,copy?2:1);assert.notEqual(a.id,'remote');assert.notEqual(t.id,'buy-remote');
 assert.equal(p.items[0].assetId,a.id);assert.equal(p.links[0].txId,t.id);assert.equal(p.links[0].assetId,a.id);
 assert.equal(p.id==='plan',!copy);assert.equal(r.id==='rule',!copy);assert.equal(r.assetId,a.id);
 assert.equal(ext.targets.account.ratios[0].key,a.account);assert.equal(a.account===account,!copy);
 const cashRows=Object.values(ext.brokers);
 assert.equal(cashRows.length,3);assert(cashRows.every(v=>v.account===a.account&&ext.brokers[v.id]===v));
 assert.equal(cashRows.find(v=>v.kind==='settle').txId,t.id);
 assert.equal(cashRows.find(v=>v.kind==='check').assetId,a.id);
 assert.equal(JSON.stringify([left,right]),before);
 const api={state:()=>merged,view:5,year:()=>2027,month:()=>1,today12:()=>today};
 assert.equal(w.SMAllocation87.summary(api).paid,1000);
 assert.equal(w.SMAlerts87.summary(api).items.filter(v=>v.kind==='price').length,1)
});
test('CSV column preferences require exact header order, contain no transaction data and support forgetting',()=>{
 const {s,h}=setup(),headers=['成交日','數量','成交價'];
 const pending={headers,map:{date:0,quantity:1,price:2,note:-1},text:'交易原文',rows:[['機密內容']]};
 const empty=()=>({headers:headers.slice(),map:{date:-1,quantity:-1,price:-1,note:-1}});
 const before=JSON.stringify(s);h.csvSave(s,pending,false);assert.equal(JSON.stringify(s),before);
 h.csvSave(s,pending,true);
 const saved=s.sm79.invest87.csv[JSON.stringify(headers)];
 assert.deepEqual(plain(saved),{headers,map:pending.map});
 const same=empty();assert(h.csvDefault(s,same));assert.deepEqual(plain(same.map),pending.map);
 same.map.date=1;assert.equal(saved.map.date,0);
 const other=empty();other.headers.reverse();assert(!h.csvDefault(s,other));
 saved.map.note=3;assert(!h.csvDefault(s,empty()));saved.map.note=1.5;assert(!h.csvDefault(s,empty()));
 h.csvSave(s,pending,false);assert(!h.csvDefault(s,empty()));
 assert.doesNotMatch(JSON.stringify(s),/交易原文|機密內容/)
});
test('CSV preview uses current FIFO, excludes future purchases, escapes account labels, retains pure ledger data',()=>{
 const {h,p,api,s}=setup();
 p.assets.push(stock('a',{account:'<銀行>&'}));p.transactions.push(tx('old','a','opening',5,80,{date:dec}));
 const next=plain(p),added=[tx('add','a','buy',5,100,{fee:2}),tx('later','a','buy',1,150,{date:'2027-01-11'})].map(t=>({t}));
 next.transactions.push(...added.map(r=>r.t));
 const before=JSON.stringify([s,next,added]),output=h.csvCompare(api,p,next,added);
 assert.match(output,/交易 1 → 3 筆/);assert.match(output,/5 → 10 股/);
 assert.match(output,/剩餘成本 \$400 → \$902/);assert.match(output,/未來交易 1 筆/);
 assert.match(output,/&lt;銀行&gt;&amp;/);assert.doesNotMatch(output,/<銀行>|NaN|Infinity/);
 assert.equal(JSON.stringify([s,next,added]),before)
});
test('Invalid calendar dates and duplicate transaction IDs do not inflate a goal or permit a spending estimate',()=>{
 const {s,p,month}=setup();
 s.records.push({id:'bad-payday',year:2027,month:1,base:9000,payDate:'2027-01-32'});
 assert.equal(month().room,null);assert.equal(month().missing,1);
 s.records[0].payDate=jan;
 p.assets.push(stock('a'));p.transactions.push(tx('dup','a','buy',10,100),tx('dup','a','buy',10,100));
 const m=month();
 assert.equal(m.room,null);assert.equal(m.report.incomplete,true);
 assert.equal(m.report.stock,1200);assert.equal(m.net,1000);
 assert.equal(p.transactions.length,2);
});
