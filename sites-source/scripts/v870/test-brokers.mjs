import assert from 'node:assert/strict';
import {test} from 'node:test';
import {webcrypto as crypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.7.0/SalaryMate.html',import.meta.url));
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const mod=(anchor,first,last)=>{
 const pos=shell.indexOf(anchor),start=shell.lastIndexOf(first,pos),end=shell.indexOf(last,pos);
 assert(pos>start&&start>=0&&end>pos,anchor);
 return shell.slice(start,end+last.length)
};
const ledger=mod('root.SalaryMatePortfolio = Object.freeze','(function (root) {','})(globalThis);');
const invest=mod('root.SMInvest83=Object.freeze','(function(root){','})(window);');
const brokers=read(new URL('./brokers.js',import.meta.url)).trim();
if(shell.includes('root.SMBrokers87='))assert(shell.includes(brokers));
const fixture=(view=7)=>{
 const root={crypto};root.window=root;
 runInNewContext([ledger,invest,brokers].join('\n;\n'),root);
 const lib=root.SMBrokers87;
 const asset=(id,account)=>({id,account,symbol:'2330',market:'TW',name:'測試',currency:'TWD',quotePrice:150,quoteDate:'2026-12-30',quoteFx:1});
 const trade=(id,assetId,type,date,extra)=>({id,assetId,type,date,quantity:0,price:0,fee:0,tax:0,fx:1,time:'09:30',...extra});
 const s={companies:[],sm79:{finance8:{untouched:true}},stockPortfolio:{assets:[asset('a','一'),asset('b','二'),{...asset('c','一'),symbol:'ETF',market:'US',currency:'USD',quoteFx:32}],transactions:[
   trade('o','a','opening','2025-11-15',{quantity:10,price:50}),
   trade('prev','a','buy','2026-12-28',{quantity:10,price:100,fee:1}),
   trade('b','b','buy','2026-12-28',{quantity:10,price:80,fee:1}),
   trade('d','a','dividend','2026-12-30',{amount:50,fee:1,tax:3}),
   trade('s','a','sell','2026-12-30',{quantity:5,price:110,fee:2,tax:3}),
   trade('u','c','buy','2026-12-31',{quantity:3,price:100.14,fx:31,fee:1.2}),
   trade('p','a','split','2026-12-31',{quantity:0,ratio:2}),
   trade('later','a','buy','2027-01-01',{quantity:10,price:999})
 ]}};
 const api={state:()=>s,view,today12:()=>'2026-12-31',commit:fn=>fn(s)!==false};
 const save=(item={})=>lib.save(api,lib.base(s),{kind:'opening',date:'2026-12-30',account:'一',amount:2200,currency:'TWD',ack:true,...item});
 const model=(scope='',at)=>lib.model(api,scope,at);
 return {api,s,root,lib,save,model}
};
for(const view of [5,6,7])test(view+' · separate FIFO, settlement carry, foreign cash and broker totals',()=>{
 const {model,save,s}=fixture(view),before=JSON.stringify(s);
 const m=model();
 assert.equal(m.groups.find(g=>g.asset.symbol==='2330').quantity,40);
 assert.equal(m.groups.find(g=>g.asset.symbol==='2330').parts.length,2);
 assert.equal(m.groups.find(g=>g.asset.symbol==='2330').cost,2052);
 assert.equal(m.realized,295);
 assert.equal(model('一').groups.find(g=>g.asset.symbol==='2330').quantity,30);
 assert.equal(model('二').groups.find(g=>g.asset.symbol==='2330').quantity,10);
 assert.equal(model('二').realized,0);
 assert.equal(m.totals.find(t=>t.currency==='TWD').missing,2);
 assert.equal(m.ledger.length,5);
 assert.equal(m.ledger.find(x=>x.tx.id==='s').date,'2027-01-04');
 assert.equal(m.ledger.find(x=>x.tx.id==='u').date,'2027-01-04');
 assert.equal(JSON.stringify(s),before);
 save();save({kind:'cash',amount:-20});
 save({account:'二',amount:1000});save({currency:'USD',amount:2000});
 const current=model();
 assert.equal(current.funds[0].balance,1225);
 assert.equal(current.funds[0].after,1770);
 assert.equal(current.funds.find(x=>x.account==='一'&&x.currency==='USD').balance,2000);
 assert.equal(current.funds.find(x=>x.account==='一'&&x.currency==='USD').out,301.62);
 assert.equal(current.totals.find(x=>x.currency==='TWD').balance,1424);
 assert.equal(model('一','2026-12-29').funds[0].balance,null);
 assert.equal(s.sm79.finance8.untouched,true);
 assert.equal(s.stockPortfolio.transactions.length,8)
});
test('Broker calendar · TW settlement-only days, observed holidays, bank closure and manual exceptions',()=>{
 const {lib,root}=fixture();
 root.SalaryMateInsights={dayInfo:(_,d)=>({closed:['2027-02-02','2027-02-03','2026-02-12','2026-02-13','2026-10-23'].includes(d)})};
 for(const [d,m,next] of [['2027-02-01','TW','2027-02-03'],['2026-02-11','TW','2026-02-13'],['2026-10-21','TW','2026-10-26'],['2026-10-09','US','2026-10-13'],['2026-11-10','US','2026-11-12'],['2027-02-26','TW','2027-03-03'],['2026-12-24','US','2026-12-28'],['2024-05-21','US','2024-05-23'],['2024-05-28','US','2024-05-29'],['2026-02-09','OTHER','']])assert.equal(lib.estimate(d,m),next)
});
test('Broker amendments preserve the source transaction and stale amendments no longer match',()=>{
 const {lib,model,save,s,api}=fixture();
 const txs=JSON.stringify(s.stockPortfolio.transactions);
 save();assert.throws(()=>save({kind:'settle',txId:'s',date:'2026-12-29'}));
 const adj=save({kind:'settle',txId:'s',date:'2026-12-31'});
 assert.equal(model().funds[0].balance,1790);
 assert.equal(model().funds[0].in,0);
 assert.equal(JSON.stringify(s.stockPortfolio.transactions),txs);
 s.stockPortfolio.transactions.find(t=>t.id==='s').date='2026-12-31';
 assert(model().warnings.some(x=>x.includes('交割日')));
 assert.equal(model().funds[0].balance,1245);
 lib.save(api,lib.base(s),{id:adj.id,ack:true},true);assert.equal(model().warnings.length,0)
});
test('Broker daily cash and share discrepancies, amended opening and manual withdrawal',()=>{
 const {model,save}=fixture();
 assert.throws(()=>save({kind:'check'}),/日初/);
 save();save({kind:'check',amount:1245,date:'2026-12-31'});
 save({kind:'check',assetId:'a',amount:29.9,date:'2026-12-31'});
 assert.equal(model().statements[0].delta,0);assert.equal(model().statements[1].delta,-0.1);
 save({amount:2205});assert.equal(model().statements[0].delta,-5);assert.equal(model().statements[0].expectedAtSave,1245);
 save({amount:100,date:'2026-12-31'});assert.equal(model().funds[0].balance,100);
 save({kind:'cash',amount:-20,date:'2026-12-31'});assert.equal(model().funds[0].balance,80)
});
test('Broker remap preserves references on classic copy, and rejects unsafe mutations',()=>{
 const {save,lib,api,s}=fixture();
 const stale=lib.base(s);save();
 assert.throws(()=>lib.save(api,stale,{ack:true}),/變動/);
 for(const bad of [{amount:''},{ack:false},{account:''},{amount:1.222},{amount:NaN},{date:'2027-01-03'},{kind:'cash',amount:0},{kind:'check',assetId:'b'}])assert.throws(()=>save(bad));
 save({kind:'cash',amount:35});save({kind:'settle',txId:'s',date:'2026-12-31'});
 save({kind:'check',assetId:'a',amount:15});
 const raw=s.sm79.invest87.brokers,copy=lib.remap(raw,{account:x=>x+'副本',asset:x=>'new-'+x,tx:x=>'new-'+x});
 assert.equal(Object.keys(copy).length,4);
 for(const [id,r] of Object.entries(copy)){
   assert.equal(r.id,id);assert.equal(r.account,'一副本');assert(!raw[id]);
   if(r.kind==='check')assert.equal(r.assetId,'new-a');
   if(r.kind==='settle')assert.equal(r.txId,'new-s')
 }
 api.commit=()=>false;assert.throws(()=>save(),/未能儲存/)
});

test('No guessed balances when a market lacks a settlement calendar or the holdings are oversold',()=>{
 const {s,save,model}=fixture();
 s.stockPortfolio.assets[1].market='OTHER';
 save({account:'二',amount:2000});
 assert.equal(model('二').funds[0].balance,null);
 assert.equal(model('二').ledger[0].date,'');
 save({kind:'settle',txId:'b',date:'2026-12-31'});
 assert.equal(model('二').funds[0].balance,1199);
 s.stockPortfolio.transactions.push({id:'z',assetId:'b',type:'sell',date:'2026-12-31',quantity:11,price:100});
 const bad=model('二');
 assert.equal(bad.funds[0].balance,null);
 assert.equal(bad.groups[0].quantity,10);
 assert(bad.warnings.some(w=>w.includes('賣超')))
});
