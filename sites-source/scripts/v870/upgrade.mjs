import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const hash=t=>"'sha256-"+createHash('sha256').update(t.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const once=(s,a,b)=>{const p=s.split(a);if(p.length!==2)throw Error('Anchor '+p.length+' '+a.slice(0,95));return p.join(b)};
const changes=[
 ['8.7.0','薪資與財務目標','Financial goals','按實領薪資與收支試算可投入額度，追蹤淨投入、定期定額及目標缺口。','Track monthly capacity, investments and savings goals against take-home pay.'],
 ['8.6.0','投資風險提醒','Portfolio alerts','檢查到價、漲跌、集中度、庫存、配息、扣款與行情時效。','Review price, exposure, data quality, dividend and plan alerts.'],
 ['8.5.0','配置與定期定額','Allocation and plans','依五種分類試算配置差距與新增資金，逐月核對多檔成交。','Compare allocations and match monthly purchases to recurring plans.'],
 ['8.4.0','券商交割與對帳','Broker reconciliation','分帳戶核對持股及台美元交割款，CSV 匯入前比較並選擇記住欄位。','Reconcile positions and settlements, preview CSV changes and save mappings.']
];
const date='2026-12-29';
function version(s){
 const a=s.match(/(\[\["v8\.3\.0".*?\]\]\])/);
 if(a)s=once(s,a[1],'@@SM87_HISTORY@@');
 const prev='  {"version":"8.3.0","date":"2026-12-29"';
 if(s.includes(prev))s=once(s,prev,'@@SM87_PREVIOUS@@');
 s=s.replaceAll('8.3.0','8.7.0');
 if(a)s=once(s,'@@SM87_HISTORY@@',JSON.stringify([...changes.map(([v,t,,n],i)=>['v'+v,t,date,!i,[n]]),...JSON.parse(a[1]).map(r=>{r[3]=false;return r})]));
 if(s.includes('@@SM87_PREVIOUS@@'))s=once(s,'@@SM87_PREVIOUS@@',changes.map(([version,t,e,n,b])=>'  '+JSON.stringify({version,date,title:[t,e],items:[[n,b]]})).join(',\n')+',\n'+prev);
 return s
}
export function apply87Backup(s){
 const key='    return { next, stats, mode, incoming83:data };';
 return once(s,key,'    root.SMHub87?.remap(data,maps,renamed,mode,token);\n'+key)
}
export function patchClassic870(s){return version(s.includes("root.SalaryMateBackup = { encrypt, decrypt, merge,")?apply87Backup(s):s)}
const adapt=(s,v)=>v===5?patchClassic870(s):version(s);
function shared(input){
 let s=version(input);
 const changeMode="historyBox.hidden=csv;find('import').hidden=!csv;d.scrollTop=0;";
 s=once(s,changeMode,changeMode+"d.querySelector('.n79-body').scrollTop=0;");
 const start='pending={...parse(edit.value),text:edit.value};mapping.hidden=false;';
 s=once(s,start,start+'pending.saved87=root.SMHub87.csvDefault(api.state(),pending);');
 const rows='         <div data-pf="rows"></div>';
 s=once(s,rows,`         <small data-pf="remembered87">\${pending.saved87?"已套用上次的欄位對照，請再次核對。":""}</small>
         \${ready?root.SMHub87.csvCompare(api,p,next,added):""}
         \${ready?'<label class="pf-ack"><input type="checkbox" data-pf="remember87" '+(pending.saved87?'checked':'')+'>記住欄位名稱與順序。取消勾選後，確認匯入時會移除這組對照。</label>':''}
`+rows);
 s=once(s,'if(JSON.stringify(portfolio(s))!==stamp)return false;s.stockPortfolio=next','if(JSON.stringify(portfolio(s))!==stamp)return false;root.SMHub87.csvSave(s,pending,find("remember87").checked);s.stockPortfolio=next');
 const bundle=['brokers.js','allocation.js','alerts.js','hub.js'].map(read).join('\n;\n');
 assert(!/<\/script\b/i.test(bundle));
 s=once(s,'  var DATA_KEY = ',bundle+'\n  var DATA_KEY = ');
 const style=s.match(/^    style\.textContent=.+;$/m)[0];
 return once(s,style,style.slice(0,-1)+'+'+JSON.stringify(['brokers.css','allocation.css','alerts.css','hub.css'].map(read).join('\n'))+';')
}
export function upgrade870(input){
 const ids=[];
 let html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);const original=JSON.parse(data);
    let s=adapt(original,+id);
    const before=scripts(original),after=scripts(s);assert.equal(before.length,after.length);
    before.forEach((x,i)=>{if(x!==after[i])s=s.replaceAll(hash(x),hash(after[i]))});
    return open+JSON.stringify(s).replaceAll('</','<\\/')+'</script>';
 });
 assert.equal(ids.sort().join(''),'567');
 const orig=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
 return once(html,orig,shared(orig))
}
