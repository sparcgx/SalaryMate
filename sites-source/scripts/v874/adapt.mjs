import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const part=f=>readFileSync(new URL('./'+f,import.meta.url),'utf8').replace(/\r\n?/g,'\n').trimEnd();
function apply(s,edits){
  for(const [start,change,end] of edits){
    const a=s.indexOf(start),b=end?s.indexOf(end,a+start.length):a+start.length;
    assert.ok(a>=0&&b>=0&&s.lastIndexOf(start)===a,'Unexpected market anchor '+start);
    s=s.slice(0,a)+change+s.slice(b);
  }
  return s;
}
export function classicMarket874(s){
  return apply(s,[
    ['timer=setTimeout(()=>c.abort(),45000);',"timer=setTimeout(()=>c.abort(),/\\/(quotes|lookup)$/.test(path)?6400:45000);"],
    [" async function fetchQuotes(assets,path='/api/stocks/quotes'",part('classic.js')+'\n',' function marketInfo(q)'],
    ["lookup:(market,symbol,signal)=>request('/api/stocks/lookup',{market,symbol},signal)","lookup:(market,symbol,signal)=>batch874('/api/stocks/lookup',[{market,symbol:String(symbol).trim().toUpperCase()}],signal)"],
    ["if(a.market==='TW'&&['TWSE 上市收盤','TWSE 收盤'].includes(a.quoteSource)","if(a.market==='TW'&&['TWSE 上市收盤','TWSE 收盤','TPEx 上櫃收盤'].includes(a.quoteSource)"]
  ]);
}
export function quotes874(s){
  const a=s.indexOf('/* SalaryMate v7.6 行情與配息引擎'),b=s.indexOf('/* SalaryMate v7.5 智慧分析',a);
  assert.ok(a>0&&b>a);
  let area=s.slice(a,b);
  area=apply(area,[
    ["var VERSION = '7.6.1';","var VERSION = '8.7.4';"],
    ['查不到時改用 FinMind 收盤價','缺價時依序嘗試 SalaryMate 公開行情與 FinMind 收盤價'],
    ['  function parseCnyes(',part('parse.js')+'\n'+part('quotes.js')+'\n','  function finmindQuote('],
    ['  function fetchQuotes(assets, opts) {',part('clients.js')+'\n\n','  /* 把查到的報價寫進標的'],
    ['  function lookup(market, symbol, signal) {',part('lookup.js')+'\n\n','  /* ---------- 配息資料'],
    ['    version: VERSION,','    version: VERSION, recover874, acceptable874,'],
    ["+ '&start_date=' + start, 12000, signal).then(function (j) {"," + '&start_date=' + start, 3200, signal).then(function (j) {"],
    ['      if (!last) return null;',`      if(!last||!rows.every(r=>normalized874(r.stock_id||r.StockID||r.symbol)===normalized874(sym)))return null;
      if(!actualDay874(last.date)||prevRow&&last.date===prevRow.date)return null;`],
    ["+ '&response=json', 12000, signal).then(function (j) {","+ '&response=json', 2800, signal).then(function (j) {"],
    ["        var rows = j && j.stat === 'OK' && Array.isArray(j.data) ? j.data : [];",`        if(j?.stat==='OK'&&(!String(j.title||'').split(/\\s+/).includes(x.symbol)||j.date!==ym.replace(/-/g,'')))return null;
        var rows = j && j.stat === 'OK' && Array.isArray(j.data) ? j.data : [];`],
    ['          if (date && close > 0) {','          if (actualDay874(date) && date.slice(0,7)===ym.slice(0,7) && close > 0) {'],
    ['getJson(ERAPI, 10000, signal)','getJson(ERAPI, 2600, signal)'],
    ['getJson(FXCDN, 10000, signal)','getJson(FXCDN, 2600, signal)'],
    ['new Date(num(j && j.time_last_update_unix) * 1000 || Date.now()).toISOString()','new Date(num(j && j.time_last_update_unix) * 1000).toISOString()'],
    ["okDate(j && j.date) ? j.date + 'T00:00:00Z' : new Date().toISOString()","actualDay874(j?.date) ? j.date + 'T00:00:00Z' : ''"],
    ['        if (twd > 0 && v > 0) out.fx[c] =', '        if (twd > 0 && v > 0 && fxOK874({rate:twd/v,time},new Date())) out.fx[c] ='],
    ['      var cur = a.currency || q.currency;',`      const asOf=opts.now!=null?new Date(opts.now):new Date();
      if(q.market!==market||q.symbol!==cleanSymbol(a.symbol)||!acceptable874(q,asOf)||
        (a.quoteDate&&q.date<a.quoteDate)||
        (q.date===a.quoteDate&&a.quoteMode==='auto'&&(
          (a.quoteMarketAt&&(!q.time||Date.parse(q.time)<Date.parse(a.quoteMarketAt)))||
          (a.quotePriceKind==='close'&&q.kind==='live')||
          (Date.parse(result.fetchedAt)<Date.parse(a.quoteCheckedAt))))){
        res.kept.push(a.id);return;
      }
      var cur = a.currency || q.currency;`],
    ['        fx = f && f.rate > 0 ? f.rate : num(a.quoteFx);',`        if(!fxOK874(f,asOf)||actualDay874(a.quoteFxDate)&&fxDay874(f)<a.quoteFxDate)f=null;
        fx = f ? f.rate : num(a.quoteFx);`],
    ['fxDate = f ? today(new Date(f.time)) : String(a.quoteFxDate || q.date);',"fxDate = f ? fxDay874(f) : String(a.quoteFxDate || a.quoteDate || q.date);"],
    ["      a.quoteDataState = 'latest';","      a.quoteDataState = ['latest','realtime','delayed','unknown'].includes(q.dataState)?q.dataState:'latest';"],
    ["      a.quoteSource = q.source +", "      a.quoteSource = (q.fallback?'備援 · ':'') + q.source +"],
    ["    if (applied && applied.kept.length) parts.push(applied.kept.length + ' 檔保留今天手動輸入的價格');",`    var recovered=Object.values(result.quotes||{}).filter(q=>q.fallback).length;
    if(recovered)parts.push(recovered+' 檔由備援補齊');
    if (applied && applied.kept.length) parts.push(applied.kept.length + ' 檔保留原價格');`]
  ]);
  area=area.replaceAll("throw marketError('HTTP ' + r.status, 'http');","throw Object.assign(marketError('HTTP ' + r.status, 'http'),{status:r.status,retryAfter:r.headers?.get('retry-after')});");
  return s.slice(0,a)+area+s.slice(b);
}
