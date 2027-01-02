import test from 'node:test';
import assert from 'node:assert/strict';
import {createStockMarket} from '../../server/stock-market.mjs';
import {marketReader874} from '../../server/market-reader-874.mjs';
const off=Date.parse('2027-01-02T02:00:00Z');
const now=()=>off,entry='https://api.nasdaq.com/api/quote/AAPL/info?assetclass=stocks';
const usd=symbol=>({market:'US',symbol}),tw=symbol=>({market:'TW',symbol});
const api=(get,clock=now)=>{
 const h=createStockMarket(get,clock);
 return async (items,route='quotes')=>{
   const req=new Request('https://app.test/api/stocks/'+route,{method:'POST',body:JSON.stringify(Array.isArray(items)?{instruments:items}:items)});
   const result=await h(req);
   return {...await result.json(),status:result.status};
 };
};
const nas=(symbol,price='$100',time='Dec 31, 2026')=>({data:{symbol,companyName:symbol+' Co',primaryData:{lastSalePrice:price,lastTradeTimestamp:time}}});
const fx={rate:33,date:'2026-12-31'};
const tick=()=>new Promise(r=>setImmediate(r));
test('overlapping US lookup + quote reuse the same stock and FX requests, ETF discovery persists',async()=>{
 const urls=[];let time=off;
 const call=api(async url=>{
   urls.push(url);
   await tick();
   return Response.json(url.includes('frankfurter')?fx:url.endsWith('stocks')?{data:null}:nas('QQQ'));
 },()=>time);
 const [q,l]=await Promise.all([call([usd('QQQ'),usd('QQQ')]),call(usd('QQQ'),'lookup')]);
 for(const d of [q,l]){assert.equal(d.quotes.length,1);assert.equal(d.quotes[0].instrumentType,'etf');assert.equal(d.fx.rate,33)}
 assert.equal(urls.length,3);
 time+=300001;
 assert.equal((await call([usd('QQQ')])).quotes[0].instrumentType,'etf');
 assert.equal(urls.filter(u=>u.endsWith('stocks')).length,1);
});
test('four active US requests at most, a slow first symbol never blocks the fifth',async()=>{
 let active=0,high=0,resolve;
 const requests=[];
 const wait=new Promise(r=>resolve=r);
 const call=api(async url=>{
   if(url.includes('frankfurter'))return Response.json(fx);
   const symbol=url.split('/quote/')[1].split('/')[0];
   requests.push(symbol);high=Math.max(high,++active);
   if(symbol==='AAA')await wait;else await tick();
   active--;return Response.json(nas(symbol));
 });
 const all=call(Array.from({length:20},(_,i)=>usd(i===0?'AAA':'TEST'+i)));
 for(let i=0;i<50&&requests.length<20;i++)await tick();
 const startedBeforeRelease=requests.length;
 resolve();
 const data=await all;
 assert.equal(startedBeforeRelease,20);assert.equal(requests.length,20);assert.equal(high,4);assert.equal(data.quotes.length,20);
});
test('rate limit cooldown is bounded and host-specific; timeout and malformed returns do not poison next request',async t=>{
 let time=off,calls=0;
 const read=marketReader874(async(url,init)=>{
   calls++;assert.equal(init.credentials,'omit');assert.equal(init.redirect,'manual');
   if(calls===1)return new Response(null,{status:429,headers:{'retry-after':'5'}});
   if(calls===3)return new Response('not json');
   return Response.json(nas('AAPL'));
 },()=>time,()=>1);
 await assert.rejects(read(entry),{providerStatus:429});
 await assert.rejects(read(entry.replace('stocks','etf')),{providerStatus:429});assert.equal(calls,1);
 await read('https://www.twse.com.tw/test');assert.equal(calls,2);
 time+=5000;
 await assert.rejects(read(entry));assert.equal(calls,3);
 assert.equal((await read(entry)).data.symbol,'AAPL');assert.equal(calls,4);
});
test('an ignored abort and delayed body cannot overwrite a more recent successful response',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 for(const body of [false,true]){
   let resolve,flag;
   const waiting=new Promise(done=>resolve=done);
   const read=marketReader874(async(u,{signal})=>{
     if(flag)return Response.json(nas('AAPL'));
     flag=signal;
     if(!body)return waiting;
     return {ok:true,body:{getReader:()=>({read:()=>waiting,cancel:async()=>{}})}};
   },now,()=>1);
   const first=read(entry);
   await Promise.resolve();await Promise.resolve();t.mock.timers.tick(3000);
   await assert.rejects(first,{providerStatus:408});assert.equal(flag.aborted,true);
   assert.equal((await read(entry)).data.primaryData.lastSalePrice,'$100');
   resolve(body?{done:true}:Response.json(nas('AAPL','$1')));
   await tick();
   assert.equal((await read(entry)).data.primaryData.lastSalePrice,'$100');
 }
});
test('no stale replies across session boundaries, reversed clocks or different POST bodies',async()=>{
 let time=off,n=0,version=1;
 const read=marketReader874(async()=>Response.json({...nas('AAPL'),n:++n}),()=>time,()=>version);
 const q=()=>read(entry,30000);
 assert.equal((await q()).n,1);assert.equal((await q()).n,1);
 version++;assert.equal((await q()).n,2);
 time--;assert.equal((await q()).n,3);time+=30000;assert.equal((await q()).n,4);
 for(const body of ['id=0050','id=0056','id=0050'])await read('https://www.twse.com.tw/test',3000,{method:'POST',body});
 assert.equal(n,6);
});
test('Taipei and New York close invalidation exercises the real service clock for both markets',async()=>{
 let time=Date.parse('2027-01-04T05:29:59Z'),us=0,twse=0;
 const get=api(url=>{
   if(url.includes('STOCK_DAY_ALL'))return Response.json([{Date:++twse===1?'1151231':'1160104',Code:'2330',Name:'台積電',ClosingPrice:'2150',Change:'1',TradeVolume:'1000'}]);
   if(url.includes('api.nasdaq'))return Response.json(nas('AAPL','$100',++us===1?'Jan 4, 2027 3:59 PM ET':'Jan 4, 2027 4:00 PM ET'));
   if(url.includes('frankfurter'))return Response.json(fx);
   return Response.json([]);
 },()=>time);
 await get([tw('2330')]);time+=1000;
 assert.equal((await get([tw('2330')])).quotes[0].date,'2027-01-04');assert.equal(twse,2);
 time=Date.parse('2027-01-04T20:59:59Z');
 await get([usd('AAPL')]);time+=1000;
 assert.match((await get([usd('AAPL')])).quotes[0].providerTime,/4:00 PM/);assert.equal(us,2);
});
test('cold public queries retain signed-off OTC data and skip MIS outside the session',async()=>{
 const urls=[];
 const get=api(url=>{urls.push(url);return Response.json([])});
 const {quotes}=await get([tw('6488'),tw('8069')]);
 assert.equal(quotes.length,2);assert.equal(quotes[0].priceKind,'close');
 assert.ok(!urls.some(u=>/getStockInfo|mainboard/.test(u)));
 assert.deepEqual(quotes.map(q=>q.date),['2026-12-31','2026-12-31']);
});

