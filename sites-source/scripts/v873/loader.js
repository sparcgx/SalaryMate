// Only public instrument identifiers cross the network. No trade, account or holding fields.
const keyOf = a => a.market + ':' + String(a.symbol || '').toUpperCase().trim();
const memo = new Map(), inFlight = new Map();
const LOCAL873 = 'salarymate_public_closes_873', MAX_LOCAL873 = 8, LIFETIME873 = 30*DAY873;
const validSymbol873 = (market,sym)=>market==='TW'?/^[0-9A-Z]{2,12}$/.test(sym):/^[A-Z][A-Z0-9.-]{0,14}$/.test(sym);
function identity873(a){
  const symbol=String(a?.symbol||'').trim().toUpperCase();
  if(!supported(a)||!validSymbol873(a.market,symbol))throw Error('請選擇有效的台股、美股或 ETF 代號。');
  return {market:a.market,symbol,currency:a.currency};
}
const cancelled873 = () => Object.assign(Error('已取消查詢'),{name:'AbortError'});
function check873(signal){ if(signal?.aborted)throw cancelled873(); }
function invalid873(){
  return Object.assign(Error('來源與代號或報價格式不符，請核對資料。'),{integrity:true});
}
async function serviceHistory(a, signal) {
  a=identity873(a);
  const {market,symbol,currency}=a;
  const d=await post('history?range=120',{market,symbol},signal,18000), h=d?.history;
  if (!h||!Array.isArray(h.bars)||!h.bars.length||h.bars.length>600||!Array.isArray(d.errors)||
    h.market!==market||h.symbol!==symbol||h.currency!==currency||h.adjustment!=='unadjusted')throw invalid873();
  return {...h,partial:!!(d.errors.length||h.partial), via:'service'};
}
async function finmindHistory(a,signal,now){
  a=identity873(a);
  const {symbol,market,currency}=a, tw=market==='TW';
  const url=FINMIND+(tw?'dataset=TaiwanStockPrice&data_id=':'dataset=USStockPrice&data_id=')+
    encodeURIComponent(symbol)+'&start_date='+isoDay(now-295*DAY873);
  const j=await fetchJson(url,null,signal,12000), rows=j?.data;
  if (!Array.isArray(rows)||!rows.length||rows.length>600)throw Error('歷史收盤價暫時無法取得，請稍後再試。');
  const ex=exDividendDays(a);
  const bars=rows.map(r=>{
    const code=String(r?.stock_id||r?.StockID||r?.symbol||'').trim().toUpperCase();
    if(code!==symbol)throw invalid873();
    const raw=tw?r.close:r.Close??r.close;
    const close=typeof raw==='number'?raw:typeof raw==='string'&&/^\d+(\.\d+)?$/.test(raw)?Number(raw):null;
    return {date:r.date,close,corporateAction:false,nonComparable:tw&&ex.has(r.date)};
  });
  return {market,symbol,currency,bars,partial:false,adjustment:'unadjusted',
    source:tw?'FinMind 台股日收盤':'FinMind 美股日收盤',sourceUrl:'',via:'finmind', fetchedAt:new Date(now).toISOString()};
}
let disk873=null, diskError873=false;
function diskEntries873(){
  if(disk873!==null)return disk873;
  try{
    const obj=JSON.parse(root.localStorage.getItem(LOCAL873)||'null');
    if(obj?.on===true&&Array.isArray(obj.entries)){
      const now=Date.now();
      const entries=obj.entries.filter(v=>v&&Number.isFinite(v.loaded)&&now>=v.loaded&&now-v.loaded<LIFETIME873&&
        Array.isArray(v.bars)&&v.bars.length>0&&v.bars.length<=180&&['TW','US'].includes(v.market)&&
        typeof v.symbol==='string'&&validSymbol873(v.market,v.symbol)).slice(0,MAX_LOCAL873);
      disk873=entries;
      if(entries.length!==obj.entries.length)writeDisk873(entries);
      return disk873;
    }
  }catch{}
  return (disk873=false);
}
function writeDisk873(entries){
  try{
    if(entries===false)root.localStorage.removeItem(LOCAL873);
    else root.localStorage.setItem(LOCAL873,JSON.stringify({on:true,entries}));
    disk873=entries;diskError873=false;return true;
  }catch{diskError873=true;return false;}
}
function optIn(){return diskEntries873()!==false;}
function persist873(){
  if(!optIn())return true;
  const now=Date.now(), list=new Map(disk873.filter(v=>now-v.loaded<LIFETIME873).map(v=>[keyOf(v),v]));
  for(const entry of memo.values()){
    const {data:h,loaded}=entry;
    const clean=entry.result?.bars;
    if(entry.disk||now-loaded>=LIFETIME873||!entry.result?.cacheable)continue;
    list.set(keyOf(h),{market:h.market,symbol:h.symbol,loaded,source:String(h.source||'').slice(0,60),
      bars:clean.map(b=>({date:b.date,close:b.close,corporateAction:!!b.corporateAction,nonComparable:!!b.nonComparable}))});
  }
  return writeDisk873([...list.values()].sort((a,b)=>b.loaded-a.loaded).slice(0,MAX_LOCAL873));
}
function setOptIn(on){
  if(!on){
    if(!writeDisk873(false))return false;
    for(const [k,v] of memo)if(v.disk)memo.delete(k);
    return true;
  }
  if(!optIn()&&!writeDisk873([]))return false;
  return persist873();
}
root.addEventListener?.('storage',event=>{
  if(event.key!==LOCAL873&&event.key!==null)return;
  disk873=null;
  for(const [k,v] of memo)if(v.disk)memo.delete(k);
  root.SMSignals873?.storageChanged?.();
});
function remember873(key,entry){
  memo.delete(key);
  if (memo.size>=24)memo.delete(memo.keys().next().value);
  memo.set(key,entry);
}
function entry873(a) {
  const key=keyOf(a);
  let entry=memo.get(key);
  if(entry?.disk&&Date.now()-entry.loaded>=LIFETIME873){memo.delete(key);entry=null;}
  if(!entry&&optIn()){
    const v=disk873.find(v=>keyOf(v)===key&&Date.now()-v.loaded<LIFETIME873);
    if(v){
      entry={loaded:v.loaded,disk:true,data:{...identity873(a),bars:v.bars,source:String(v.source||'已儲存收盤價'),
        sourceUrl:'',adjustment:'unadjusted',via:'local',fetchedAt:new Date(v.loaded).toISOString()}};
    }
  }
  if(entry)remember873(key,entry);
  return entry;
}
const calendar873 = {version:-1};
function table873(){
  if(calendar873.version!==cacheVersion){
    calendar873.data=analysisCalendars();
    calendar873.version=cacheVersion;
  }
  return calendar873.data;
}
// All supported exchange sessions close on a civil minute boundary.
// Cache at most two results, invalidated immediately by a calendar change.
const latest873=new Map();
function latestClose873(market,now){
  const minute=Math.floor(now/60000), old=latest873.get(market);
  if(old&&old.version===cacheVersion&&old.minute===minute)return old.date;
  const date=expectedClose(market,now,table873());
  latest873.set(market,{minute,version:cacheVersion,date});
  return date;
}
function snapshot873(entry,now){
  const calendars=table873(), h=entry.data, expected=latestClose873(h.market,now);
  if(!entry.result||entry.version!==cacheVersion||entry.result.expectedDate!==expected){
    entry.result=analyze(h,{now,calendars});
    entry.version=cacheVersion;
  }
  const age=Date.now()-entry.loaded;
  return {history:h,result:entry.result,loaded:entry.loaded,disk:!!entry.disk,
    fresh:!entry.disk&&!entry.failed&&age>=0&&age<FRESH&&expected===entry.expected};
}
function cached(a,opts={}) {
  if (!supported(a))return null;
  const entry=entry873(a);
  return entry?snapshot873(entry,opts.now??Date.now()):null;
}
function join873(job,signal){
  check873(signal);
  job.users++;
  return new Promise((resolve,reject)=>{
    let done=false;
    const finish=(cb,value)=>{
      if(done)return;
      done=true;
      signal?.removeEventListener('abort',abort);
      job.users--;
      if(job.users===0&&!job.settled)job.ctl.abort();
      cb(value);
    };
    const abort=()=>finish(reject,cancelled873());
    signal?.addEventListener('abort',abort,{once:true});
    job.promise.then(v=>finish(resolve,v),e=>finish(reject,e));
  });
}
async function download873(a,job,now){
  const signal=job.ctl.signal, key=keyOf(a);
  if(!latestClose873(a.market,now)){
    await Promise.all([refreshCalendars(signal),a.market==='TW'?refreshSchedules(signal):null].map(p=>Promise.resolve(p).catch(()=>null)));
  }
  check873(signal);
  let h;
  try { h=await serviceHistory(a,signal); }
  catch(e){
    check873(signal);
    if(e.integrity)throw e;
    try{h=await finmindHistory(a,signal,now);}
    catch(err){check873(signal);if(err.integrity)throw err;throw Error('暫時查不到歷史收盤價，請確認代號或稍後再試。');}
  }
  check873(signal);
  if(inFlight.get(key)!==job)throw cancelled873();
  const entry={data:h,loaded:Date.now(),expected:latestClose873(a.market,now)};
  const view=snapshot873(entry,now);
  if(!view.result.bars.length)throw invalid873();
  remember873(key,entry);
  persist873();
  return view;
}
async function load(a,opts={}) {
  a=identity873(a);
  const now=opts.now??Date.now(), key=keyOf(a);
  check873(opts.signal);
  const hit=cached(a,{now});
  if(!opts.force&&hit?.fresh)return hit;
  if(offline())throw Error('目前離線，無法下載新收盤價。');
  let job=inFlight.get(key);
  if(job&&!job.ctl.signal.aborted&&(!opts.force||job.force))return join873(job,opts.signal);
  job?.ctl.abort();
  job={users:0,ctl:new AbortController(),settled:false,force:!!opts.force};
  inFlight.set(key,job);
  job.promise=download873(a,job,now).catch(e=>{
    if(inFlight.get(key)===job&&!job.ctl.signal.aborted&&memo.has(key))memo.get(key).failed=true;
    throw e;
  }).finally(()=>{
    job.settled=true;
    if(inFlight.get(key)===job)inFlight.delete(key);
  });
  return join873(job,opts.signal);
}
function clearSignals(){
  for(const job of inFlight.values())job.ctl.abort();
  inFlight.clear();memo.clear();
  return setOptIn(false);
}
function clearData(){
  root.SMSignals873?.reset?.();
  clearSignals();fetchedCalendars=null;calMemo.clear();cacheVersion++;
  try{root.localStorage.removeItem(CACHE_KEY);}catch{}
}
const METHOD = [
  '這是本機規則分析，沒有勝率預測或自動下單。以交易所當地收盤為準，台股採臺北時間，美股採紐約時間並計入夏令時間及提早收盤。只使用未還原收盤價，未計股息、交易費用或匯兌。',
  '20 日與 60 日線為最近 20、60 筆收盤的平均。N 日漲跌以最新收盤相對 N 個交易日前計算，需 N＋1 筆。RSI 用開頭 14 段漲跌均值，再依 Wilder 法逐日平滑。全平以 50 表示。',
  '20 日波動使用 20 段對數報酬的樣本標準差，乘 √252 換算成年率。波動愈高表示變動幅度愈大，無法得知方向。60 日最大回落取近 60 筆內高點到後續低點的最大跌幅，目前回落相對同期間最高收盤。',
  '減碼風險評估需收盤低於 20 日線、20 日線低於 60 日線且 RSI 低於 45。其餘情況先看 RSI 是否達 70 或不高於 30。分批買入觀察需收盤高於 20 日線、20 日線高於 60 日線且比 5 日前上升、RSI 介於 45 至 65、正乖離低於 5% 且年化波動低於 60%。相同均線條件下其餘列為續抱觀察。',
  '規則門檻只供對照，未做獲利回測。近 60 筆有缺價、分割等事件或單日跳動達 20%，或資料不足、過期時，暫停方向判讀。圖表於斷點重新計算，除權息等事件仍可能未完整標記。',
  '查詢僅傳送市場和代號。持股與情境試算只在本機運算，不更動交易或薪資紀錄。'
];
