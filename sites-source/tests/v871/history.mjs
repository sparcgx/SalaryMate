import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const key='salarymate_v5_full_state';
const source=JSON.parse(await readFile(new URL('../android871/legacy-export.json',import.meta.url),'utf8'));

// Read the persisted document, not the active interface's compatibility view.
async function stored(page){
  const state=await page.context().storageState();
  const origin=state.origins.find(r=>r.origin===new URL(page.url()).origin);
  return JSON.parse(origin.localStorage.find(x=>x.name===key).value);
}
function original(a,b,path=''){
  if(Array.isArray(a)){
    assert(Array.isArray(b),path);
    assert.equal(b.length,a.length,path+'.length');
    return a.reduce((sum,r,i)=>sum+original(r,r?.id?b.find(x=>x.id===r.id):b[i],path+'.'+i),0);
  }
  if(a && typeof a==='object'){
    assert(b && typeof b==='object',path);
    return Object.keys(a).reduce((sum,k)=>sum+original(a[k],b[k],path+'.'+k),0);
  }
  assert.equal(b,a,path);return 1;
}
export async function run(page){
  const app=new URL('SalaryMate.html',page.url());
  const init=page.url(),results=[];
  for(const v of [5,6,7]){
    await page.goto(init);
    await page.evaluate(({key,source})=>{
      localStorage.clear();sessionStorage.clear();localStorage.setItem(key,JSON.stringify(source));
    },{key,source});
    await page.goto(app.href+'?ui=v'+v);
    await page.waitForFunction(v=>window.SM79api?.view===v,v);
    const nets=()=>page.evaluate(()=>Object.fromEntries(SM79api.state().records.map(r=>[r.id,SM79api.net(r)])));
    const before=await nets();
    assert.deepEqual(before,{a20261:41600,a202612:137575,b20271:31600});
    await page.waitForFunction(()=>window.SM79api.state().sm79?.invest83?.history?.length>0,null,{timeout:16000});
    let n=0;
    for(let cycle=0;cycle<2;cycle++){
      if(cycle){await page.reload();await page.waitForFunction(v=>window.SM79api?.view===v,v)}
      const raw=await stored(page);
      assert.equal(raw.sm79.invest83.history.length,1);
      let fields=0;
      for(const k of ['records','yearEndEstimates','investmentRecords','stockPortfolio','salaryAdjustments','futureField']){
        fields+=original(source[k],raw[k],k);
      }
      assert.deepEqual(raw.records.map(r=>r.regularHours),[0,0,0]);
      assert.deepEqual(await nets(),before);
      if(cycle)assert.equal(fields,n);
      n=fields;
    }
    const controls=structuredClone(source);
    const r=controls.records[0];
    Object.assign(r,{employmentMode:'dispatch_hourly',baseHourlyRate:210,regularHours:128,baseSalary:26880});
    const other=controls.records[2];
    Object.assign(other,{employmentMode:'dispatch_hourly',baseHourlyRate:200,baseSalary:34800});
    delete other.regularHours;
    await page.goto(init);
    await page.evaluate(({key,controls})=>{localStorage.clear();localStorage.setItem(key,JSON.stringify(controls))},{key,controls});
    await page.goto(app.href+'?ui=v'+v);
    await page.waitForFunction(v=>window.SM79api?.view===v,v);
    const hourly=await page.evaluate(()=>Object.fromEntries(SM79api.state().records.map(r=>[r.id,[r.regularHours,r.baseSalary]])));
    assert.deepEqual(hourly.a20261,[128,26880]);
    assert.deepEqual(hourly.b20271,[174,34800]);
    results.push({v,net:before,snapshotCount:1,originalFields:n,monthly:[0,0,0],reloaded:true,hourly});
  }
  return results;
}
