import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {setup,launch,buildHash,legacy,directory,target,raw} from '../.qa-v874/environment.mjs';
const suite={buildHash,target,checks:[]};
const browser=await launch();
try{
for(const v of [5,6,7]){
  const {p,ctx,errors}=await setup(browser,v,legacy);
  await p.clock.setFixedTime(new Date('2027-01-02T02:00Z'));
  const before=await raw(p);
  try{
   const seen=[];
   await p.route('https://ws.api.cnyes.com/**',async r=>{
     const url=r.request().url();seen.push(url);
     const rows=[{0:'TWS:6488:STOCK',6:604,200009:'環球晶',200007:1798695000},{0:'USS:AAPL:STOCK',6:337.33,200009:'蘋果',200007:1798750801},{0:'FX:USDTWD:FOREX',6:33.09,200007:1798704041}];
     await r.fulfill({json:{data:rows.filter(o=>url.includes(o[0]))},headers:{'Access-Control-Allow-Origin':'*'}});
   });
   const data=await p.evaluate(async v=>{
     const real=window.fetch,observed=[];
     const mk=SalaryMateMarket,classic=window.SalaryMateStockServices;
     const tw={id:'t',market:'TW',symbol:'6488',currency:'TWD',account:'QA-secret',quotePrice:55};
     const us={id:'u',market:'US',symbol:'AAPL',currency:'USD',quotePrice:12,quoteFx:33};
     const manual={...tw,symbol:'6666',priceUpdateMode:'manual',id:'manual'};
     if(mk.version!=='8.7.4')throw Error('engine version');
     let mode='down';
     try{
       window.fetch=async(url,init)=>{
         if(String(url).includes('cnyes'))return real(url,init);
         if(/\/(lookup|quotes)$/.test(String(url))){
           observed.push([mode,JSON.parse(init.body)]);
           if(mode==='down')return new Response('{}',{status:503});
           return Response.json({errors:[],fx:null,fetchedAt:new Date().toISOString(),
             quotes:[{market:'TW',symbol:'5274',price:9915,currency:'TWD',priceKind:'close',date:'2026-12-31',source:'TPEx 上櫃收盤'}]});
         }
         return new Response('{}',{status:503});
       };
       const assets=[tw,us,{...tw,id:'second'},manual];
       let list;
       if(v===5){
         const result=await classic.fetchQuotes(assets);
         list=result.quotes;
         if(result.fx?.rate!==33.09||list.length!==2||list.some(q=>!q.source.includes('備援')))throw Error('classic recovery '+JSON.stringify({result,script:classic.fetchQuotes.toString().slice(-520),mk:typeof mk.recover874,issues:window.issues,scripts:[...document.scripts].map(x=>x.src).filter(Boolean).slice(-14),observed}));
         const found=await classic.lookup('TW','6488');
         if(found.quotes[0]?.name!=='環球晶')throw Error('classic name recovery');
       }else{
         assets.push({...tw,id:'unavailable',symbol:'5274'});
         mode='partial';
         const result=await mk.fetchQuotes(assets);
         if(result.fx.USD?.rate!==33.09||result.quotes['TW:5274']?.price!==9915)throw Error('batch '+JSON.stringify(result));
         if(!result.quotes['TW:5274'].fallback||result.quotes['TW:6488'].fallback)throw Error('fallback indicator');
         list=Object.values(result.quotes);
         const edits=mk.applyQuotes(assets,result);
         if(edits.updated.length!==4||assets[3].quotePrice!==55)throw Error('manual changed');
       }
       if(!list.some(q=>q.symbol==='6488'&&q.price===604)||!list.some(q=>q.symbol==='AAPL'&&q.price===337.33))throw Error('unavailable');
       if(JSON.stringify(observed).match(/QA-secret|quotePrice|6666/))throw Error('private/held fields sent');
       return {view:v,observed,prices:list.map(q=>[q.symbol,q.price,q.source,q.date]),policy:window.issues};
     }finally{window.fetch=real}
   },v);
   assert.deepEqual(data.policy,[]);assert.deepEqual(errors,[]);
   assert.ok(seen.length);assert.doesNotMatch(seen.join(' '),/QA-secret|quotePrice|6666/);
   if(v!==5)assert.deepEqual(data.observed,[['partial',{instruments:[{market:'TW',symbol:'5274'}]}]]);
   assert.deepEqual(await raw(p),before);
   suite.checks.push({...data,seen,unchanged:true});
   console.log('PASS',target,v,seen.length,data.observed.length);
  }finally{await ctx.close()}
}
}finally{await browser.close()}
assert.equal(suite.checks.length,3);
await writeFile(join(directory,'failover.json'),JSON.stringify(suite,null,1));
