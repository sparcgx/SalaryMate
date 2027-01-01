import test from 'node:test';
import assert from 'node:assert/strict';
import {createPriceHistory} from '../server/price-history.mjs';
import {createHostedPriceHistory} from '../server/hosted-history-873.mjs';

const now=Date.parse('2027-01-02T02:00:00Z'),clock=()=>now;
const stock={market:'TW',symbol:'6488'};
const row=(day,close='604')=>[day,'','','','','',close,'','',''];
function provider(getMonth,getListed=()=>({stat:'沒有符合條件的資料'})){
  return async url=>{
    const {hostname,searchParams:q}=new URL(url);
    if(hostname==='www.twse.com.tw')return getListed(q.get('date'),q.get('stockNo'));
    if(hostname!=='www.tpex.org.tw')throw Error('unexpected provider');
    const month=q.get('date').slice(0,7),code=q.get('code');
    const data=await getMonth(month,code);
    return {stat:'ok',code,tables:[{data}]};
  };
}
const December=month=>month==='2026/12'?[row('115/12/31')]:[];
test('a failed November cannot turn a December fragment into a successful long query',async()=>{
  const read=provider(month=>{
    if(month==='2026/11')throw Error('timeout');
    return December(month);
  });
  const before=await createPriceHistory(read,clock)(stock,true);
  assert.equal(before.partial,true);assert.equal(before.bars.length,1);
  await assert.rejects(createHostedPriceHistory(read,clock)(stock,true),/部分月份/);
  const short=await createHostedPriceHistory(read,clock)(stock,false);
  assert.deepEqual(short,await createPriceHistory(read,clock)(stock,false));
});
test('a lone April after nine failed months triggers whole-series recovery',async()=>{
  const read=provider(month=>{
    if(month!=='2026/04')throw Error('unavailable');
    return Array.from({length:20},(_,i)=>row('115/04/'+String(i+1).padStart(2,'0')));
  });
  const before=await createPriceHistory(read,clock)(stock,true);
  assert.equal(before.partial,true);assert.equal(before.bars.length,20);
  await assert.rejects(createHostedPriceHistory(read,clock)(stock,true),/沒有可分析|部分月份/);
});
test('valid empty months and new listings keep real short histories',async()=>{
  for(const dataset of [December,m=>m==='2026/04'?[row('115/04/30')]:[]]){
    const reader=provider(dataset);
    const h=await createHostedPriceHistory(reader,clock)(stock,true);
    assert.equal(h.partial,false);assert.equal(h.bars.length,1);
    assert.deepEqual(h,await createPriceHistory(reader,clock)(stock,true));
  }
});
test('missing provider does not hide suspended TWSE history',async()=>{
  const read=provider(()=>{throw Error('no feed')},date=>date==='20260901'
    ?{stat:'OK',date,title:'115年 6488 測試',data:[row('115/09/01')]}:{stat:'查無資料'});
  const h=await createHostedPriceHistory(read,clock)(stock,true);
  assert.equal(h.source,'TWSE 每日收盤');assert.equal(h.bars[0].date,'2026-09-01');
});
test('preserves malformed-price flags and rejects same-day conflicts',async()=>{
  const long=d=>createHostedPriceHistory(provider(m=>m==='2026/12'?d:[]),clock)(stock,true);
  const invalid=await long([row('115/12/31'),row('115/12/30','1,01.00')]);
  assert.ok(invalid.partial);assert.equal(invalid.bars.length,1);
  await assert.rejects(long([row('115/12/31'),row('115/12/31','599')]),/同日價格/);
});
test('a wrong code or invalid monthly response cannot masquerade as valid empty data',async()=>{
  const raw=provider(December);
  for(const d of [{stat:'ok',code:'0050',tables:[{data:[]}]},{stat:'error',code:'6488'}]){
    const read=u=>u.includes('2026/11/')?d:raw(u);
    await assert.rejects(createHostedPriceHistory(read,clock)(stock,true),/部分月份/);
  }
});
test('in-flight months are shared only by identical instrument and are released on settlement',async()=>{
  const seen=[];
  const read=provider(async (month,code)=>{
    seen.push(month+':'+code);
    await new Promise(r=>setTimeout(r,2));
    return month==='2026/12'?[row('115/12/31',code==='6488'?'604':'90')]:[];
  });
  const lookup=createHostedPriceHistory(read,clock);
  const [a,b,c]=await Promise.all([lookup(stock,true),lookup(stock,true),lookup({...stock,symbol:'5274'},true)]);
  assert.deepEqual(a,b);assert.equal(a.bars[0].close,604);assert.equal(c.bars[0].close,90);
  assert.equal(seen.length,20);assert.equal(new Set(seen).size,20);
  await lookup(stock,true);assert.equal(seen.length,30);
});
test('a failed batch stops new TPEx requests and a fresh attempt can recover',async()=>{
  let failed=true,calls=0;
  const lookup=createHostedPriceHistory(provider(m=>{
    calls++;if(failed&&m==='2026/11')throw Error('offline');
    return December(m);
  }),clock);
  await assert.rejects(lookup(stock,true),/部分月份/);
  assert.equal(calls,3);
  failed=false;
  assert.equal((await lookup(stock,true)).partial,false);
  assert.equal(calls,13);
});
test('a slow month cannot consume the full client request budget',async()=>{
  let tick=now,count=0;
  const lookup=createHostedPriceHistory(provider(month=>{
    count++;tick=now+6501;return December(month);
  }),()=>tick);
  await assert.rejects(lookup(stock,true),/部分月份/);
  assert.equal(count,3);
});
test('market close is recomputed and the US route is unchanged',async()=>{
  let t=Date.parse('2027-01-04T05:29:59.999Z');
  const lookup=createHostedPriceHistory(provider(month=>month==='2027/01'?[row('116/01/04')]:December(month)),()=>t);
  assert.equal((await lookup(stock,true)).bars.at(-1).date,'2026-12-31');t++;
  assert.equal((await lookup(stock,true)).bars.at(-1).date,'2027-01-04');
  const us={market:'US',symbol:'AAPL'},read=async()=>({data:{symbol:'AAPL',tradesTable:{rows:[{date:'12/31/2026',close:'$123.45'}]}}});
  assert.deepEqual(await createHostedPriceHistory(read,clock)(us,true),await createPriceHistory(read,clock)(us,true));
});
