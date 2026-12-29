// Test the file: entry directly in a fresh browser alongside all three views.
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
const {chromium}=createRequire(resolve('runner.cjs'))('playwright-core');
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [artifact,dir='browser-results']=process.argv.slice(2);
assert(artifact,'file.mjs PATH_TO_OFFLINE_HTML [OUT_DIR]');
await mkdir(dir,{recursive:true});
const file=pathToFileURL(artifact).href;
const report={sha256:createHash('sha256').update(await readFile(artifact)).digest('hex'),rows:[],errors:[]};
const fixture=JSON.parse(await readFile(new URL('../v870/fixture.json',import.meta.url),'utf8'));
Object.assign(fixture.companies[0],{baseSalary:34000,mealAllowance:3000,positionAllowance:6000});
fixture.yearEndEstimates=[{companyId:'a',year:2025,months:1.9,rate:5,baseMode:'base'}];
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
report.browser=browser.version();
const ctx=await browser.newContext({timezoneId:'Asia/Taipei',locale:'zh-TW',serviceWorkers:'block'});
const page=await ctx.newPage();
await ctx.route(/^https?:/,r=>r.abort());
await page.addInitScript(f=>{
  if(location.protocol==='file:'&&!localStorage.getItem('salarymate_v5_full_state')){
    localStorage.setItem('salarymate_v5_full_state',JSON.stringify(f));
    localStorage.setItem('salarymate_ui_intro_72','1');
    localStorage.setItem('salarymate_v5_language','zh');
    localStorage.setItem('salarymate_shared_style_v1','default');
    localStorage.setItem('salarymate_shared_palette_v1','horizon');
  }
},fixture);
page.on('pageerror',e=>report.errors.push(e.message));
try{
 for(const [v,y,expected,next] of [[7,2026,'meal','base'],[5,2027,'base','fixed'],[6,2027,'fixed','meal'],[7,2026,'base',null],[5,2027,'fixed',null],[6,2025,'base',null]]){
  await page.goto(file+'?ui=v'+v);
  await page.waitForFunction(()=>window.SM79api&&window.SalaryMateThemeBridge,null,{timeout:12000});
  const row=await page.evaluate(async ([v,y,next])=>{
    const q=s=>document.querySelector(s);
    const select=(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));if(el.isConnected)el.dispatchEvent(new Event('change',{bubbles:true}))};
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    const click=s=>q(s).click();
    select(q(v===5?'#yearFilter':'#yearSelect'),String(y));await tick();
    if(v===5){click('.tab-btn[data-tab=tax]');click('[data-v5=annual-tab][data-value=tools]');click('[data-salary-tab=yearend]')}
    else if(v===6){click('.nav-tab[data-tab=payroll]');click('[data-payroll-sub=yearend]')}
    else {click('[data-nav=payroll]');click('[data-nav="payroll:yearend"]')}
    await tick();
    const basis=q('[name=baseMode]'),start=basis.value;
    if(next){
      select(basis,next);if(v===5)click('#yearEndForm [type=submit]');await tick();
    }
    const data=SalaryMateShell.completeExport(SM79api.state());
    return {v:SM79api.view,y,start,end:q('[name=baseMode]').value,old:data.yearEndEstimates.find(x=>x.year===2025).months,
      tx:data.stockPortfolio.transactions.length,slips:data.records.length};
  },[v,y,next]);
  report.rows.push(row);
  console.log(row);
  assert.deepEqual(row,{v,y,start:expected,end:next||expected,old:1.9,tx:5,slips:4});
 }
 assert.deepEqual(report.errors,[]);
 report.passed=true;
}finally{await writeFile(join(dir,'file.json'),JSON.stringify(report,null,2));await browser.close()}
