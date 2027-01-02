// Run from a throwaway folder with playwright-core installed and verified APK assets extracted locally.
// No real app storage or live endpoints are used.
const {chromium}=require('node:module').createRequire(require('node:path').resolve('test.cjs'))('playwright-core');
const assert=require('assert/strict'),path=require('path');
const origin='https://salarymate.sparcgx2420.chatgpt.site';
const previousVersion=process.argv[4]||'7.7.8';
assert.ok(['7.7.8','8.7.1','8.7.2','8.7.3','8.7.4'].includes(previousVersion));
const data={schemaVersion:15,appVersion:'7.7.8',companies:[{id:'ex',name:'覆蓋測試',isCurrent:true,baseSalary:43210,employmentStartDate:'2025-02-01'}],records:[{id:'record',year:2026,month:12,baseSalary:43210,companyId:'ex',payDate:'2026-12-01',note:'測試 7.7.8'}],overtimeLogs:[],leaveRecords:[],compTimeCredits:[],compTimeSettlements:[],yearEndEstimates:[],salaryAdjustments:[],investmentRecords:[],stockPortfolio:{assets:[],transactions:[]},uiPreferences:{selectedYear:2026}};
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--disable-background-networking','--disable-extensions','--disable-sync','--no-first-run','--disable-component-update']});
 try{
 for(const code of ['v7','v6','v5']){
   const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   let folder=path.resolve(process.argv[2]),failure=false;
   await ctx.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(url.origin!==origin||!/^(?:index\.html|android-[\w-]+\.js|art\/[\w-]+\.webp)$/.test(name))return route.abort();
    if(failure&&name==='android-v7.js')return route.abort();
    return route.fulfill({path:path.resolve(__dirname,folder,name),contentType:name.endsWith('.html')?'text/html;charset=utf-8':name.endsWith('.webp')?'image/webp':'application/javascript;charset=utf-8'});
   });
   await ctx.addInitScript(()=>{
     window.rawRead=Storage.prototype.getItem.bind(localStorage);
     window.rawPut=Storage.prototype.setItem.bind(localStorage);
     window.Capacitor={getPlatform:()=>'android',isNativePlatform:()=>true,Plugins:{BackupFile:{}}};
     Object.defineProperty(navigator,'onLine',{get:()=>false});
   });
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   page.on('dialog',d=>d.dismiss());
   page.on('console',m=>{if(m.type()==='error')console.log(code,m.text().slice(0,160))});
   page.on('domcontentloaded',()=>console.log(code,'DOM ready',folder.split(path.sep).at(-1)));
   page.setDefaultTimeout(30000);
   await page.goto(origin+'/');
   await page.evaluate(({code,data})=>{rawPut('salarymate_v5_full_state',JSON.stringify(data));rawPut('salarymate_ui_choice',code)},{code,data});
   const read=async()=>{await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('43,210'));return page.evaluate(()=>[SalaryMateShell.current,rawRead('salarymate_v5_full_state'),rawRead('salarymate_ui_choice')]);};
