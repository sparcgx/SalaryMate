import test from 'node:test';
import assert from 'node:assert/strict';
import {createStockMarket} from '../../server/stock-market.mjs';
import {createPortableMarket} from '../../server/portable-market.mjs';
import {parseTpexDay874,TPEX_DAILY_874,tpexLast874} from '../../server/tpex-history-874.mjs';
import {TPEX_ARCHIVE_874 as archive} from '../../server/tpex-archive-874.mjs';
const off=Date.parse('2027-01-02T02:00Z'),first=Date.parse('2027-01-04T05:30Z');
const tw=symbol=>({market:'TW',symbol});
const request=(symbol,range=true)=>new Request('https://app.test/api/stocks/portable/history'+(range?'?range=120':''),{
 method:'POST',headers:{origin:'null','content-type':'application/json'},body:JSON.stringify(tw(symbol))
});
const load=(upstream,clock=()=>off,store)=>{
 const api=createPortableMarket(createStockMarket(upstream,clock));
 return async (symbol,range)=>{
   const response=await api(request(symbol,range),store),data=await response.json();
   return {...data,status:response.status};
 };
};
const bad=()=>new Response(null,{status:503});
function sample(date='1160104'){
  return Array.from({length:720},(_,i)=>({SecuritiesCompanyCode:i===0?'6488':i===1?'8069':String(i+1000),Date:date,Close:i===0?'618':'148.50',Change:'+1.00'}));
}
function csv(rows){
  return '\uFEFF資料日期,代號,名稱,收盤,漲跌,開盤,最高,最低,成交股數,成交金額,成交筆數,最後買價,最後賣價,發行股數,次日漲停價,次日跌停價\r\n'+
    rows.map(x=>[x.Date,x.SecuritiesCompanyCode,'公司,股票',x.Close,x.Change,...Array(11).fill('0')].map(v=>'"'+v+'"').join(',')).join('\r\n')+'\r\n';
}
const mockedStore=()=>{
  const db=new Map(),calls=[];
  return {db,calls,get:async k=>{
    calls.push(['get',k]);const text=db.get(k);
    return text?{body:text,size:text.length,etag:'existingetag'}:null;
  },put:async(k,v,opts)=>{
    calls.push(['put',k]);
    if(db.has(k))assert.equal(opts.onlyIf.etagMatches,'existingetag');
    else assert.equal(opts.onlyIf.etagDoesNotMatch,'*');
    db.set(k,v);return true;
  }};
};
test('verified government source works for all three failed symbols, ETF and short legacy window without network',async()=>{
  let count=0;const get=load(()=>{count++;return bad()});
  for(const [s,price] of [['6488',604],['8069',149.5],['5274',9915],['00679B',25.9]]){
    const {status,history:h}=await get(s);
    assert.equal(status,200);assert.equal(h.bars.length,180);
    assert.equal(h.symbol,s);assert.equal(h.partial,false);assert.equal(h.adjustment,'unadjusted');
    assert.equal(h.expectedDate,'2026-12-31');assert.equal(h.bars.at(-1).close,price);
    assert.equal(h.license,'https://data.gov.tw/license');
    assert.deepEqual(h.bars.map(v=>v.date),archive.days);
    const {history:short}=await get(s,false);
    assert.deepEqual(short.bars,h.bars.filter(b=>b.date>='2026-10-01'));
  }
  assert.equal(count,0);assert.equal(tpexLast874('2027-01-04',['6488']),null);
});
test('preserve genuine observations and exchange event flags, never substitute missing closes',async()=>{
  const get=load(bad);
  const {history:h}=await get('6763');
  assert.equal(h.bars.at(-1).nonComparable,true);
  const {history:n}=await get('020035');
  assert.ok(n.bars.length>0&&n.bars.at(-1).date<'2026-12-31');
  assert.ok(n.bars.every(b=>b.close>0));
  const symbol=Object.keys(archive.final).find(k=>/(?:^|,)P/.test(archive.closes[k]));
  assert.ok((await get(symbol)).history.bars.some(b=>b.corporateAction&&b.nonComparable));
});
test('reject malformed daily batches, duplicates, nonpositive values, wrong dates, unexpected columns and truncated responses',()=>{
  const d='2027-01-04',ok=sample();
  assert.deepEqual(parseTpexDay874(csv(ok),d),parseTpexDay874(ok,d));
  for(const patch of [{Close:'0'},{Close:'1,2..3'},{Close:'NaN'},{Close:null},{Date:'1160105'},{SecuritiesCompanyCode:'6488'},{SecuritiesCompanyCode:'__proto__'},{Change:'欠資料'}]){
    const data=sample();Object.assign(data[1],patch);
    assert.throws(()=>parseTpexDay874(data,d));
  }
  for(const data of [ok.slice(0,600),csv(ok).replace('代號','其他'),csv(ok).replace(',"0"',''),csv(ok).replace('1160104','1151231'),'<xml>',{},null])assert.throws(()=>parseTpexDay874(data,d));
});
test('opening, holiday and first 2027 close use exact dates, rolling daily fetch shared across instruments',async()=>{
  let now=first-1000,calls=0;
  const get=load(async url=>{assert.equal(url,TPEX_DAILY_874);calls++;return Response.json(sample())},()=>now);
  assert.equal((await get('6488')).history.bars.at(-1).date,'2026-12-31');assert.equal(calls,0);
  now=first;
  const rows=await Promise.all(['6488','8069','6488'].map(v=>get(v)));
  assert.equal(calls,1);
  for(const {history:h} of rows){
    assert.equal(h.bars.length,180);assert.equal(h.bars[0].date,archive.days[1]);
    assert.equal(h.expectedDate,'2027-01-04');assert.equal(h.bars.at(-1).date,h.expectedDate);
    assert.equal(h.bars.at(-1).close,h.symbol==='6488'?618:148.5);
  }
});
test('TPEx JSON outage, holiday-spanning cold start and one CSV per missing session',async()=>{
  const calls=[],get=load(url=>{
    calls.push(url);if(url===TPEX_DAILY_874)return bad();
    const day=new URL(url).searchParams.get('d');
    return new Response(csv(sample(day.replaceAll('/',''))));
  },()=>first+86400000);
  const {history:h}=await get('6488');
  assert.deepEqual(h.bars.slice(-3).map(b=>b.date),['2026-12-31','2027-01-04','2027-01-05']);
  assert.equal(calls.length,3);assert.equal(calls.filter(u=>u.includes('116/01/')).length,2);
  assert.equal((await get('8069')).status,200);assert.equal(calls.length,3);
});
test('new day not published and monthly outage allows whole-series recovery, does not label December current',async()=>{
  let calls=0;
  const get=load(url=>{calls++;return url===TPEX_DAILY_874?Response.json(sample('1151231')):bad()},()=>first);
  const result=await get('6488');
  assert.equal(result.status,503);assert.equal(result.history,undefined);assert.ok(calls>1);
});
test('new day CSV and OpenAPI fail, single-exchange monthly data still used with no seed splicing',async()=>{
  const get=load(url=>{
    if(url.includes('twse.com.tw'))return Response.json({stat:'沒有符合條件的資料'});
    if(!url.includes('tradingStock?'))return bad();
    const m=new URL(url).searchParams.get('date').slice(0,7),rows=m==='2027/01'?[['116/01/04','','','','','','608']]:[];
    return Response.json({code:'6488',stat:'ok',tables:[{data:rows}]});
  },()=>first);
  const {history}=await get('6488');
  assert.equal(history.source,'TPEx 每日收盤');assert.equal(history.bars.length,1);
  assert.equal(history.bars[0].close,608);
});
test('public monthly storage can repopulate a new worker, never writes holding identity and never reads the personal vault',async()=>{
  const store=mockedStore();
  const get=load(()=>Response.json(sample()),()=>first,store);
  assert.equal((await get('6488')).status,200);
  assert.equal(store.db.size,1);
  const [path,data]=[...store.db][0];
  assert.equal(path,'public-market/tpex/1/01.json');
  assert.equal(Object.keys(JSON.parse(data).days['2027-01-04']).length,720);
  assert.doesNotMatch(data,/portfolio|account|password|fetchedAt|symbol|device|request/i);
  let calls=0;
  const check=load(()=>{calls++;return bad()},()=>first,store);
  assert.equal((await check('8069')).history.bars.at(-1).close,148.5);
  assert.equal(calls,0);assert.deepEqual(store.calls.map(v=>v[0]),['get','put','get']);
  store.db.set(path,'{"ym":"2027-01","days":{"2027-01-04":{"6488":100}}}');
  assert.equal((await load(()=>Response.json(sample()),()=>first,store)('6488')).history.bars.at(-1).close,618);
});
test('availability and privacy are independent of object store permissions',async()=>{
  const store={get:async()=>{throw Error('disabled')},put:async()=>{throw Error('disabled')}};
  assert.equal((await load(()=>Response.json(sample()),()=>first,store)('6488')).status,200);
});

