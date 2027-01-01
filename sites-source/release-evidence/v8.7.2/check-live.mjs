// End-to-end checks for the hosted HTTP headers and the distributed single file.
// Run manually when the live release is 8.7.2. No signed-in profile is used.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {
  buildHash, digest, directory, input, target, legacy, key, launch,
  navigate, open, close, dialog, press
} from '../../tests/v872/environment.mjs';
import {versionUrl} from '../../server/hosted-tools.mjs';

const root='https://salarymate.sparcgx2420.chatgpt.site/dev/v5.0.0-dev.2/';
const previous=resolve(process.argv[5]);
assert.equal(target,'web');
assert.equal(buildHash,'374855f064d6494754c4292eee758104141ea9a8e3ae943d1107705036086d58');
assert.equal(digest(await readFile(previous)),'6f4821fdaebc30dae5c3d275b282e6b720695a23da68d153382d348576f452df');
const fields=['companies','records','yearEndEstimates','overtimeLogs','leaveRecords',
  'salaryAdjustments','compTimeCredits','compTimeSettlements','stockPortfolio',
  'investmentRecords','futureField'];
const browser=await launch();
const results=[];
const stored=page=>page.evaluate(()=>window.testLedgerBytes());

async function check(view,source,baseline) {
  const old=source==='baseline',web=source==='web';
  const url=web?root:pathToFileURL(old?previous:input).href;
  const ctx=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',
    viewport:view===6?{width:360,height:780}:{width:view===5?768:1366,height:960},
    isMobile:view===6,hasTouch:view===6,serviceWorkers:'block'});
  const queries=[],errors=[];
  try {
    await ctx.addInitScript(({key,fixture})=>{
      if(window!==top)return;
      // Bind before the compatibility layer projects a per-view representation.
      const read=localStorage.getItem.bind(localStorage);
      Object.defineProperty(window,'testLedgerBytes',{value:()=>read(key)});
      if(!sessionStorage.getItem('seeded')){
        sessionStorage.setItem('seeded','yes');
        localStorage.setItem(key,JSON.stringify(fixture));
        localStorage.setItem('salarymate_ui_intro_72','1');
        localStorage.setItem('salarymate_v5_language','zh');
      }
      window.testDocumentId=crypto.randomUUID();
    },{key,fixture:legacy});
    await ctx.route('**/*',async route=>{
      const req=route.request(),dest=req.url();
      if(!old&&dest===versionUrl){
        const h=await req.allHeaders();
        queries.push({method:req.method(),data:req.postData()!==null,cookie:!!h.cookie,referrer:!!h.referer});
        return route.continue();
      }
      if(req.method()==='GET'&&(web?dest.startsWith(root):dest.startsWith('file:')))return route.continue();
      return route.abort();
    });
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes(versionUrl))errors.push('Version request blocked')});
    const response=await page.goto(url+'?ui=v'+view,{waitUntil:'domcontentloaded',timeout:90000});
    if(web){
      assert.equal(response.status(),200);
      const policy=await response.headerValue('content-security-policy');
      const rules=policy.split(';').map(x=>x.trim().split(/\s+/));
      assert.deepEqual(rules.filter(r=>r.includes(versionUrl)).map(r=>r[0]),['connect-src']);
      assert(!rules.some(r=>r.includes(new URL(versionUrl).origin)));
    }
    await page.waitForFunction(v=>window.SM79api?.view===v&&window.SM79api.state().sm79?.invest83?.history?.length>0,view);
    await page.waitForFunction(()=>JSON.parse(window.testLedgerBytes())?.sm79?.invest83?.history?.length>0);
    const before=await stored(page),data=JSON.parse(before);
    assert.equal(await page.evaluate(()=>SalaryMateSettings.version),old?'8.7.1':'8.7.2');
    if(old)return data;
    for(const k of fields)assert.deepEqual(data[k],baseline[k],k+' differs from the corresponding v8.7.1 interface');
    await page.waitForFunction(()=>window.SMTools872?.ready());
    const marker=await page.evaluate(()=>testDocumentId);
    await navigate(page,view);
    const tools=['quick','backups','pdf','options','updates'];
    for(const tool of tools){
      await open(page,tool);
      const panel=page.locator(dialog);
      if(tool==='quick')assert.match(await panel.innerText(),/股票交易/);
      if(tool==='backups'){
        await press(page,'save');
        await panel.locator('[data-backup-id]').first().waitFor();
        assert.equal(await panel.locator('[data-backup-id]').count(),1);
      }
      if(tool==='pdf'){
        for(const [name,value] of Object.entries({scope:'a',year:'2026',cutoff:'12'})){
          await panel.locator('[name="'+name+'"]').selectOption(value);
        }
        assert.equal((await panel.locator('.smt-report tfoot td').allTextContents())[2],'179,175');
      }
      if(tool==='updates'){
        assert.equal(queries.length,0);
        await press(page,'check');
        await page.waitForFunction(()=>document.querySelector('.sm-tools[open] .smt-status')?.textContent?.match(/最新公開版本|無法查證|離線/));
        assert.match(await panel.locator('.smt-status').innerText(),/最新公開版本 v8\.7\.2/);
      }
      await close(page);
      assert.deepEqual(await page.evaluate(()=>[testDocumentId,SM79api.view]),[marker,view]);
    }
    assert.equal(await stored(page)===before,true,'Tools modified the ledger');
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(v=>window.SM79api?.view===v&&window.SMTools872?.ready(),view);
    assert.notEqual(await page.evaluate(()=>testDocumentId),marker);
    assert.equal(await stored(page)===before,true,'Reload modified the ledger');
    if(web){
      const state=(await ctx.storageState()).origins.flatMap(o=>o.localStorage);
      assert.equal(state.find(r=>r.name===key)?.value===before,true,'Browser and page storage differ');
    }
    assert.deepEqual(queries,[{method:'GET',data:false,cookie:false,referrer:false}]);
    assert.deepEqual(errors,[]);
    results.push({source,view,tools,fields:fields.length,queries,sameBytes:true});
    console.log('PASS',source,view);
  } finally { await ctx.close(); }
}

try {
  for(const view of [5,6,7]){
    const baseline=await check(view,'baseline');
    await check(view,'web',baseline);
    await check(view,'file',baseline);
  }
  assert.equal(results.length,6);
  await writeFile(join(directory,'published-tools-872.json'),JSON.stringify({buildHash,results},null,2));
} finally { await browser.close(); }
