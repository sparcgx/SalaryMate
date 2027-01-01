// Run only with the synthetic backup exported by the QA copy of the old Android app.
// Test with the new APK's unpacked assets and an empty, offline browser context.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('node:module').createRequire(path.resolve('runner.cjs'))('playwright-core');
const [site,fixture,resultDir,...requested]=process.argv.slice(2);
const origin='https://salarymate.sparcgx2420.chatgpt.site';
const old=JSON.parse(fs.readFileSync(fixture,'utf8').replace(/^\uFEFF/,''));
assert.equal(old.companies[0].name,'覆蓋測試甲');
assert.equal(old.companies[1].name,'覆蓋測試乙');
assert.equal(old.records.length,3);
const details=[],cases=requested.length?requested:['start','encrypted','cancel','damaged','v6','v7'];
fs.mkdirSync(resultDir,{recursive:true});
const dest=name=>path.join(resultDir,name);
function compare(a,b){
 const changed=[];let values=0;
 function walk(x,y,p=[]){
   if(Array.isArray(x)){
     if(!Array.isArray(y)||x.length!==y.length){changed.push([...p,'length'].join('.'));return}
     const id=r=>r?.id??(r?.companyId&&r.year?'@'+r.companyId+'-'+r.year:null);
     x.forEach((r,i)=>walk(r,id(r)==null?y[i]:y.find(o=>id(o)===id(r)),[...p,i]));return;
   }
   if(x&&typeof x==='object'){
     for(const [k,v] of Object.entries(x)){
       if(!p.length&&['appVersion','updatedAt','exportInfo'].includes(k))continue;
       walk(v,y?.[k],[...p,k]);
     }
     return;
   }
   if(x!==y)changed.push(p.join('.'));
   else values++;
 }
 walk(a,b);return {values,changed};
}
async function run(browser,mode){
 const report={mode,errors:[],layouts:[]},ctx=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block',isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
 const page=await ctx.newPage();
 page.setDefaultTimeout(12500);
 page.on('pageerror',e=>{report.errors.push(e.message);console.log(mode,'pageerror',e.message)});
 page.on('dialog',d=>d.accept());
 await ctx.route('**/*',r=>{
   const u=new URL(r.request().url()),name=u.pathname==='/'?'index.html':u.pathname.slice(1);
   if(u.origin!==origin||!/^(?:index\.html|android-[\w-]+\.js|art\/[\w-]+\.webp)$/.test(name))return r.abort();
   return r.fulfill({path:path.join(path.resolve(site),name),contentType:name.endsWith('.html')?'text/html;charset=utf-8':name.endsWith('.webp')?'image/webp':'application/javascript;charset=utf-8'});
 });
 await ctx.addInitScript(({mode,old})=>{
   Object.defineProperty(navigator,'onLine',{get:()=>false});
   const get=Storage.prototype.getItem.bind(localStorage);
   window.ledger=()=>JSON.parse(get('salarymate_v5_full_state'));
   window.openCount=0;
   window.Capacitor={getPlatform:()=>'android',isNativePlatform:()=>true,Plugins:{BackupFile:{
     openDocument:async()=>{
       window.openCount++;
       if(mode==='cancel')throw Object.assign(Error('cancel'),{code:'OPEN_CANCELLED'});
       const data=mode==='damaged'?'{broken':JSON.stringify(mode==='encrypted'?await SalaryMateBackup.encrypt(old,'migration-fixture'):old);
       return {data,fileName:'SalaryMate_Test.json',size:new TextEncoder().encode(data).length};
     },
     saveDocument:async o=>{
       const bytes=o.encoding==='base64'?Uint8Array.from(atob(o.data),c=>c.charCodeAt(0)):new TextEncoder().encode(o.data);
       window.saved=JSON.parse(new TextDecoder().decode(bytes));
       return {verified:true,fileName:o.fileName,size:bytes.length};
     }
   }}};
   window.invokeAction=name=>{
     const el=document.querySelector('[data-action="'+name+'"]');
     if(el)return el.click();
     const b=document.createElement('button');b.dataset.action=name;document.body.appendChild(b);b.click();b.remove();
   };
 },{mode,old});
 try{
  await page.goto(origin);
  await page.locator('#sm-android-migrate').waitFor();
  if(mode==='start'){
   for(const width of [320,360,390,600,768,1024,1440]){
    await page.setViewportSize({width,height:width<600?740:1024});
    const measurements=await page.evaluate(()=>{
      const button=document.querySelector('#sm-android-migrate');
      const box=button.getBoundingClientRect(),cards=document.querySelector('.sx-cards').getBoundingClientRect();
      return {width:innerWidth,scroll:document.documentElement.scrollWidth,height:box.height,clipped:button.scrollWidth>button.clientWidth+1,overlap:box.bottom>cards.top+1};
    });
    report.layouts.push(measurements);
    if([320,390,768,1440].includes(width))await page.screenshot({path:dest('first-'+width+'.png'),fullPage:true});
    assert.equal(measurements.scroll,width);assert.ok(measurements.height>=44&&!measurements.clipped&&!measurements.overlap);
   }
   await page.setViewportSize({width:390,height:844});
  }
  assert.equal(await page.evaluate(()=>ledger()),null);
  const classic=!['v6','v7'].includes(mode);
  await Promise.all([page.waitForNavigation(),page.locator(classic?'#sm-android-migrate':'[data-sx-pick="'+mode+'"]').click()]);
  if(!classic)await page.evaluate(()=>invokeAction('trigger-import-json'));
  await page.waitForFunction(()=>window.openCount===1);
  assert.equal(await page.evaluate(()=>SalaryMateShell.current),classic?'v5':mode);
  if(mode==='cancel'||mode==='damaged'){
    await page.waitForTimeout(650);
    assert.equal(await page.locator('#backupImportForm').count(),0);
    assert.ok(await page.evaluate(()=>!(ledger()?.companies?.length||ledger()?.records?.length)));
    await page.reload();await page.waitForTimeout(660);
    assert.equal(await page.evaluate(()=>openCount),0);
    assert.ok(await page.evaluate(()=>!(ledger()?.companies?.length||ledger()?.records?.length)));
    report.unchanged=true;
  }else{
    if(mode==='encrypted'){
      await page.locator('#backupDecryptForm [name=password]').fill('migration-fixture');
      await page.locator('#backupDecryptForm [type=submit]').click();
    }
    const review=page.locator(classic?'#backupImportForm':'dialog[open] .sm-d');
    await review.waitFor();
    assert.match(await review.innerText(),/2 家公司、3 筆薪資/);
    assert.ok(await page.evaluate(()=>!(ledger()?.records?.length)));
    await page.screenshot({path:dest('preview-'+mode+'.png')});
    if(classic){
      const first=review.locator('[data-action="confirm-action"]');
      assert.equal(await review.locator('[name=mode]:checked').inputValue(),'restore');
      assert.equal(await first.isDisabled(),true);
      await review.locator('[name=restoreAck]').check();
      await first.click();
    }
    const confirm=page.locator('dialog[open] .sm-d');
    await confirm.waitFor();
    const ack=confirm.locator('[data-ack]');
    assert.equal(await confirm.locator('[data-confirm]').isDisabled(),true);
    assert.ok(await page.evaluate(()=>!(ledger()?.records?.length)));
    await ack.check();
    report.close=await page.locator('.n79[open] .n79-close').last().evaluate(el=>({
      extraIcons:[...el.querySelectorAll('svg')].filter(svg=>svg.getBoundingClientRect().width>0).length,
      clipped:el.scrollWidth>el.clientWidth+1,
    }));
    console.log(mode,report.close);
    assert.deepEqual(report.close,{extraIcons:0,clipped:false});
    await page.screenshot({path:dest('final-'+mode+'.png')});
    await confirm.locator('[data-confirm]').click();
    await page.waitForFunction(()=>ledger()?.records?.length===3);
    await page.waitForTimeout(1300);
    await page.reload();
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(()=>openCount),0);
    assert.equal(await page.evaluate(()=>ledger()?.companies?.length),2);
    if(classic){
      await page.evaluate(()=>invokeAction('export-json'));
      await page.locator('#backupExportForm').waitFor();
      await page.evaluate(()=>document.getElementById('backupExportForm').requestSubmit());
    }else await page.evaluate(()=>invokeAction('export-backup-json'));
    await page.waitForFunction(()=>!!window.saved?.records?.length);
    const exported=await page.evaluate(()=>saved);
    assert.equal(exported.appVersion,'8.7.2');
    report.values=compare(old,exported);
    if(report.values.changed.length)fs.writeFileSync(dest('diff-'+mode+'.json'),JSON.stringify(exported,null,2));
    console.log(mode,JSON.stringify(report.values));
    assert.deepEqual(report.values.changed,[]);
  }
  assert.deepEqual(report.errors,[]);
  report.passed=true;
 }catch(e){
  report.passed=false;report.failure=e.message.slice(0,420);
  console.log(mode,report.failure,await page.evaluate(()=>({open:window.openCount,ui:window.SalaryMateShell?.current,toast:document.querySelector('#toastBox,#toast')?.textContent,preview:document.querySelector('dialog[open]')?.innerText.slice(-96)})));
  await page.screenshot({path:dest('failed-'+mode+'.png')});
 }finally{details.push(report);await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
 try{
  for(const mode of cases)await run(browser,mode);
  fs.writeFileSync(dest('migration.json'),JSON.stringify({browser:browser.version(),synthetic:true,details},null,2));
  assert.ok(details.length===cases.length&&details.every(x=>x.passed));
  console.log('PASS',cases);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
