import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto as crypto} from 'node:crypto'
const html=readFileSync(process.argv[2]||new URL('../../releases/web/v8.7.0/SalaryMate.html',import.meta.url),'utf8');
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
function mod(marker,scope='window'){
 const a=shell.indexOf(marker),end='})('+scope+');',b=Math.max(shell.lastIndexOf('(function (root) {',a),shell.lastIndexOf('(function(root){',a));
 assert.ok(b>=0&&a>b&&shell.indexOf(end,a)>a,marker);
 return shell.slice(b,shell.indexOf(end,a)+end.length)
}
const src=readFileSync(new URL('allocation.js',import.meta.url),'utf8').replace(/\r\n?/g,'\n').trim();
if(html.includes('v8.7.0'))assert.ok(shell.includes(src),'shipped allocation module');
const code=[mod('root.SalaryMatePortfolio = Object.freeze','globalThis'),mod('root.SMInvest83=Object.freeze'),mod('root.SMDiv83=Object.freeze'),src].join('\n;');
const iso='2028-02-29';
const row=(id,assetId,quantity,price,rest={})=>({id,assetId,type:'buy',date:'2028-01-30',time:'10:00',quantity,price,fee:0,tax:0,fx:1,...rest});
const item={name:'測試投入',start:'2027-12',end:'2028-03',day:31,items:[{assetId:'b',amount:400},{assetId:'c',amount:800}]};
function setup(view=7){
 const w={crypto};w.window=w;
 vm.runInNewContext(code,w);
 const assets=['a','b','c'].map((id,i)=>({id,name:'測試',account:i?'乙':'甲',market:i===2?'US':'TW',currency:i===2?'USD':'TWD',symbol:i===2?'ETF':'2330',
   quotePrice:i===2?5:100,quoteDate:iso,quoteFx:i===2?32:1,industryOverride:i===2?'':'半導體'}));
 const transactions=[row('ax','a',7,80),row('bx','b',3,85,{fee:5}),row('cx','c',5,4,{fx:30}),row('future','c',10,4,{fx:30,date:'2028-03-01'})];
 const s={sm79:{invest83:{history:['keep']},invest87:{brokers:{a:true}}},stockPortfolio:{assets,transactions}};
 const api={view,state:()=>s,year:()=>2028,today12:()=>iso,commit(fn){return fn(s)!==false}};
 const h=w.SMAllocation87;
 return {s,api,h,w,transactions,assets,token:()=>h.token(s)}
}
for(const view of [5,6,7])test(view+' · combine accounts only for identical symbols and group by market, currency, industry, account',()=>{
 const {s,api,h,token}=setup(view),before=JSON.stringify(s.stockPortfolio);
 for(const g of ['symbol','market','currency','industry','account']){
   const x=h.allocation(api,g);assert.equal(x.total,1800);assert.equal(x.rows.length,2);
   if(g==='account')assert.equal(x.rows[0].value,1100);
   else assert.equal(x.rows[0].value,1000)
 }
 h.saveTarget(api,token(),'industry',[65,35],300);
 h.saveTarget(api,token(),'market',[50,50],300);
 const m=h.summary(api);
 assert.equal(m.deviations.length,4);assert.equal(m.deviations[0].target,50);
 assert.equal(h.allocation(api,'industry').budget,300);
 assert.equal(JSON.stringify(s.stockPortfolio),before);
 assert.equal(s.sm79.invest83.history[0],'keep');assert(s.sm79.invest87.brokers.a)
});
test('Cash-only rebalancing assigns all cents and preserves exact full-rebalance sum',()=>{
 const {api,h}=setup(),r=h.allocation(api).rows;
 const x=h.rebalance(r,[50,50],100);
 assert.equal(x[0].add,0);assert.equal(x[0].gap,-50);
 assert.equal(x[1].add,100);assert.equal(x[1].gap,150);
 for(const cents of [0,1,2,7,31,999,3560,123456789]){
   const a=h.rebalance([{value:1},{value:1},{value:1}],[33.33,33.33,33.34],cents/100);
   for(const k of ['gap','add'])assert.equal(a.reduce((n,r)=>n+Math.round(100*r[k]),0),cents)
 }
 for(const weights of [[60,45],[-2,102],[NaN,3],[99.999,0.001],[100]])assert.throws(()=>h.rebalance(r,weights,1));
 assert.throws(()=>h.rebalance(r,[50,50],-1))
});
test('Missing or invalid prices and disappeared categories do not raise spurious allocation alerts',()=>{
 const {api,h,assets,token}=setup();h.saveTarget(api,token(),'currency',[65,35],100);
 assets[2].quoteDate='2029-01-01';assert.equal(h.allocation(api).estimated,1);assert.equal(h.summary(api).deviations.length,0);
 assets.pop();assert.equal(h.allocation(api,'currency').missing.length,1);assert.equal(h.summary(api).deviations.length,0)
});
test('Multiple assets, leap day, year rollover, payable and actual contributions, and matching guard',()=>{
 const {s,api,h,token,transactions}=setup(),base=JSON.stringify(s.stockPortfolio);
 const id=h.savePlan(api,token(),item);
 let m=h.summary(api);assert.equal(m.monthly,1200);assert.equal(m.dueCount,6);assert.equal(m.planned,3600);
 assert.equal(m.due[0].date,'2027-12-31');assert.equal(m.due[5].date,'2028-02-29');
 h.link(api,token(),id,'2028-01','b',['bx']);h.link(api,token(),id,'2028-01','c',['cx']);
 m=h.summary(api);assert.equal(m.paid,860);assert.equal(m.months[0].paid,860);assert.equal(m.dueCount,4);
 assert.throws(()=>h.link(api,token(),id,'2027-12','b',['bx']),/一次/);
 assert.throws(()=>h.link(api,token(),id,'2028-01','b',['ax']),/相同/);
 assert.throws(()=>h.link(api,token(),id,'2028-03','c',['future']),/相同/);
 assert.throws(()=>h.savePlan(api,token(),{id,...item,start:'2028-02'}),/解除/);
 assert.equal(JSON.stringify(s.stockPortfolio),base);
 h.link(api,token(),id,'2028-01','c',[]);assert.equal(h.summary(api).paid,260);
 transactions[1].type='opening';assert.equal(h.summary(api).paid,0);
 assert.ok(h.model(api).notices.length);
 h.removePlan(api,token(),id);assert.equal(h.summary(api).monthly,0);assert.equal(transactions.length,4)
});
test('FIFO tracks linked purchases behind existing lots, split and disposal net of tax',()=>{
 const {api,h,token,transactions}=setup();
 transactions.push(row('s1','b',2,0,{type:'split',ratio:2,date:'2028-02-01'}),row('b2','b',4,70,{date:'2028-02-02'}),row('sell','b',7,100,{type:'sell',tax:7,date:'2028-02-03'}));
 const id=h.savePlan(api,token(),item);h.link(api,token(),id,'2028-02','b',['b2']);
 let stats=h.model(api).plansWithStats[0].stats[0];assert.equal(stats.cost,280);assert.equal(stats.average,70);assert.equal(stats.profit,119);
 h.link(api,token(),id,'2028-01','b',['bx']);stats=h.model(api).plansWithStats[0].stats[0];
 assert.equal(stats.profit,7*99+3*100-540);assert.equal(stats.average,(3*85+4*70)/7)
});
test('Reinvested receipts are a subset of purchases, not extra funding',()=>{
 const {api,h,s,token,transactions}=setup();
 transactions.push(row('D','b',0,0,{type:'dividend',date:'2028-01-25',amount:125,fee:1,tax:4}));
 s.sm79.invest83.dividends={links:[{assetId:'b',txId:'D',buyId:'bx',reinvest:100,exDate:'2027-12-22'}]};
 const id=h.savePlan(api,token(),item);h.link(api,token(),id,'2028-01','b',['bx']);
 const r=h.summary(api);assert.equal(r.reinvest,100);assert.equal(r.paid,260);assert.equal(r.months[0].reinvest,100);
 s.sm79.invest83.dividends.links[0].reinvest=140;assert.equal(h.summary(api).reinvest,0);
});
test('Stale writes, malformed plan, failed commit and privacy',()=>{
 const {api,h,s,w,token}=setup();const old=token();
 for(const bad of [{start:'2026-99'},{day:32},{items:[item.items[0],item.items[0]]},{items:[{assetId:'x',amount:5}]},{items:[{assetId:'b',amount:-1}]}])assert.throws(()=>h.savePlan(api,token(),{...item,...bad}));
 h.savePlan(api,old,item);assert.throws(()=>h.savePlan(api,old,item),/變動/);
 const copy=JSON.stringify(s);
 assert.throws(()=>h.saveTarget({...api,commit:()=>false},token(),'market',[30,70],200),/儲存/);
 assert.equal(JSON.stringify(s),copy);
 w.document={documentElement:{hasAttribute:k=>k==='data-private12'}};
 for(const mode of ['plans','allocation'])assert.match(h.open({...api,toast:s=>s,dialog:()=>assert.fail('Mask must block details')},mode),/顯示金額/)
});
test('Constant monthly projection assumes month-end contributions and handles losses',()=>{
 const {h}=setup();assert.equal(h.forecast(1000,12,0),12000);assert.equal(h.forecast(1000,1,12),1000);
 assert(h.forecast(1000,12,-5)<12000);assert(h.forecast(1000,12,5)>12000);assert.throws(()=>h.forecast(1000,120,-100));
});