await page.reload();const before=await read();assert.equal(await page.evaluate(()=>SalaryMateShell.version),previousVersion);
   folder=path.resolve(process.argv[3]);await page.reload();const after=await read();assert.equal(await page.evaluate(()=>SalaryMateShell.version),'8.7.4');
   assert.deepEqual(after,before);assert.equal(after[0],code);
   if(code==='v7'){
     failure=true;await page.reload();await page.getByText('切換介面',{exact:true}).click();
     await page.locator('smx-ui-chooser [data-sx-pick="v6"]').waitFor();
     assert.equal(await page.evaluate(()=>rawRead('salarymate_v5_full_state')),before[1]);
     failure=false;
     await page.goto(origin+'/?ui=constructor');
     assert.equal((await read())[0],code);
   }
   // With transactions, the 8.3 timer will add a performance point shortly
   // after first paint. It must not commit a normalized view of a legacy book.
   const fixture=JSON.parse(require('node:fs').readFileSync(path.join(__dirname,'../v870/fixture.json')));
   fixture.schemaVersion=15;
   fixture.appVersion='7.7.8';
   fixture.updatedAt='2025-12-31T16:00:01.000Z';
   Object.assign(fixture.companies[0],{baseSalary:34000,mealAllowance:3000,baseHourlyRate:0,otherLegacyField:'retain'});
   Object.assign(fixture.companies[1],{baseSalary:41500,mealAllowance:2750,baseHourlyRate:0});
   fixture.leaveRecords[0].customHours=0;
   fixture.records[0].customEarnings=[{id:'custom-a',amount:1500,name:'其他津貼',legacy:'keep'}];
   fixture.uiPreferences={...fixture.uiPreferences,companyFilter:'ALL',futureKey:'test'};
   fixture.stockPortfolio={assets:[{id:'s1',market:'TW',symbol:'0050',currency:'TWD',name:'合成 ETF',account:'QA'}],
     transactions:[{id:'tx1',assetId:'s1',type:'buy',date:'2024-05-01',time:'10:10',quantity:8,price:101,fee:0,tax:0,fx:1},
       {id:'tx2',assetId:'s1',type:'dividend',date:'2024-09-01',time:'09:30',amount:355,fee:0,tax:0,fx:1}]};
   fixture.yearEndEstimates=[{companyId:'a',year:2025,baseMode:'fixed',months:3.25},
     {id:'historic',companyId:'b',year:2025,baseMode:'custom',customBase:47600,fixedMonths:1.5}];
   const key='salarymate_v5_full_state';
   await page.evaluate(({key,fixture})=>rawPut(key,JSON.stringify(fixture)),{key,fixture});
   await page.goto(origin+'/?ui='+code);
   await page.waitForFunction(key=>JSON.parse(rawRead(key))?.sm79?.invest83?.history?.length===1,key);
   const stored=await page.evaluate(key=>JSON.parse(rawRead(key)),key);
   const {history}=stored.sm79.invest83;
   assert.equal(history[0].dividends,355);
   assert.equal(history[0].invested,808);
   delete stored.sm79;
   assert.deepEqual(stored,fixture);
   const first=await page.evaluate(key=>rawRead(key),key);
   await page.reload();
   await page.waitForTimeout(2000);
   assert.equal(await page.evaluate(key=>rawRead(key),key),first);
   assert.deepEqual(errors,[]);
   console.log('PASS', code, 'automatic capture adds one point only, all legacy fields preserved across reload');
   // Check the persisted ledger itself after a change, bypassing projection by
   // each layout's adapter. A normalized view can mask writes to unrelated rows.
   const edit=async(readOnly=false)=>page.evaluate(async({code,readOnly})=>{
     const q=s=>document.querySelector(s),click=s=>q(s).click();
     const tick=()=>new Promise(res=>setTimeout(res,120));
     const classic=code==='v5';
     const form=()=>q(classic?'#yearEndForm':'#yearEndSimForm');
     const year=()=>q(classic?'#yearFilter':'#yearSelect');
     const company=()=>q(classic?'#yearEndCompany':'#companySelect');
     const set=(el,value)=>{
       el.value=String(value);
       if(el.value!==String(value))throw Error('Cannot select '+value);
       el.dispatchEvent(new Event('input',{bubbles:true}));
       if(el.isConnected)el.dispatchEvent(new Event('change',{bubbles:true}));
     };
     if(classic){
       click('.tab-btn[data-tab="tax"]');click('[data-v5="annual-tab"][data-value="tools"]');click('[data-salary-tab="yearend"]');
     }else if(code==='v6'){
       click('.nav-tab[data-tab="payroll"]');click('[data-payroll-sub="yearend"]');
     }else{click('[data-nav="payroll"]');click('[data-nav="payroll:yearend"]')}
     await tick();
     const results=[];
     for(const [id,mode] of [['a','fixed'],['b','base']]){
       if(year().value!=='2026'){set(year(),2026);await tick()}
       if(company().value!==id){set(company(),id);await tick()}
       const field=()=>form().elements.baseMode;
       if(!readOnly){
         set(field(),mode);
         if(classic)form().querySelector('button[type=submit]').click();
         await tick();
       }
       results.push(field().value);
     }
     set(year(),2027);await tick();
     for(const id of ['a','b']){
       set(company(),id);await tick();
       results.push(form().elements.baseMode.value);
     }
     return results;
   },{code,readOnly});
   const verify=async()=>{
     const now=await page.evaluate(key=>JSON.parse(rawRead(key)),key);
     const expected=JSON.parse(first);
     const added=now.yearEndEstimates.filter(x=>x.year===2026);
     assert.equal(added.length,2,code+' current estimates');
     assert.equal(added.find(x=>x.companyId==='a').baseMode,'fixed');
     assert.equal(added.find(x=>x.companyId==='b').baseMode,'base');
     now.yearEndEstimates=now.yearEndEstimates.filter(x=>x.year!==2026);
     for(const [id,mode] of [['a','fixed'],['b','base']]){
       const co=expected.companies.find(x=>x.id===id);
       co.annualPayTables={...co.annualPayTables,yearEndBasis:mode};
     }
     for(const k of ['uiPreferences','updatedAt'])delete now[k],delete expected[k];
     assert.deepEqual(now,expected);
   };
   const choices=['fixed','base','fixed','base'];
   assert.deepEqual(await edit(),choices);
   await verify();
   await page.reload();
   await page.waitForFunction(()=>!!window.SM79api&&!!document.querySelector('main'));
   assert.deepEqual(await edit(true),choices);
   await verify();
   assert.deepEqual(errors,[]);
   console.log('PASS',code,'two companies, 2026 → 2027, estimates and every original data field on disk after save and restart');
console.log('PASS',code,previousVersion,'→ 8.7.4 preserves ledger and selected UI',code==='v7'?'· missing bundle recovery and invalid query tested':'');
   await ctx.close();
 }
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
