import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeQuotes873} from '../../scripts/v873/quote-guard.mjs';
const book=()=>JSON.parse(readFileSync(new URL('../android871/legacy-export.json',import.meta.url)));
test('The quote delta keeps legacy trades, raw salary records and fields hidden by the active adapter',()=>{
  const a=book(), dest=a.stockPortfolio.assets[0];
  dest.marketInfo={future:'custom'};dest.extra={v:1};
  a.stockPortfolio.marketData={lastCloseSync:{US:'2026-12-29'},future:1};
  const expected=structuredClone(a);
  const before={assets:[{...dest,category:'default',extra:undefined,marketInfo:{}}],marketData:{}};
  const after=structuredClone(before);
  Object.assign(after.assets[0],{quotePrice:123,marketInfo:{exchange:'TWSE'},name:'tempting override',extra:2,account:'incorrect'});
  after.marketData={updated:1,lastCloseSync:{TW:'2026-12-31'},autoRefresh:false,unrelated:2};
  Object.assign(expected.stockPortfolio.assets[0],{quotePrice:123,marketInfo:{exchange:'TWSE',future:'custom'}});
  Object.assign(expected.stockPortfolio.marketData,{updated:1,lastCloseSync:{US:'2026-12-29',TW:'2026-12-31'}});
  assert.deepEqual(mergeQuotes873(a,before,after),expected);
});
test('Matching by ID preserves a manual holding of the same symbol in another account',()=>{
  const a=book();
  a.stockPortfolio.assets.push({...a.stockPortfolio.assets[0],id:'manual',account:'B',priceUpdateMode:'manual'});
  const before=structuredClone(a.stockPortfolio),after=structuredClone(before);
  after.assets[0].quotePrice=202;
  after.assets.reverse();
  const updated=mergeQuotes873(a,before,after).stockPortfolio;
  assert.equal(updated.assets[0].quotePrice,202);
  assert.deepEqual(updated.assets[1],before.assets[1]);
  assert.deepEqual(updated.transactions,before.transactions);
});
test('Reject ambiguous or changed instruments and invalid raw market metadata',()=>{
  const base=book(),before=base.stockPortfolio,after=structuredClone(before);
  after.assets[0].quotePrice=103;
  for(const alter of [
    p=>p.assets.push({...p.assets[0]}),p=>p.assets[0].symbol='2330',p=>p.assets[0].market='US',
    p=>p.assets[0].currency='USD',p=>p.assets.pop()
  ]){
    const a=book();alter(a.stockPortfolio);
    assert.throws(()=>mergeQuotes873(a,before,after),/Ambiguous/);
  }
  const a=book();a.stockPortfolio.marketData=[];
  assert.throws(()=>mergeQuotes873(a,before,{...after,marketData:{updated:1}}),/Invalid market/);
});
