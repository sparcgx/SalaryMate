import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {hash} from '../standalone-873.mjs';
import {classic873,modern873,signals873} from './signals.mjs';
import {mergeQuotes873} from './quote-guard.mjs';
export function once(source,from,to){
  const parts=source.split(from);
  assert.equal(parts.length,2,'Unexpected v8.7.2 anchor '+from.slice(0,85));
  return parts.join(to);
}
const release={
  version:'8.7.3',date:'2027-01-02',
  title:['智慧分析與持股風險','Price analysis and portfolio risk'],
  items:[
    ['三套介面共用交易日核對、均線與 RSI。缺價、資料過期或大幅跳動時暫停方向判讀。','All three interfaces check trading days, moving averages and RSI. Missing, stale or discontinuous data pauses trend readings.'],
    ['收盤價和回落圖可逐日查價，支援 20、60、120 日與兩檔指標比較。','Explore daily closes and drawdowns over 20, 60 or 120 sessions and compare two symbols.'],
    ['依既有集中度門檻檢查跨帳戶部位，試算下跌情境。可自選離線保存近期收盤價。','Check exposure across accounts, model price declines and optionally keep public closing prices offline.']
  ]
};
function version(s){
  return s.replaceAll('v8.7.2','v8.7.3').replaceAll("= '8.7.2';","= '8.7.3';")
    .replaceAll("SalaryMateReleaseHistory.render('8.7.2')","SalaryMateReleaseHistory.render('8.7.3')")
    .replaceAll('SalaryMateReleaseHistory.render("8.7.2")','SalaryMateReleaseHistory.render("8.7.3")');
}
function history(s) {
  const old=s.match(/\[\["v8\.7\.2".+?\]\]\]/)?.[0];
  assert.ok(old,'Missing v8.7.2 history');
  const list=JSON.parse(old);
  list.forEach(row=>{row[3]=false;});
  list.unshift(['v'+release.version,release.title[0],release.date,true,release.items.map(x=>x[0])]);
  return once(version(once(s,old,'/*SM873_RELEASES*/')),'/*SM873_RELEASES*/',JSON.stringify(list));
}
function classic(src,desktop){
  const marker='{"version":"8.7.2","date":"2027-01-01"';
  const prev=src.split('\n').find(line=>line.trimStart().startsWith(marker)).trim();
  assert.ok(prev.endsWith('},'));
  const row=desktop?{...release,package:1,tag:'v8.7.3-desktop.1'}:release;
  const s=version(once(src,prev,'/*SM873_HISTORY*/'));
  return classic873(once(s,'/*SM873_HISTORY*/',JSON.stringify(row)+',\n  '+prev));
}
export function patchDesktop873(src){return classic(src,true)}
function preserveDaily(s){
  // The background snapshot invokes the public capture API synchronously.
  // Preserve the guarded write, revision check, quota handling and undo path.
  // A normalized legacy view should not become a replacement for the raw book.
  s=once(s,'var baseRaw, problemAt = 0, guardNote = null;',mergeQuotes873.toString().replace(/\r\n?/g,'\n')+'\n  var quotes873=null,daily873=false,theme873=false;\n  var baseRaw, problemAt = 0, guardNote = null;');
  s=once(s,'window.SalaryMateShell = Object.freeze({',`var perf873=window.SMPerf83;
  if(perf873?.capture)window.SMPerf83=Object.freeze({...perf873,capture(api){
    if(daily873||quotes873)return false;
    daily873=true;
    try{return perf873.capture(api)}finally{daily873=false}
  }});
  window.SalaryMateShell = Object.freeze({
    saveQuotes873: function(before,after,save){
      if (quotes873 || daily873 || theme873) return false;
      quotes873={before,after};
      try { return save(); } finally { quotes873=null; }
    },
    saveTheme873: function(save){
      if (theme873 || daily873 || quotes873) return false;
      theme873=true;
      try { return save(); } finally { theme873=false; }
    },`);
  s=once(s,'        rememberLook(next);','        if (!daily873 && !quotes873) rememberLook(next);');
  const guard='      try { rawSet.call(this, key, out); }\n      catch (err) {';
  return once(s,guard,`      if (quotes873) {
        if (!mergedObj || ci || clearing) throw Error('Unexpected quote save');
        mergedObj=mergeQuotes873(parse(rawGet.call(this,key)),quotes873.before,quotes873.after);
        out=JSON.stringify(mergedObj);
      }
      if (theme873 && rawPrev != null) {
        const raw = parse(rawGet.call(this, key));
        const prop = current==='v5'?'interfaceStyle':'palette';
        const value = mergedObj?.uiPreferences?.[prop];
        if (!isObj(raw) || (raw.uiPreferences != null && !isObj(raw.uiPreferences)) ||
            typeof value !== 'string' || ci || clearing) throw Error('Unexpected appearance update');
        raw.uiPreferences ??= {};
        raw.uiPreferences[prop] = value;
        mergedObj = raw;
        out = JSON.stringify(raw);
      }
      if (daily873) {
        const raw = parse(rawGet.call(this, key));
        const history = mergedObj?.sm79?.invest83?.history;
        if (!isObj(raw) || !Array.isArray(history) || ci || clearing ||
            (raw.sm79 != null && !isObj(raw.sm79)) ||
            (raw.sm79?.invest83 != null && !isObj(raw.sm79.invest83)))
          throw Error('Unexpected automatic portfolio update');
        raw.sm79 ??= {};
        raw.sm79.invest83 ??= {};
        raw.sm79.invest83.history = history;
        mergedObj = raw;
        out = JSON.stringify(raw);
      }
${guard}`);
}
function patchShell(shell){
  let s=preserveDaily(signals873(history(shell)));
  s=once(s,'薪伴可直接更新 v8.7.1。','薪伴可直接更新 v8.7.1／v8.7.2。');
  s=once(s,'薪伴 v8.7.3 · 可更新 v8.7.1，保留舊版下載','薪伴 v8.7.3 · 可更新 v8.7.1／v8.7.2，保留舊版下載');
  const old="${link(release+'tag/v8.7.1-desktop.2','v8.7.1 桌面與 HTML')}${link(release+'tag/v8.7.1-android.2','v8.7.1 Android')}";
  return once(s,old,old.replaceAll('8.7.1','8.7.2').replaceAll('.2-desktop.2','.2-desktop.1').replaceAll('.2-android.2','.2-android.1')+old);
}
const scripts=s=>[...s.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
export function upgrade873(input){
  const ids=[];
  const html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);
    const before=JSON.parse(data);
    let patched=id==='5'?classic(before,false):modern873(history(before),Number(id));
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
