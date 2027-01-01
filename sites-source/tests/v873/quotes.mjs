// Price refreshes are independent of price-history analysis. Exercise them
// together so a successful quote cannot trigger migration of a legacy ledger.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,directory,setup,raw,legacy,wait,same,target,buildHash} from './environment.mjs';
const report={target,buildHash,checks:[],errors:[]};
const browser=await launch();
const fields=['quotePrice','quoteDate','quoteFx','quoteFxDate','quoteSource','quoteMode',
  'quoteCheckedAt','quoteMarketAt','quoteChange','quoteChangePercent','quotePriceKind',
  'quoteProviderTime','quoteDataState','marketInfo','netAssetValue','navCheckedAt','navStatus'];
const all=(v)=>{
  const s=structuredClone(legacy), p=s.stockPortfolio;
  p.assets.push({...p.assets[0],id:'manual',priceUpdateMode:'manual',account:'手動',quotePrice:47});
  p.assets[0].customAsset={original:true};
  p.marketData={autoRefresh:true,quoteEnabled:true};
  p.customData=['unknown',v];
  s.sm79={invest83:{history:[{date:'2026-08-31',custom:'preserve'}]}};
  return s;
};
const priceButton=v=>v===5?'[data-stock=refresh]':v===6?'[data-mk6=refresh]':'[data-mk=refresh]';
function check(before,after,v){
  const next=structuredClone(before), a=next.stockPortfolio.assets[0], updated=after.stockPortfolio.assets[0];
  assert.ok([112,113].includes(updated.quotePrice),JSON.stringify(updated));
  assert.equal(updated.quoteDate,'2026-12-31');
  for(const name of fields)if(Object.hasOwn(updated,name))a[name]=updated[name];
  if(v===5){
    const m=after.stockPortfolio.marketData;
    for(const k of ['fx','status','lastAttemptAt','lastSyncAt','lastCloseSync','requested','updated'])
      if(Object.hasOwn(m,k))next.stockPortfolio.marketData[k]=m[k];
  }
  // SMPerf83 independently refreshes today's valuation on its own timer.
  // It may have observed either of the two successful refreshes. Price is
  // the only input that changed for exactly eight shares in this fixture.
  const point=after.sm79.invest83.history.at(-1);
  const current=next.sm79.invest83.history.at(-1);
  assert.equal(current.date,point.date);
  assert.ok(point.value>=current.value);
  assert.ok([101,112,113].filter(p=>p<=updated.quotePrice).some(p=>point.value===8*p));
  current.value=point.value;
  assert.deepEqual(after,next);
}
try{
  for(const v of [5,6,7]){
    const {ctx,p,id,errors}=await setup(browser,v,all(v));
    try{
      await p.waitForFunction(()=>SM79api.state().sm79?.invest83?.history?.length===2,null,{timeout:15000});
      const before=await raw(p);
      assert.deepEqual(before.sm79.invest83.history[0],{date:'2026-08-31',custom:'preserve'});
      assert.deepEqual(before.records,legacy.records);
      await p.evaluate(()=>{
        const real=window.fetch;
        window.calls873=[];
        window.price873=112;
        window.fetch=(resource,init)=>{
          const path=String(resource.url||resource);
          const price=price873;
          const send=data=>Promise.resolve(new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}}));
          if(path.includes('ws.api.cnyes.com/ws/api/v1/quote/quotes/')){
            calls873.push('modern');
            return send({data:[{0:'TWS:0050:STOCK',6:price,11:1,200007:Date.parse('2026-12-31T05:30:00Z')/1000}]});
          }
          if(/\/stocks\/(?:portable\/)?quotes(?:\?|$)/.test(path)){
            calls873.push('classic');
            return send({quotes:[{market:'TW',symbol:'0050',price,currency:'TWD',priceKind:'close',date:'2026-12-31',
              netAssetValue:{value:110,date:'2026-12-31',currency:'TWD'},source:'TWSE 收盤',dataState:'latest',change:1,changePercent:1}],
              fx:{rate:32,date:'2026-12-31'},errors:[],fetchedAt:new Date().toISOString()});
          }
          return real(resource,init);
        };
      });
      const tap=sel=>p.evaluate(s=>document.querySelector(s).click(),sel);
      await tap(v===5?'.tab-btn[data-tab=investment]':v===6?'.nav-tab[data-tab=portfolio]':'[data-nav=portfolio]');
      await wait(p);
      const refresh=priceButton(v);
      await p.waitForTimeout(850);
      const auto=await p.evaluate(()=>calls873.length>0);
      if(!auto)await tap(refresh);
      const written=price=>p.waitForFunction(price=>JSON.parse(rawGet('salarymate_v5_full_state')).stockPortfolio.assets[0].quotePrice===price,price,{timeout:4400});
      await written(112);
      check(before,await raw(p),v);
      await p.evaluate(()=>window.price873=113);
      await wait(p);
      await tap(refresh);await written(113);
      const baseline=await raw(p);
      check(before,baseline,v);
      // Verify the same daily capture synchronously as well as on its timer.
      await p.evaluate(()=>SMPerf83.capture(SM79api));
      const captured=await raw(p);
      check(baseline,captured,v);
      assert.equal(captured.sm79.invest83.history.at(-1).value,904);
      await tap(v===5?'[data-stock=tab][data-id=insights]':v===6?'[data-port-sub=signals]':'[data-nav="portfolio:signals"]');
      await p.locator('.sm873-position').waitFor();
      await wait(p);
      assert.deepEqual(await raw(p),captured);
      await same(p,id,v);
      assert.deepEqual(errors,[]);
      const requests=await p.evaluate(()=>calls873);
      assert.ok(requests.length>=2);
      report.checks.push({v,auto,requests,manualAssetPreserved:true,unrelatedFieldsPreserved:true});
      console.log('OK',target,v,auto,requests.length);
    }catch(e){
      const calls=await p.evaluate(()=>window.calls873);
      const buttons=await p.locator(priceButton(v)).count();
      report.errors.push({v,message:e.stack?.slice(0,620),calls,buttons,errors});
      console.error('FAIL',v,calls,buttons,e.message.slice(0,440));
    }finally{await ctx.close()}
  }
}finally{
  await browser.close();
  await writeFile(join(directory,'quotes.json'),JSON.stringify(report,null,2)+'\n');
  if(report.errors.length||report.checks.length!==3)process.exitCode=1;
}
