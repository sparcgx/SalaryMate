// Exercise the stock adapters actually shipped, crossing two year boundaries.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
const file=process.argv[2]||new URL('../../releases/web/v8.3.0/SalaryMate.html',import.meta.url);
const text=readFileSync(file,'utf8');
const html=Object.fromEntries([...text.matchAll(/id="smx-ui-v([567])">(.*?)<\/script>/gs)].map(m=>[m[1],JSON.parse(m[2])]));
const ctx=vm.createContext({});
const marker=html[5].indexOf('root.SalaryMateStocks = Object.freeze(');
const begin=html[5].lastIndexOf('(function (root) {',marker),end='})(globalThis);';
assert.ok(marker>begin&&begin>=0);
vm.runInContext(html[5].slice(begin,html[5].indexOf(end,marker)+end.length),ctx);
const decode={5:p=>ctx.SalaryMateStocks.normalize(p)};
for(const view of [6,7]){
 const s=html[view],start=s.indexOf('if (raw.stockPortfolio && Array.isArray(raw.stockPortfolio.assets)) {'),stop=s.indexOf('if (raw.overtimeCalculator &&',start);
 assert.ok(start>0&&stop>start);
 const f=vm.compileFunction('const base={};\n'+s.slice(start,stop)+'\nreturn base.stockPortfolio;',['raw','num','todayIso','uid']);
 decode[view]=p=>f({stockPortfolio:p},x=>Number(x)||0,()=>{throw Error('missing date')},()=>{throw Error('missing ID')})
}
const asset=(id,currency,market)=>({id,currency,market,symbol:id,name:'合成標的',account:'甲',quotePrice:11,quoteDate:'2027-01-02',quoteFx:currency==='TWD'?1:32});
const row=(id,type,date,extra={})=>({id,assetId:'001',date,time:'13:20',type,fee:0,tax:0,price:0,amount:0,quantity:0,fx:1,note:'註記',...extra});
const book={assets:[asset('001','TWD','TW'),asset('USA','USD','US')],transactions:[
 row('initial','opening','2025-11-12',{price:10,quantity:100}),
 row('split','split','2026-01-01',{ratio:2,quantity:2}),
 row('buy','buy','2026-12-31',{assetId:'USA',quantity:7.25,price:28,fee:1.5,tax:2,fx:31.2,brokerId:'legacy'}),
 row('sell','sell','2027-01-01',{quantity:5,price:12,fee:1,tax:2,time:'09:07'}),
 row('div','dividend','2027-01-02',{amount:100,fee:1,tax:5,exDividendDate:'2026-12-30',cashDividend:0.5})]};
const serialize=x=>JSON.parse(JSON.stringify(x));
for(const path of ['5675','5765','6576','6756','7567','7657']){
 test('Reopen through '+path+' · preserve 2025–27 trade IDs, currencies, time, fees, ratio and dividend',()=>{
  let p=serialize(book);
  for(const v of path){
   p=serialize(decode[v](p));
   assert.equal(p.assets.length,2);
   assert.equal(p.transactions.length,5);
   for(const [i,t] of book.transactions.entries())assert.deepEqual(p.transactions[i],t);
   for(const [i,a] of book.assets.entries())for(const k of Object.keys(a))assert.equal(p.assets[i][k],a[k])
  }
 })
}
for(const id of [6,7])test(id+' · TWD normalization, genuine USD FX and no invented quote day',()=>{
 const p=serialize(book);p.assets[0].quoteFx=32;p.transactions[0].fx=32;delete p.assets[0].quoteDate;
 const initial=JSON.stringify(p),out=decode[id](p);
 assert.equal(out.assets[0].quoteFx,1);assert.equal(out.assets[0].quoteDate,'');
 assert.equal(out.transactions[0].fx,1);assert.equal(out.transactions[2].fx,31.2);
 assert.equal(JSON.stringify(p),initial)
})

