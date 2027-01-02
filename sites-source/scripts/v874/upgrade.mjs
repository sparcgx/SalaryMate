import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {hash} from '../standalone-874.mjs';
import {release} from './release.mjs';
import {quotes874,classicMarket874} from './adapt.mjs';
import {additionalEstimates874} from './legacy-year.mjs';
export function once(source,from,to){
  const parts=source.split(from);
  assert.equal(parts.length,2,'Unexpected v8.7.3 anchor '+from.slice(0,85));
  return parts.join(to);
}
function version(s){
  return s.replaceAll('v8.7.3','v8.7.4').replaceAll('v8.7.4-desktop.1','v8.7.4-desktop.2').replaceAll("version: '8.7.3'","version: '8.7.4'").replaceAll("= '8.7.3';","= '8.7.4';")
    .replaceAll("SalaryMateReleaseHistory.render('8.7.3')","SalaryMateReleaseHistory.render('8.7.4')")
    .replaceAll('SalaryMateReleaseHistory.render("8.7.3")','SalaryMateReleaseHistory.render("8.7.4")');
}
function history(s) {
  const old=s.match(/\[\["v8\.7\.3".+?\]\]\]/)?.[0];
  assert.ok(old,'Missing v8.7.3 history');
  const list=JSON.parse(old);
  list.forEach(row=>{row[3]=false;});
  list.unshift(['v'+release.version,release.title[0],release.date,true,release.items.map(x=>x[0])]);
  return once(version(once(s,old,'/*SM874_RELEASES*/')),'/*SM874_RELEASES*/',JSON.stringify(list));
}
function classic(src,desktop){
  const marker='{"version":"8.7.3","date":"2027-01-02"';
  const prev=src.split('\n').find(line=>line.trimStart().startsWith(marker)).trim();
  assert.ok(prev.endsWith('},'));
  const row=desktop?{...release,package:2,tag:'v8.7.4-desktop.2'}:release;
  const s=version(once(src,prev,'/*SM874_HISTORY*/'));
  const output=once(s,'/*SM874_HISTORY*/',JSON.stringify(row)+',\n  '+prev);
  // Desktop classic also has the integration embedded into startup.js.
  if(desktop)return classicMarket874(output);
  return classicMarket874(output.replace("connect-src 'self' ","connect-src 'self' https://ws.api.cnyes.com/ws/api/v1/quote/quotes/ https://open.er-api.com/v6/latest/USD "));
}
export function patchDesktop874(src){return classic(src,true)}
function patchShell(shell){
  let s=quotes874(history(shell));
  s=once(s,'function unionById(base, add) {',additionalEstimates874.toString()+'\n  function unionById(base, add) {');
  s=once(s,'out[k] = mergeList(b, a);',"out[k] = mergeList(b, k==='yearEndEstimates' && current==='v5' ? additionalEstimates874(b,a) : a);");
  const old="${link(release+'tag/v8.7.2-desktop.1','v8.7.2 桌面與 HTML')}${link(release+'tag/v8.7.2-android.1','v8.7.2 Android')}";
  s=once(s,old,old.replaceAll('8.7.2','8.7.3')+old);
  s=s.replaceAll('v8.7.1／v8.7.2','v8.7.1～v8.7.3');
  s=once(s,'薪伴 v8.7.4 · 可更新 v8.7.1～v8.7.3，保留舊版下載','薪伴 v8.7.4 封裝 2 · 可更新 v8.7.1 起的同套件，保留舊版下載');
  s=once(s,".test(h.sourceUrl||'')?h.sourceUrl:'';",".test(h.sourceUrl||'')||h.sourceUrl==='https://data.gov.tw/dataset/11371'?h.sourceUrl:'';");
  s=once(s,'先查詢公開行情服務，無法連線時嘗試 FinMind 每日收盤。臨時休市以已確認的交易日曆為準。',
    '上櫃行情優先採用櫃買日報，保留官方月報與 FinMind 備援。歷史收盤以同一來源的完整序列為準。臨時休市以已確認的交易日曆為準。</p><p>金融監督管理委員會證券期貨局／證券櫃檯買賣中心「<a href="https://data.gov.tw/dataset/11371" target="_blank" rel="noopener noreferrer">上櫃股票收盤行情</a>」（2026 年起，日期見圖表）。此開放資料依<a href="https://data.gov.tw/license" target="_blank" rel="noopener noreferrer">政府資料開放授權條款</a>（Open Government Data License）進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。');
  s=once(s,"post('history?range=120',{market,symbol},signal,18000)","post('history?range=120',{market,symbol},signal,11500)");
  s=once(s,"const j=await fetchJson(url,null,signal,12000), rows=j?.data;","const j=await fetchJson(url,null,signal,6800), rows=j?.data;");
  return s;
}
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
export function upgrade874(input){
  const ids=[];
  const html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);
    const before=JSON.parse(data);
    let patched=id==='5'?classic(before,false):history(before);
    const a=scripts(before),b=scripts(patched);
    assert.equal(a.length,b.length);
    a.forEach((old,i)=>{if(old!==b[i])patched=patched.replaceAll(hash(old),hash(b[i]));});
    return open+JSON.stringify(patched).replaceAll('</','<\\/')+'</script>';
  });
  assert.equal(ids.sort().join(''),'567');
  const shell=html.match(/<script id="smx-shell">([\s\S]+?)<\/script>/)[1];
  const next=patchShell(shell);
  new Script(next,{filename:'smx-shell.js'});
  assert.ok(!/<\/script/i.test(next));
  return once(html,shell,next).replaceAll(hash(shell),hash(next));
}
