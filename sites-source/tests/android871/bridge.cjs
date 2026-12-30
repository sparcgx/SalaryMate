// Run from a throwaway folder with playwright-core installed and verified APK assets extracted locally.
// No real app storage or live endpoints are used.
const {chromium}=require('node:module').createRequire(require('node:path').resolve('test.cjs'))('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const folder=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'../../native-android/www');
const baseline=process.argv[3] && process.argv[3]!=='-' && path.resolve(process.argv[3]);
const dir=path.resolve(process.argv[4]||'android-results');
fs.mkdirSync(dir,{recursive:true});
const oldVersion=baseline?JSON.parse(fs.readFileSync(path.join(baseline,'android-asset-manifest.json'))).version:'5.3.2';
const origin='https://salarymate.sparcgx2420.chatgpt.site', key='salarymate_v5_full_state';
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--disable-background-networking','--disable-extensions','--disable-sync','--no-first-run','--disable-component-update']});
  try {
  const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const page=await ctx.newPage();
  const errors=[],report={};
  let old=false;
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>{errors.push(e.message);console.log('error',String(e.stack).slice(0,420))});
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){ console.log(m.type(),m.text().slice(0,240)); if(/Content Security Policy|violates the following/i.test(m.text())) errors.push(m.text().slice(0,150)) }});
  let accept=false,dialogs=[];
  page.on('dialog', async d=>{dialogs.push(d.message().slice(0,110));await (accept?d.accept():d.dismiss())});
  await ctx.route('**/*',route=>{
    const u=new URL(route.request().url()),name=u.pathname==='/'?'index.html':u.pathname.slice(1);
    if (old && u.origin===origin && /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:html|css|js|webp|png|webmanifest|json)$/i.test(name) && fs.existsSync(path.join(baseline,name))) {
      return route.fulfill({path:path.join(baseline,name)});
    }
    if(u.origin===origin && /^(?:index\.html|android-[\w-]+\.js|art\/[\w-]+\.webp)$/.test(name)){
      return route.fulfill({path:path.join(folder,name),contentType:name.endsWith('html')?'text/html;charset=utf-8':name.endsWith('webp')?'image/webp':'text/javascript;charset=utf-8'})
    }
    return route.abort();
  });
  await ctx.addInitScript(({key})=>{
    Object.defineProperty(navigator,'onLine',{get:()=>false});
    window.rawGet=Storage.prototype.getItem.bind(localStorage);
    window.rawSet=Storage.prototype.setItem.bind(localStorage);
    window.savedDocs=[];window.mode='ok';window.prints=0;
    window.Capacitor={getPlatform:()=>'android',isNativePlatform:()=>true,Plugins:{BackupFile:{
      openDocument:async()=>{
        if(window.openMode==='cancel')throw Object.assign(new Error('Cancelled'),{code:'OPEN_CANCELLED'});
        const data=window.testDocument;
        return {data,fileName:window.openMode==='extension'?'notes.txt':'test.json',
          size:new TextEncoder().encode(data).length+(window.openMode==='size'?1:0)};
      },
      saveDocument:async o=>{
        window.savedDocs.push(o);
        if(window.mode==='cancel')throw Object.assign(new Error('Cancelled'),{code:'SAVE_CANCELLED'});
        const size=o.encoding==='bundled-html'?11443405:o.encoding==='base64'?atob(o.data).length:new TextEncoder().encode(o.data).length;
        return {verified:window.mode==='ok',size,fileName:o.fileName};
      },printPage:async()=>{window.prints++}
    }}};
    window.clickInApp=(s)=>{let b=document.querySelector(s);if(!b){b=document.createElement('button');b.dataset.action=s.match(/data-action="([^"]+)/)[1];document.body.appendChild(b);b.click();b.remove()}else b.click()};
    window.getDoc=(i=-1)=>{const o=window.savedDocs.at(i);if(!o?.data)return o;return JSON.parse(o.encoding==='base64'?new TextDecoder().decode(Uint8Array.from(atob(o.data),c=>c.charCodeAt(0))):o.data)};
    window.ledger=()=>JSON.parse(window.rawGet(key));
  },{key});
  const click=s=>page.evaluate(s=>clickInApp(s),s),action=a=>click('[data-action="'+a+'"]');
  const back=()=>page.evaluate(()=>SalaryMateMobile.back());
  const check=async code=>{
    await page.waitForFunction(code=>window.SalaryMateShell?.current===code && window.SalaryMateMobile && document.readyState==='complete',code);
    const result=await page.evaluate(()=>({version:SalaryMateShell.version,art:SalaryMateArt.names().length,android:!!window.SalaryMateAndroid,storage:window.ledger()?.appVersion||null,h:document.body.innerText.trim().slice(0,70),width:[document.documentElement.scrollWidth,innerWidth],data:document.body.dataset.dataState||'',main:document.querySelector('main')?.innerText.length||0}));
    console.log('startup',code,JSON.stringify(result)); report[code||'picker']=result;
    await page.screenshot({path:path.join(dir,(code||'picker')+'.png')});
    assert.equal(result.version,'8.7.1');assert.equal(result.art,21);assert.equal(result.android,true);assert.notEqual(result.data,'failure');
    assert.ok(result.h.length>10);assert.ok(result.main>10);assert.ok(result.width[0]<=result.width[1]+1);
    if(code){assert.equal(await page.evaluate(async()=>{const urls=SalaryMateArt.names().map(k=>SalaryMateArt.url(k));return (await Promise.all(urls.map(async url=>{const img=new Image();img.src=url;await img.decode();return img.naturalWidth>0}))).every(Boolean)}),true)}
    assert.deepEqual(errors,[]);
  };
  const choose=async code=>{
    await page.evaluate(()=>SalaryMateShell.open());
    await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.locator('smx-ui-chooser [data-sx-pick="'+code+'"]').click()]);
    await check(code);
  };
  await page.goto(origin+'/');
  await check(null);
  assert.equal(await back(),'exit');
  await Promise.all([page.waitForNavigation({waitUntil:'load'}),page.locator('[data-sx-pick="v7"]').click()]);
  await check('v7');
  await page.evaluate(()=>SalaryMateShell.open());
  assert.equal(await back(),'handled');
  await page.waitForSelector('smx-ui-chooser',{state:'detached'});
  const example={schemaVersion:15,appVersion:'5.3.2',companies:[{id:'company-test',name:'測試公司',isCurrent:true,baseSalary:39600,employmentStartDate:'2023-01-01',employmentMode:'monthly',attendanceBonus:2000,nightAllowance:600}],records:[{id:'test-1',companyId:'company-test',year:2026,month:11,payDate:'2026-11-30',baseSalary:39600,attendanceBonus:1300,nightAllowance:800,regularHours:0,note:'合成帳本'}],overtimeLogs:[],leaveRecords:[],compTimeCredits:[],compTimeSettlements:[],yearEndEstimates:[],salaryAdjustments:[],investmentRecords:[],stockPortfolio:{assets:[{id:'s1',market:'TW',symbol:'0050',currency:'TWD',name:'測試 ETF',account:'測試帳戶'}],transactions:[{id:'tx1',assetId:'s1',type:'buy',date:'2026-08-21',time:'09:30',quantity:8,price:101,fee:0,tax:0,fx:1}]},uiPreferences:{selectedYear:2026}};
  const seed=async data=>{await page.evaluate(({key,data})=>{rawSet(key,JSON.stringify(data));localStorage.removeItem('salarymate_ui_choice')},{key,data});await page.reload()};
  if(baseline){
    old=true;
    await page.evaluate(()=>localStorage.clear());
    await page.reload();
    await page.waitForFunction(()=>!!window.SalaryMateData);
    const example532=structuredClone(example);
    delete example532.companies[0].attendanceBonus;
    delete example532.companies[0].nightAllowance;
    delete example532.records[0].attendanceBonus;
    delete example532.records[0].nightAllowance;
    example532.companies[0].employmentStartDate='';
    await page.evaluate(raw=>SalaryMateData.importPayload(JSON.stringify(raw)),example532);
    console.log('baseline import:',(await page.locator('body').innerText()).slice(-220));
    await page.locator('#backupImportForm [data-action="confirm-action"]').click();
    await page.waitForFunction(()=>ledger()?.records.length===1);
    const existing=await page.evaluate(()=>ledger());
    assert.equal(existing.appVersion,oldVersion);
    old=false;
    await page.goto(origin+'/');
    console.log(oldVersion+' -> 8.7.1 existing ledger loaded');
  }else await seed(example);
  await check('v5');
  await page.evaluate(()=>window.print());
  assert.equal(await page.evaluate(()=>window.prints),1);
  await action('open-version-center');
  await page.waitForSelector('#versionCenterPanel');
  assert.match(await page.locator('#versionCenterPanel').innerText(),/8\.7\.1/);
  assert.match(await page.locator('#versionCenterPanel').innerText(),/Android v8.7.1/);
  await page.evaluate(()=>SalaryMateData.handleBackButton());
  assert.equal(await page.evaluate(()=>!!window.SalaryMateLegal),false);
  await action('open-legal');
  await page.waitForFunction(()=>window.SalaryMateLegal?.html?.length>30000 && document.querySelector('#appDialog')?.innerText.length>1000);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('android-legal.js')).length),1);
  await page.evaluate(()=>SalaryMateData.handleBackButton());
  await action('open-legal');
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('android-legal.js')).length),1);
  await page.evaluate(()=>SalaryMateData.handleBackButton());
  console.log('Android v8.7.1 version center + offline legal on demand PASS');
  const oldData=await page.evaluate(()=>JSON.parse(SalaryMateData.exportPayload()));
  console.log('classic',oldData.records?.length,oldData.companies?.length,oldData.stockPortfolio?.assets?.length);
  assert.equal(oldData.records?.length,1);
  const checkExport=async()=>{
    const data=await page.evaluate(()=>getDoc());
    assert.ok(data.marketSettings);assert.equal(data.records[0].baseSalary,39600);
    assert.equal(data.stockPortfolio.assets[0].symbol,'0050');assert.equal(data.stockPortfolio.transactions[0].quantity,8);
    assert.equal(data.records[0].note,'合成帳本');
    return data;
  };
  async function classicBackup(){
    await action('export-json');
    await page.waitForSelector('#backupExportForm');
    await page.evaluate(()=>document.querySelector('#backupExportForm').requestSubmit());
    await page.waitForFunction(()=>document.querySelector('#backupExportForm .backup-status').textContent.includes('驗證') && !document.querySelector('#backupExportForm').dataset.busy);
    const data=await checkExport();console.log('v5 complete export',data.records[0].attendanceBonus,data.records[0].nightAllowance);
    await page.evaluate(()=>SalaryMateData.handleBackButton());
  }
  await classicBackup();
  await page.locator('.tab-btn[data-tab="settings"]').click();
  await page.locator('[data-v5="settings-tab"][data-value="appearance"]:visible').first().click();
  assert.ok(await page.locator('.ss-ui[data-smx-ui="v7"]').count());
  await page.screenshot({path:path.join(dir,'appearance.png')});
  await page.evaluate(()=>SalaryMateData.handleBackButton());
  for(const code of ['v7','v6']){
    await choose(code);
    const nav=code==='v6'?'.nav-tab[data-tab="portfolio"]':'#tabBar [data-nav="portfolio"]';
    await page.locator(nav).click();
    assert.match(await page.locator('main').innerText(),/0050|持股|股票|投資/);
    assert.equal(await back(),'handled');assert.equal(await back(),'exit');
    await action('open-version-center');
    await page.waitForSelector('#appModal[open]');
    assert.match(await page.locator('#appModal').innerText(),/8\.7\.1/);
    assert.match(await page.locator('#appModal').innerText(),/Android v8.7.1/);
    await page.waitForFunction(()=>document.documentElement.classList.contains('fx-paused'));
    assert.equal(await back(),'handled');
    await page.waitForFunction(()=>!document.documentElement.classList.contains('fx-paused'));
    for(const mode of ['cancel','bad','ok']){
      const prev=await page.evaluate(()=>[rawGet('salarymate_v5_full_state'),rawGet('salarymate_android_backup_at')]);
      await page.evaluate(v=>window.mode=v,mode);
      await action('export-backup-json');
      await page.waitForFunction(()=>/已取消|尚未通過|已儲存並驗證/.test(document.querySelector('#toastBox').textContent));
      const status=await page.locator('#toastBox').textContent();console.log(code,mode,status.slice(0,45));
      if(mode!=='ok'){
        assert.deepEqual(await page.evaluate(()=>[rawGet('salarymate_v5_full_state'),rawGet('salarymate_android_backup_at')]),prev);
        assert.doesNotMatch(status,/已儲存並驗證/);
      }else{
        assert.match(status,/已儲存並驗證/);
        const data=await checkExport();
        assert.equal(await page.evaluate(()=>rawGet('salarymate_v5_full_state')),prev[0]);
        assert.ok(await page.evaluate(()=>rawGet('salarymate_android_backup_at')));
        const before=await page.evaluate(()=>rawGet('salarymate_v5_full_state'));
        await page.evaluate(payload=>window.testDocument=JSON.stringify(payload),data);
        const open=async value=>{
          await page.evaluate(v=>{window.openMode=v;document.getElementById('toastBox').textContent=''},value);
          await action('trigger-import-json');
        };
        for(const [value,pattern] of [['cancel','已取消'],['extension','請選擇 JSON'],['size','無法讀取']]){
          await open(value);
          await page.waitForFunction(p=>document.getElementById('toastBox').textContent.includes(p),pattern);
          assert.equal(await page.locator('dialog[open] .sm-d').count(),0);
          assert.equal(await page.evaluate(()=>rawGet('salarymate_v5_full_state')),before);
        }
        accept=false;
        await open('ok');
        const review=page.locator('dialog[open] .sm-d');
        await review.waitFor();
        assert.match(await review.locator('[data-android-summary]').innerText(),/1 家公司、1 筆薪資、1 筆交易/);
        assert.equal(await back(),'handled');
        await review.waitFor({state:'detached'});
        assert.equal(await page.evaluate(()=>rawGet('salarymate_v5_full_state')),before);
        accept=true;
        await open('ok');
        await review.waitFor();
        const ack=review.locator('[data-ack]');
        if(await ack.count()){
          assert.equal(await review.locator('[data-confirm]').isDisabled(),true);
          await ack.check();
        }
        await review.locator('[data-confirm]').click();
        await page.waitForFunction(()=>/成功/.test(document.querySelector('#toastBox').textContent));
        assert.equal(await page.evaluate(()=>ledger().records[0].baseSalary),39600);
        accept=false;
      }
    }
    await action('export-salary-csv');
    await page.waitForFunction(()=>savedDocs.at(-1)?.mimeType==='text/csv');
    await action('download-self-html');
    await page.waitForFunction(()=>savedDocs.at(-1)?.encoding==='bundled-html');
    assert.equal(await page.evaluate(()=>savedDocs.at(-1).fileName),'SalaryMate_v8.7.1_offline.html');
    await page.reload();
    await check(code);
  }
  await choose('v5');
  await classicBackup();
  const final=await checkExport();
  if(baseline){
    assert.equal(final.companies[0].employmentStartDate,'');
    assert.equal(final.records[0].regularHours,0);
  }else{
    assert.equal(final.records[0].attendanceBonus,1300);
    assert.equal(final.records[0].nightAllowance,800);
  }
  await action('export-json');
  await page.locator('#backupExportForm [name="encrypted"]').check();
  await page.locator('#backupExportForm [name="password"]').fill('demo-test-only');
  await page.locator('#backupExportForm [name="confirmation"]').fill('demo-test-only');
  await page.locator('#backupExportForm [type="submit"]').click();
  await page.waitForFunction(()=>getDoc().format==='salarymate-encrypted-backup');
  await page.waitForFunction(()=>!document.querySelector('#backupExportForm').dataset.busy);
  await page.evaluate(()=>SalaryMateData.handleBackButton());
  assert.equal(await page.locator('#appDialog[open]').count(),0);
  await page.evaluate(()=>SalaryMateData.importPayload(JSON.stringify(getDoc())));
  await page.locator('#backupDecryptForm [name="password"]').fill('demo-test-only');
  await page.locator('#backupDecryptForm [type=submit]').click();
  await page.waitForSelector('#backupImportForm');
  assert.match(await page.locator('#backupImportForm').innerText(),/1 筆薪資/);
  console.log('Encrypted export, decrypt and import preview PASS');
  assert.deepEqual(errors,[]);
  console.log('PASS',JSON.stringify({dialogs,errors}));
  fs.writeFileSync(path.join(dir,baseline?'baseline-check.json':'browser-check.json'),JSON.stringify({report,dialogs,errors,syntheticData:true,bridge:'simulated',assets:'android-8.7.1',oldVersion,oldAppLoaded:!!baseline},null,2));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
