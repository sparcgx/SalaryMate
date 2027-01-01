// Exercise the importers in the delivered v8 HTML. The v790 fixture builds its
// own older views, so its assertions alone cannot detect regressions in v8.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(path,'utf8').replace(/\r\n?/g,'\n');
const file=process.argv[2]||new URL('../../releases/web/v8.0.0/SalaryMate.html',import.meta.url);
const html=read(file);
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const views=Object.fromEntries(Array.from(html.matchAll(/<script type="application\/json" id="smx-ui-v([567])">(.*?)<\/script>/gs),m=>[m[1],JSON.parse(m[2])]));
assert.equal(Object.keys(views).join(''),'567');
function block(text,start,stop){
 const a=text.indexOf(start),b=text.indexOf(stop,a+start.length);
 assert(a>=0&&b>a,'Missing handler '+start);
 return text.slice(a,b)
}
const desktop=new URL('../../native-desktop/www/startup.js',import.meta.url);
if(existsSync(desktop)&&read(desktop).includes('SM8Sync?.mix'))views.desktop=read(desktop);
if(process.env.SM_DESKTOP_TEST==='1')assert(views.desktop,'Build v8 desktop assets before running the native importer test');
const merge=block(shell,'/* Compare the candidate produced','})(window);')+'})(window);';
const modules=[merge,...['finance.js','sync.js'].map(f=>{
 const s=read(new URL(f,import.meta.url)).trim();
 assert(shell.includes(s),'Missing '+f);return s
})].join('\n;\n');
function ledger(variant){
 const row={id:'a1',kind:'asset',name:'薪轉帳戶',amount:variant?400:300,date:'2026-12-29',category:'存款'};
 const item={id:'e1',kind:'expense',name:'餐費',amount:variant?90:60,date:row.date,category:'餐飲'};
 return {
   companies:[{id:'c1',name:'甲'}],records:[{id:'p1',companyId:'c1',year:2026,month:12,baseSalary:variant?41000:42000}],
   overtimeLogs:[{id:'o1',companyId:'c1',date:'2026-12-05',hours:variant?8:10}],leaveRecords:[],
   compTimeCredits:[],compTimeSettlements:[],investmentRecords:[],salaryAdjustments:[],yearEndEstimates:[],
   stockPortfolio:{assets:[],transactions:[]},uiPreferences:{companyFilter:'ALL'},
   sm79:{shifts:{work:variant?'incoming':'local'},finance8:{
     accounts:[row,{...row,id:variant?'accounts-new':'accounts-local',amount:80}],
     entries:[item,{...item,id:variant?'entries-new':'entries-local',amount:100}]
   }}
 }
}
function context(){
 const localStorage={db:new Map(),getItem(k){return this.db.get(k)??null},setItem(k,v){this.db.set(k,v)},removeItem(k){this.db.delete(k)}};
 const ctx=vm.createContext({window:{},localStorage,TextEncoder,TextDecoder,Event});
 vm.runInContext(modules,ctx);
 return ctx
}
test('Real v8 diff, selective keep, snapshots and duplicate IDs',()=>{
 const {localStorage,window:{SMMerge:sm,SM8Sync:sync}}=context();
 const a=ledger(false),b=ledger(true);
 const candidate=sync.mix(a,b,structuredClone(b),'merge'),dd=sm.diff(a,candidate);
 assert.equal(dd.filter(c=>c.type==='差異').length,4);
 assert.equal(dd.filter(c=>c.type==='新增').length,2);
 assert.equal(dd.filter(c=>c.type==='移除').length,0);
 dd.find(c=>c.k==='entries'&&c.a).take=true;
 const picked=sm.apply(candidate,dd,true);
 assert.equal(picked.result.sm79.finance8.accounts[0].amount,300);
 assert.equal(picked.result.sm79.finance8.entries[0].amount,90);
 assert.equal(picked.result.sm79.finance8.accounts.length,3);
 assert.equal(picked.result.records[0].baseSalary,42000);
 assert.equal(sm.diff(a,b).filter(c=>c.type==='移除').length,2);
 sm.checkpoint(a);const key=[...localStorage.db.keys()][0],undo=sm.checkpoint(b);
 assert.equal(JSON.parse(localStorage.getItem(key)).data.sm79.finance8.accounts[0].amount,400);
 undo();assert.equal(JSON.parse(localStorage.getItem(key)).data.sm79.finance8.accounts[0].amount,300);
 b.sm79.finance8.entries.push(b.sm79.finance8.entries[0]);
 assert.throws(()=>sm.diff(a,b),/重複/);
 assert.throws(()=>sync.mix(a,b,{},'replace'),/財務/);
});
for(const [name,source] of Object.entries(views))test(name+' · bundled import, sync merge, full restore, cancel, stale, save failure and legacy backup',async()=>{
 const classic=name==='5'||name==='desktop';
 for(const action of ['cancel','merge','pull','failed','stale','legacy','malformed','manual']){
   const ctx=context(),sm=ctx.window.SMMerge,state=ledger(false),incoming=ledger(true);
   const replace=action==='pull'||action==='legacy';
   const mode=classic?(replace?'restore':'overwrite'):(replace?'replace':'merge');
   const file={text:async()=>JSON.stringify(incoming)};
   if(action==='legacy')delete incoming.sm79;
   if(action==='malformed')incoming.sm79.finance8.entries[0].amount=-500;
let writes=0,reviewed,changes,recoveryCopies=0;
// These isolated handlers run without the shell. Verify their pre-commit handoff.
ctx.window.SMTools872={async beforeImport(){recoveryCopies++}};
ctx.window.SalaryMateShell={fresh8:()=>action!=='stale'};
   ctx.window.SMMerge={...sm,review:async(a,b,m)=>{
     reviewed=m;changes=sm.diff(a,b);
     return action==='cancel'?null:sm.apply(b,changes,['overwrite','merge'].includes(m))
   }};
   const save=()=>{writes++;return action!=='failed'};
   const noop=()=>{};
   Object.assign(ctx,{state,ui:{},showToast:noop,renderApp:noop,restoreCalendarPreferences:noop});
   if(classic){
     const registration=block(source,'    window.SMMerge?.register(async (file,choice8)=>','    const clearData = ');
     const commit=block(source,'    const commitBackupImport = ','    const showBackupPreview = ');
     const preview=block(source.slice(source.indexOf('    const showBackupPreview = ')),'      let planned = null;','      refresh();\n    };');
     const form={elements:{mode:{value:'keep'},restoreAck:{checked:true}},isConnected:true,addEventListener:noop,
       querySelector:selector=>({closest:()=>null,dispatchEvent(){form.elements.mode.value=selector.match(/\[value="(\w+)"\]/)[1]}})};
     let opened=false;
     Object.assign(ctx,{document:{getElementById:()=>opened?form:null},importJson:async f=>{assert.equal(f,file);opened=true},
       baseline:action==='stale'?'':JSON.stringify(state),imported:incoming,token:'stub',form,button:{},preview:{},
       backupService:{merge:()=>({next:structuredClone(incoming),stats:[]})},acquireOperationLock:()=>true,
       releaseOperationLock:noop,clone:structuredClone,validateBackupCollections:noop,showValidationSummary:noop,escapeHtml:String,
       saveState:save,restoreUiPreferences:noop,resetTransientUiAfterRestore:noop,syncDataStatusFromState:noop,
       setOperationStatus:noop,closeDialog:noop,renderAll:noop,toast:noop});
     Object.assign(ctx.window,{SalaryMateCompTime:{ledger:()=>({violations:[]})},SalaryMateStocks:{validate:noop}});
     vm.runInContext(registration,ctx);
     if(action==='manual')form.elements.mode.value=mode;
     else await sm.launch8(file,replace?'pull':'merge');
     assert.equal(form.elements.mode.value,mode);
     await vm.runInContext(commit+preview+';refresh();ui.confirmAction()',ctx);
   }else{
     const registration=block(source,'      let snapshotInput79, snapshotMode8;','      document.addEventListener');
     const event=block(source,"} else if (e.target.id === 'jsonFileInput') {",'\n        }\n      });');
     const handlers=block(source,'function mergeCompanyYears(','function validateLedgerFile(')+block(source,'function simKey(','function simFor(');
     const picker={id:'jsonFileInput',files:[],dispatchEvent(){}};
     Object.assign(ctx,{document:{getElementById:()=>picker},DataTransfer:class{files=[];items={add:f=>this.files.push(f)}},
       ui:{importMode:action==='manual'?mode:replace?'merge':'replace'},e:{target:picker},STORAGE_KEY:'data',
       loadedLedgerText:action==='stale'?'other':null,validateLedgerFile:noop,normalizeState:x=>x,saveToStorage:save});
     vm.runInContext(registration,ctx);
     if(action==='manual')picker.files=[file];
     else await sm.launch8(file,replace?'pull':'merge');
     await vm.runInContext(handlers+'(async()=>{if(false){'+event+'}})()',ctx);
   }
   const stop=['stale','cancel','malformed'].includes(action),saved=!stop&&action!=='failed';
   assert.equal(writes,stop?0:1,action+' save count');
if(source.includes('window.SMTools872.beforeImport()')&&!stop)
 assert.equal(recoveryCopies,1,action+' pre-import callback');
   if(!stop)assert.equal(reviewed,mode);
   assert.equal(ctx.state.overtimeLogs[0].hours,saved&&replace?8:10);
   const ext=ctx.state.sm79;
   if(action==='legacy'){assert.equal(ext.finance8,undefined);continue}
   assert.equal(ext.shifts.work,saved&&replace?'incoming':'local');
   assert.equal(ext.finance8.accounts[0].amount,saved&&replace?400:300);
   assert.equal(ext.finance8.entries[0].amount,saved&&replace?90:60);
   for(const key of ['accounts','entries']){
     const ids=Array.from(ext.finance8[key],row=>row.id);
     assert.equal(ids.includes(key+'-new'),saved,action+' adds new rows');
     assert.equal(ids.includes(key+'-local'),!saved||!replace,action+' keeps existing rows');
   }
   assert.equal(ctx.localStorage.db.size,saved?1:0,action+' snapshot');
 }
});
