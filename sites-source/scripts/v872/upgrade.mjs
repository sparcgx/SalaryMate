import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8').replace(/\r\n?/g,'\n').trimEnd();
export function once(source,from,to) {
  const pieces = source.split(from);
  assert.equal(pieces.length,2,'Unexpected v8.7.1 anchor '+from.slice(0,95));
  return pieces.join(to);
}
const hash = body => "'sha256-"+createHash('sha256').update(body.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts = s => [...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const release = {
  version:'8.7.2',date:'2027-01-01',
  title:['跨平台常用工具','Tools across all interfaces'],
  items:[
    ['5.0、6.0、7.0 可在原介面快捷登記薪資、加班、請假與股票交易。','Record pay, overtime, leave and trades without switching interfaces.'],
    ['桌面共用原生備份與更新服務。網頁、離線 HTML 和 Android 可選擇啟用本機歷史版本。','Use desktop backups and updates in every view, or opt into local history on web, offline HTML and Android.'],
    ['年度 PDF 可選公司、期間與統計依據，保留已登記薪資及投資紀錄。','Filter annual reports by employer, period and pay date or payroll month. Existing payroll and investments stay intact.']
  ]
};
function history(s) {
  const old=s.match(/\[\["v8\.7\.1".+?\]\]\]/)?.[0];
  assert.ok(old,'Missing 8.7.1 history');
  const list=JSON.parse(old);
  list.forEach(row=>{row[3]=false;});
  list.unshift(['v'+release.version,release.title[0],release.date,true,release.items.map(x=>x[0])]);
  return once(s,old,JSON.stringify(list));
}
function version(s) {
  return s.replaceAll('v8.7.1-desktop.2','v8.7.2-desktop.1')
    .replace(/v8\.7\.1(?!-desktop)/g,'v8.7.2')
    .replaceAll("= '8.7.1';","= '8.7.2';")
    .replaceAll("SalaryMateReleaseHistory.render('8.7.1')","SalaryMateReleaseHistory.render('8.7.2')")
    .replaceAll('SalaryMateReleaseHistory.render("8.7.1")','SalaryMateReleaseHistory.render("8.7.2")');
}
function tools() {
  let s=read('tools.js');
  for (const name of ['history','preferences','report','updates','style']) {
    const part=name==='style'?JSON.stringify(read('tools.css')):read(name+'.js');
    s=once(s,'/* '+name.toUpperCase()+'872 */',part);
  }
  assert.ok(!/<\/script/i.test(s));
  new Script(s,{filename:'salarymate-tools.js'});
  return s;
}
const classic=`{
    scope:()=>ui.companyFilter,
    cutoff:()=>annualMonthChoices.get(Number(ui.selectedYear)) || (Number(ui.selectedYear)===new Date().getFullYear()?new Date().getMonth()+1:12),
    dirty:()=>hasDirtyDraft()||['loading','submitting'].includes(runtimeState.operationStatus),
    ready:()=>!['idle','loading','failure'].includes(runtimeState.dataStatus),
    paid:paidPeriod871,gross,net:mainNet,taxable:taxableSalary,
    addCompany:()=>openCompanyBasicForm(),
    quick:kind=>({record:openRecordForm,overtime:openOvertimeForm,leave:openLeaveForm,transaction:()=>{
      const b=document.createElement('button');b.dataset.stock='transaction';stocksUI.click(b)
    }})[kind](),
    classic:()=>previewAnnualReport()
  }`;
const modern=`{
    scope:()=>ui.companyFilter, cutoff:()=>ui.annualCutoffMonth||12,
    dirty:()=>!!document.querySelector('#appModal[open]'),
    ready:()=>!!state && !readError872,
    paid:paidPeriod871,gross:calcRecordGross,net:r=>calcRecordNet({...r,sideIncome:0}),taxable:calcTaxableSalary,
    addCompany:()=>openCompanyModal(),
    quick:kind=>({record:openPayrollStudioModal,overtime:openOvertimeModal,leave:openLeaveModal,transaction:openStockTxModal})[kind]()
  }`;
function hooks(s, five) {
  const start='window.SM79.connect({today12:';
  s=once(s,start,'window.SM79.connect({tools872:'+(five?classic:modern)+',today12:');
  if (five) {
    const commit='commitBackupImport(candidate,mode,review.kept,token);';
    s=once(s,commit,`await window.SMTools872.beforeImport();
      if(!form.isConnected||mode!==form.elements.mode.value||JSON.stringify(state)!==baseline||!window.SalaryMateShell.fresh8())throw Error('帳本或選項已變更，請重新匯入。');
      ${commit}`);
  } else {
    const condition='if(state!==previousState||(!fromSnapshot&&ui.importMode!==importChoice)||localStorage.getItem(STORAGE_KEY)!==loadedLedgerText){';
    s=once(s,condition,'await window.SMTools872.beforeImport();\n          '+condition);
    s=once(s,'let loadedLedgerText = null;', 'let readError872=false;\n      let loadedLedgerText = null;');
    s=once(s,"console.warn('讀取本機資料略過:', e);","readError872=true; console.warn('讀取本機資料略過:', e);");
    s=once(s,'loadedLedgerText = localStorage.getItem(STORAGE_KEY);','loadedLedgerText = localStorage.getItem(STORAGE_KEY);readError872=false;');
  }
  return s;
}
function view(s,id) {
  s=version(s);
  if (id==='5') {
    const marker='{"version":"8.7.1","date":"2026-12-30"';
    s=once(s,marker,JSON.stringify(release)+',\n  '+marker);
  } else s=historyForUpdated(s);
  return hooks(s,id==='5');
}
function historyForUpdated(s) {
  return history(once(s,'[["v8.7.2","年終獎金試算修正"','[["v8.7.1","年終獎金試算修正"'));
}

export function patchDesktop872(s) {
  const old="{version:'8.7.1',package:2,date:'2026-12-31',tag:'v8.7.1-desktop.2'";
  const mark='/* KEEP-HISTORY-8-7-1-2 */';
  s=version(once(s,old,mark));
  s=once(s,mark,JSON.stringify({...release,package:1,tag:'v8.7.2-desktop.1'})+',\n  '+old);
  s=once(s,"'v'+APP_VERSION+' · 更新內容與版本紀錄'","'v8.7.2 · 更新內容與版本紀錄'");
  s=once(s,'if(!await window.SalaryMateDesktopFeatures.beforeImport())return;','');
  return hooks(s,true);
}
function patchShell(s) {
  s=historyForUpdated(version(s));
  s=once(s,"薪伴 v8.7.2 · 與舊版並存，請先匯出備份","薪伴 v8.7.2 · 可更新 v8.7.1，保留舊版下載");
  const obsolete=s.match(/var DESKTOP_TOOLS = .+;/)[0];
  s=once(s,obsolete,'');
  const begin=s.indexOf('var tools = k.card({'), end=s.indexOf('var help = k.card({',begin);
  assert.ok(begin>0 && end>begin && end-begin<1200);
  s=s.slice(0,begin)+'var tools = root.SMTools872.card(k);\n    '+s.slice(end);
  const old=s.match(/try \{ sessionStorage\.setItem\('salarymate_windows_pending_action'.+?\n\s*if \(shell\) shell\.switchTo\('v5'\);/)[0];
  s=once(s,old,"void root.SMTools872.open(b.getAttribute('data-ss-tool'));");
  s=once(s,'root.SM79api=api;api.track();','root.SM79api=api;api.track();root.SMTools872.attach(api);');
  const lock='()=>closeMonth(api));';
  s=once(s,lock,lock+"if(tab==='dashboard')root.SMTools872.pin(b);");
  const save='lastStored = out; lastSeen = text; lastMerged = mergedObj; baseRaw = out;';
  s=once(s,save,save+' window.SMTools872.changed();');
  s=once(s,'if(ok)window.SM8Sync.forget();','if(ok){window.SM8Sync.forget();window.SMTools872.clearHistory();}');
  s=once(s,'completeExport: completeExport,',`completeExport: completeExport,
    backupText872:function(state){
      var text=sget(DATA_KEY),raw=text==null?null:JSON.parse(text);
      if(text!=null&&(!isObj(raw)||Number(raw.schemaVersion)>15))throw Error('INVALID_BACKUP');
      var payload=raw&&raw.schemaVersion===15?clone(raw):completeExport(state);
      if(!isObj(payload))throw Error('INVALID_BACKUP');
      // Apply the existing full-export compatibility rules only to the copy.
      // The classic import validator requires a display name on legacy income.
      ['overtimeLogs','leaveRecords','investmentRecords','compTimeCredits','compTimeSettlements','yearEndEstimates','salaryAdjustments'].forEach(function(key){
        if(payload[key]===undefined)payload[key]=[];
      });
      if(payload.stockPortfolio===undefined)payload.stockPortfolio={assets:[],transactions:[]};
      arr(payload.investmentRecords).forEach(function(row){
        if(isObj(row)&&!String(row.name||'').trim()&&row.id)row.name=row.type==='interest'?'利息':row.type==='dividend'?'股息／配息':'投資收入（未命名）';
      });
      if(market())payload.marketSettings=market().exportSettings();
      payload.exportInfo={app:'SalaryMate',appVersion:SHELL_VERSION,schemaVersion:15,exportedAt:new Date().toISOString()};
      return JSON.stringify(payload);
    },`);
  return tools()+'\n'+s;
}
export function upgrade872(input) {
  const ids=[];
  const html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);
    const before=JSON.parse(data);
    let patched=view(before,id);
    const a=scripts(before),b=scripts(patched);
    assert.equal(a.length,b.length);
    a.forEach((old,i)=>{if(old!==b[i])patched=patched.replaceAll(hash(old),hash(b[i]));});
    return open+JSON.stringify(patched).replaceAll('</','<\\/')+'</script>';
  });
  assert.equal(ids.sort().join(''),'567');
  const shell=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
  const next=patchShell(shell);
  new Script(next,{filename:'smx-shell.js'});
  return once(html,shell,next).replaceAll(hash(shell),hash(next));
}
