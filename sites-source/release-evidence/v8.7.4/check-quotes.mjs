import {readFile,writeFile}from'node:fs/promises';
import {resolve}from'node:path';
import {pathToFileURL}from'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(resolve('runner.cjs'))('playwright-core');
import {directory,buildHash} from '../../tests/.qa-v874/environment.mjs';
import assert from 'node:assert/strict';
const origin='https://salarymate.sparcgx2420.chatgpt.site',app=origin+'/dev/v5.0.0-dev.2/';
const qa=directory+'/',offline=pathToFileURL(resolve(process.argv[2])).href;
assert.equal(buildHash,'b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1');
const strict=process.argv.includes('--as-tested');
const snap=JSON.parse(await readFile(new URL('./results.json',import.meta.url),'utf8')).measurements.expected;
const old={quotes:Object.entries(snap).map(([symbol,q])=>({...q,symbol,market:q.currency==='USD'?'US':'TW'}))};
const wanted=old.quotes.map(({market,symbol,currency})=>({market,symbol,currency}));
const results=[];
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
for(const source of ['web','file'])for(const view of [5,6,7]){
 const ctx=await browser.newContext({timezoneId:'Asia/Taipei',locale:'zh-TW',serviceWorkers:'block',viewport:{width:view===5?390:view===6?768:1440,height:880}});
 const calls=[],issues=[],responses=[],errors=[];
 let enabled=false;
 const res={source,view,calls,responses,issues,errors,strict};
 results.push(res);
 try{
  await ctx.addInitScript(()=>{
   if(window!==top)return;
   const get=Storage.prototype.getItem.bind(localStorage);
   window.qaLedger=()=>get('salarymate_v5_full_state');
   localStorage.setItem('salarymate_ui_intro_72','1');localStorage.setItem('salarymate_v5_language','zh');
  });
  await ctx.route('**/*',async route=>{
   const r=route.request(),url=r.url(),u=new URL(url);
   const serve=()=>route.continue();
   if(url.startsWith(app)&&r.method()==='GET')return serve();
   if(url.startsWith('file:')&&r.method()==='GET')return route.continue();
   if(!enabled)return route.abort();
   if(u.origin===origin&&/\/api\/stocks\/(?:portable\/)?(?:quotes|lookup|sessions)$/.test(u.pathname)){
     if(r.method()==='OPTIONS')return serve();
     const raw=r.postData()||'';
     if(r.method()!=='POST'||/account|quantity|price|shares|qa-secret|fake|NEWID/i.test(raw)){issues.push('unexpected payload');return route.abort()}
     const payload=r.postDataJSON(),items=payload.instruments||(payload.symbol?[payload]:[]);
     if(items.some(x=>!wanted.some(t=>t.market===x.market&&t.symbol===x.symbol))){issues.push('unexpected symbol');return route.abort()}
     calls.push([u.pathname,items.map(x=>x.symbol)]);
     return serve();
   }
   if(u.hostname==='ws.api.cnyes.com'&&r.method()==='GET'&&!/account|quantity|shares|qa-secret|fake|NEWID/i.test(url)){
     calls.push(['cnyes',decodeURIComponent(u.pathname).split('/').at(-1).split(',').map(a=>a.split(':')[1])]);
     return route.continue();
   }
   return route.abort();
  });
  const p=await ctx.newPage();p.setDefaultTimeout(30000);
  p.on('pageerror',e=>errors.push(e.message.slice(0,118)));
  p.on('response',r=>{if(enabled&&r.request().method()!=='OPTIONS'&&/cnyes.com|\/stocks\/(?:portable\/)?(?:lookup|quotes)/.test(r.url()))responses.push([new URL(r.url()).hostname,r.status()])});
  await p.goto((source==='web'?app:offline)+'?ui=v'+view,{waitUntil:'domcontentloaded',timeout:75000});
  await p.waitForFunction(v=>window.SM79api?.view===v&&window.SMTools872?.ready(),view);
  assert.equal(await p.evaluate(()=>SalaryMateMarket.version),'8.7.4');
  const before=await p.evaluate(()=>qaLedger());
  enabled=true;
  const info=await p.evaluate(async ({v,wanted})=>{
    const list=wanted.map((a,i)=>({...a,id:'qa-'+i,account:'qa-secret',quotePrice:11}));
    list.push({...list[1],id:'qa-second'},{...list[1],id:'qa-manual',symbol:'NEWID',priceUpdateMode:'manual'});
    const start=performance.now(),one=()=>v===5?SalaryMateStockServices.fetchQuotes(list):SalaryMateMarket.fetchQuotes(list);
    const [a,b]=await Promise.all([one(),one()]);
    const data=v===5?a.quotes:Object.values(a.quotes);
    return {ms:Math.round(performance.now()-start),errors:a.errors?.length,fx:v===5?a.fx?.rate:a.fx.USD?.rate,
       independent:a.quotes!==b.quotes,prices:data.map(d=>[d.symbol,d.price,d.date,d.source]),unchanged:list.every(d=>d.quotePrice===11)};
  },{v:view,wanted});
  enabled=false;Object.assign(res,info);
  assert.equal(info.unchanged,true);assert.ok(info.fx>0);
  assert.equal(info.prices.length,wanted.length);
  for(const q of old.quotes){
    const found=info.prices.filter(x=>x[0]===q.symbol);
    assert.equal(found.length,1,q.symbol);
    assert.ok(Number.isFinite(found[0][1])&&found[0][1]>0);
    assert.match(found[0][2],/^\d{4}-\d{2}-\d{2}$/);
    if(strict){assert.equal(found[0][2],q.date,q.symbol);assert.equal(found[0][1],q.price,q.symbol)}
  }
  assert.equal(before,await p.evaluate(()=>qaLedger()));
  assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
  assert.equal(calls.filter(c=>c[0]==='cnyes'||c[0].endsWith('quotes')).length>0,true);
  assert.equal(calls.filter(c=>c[0]==='cnyes').length<=1,true);
  assert.equal(calls.filter(c=>c[0].endsWith('quotes')).length<=1,true);
  res.passed=true;
  console.log('PASS',source,view,info.ms,info.prices.length,JSON.stringify(calls));
 }catch(e){console.log('FAIL',source,view,e.message.slice(0,224),JSON.stringify(res).slice(0,830));process.exitCode=1}
 finally{await ctx.close()}
}
}finally{
 await browser.close();
 await writeFile(qa+'production-quotes-ui.json',JSON.stringify(results,null,1));
}
