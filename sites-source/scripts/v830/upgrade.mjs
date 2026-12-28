import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const hash=t=>"'sha256-"+createHash('sha256').update(t.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const once=(s,a,b)=>{const p=s.split(a);if(p.length!==2)throw Error('Anchor '+p.length+' '+a.slice(0,95));return p.join(b)};
import {patchNative} from './native.mjs';
const changes=[
 ['8.3.0','投資績效','Performance','按日保留持股快照，檢視資產走勢、XIRR、時間加權報酬與最大回撤。','Daily snapshots, XIRR, time-weighted return and drawdown.'],
 ['8.2.0','股息中心','Dividends','核對預估與實收配息，追蹤年度目標、入帳日與再投入。','Reconcile payments, targets and reinvestments.'],
 ['8.1.0','投資工作區','Portfolio','新增投資總覽、持股卡片、交易搜尋與個股走勢。','Overview, holding cards, trade search and closing prices.'],
 ['8.0.1','交易與估值','Transactions','保留成交時間、分列費稅，校正持股估值與累計含息報酬。','Preserve trade time, split fees and taxes, and align valuations.']
];
const date='2026-12-29';
function version(s){
 const a=s.match(/(\[\["v8\.0\.0".*?\]\]\])/);
 if(a)s=once(s,a[1],'@@SM83_HISTORY@@');
 const prev='  {"version":"8.0.0","date":"2026-12-29"';
 if(s.includes(prev))s=once(s,prev,'@@SM83_PREVIOUS@@');
 s=s.replaceAll('8.0.0','8.3.0');
 if(a)s=once(s,'@@SM83_HISTORY@@',JSON.stringify([...changes.map(([v,t,,n],i)=>['v'+v,t,date,!i,[n]]),...JSON.parse(a[1]).map(r=>{r[3]=false;return r})]));
 if(s.includes('@@SM83_PREVIOUS@@'))s=once(s,'@@SM83_PREVIOUS@@',changes.map(([version,t,e,n,b])=>'  '+JSON.stringify({version,date,title:[t,e],items:[[n,b]]})).join(',\n')+',\n'+prev);
 return s
}
function adapt(input,v){
 let s=patchNative(input,v);
 if(v===5){
   if(s.includes('root.SalaryMateBackup = { encrypt, decrypt, merge,'))s=apply83Backup(s);
   s=once(s,"window.SM8Sync?.mix(state,imported,planned.next,mode);","window.SM8Sync?.mix(state,planned.incoming83||imported,planned.next,mode);");
 }
 const c='window.SM79.connect({today12:todayIso,';
 s=once(s,c,c+(v===5?
 'trade83:(id,k,edit)=>{const b=document.createElement("button");b.dataset.stock=edit?"transaction":k;b.dataset.id=edit||id;stocksUI.click(b)},':
 'part83:()=>ui.portfolioSubTab,trade83:(id,type,edit)=>openStockTxModal(id,edit||"",edit?null:{type,fee:0,tax:0,...(type==="dividend"?{price:0,quantity:0}:{})}),'));
 if(v===6)s=once(s,'<strong style="margin-left:6px">${esc(h.asset.symbol)}','<strong data-ranking83 style="margin-left:6px">${esc(h.asset.symbol)}');
 return version(s)
}
export function patchClassic830(s){return adapt(s,5)}
function shared(input){
 let s=version(input);
 s=once(s,"href: RELEASE_BASE + 'tag/v8.3.0-desktop.1', label: '查看 Mac 版本'","href: DESKTOP_BASE + 'mac_arm64.dmg', label: '下載 .dmg'");
 s=once(s,'Apple Silicon · 安裝包與內容更新進度','Apple Silicon · M 系列安裝版');
 s=once(s,'function history(p,assetId,year,allAccounts){','function history(p,assetId,year,allAccounts,asOf){');
 s=once(s,"const end=year+'-12-31',start=year+'-01-01',ids=","const end=[year+'-12-31',asOf||year+'-12-31'].sort()[0],start=year+'-01-01',ids=");
 s=once(s,'=history(p,assetId,year,all);','=history(p,assetId,year,all,api.today12());');
 s=once(s,"     find('symbol').onchange=ev=>","     root.SMInvest83?.enrich(api,d,historyBox,anchor,all,year);\n     find('symbol').onchange=ev=>");
 s=once(s,'費稅 ${fmt((+t.fee||0)+(+t.tax||0),6)} · 匯率','手續費 ${fmt(+t.fee||0,6)} · 稅 ${fmt(+t.tax||0,6)} · 匯率');
 const bundle=['div.js','perf.js','invest.js'].map(read).join('\n;\n');
 assert(!/<\/script\b/i.test(bundle));
 s=once(s,'  var DATA_KEY = ',bundle+'\n  var DATA_KEY = ');
 const style=s.match(/^    style\.textContent=.+;$/m)[0];
 return once(s,style,style.slice(0,-1)+'+'+JSON.stringify(['div.css','perf.css','invest.css'].map(read).join('\n'))+';')
}
export function upgrade830(input){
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

export function apply83Backup(s){
 const key='    return { next, stats, mode };\n  }\n  root.SalaryMateBackup';
 return once(s,key,`    const companion=data.sm79?.invest83?.dividends;
    if(companion){
      for(const k of ['plans','links']){
        if(!Array.isArray(companion[k]))continue;
        for(const row of companion[k]){
          if(!row||typeof row!=='object')continue;
          if(maps.assets.has(row.assetId))row.assetId=maps.assets.get(row.assetId);
          for(const field of ['txId','buyId'])if(maps.transactions.has(row[field]))row[field]=maps.transactions.get(row[field])
        }
      }
    }
    return { next, stats, mode, incoming83:data };
  }
  root.SalaryMateBackup`)
}
