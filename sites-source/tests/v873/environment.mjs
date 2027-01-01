// Launch against release files in a disposable browser origin. No user profiles,
// real accounts, update servers, or documents are needed.
import {readFile,mkdir,mkdtemp} from 'node:fs/promises';
import {join,resolve,extname,relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const require=createRequire(resolve('browser-tests.cjs'));
const {chromium}=require('playwright-core');
export const key='salarymate_v5_full_state';
export const template=JSON.parse(await readFile(new URL('../v870/fixture.json',import.meta.url),'utf8'));
export const legacy=JSON.parse(await readFile(new URL('../android871/legacy-export.json',import.meta.url),'utf8'));
// Match the Capacitor secure origin. All assets and responses are still
// fulfilled locally by Playwright routes, with no access to a real account.
const base=process.argv[3]==='android'?'https://salarymate.sparcgx2420.chatgpt.site/':'http://127.0.0.1:48573/';
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export const wait=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
export const dialog='dialog.sm-tools[open]';
export const buttons='[data-ss-tool]';
export const input=resolve(process.argv[2]||'index.html'), target=process.argv[3]||'web', directory=resolve(process.argv[4]||'v873-results');
export const desktop=['win32','darwin'].includes(target);
export const android=target==='android';
export const file=target==='file';
export const main=desktop||android?join(input,'index.html'):input;
export const home=file?pathToFileURL(main).href:base;
export const buildHash=digest(await readFile(main));
await mkdir(directory,{recursive:true});
export function launch() {
  return chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'});
}
async function installNative(ctx) {
  const native=resolve(input,'..');
  const {createBackupService}=require(join(native,'src/backups.cjs'));
  const {checkedReport}=require(join(native,'src/pdf.cjs'));
  const userData=await mkdtemp(join(tmpdir(),'salarymate-873-'));
  const service=createBackupService({userData,chooseDirectory:async()=>userData});
  await ctx.exposeFunction('testNative',async (method,arg)=>{
    switch(method) {
      case 'featuresState':return {options:await service.options()};
      case 'chooseBackupDirectory':return {options:await service.choose()};
      case 'configureFeatures':return {options:await service.setOptions(arg)};
      case 'backupSnapshot':return service.save(arg);
      case 'backupHistory':return {entries:await service.list()};
      case 'readBackup':return service.read(arg);
      case 'exportPdf':checkedReport(arg);return {verified:true};
      case 'contentReady':return true;
      case 'updateState':case 'checkUpdates':return {
        phase:'idle',current:{version:'8.7.3',sequence:1},content:{enabled:true},
        latest:null,checkedAt:method==='checkUpdates'?new Date().toISOString():null
      };
      default:throw Error('Unexpected native call '+method);
    }
  });
  await ctx.addInitScript(platform=>{
    window.testCalls=[];
    window.SalaryMateDesktop={platform,onDesktopAction:fn=>{window.hostCommand=fn;return ()=>{};},onUpdateState:()=>()=>{}};
    for (const method of ['featuresState','chooseBackupDirectory','configureFeatures','backupSnapshot','backupHistory','readBackup','exportPdf','contentReady','updateState','checkUpdates']) {
      window.SalaryMateDesktop[method]=arg=>{
        window.testCalls.push(method);
        if(method==='exportPdf')window.pdfRequest=arg;
        return window.testNative(method,arg);
      };
    }
  },target);
}
export async function setup(browser,v,seed=template,viewport={width:1240,height:940}) {
  const ctx=await browser.newContext({locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block',viewport,acceptDownloads:true});
  const errors=[], requests=[];
  const meta={json:{android:'8.7.3',web:'8.7.3'}};
  await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.protocol==='file:')return r.continue();
    if(u.hostname==='raw.githubusercontent.com' && u.pathname==='/sparcgx/SalaryMate/stable/v4.2.0-web/versions.json'){
      requests.push({url:u.href,method:r.request().method(),data:r.request().postData(),headers:r.request().headers()});
      return r.fulfill({...meta,headers:{'Access-Control-Allow-Origin':'*'}});
    }
    if(u.origin+'/'!==base)return r.abort();
    const part=u.pathname.slice(1);
    if(part && !(desktop||android))return r.abort();
    const path=part?join(input,part):main;
    if(part && (relative(input,path).startsWith('..')||!/\.(js|html|css|webp|png|json|woff2?|svg|bin|gz)$/.test(path)))return r.abort();
    try {
      const body=await readFile(path);
      return r.fulfill({body,contentType:({'.html':'text/html; charset=UTF-8','.js':'text/javascript; charset=UTF-8','.css':'text/css; charset=UTF-8','.webp':'image/webp','.png':'image/png','.json':'application/json','.svg':'image/svg+xml'})[extname(path)]||'application/octet-stream'});
    } catch {return r.abort();}
  });
  if(desktop)await installNative(ctx);
  if(android)await ctx.addInitScript(()=>{
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{
      BackupFile:{printPage:async()=>{window.printed='unexpected full-page print';},
        printAnnualReport:async report=>{
          window.androidReport=structuredClone(report);
          window.printed=JSON.stringify(report);
        },
        saveDocument:async({data,fileName,encoding})=>{
          const bytes=encoding==='base64'?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):new TextEncoder().encode(data);
          window.savedAndroid={fileName,text:new TextDecoder().decode(bytes)};
          return {verified:true,size:bytes.length,fileName};
        }}
    }};
  });
  await ctx.addInitScript(({seed,key})=>{
    window.rawGet=Storage.prototype.getItem.bind(localStorage);
    window.rawPut=Storage.prototype.setItem.bind(localStorage);
    window.runId=crypto.randomUUID();
    if(!localStorage.getItem('qa-init')){
      localStorage.setItem('qa-init','1');
      if(seed)localStorage.setItem(key,JSON.stringify(seed));
      for(const [name,value] of Object.entries({salarymate_ui_intro_72:'1',salarymate_v5_language:'zh',salarymate_shared_style_v1:'default',salarymate_shared_palette_v1:'horizon'}))localStorage.setItem(name,value);
    }
    window.print=()=>{window.printed=document.getElementById('smt-print')?.innerHTML;};
    window.issues=[];
    document.addEventListener('securitypolicyviolation',e=>window.issues.push(e.violatedDirective+' '+e.blockedURI));
  },{seed,key});
  const p=await ctx.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>{errors.push(e.stack||String(e));console.error('BROWSER',String(e).slice(0,220));});
  await p.goto(home+'?ui=v'+v);
  await ready(p,v);
  const id=await p.evaluate(()=>window.runId);
  return {p,ctx,errors,requests,meta,id};
}
export async function ready(p,v) {
  await p.waitForFunction(v=>window.SM79api?.view===v && !!window.SalaryMateThemeBridge && window.SMTools872?.ready(),v);
  await wait(p);
  assert.equal(await p.evaluate(()=>SalaryMateSettings.version),'8.7.3');
}
export async function navigate(p,v) {
  await p.evaluate(v=>{
    const click=s=>{const el=document.querySelector(s);if(!el)throw Error('Missing '+s);el.click();};
    if(v===7){click('[data-nav="annual"]');click('[data-nav="annual:system"]');}
    else if(v===6){click('.nav-tab[data-tab="annual"]');click('[data-ann-sub="system"]');}
    else {click('.tab-btn[data-tab="settings"]');click(window.SalaryMateDesktop?'[data-tools-desktop] summary':'[data-v5="settings-tab"][data-value="system"]');}
  },v);
  await wait(p);
  assert.deepEqual(await p.locator(buttons).evaluateAll(els=>els.map(b=>b.dataset.ssTool)),['quick','backups','pdf','options','updates']);
}
export async function open(p,kind) {
  if(desktop && await p.locator('[data-tools-desktop]:not([open])').count()){
    await p.locator('[data-tools-desktop] summary').click();
  }
  await p.locator('[data-ss-tool="'+kind+'"]').click();
  await p.locator(dialog).waitFor();
  await wait(p);
}
export async function close(p) {
  await p.locator(dialog+' .n79-close').click();
  await p.locator(dialog).waitFor({state:'hidden'});
  await wait(p);
}
export const press=(p,kind)=>p.locator(dialog+' [data-smt="'+kind+'"]').first().click();
export const raw=p=>p.evaluate(k=>JSON.parse(window.rawGet(k)),key);
export const same=(p,id,v)=>p.evaluate(()=>[window.runId,SM79api.view,SalaryMateShell.current]).then(result=>assert.deepEqual(result,[id,v,'v'+v]));
export async function diagnostic(p,label) {
  console.error(JSON.stringify(await p.evaluate(()=>({url:location.href,issues:window.issues?.slice(-2),main:document.body.innerText.slice(-246),panel:document.querySelector('dialog[open]')?.innerText.slice(-306),messages:document.querySelector('#n79status')?.textContent}))));
  await p.screenshot({path:join(directory,label+'.png')});
}
