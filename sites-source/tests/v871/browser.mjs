// Run from a throwaway directory with playwright-core installed. The supplied
// artifact is served only to this isolated browser, with external requests blocked.
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(resolve('runner.cjs'))('playwright-core');
const [file,suite='all',dir='browser-results']=process.argv.slice(2);
assert(file && ['all','bonus','annual','history'].includes(suite),'browser.mjs HTML_FILE [all|bonus|annual|history] [OUT_DIR]');
const android=(await stat(file)).isDirectory();
const html=await readFile(android?join(file,'index.html'):file);
const origin='http://127.0.0.1:49531/';
const resources=new Map([['SalaryMate.html',html]]);
if(android) {
  const manifest=JSON.parse(await readFile(join(file,'android-asset-manifest.json')));
  assert.equal(manifest.version,process.env.SM_TEST_VERSION||'8.7.1');
  for(const entry of manifest.files) {
    assert.match(entry.path,/^(?:android-[\w-]+\.js|art\/[\w-]+\.webp|index\.html|offline-source\.bin)$/);
    const data=await readFile(join(file,entry.path));
    assert.equal(createHash('sha256').update(data).digest('hex'),entry.sha256,entry.path);
    if(entry.path.endsWith('.js')||entry.path.endsWith('.webp'))resources.set(entry.path,data);
  }
}
for(const name of ['index.html','check.js','check8.js','check83.js','check87.js','fixture.json','vault.mjs']){
  resources.set(name,await readFile(new URL('../v870/'+name,import.meta.url)));
}
await mkdir(dir,{recursive:true});
const report={suite,sha256:createHash('sha256').update(html).digest('hex'),started:new Date(),errors:[]};
if(android)report.target='Android web assets (isolated iframe, no native bridge)';
const args={headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'};
const browser=await chromium.launch(args);
report.browser=browser.version();
const ctx=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block',viewport:{width:1520,height:1200}});
await ctx.route('**/*',r=>{
  const url=r.request().url().split('?')[0];
  const name=url.slice(origin.length);
  if(!url.startsWith(origin)||!resources.has(name))return r.abort();
  if(name.endsWith('.webp'))return r.fulfill({body:resources.get(name),contentType:'image/webp'});
  return r.fulfill({body:resources.get(name),contentType:({'mjs':'text/javascript','js':'text/javascript','json':'application/json','html':'text/html'})[name.split('.').pop()]+'; charset=utf-8'});
});
const page=await ctx.newPage();
page.on('pageerror',err=>{report.errors.push(err.stack||err.message); console.error(err.message)});
page.on('console',m=>{if(m.type()==='log')console.log(m.text())});
let loop;
try{
  await page.goto(origin+'index.html');
  if(suite==='all'){
    let last='';
    loop=setInterval(async()=>{
      const status=await page.locator('#status').textContent().catch(()=>null);
      if(status&&last!==status){console.log(last=status);await writeFile(join(dir,'progress.txt'),last)}
    },10000);
    const result=await page.evaluate(async()=>{const passed=await $('bundle87').onclick();return{passed,status:statusLine.textContent,log:log.textContent}});
    console.log(result);report.result=result;
    assert.equal(result.passed,true);
    assert.equal(result.status,'V87 ALL DONE · PASS');
    assert.match(result.log,/完成 v8 (\d+)\s+v7 PASS \d+\s+v6 PASS \d+\s+v5 PASS \1\b/);
    for(const expected of ['v8.7 PASS','v8.3 PASS','工作區完成 156','DONE 780 assertions','DONE 32','DONE 480 檢查，0 類異常','DONE 1860 檢查，0 類異常']){
      assert(result.log.includes(expected),'Missing full report: '+expected);
    }
  }else{
    const {run}=await import('./'+suite+'.mjs');
    report.result=await run(page,dir);
    console.log(JSON.stringify(report.result));
  }
  assert.deepEqual(report.errors,[]);
  report.passed=true;
}catch(e){
  report.passed=false;report.failure=e.stack;
  await page.screenshot({path:join(dir,'failure.png')}).catch(()=>{});
  throw e;
}finally{
  clearInterval(loop);
  report.finished=new Date();
  await writeFile(join(dir,suite+'.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
