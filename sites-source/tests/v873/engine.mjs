import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../../releases/web/v8.7.3/SalaryMate.html',import.meta.url),'utf8');
const src=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
const start=src.lastIndexOf('(function (root) {',src.indexOf('const BASE_CALENDARS = {'));
const end=src.indexOf('/* SalaryMate v8.7.3 · 智慧分析共用介面');
assert.ok(start>0&&end>start);
const script=new vm.Script(src.slice(start,end),{filename:'packaged-analysis.js'});
export const now=Date.parse('2027-01-02T02:00:00Z');
export function runtime(fetch,storage=new Map()){
  const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const ctx={window:{localStorage},console,navigator:{onLine:true},fetch,AbortController,setTimeout,clearTimeout};
  script.runInNewContext(ctx);
  const si=ctx.window.SalaryMateInsights;
  assert.equal(si.version,'8.7.3');
  return {si,ctx,storage};
}
export const {si}=runtime();
export const asset={market:'US',symbol:'AAPL',currency:'USD'};
export function history(n=180,price=i=>100+Math.sin(i)*1.5+.07*i,market='US'){
  const days=[],closed=si._test.BASE_CALENDARS[market]['2026'].closed;
  for(let t=Date.UTC(2026,11,31);days.length<n;t-=86400000){
    const d=new Date(t),date=d.toISOString().slice(0,10);
    if(d.getUTCDay()!==6&&d.getUTCDay()!==0&&!closed.includes(date.slice(5)))days.unshift(date);
  }
  return {...(market==='US'?asset:{market:'TW',symbol:'2330',currency:'TWD'}),
    bars:days.map((date,i)=>({date,close:price(i)})),expectedDate:'2026-12-31',
    adjustment:'unadjusted',source:'測試日收盤',sourceUrl:'',partial:false,fetchedAt:new Date(now).toISOString()};
}
export const take=h=>si.analyze(h,{now});
export function near(actual,expected,eps=1e-8){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<eps,actual+' != '+expected);
}
export const response=h=>({ok:true,json:async()=>({history:h,errors:[]})});
export function independent(prices){
  const size=prices.length, end=prices.at(-1), mean=a=>a.reduce((n,p)=>n+p)/a.length;
  const changes=prices.slice(1).map((n,i)=>n-prices[i]);
  let totalGain=0,totalLoss=0;
  for(let i=0;i<changes.length;i++){
    const d=changes[i];
    // Explicit weights instead of the iterative smoother in the application.
    const weight=(13/14)**(changes.length-1-Math.max(13,i));
    if(d>0)totalGain+=weight*d;else totalLoss-=weight*d;
  }
  let m=0,s=0,k=0;
  for(let i=size-20;i<size;i++){
    const x=Math.log(prices[i])-Math.log(prices[i-1]);
    const previous=x-m;m+=previous/++k;s+=previous*(x-m);
  }
  const window=prices.slice(-60);
  let dd=0;
  for(let i=0;i<60;i++)for(let j=i;j<60;j++){
    dd=Math.min(dd,(window[j]-window[i])*100/window[i]);
  }
  const change=(v,b)=>(v-b)*100/b;
  const sma20=mean(prices.slice(-20)),sma60=mean(window);
  return {price:end,sma20,sma60,volatility:Math.sqrt(s/19)*Math.sqrt(252)*100,
    maxDrawdown:dd,currentDrawdown:change(end,Math.max(...window)),
    rsi:totalGain+totalLoss===0?50:100-100*totalLoss/(totalGain+totalLoss),
    slope:change(sma20,mean(prices.slice(-25,-5))),spread:change(sma20,sma60),
    distance20:change(end,sma20),distance60:change(end,sma60),
    ...Object.fromEntries([1,5,20,60].map(n=>['change'+n,change(end,prices.at(-n-1))]))};
}
