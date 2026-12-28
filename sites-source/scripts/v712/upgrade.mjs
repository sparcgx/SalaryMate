import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {scenes,palette} from './scenes.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const hash=t=>"'sha256-"+createHash('sha256').update(t.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const once=(s,a,b)=>{const p=s.split(a);if(p.length!==2)throw Error('Anchor '+p.length+' '+a.slice(0,95));return p.join(b)};
const versions=[
 ['v7.12.0','個人化工作區','2026-12-29',true,['自訂首頁區塊、釘選捷徑、隱藏金額與快捷操作。','16 款漸層各有專屬插畫與光影，可選柔和、標準或濃彩。']],
 ['v7.11.0','個股明細與交易匯入','2026-12-29',false,['依標的查詢交易、成本及股息。券商 CSV 核對預覽與重複匯入檢查。']],
 ['v7.10.0','智慧提醒','2026-12-29',false,['依公司設定發薪、出勤、休假、補休與備份提醒，可稍後處理及查看紀錄。']]
];
function version(s){
 const a=s.match(/(\[\["v7\.9\.0".*?\]\]\])/);
 if(a)s=once(s,a[1],'@@SM12_HIST@@');
 const old='  {"version":"7.9.0","date":"2026-12-28"';
 if(s.includes(old))s=once(s,old,'@@SM12_CLASSIC@@');
 s=s.replaceAll('7.9.0','7.12.0').replaceAll('v7.7 薪資帳本','v7.12.0 薪資帳本').replaceAll("最新 v7.7'","最新 v7.12.0'").replaceAll('SalaryMate v7.7：個人薪資單','SalaryMate v7.12.0：個人薪資單');
 if(a)s=once(s,'@@SM12_HIST@@',JSON.stringify([...versions,...JSON.parse(a[1]).map(r=>{r[3]=false;return r})]));
 if(s.includes('@@SM12_CLASSIC@@'))s=once(s,'@@SM12_CLASSIC@@',versions.map((r,i)=>'  '+JSON.stringify({version:r[0].slice(1),date:r[2],title:[r[1],['Personal workspace','Asset details','Smart reminders'][i]],items:r[4].map(x=>[x,x])})+',').join('\n')+'\n'+old);
 return s
}
function adapters(s,v){
 const a='window.SM79.connect({';
 s=once(s,a,a+'today12:todayIso,'+(v===5?'annual12:(c,date)=>annualLeaveSummary(c,date),entries12:l=>leaveDateEntries(l),setMonth12:m=>{v5.month=m},':"annual12:c=>calcAnnualLeaveQuota(c),entries12:(l,c)=>getLeaveDailyEntries(l,c),setMonth12:m=>{ui.calMonth=m;ui.calSelectedDate=ui.selectedYear+'-'+String(m).padStart(2,'0')+'-01'},"));
 if(v===5){
   const b="closeDialog(); toast(encrypted ? '加密備份已匯出' : '完整 JSON 備份已匯出');";
   return once(s,b,'window.SMRemind12?.markExport(); '+b)
 }
 s=once(s,'tenureMonths: diffMonths','tenureMonths: diffMonths,end:until');
 const b=s.match(/downloadFile\(JSON\.stringify\(window\.SalaryMateShell.*SalaryMate_Backup_.*?;/)[0];
 return once(s,b,b+' window.SMRemind12?.markExport();')
}
export function patchClassic712(input){return version(adapters(input,5))}
export function upgrade712(input){
 const ids=[];
 let html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);
    const original=JSON.parse(data);
    let s=id==='5'?patchClassic712(original):version(adapters(original,+id));
    const before=scripts(original),after=scripts(s);assert.equal(before.length,after.length);
    before.forEach((x,i)=>{if(x!==after[i])s=s.replaceAll(hash(x),hash(after[i]))});
    return open+JSON.stringify(s).replaceAll('</','<\\/')+'</script>';
 });
 assert.equal(ids.sort().join(''),'567');
 const orig=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
 let shell=version(orig);
 const bundle=['reminders.js','portfolio.js','workspace.js'].map(read).join('\n;\n');
 assert(!/<\/script\b/i.test(bundle));
 shell=once(shell,'  var DATA_KEY = ',bundle+'\n  var DATA_KEY = ');
 const old=shell.match(/var THEMES = (\[.*\]);/)[1],list=JSON.parse(old);
 assert.deepEqual(list.map(t=>t[0]),Object.keys(scenes));
 const p=list.map(t=>palette(t[0]));
 shell=once(shell,old,JSON.stringify(list.map(([id,name],i)=>[id,name,p[i].title,p[i].paint])));
 shell=once(shell,'<div class="sv-palette"><div class="sv-grid"',`<div class="sv-palette">'+window.SMStudio12.controls(en)+'<div class="sv-grid"`);
 const style=shell.match(/^    style\.textContent=.+;$/m)[0];
 const from=style.indexOf('html[data-palette=\\"horizon\\"],html[data-v5-palette=');
 const end=style.indexOf('@media screen {',from);
 assert(from>0&&end>from);
 const fresh=style.slice(0,from)+JSON.stringify(p.map(x=>x.css).join('\n')+'\n').slice(1,-1)+style.slice(end,-1)+'+'+JSON.stringify(read('style.css'))+';';
 shell=once(shell,style,fresh);
 html=once(html,orig,shell);
 return html
}
