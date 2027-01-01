// Run with Electron against an unpacked release's actual app.asar. Isolate
// app data before loading main.cjs, and answer OS file dialogs with test paths.
'use strict';
const {app, BrowserWindow, Menu, dialog}=require('electron');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const archive=path.resolve(process.argv[2]);
const dest=path.resolve(process.argv[3]);
const fixture=fs.readFileSync(path.join(__dirname,'../android871/legacy-export.json'),'utf8');
fs.mkdirSync(dest,{recursive:true});
const profile=fs.mkdtempSync(path.join(dest,'test-profile-'));
const privateDir=path.join(profile,'SalaryMate');
const backup=path.join(profile,'copies');
fs.mkdirSync(privateDir); fs.mkdirSync(backup);
app.setPath('appData',profile);
app.setPath('userData',privateDir);
app.setPath('sessionData',privateDir);
app.setAppPath(archive);
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
BrowserWindow.prototype.show=function(){};
BrowserWindow.prototype.focus=function(){};
let version=0;
dialog.showOpenDialog=async (_w,o)=>{
  assert(o.properties.includes('openDirectory'));
  return {canceled:false,filePaths:[backup]};
};
dialog.showSaveDialog=async (_w,o)=>{
  assert(o.defaultPath.endsWith('.pdf'));
  return {canceled:false,filePath:path.join(dest,'native-v'+version+'.pdf')};
};
dialog.showErrorBox=(title,details)=>{console.error('App error',title,details);app.exit(1);};
const result={electron:process.versions.electron,platform:process.platform,arch:process.arch,views:[],errors:[]};
const write=()=>fs.writeFileSync(path.join(dest,'electron.json'),JSON.stringify(result,null,2)+'\n');
async function until(fn,label,timeout=13000){
  const end=Date.now()+timeout;
  do {if(await fn())return;await sleep(80);}while(Date.now()<end);
  throw Error('Timeout '+label);
}
async function test(){
  await app.whenReady();
  let w;
  await until(()=>!!(w=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().startsWith('salarymate://app/'))),'app window');
  const wc=w.webContents;
  wc.setBackgroundThrottling(false);
  wc.on('console-message',(_e,d)=>{if (d?.level==='error' && /uncaught|violates|failed to load script/i.test(d.message))result.errors.push(d.message.slice(0,168));});
  const run=code=>wc.executeJavaScript(code,true);
  await until(()=>!wc.isLoadingMainFrame(),'initial view');
  assert.equal(app.getPath('userData'),privateDir);
  const settingsMenu=Menu.getApplicationMenu().items.find(m=>m.label.includes('桌面工具')).submenu.items;
  assert.equal(settingsMenu.length,5);
  const click=sel=>run("document.querySelector("+JSON.stringify(sel)+").click()");
  const visible=sel=>run('!!document.querySelector('+JSON.stringify(sel)+')');
  const panel='dialog.sm-tools[open]';
  const close=async()=>{await click(panel+' .n79-close');await until(async()=>!await visible(panel),'close');};
  const status=()=>run('document.querySelector(".sm-tools[open] .smt-status")?.innerText');
  const waitStatus=async re=>until(async()=>re.test(await status()),String(re));
  const open=async (i,sel)=>{
    settingsMenu[i].click();await until(()=>visible(panel+' '+sel),'menu '+i+' '+sel);
    assert.equal(await run('window.SM79api.view'),version);
  };
  await run(`localStorage.setItem('salarymate_v5_full_state',${JSON.stringify(fixture)});localStorage.setItem('salarymate_ui_intro_72','1');localStorage.setItem('salarymate_v5_language','zh');`);
  for(const v of [5,6,7]) {
    version=v;
    await w.loadURL('salarymate://app/index.html?ui=v'+v);
    await until(()=>run('window.SMTools872?.ready() && window.SM79api?.view==='+v),'tools v'+v);
    assert.equal(await run('SalaryMateSettings.version'),'8.7.2');
    await sleep(450);
    await open(0,'#desktopQuickPanel');await close();
    await open(3,'#desktopOptionsForm');
    if(v===5){await click('[data-smt="choose"]');await waitStatus(/已選定/);}
    await click('[data-smt="apply"]');await waitStatus(/已儲存設定/);await close();
    await open(1,'#desktopBackupPanel');
    await until(async()=>!(await run('document.querySelector(".smt-history").innerText.includes("讀取中")')),'history list');
    await click('[data-smt="save"]');await waitStatus(/已儲存並驗證/);
    const count=await run('document.querySelectorAll("[data-backup-id]").length');
    assert.equal(count,result.views.length+1);
    await close();
    await open(2,'.smt-report');
    await run(`for(const [name,v] of Object.entries({scope:'a',year:'2027',cutoff:'12',basis:'paid'})){const el=document.querySelector('.sm-tools [name="'+name+'"]');el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))}`);
    assert.match(await run('document.querySelector(".smt-report").innerText'),/137,575/);
    await click('[data-smt="pdf"]');await waitStatus(/PDF 已儲存並驗證/);
    const bytes=fs.readFileSync(path.join(dest,'native-v'+v+'.pdf'));
    assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
    await close();
    await open(4,'#desktopUpdatePanel');
    const updateTitle=await run('document.querySelector("#desktopUpdatePanel").innerText');
    assert.match(updateTitle,/8\.7\.2/);
    await close();
    assert.equal(await run('SM79api.view'),v);
    result.views.push({v,menu:5,count,pdfBytes:bytes.length,version:'8.7.2'});write();
    console.log('Native desktop OK v'+v);
  }
  assert.deepEqual(result.errors,[]);
  result.passed=true;write();app.exit(0);
}
require(path.join(archive,'src/main.cjs'));
const timeout=setTimeout(()=>{console.error('Watchdog timeout');app.exit(1);},110000);
test().catch(async e=>{
  console.error(e.message,e.stack?.slice(0,430));result.failed=e.message;
  const wc=BrowserWindow.getAllWindows()[0]?.webContents;
  if (wc)result.last=await wc.executeJavaScript('document.body.innerText.slice(-320)').catch(()=>null);
  write();clearTimeout(timeout);app.exit(1);
});
