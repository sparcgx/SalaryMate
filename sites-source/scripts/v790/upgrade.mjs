import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {patchMerge} from './merge-patch.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const sha=t=>createHash('sha256').update(t).digest('hex');
const hash=t=>"'sha256-"+createHash('sha256').update(t.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const once=(s,a,b)=>{const p=s.split(a);if(p.length!==2)throw Error('Anchor '+p.length+' '+a.slice(0,95));return p.join(b)};
const versions=[
 ['v7.9.0','智慧薪資與月結管理','2026-12-28',true,['新增薪資預估、上月比較、實領目標及全年試算。','核對薪資後可鎖定當期，保護相關出勤與薪資資料。']],
 ['v7.8.0','批次加班與排班','2026-12-28',false,['可選取多天、儲存班表與常用範本，檢查重複日期並復原上一批。']],
 ['v7.7.9','補休與備份保護','2026-12-28',false,['三個介面統一補休餘額與跨年到期規則。','合併匯入前比較差異，保留匯入前快照。']]
];
const history=x=>JSON.stringify([...versions,...JSON.parse(x).map(r=>{r[3]=false;return r})]);
function version(s){
 const a=s.match(/(\[\["v7\.7\.8".*?\]\]\])/);
 if(a)s=once(s,a[1],'@@SM79_HIST@@');
 s=s.replaceAll('7.7.8','7.9.0').replaceAll("title: 'Android', desc: '安裝檔與使用說明'", "title: 'Android', desc: 'APK v7.7.8 · 新功能請使用網頁版'");
 s=s.replaceAll("download/v7.9.0-desktop.1/SalaryMate_v7.9.0_mac_arm64.dmg","tag/v7.9.0-desktop.1")
    .replace("desc: 'macOS 13 以上，Apple Silicon 安裝版', href: DESKTOP_BASE + 'mac_arm64.dmg', label: '下載 .dmg'", "desc: 'Apple Silicon · 安裝包與內容更新進度', href: RELEASE_BASE + 'tag/v7.9.0-desktop.1', label: '查看 Mac 版本'");
 if(a)s=once(s,'@@SM79_HIST@@',history(a[1]));
 return s
}
const api=v=>`
      window.SM79.connect({
        view:${v}, state:()=>state, year:()=>Number(ui.selectedYear),
        ${v===5?`
        month:()=>Number(v5.month)||1, company:()=>state.companies.find(c=>c.id===ui.companyFilter)||currentCompany()||state.companies[0],
        save:()=>saveState(),restore:old=>{state=old;invalidateCalculationCache()},render:()=>renderAll(),
        period:(c,y,m)=>salaryPeriodBounds(y,m,c.id), hourly:(c,date)=>companyOvertimeRate(c.id,date||todayIso()),
        otPay:l=>overtimeTotal([l]),otTotal:logs=>overtimeTotal(logs),net:mainNet,profile:salaryProfileAt,
        yearEnd:(r,c)=>yearEndMetrics(r,c).netBonus, leave:(c,y,m)=>leaveSyncInfo(y,m,c.id).total,
        valid:r=>reconciliationStatus(r)==='已核對'`:`
        month:()=>Number(ui.calMonth)||1,company:getActiveCompany,save:saveToStorage,restore:old=>{state=old},render:renderApp,
        period:(c,y,m)=>getPayrollPeriodBounds(y,m,c),hourly:companyHourlyRate,otPay:calcOvertimePay,
        otTotal:logs=>logs.reduce((sum,l)=>sum+calcOvertimePay(l),0),
        leave:(c,y,m)=>payrollLeaveAmount(c.id,y,m),net:r=>calcRecordNet({...r,sideIncome:0}),
        valid:r=>r.reconciliation?.actual?.net==null||Math.abs(num(r.reconciliation.actual.net)-calcRecordNet({...r,sideIncome:0}))<0.005`}
      });
`;
export const patchCreditKey=src=>once(src,"upsert('compTimeCredits', data.compTimeCredits, r => r.sourceId,", "upsert('compTimeCredits', data.compTimeCredits, r => JSON.stringify([r.companyId,r.sourceId||null,r.sourceId?null:r.id]),");
export function patchClassic79(input){
 let s=patchMerge(input,5).replace(/\r\n/g,'\n');
 s=once(s,"      next.companies = Array.isArray(raw.companies) ?", "      next.sm79 = window.SM79.ext(raw);\n      next.companies = Array.isArray(raw.companies) ?");
 s=once(s,'        window.SalaryMateStorage.setItem(STORAGE_KEY, JSON.stringify(state), resetSnapshots);',`        window.SM79api?.before();
        window.SalaryMateStorage.setItem(STORAGE_KEY, JSON.stringify(state), resetSnapshots);
        window.SM79api?.track();`);
 s=s.replaceAll("    setDataStatus('loading', '正在安全讀取本機薪資資料…');","    window.SalaryMateCompTime=window.SM79Time;\n    setDataStatus('loading', '正在安全讀取本機薪資資料…');");
 s=once(s,"    if (runtimeState.dataStatus !== 'failure') restoreUiPreferences();\n    renderAll();","    if (runtimeState.dataStatus !== 'failure') restoreUiPreferences();\n"+api(5)+"    renderAll();");
 s=once(s,"        loadState();\n        if (runtimeState.dataStatus !== 'failure') restoreUiPreferences();","        loadState();\n        if (runtimeState.dataStatus !== 'failure') {restoreUiPreferences();window.SM79api?.track()}");
 s=once(s,"      v5Clean($('#mainContent'));","      v5Clean($('#mainContent'));\n      if(!invalidBlocked && !['loading','failure'].includes(runtimeState.dataStatus))window.SM79api?.mount($('#mainContent'),ui.tab,ui.tab==='backup'||(ui.tab==='settings'&&v5.settingsTab==='backup'));");
 return s
}
function current(s,v){
 s=patchMerge(s,v);
 s=once(s,"        if (!raw || typeof raw !== 'object') return base;","        if (!raw || typeof raw !== 'object') return base;\n        base.sm79=window.SM79.ext(raw);");
 s=once(s,'      loadFromStorage();\n      renderApp();','      loadFromStorage();\n'+api(v)+'      renderApp();');
 s=once(s,'      function saveToStorage() {','      function saveToStorage() {\n        window.SM79api?.before();');
 s=once(s,'          loadedLedgerText = localStorage.getItem(STORAGE_KEY);\n          return true;','          loadedLedgerText = localStorage.getItem(STORAGE_KEY);\n          window.SM79api?.track();\n          return true;');
 s=once(s,'        else main.innerHTML = renderDashboardView();',"        else main.innerHTML = renderDashboardView();\n        window.SM79api?.mount(main,ui.tab,ui.tab==='annual'&&ui.annualSubTab==='backup');");
 const a=s.indexOf("      function calcCompTimeSummary(companyId = 'ALL') {"),b=s.indexOf('\n      }',a);
 assert(a>0&&b>a);
 s=s.slice(0,a)+`      function calcCompTimeSummary(companyId = 'ALL') {
        return window.SM79.compSummary(state,companyId,todayIso(),l=>getLeaveDailyEntries(l,state.companies.find(c=>c.id===l.companyId)));
`+s.slice(b);
 const old='${fmtDec(summary.remaining / (comp?.workHoursPerDay || 8), 2)} 個工作日';
 s=once(s,old,old+' · 到期未結 ${fmtDec(summary.expired, 1)}h${summary.upcoming?" · 尚未生效 "+fmtDec(summary.upcoming,1)+"h":""}${summary.issues?" · 有待檢查來源":""}');
 if(v===6){
   s=once(s,'r.reconciliation = { reviewed: !r.reconciliation?.reviewed,','r.reconciliation = { ...(r.reconciliation||{}), reviewed: !r.reconciliation?.reviewed,');
   s=once(s,"reconciliation: fd.get('reviewed') ? { reviewed: true, savedAt: new Date().toISOString() } : null,", "reconciliation: { ...(state.records.find(r=>r.id===editId)?.reconciliation||{}), reviewed: Boolean(fd.get('reviewed')), savedAt:new Date().toISOString() },");
 }
 return s
}
export function upgrade79(input){
 assert.equal(sha(input),'68964144494238f52860bed8dcb26173ce3b10df93fb9db0924516a2b4095ffd');
 let ledger;
 let html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
   const original=JSON.parse(data);let s;
   if(id==='5'){
     const mod=original.match(/<script data-module="comp-time.js">([\s\S]*?)<\/script>/)[1];
     ledger=mod.replace('window.SalaryMateCompTime=', 'window.SM79Time=')
       .replace("    const log=logs.find(x=>x.id===credit.sourceId", "    if(!credit.sourceId)return validDate(credit.earnedAt)&&validDate(credit.expiresAt)&&credit.expiresAt>=credit.earnedAt&&credit.hours>0?'':'手動補休的日期或時數不正確。';\n    const log=logs.find(x=>x.id===credit.sourceId")
       .replace('sourceCounts.get(k)>1?', 'c.sourceId&&sourceCounts.get(k)>1?');
     s=version(patchClassic79(patchCreditKey(original)));
     const anchor='  {"version":"7.9.0","date":"2026-12-20"';
     s=once(s,anchor,versions.map((r,i)=>'  '+JSON.stringify({version:r[0].slice(1),date:r[2],title:[r[1],['Forecast and close','Shift calendar','Backup and leave'][i]],items:r[4].map(x=>[x,x])})+',').join('\n')+'\n'+anchor.replace('7.9.0','7.7.8'));
   }else s=version(current(original,+id));
   const before=scripts(original),after=scripts(s);assert.equal(before.length,after.length);
   before.forEach((x,i)=>{if(x!==after[i])s=s.replaceAll(hash(x),hash(after[i]))});
   return open+JSON.stringify(s).replaceAll('</','<\\/')+'</script>';
 });
 const orig=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
 let shell=version(patchMerge(orig,'shell'));
 shell=once(shell,'    style.textContent=lookCss+', '    style.textContent='+JSON.stringify(read('tools.css'))+'+lookCss+');
 shell=once(shell,'        if (isObj(merged)) delete merged.marketSettings;',`        if (isObj(merged)) {
          delete merged.marketSettings;
          merged.sm79=clearing?{}:(next.sm79||{});
        }`);
 shell=once(shell,'    return isObj(prev) ? keep(prev, next) : next;',`    var exported=isObj(prev) ? keep(prev, next) : next;
    exported.sm79=next.sm79||{};
    return exported;`);
 const bundle=[ledger,...['core.js','merge.js','shifts.js','forecast.js'].map(read)].join('\n;\n');
 assert(ledger&&!/<\/script\b/i.test(bundle));
 shell=once(shell,'  var DATA_KEY = ',bundle+'\n  var DATA_KEY = ');
 html=once(html,orig,shell);
 return html;
}
