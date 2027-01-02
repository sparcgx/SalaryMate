import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {key,buildHash,wait,directory} from '../../tests/.qa-v874/environment.mjs';
import {fixture,chart,pick,finished,select,unchanged} from '../../tests/.qa-v874/scenario.mjs';
import {near,independent} from '../../tests/.qa-v874/engine.mjs';
const {chromium}=createRequire(resolve('runner.cjs'))('playwright-core');
const origin='https://salarymate.sparcgx2420.chatgpt.site',app=origin+'/dev/v5.0.0-dev.2/';
const qa=directory+'/',offline=pathToFileURL(resolve(process.argv[2])).href;
// Fetch the comparison data directly, independently of the hosted service.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createPriceHistory} from '../../server/price-history.mjs';
assert.equal(buildHash,'b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1');
async function readPublic(url,_ttl,opts){
  const u=new URL(url);
  assert.ok(u.protocol==='https:'&&['www.tpex.org.tw','www.twse.com.tw'].includes(u.hostname));
  const args=['-fsSL','--proto','=https','--proto-redir','=https','--max-time','18','--retry','1',
              '-H','Accept: application/json','-A','SalaryMate/5.2 stock-records','-e',opts.headers.referer,url];
  const {stdout}=await promisify(execFile)(process.platform==='win32'?'curl.exe':'curl',args,{maxBuffer:2097152});
  return JSON.parse(stdout);
}
const ref=await createPriceHistory(readPublic)({market:'TW',symbol:'6488'},true);
assert.equal(ref.partial,false);
assert.equal(ref.expectedDate,ref.bars.at(-1).date);
const expected=independent(ref.bars.map(b=>b.close));
const results=[];
assert.equal(ref.source,'TPEx 每日收盤');
assert.equal(ref.bars.length,180);
const example=fixture();
for(const a of example.stockPortfolio.assets)if(a.symbol==='2330'){a.symbol='6488';a.name='環球晶'}
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
for(const source of ['web','file'])for(const view of [5,6,7]){
 const touch=view!==7;
 const ctx=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block',viewport:touch?{width:view===5?390:768,height:view===5?844:1024}:{width:1440,height:960},hasTouch:touch,isMobile:touch});
 const calls=[],issues=[],errors=[],statuses=[],calendars=[];
 await ctx.addInitScript(({key,example})=>{
  if(window!==top)return;
  const original=Storage.prototype.getItem.bind(localStorage);
  window.qaRead=()=>JSON.parse(original(key));
  localStorage.setItem(key,JSON.stringify(example));
  localStorage.setItem('salarymate_ui_intro_72','1');
  localStorage.setItem('salarymate_v5_language','zh');
 },{key,example});
 await ctx.route('**/*',async route=>{
   const req=route.request(),url=req.url(),u=new URL(url);
   if(req.method()==='GET'&&(url.startsWith(app)||url.startsWith('file:')))return route.continue();
   if(u.origin===origin&&/\/api\/stocks\/(?:portable\/)?sessions$/.test(u.pathname)){
     if(req.method()==='OPTIONS')return route.continue();
     if(req.method()!=='POST'||u.search||Object.keys(req.postDataJSON()).length){issues.push('unexpected calendar request');return route.abort()}
     calendars.push('sessions');return route.continue();
   }
   if(u.origin===origin&&/\/api\/stocks\/(?:portable\/)?history$/.test(u.pathname)){
     if(req.method()==='OPTIONS')return route.continue();
     const payload=req.postDataJSON();
     if(req.method()!=='POST'||u.search!=='?range=120'||Object.keys(payload).sort().join(',')!=='market,symbol'||payload.market!=='TW'||payload.symbol!=='6488'){
       issues.push('unexpected payload');return route.abort();
     }
     calls.push('service');
     return route.continue();
   }
   if(u.origin==='https://api.finmindtrade.com'&&u.pathname==='/api/v4/data'){
     if(req.method()==='OPTIONS')return route.continue();
     const q=u.searchParams;
     const pair=q.get('dataset')+':'+q.get('data_id');
     if(req.method()!=='GET'||[...q.keys()].sort().join(',')!=='data_id,dataset,start_date'||!/^\d{4}-\d\d-\d\d$/.test(q.get('start_date'))){issues.push('unexpected fallback request');return route.abort()}
     if(['TaiwanStockPrice:TAIEX','USStockPrice:SPY'].includes(pair)){calendars.push(pair);return route.continue()}
     // Isolate the automatic 14-day quote update, tested separately. Only
     // the 295-day analysis request is allowed through in this experiment.
     const age=(Date.now()-Date.parse(q.get('start_date')))/86400000;
     if(age>12&&age<16&&['TaiwanStockPrice:6488','TaiwanStockPrice:0050','USStockPrice:AAPL'].includes(pair))return route.abort();
     if(age<293||age>297){issues.push('unexpected lookback');return route.abort()}
     if(pair!=='TaiwanStockPrice:6488'){issues.push('unexpected series');return route.abort()}
     calls.push('finmind');return route.continue();
   }
   return route.abort();
 });
 const p=await ctx.newPage();p.setDefaultTimeout(48000);
 p.on('pageerror',e=>errors.push(e.message.slice(0,125)));
 p.on('response',r=>{if(r.request().method()!=='OPTIONS'&&/\/history\?|finmindtrade.com\/api\/v4\/data\?.*data_id=6488/.test(r.url()))statuses.push(r.status())});
 await p.goto((source==='web'?app:offline)+'?ui=v'+view,{waitUntil:'domcontentloaded',timeout:90000});
 await p.waitForFunction(v=>window.SM79api?.view===v&&window.SMTools872?.ready(),view);
 const before=await p.evaluate(()=>qaRead());
 await pick(p,view);await finished(p);
 const {history:h,result:r}=await p.evaluate(()=>SalaryMateInsights.cached(SM79api.state().stockPortfolio.assets.find(a=>a.symbol==='6488'))||{});
 if(!r?.bars?.length||r.status!=='ready')console.log('Unavailable',calls,statuses,errors,issues,(await p.locator('.sm873-market').innerText()).slice(0,474));
 assert.equal(r?.status,'ready');
 assert.equal(h.symbol,'6488');assert.equal(h.market,'TW');assert.equal(h.currency,'TWD');assert.equal(h.adjustment,'unadjusted');
 assert.equal(r.expectedDate,ref.expectedDate);assert.equal(r.asOf,ref.expectedDate);
 assert.equal(r.bars.length,180);assert.equal(h.partial,false);
 assert.deepEqual(r.bars.map(b=>[b.date,b.close]),ref.bars.map(b=>[b.date,b.close]));
 const label=await p.locator('.sm873-source').first().innerText();
 if(process.argv.includes('--primary'))assert.equal(h.via,'service');
 if(h.via==='finmind'){
  assert.deepEqual(calls,['service','finmind']);assert.match(label,/FinMind.*備援來源/);
 }else{
  assert.deepEqual(calls,['service']);assert.match(label,/TPEx/);
 }
 assert.equal(statuses.at(-1),200);
 for(const[k,v]of Object.entries(expected))near(r.metrics[k],v);
 assert.equal(Object.keys(expected).length,15);
 await p.locator(select('range',120)).first().click();await wait(p);assert.equal((await chart(p)).n,120);
 await p.locator(select('mode','drawdown')).first().click();await wait(p);assert.match((await chart(p)).label,/回落/);
 unchanged(before,await p.evaluate(()=>qaRead()));
 assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
 assert.equal(await p.evaluate(()=>localStorage.getItem('salarymate_public_closes_873')),null);
 results.push({source,view,buildHash,symbol:h.symbol,asOf:r.asOf,route:h.via,label:h.source,matchedCloses:r.bars.length,compared:Object.keys(expected).length,status:r.status,chart:120,ledgerUnchanged:true,calls,statuses,calendars,passed:true});
 console.log('PASS',source,view,h.source,calls.join(','),statuses.join(','),r.bars.length,r.asOf);
 await ctx.close();
}
await writeFile(qa+'production-otc.json',JSON.stringify(results,null,2));
}finally{await browser.close()}