test('an old daily bulletin is never cached as the first close of the new year',async()=>{
  let calls=0;
  const get=load(url=>{
    if(url!==TPEX_DAILY_874)return bad();
    return Response.json(++calls===1?sample('1151231'):sample());
  },()=>first);
  assert.equal((await get('6488')).status,503);
  const fresh=await get('6488');
  assert.equal(fresh.status,200);assert.equal(calls,2);
  assert.equal(fresh.history.bars.at(-1).date,'2027-01-04');
});
test('an idle installation catches up across workers within the daily backfill limit and never manufactures missing days',async()=>{
  const store=mockedStore(),days=[],now=Date.parse('2027-01-21T07:26Z');
  let pm=0;
  const upstream=url=>{
    if(url===TPEX_DAILY_874){days.push('1160121');return Response.json(sample('1160121'))}
    if(url.includes('stk_wn1430_result')){
      const day=new URL(url).searchParams.get('d').replaceAll('/','');
      days.push(day);
      return new Response(csv(sample(day)));
    }
    if(url.includes('tradingStock'))pm++;
    return bad();
  };
  const d=await load(upstream,()=>now,store)('6488');
  assert.equal(days.length,14);
  assert.equal(d.status,200);
  assert.deepEqual(d.history.bars.slice(-14).map(b=>b.date),
    ['04','05','06','07','08','11','12','13','14','15','18','19','20','21'].map(day=>'2027-01-'+day));
  assert.equal(d.history.partial,false);assert.equal(d.history.bars.length,180);
  assert.equal(pm,0);assert.equal(new Set(days).size,14);
  const next=await load(()=>{throw Error('offline')},()=>now,store)('8069');
  assert.equal(next.status,200);assert.equal(next.history.bars.at(-1).close,148.5);
});

