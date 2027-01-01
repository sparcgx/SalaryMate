import {setup,template,wait,raw} from './environment.mjs';
import {now,history} from './engine.mjs';
import assert from 'node:assert/strict';
export const select=(action,val)=>'[data-sm873="'+action+'"]'+(val==null?'':'[data-val="'+val+'"]');
export async function pick(p,v){
 const controls=v===7?['[data-nav="portfolio"]','[data-nav="portfolio:signals"]']:v===6?['.nav-tab[data-tab="portfolio"]','[data-port-sub="signals"]']:['.tab-btn[data-tab="investment"]','[data-stock="tab"][data-id="insights"]'];
 for(const s of controls){await p.evaluate(s=>document.querySelector(s).click(),s);await wait(p)}
}
export async function finished(p){
 await p.locator('.sm873-market[aria-busy=false]').waitFor();
 await wait(p);
}
export function fixture(){
 const s=structuredClone(template),p=s.stockPortfolio;
 const a=p.assets[0];a.name='台積電';a.quoteDate='2026-12-31';a.account='隱私測試帳戶';a.quotePrice=100;
 p.assets.push({...a,id:'tw2',account:'B'},{...a,id:'tw3',symbol:'0050',name:'元大台灣50',account:'B',quotePrice:150},{...a,id:'us',market:'US',currency:'USD',symbol:'AAPL',name:'Apple',quotePrice:200,quoteFx:33,quoteFxDate:a.quoteDate});
 p.transactions.push({...p.transactions[0],id:'t9',assetId:'tw2',quantity:5},{...p.transactions[0],id:'t10',assetId:'tw3',quantity:5});
 s.sm79??={};s.sm79.invest87??={};s.sm79.invest87.alerts=[{id:'settings',deviation:5,concentration:70,stale:5}];
 return s;
}
export async function start(browser,v,seed=fixture(),before){
 const app=await setup(browser,v,seed,{width:1366,height:940});
 const {p}=app;
 await p.clock.setFixedTime(new Date(now));
 await before?.(app);
 const calls=[],mode={value:'normal'};
 await p.route(/\/stocks\/(?:portable\/)?history(?:\?|$)/,async route=>{
   const req=route.request(), headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const info=req.postDataJSON();calls.push({info,method:req.method(),query:new URL(req.url()).search});
   const {market,symbol}=info;
   const h=history(mode.value==='short'?21:180,i=>symbol==='2330'?100+i/10+Math.sin(i*.9)*1.85:95+i*.15+Math.sin(i/2)*.9,market);
   h.symbol=symbol;
   h.bars.at(-4).nonComparable=market==='TW';
   h.source=market==='US'?'Nasdaq · 測試行情':'TWSE · 測試行情';
   if(mode.value==='gap')h.bars.splice(-7,1);
   if(mode.value==='extreme')h.bars.at(-3).close*=0.5;
   if(mode.value==='stale')h.bars.pop();
   if(mode.value==='unsafe'){h.sourceUrl='javascript:alert(1)';h.source='<img src=x onerror="alert(2)">';}
   if(mode.value==='invalid')h.symbol='BAD';
   if(mode.value==='slow'&&symbol==='0050')await new Promise(r=>setTimeout(r,370));
   if(mode.value==='partial')h.partial=true;
   await route.fulfill({headers,json:{history:h,errors:[]}}).catch(()=>{});
 });
 await pick(p,v);
 if(seed.stockPortfolio.assets.length)await finished(p);
 return {...app,calls,mode,baseline:await raw(p)};
}
export const chart=async p=>p.locator('[data-plot873]').evaluate(e=>({n:+e.getAttribute('aria-valuemax'),i:+e.getAttribute('aria-valuenow'),label:e.getAttribute('aria-valuetext'),lines:e.querySelectorAll('.sm873-curve').length,
 bad:/NaN|Infinity|undefined/.test(e.innerHTML),parts:e.querySelector('.sm873-close .sm873-curve')?.getAttribute('d').split('M').length-1}));
export function unchanged(a,b){
 for(const k of ['records','investmentRecords','stockPortfolio','yearEndEstimates','salaryAdjustments','futureField','companies','overtimeLogs','leaveRecords'])assert.deepEqual(a?.[k],b?.[k],k);
}