test('verified OTC symbols do not wait for listed reports or report unrelated listed failures',async()=>{
  const calls=[];
  const get=api(url=>{
    calls.push(url);
    if(url.endsWith('t187ap03_O'))return Response.json([{SecuritiesCompanyCode:'6488',SecuritiesIndustryCode:'24'}]);
    if(url.includes('STOCK_DAY_ALL'))return Response.json([{Date:'1151231',Code:'2330',Name:'台積電',ClosingPrice:'2150'}]);
    if(url.endsWith('t187ap03_L'))return Response.json([{'公司代號':'2330','產業別':'24'}]);
    return Response.json([]);
  });
  const first=await get([tw('6488'),tw('5274')]);
  assert.equal(calls.length,1);
  assert.ok(calls[0].endsWith('t187ap03_O'));assert.deepEqual(first.errors,[]);
  assert.equal(first.quotes[0].industry,'半導體');
  const mixed=await get([tw('6488'),tw('2330')]);
  assert.ok(calls.some(u=>u.includes('STOCK_DAY_ALL')));
  assert.equal(mixed.quotes.length,2);
  assert.equal(mixed.quotes.find(r=>r.symbol==='2330').industry,'半導體');
});
test('a symbol moving exchanges at a new session uses the newer trade exactly once',async()=>{
  let time=off;const calls=[];
  const get=api(url=>{
    calls.push(url);
    if(url.includes('STOCK_DAY_ALL'))return Response.json([{Date:'1151231',Code:'2330',Name:'半導體',ClosingPrice:'2150'}]);
    if(url.includes('getStockInfo'))return Response.json({msgArray:[{ex:'tse',c:'6488',n:'測試',d:'20270104',z:'601',t:'09:01:31'}]});
    return Response.json([]);
  },()=>time);
  assert.equal((await get([tw('6488')])).quotes[0].exchange,'TPEx');
  time=Date.parse('2027-01-04T01:01:45Z');
  const d=await get([tw('6488')]);
  assert.ok(calls.some(u=>u.includes('getStockInfo')));
  assert.deepEqual(d.quotes.map(r=>[r.exchange,r.price,r.date]),[['TWSE',601,'2027-01-04']]);
});
test('malformed or misidentified prices and future FX cannot pollute a valid immediate retry',async()=>{
  for(const invalid of [nas('OTHER'),nas('AAPL','$2,1,1.50'),nas('AAPL','-1'),nas('AAPL','$211','Dec 31, 2026 5:99 PM ET'),nas('AAPL','$220','Jan 4, 2027')]){
    let fresh=false;
    const get=api(url=>{
      if(url.includes('frankfurter'))return Response.json(fresh?fx:{rate:55,date:'2027-02-01'});
      if(url.endsWith('etf'))return Response.json({data:null});
      return Response.json(fresh?nas('AAPL','$1,000.01'):invalid);
    });
    const a=await get([usd('AAPL')]);
    assert.equal(a.quotes.length,0);assert.equal(a.fx,null);
    fresh=true;const b=await get([usd('AAPL')]);
    assert.equal(b.quotes[0].price,1000.01);assert.equal(b.fx.rate,33);
  }
});
test('bounded mixed batch returns completed US + OTC quotes while both listed and second US providers hang',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const calls=[];let release,second;
  const hung=new Promise(r=>release=r);
  const slow=new Promise(r=>second=r);
  const get=api(async url=>{
    calls.push(url);
    if(url.includes('frankfurter'))return Response.json(fx);
    if(url.includes('/AAPL/'))return Response.json(nas('AAPL'));
    if(url.includes('STOCK_DAY_ALL')){await hung;return Response.json([])}
    if(url.includes('/QQQ/')){
      if(url.endsWith('stocks')){await slow;return Response.json({data:null})}
      await hung;return Response.json(nas('QQQ'));
    }
    return Response.json([]);
  });
  // ETF discovery starts at 2 s, so the second US timeout would be at
  // 4.8 s. A 3.4 s budget must preserve the other results before then.
  const p=get([tw('6488'),tw('2330'),usd('AAPL'),usd('QQQ')]);
  await tick();await tick();t.mock.timers.tick(2000);second();await tick();
  assert.ok(calls.some(u=>u.includes('/QQQ/')&&u.endsWith('etf')));
  t.mock.timers.tick(1400);await tick();
  const d=await p;
  assert.equal(d.status,200);assert.equal(d.fx.rate,33);
  assert.deepEqual(d.quotes.map(q=>q.symbol).sort(),['6488','AAPL']);
  assert.deepEqual(d.errors.map(q=>q.symbol).filter(Boolean).sort(),['2330','QQQ']);
  const before=JSON.stringify(d);const count=calls.length;
  release();await tick();await tick();
  assert.equal(JSON.stringify(d),before);assert.equal(calls.length,count);
});
