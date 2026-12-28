// Node 24, no network. This suite runs the release's shared FIFO engine.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const read=f=>readFileSync(f,'utf-8').replace(/\r\n?/g,'\n');
const file=process.argv[2]||new URL('../../releases/web/v8.3.0/SalaryMate.html',import.meta.url);
const html=read(file);
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const end=shell.indexOf('root.SalaryMatePortfolio = Object.freeze(');
const start=shell.lastIndexOf('(function (root) {',end);
assert(start>=0&&end>start,'No FIFO engine');
const perf=read(new URL('./perf.js',import.meta.url));
if(html.includes('8.3.0 個人')||html.includes('root.SMPerf83='))assert(shell.includes(perf.trim()),'Release and tested analytics differ');
const ctx=createContext({});ctx.window=ctx;
runInContext(shell.slice(start,shell.indexOf('})(globalThis);',end)+'})(globalThis);'.length),ctx);
runInContext(perf,ctx);
const {summary,capture,xirr,linked,open}=ctx.SMPerf83;
const approx=(v,w,tolerance=1e-7)=>assert(Number.isFinite(v)&&Math.abs(v-w)<=tolerance,v+' expected '+w);
const tx=(type,date,quantity,price,extra={})=>({date,type,quantity,price,time:'09:30',fee:0,tax:0,fx:1,assetId:'a',...extra});
function book(when,price,transactions,extra={}){
 const asset={id:'a',market:'TW',symbol:'TEST',currency:'TWD',quotePrice:price,quoteDate:when,quoteFx:1,account:'account1',...extra};
 const s={stockPortfolio:{assets:[asset],transactions},sm79:{invest83:{goals:[100]},untouched:true}};
 let today=when,writes=0;
 const api={view:7,state:()=>s,today12:()=>today,commit(fn){
   assert.equal(capture(api),false,'no recursive write');
   if(fn(s)===false)return false;
   writes++;return true
 }};
 return {asset,s,api,summary:()=>summary(api),record:()=>capture(api),writes:()=>writes,move(date,p){today=date;asset.quoteDate=date;asset.quotePrice=p}}
}
test('Actual/365 XIRR, cash-flow grouping, insufficient and non-unique inputs',()=>{
 const f=(...args)=>xirr(args.map(([date,amount])=>({date,amount})));
 approx(f(['2027-01-01',110],['2026-01-01',-100]),10);
 approx(f(['2024-01-01',-100],['2025-01-01',120]),100*(1.2**(365/366)-1));
 approx(f(['2026-01-01',-100],['2027-01-01',90]),-10);
 approx(f(['2026-01-01',-100],['2027-01-01',90],['2027-01-01',10]),0);
 approx(f(['2026-01-01',-100],['2027-01-01',20],['2028-01-01',99]),10);
 assert.equal(f(['2026-01-01',-100],['2026-01-01',101]),null);
 assert.equal(f(['2026-01-01',-100],['2027-01-01',-100]),null);
 assert.equal(f(['2026-01-01',-100],['2027-01-01',230],['2028-01-01',-132]),null);
 assert.equal(f(['2026-02-29',-200],['2027-02-28',205]),null);
});
test('Full and partial sales preserve cumulative return and report closed positions',()=>{
 for(const qty of [0,50,100]){
   const a=book('2027-01-01',120,[tx('buy','2026-01-01',100,100),...(qty?[tx('sell','2027-01-01',qty,120)]:[])]);
   const r=a.summary();approx(r.value,(100-qty)*120);approx(r.cost,(100-qty)*100);approx(r.invested,10000);
   approx(r.profit,2000);approx(r.roi,20);approx(r.xirr,20);assert.equal(r.closed.length,qty===100?1:0);
   if(qty===100)approx(r.closed[0].profit,2000)
 }
});
test('Chronological FIFO, split ratios, holdings across brokers, FX attribution and net dividends',()=>{
 const a=book('2027-01-01',70,[
    tx('buy','2026-01-01',10,100,{fx:30,time:'11:00',fee:1}),
    tx('opening','2026-01-01',10,90,{fx:28,time:'10:00'}),
    tx('split','2026-04-01',0,0,{fx:30,ratio:2}),
    tx('sell','2026-08-01',20,60,{fx:32,fee:2,tax:1}),
    tx('dividend','2026-08-02',0,0,{fx:31,amount:12,fee:1,tax:1}),
    tx('sell','2027-01-02',20,110,{fx:32}),
    tx('buy','2026-03-10',1,10,{assetId:'b'})
 ],{currency:'USD',market:'US',quoteFx:33});
 a.s.stockPortfolio.assets.push({...a.asset,id:'b',account:'account2',currency:'TWD',market:'TW',quoteFx:1,quotePrice:12});
 const r=a.summary();
 approx(r.fxGain,900*(32-28)+1001*(33-30));
 approx(r.realized,1197*32-900*28);approx(r.unrealized,20*70*33-1001*30+2);
 approx(r.profit,r.realized+r.unrealized+310);approx(r.fees,30+96+62);
 approx(r.value,46212);approx(r.recovered,1197*32);approx(r.dividends,310);
 assert.equal(r.years[0].profit,null);
});
test('Snapshot idempotence, daily revisions, sibling data, stale tabs, dirty input and safe restore',()=>{
 const a=book('2026-01-01',100,[tx('buy','2026-01-01',1,100)]);
 const saved=JSON.stringify(a.s.stockPortfolio);
 assert(a.record());assert.equal(saved,JSON.stringify(a.s.stockPortfolio));
 assert.equal(a.writes(),1);assert(!a.record());assert.equal(a.writes(),1);
 assert.equal(a.s.sm79.invest83.history.length,1);assert(a.s.sm79.untouched);assert.deepEqual(a.s.sm79.invest83.goals,[100]);
 a.asset.quotePrice=110;assert(a.record());assert.equal(a.s.sm79.invest83.history.length,1);
 assert.equal(a.s.sm79.invest83.history[0].value,110);
 a.move('2026-01-02',121);ctx.SalaryMateShell={fresh8:()=>false};assert(!a.record());delete ctx.SalaryMateShell;
 ctx.document={querySelector:()=>true};assert(!a.record());delete ctx.document;
 assert(a.record());assert.equal(a.s.sm79.invest83.history.length,2);approx(a.summary().twr,10);
 a.s.stockPortfolio.transactions[0].note='changed';assert(!a.record());assert.equal(a.summary().history.length,2);
 a.s.stockPortfolio.transactions[0].quantity=2;
 assert.equal(a.summary().history.length,1);assert.equal(a.summary().excluded,1);
 assert.equal(a.summary().twr,null);assert(a.record());assert.equal(a.s.sm79.invest83.history.length,2);
 const backup=JSON.parse(JSON.stringify(a.s));
 for(const view of [5,6,7]){
   const api={...a.api,state:()=>backup,view};
   const r=summary(api);assert.equal(r.value,242);assert.equal(r.history.length,1);assert(!capture(api))
 }
});
test('Missing quotes imply cost estimate, no unearned performance, no unaudited snapshots',()=>{
 for(const extra of [{quotePrice:null},{quotePrice:0},{quoteDate:'2026-04-30'},{currency:'USD',quoteFx:0},{currency:'USD',quoteFxDate:'2026-04-30'}]){
   const a=book('2026-04-28',125,[tx('buy','2026-01-01',10,100),tx('dividend','2026-04-29',0,0,{amount:40})],extra);
   const r=a.summary();assert.equal(r.estimated,1);assert.equal(r.value,1000);assert.equal(r.dividends,0);
   for(const k of ['profit','unrealized','xirr','drawdown','twr','roi','fxGain'])assert.equal(r[k],null,k)
 }
 const a=book('2026-04-28',125,[tx('buy','2026-01-01',10,100)],{quoteDate:'2026-04-20'});
 assert.equal(a.summary().stale,1);assert.equal(a.summary().value,1250);
 assert(!book('2026-04-28',70,[]).record());
 assert(!book('2026-04-28',70,[tx('buy','2026-04-29',10,50)]).record());
 for(const bad of [tx('sell','2026-01-01',1,1),tx('buy','2026-02-29',1,1),tx('buy','2026-01-01',1,1,{assetId:'unknown'})]){
   const b=book('2026-01-01',1,[bad]);assert(b.summary().invalid);assert(!b.record())
 }
});
test('TWR and drawdown use snapshots and observed flow boundaries, annual totals honor year end',()=>{
 const a=book('2026-12-30',100,[tx('buy','2026-01-01',1,100)]);
 a.record();a.move('2026-12-31',110);a.record();
 a.move('2027-01-01',100);a.s.stockPortfolio.transactions.push(tx('buy','2027-01-01',1,90));
 a.record();a.move('2027-01-02',90);a.s.stockPortfolio.transactions.push(tx('dividend','2027-01-02',0,0,{amount:4}));a.record();
 const r=a.summary();
 approx(r.twr,(1.1*1*.92-1)*100);approx(r.drawdown,-8);approx(r.years[0].profit,-16);approx(r.years[1].profit,10);approx(r.years[0].months[0].profit,-16);approx(r.years[0].twr,-8);assert.equal(r.lots[1].days,1);
 const omit=i=>r.history.filter((_,j)=>i!==j);
 assert.equal(linked(omit(1),r.daily).twr,null);
 assert.equal(linked(omit(2),r.daily).drawdown,null);
 assert.equal(linked([r.history[0]],r.daily).twr,null);
});
test('Real dialog callbacks switch chart/range, avoid HTML injection, no empty account write',()=>{
 const button={dataset:{perfRange:'1'},setAttribute(k,v){this[k]=v}},control={},el={},points={querySelector:()=>null,insertAdjacentHTML(p,s){this.html=s}};
 const main={querySelectorAll:()=>[button],querySelector:s=>s==='.perf83-output'?el:s==='.perf83-points'?points:control};
 const dialog=()=>({querySelector:()=>main});
 const a=book('2026-12-31',120,[tx('buy','2026-01-01',10,100),tx('sell','2026-12-31',10,120)],{symbol:'<test>'});
 const api={...a.api,dialog,esc:s=>s.replace(/</g,'&lt;')};
 open(api);assert(!main.innerHTML.includes('<test>'));assert(main.innerHTML.includes('&lt;test>'));
 button.onclick();assert.equal(button['aria-pressed'],'true');
 for(const value of ['profit','growth','value','dividends']){
   control.onchange({target:{value}});
   assert.match(el.innerHTML,/<svg/);assert(!el.innerHTML.includes('NaN'));assert.match(points.html,/2026-12-31/)
 }
 const empty=book('2026-01-01',1,[]);
 open({...empty.api,dialog});assert.match(main.innerHTML,/還沒有/);assert.equal(empty.writes(),0);
});
