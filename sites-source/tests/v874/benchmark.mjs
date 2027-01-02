// Controlled latency benchmark. The first argument is the verified v8.7.3
// stock-market.mjs file in the baseline checkout or desktop API folder.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createStockMarket as next} from '../../server/stock-market.mjs';
if(!process.argv[2]||!process.argv[3])throw Error('Provide a v8.7.3 stock-market.mjs path and a result JSON path.');
const {createStockMarket:old}=await import(pathToFileURL(resolve(process.argv[2])));
import {readFileSync,writeFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
const now=Date.parse('2027-01-02T01:30:00Z'), stamp=Date.parse('2026-12-31T21:00:00Z')/1000;
const date=class extends Date{constructor(...args){super(...args.length?args:[now])}static now(){return now}};
const obtain=async(thing,perform)=>{
 const start=performance.now();await perform();thing.ms=Math.round(100*(performance.now()-start))/100;
};
const tools={};
for(const version of ['8.7.3','8.7.4']){
 const html=readFileSync(new URL('../../releases/web/v'+version+'/SalaryMate.html',import.meta.url),'utf8');
 const body=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
 tools[version]=new vm.Script(body.slice(body.indexOf('/* SalaryMate v7.6 行情'),body.indexOf('/* SalaryMate v'+version+' · 智慧分析共用介面')));
}
async function server(factory,shared,n=20){
 const r={calls:0,ok:0,high:0};let active=0;
 const handle=factory(async url=>{
   r.calls++;active++;r.high=Math.max(r.high,active);
   if(url.includes('frankfurter')){await wait(5);active--;return Response.json({rate:32,date:'2026-12-31'})}
   const sym=url.split('/quote/')[1].split('/')[0];
   await wait(+sym.slice(1)%4===0?60:6);active--;
   return Response.json({data:{symbol:sym,companyName:sym,primaryData:{lastSalePrice:'$50',lastTradeTimestamp:'Dec 31, 2026'}}});
 },()=>now);
 const body=JSON.stringify({instruments:Array.from({length:n},(_,i)=>({market:'US',symbol:'Q'+i}))});
 await obtain(r,()=>Promise.all(Array.from({length:shared},async()=>{
   const d=await(await handle(new Request('https://bench.test/api/stocks/quotes',{method:'POST',body}))).json();
   assert.equal(d.quotes.length,n);r.ok+=d.quotes.length;
 })));
 return r;
}
async function browser(version,n,gap){
 const r={calls:0,ok:0,high:0};let active=0;
 const fetch=async(url,opts)=>{
   r.calls++;active++;r.high=Math.max(r.high,active);
   await wait(25);active--;
   if(url.includes('cnyes')){
     const ids=url.split('/quotes/')[1].split('?')[0].split(',');
     return Response.json({data:ids.filter(id=>!gap||id.includes('FX:')||+id.split(':Q')[1].split(':')[0]%2===0).map(id=>({0:id,6:40,200007:stamp}))});
   }
   if(url.includes('finmind'))return Response.json({data:[{stock_id:new URL(url).searchParams.get('data_id'),date:'2026-12-31',Close:40}]});
   if(url.includes('portable'))return Response.json({errors:[],quotes:JSON.parse(opts.body).instruments.map(i=>({...i,currency:'USD',price:40,priceKind:'close',date:'2026-12-31',source:'Nasdaq 最新行情'}))});
   throw Error(url);
 };
 const window={localStorage:{getItem:()=>null},navigator:{onLine:true}};
 tools[version].runInNewContext({window,Date:date,fetch,console,AbortController,setTimeout,clearTimeout});
 await obtain(r,async()=>{
   const v=await window.SalaryMateMarket.fetchQuotes(Array.from({length:n},(_,i)=>({market:'US',symbol:'Q'+i,currency:'USD'})));
   r.ok=Object.keys(v.quotes).length;
   assert.equal(r.ok,n);
 });
 return r;
}
const data={},runs=9;
for(let i=0;i<runs;i++){
 const set=Object.keys(tools);if(i%2)set.reverse();
 for(const k of set){
   const fn=k==='8.7.3'?old:next;
   for(const [t,measure] of Object.entries({us20:()=>server(fn,1),shared:()=>server(fn,5,4),batch90:()=>browser(k,90,false),partial40:()=>browser(k,40,true)})){
     data[t]??={};(data[t][k]??=[]).push(await measure());
   }
 }
}
const result={};
for(const [name,values]of Object.entries(data)){
 const summary={};
 for(const [v,rows] of Object.entries(values)){
   const med=key=>rows.map(r=>r[key]).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
   summary[v]={ms:med('ms'),calls:med('calls'),ok:med('ok'),maxActive:Math.max(...rows.map(r=>r.high))};
 }
 summary.pct=Math.round(1000*(1-summary['8.7.4'].ms/summary['8.7.3'].ms))/10;
 result[name]=summary;
}
writeFileSync(process.argv[3],JSON.stringify({runs,result,data},null,2));console.log(result);
