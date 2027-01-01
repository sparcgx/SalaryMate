import test from 'node:test';
import assert from 'node:assert/strict';
import {si,now,take,history,independent,near} from './engine.mjs';

test('Wilder RSI seed, real recurrence, flat and zero-loss/zero-gain series',()=>{
 const seed=[44.34,44.09,44.15,43.61,44.33,44.83,45.1,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28];
 near(si.rsi(seed),70.46413502109705);
 assert.equal(si.rsi(seed.slice(1)),null);
 for(const [n,v] of [[0,50],[1,100],[-1,0]])assert.equal(si.rsi(Array.from({length:64},(_,i)=>100+i*n)),v);
 for(const p of [0,-1,1.1,null,NaN])assert.equal(si.rsi(seed,p),null);
 for(const v of [NaN,null,'44',Infinity,undefined])assert.equal(si.rsi([...seed,v]),null);
});
test('100 deterministic TW/US series · 1500 metrics vs weighted RSI, Welford log variance and exhaustive drawdown',()=>{
 let u=19834;
 for(let i=0;i<100;i++){
   let close=10**(i%6-1);
   const h=history(61+i%120,()=>{u=u*16807%2147483647;close*=1+0.07*(u/2147483647-.5);return close},i%2?'TW':'US');
   const expected=independent(h.bars.map(b=>b.close)), raw=JSON.stringify(h);
   const r=take(h);
   assert.equal(r.status,'ready');
   assert.equal(Object.keys(expected).length,15);
   for(const [key,value] of Object.entries(expected))near(r.metrics[key],value);
   assert.equal(JSON.stringify(h),raw);
 }
});
test('N-session changes require N+1 observations. Moving averages use N observations',()=>{
 for(const n of [1,5,6,14,15,19,20,21,59,60,61,120,179,180]){
   const r=take(history(n,i=>1+i/100));
   assert.equal(r.status,n>=60?'ready':'unavailable');
   const o=r.observations;
   assert.equal(o.rsi!==null,n>=15);
   assert.equal(o.volatility!==null,n>=21);
   for(const k of [1,5,20,60]){
     assert.equal(o['change'+k]!==null,n>k);
     if(n>k)near(o['change'+k],k/(1+(n-1-k)/100));
   }
   for(const k of [20,60])assert.equal(o['sma'+k]!==null,n>=k);
   assert.equal(o.maxDrawdown!==null,n>=60);
 }
 const s=take(history(180)).bars;
 assert.equal(s.at(-120).sequence,61);assert.ok(s.at(-120).sma60);
});
test('Drawdown respects chronological order, start of window, new peak and subsequent recovery',()=>{
 const r=take(history(90,i=>i<30?109:i<50?100:i<51?110:i<52?98:i<55?85:i<58?94:i<60?105:i<62?115:i<85?125:120));
 const t=r.metrics;
 assert.equal(t.peakDate,r.bars[50].date);assert.equal(t.troughDate,r.bars[52].date);
 near(t.maxDrawdown,-25/110*100);near(t.currentDrawdown,-4);
 const b=take(history(90,i=>i<30?116:100)).metrics;
 assert.equal(b.maxDrawdown,0);assert.equal(b.currentDrawdown,0);
});
test('TW and US close boundaries, 2026 → 2027, typhoons, Lunar New Year, DST, early close and unknown year',()=>{
 for(const [m,time,expected] of [
 ['TW','2026-07-10T09:00','2026-07-09'],['TW','2026-10-23T09:00','2026-10-22'],
 ['TW','2027-01-01T01:00','2026-12-31'],['TW','2027-01-04T05:29','2026-12-31'],
 ['TW','2027-01-04T05:30','2027-01-04'],['TW','2027-02-10T16:05','2027-02-01'],
 ['TW','2027-02-11T05:30','2027-02-11'],['TW','2027-12-31T06:30','2027-12-30'],
 ['US','2026-11-27T17:59','2026-11-25'],['US','2026-11-27T18:00','2026-11-27'],
 ['US','2026-12-24T18:00','2026-12-24'],['US','2027-01-03T02:30','2026-12-31'],
 ['US','2027-01-04T20:59','2026-12-31'],['US','2027-01-04T21:00','2027-01-04'],
 ['US','2027-03-15T19:59','2027-03-12'],['US','2027-03-15T20:00','2027-03-15'],
 ['US','2027-11-26T17:59','2027-11-24'],['US','2027-11-26T18:00','2027-11-26'],
 ['TW','2032-01-06T20:00',''],['US','2032-01-06T20:00','']
 ])assert.equal(si.expectedClose(m,Date.parse(time+'Z')),expected,time);
 assert.equal(si.expectedClose('unknown',now),'');
 assert.equal(si.expectedClose('US',NaN),'');
});
test('Out-of-order, repeated, conflicting and future observations cannot silently change results',()=>{
 const h=history(),day=h.bars[80], ref=take(h).metrics;
 h.bars.push({...day,nonComparable:true},{date:'2027-01-04',close:5000});
 h.bars.reverse();
 const r=take(h);assert.deepEqual(r.metrics,ref);
 assert.equal(r.notes.length,2);assert.ok(r.bars[80].nonComparable);
 h.bars.push({...day,close:day.close+1},day);
 const conflict=take(h);
 assert.equal(conflict.signal,undefined);assert.equal(conflict.bars.some(b=>b.date===day.date),false);
 assert.ok(conflict.issues[0].includes(day.date));
});
test('A gap breaks plot, moving averages, momentum and changes until each has a full new segment',()=>{
 const h=history(180,undefined,'TW');const firstMissing=h.bars.splice(-20,1)[0];
 const r=take(h);
 assert.equal(r.status,'unavailable');assert.equal(r.gaps[0].date,firstMissing.date);
 assert.equal(r.bars.at(-19).breakBefore,true);
 assert.equal(r.bars.at(-1).sequence,19);
 assert.equal(r.observations.sma20,null);
 assert.equal(r.observations.volatility,null);
 assert.equal(r.observations.maxDrawdown,null);
 assert.notEqual(r.observations.change5,null);
 const old=history(180,undefined,'TW');old.bars.splice(-61,1);
 const clear=take(old);
 assert.equal(clear.status,'ready');assert.equal(clear.metrics.change60,null);
});
test('Corporate actions and jumps at exactly ±20% interrupt the series. X-only events remain a visible warning',()=>{
 for(const update of [{corporateAction:true},{close:80},{close:120}]){
   const h=history(100,()=>100);Object.assign(h.bars.at(-2),update);
   const r=take(h);assert.equal(r.signal,undefined);assert.equal(r.events[0].severe,true);assert.ok(r.bars.at(-2).breakBefore);
 }
 const h=history(100,()=>100);Object.assign(h.bars.at(-20),{nonComparable:true,close:101});
 const r=take(h);assert.ok(r.metrics);assert.equal(r.events[0].severe,false);assert.ok(r.risks.some(t=>t.includes(h.bars.at(-20).date)));
});
test('Partial, stale, empty, unverified adjustments and invalid sessions never generate a direction',()=>{
 for(const mutate of [
   h=>h.bars.pop(),h=>h.bars.splice(0),h=>h.partial=true,h=>delete h.adjustment,h=>h.market='HK',
   h=>h.bars.push({date:'2026-02-31',close:200}),h=>h.bars.at(-2).close='5',
   h=>h.bars.at(-1).close=-1,h=>h.bars.at(-1).close=Infinity,h=>h.bars.at(-1).close=NaN,
   h=>h.bars.push({date:'2026-12-25',close:100}),h=>h.bars=Array(601).fill({date:'2026-12-30',close:102})
 ]){
   const h=history();mutate(h);const r=take(h);
   assert.equal(r.signal,undefined);assert.equal(r.metrics,null);assert.ok(r.issues.length);
 }
 const r=si.analyze(history(),{now:Date.parse('2032-03-14T18:00:00Z')});
 assert.equal(r.metrics,null);assert.equal(r.observations,undefined);
 assert.equal(si.analyze(null).status,'unavailable');
});
test('Buy watch, hold, reduce, neutral and extreme momentum remain distinct, explainable states',()=>{
 const signals=new Set();
 for(let i=-40;i<=40;i++){
   const h=history(100,j=>100+j*i*0.005+1.2*Math.cos(j/2));
   const r=take(h);
   signals.add(r.signal);assert.ok(r.reasons.length>=3);
   if(r.signal==='buy')assert.ok(r.metrics.rsi<=65&&r.metrics.rsi>=45&&r.metrics.distance20<5&&r.metrics.volatility<60);
 }
 assert.deepEqual([...signals].sort(),['buy','hold','neutral','reduce','wait']);
 assert.equal(take(history(100,()=>100)).title,'價格持平');
});
