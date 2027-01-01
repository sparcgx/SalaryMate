import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,directory,wait,diagnostic,same,raw,buildHash,target,desktop} from './environment.mjs';
import {start,pick,fixture,select,chart,unchanged,finished} from './scenario.mjs';
const browser=await launch();
const report={buildHash,target,checks:[],errors:[],performance:[]};
const local='salarymate_public_closes_873';
try{
 for(const v of [5,6,7]){
  const {p,ctx,id,errors,calls,mode,baseline}=await start(browser,v);
  let step='';
  const check=label=>{report.checks.push([v,label]);step=label};
  const click=(a,val)=>p.locator(select(a,val)).first().click();
  const choose=(a,val)=>p.locator(select(a)).selectOption(val);
  const text=s=>p.locator(s).innerText();
  const storage=()=>p.evaluate(key=>localStorage.getItem(key),local);
  const status=async good=>{await finished(p);assert.equal(await p.locator('.sm873-call[data-signal]').count(),good?1:0)};
  try{
   assert.equal(await p.evaluate(()=>SalaryMateInsights.version),'8.7.3');
   assert.equal(await p.locator(select('asset')+' option').count(),3);
   assert.equal(await p.locator('.sm873 .v5-control-icon').count(),0);
   assert.equal(await storage(),null);
   assert.equal(calls.length,1);
   await status(true);
   assert.equal((await chart(p)).n,60);
   check('first selection is the only history request');
   const holding=await text('.sm873-position');
   assert.match(holding,/15 股/);assert.match(holding,/66.67%/);assert.match(holding,/70%/);assert.match(holding,/未超過/);
   assert.match(holding,/同日收盤不同/);
   assert.match(await text('[data-stress873]'),/NT\$150/);
   await click('shock',20);assert.match(await text('[data-stress873]'),/NT\$300.*13\.33%/s);
   check('two accounts, personal threshold and 20% scenario');
   const plot=p.locator('[data-plot873]');
   await click('range',120);await wait(p);
   const first=await chart(p);assert.equal(first.n,120);assert.equal(first.lines,3);assert.equal(first.bad,false);
   await plot.focus();await plot.press('Home');assert.equal((await chart(p)).i,1);
   await plot.press('ArrowRight');assert.equal((await chart(p)).i,2);
   await plot.press('End');assert.equal((await chart(p)).i,120);
   await plot.hover({position:{x:119,y:105}});assert.ok((await chart(p)).i<100);
   await click('line',20);assert.equal((await chart(p)).lines,2);
   await click('line',60);assert.equal((await chart(p)).lines,1);
   await click('mode','drawdown');assert.match((await chart(p)).label,/回落/);
   await click('range',20);assert.equal((await chart(p)).n,20);
   await click('mode','price');await click('line',20);await click('line',60);await click('range',60);
   assert.equal(calls.length,1);assert.equal((await chart(p)).lines,3);
   check('20/60/120, keyboard, pointer, curve controls, drawdown and zero extra requests');
   await choose('other','US:AAPL');await p.waitForFunction(()=>document.querySelector('.sm873-comp')?.innerText.includes('Nasdaq'));
   assert.equal(calls.length,2);assert.match(await text('.sm873-comp'),/USD/);
   await choose('asset','US:AAPL');await status(true);
   assert.equal(await p.locator(select('other')).inputValue(),'TW:2330');
   await click('uncompare');assert.equal(await p.locator('.sm873-comp').count(),0);
   await choose('asset','TW:2330');assert.equal(calls.length,2);
   check('explicit comparison, swap, per-instrument currency and cache reuse');
   await click('local');assert.doesNotMatch(await storage(),/隱私測試帳戶|tw1|portfolio|quantity|companyId/i);
   assert.equal(JSON.parse(await storage()).entries.length,2);
   check('opt-in public price cache only');
   mode.value='slow';await choose('asset','TW:0050');await choose('asset','TW:2330');await status(true);
   await p.waitForTimeout(430);assert.match(await text('.sm873-symbol'),/2330/);
   check('cancelled slow selection cannot overwrite the next instrument');
   for(const value of ['short','gap','extreme','partial','stale','invalid']){
     mode.value=value;
     await click('refresh');await status(false);
     const item=await chart(p);
     assert.ok(!item.bad);
     if(value==='gap'||value==='extreme')assert.ok(item.parts>1);
     if(value==='short'){assert.equal(item.n,21);assert.match(await text('.sm873-caption'),/僅有 21 筆/)}
     if(value==='invalid')assert.match(await text('.sm873-paused'),/不符/);
     check(value+' holds direction');
   }
   mode.value='unsafe';await click('refresh');await status(true);
   assert.equal(await p.locator('.sm873-source :is(img,a)').count(),0);
   check('escape source labels and block untrusted links');
   mode.value='normal';await click('refresh');await status(true);
   await ctx.setOffline(true);
   await p.waitForFunction(()=>!navigator.onLine&&!document.querySelector('.sm873-call[data-signal]'));
   assert.match(await text('.sm873-status'),/離線/);assert.equal((await chart(p)).n,60);
   await p.evaluate(()=>SalaryMateInsights._test.memo.clear());
   const disk=await p.evaluate(()=>SalaryMateInsights.cached(SM79api.state().stockPortfolio.assets[0])?.disk);
   assert.equal(disk,true);
   await ctx.setOffline(false);await p.waitForFunction(()=>navigator.onLine&&document.querySelector('.sm873-call[data-signal]'));
   await click('local');assert.equal(await storage(),null);
   check('offline pause, cold persisted chart, reconnect and local deletion');
   await p.evaluate(()=>document.documentElement.toggleAttribute('data-private12',true));
   assert.equal(await plot.isVisible(),false);
   await p.evaluate(()=>document.documentElement.toggleAttribute('data-private12',false));
   await wait(p);assert.equal(await plot.isVisible(),true);
   check('numeric privacy mask');
   const perf=await p.evaluate(()=>{
    const range=(n)=>document.querySelector('[data-sm873="range"][data-val="'+n+'"]').click();
    const a=SM79api.state().stockPortfolio.assets[0],d=SalaryMateInsights.cached(a),durations=[];
    const start=performance.now();
    for(let i=0;i<125;i++)if(SalaryMateInsights.cached(a).result!==d.result)throw Error('cache missed');
    const warm=(performance.now()-start)/125;
    for(let n=0;n<36;n++){
     const t=performance.now();range([20,120,60][n%3]);
     document.querySelector('[data-plot873]').getBoundingClientRect();
     durations.push(performance.now()-t);
    }
    durations.sort((a,b)=>a-b);
    return {warm,median:durations[18],p95:durations[34],max:durations[35]};
   });
   report.performance.push({v,...perf});
   assert.ok(perf.median<150&&perf.warm<15,'possible cache or rendering regression');
   check('warm read and 36 range switches');
   await click('detail');
   await p.locator('dialog[open]').first().waitFor();
   assert.match(await text('dialog[open]'),/2330|台積電/);
   await p.keyboard.press('Escape');await wait(p);
   check('individual stock detail stays available');
   await same(p,id,v);
   unchanged(await raw(p),baseline);
   for(const {method,info,query} of calls){
    assert.equal(method,'POST');assert.deepEqual(Object.keys(info).sort(),['market','symbol']);assert.equal(query,'?range=120');
   }
   assert.deepEqual(errors,[]);
   const issues=await p.evaluate(()=>window.issues.filter(s=>s.includes('history')));
   assert.deepEqual(issues,[]);
   check('ledger immutability, API privacy, interface and CSP');
   console.log(target,v,'pass',calls.length,perf);
  }catch(e){
   report.errors.push({v,after:step,message:e.stack?.slice(0,850),errors});console.error('FAIL',v,step,e.message.slice(0,325));
   await diagnostic(p,'signals-fail-'+v);
  }finally{await ctx.close()}
 }
}finally{
 await browser.close();
 await writeFile(join(directory,'signals.json'),JSON.stringify(report,null,2)+'\n');
 if(report.errors.length||report.performance.length!==3)process.exitCode=1;
}
