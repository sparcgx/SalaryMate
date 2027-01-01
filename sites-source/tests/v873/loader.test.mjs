import test from 'node:test';
import assert from 'node:assert/strict';
import {asset,history,runtime,response,now} from './engine.mjs';
const key='salarymate_public_closes_873';
const next=Date.parse('2027-01-04T21:00Z');
const snap=(si,x={})=>si.load(asset,{now,...x});
const batch=()=>{const queue=[];const api=runtime((url,opts)=>new Promise(resolve=>queue.push({resolve,url,opts})));return {...api,queue}};

test('Only the market and normalized symbol leave the client. Cache hit shares analysis across accounts',async()=>{
 const requests=[];
 const {si,storage}=runtime(async(url,opt)=>{requests.push({url,opt});return response(history())});
 const a=await si.load({...asset,account:'Secret',quantity:12,symbol:' aapl ',name:'Hidden'},{now});
 const b=await snap(si);
 assert.equal(a.result,b.result);assert.equal(b.fresh,true);assert.equal(requests.length,1);
 const {url,opt}=requests[0];
 assert.equal(new URL(url).search,'?range=120');
 assert.deepEqual(JSON.parse(opt.body),assetWithoutCurrency());
 assert.equal(opt.credentials,'omit');assert.equal(storage.size,0);
 for(const partial of [{currency:'TWD'},{market:'HK'},{typeOverride:'fund'},{symbol:'a:?sys'},{symbol:''}]){
   await assert.rejects(si.load({...asset,...partial},{now}));
 }
 assert.equal(requests.length,1);
 function assetWithoutCurrency(){return {market:'US',symbol:'AAPL'}}
});
test('20 simultaneous consumers use one request. One consumer can cancel independently',async()=>{
 const {si,queue}=batch();
 const c=new AbortController();
 const p=snap(si,{signal:c.signal});
 const rest=Array.from({length:19},()=>snap(si));
 assert.equal(queue.length,1);c.abort();
 await assert.rejects(p,{name:'AbortError'});
 assert.equal(queue[0].opts.signal.aborted,false);
 queue[0].resolve(response(history()));
 const all=await Promise.all(rest);assert.equal(new Set(all.map(x=>x.result)).size,1);
});
test('Last unsubscribe aborts the network. A late response cannot overwrite a newer selection',async()=>{
 const {si,queue}=batch();
 const c=new AbortController();
 const p=snap(si,{signal:c.signal});c.abort();
 await assert.rejects(p,{name:'AbortError'});
 assert.equal(queue[0].opts.signal.aborted,true);
 const b=snap(si);
 queue[1].resolve(response(history(100,()=>60)));await b;
 queue[0].resolve(response(history(100,()=>20)));
 await new Promise(r=>setTimeout(r,0));
 assert.equal(si.cached(asset,{now}).result.metrics.price,60);
});
test('An explicit refresh supersedes a normal request, deduplicates another refresh, and is not superseded by late data',async()=>{
 const {si,queue}=batch();
 const a=snap(si),b=snap(si,{force:true}),c=snap(si,{force:true});
 assert.equal(queue.length,2);assert.ok(queue[0].opts.signal.aborted);
 queue[1].resolve(response(history(110,()=>15)));await Promise.all([b,c]);
 queue[0].resolve(response(history(110,()=>8)));await assert.rejects(a,{name:'AbortError'});
 assert.equal(si.cached(asset,{now}).result.metrics.price,15);
});
test('Before and at the next exchange close TTL cannot preserve an outdated reading',async()=>{
 let hits=0;
 const {si}=runtime(async()=>{hits++;return response(history())});
 await snap(si);assert.ok(si.cached(asset,{now:next-1}).fresh);
 const old=si.cached(asset,{now:next});
 assert.equal(old.fresh,false);assert.equal(old.result.metrics,null);
 const current=await snap(si,{now:next});
 assert.equal(hits,2);assert.equal(current.result.status,'unavailable');
});
test('Transport error, offline mode, malformed identity and cache expiry preserve only stale provenance',async()=>{
 let mode='success';
 const {si,ctx}=runtime(async()=>{
   if(mode==='fail')throw Error('unreachable');
   const h=history();
   if(mode!=='success')h[mode]='invalid';
   return response(h);
 });
 await snap(si);
 si._test.memo.get('US:AAPL').loaded-=600001;
 assert.equal(si.cached(asset,{now}).fresh,false);
 for(mode of ['market','currency','symbol','adjustment','fail']){
   await assert.rejects(snap(si,{force:true}));
   assert.equal(si.cached(asset,{now}).fresh,false);
 }
 ctx.navigator.onLine=false;await assert.rejects(snap(si),/離線/);
});
test('Fallback is bounded to the requested identity, without an additional portfolio/dividend fetch',async()=>{
 let calls=0,mismatch=false;
 const {si}=runtime(async url=>{
  calls++;
  if(!url.includes('finmindtrade'))throw Error('network');
  const rows=history().bars.map(b=>({date:b.date,Close:b.close,stock_id:mismatch?'BAD':'AAPL'}));
  return {ok:true,json:async()=>({data:rows})};
 });
 const v=await snap(si);assert.equal(v.history.via,'finmind');assert.equal(calls,2);assert.equal(v.result.status,'ready');
 mismatch=true;await assert.rejects(snap(si,{force:true}),/格式/);
 assert.equal(calls,4);
});
test('Opt-in persistence is bounded, contains no ledger data, expires, and never re-enables fresh recommendations',async()=>{
 const {si,storage}=runtime(async(_,opts)=>{
   const h=history();h.symbol=JSON.parse(opts.body).symbol;
   h.private='PRIVATE';h.bars[0].holding='PRIVATE';
   return response(h);
 });
 await snap(si);assert.equal(storage.size,0);assert.equal(si.optIn(),false);
 assert.equal(si.setOptIn(true),true);assert.equal(JSON.parse(storage.get(key)).entries.length,1);
 for(let i=0;i<26;i++)await si.load({...asset,symbol:'Q'+i,account:'PRIVATE',id:'PRIVATE'},{now});
 const saved=JSON.parse(storage.get(key));
 assert.equal(si._test.memo.size,24);assert.equal(saved.entries.length,8);assert.ok(!storage.get(key).includes('PRIVATE'));
 const device=runtime(undefined,storage).si;
 const symbol=saved.entries[0].symbol;
 const savedView=device.cached({...asset,symbol},{now});
 assert.equal(savedView.disk,true);assert.equal(savedView.fresh,false);
 saved.entries[0].loaded-=31*86400000;storage.set(key,JSON.stringify(saved));
 const boot=runtime(undefined,storage).si;
 assert.equal(boot.cached({...asset,symbol},{now}),null);
 assert.equal(JSON.parse(storage.get(key)).entries.length,7);
 boot.setOptIn(false);assert.equal(storage.has(key),false);
});
test('Clear during a pending download wipes public storage and cannot repopulate it',async()=>{
 const {si,queue,storage}=batch();si.setOptIn(true);
 const task=snap(si);si.clearData();
 queue[0].resolve(response(history()));await assert.rejects(task,{name:'AbortError'});
 assert.equal(si.cached(asset),null);assert.equal(storage.size,0);
});
test('No storage available or corrupted JSON does not block analysis or claim a saved copy',async()=>{
 const {si,ctx}=runtime(async()=>response(history()));
 ctx.window.localStorage={getItem:()=>'{',setItem(){throw Error('quota')}};
 assert.equal(si.optIn(),false);assert.equal(si.setOptIn(true),false);assert.equal(si.diskError(),true);
 assert.equal((await snap(si)).result.status,'ready');
});
