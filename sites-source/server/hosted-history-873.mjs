import {createPriceHistory} from './price-history.mjs';

// Only the hosted, extended lookup opts into this adapter. All clients already
// fetch a separate, labelled series on service failure. A fragment returned
// with HTTP 200 must never suppress that recovery. Never splice providers.
export function createHostedPriceHistory(read,clock=()=>Date.now(),calendars,openData=null,hints=null){
  const basic=createPriceHistory(read,clock,calendars,openData,hints);
  const pending=new Map();
  const tp='https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?';
  const unavailable=()=>new Error('上櫃歷史行情部分月份未能取得，請改查備援來源。');
  // Share only the same public month request, not the result of the analysis.
  // Each caller evaluates its own trading date, including across the close.
  function month(url,...rest){
    if(pending.has(url))return pending.get(url);
    const job=Promise.resolve().then(()=>read(url,...rest)).finally(()=>pending.delete(url));
    pending.set(url,job);
    return job;
  }
  return async function lookup(instrument,extended=false,store){
    if(!extended||instrument.market!=='TW')return basic(instrument,extended,store);
    const symbol=instrument.symbol;
    let missing=false,deadline;
    const guarded=async (url,...options)=>{
      if(!url.startsWith(tp))return read(url,...options);
      // The app allows 18 s for the entire primary request. Do not open new
      // monthly requests after an outage has been confirmed for this lookup.
      if(missing)throw unavailable();
      deadline??=clock()+6500;
      const remaining=deadline-clock();
      if(remaining<=0){missing=true;throw unavailable();}
      let timer;
      try{
        const data=await Promise.race([
          month(url,...options),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(unavailable()),remaining)})
        ]);
        if(String(data?.code||'').toUpperCase()!==symbol||String(data?.stat).toLowerCase()!=='ok'||
           !Array.isArray(data.tables?.[0]?.data))throw unavailable();
        return data;
      }catch(error){missing=true;throw error}
      finally{clearTimeout(timer)}
    };
    const history=await createPriceHistory(guarded,clock,calendars,openData,hints)(instrument,true,store);
    // A valid empty month (IPO, suspension or a holiday) is not an outage.
    // If this proves to be a suspended listed instrument, keep its TWSE data.
    // Normal stale/invalid-row handling stays in the shared analysis engine.
    if(missing&&history.partial&&history.source==='TPEx 每日收盤')throw unavailable();
    return history;
  };
}
