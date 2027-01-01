import test from 'node:test';
import assert from 'node:assert/strict';
import {createPriceHistory} from '../../server/price-history.mjs';
import {createStockMarket} from '../../server/stock-market.mjs';
import {createPortableMarket} from '../../server/portable-market.mjs';
import {history,now,take} from './engine.mjs';
const url='https://salarymate.sparcgx2420.chatgpt.site/api/stocks/portable/history';
const tw={symbol:'2330',market:'TW'};
const sample=history(202,undefined,'TW');
const twDate=date=>(Number(date.slice(0,4))-1911)+'/'+date.slice(5).replace('-','/');
const roc=(date,close)=>[twDate(date),'','','','','',String(close),'','',''];
const mock=u=>{
 const date=new URL(u).searchParams.get('date');
 const data=sample.bars.filter(b=>b.date.replaceAll('-','').startsWith(date.slice(0,6))).map(b=>roc(b.date,b.close));
 return {stat:'OK',title:'115年 2330 測試 各日成交資訊',date,data};
};
const req=(search='',b=tw)=>new Request(url+search,{method:'POST',headers:{origin:'null',authorization:'test',cookie:'test=1','content-type':'application/json'},body:JSON.stringify(b)});
test('Extended history is opt-in, works before /sessions and uses 180 bars. Four-month legacy route stays available',async()=>{
 const calls=[],read=async u=>{calls.push(u);return Response.json(mock(u))};
 const handle=createPortableMarket(createStockMarket(read,()=>now));
 const res=await handle(req('?range=120')), h=(await res.json()).history;
 assert.equal(res.status,200);assert.equal(res.headers.get('Access-Control-Allow-Origin'),'null');
 assert.equal(h.bars.length,180);assert.equal(h.expectedDate,'2026-12-31');assert.equal(h.partial,false);
 assert.equal(take(h).status,'ready');assert.equal(calls.length,10);
 assert.equal((await handle(req('?range=120'))).status,200);
 assert.equal(calls.length,10,'cached months should be reused');
 const prev=(await (await handle(req())).json()).history;
 assert.ok(prev.bars.length>=60&&prev.bars.length<=80);assert.equal(calls.length,10);
 assert.equal((await handle(req('?range=120',{...tw,account:'extra'}))).status,400);
});
test('No URL, account or credential forwarding. Only the exact extended range can change history depth',async()=>{
 let forwarded;
 const handle=createPortableMarket(async request=>{forwarded=request;return Response.json({})});
 for(const q of ['?range=120','?range=1','?range=120&another=value','?url=bad']){
   await handle(req(q));const u=new URL(forwarded.url);
   assert.equal(u.search,q==='?range=120'?q:'');assert.equal(u.pathname,'/api/stocks/history');
   assert.equal(forwarded.headers.get('cookie'),null);assert.equal(forwarded.headers.get('authorization'),null);
   assert.deepEqual(await forwarded.json(),tw);
 }
});
test('TWSE, TPEx and Nasdaq keep only completed sessions on the first 2027 trading day',async()=>{
 const early=Date.parse('2027-01-04T05:29:59Z');
 const rows=[roc('2026-12-31','1,255.20'),roc('2027-01-04','1,333.20')];
 const twse=async u=>({...mock(u),data:rows});
 const tpex=async u=>u.includes('twse')?{stat:'沒有符合'}:{stat:'ok',code:'6488',tables:[{data:rows}]};
 for(const [source,symbol] of [[twse,'2330'],[tpex,'6488']]){
   const h=await createPriceHistory(source,()=>early)({market:'TW',symbol},true);
   assert.equal(h.expectedDate,'2026-12-31');assert.equal(h.bars.length,1);assert.equal(h.bars[0].close,1255.2);
   assert.equal((await createPriceHistory(source,()=>early+1000)({market:'TW',symbol},true)).bars.length,2);
 }
 const requests=[];
 const us=await createPriceHistory(async u=>{
   requests.push(u);
   return {data:{symbol:u.includes('assetclass=etf')?'VOO':'OTHER',tradesTable:{rows:[
     {date:'01/04/2027',close:'$245.61'},{date:'12/31/2026',close:'$233.44'}
   ]}}};
 },()=>Date.parse('2027-01-04T20:59:59Z'))({market:'US',symbol:'VOO'},true);
 assert.equal(requests.length,2);assert.ok(requests.every(u=>u.endsWith('limit=220')));
 assert.equal(us.expectedDate,'2026-12-31');assert.equal(us.bars.length,1);assert.equal(us.bars[0].close,233.44);
});
test('Malformed grouping, missing months and conflicting prices cannot be treated as complete history',async()=>{
 const lookup=read=>createPriceHistory(read,()=>now)(tw,true);
 const h=await lookup(async u=>{
   if(u.includes('20261001'))throw Error('test failure');
   return {...mock(u),data:[roc('2026-12-31','1,01.20'),roc('2026-12-30','180')]};
 });
 assert.equal(h.partial,true);assert.equal(h.bars.length,1);
 await assert.rejects(lookup(async u=>({...mock(u),data:[roc('2026-12-30','110'),roc('2026-12-30','111')]})),/同日價格/);
 const row=roc('2026-12-31','55');row[7]='X';row[9]='**';
 const merged=await lookup(async u=>({...mock(u),data:[row,roc('2026-12-31','55')]}));
 assert.ok(merged.bars[0].corporateAction&&merged.bars[0].nonComparable);
});
test('OTC history skips seven empty TWSE months and still finds suspended listed stocks',async()=>{
  const calls=[];
  const rows=[roc('2026-12-31','90')];
  const load=async u=>{
    calls.push(u);
    return u.includes('twse')?{stat:'查無資料'}:{stat:'ok',code:'6488',tables:[{data:rows}]};
  };
  const h=await createPriceHistory(load,()=>now)({market:'TW',symbol:'6488'},true);
  assert.equal(h.partial,false);assert.equal(h.bars[0].close,90);
  assert.equal(calls.length,13);assert.equal(calls.filter(u=>u.includes('twse')).length,3);
  const suspended=await createPriceHistory(async u=>u.includes('20260901')?
    {...mock(u),data:[roc('2026-09-01','35')]}:u.includes('twse')?{stat:'查無資料'}:
    {stat:'ok',code:'2330',tables:[{data:[]}]},()=>now)(tw,true);
  assert.equal(suspended.source,'TWSE 每日收盤');assert.equal(suspended.bars[0].close,35);
});
test('A provider refusing extended US history falls back to genuine shorter history',async()=>{
  const attempts=[];
  const h=await createPriceHistory(async u=>{
    attempts.push(u);
    if(!u.endsWith('limit=150'))throw Error('limit unavailable');
    return {data:{symbol:'AAPL',tradesTable:{rows:[{date:'12/31/2026',close:'$123.45'}]}}};
  },()=>now)({market:'US',symbol:'AAPL'},true);
  assert.equal(attempts.length,3);assert.match(attempts[2],/fromdate=2026-10-01/);
  assert.equal(h.bars.length,1);assert.equal(h.bars[0].close,123.45);
  assert.equal(take(h).metrics,null);
});
