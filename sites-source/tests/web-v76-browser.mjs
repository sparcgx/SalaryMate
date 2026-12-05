import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {buildWebRelease} from '../scripts/build-web-v76.mjs';

// A separate temporary Chrome profile contains synthetic records only.
const web = await buildWebRelease();
const prefix = '/dev/v5.0.0-dev.2/';
const assets = new URL('../dist/dev/v5.0.0-dev.2/', import.meta.url);
let previousRelease=true;
const mime = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp'};
const http = createServer(async (req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname;
  if (!route.startsWith(prefix)) { res.writeHead(404).end(); return; }
  const file = route.slice(prefix.length) || 'index.html';
  try {
    if(previousRelease){
      const data=await readFile(new URL(file,assets));
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
      return;
    }
    const data = web.files.get(file) ?? (file.startsWith('art/') || file.startsWith('icons/') ? await readFile(new URL(file, assets)) : null);
    if (data === null) { res.writeHead(404).end(); return; }
    res.writeHead(200, {'Content-Type':mime[path.extname(file)], 'Content-Security-Policy':web.policy, 'Cache-Control':'no-cache'}).end(data);
  } catch { res.writeHead(404).end(); }
});
http.listen(0, '127.0.0.1');
await once(http, 'listening');
const origin = 'http://127.0.0.1:' + http.address().port;
const profile = await mkdtemp(path.join(os.tmpdir(), 'salarymate-v76-'));
const binary = process.env.CHROME_BIN || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
const chrome = spawn(binary, ['--headless=new', '--remote-debugging-pipe', '--no-first-run',
  '--disable-extensions', '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank'],
  {stdio:['ignore','ignore','pipe','pipe','pipe'], windowsHide:true});
