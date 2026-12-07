// Exercise both released installers and their real renderer on a disposable GitHub runner.
import {spawn, execFileSync} from 'node:child_process';
import {access, mkdir, mkdtemp, rename, writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import updates from '../src/updates.cjs';
import pkg from '../package.json' with {type:'json'};

const mac = process.platform === 'darwin';
assert.ok(mac || process.platform === 'win32');
if (mac) assert.equal(process.arch,'arm64');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.GITHUB_ACTIONS,'true');
const appData=mac?path.join(os.homedir(),'Library','Application Support'):process.env.APPDATA;
const profile=path.join(appData,'SalaryMate');
await assert.rejects(access(profile),{code:'ENOENT'});
const temp=await mkdtemp(path.join(process.env.RUNNER_TEMP,'salarymate-upgrade-'));
const installDir=path.join(temp,'installed');
const bundle=path.join(installDir,'SalaryMate.app');
const exe=mac?path.join(bundle,'Contents','MacOS','SalaryMate'):path.join(installDir,'SalaryMate.exe');
const key='salarymate_v5_full_state';

async function until(fn, description) {
  let last;
  for (let i=0;i<160;i++) {
    try { const value=await fn(); if(value) return value; } catch (e) {last=e;}
    await sleep(250);
  }
  throw Error(description + (last ? ': '+last.message : ''));
}
async function launch() {
  const socket=net.createServer();
  socket.listen(0,'127.0.0.1'); await once(socket,'listening');
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const child=spawn(exe,['--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port],{stdio:'ignore'});
  const closed=once(child,'exit');
  const target=await until(async()=>{
    if(child.exitCode!==null) throw Error('exit '+child.exitCode);
    const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    return tabs.find(t=>t.type==='page'&&t.url.startsWith('salarymate://app/'));
  },'Application did not open');
  const ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  const pending=new Map(); let seq=0;
  ws.onmessage=({data})=>{
    const msg=JSON.parse(data), waiter=pending.get(msg.id);
    if(msg.method==='Runtime.exceptionThrown') console.log('Renderer exception',msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
    if(!waiter)return;
    pending.delete(msg.id);
    if(msg.error || msg.result?.exceptionDetails) waiter.reject(Error(JSON.stringify(msg.error||msg.result.exceptionDetails)));
    else waiter.resolve(msg.result?.result?.value);
  };
  ws.send(JSON.stringify({id:++seq,method:'Runtime.enable'}));
  function evaluate(expression) {
    return new Promise((resolve,reject)=>{
      pending.set(++seq,{resolve,reject});
      ws.send(JSON.stringify({id:seq,method:'Runtime.evaluate',params:{expression,returnByValue:true,awaitPromise:true}}));
    });
  }
  return {evaluate, async quit() {
    if(mac) {
      ws.close();
      try {
        execFileSync('osascript',['-e','tell application id "com.salarymate.personal.desktop" to quit'],{timeout:12000});
      } catch {
        if(child.exitCode===null && child.signalCode===null) child.kill('SIGTERM');
      }
    } else {
      await evaluate('setTimeout(()=>window.close(),50); true'); ws.close();
    }
    await Promise.race([closed,sleep(10000,undefined,{ref:false}).then(()=>{throw Error('Application did not quit');})]);
  }};
}
async function install(file, stage, version) {
  if(!mac) {execFileSync(file,['/S','/D='+installDir],{timeout:150000,windowsHide:true});return;}
  const mount=path.join(temp,stage+'-volume');
  await mkdir(mount);await mkdir(installDir,{recursive:true});
  execFileSync('hdiutil',['verify',file],{timeout:150000});
  execFileSync('hdiutil',['attach','-readonly','-nobrowse','-mountpoint',mount,file],{timeout:120000});
  try {
    if(stage!=='classic') await rename(bundle,path.join(temp,'replaced-for-'+stage));
    execFileSync('ditto',[path.join(mount,'SalaryMate.app'),bundle],{timeout:120000});
  } finally {execFileSync('hdiutil',['detach',mount],{timeout:60000});}
  const plist=path.join(bundle,'Contents','Info.plist');
  const value=name=>execFileSync('plutil',['-extract',name,'raw','-o','-',plist],{encoding:'utf8'}).trim();
  assert.equal(value('CFBundleIdentifier'),'com.salarymate.personal.desktop');
  assert.equal(value('CFBundleShortVersionString'),version);
  if(stage==='current') {
    assert.equal(value('CFBundleVersion'),pkg.build.buildVersion);
    assert.match(value('LSMinimumSystemVersion'),/^13(?:\.0){1,2}$/);
    execFileSync('codesign',['--verify','--deep','--strict',bundle],{timeout:120000});
  }
}
async function installReleased(tag,stage,version){
  const url='https://api.github.com/repos/sparcgx/SalaryMate/releases/tags/'+tag;
  const response=await fetch(url,{headers:{'User-Agent':'SalaryMate-Desktop-QA',Authorization:'Bearer '+process.env.GITHUB_TOKEN}});
  assert.ok(response.ok,'Unable to locate '+tag);
  const release=updates.releaseInfo(await response.json(),process.platform,process.arch);
  assert.ok(release?.asset,'Missing published installer for '+tag);
  const folder=path.join(temp,stage);await mkdir(folder);
  const file=path.join(folder,release.asset.name);await updates.downloadVerified(release.asset,file);
  await install(file,stage,version);
}
const previousTag='v7.6.1-desktop.4';
const currentTag='v'+pkg.version+'-desktop.'+pkg.desktopRelease;
await installReleased('v5.3.2-desktop.1','classic','5.3.2');
let app=await launch();
await until(()=>app.evaluate('Boolean(window.SalaryMateData?.exportPayload)'), 'Classic app did not initialize');
await app.evaluate(`(() => {
  const data=JSON.parse(SalaryMateData.exportPayload());
  data.companies=[{id:'comp_demo_tw',name:'升級驗收公司',isCurrent:true,employmentMode:'monthly',baseSalary:48000,workHoursPerDay:8}];
  data.records=[{id:'salary01',companyId:'comp_demo_tw',year:2026,month:11,baseSalary:48000,attendanceBonus:1000,nightAllowance:500}];
  data.futureField={memo:'retained'}; localStorage.setItem('${key}',JSON.stringify(data)); return true;
})()`);
await app.quit();
await installReleased(previousTag,'previous',pkg.version);
app=await launch();
await until(()=>app.evaluate('Boolean(window.SalaryMateData?.exportPayload)'), 'Previous app did not open the migrated ledger');
assert.equal(await app.evaluate('SalaryMateDesktop.updateState().then(s=>s.current.tag)'),previousTag);
assert.deepEqual(await app.evaluate(`(()=>{const d=JSON.parse(localStorage.getItem('${key}'));return [d.records[0].id,d.futureField.memo]})()`),['salary01','retained']);
await app.quit();
const oldArchive=mac?path.join(bundle,'Contents','Resources','app.asar'):path.join(installDir,'resources','app.asar');
execFileSync(exe,[path.resolve('scripts/test-packaged-updates.cjs'),'--release-delta',oldArchive,
  path.resolve('release','SalaryMate_v'+pkg.version+'_content.json'),previousTag,
  path.resolve('release','release-delta-'+process.platform+'-'+process.arch+'.json')],
  {env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:'inherit',timeout:150000});
await install(path.resolve('release','SalaryMate_v'+pkg.version+(mac?'_mac_arm64.dmg':'_win_x64.exe')),'current',pkg.version);
app=await launch();
await until(()=>app.evaluate('Boolean(window.SalaryMateDesktop?.updateState)'), 'Updated app bridge unavailable');
assert.equal(await app.evaluate('SalaryMateDesktop.updateState().then(s=>s.current.tag)'),currentTag);
const visited=[];
for (const ui of ['v5','v7','v6','v5']) {
  if (visited.length) await app.evaluate(`setTimeout(()=>SalaryMateShell.switchTo('${ui}'),25);true`);
  await until(()=>app.evaluate(`window.SalaryMateShell?.current==='${ui}' &&
    ${ui==='v5'?"!!window.SalaryMateData && !!document.querySelector('#mainContent > *')":"!!document.querySelector('#mainViewport > *')"}`),'Interface failed to render '+ui);
  const record=await app.evaluate(`(() => {
    const data=SalaryMateShell.completeExport(JSON.parse(localStorage.getItem('${key}')));
    return [data.schemaVersion,data.companies[0].id,data.records[0].id,data.records[0].nightAllowance,data.futureField.memo];
  })()`);
  assert.deepEqual(record,[15,'comp_demo_tw','salary01',500,'retained']);
  if(ui==='v6'||ui==='v7') {
    for(const section of ['version','desktop','downloads','help']){
      await until(()=>app.evaluate(`!!document.querySelector('[data-salarymate-section="${section}"]')`),'Missing '+section);
      await app.evaluate(`document.querySelector('[data-salarymate-section="${section}"]').click();true`);
      await until(()=>app.evaluate('!!document.querySelector("dialog[open] [data-close-section]")'),'Missing section dialog');
      if(section==='desktop')assert.equal(await app.evaluate('document.querySelectorAll("dialog[open] [data-native-tool]").length'),5);
      await app.evaluate('document.querySelector("dialog[open] [data-close-section]").click();true');
    }
    const result=await app.evaluate(`(()=>{
      const trades=[['buy',2,40],['sell',1,60]].map(([type,quantity,price],i)=>({id:'t'+i,assetId:'a',date:'2026-01-0'+(i+1),fx:1,type,quantity,price}));
      const p=SalaryMatePortfolio.calculate({stockPortfolio:{assets:[{id:'a',currency:'TWD'}],transactions:trades},investmentRecords:[]},2026);
      return [p.holdings[0].quantity,p.totalCostTwd,p.yearRealizedTwd];
    })()`);
    assert.deepEqual(result,[1,40,20]);
  }
  if(ui==='v7') {
    await app.evaluate(`document.querySelector('[data-nav="payroll"],[data-nav="payroll:ledger"]').click();true`);
    await app.evaluate(`document.querySelector('[data-nav="payroll:yearend"]').click();true`);
    await until(()=>app.evaluate('!!document.querySelector("[data-pay-page=bonus] table")'),'Year-end table missing');
    await app.evaluate(`document.querySelector('[data-nav="payroll:raises"]').click();true`);
    await until(()=>app.evaluate('!!document.querySelector("[data-pay-page=raise] table")'),'Raise table missing');
    await app.evaluate(`document.querySelector('[data-pay-edit=raise]').click();true`);
    await app.evaluate(`(()=>{const f=document.querySelector('.sm-pay-dialog form'); f.elements.level0.value='技術員'; f.elements.band0_0.value='1250'; f.requestSubmit();return true})()`);
    await until(()=>app.evaluate('document.querySelector("[data-pay-page=raise]")?.textContent.includes("1,250")'),'New raise was not saved');
  }
  if(visited.includes('v7')) {
    const saved=await app.evaluate(`JSON.parse(localStorage.getItem('${key}')).companies[0].annualPayTables?.levels[0]`);
    assert.equal(saved,'技術員');
  }
  visited.push(ui);
}
await app.evaluate("SalaryMateDesktopFeatures.openAction('quick')");
await until(()=>app.evaluate("!!document.querySelector('#desktopQuickPanel')"),'Quick entry unavailable');
await app.evaluate("SalaryMateData.handleBackButton();document.querySelector('[data-tab=settings]').click();true");
await until(()=>app.evaluate("!!document.querySelector('[data-action=open-reference-fx]')"),'Historical FX settings unavailable');
await app.evaluate("document.querySelector('[data-action=open-reference-fx]').click();true");
await until(()=>app.evaluate("!!document.querySelector('#publicReferenceTools [data-reference-tab=fx][aria-pressed=true]')"),'Classic reference tools failed to load');
const fx=await app.evaluate("fetch('/api/reference/fx?date=2026-11-02&base=USD&quote=TWD').then(async r=>({status:r.status,body:await r.json()}))");
assert.equal(fx.status,200,JSON.stringify(fx)); assert.ok(fx.body.rate>0);
await app.quit();
await writeFile(mac?'release/mac-upgrade.json':'release/windows-upgrade.json',JSON.stringify({from:'v5.3.2-desktop.1',previousTag,to:currentTag,optimizedFifo:true,visited,schema:15,
  yearEndTable:true,raiseTableEdit:true,retainedSalary:true,retainedUnknownField:true,nativeQuickEntry:true,classicFxDialog:true,fxDate:fx.body.date,fxSource:fx.body.source,
  sourceCommit:process.env.GITHUB_SHA,environment:mac?'macOS '+os.release()+' arm64 GitHub-hosted runner, mounted DMGs and Electron renderer':'Windows Server 2022 GitHub-hosted runner, real NSIS upgrade and Electron renderer'},null,2)+'\n');
