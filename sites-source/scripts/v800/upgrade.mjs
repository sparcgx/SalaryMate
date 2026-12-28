import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const hash=t=>"'sha256-"+createHash('sha256').update(t.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const once=(s,a,b)=>{const p=s.split(a);if(p.length!==2)throw Error('Anchor '+p.length+' '+a.slice(0,95));return p.join(b)};
const notes=['在首頁管理資產與負債，依入帳日檢視每月和年度現金流。','可在裝置上辨識薪資單圖片或文字，核對後再入帳。','使用配對碼手動同步加密帳本，支援比對、合併和還原。'];
function version(s){
 const a=s.match(/(\[\["v7\.12\.0".*?\]\]\])/);
 if(a)s=once(s,a[1],'@@SM8_HISTORY@@');
 const prev='  {"version":"7.12.0","date":"2026-12-29"';
 if(s.includes(prev))s=once(s,prev,'@@SM8_PREVIOUS@@');
 s=s.replaceAll('7.12.0','8.0.0')
 .replaceAll('資料只存在這台裝置的瀏覽器裡。','預設儲存在本機，可自行配對並手動同步加密帳本。')
 .replaceAll('資料只存在這台裝置的瀏覽器。','預設在本機儲存，跨裝置同步需自行啟用。')
 .replaceAll('資料只存在這台裝置','帳本預設儲存在本機')
 .replaceAll('網站伺服器不接收備份內容','使用跨裝置同步時會傳送加密帳本')
 .replaceAll("建議先匯出 JSON 備份。', () => {\n      const ok = commitStateMutation(() => { state = emptyState();","個人資產、負債、收支與本機配對也會清除，雲端帳本仍保留。建議先另存配對碼並匯出 JSON 備份。', () => {\n      const ok = commitStateMutation(() => { state = emptyState();")
 .replaceAll('確定要清空目前瀏覽器內儲存的所有薪資、出勤與股票資料嗎？建議先匯出 JSON 備份。','確定清空本機薪資、出勤、股票、個人資產、負債、收支及配對嗎？雲端帳本仍保留。建議先另存配對碼並匯出 JSON 備份。');
 if(a)s=once(s,'@@SM8_HISTORY@@',JSON.stringify([['v8.0.0','個人財務整合','2026-12-29',true,notes],...JSON.parse(a[1]).map(r=>{r[3]=false;return r})]));
 if(s.includes('@@SM8_PREVIOUS@@'))s=once(s,'@@SM8_PREVIOUS@@','  '+JSON.stringify({version:'8.0.0',date:'2026-12-29',title:['個人財務整合','Personal finance'],items:notes.map((x,i)=>[x,['Assets, debts and cash flow','On-device payslip recognition','Encrypted manual sync'][i]])})+',\n'+prev);
 return s
}
export function patchClassic800(input){
 let s=version(input);
 const reset="commitStateMutation(() => { state = emptyState(); restoreUiPreferences(); }, '清除失敗。原本資料保持不變。', 'clear-all-data')";
 s=once(s,reset,"window.SalaryMateShell.withClear8(()=>"+reset+")");
 const plan='planned = backupService.merge(state, imported, mode, token);';
 s=once(s,plan,plan+'\n          window.SM8Sync?.mix(state,imported,planned.next,mode);');
 s=once(s,'window.SMMerge?.register(async file=>{',"window.SMMerge?.register(async (file,choice8)=>{");
 s=once(s,`const radio=form.querySelector('input[name="mode"][value="restore"]');`,`const radio=form.querySelector('input[name="mode"][value="'+(choice8==='merge'?'overwrite':'restore')+'"]');`);
 s=once(s,"radio.closest('details').open=true;","if(radio.closest('details'))radio.closest('details').open=true;");
 return s
}
function modern(input){
 let s=version(input);
 s=once(s,'if(!saveToStorage()){state=beforeClear;', 'if(!window.SalaryMateShell.withClear8(()=>saveToStorage())){state=beforeClear;');
 s=once(s,"let snapshotInput79;","let snapshotInput79, snapshotMode8;");
 s=once(s,"window.SMMerge?.register(file=>{","window.SMMerge?.register((file,choice8)=>{snapshotMode8=choice8;");
 s=once(s,"const importChoice=fromSnapshot?'replace':ui.importMode;","const importChoice=fromSnapshot?(snapshotMode8==='merge'?'merge':'replace'):ui.importMode;");
 const r='const review=await window.SMMerge.review(state,candidate,importChoice);';
 s=once(s,r,'window.SM8Sync?.mix(state,incoming,candidate,importChoice);\n            '+r);
 return s
}
function shared(input){
 let s=version(input);
 s=once(s,"transactions:'交易'};","transactions:'交易',accounts:'資產負債',entries:'現金流'};");
 s=once(s,"const rows=(s,k)=>(k==='assets'||k==='transactions'?s.stockPortfolio:s)?.[k]||[];","const rows=(s,k)=>(k==='accounts'||k==='entries'?s.sm79?.finance8:k==='assets'||k==='transactions'?s.stockPortfolio:s)?.[k]||[];");
 s=once(s,'register:fn=>{rerun=fn;},checkpoint,','register:fn=>{rerun=fn;},launch8:(file,mode)=>{if(!rerun)throw Error("import");return rerun(file,mode)},checkpoint,');
 // Removing the last employer is not an instruction to erase personal finances.
 s=once(s,s.match(/  function isClearing\(next, prev\) \{[^}]+\}/)[0],'  var clearing8 = false;');
 s=once(s,'clearing = isClearing(next, prev);','clearing = clearing8 && !ci;');
 s=once(s,'if (!isClearing(next, prev)) familyMerge(next, prev);','familyMerge(next, prev);');
 // Legacy investment rows may carry a type without a name. The classic importer
 // requires a non-empty label, so supply one on export without changing the row ID.
 s=once(s,'exported.sm79=next.sm79||{};',`exported.sm79=next.sm79||{};
    arr(exported.investmentRecords).forEach(function(row){
      if(isObj(row)&&!String(row.name||'').trim()&&row.id){
        row.name=row.type==='interest'?'利息':row.type==='dividend'?'股息／配息':'投資收入（未命名）';
      }
    });`);
 s=once(s,'    completeExport: completeExport,','    withClear8:function(save){clearing8=true;try{var ok=save();if(ok)window.SM8Sync.forget();return ok}finally{clearing8=false}},\n    completeExport: completeExport,');
 const clear="if (clearing) { sremove(SNAP_KEY); if (market()) market().clearData(); }";
 s=once(s,clear,'');
 s=once(s,'lastStored = out; lastSeen = text;',clear+'\n      lastStored = out; lastSeen = text;');
 s=once(s,'    completeExport: completeExport,','    completeExport: completeExport,\n    fresh8:function(){return !!store && (baseRaw===undefined||sameData(sget(DATA_KEY),baseRaw));},');
 // Route reminders to their actual month when it differs from the visible calendar.
 s=once(s,'function go(route,month){',"function go(route,month){if(month&&typeof month==='object')month=month.month;");
 const bundle=['finance.js','ocr.js','sync.js','hub.js'].map(read).join('\n;\n');
 assert(!/<\/script\b/i.test(bundle));
 s=once(s,'  var DATA_KEY = ',bundle+'\n  var DATA_KEY = ');
 const style=s.match(/^    style\.textContent=.+;$/m)[0];
 return once(s,style,style.slice(0,-1)+'+'+JSON.stringify(read('hub.css'))+';')
}
export function upgrade800(input){
 const ids=[];
 let html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);const original=JSON.parse(data);
    let s=id==='5'?patchClassic800(original):modern(original);
    const before=scripts(original),after=scripts(s);assert.equal(before.length,after.length);
    before.forEach((x,i)=>{if(x!==after[i])s=s.replaceAll(hash(x),hash(after[i]))});
    return open+JSON.stringify(s).replaceAll('</','<\\/')+'</script>';
 });
 assert.equal(ids.sort().join(''),'567');
 const orig=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
 return once(html,orig,shared(orig))
}
