// Exercise the real installers and renderer on a disposable GitHub Windows runner.
import {spawn, execFileSync} from 'node:child_process';
import {access, mkdtemp, writeFile} from 'node:fs/promises';
import {once} from 'node:events';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import updates from '../src/updates.cjs';
import pkg from '../package.json' with {type:'json'};

assert.equal(process.platform,'win32');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.GITHUB_ACTIONS,'true');
const profile=path.join(process.env.APPDATA,'SalaryMate');
await assert.rejects(access(profile),{code:'ENOENT'});
const temp=await mkdtemp(path.join(process.env.RUNNER_TEMP,'salarymate-upgrade-'));
const installDir=path.join(temp,'installed');
const exe=path.join(installDir,'SalaryMate.exe');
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
    await evaluate('setTimeout(()=>window.close(),50); true'); ws.close();
    await Promise.race([closed,sleep(10000,undefined,{ref:false}).then(()=>{throw Error('Application did not quit');})]);
  }};
}
const releaseUrl='https://api.github.com/repos/sparcgx/SalaryMate/releases/tags/v5.3.2-desktop.1';
const release=await fetch(releaseUrl,{headers:{'User-Agent':'SalaryMate-Windows-QA',Authorization:'Bearer '+process.env.GITHUB_TOKEN}});
assert.ok(release.ok);
const baseline=updates.releaseInfo(await release.json(),'win32','x64').asset;
const oldInstaller=path.join(temp,baseline.name);
await updates.downloadVerified(baseline,oldInstaller);
const install=file=>execFileSync(file,['/S','/D='+installDir],{timeout:150000,windowsHide:true});
install(oldInstaller);
let app=await launch();
await until(()=>app.evaluate('Boolean(window.SalaryMateData?.exportPayload)'), 'Classic app did not initialize');
await app.evaluate(`(() => {
  const data=JSON.parse(SalaryMateData.exportPayload());
  data.companies=[{id:'comp_demo_tw',name:'升級驗收公司',isCurrent:true,employmentMode:'monthly',baseSalary:48000,workHoursPerDay:8}];
  data.records=[{id:'salary01',companyId:'comp_demo_tw',year:2026,month:11,baseSalary:48000,attendanceBonus:1000,nightAllowance:500}];
  data.futureField={memo:'retained'}; localStorage.setItem('${key}',JSON.stringify(data)); return true;
})()`);
await app.quit();
install(path.resolve('release','SalaryMate_v'+pkg.version+'_win_x64.exe'));
app=await launch();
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
  visited.push(ui);
}
console.log('Classic state before quick entry',await app.evaluate(`({
  startup:document.body.dataset.startup, data:document.body.dataset.dataState,
  scope:SalaryMateData.operationalScope(), dialog:document.querySelector('#appDialog')?.open,
  title:document.querySelector('#dialogTitle')?.textContent, tools:!!window.SalaryMateDesktopFeatures
})`));
await app.evaluate("SalaryMateDesktopFeatures.openAction('quick')");
console.log('Quick entry result',await app.evaluate("({toast:document.querySelector('#toast')?.textContent, title:document.querySelector('#dialogTitle')?.textContent, opened:document.querySelector('#appDialog')?.open})"));
await until(()=>app.evaluate("!!document.querySelector('#desktopQuickPanel')"),'Quick entry unavailable');
const fx=await app.evaluate("fetch('/api/reference/fx?date=2026-11-02&base=USD&quote=TWD').then(async r=>({status:r.status,body:await r.json()}))");
assert.equal(fx.status,200,JSON.stringify(fx)); assert.ok(fx.body.rate>0);
await app.quit();
await writeFile('release/windows-upgrade.json',JSON.stringify({from:'5.3.2',to:pkg.version,visited,schema:15,
  retainedSalary:true,retainedUnknownField:true,nativeQuickEntry:true,fxDate:fx.body.date,fxSource:fx.body.source,
  sourceCommit:process.env.GITHUB_SHA,environment:'Windows Server 2022 GitHub-hosted runner, real NSIS upgrade and Electron renderer'},null,2)+'\n');
