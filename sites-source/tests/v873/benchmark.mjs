// Benchmark the shipped code, not replicas. Synthetic history, no network or accounts.
// Run after scripts/desktop-873.mjs has reconstructed both offline artifacts.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Script,createContext} from 'node:vm';
import {strict as assert} from 'node:assert';
import {history,asset,now,near} from './engine.mjs';
import {cpus} from 'node:os';
const versions=['8.7.2','8.7.3'], suites={};
const result={time:new Date().toISOString(),node:process.version,os:process.platform,cpu:cpus()[0]?.model,mode:'fixed US calendar, cached network response, 90 synthetic closes, 7 alternating passes',versions:{}};
const h=history(90);
for(const v of versions){
  const html=readFileSync(new URL('../../releases/web/v'+v+'/SalaryMate.html',import.meta.url),'utf8');
  const src=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
  const start=src.lastIndexOf('(function (root) {',src.indexOf('const BASE_CALENDARS = {'));
  const anchor=src.indexOf('root.SalaryMateInsights = Object.freeze({',start);
  const code=src.slice(start,src.indexOf('})(window);',anchor)+11);
  const ctx=createContext({window:{},Date:class extends Date{static now(){return now}}});
  new Script(code).runInContext(ctx);
  const si=ctx.window.SalaryMateInsights;
  si._test.memo.set('US:AAPL',{data:h,loaded:now,expected:'2026-12-31'});
  const cold=()=>si.analyze(h,{now}).metrics, warm=()=>si.cached(asset).result.metrics;
  for(let i=0;i<10;i++){assert.ok(warm());assert.ok(cold())}
  suites[v]={cold,warm};
  result.versions[v]={hash:createHash('sha256').update(html).digest('hex'),cold:[],warm:[]};
}
for(const name of ['price','sma20','sma60','change20','rsi','maxDrawdown','volatility']){
  const [a,b]=versions.map(v=>suites[v].cold()[name]);near(a,b);
}
for(let i=0;i<7;i++)for(const v of i%2?[...versions].reverse():versions){
  for(const name of ['cold','warm']){
    const fn=suites[v][name], count=name==='warm'?120:50;
    const t=performance.now();
    for(let k=0;k<count;k++)fn();
    result.versions[v][name].push((performance.now()-t)/count);
  }
}
const med=arr=>[...arr].sort((a,b)=>a-b)[3];
for(const v of versions){
 const obj=result.versions[v];
 obj.medianMs={cold:med(obj.cold),warm:med(obj.warm)};
 console.log(v,obj.medianMs);
}
assert(result.versions['8.7.3'].medianMs.warm<result.versions['8.7.2'].medianMs.warm);
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');
