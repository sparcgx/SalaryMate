import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import '../releases/web/v7.6.1/src/portfolio.js';

// The archived 6.0/7.0 FIFO function was identical in 7.6.0 and 7.6.1.
const archived = await readFile(new URL('../releases/web/v7.6.0/src/v7.html', import.meta.url), 'utf8');
const old = archived.match(/      function calculatePortfolio\(year = ui\.selectedYear\) \{[\s\S]*?\n      \}/)[0];
const previous = Function('state','year','const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;\n' +
  old + '\nreturn calculatePortfolio(year);');
const current = globalThis.SalaryMatePortfolio.calculate;
function equalResult(now, before, label) {
  if (typeof before === 'number') {
    assert.ok(Math.abs(now - before) <= Math.max(1e-8, Math.abs(before) * 1e-12), label+' '+now+' / '+before);
  } else if (before && typeof before === 'object') {
    assert.deepEqual(Object.keys(now).sort(),Object.keys(before).sort(),label);
    for (const key of Object.keys(before)) equalResult(now[key],before[key],label+'.'+key);
  } else assert.equal(now,before,label);
}
function book(seed, count=90) {
  let value=seed+1;
  const random=()=>((value=(Math.imul(1664525,value)+1013904223)>>>0)/2**32);
  const assets=[{id:'tw',currency:'TWD',quotePrice:187.25},{id:'us',currency:'USD',quoteFx:31.72,quotePrice:39.47}];
  const transactions=[];
  const quantities=[0,0];
  for (let i=0; i<count; i++) {
    const n=random()<0.5?0:1, held=quantities[n], pick=random();
    const date=new Date(Date.UTC(2025,10,1)+Math.floor(i/2)*86400000).toISOString().slice(0,10);
    const tx={id:'t'+i,assetId:assets[n].id,date,time:'09:15',fx:n===0?1:28+random()*6,fee:0.31,tax:0.07};
    if (held===0 || pick<0.45) {
      tx.type=held===0&&i<3?'opening':'buy'; tx.quantity=Math.round(random()*5000+1)/1000; tx.price=25+random()*130;
      quantities[n]+=tx.quantity;
    } else if (pick<0.78) {
      tx.type='sell'; tx.quantity=pick<0.52?held:held*0.41; tx.price=28+random()*90;
      quantities[n]-=tx.quantity;
    } else if (pick<0.89) {
      tx.type='split'; tx.quantity=pick<0.84?0.5:2; quantities[n]*=tx.quantity;
    } else { tx.type='dividend'; tx.amount=19+random()*12; }
    transactions.push(tx);
  }
  return {stockPortfolio:{assets,transactions},investmentRecords:[{date:'2026-02-12',amount:163}]};
}
test('150 synthetic FIFO ledgers match the previous events, lots, balances, FX and year totals',()=>{
  for (let i=0;i<150;i++) {
    const state=book(i);
    equalResult(current(state,2025+i%2),previous(state,2025+i%2),'ledger '+i);
  }
});
test('selling a high-value lot preserves a small remaining cost and the historical dust rule',()=>{
  const state=book(0,0), trades=state.stockPortfolio.transactions;
  const common={assetId:'us',date:'2026-01-12',time:'14:00',fx:32};
  for(const [type,quantity,price] of [['buy',1,1e16],['buy',0.001,0.01],['sell',1,1e16],['sell',0.000999993,1]]) {
    trades.push({...common,type,quantity,price});
    equalResult(current(state,2026),previous(state,2026),'extreme lot');
  }
});
test('10,000 trades retain their results during the FIFO benchmark',()=>{
  const state=book(0,0);
  for(let i=0;i<10000;i++)state.stockPortfolio.transactions.push({
    id:'t'+i,assetId:'us',type:i<5000?'buy':'sell',date:'2026-01-12',time:'09:00',
    quantity:1,price:42.5,fee:0.5,tax:0,fx:31.5});
  const measure=fn=>{
    for(let i=0;i<3;i++)fn(state,2026);
    const ms=[];
    for(let i=0;i<11;i++){const start=performance.now();fn(state,2026);ms.push(performance.now()-start);}
    return Number(ms.sort((a,b)=>a-b)[5].toFixed(2));
  };
  const now=current(state,2026),before=previous(state,2026);
  assert.deepEqual(now,before);
  console.log('FIFO_BENCHMARK',JSON.stringify({trades:10000, samples:11, previousMs:measure(previous), currentMs:measure(current)}));
});