let nextId = 0, pending = new Map(), buffer = '', sessionId;
let browserError = '';
chrome.stderr.on('data', chunk => {browserError = (browserError + chunk).slice(-3000);});
chrome.on('error', error => { for (const p of pending.values()) p.reject(error); });
chrome.on('exit', code => { for (const p of pending.values()) p.reject(Error('Chrome exited ' + code + ' ' + browserError)); });
chrome.stdio[4].on('data', chunk => {
  buffer += chunk.toString();
  let end;
  while ((end = buffer.indexOf('\0')) >= 0) {
    const message = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
    const waiter = pending.get(message.id);
    if (waiter) {
      pending.delete(message.id);
      if (message.error) waiter.reject(Error(message.error.message));
      else waiter.resolve(message.result);
    }
  }
});
function command(method, params = {}, session = sessionId) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {pending.delete(id); reject(Error(method + ' timed out. ' + browserError));}, 40000);
    pending.set(id, {resolve: x => {clearTimeout(timer);resolve(x);}, reject: e => {clearTimeout(timer);reject(e);}});
    chrome.stdio[3].write(JSON.stringify({id, method, params, sessionId:session}) + '\0');
  });
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function evaluate(expression) {
  const r = await command('Runtime.evaluate', {expression, awaitPromise:true, returnByValue:true});
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function until(expression) {
  const deadline = Date.now() + 18000;
  while (Date.now() < deadline) {
    try { if (await evaluate(expression)) return; } catch { /* The page may be navigating. */ }
    await delay(130);
  }
  throw Error('Browser condition timed out: ' + expression + ' ' + JSON.stringify(await evaluate(
    '({url:location.href,title:document.title,text:document.body?.innerText.slice(0,450),issues:window.__issues})')));
}
async function switchUi(code) {
  await evaluate('window.SalaryMateShell.switchTo(' + JSON.stringify(code) + ')');
  await until('window.SalaryMateShell?.current===' + JSON.stringify(code) + ' && (document.querySelector("#mainViewport, #mainContent")?.children.length > 0)');
}
try {
  const target = (await command('Target.createTarget', {url:'about:blank'})).targetId;
  sessionId = (await command('Target.attachToTarget', {targetId:target, flatten:true})).sessionId;
  await command('Page.enable');
  await command('Page.addScriptToEvaluateOnNewDocument', {source:`
    window.__issues=[];
    addEventListener('error', e=>{if(e.message)__issues.push(e.message)});
    addEventListener('securitypolicyviolation', e=>__issues.push(e.violatedDirective+' '+e.blockedURI));
  `});
  await command('Page.navigate', {url:origin + prefix});
  await until('document.readyState==="complete"');
  await evaluate('navigator.serviceWorker.register("./sw.js",{scope:"./"}).then(()=>true)');
  await until('!!navigator.serviceWorker.controller');
  const oldCache = await evaluate('caches.keys().then(names=>names.find(name=>name.startsWith("salarymate-v5-full-")))');
  assert.ok(oldCache && oldCache !== 'salarymate-v5-full-'+web.build);
  await evaluate('localStorage.setItem("salarymate_upgrade_probe","saved")');
  previousRelease=false;
  await evaluate('navigator.serviceWorker.getRegistration().then(async reg=>{await reg.update();return true})');
  await until(`caches.keys().then(keys=>keys.includes('salarymate-v5-full-${web.build}')&&!keys.includes('${oldCache}'))`);
  await command('Page.navigate',{url:origin+prefix});
  assert.equal(await evaluate('localStorage.getItem("salarymate_upgrade_probe")'),'saved');
  // Old versions may initialize an empty default book and choose v5 automatically.
  // Use a fresh synthetic profile state for the initial-picker scenario only.
  await until('window.SalaryMateShell?.version==="7.6.1"');
  await evaluate('localStorage.clear()');
  await command('Page.navigate',{url:origin+prefix});
  console.log('PASS upgrade from the previous production worker, cache migration and retained storage');
  await until('document.querySelectorAll("[data-sx-pick]").length === 3');
  await evaluate('document.querySelector("[data-sx-pick=v7]").click()');
  await until('window.SalaryMateShell?.current==="v7" && document.querySelector("#mainViewport")?.children.length');
  console.log('PASS fresh picker and 7.0 startup');

  for (const [width, height] of [[1366,900],[390,844]]) {
    await command('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor:1, mobile:width < 600});
    for (const code of ['v6','v5','v7']) {
      await switchUi(code);
      const info = await evaluate(`({width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth,
        errors:__issues, state:document.body.dataset.dataState, count:document.querySelectorAll('button').length})`);
      assert.notEqual(info.state, 'failure', code);
      assert.ok(info.count > 5, code);
      assert.ok(info.scroll <= info.width + 2, code + ' horizontal overflow ' + JSON.stringify(info));
      assert.deepEqual(info.errors.filter(x => /script-src|Uncaught/.test(x)), [], code);
      const windowsInstaller = 'https://github.com/sparcgx/SalaryMate/releases/download/v7.6.1-desktop.2/SalaryMate_v7.6.1_win_x64.exe';
      await until(`document.querySelector('#salarymate-release-notes a')?.href === ${JSON.stringify(windowsInstaller)}`);
      const macInstaller = 'https://github.com/sparcgx/SalaryMate/releases/download/v7.6.1-desktop.3/SalaryMate_v7.6.1_mac_arm64.dmg';
      assert.equal(await evaluate(`document.querySelector('#salarymate-release-notes a[href$=".dmg"]')?.href`),macInstaller);
      if (code === 'v5') {
        assert.equal(await evaluate(`document.querySelector('.app-downloads a[href$=".exe"]')?.href`),windowsInstaller);
        assert.equal(await evaluate(`document.querySelector('.app-downloads a[href$=".dmg"]')?.href`),macInstaller);
      }
      console.log('PASS', code, width + 'x' + height);
    }
  }
  // Every check below uses a fresh synthetic company and the shipped navigation and forms.
  await evaluate(`localStorage.setItem('salarymate_v5_full_state',JSON.stringify({
    schemaVersion:15, appVersion:'5.3.2', companies:[{id:'qa-bands',name:'總表測試公司',isCurrent:true,
    employmentMode:'monthly',baseSalary:37000,employmentStartDate:'2020-02-24'}], records:[], salaryAdjustments:[],
    yearEndEstimates:[],uiPreferences:{companyFilter:'qa-bands',selectedYear:2026}}))`);
  await command('Page.navigate',{url:origin+prefix+'?ui=v7'});
  async function click(selector) {
    await until('!!document.querySelector('+JSON.stringify(selector)+')');
    await evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
  }
  async function payroll(code,kind) {
    const tab=kind==='bonus'?'yearend':'raises';
    if(code==='v7') {
      await click('[data-nav="payroll"],[data-nav="payroll:ledger"]');
      await click('[data-nav="payroll:'+tab+'"]');
    } else if(code==='v6') {
      await click('[data-tab="payroll"]'); await click('[data-payroll-sub="'+tab+'"]');
    } else {
      await click('[data-tab="tax"]'); await click('[data-v5="annual-tab"][data-value="tools"]');
      await click('[data-salary-tab="'+tab+'"]');
    }
    await until('document.querySelector("[data-pay-page='+kind+'] table")');
    assert.equal(await evaluate('document.querySelectorAll("[data-pay-page]").length'),1);
    assert.equal(await evaluate('Boolean(document.querySelector("#yearEndForm,#yearEndSimForm"))'),kind==='bonus');
    assert.equal(await evaluate('document.querySelector("[data-pay-page]").scrollWidth <= document.querySelector("[data-pay-page]").clientWidth + 2'),true);
  }
  async function edit(kind,fields,year) {
    await click(year?'[data-pay-year="'+year+'"]':'[data-pay-edit="'+kind+'"]');
    await until('document.querySelector(".sm-pay-dialog[open]")');
    await evaluate(`(()=>{const f=document.querySelector('.sm-pay-dialog form');
      for(const [key,val] of Object.entries(${JSON.stringify(fields)})) f.elements[key].value=val;
      f.requestSubmit();return true})()`);
    const error=await evaluate('document.querySelector(".sm-pay-dialog [role=alert]")?.textContent');
    assert.ok(!error,error);
    await until('!document.querySelector(".sm-pay-dialog[open]")');
  }
  const ledger=()=>evaluate('JSON.parse(localStorage.getItem("salarymate_v5_full_state"))');
  await payroll('v7','bonus');
  assert.equal(await evaluate('document.querySelector("[data-pay-page] tbody tr td:last-child").textContent'),'—');
  await edit('bonus',{base:37000,threshold:86001,rate:5,share0:10,fixed0:1,merit0:2,
    fixed2:1,merit2:1.3,fixed5:0,merit5:0});
  const netRows=()=>evaluate('[...document.querySelectorAll("[data-pay-page] tbody tr")].map(row=>row.lastElementChild.textContent)');
  assert.deepEqual(await netRows(),['105,450','—','85,100','—','—','0','—']);
  await payroll('v7','raise');
  await edit('raise',{level0:'技術員',band0_0:1200,band0_1:0,position:-100,starting:34500,eventName:'升等',eventDate:'2026-04-01'},2026);
  await edit('raise',{band0_0:500},2025);
  for (const code of ['v6','v5','v7']) {
    await switchUi(code); await payroll(code,'bonus');
    assert.equal((await netRows())[0],'105,450',code);
    await payroll(code,'raise');
    const content=await evaluate('document.querySelector("[data-pay-page]").textContent');
    for(const text of ['技術員','第 7 級','1,200','500','34,500','2026-04-01','2020-02-24']) assert.ok(content.includes(text),code+' '+text);
    await edit('raise',{band6_2:0},2026);
    const snap=await ledger(), company=snap.companies.find(c=>c.id==='qa-bands');
    assert.equal(company.annualPayTables.years[2025].raise.bands[0][0],500);
    assert.equal(company.annualPayTables.years[2026].raise.bands[6][2],0);
    assert.equal(company.baseSalary,37000);assert.equal(snap.salaryAdjustments.length,0);
  }
  console.log('PASS separate year-end and raise pages, seven editable levels, threshold, empty/zero, company ledger and cross-view saves');
  const src = await evaluate(`(async()=>{const file=await SalaryMateWeb.standalone();const b=await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [file.size,[...new Uint8Array(b)].map(n=>n.toString(16).padStart(2,'0')).join('')]})()`);
  assert.deepEqual(src,[33711623,'785ace7e720d6ef8d3a3a87d81c290d51763ecfd130845ebf0f8f5e82f735739']);
  console.log('PASS self-contained HTML export, including all artwork');
  await until('navigator.serviceWorker.controller && navigator.serviceWorker.controller.state==="activated"');
  const cache = await evaluate(`(async()=>{const c=await caches.open('salarymate-v5-full-${web.build}');return (await c.keys()).length})()`);
  assert.ok(cache >= 12);
  await command('Network.enable');
  await command('Network.emulateNetworkConditions', {offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await switchUi('v6');
  await switchUi('v5');
  console.log('PASS installed worker, core cache, offline view switching');
  if (process.env.SALARYMATE_OFFLINE_HTML) {
    const fileUrl = pathToFileURL(process.env.SALARYMATE_OFFLINE_HTML);
    fileUrl.searchParams.set('ui', 'v5');
    await command('Page.navigate',{url:fileUrl.href});
    await until('window.SalaryMateShell?.current==="v5" && document.querySelector("#mainContent")?.children.length');
    await click('[data-tab="tax"]');
    await click('[data-v5="annual-tab"][data-value="tools"]');
    await click('[data-salary-tab="yearend"]');
    await until('document.querySelector("[data-salary-tab=yearend]")?.getAttribute("aria-selected")==="true"');
    assert.deepEqual(await evaluate('__issues.filter(x => /script-src|Uncaught/.test(x))'), []);
    console.log('PASS downloaded standalone HTML opens from disk offline with working 5.0 payroll navigation and CSP');
  }

} finally {
  if (chrome.exitCode === null) {
    const ended = once(chrome, 'exit').catch(()=>{});
    try { await command('Browser.close', {}, undefined); } catch { chrome.kill(); }
    await Promise.race([ended,delay(2000)]);
  }
  http.closeAllConnections();
  http.close();
  await rm(profile, {recursive:true, force:true, maxRetries:4, retryDelay:200}).catch(()=>{});
}
