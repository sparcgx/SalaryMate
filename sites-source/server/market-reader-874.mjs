// A small process-local cache for fixed *public* feeds only. The key comes from
// server-constructed provider requests, never a raw client body, account or IP.
export function assetHints874(){
  const seen=new Map();
  return {
    order(symbol){return seen.get(symbol)==='etf'?['etf','stocks']:['stocks','etf']},
    remember(symbol,kind){
      if(!seen.has(symbol)&&seen.size>=256)seen.delete(seen.keys().next().value);
      seen.set(symbol,kind);
    }
  };
}
export async function marketPool874(items,limit,perform){
  let next=0;
  const take=async()=>{while(next<items.length){const i=next++;await perform(items[i],i)}};
  await Promise.all(Array.from({length:Math.min(items.length,limit)},take));
}
export function marketReader874(fetcher,clock,sessionKey){
  const pending=new Map(),cache=new Map(),busy=new Map();
  const issue=(status,ms=0)=>Object.assign(Error('資料來源暫時無法使用'),{providerStatus:status,backoff:ms});
  const cancel=x=>{try{x?.cancel()?.catch(()=>{})}catch{}};
  const fast=/\/info\?assetclass=|getStockInfo\.jsp|tpex_mainboard|stk_wn1430_result|t187ap|api\.frankfurter|ajaxEtfInfoChart/;
  const history=/\/historical\?|\/STOCK_DAY\?|\/tradingStock\?/;
  function classify(url){
    if(/nasdaq\.com\/api\/quote\//.test(url))return 'US';
    if(/STOCK_DAY\?|getStockInfo\.jsp|tpex_mainboard|tradingStock\?|stk_wn1430_result|ajaxEtfInfoChart/.test(url))return 'TW';
    return '';
  }
  async function request(url,init,format,timeout){
    const abort=new AbortController();
    let timer,rsp,reader;
    const timerPromise=new Promise((_,reject)=>{
      timer=setTimeout(()=>{abort.abort();cancel(reader||rsp?.body);reject(issue(408))},timeout);
    });
    const task=(async()=>{
      rsp=await fetcher(url,{...init,credentials:'omit',redirect:'manual',signal:abort.signal,headers:{
        accept:format==='text'?'text/html':format==='csv'?'text/csv':'application/json',
        'user-agent':'SalaryMate/8.7.4 market-data',
        referer:url.includes('nasdaq.com')?'https://www.nasdaq.com/':url.includes('tpex.org.tw')?'https://www.tpex.org.tw/':'https://www.twse.com.tw/',
        ...init.headers
      }});
      if(abort.signal.aborted){cancel(rsp?.body);throw issue(408)}
      if(!rsp?.ok){
        cancel(rsp?.body);
        const retry=Number(rsp?.headers?.get('retry-after'));
        throw issue(rsp?.status,rsp?.status===429?Math.min(120,Math.max(2,retry||15))*1000:0);
      }
      const cap=format==='csv'?1024*1024:format==='text'?3*1024*1024:10*1024*1024;
      if(Number(rsp.headers?.get('content-length'))>cap){cancel(rsp.body);throw issue(413)}
      if(!rsp.body?.getReader)return format==='json'?rsp.json():rsp.text();
      const decoder=new TextDecoder('utf-8',{fatal:true});
      let text='',size=0;
      reader=rsp.body.getReader();
      for(;;){
        const {done,value}=await reader.read();
        if(abort.signal.aborted)throw issue(408);
        if(done)break;
        size+=value.byteLength;
        if(size>cap){cancel(reader);throw issue(413)}
        text+=decoder.decode(value,{stream:true});
      }
      text+=decoder.decode();
      if(format==='text'&&text.length>2000000)throw issue(413);
      return format==='json'?JSON.parse(text):text;
    })();
    try{return await Promise.race([task,timerPromise])}
    finally{clearTimeout(timer)}
  }
  return function read(url,ttl=60000,init={},format='json',cacheable=null){
    const market=classify(url),key=JSON.stringify([format,init.method||'GET',url,init.body||'',market?sessionKey(market):'']);
    const at=clock(),entry=cache.get(key);
    if(entry&&at>=entry.at&&at-entry.at<Math.min(ttl,entry.ttl)){
      cache.delete(key);cache.set(key,entry);
      return Promise.resolve(entry.data);
    }
    if(pending.has(key))return pending.get(key);
    const host=new URL(url).host,blocked=busy.get(host);
    if(blocked&&blocked.start<=at&&at<blocked.end)return Promise.reject(issue(429,blocked.end-at));
    if(pending.size>=100)return Promise.reject(issue(503));
    const timeout=fast.test(url)?2800:history.test(url)?3500:format==='text'?12000:10000;
    const run=request(url,init,format,timeout).then(data=>{
      // Do not memoize a provider error page, a missing US asset class, or
      // transient "empty" payloads. Fresh consumers must be able to recover.
      const valid=!!data&&(!Array.isArray(data)||data.length>0)&&
        (!url.includes('nasdaq.com/api/quote/')||!!data.data?.symbol)&&
        (!url.includes('getStockInfo.jsp')||!!data.msgArray?.length)&&
        (!url.includes('tradingStock?')||String(data.stat).toLowerCase()==='ok')&&
        (!url.includes('STOCK_DAY?')||data.stat==='OK'||/沒有符合|查無|無資料/.test(data.stat));
      // A 200 response can still belong to a different symbol, month or
      // trading day. Rejecting it below the fetch layer must allow a retry.
      if(ttl>0&&valid&&(!cacheable||cacheable(data))){
        if(!cache.has(key)&&cache.size>=128)cache.delete(cache.keys().next().value);
        cache.set(key,{data,at,ttl});
      }
      return data;
    },err=>{
      if(err?.backoff){const start=clock();busy.set(host,{start,end:start+err.backoff})}
      throw err;
    }).finally(()=>pending.delete(key));
    pending.set(key,run);return run;
  };
}
