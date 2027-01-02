import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../../releases/web/v8.7.4/SalaryMate.html',import.meta.url),'utf8');
const src=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
const start=src.indexOf('/* SalaryMate v7.6 行情與配息引擎'),end=src.indexOf('/* SalaryMate v8.7.4 · 智慧分析共用介面');
assert.ok(start>0&&end>start);
const engine=new vm.Script(src.slice(start,end),{filename:'packaged-market.js'});
const asOf=Date.parse('2027-01-02T00:00:00Z');
const tw={id:'a',symbol:'6488',market:'TW',currency:'TWD',quotePrice:54,quoteMode:'auto',quoteDate:'2026-12-30',account:'SECRET BROKER',cost:12345678};
const usd={id:'b',symbol:'AAPL',market:'US',currency:'USD',quoteFx:32,quoteFxDate:'2026-12-28',quotePrice:21,quoteDate:'2026-12-28'};
const stamp=d=>Date.parse(d)/1000;
const t={0:'TWS:6488:STOCK',6:'604.00',11:'33',200007:stamp('2026-12-31T05:30:00Z'),200009:'環球晶'};
const u={0:'USS:AAPL:STOCK',6:'337.33',11:'-2.65',200007:stamp('2026-12-31T21:00:01Z'),200009:'蘋果'};
const fx={0:'FX:USDTWD:FOREX',6:33.09,200007:stamp('2026-12-31T08:00:00Z')};
const row={market:'TW',symbol:'6488',price:604,currency:'TWD',date:'2026-12-31',priceKind:'close',source:'TPEx 上櫃收盤',name:'環球晶'};
function mock(reply,now=asOf){
  const calls=[];
  const fetch=async(url,opts)=>{
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.referrerPolicy,'no-referrer');
    const info={url,body:opts.body&&JSON.parse(opts.body)};
    assert.doesNotMatch(JSON.stringify(info),/SECRET BROKER|12345678|quotePrice|account|holding|password|transaction/);
    calls.push(info);
    const data=await reply(url,info.body,opts.signal);
    return data instanceof Response?data:Response.json(data);
  };
  const DateMock=class extends Date{
    constructor(...args){super(...(args.length?args:[now]))}
    static now(){return now}
  };
  const window={navigator:{onLine:true},localStorage:{getItem:()=>null}};
  engine.runInNewContext({window,navigator:window.navigator,URL,fetch,AbortController,Date:DateMock,setTimeout,clearTimeout,console});
  const mk=window.SalaryMateMarket;
  assert.equal(mk.version,'8.7.4');
  return {mk,calls,window};
}
const unavailable=()=>new Response(null,{status:503});
test('real response schema across midnight, one call for two markets, held and invalid assets never queried',async()=>{
  const {mk,calls}=mock(()=>({data:[t,u,fx]}));
  const assets=[{...tw},{...tw,id:'same'},{...usd},{...tw,id:'manual',priceUpdateMode:'manual',symbol:'1234'},
  {...tw,id:'fund',symbol:'4321',typeOverride:'fund'},{...tw,market:'OTHER'},{...tw,symbol:'!' }];
  const data=await mk.fetchQuotes(assets);
  assert.equal(calls.length,1);assert.equal(data.skipped.length,4);
  assert.doesNotMatch(calls[0].url,/1234|4321/);
  assert.equal(data.quotes['TW:6488'].price,604);assert.equal(data.quotes['US:AAPL'].date,'2026-12-31');
  assert.equal(data.fx.USD.rate,33.09);
  assert.equal(mk.applyQuotes(assets,data).updated.length,3);
  assert.equal(assets[3].quotePrice,54);assert.equal(assets[4].quotePrice,54);
  assert.equal(assets[2].quotePrice,337.33);assert.equal(assets[2].quoteDate,'2026-12-31');
});
test('partial response retries only the missing security, no copied FX or account data',async()=>{
  const {mk,calls}=mock(url=>url.includes('cnyes')?{data:[u,fx]}:{quotes:[row,{...row,symbol:'AAPL',price:1}],errors:[]});
  const data=await mk.fetchQuotes([tw,usd]);
  assert.equal(calls.length,2);
  assert.deepEqual(calls[1].body,{instruments:[{market:'TW',symbol:'6488'}]});
  assert.equal(data.quotes['TW:6488'].fallback,true);assert.equal(data.quotes['US:AAPL'].price,337.33);
  assert.equal(data.fx.USD.rate,33.09);assert.match(mk.resultText(data),/1 檔由備援補齊/);
});
test('FinMind recovery after 503, stock_id and USD class separator are checked',async()=>{
  const {mk,calls}=mock(url=>url.includes('finmind')?{data:[{stock_id:'BRK-B',Close:500,date:'2026-12-31'}]}:
    url.includes('cnyes')?{data:[fx]}:unavailable());
  const data=await mk.lookup('US','brk.b');
  assert.equal(data.price,500);assert.equal(data.fx,33.09);assert.equal(data.source,'FinMind');
  assert.equal(calls.length,3);
});
test('future, missing, wrong-symbol, stale, malformed and conflicting data never reach a holding',async()=>{
  for(const primary of [[{...t,200007:0}],[{...t,200007:stamp('2027-01-04T05:30:00Z')}],
    [{...t,200007:stamp('2026-12-30T05:30:00Z')}],[{...t,6:true}],[{...t,800013:'TWS:0777:STOCK'}],[t,{...t,6:771}]]){
    const {mk}=mock(url=>url.includes('cnyes')?{data:primary}:
      url.includes('portable')?{quotes:[{...row,currency:'USD'}],errors:[]}:
      url.includes('finmind')?{data:[{stock_id:'7777',date:'2026-12-31',close:123}]}:
      {stat:'OK',title:'7777 某股',date:'20270101',data:[['115/12/31',0,0,0,0,0,'12']]});
    await assert.rejects(mk.fetchQuotes([tw]),/有效報價/);
  }
});
test('cancel one of two shared subscribers, complete remaining one, release failed promises',async()=>{
  let done;const {mk,calls}=mock(()=>new Promise(resolve=>{done=resolve}));
  const stop=new AbortController();
  const first=mk.fetchQuotes([tw,usd],{signal:stop.signal}),second=mk.lookup('TW','6488');
  stop.abort();await assert.rejects(first,{name:'AbortError'});done({data:[t,u,fx]});
  const value=await second;
  assert.equal(value.price,604);assert.equal(calls.length,1);
  assert.deepEqual(Object.keys(value.result.quotes),['TW:6488']);
  assert.deepEqual(Object.keys(value.result.fx),[]);
  const again=mk.lookup('TW','6488');await new Promise(r=>setImmediate(r));done({data:[{...t,6:605}]});
  assert.equal((await again).price,605);assert.equal(calls.length,2);
});
test('late completions, manual edits and an older USD rate cannot override newer state',async()=>{
  const {mk}=mock(()=>({data:[t,u,fx]}));
  const d=await mk.fetchQuotes([tw,usd]);
  const assets=[{...tw,quoteDate:'2027-01-04'},{...tw,quoteDate:'2027-01-02',quoteMode:'manual'},
    {...tw,quoteDate:row.date,quoteCheckedAt:'2027-01-02T00:00:02Z'},
    {...usd,quoteFx:34.25,quoteFxDate:'2027-01-01'}];
  const applied=mk.applyQuotes(assets,d,{auto:true});
  assert.equal(applied.kept.length,3);
  assert.deepEqual(assets.map(x=>x.quotePrice),[54,54,54,337.33]);assert.equal(assets[3].quoteFx,34.25);
  assert.equal(assets[3].quoteFxDate,'2027-01-01');
});
test('TWSE previous-month backup remains available after three provider failures',async()=>{
 const {mk,calls}=mock(url=>url.includes('afterTrading')?url.includes('202701')?{stat:'查無資料'}:
   {stat:'OK',date:'20261201',title:'115 年 12 月 2330 台積電',data:[['115/12/31',0,0,0,0,0,'2,150.00']]}:unavailable());
 const q=await mk.lookup('TW','2330');
 assert.equal(q.price,2150);assert.equal(q.source,'證交所');assert.equal(calls.length,5);
});