test('a sparse 20-session gap reserves fallback capacity, the next cold worker reuses the previous six files',async()=>{
  const store=mockedStore(),dates=new Set(),now=Date.parse('2027-01-29T07:26Z');
  const upstream=url=>{
    if(url===TPEX_DAILY_874){dates.add('1160129');return Response.json(sample('1160129'))}
    if(!url.includes('stk_wn1430_result'))return bad();
    const day=new URL(url).searchParams.get('d').replaceAll('/','');
    assert.ok(!dates.has(day));dates.add(day);
    return new Response(csv(sample(day)));
  };
  const first=await load(upstream,()=>now,store)('6488');
  assert.equal(first.status,503);assert.equal(first.history,undefined);
  assert.equal(dates.size,6);
  const result=await load(upstream,()=>now,store)('8069');
  assert.equal(result.status,200);assert.equal(dates.size,20);
  assert.equal(result.history.bars.at(-1).date,'2027-01-29');
  assert.equal(result.history.partial,false);
});
test('a new listing absent from every seed day uses actual post-listing dates even if monthly and listed feeds fail',async()=>{
  const symbol='9099';
  assert.ok(!archive.closes[symbol]);
  const get=load(url=>{
    if(url===TPEX_DAILY_874){
      const rows=sample('1160105');rows[0].SecuritiesCompanyCode=symbol;
      return Response.json(rows);
    }
    if(url.includes('stk_wn1430_result'))return new Response(csv(sample()));
    return bad();
  },()=>first+86400000);
  const {status,history:h}=await get(symbol);
  assert.equal(status,200);assert.equal(h.source,'TPEx 上櫃收盤日報');
  assert.deepEqual(h.bars.map(b=>[b.date,b.close]),[['2027-01-05',618]]);
});
