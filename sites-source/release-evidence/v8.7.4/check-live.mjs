// Optional hosted verification while v8.7.4 is live and 2330 and AAPL
// have a complete, current history. Uses a disposable synthetic ledger.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {key,buildHash,wait,directory} from '../../tests/.qa-v874/environment.mjs';
import {fixture,chart,pick,finished,select,unchanged} from '../../tests/.qa-v874/scenario.mjs';
const {chromium}=createRequire(resolve('runner.cjs'))('playwright-core');
const origin='https://salarymate.sparcgx2420.chatgpt.site', app=origin+'/dev/v5.0.0-dev.2/';
const qa=directory+'/', offline=pathToFileURL(resolve(process.argv[2])).href;
const example=fixture(), cache='salarymate_public_closes_873';
const results=[];
assert.equal(buildHash,'b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1');
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
for (const source of ['web','file'])for (const view of [5,6,7]){
 const touch=view!==7;
 const ctx=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block',viewport:touch?{width:view===5?390:768,height:view===5?844:1024}:{width:1440,height:960},hasTouch:touch,isMobile:touch});
 const calls=[],errors=[],issues=[],res={source,view,touch,buildHash,calls,errors};
 results.push(res);
 try{
  await ctx.addInitScript(({key,example})=>{
   if(window!==top)return;
   window.qaBytes=() => null;
   const original=Storage.prototype.getItem.bind(localStorage);
   window.qaBytes=()=>original(key);
   localStorage.setItem(key,JSON.stringify(example));
   localStorage.setItem('salarymate_ui_intro_72','1');
   localStorage.setItem('salarymate_v5_language','zh');
   window.qaMarker=crypto.randomUUID();
  },{key,example});
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=req.url(),u=new URL(url);
   if(req.method()==='GET'&&url.startsWith(app)){
    return route.continue();
   }
   if(req.method()==='GET'&&url.startsWith('file:'))return route.continue();
   if(u.origin===origin && /\/api\/stocks\/(?:portable\/)?history$/.test(u.pathname)){
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'content-type'};
    if(req.method()==='OPTIONS')return route.continue();
    const payload=req.postDataJSON();
    if(req.method()!=='POST'||u.search!=='?range=120'||Object.keys(payload).sort().join(',')!=='market,symbol'||
     !['TW:2330','US:AAPL'].includes(payload.market+':'+payload.symbol)){
      issues.push('unexpected payload');return route.abort();
    }
    calls.push(payload.symbol);
    return route.continue();
   }
   return route.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(33000);
  p.on('pageerror',e=>errors.push(e.message.slice(0,136)));
  await p.goto((source==='web'?app:offline)+'?ui=v'+view,{waitUntil:'domcontentloaded',timeout:90000});
  await p.waitForFunction(v=>window.SM79api?.view===v&&window.SMTools872?.ready(),view);
  assert.equal(await p.evaluate(()=>window.SalaryMateInsights.version),'8.7.4');
  const stamp=await p.evaluate(()=>window.qaMarker);
  const before=JSON.parse(await p.evaluate(()=>window.qaBytes()));
  const storage=()=>p.evaluate(cache=>localStorage.getItem(cache),cache);
  const click=(n,id)=>p.locator(select(n,id)).first().click();
  const plot=p.locator('[data-plot873]');
  const start=Date.now();
  await pick(p,view); await finished(p);
  await p.locator('.sm873-call[data-signal]').waitFor();
  res.readyMs=Date.now()-start;
  assert.deepEqual(calls,['2330']);
  const info=await p.evaluate(()=>{
    const asset=SM79api.state().stockPortfolio.assets.find(a=>a.symbol==='2330');
    const x=SalaryMateInsights.cached(asset).result;
    return {date:x.asOf,rows:x.bars.length,status:x.status,price:x.metrics?.price,volatility:x.metrics?.volatility,rsi:x.metrics?.rsi,dd:x.metrics?.maxDrawdown};
  });
  assert.equal(info.status,'ready');
  assert.ok(info.rows>=120 && [info.price,info.volatility,info.rsi,info.dd].every(Number.isFinite));
  res.observed=info;
  assert.equal(await storage(),null);
  assert.equal((await chart(p)).n,60);
  await click('range',120);await wait(p);const graph=await chart(p);
  assert.equal(graph.n,120);assert.equal(graph.lines,3);assert.ok(!graph.bad);
  const captured=async tag=>{
   if(source!=='web')return;
   await plot.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await wait(p);
   const box=await plot.boundingBox();
   if(box.width<100||box.y<0||box.y+box.height>p.viewportSize().height)throw new Error('Chart edges outside screen');
   await plot.screenshot({path:qa+'published'+'-'+view+'-'+tag+'.png',animations:'disabled'});
  };
  await captured('price');
  if(touch){
   await plot.scrollIntoViewIfNeeded();
   const b=await plot.boundingBox();
   await p.touchscreen.tap(b.x+b.width*.42,b.y+b.height*.37);
   await wait(p);assert.ok((await chart(p)).i<90);
  }else{
   await plot.focus();await plot.press('Home');assert.equal((await chart(p)).i,1);
  }
  await click('mode','drawdown');assert.match((await chart(p)).label,/回落/);
  await captured('drawdown');
  await click('mode','price');
  await click('shock',20);
  assert.match(await p.locator('[data-stress873]').innerText(),/NT\$300.*13\.33%/s);
  assert.deepEqual(calls,['2330']);
  await p.locator(select('other')).selectOption('US:AAPL');
  await p.waitForFunction(()=>document.querySelector('.sm873-comp')?.innerText.includes('Nasdaq'));
  assert.deepEqual(calls,['2330','AAPL']);
  await click('local');const stored=await storage();
  assert.equal(JSON.parse(stored).entries.length,2);
  assert.doesNotMatch(stored,/隱私測試帳戶|portfolio|quantity|companyId/i);
  await ctx.setOffline(true);
  await p.waitForFunction(()=>!navigator.onLine&&!document.querySelector('.sm873-call[data-signal]'));
  await wait(p);assert.equal((await chart(p)).n,120);assert.match(await p.locator('.sm873-status').innerText(),/離線/);
  await ctx.setOffline(false);
  await p.waitForFunction(()=>navigator.onLine&&document.querySelector('.sm873-call[data-signal]'));
  await click('local');assert.equal(await storage(),null);
  const state=await p.evaluate(()=>({mark:window.qaMarker,view:SM79api.view,data:JSON.parse(window.qaBytes()),width:document.documentElement.scrollWidth-window.innerWidth}));
  assert.equal(state.mark,stamp);assert.equal(state.view,view);assert.ok(state.width<2);
  unchanged(state.data,before);
  assert.deepEqual(issues,[]);assert.deepEqual(errors,[]);
  res.controls=['20% position','120 closes','drawdown',touch?'touch':'keyboard','US comparison','cache privacy','offline pause','reconnect','clear','same UI','ledger preserved'];
  res.passed=true;
  console.log('OK',source,view,info.rows,info.date,res.readyMs,calls.join(','));
 }catch(e){
   res.message=e.stack?.slice(0,483);process.exitCode=1;console.error('FAIL',source,view,res.message,errors,issues,calls);
   const p=ctx.pages()[0];
   if(p)console.log((await p.locator('.sm873').innerText({timeout:1500}).catch(()=>''))?.slice(0,244));
 }finally{await ctx.close()}
}
}finally{
 await writeFile(qa+'production'+'-market-ui.json',JSON.stringify(results,null,2));
 await browser.close();
}

