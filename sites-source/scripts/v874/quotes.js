  // Transient public-symbol jobs only. Clients can cancel their own wait
  // without cancelling a simultaneous lookup or portfolio refresh.
  const jobs874=new Map(),quiet874=new Map();
  function abort874(){return Object.assign(new Error('行情更新已取消，保留原價格。'),{name:'AbortError'})}
  function check874(signal){if(signal?.aborted)throw abort874()}
  function join874(job,signal){
    check874(signal);job.users++;
    return new Promise((resolve,reject)=>{
      let done=false;
      const finish=(fn,v)=>{
        if(done)return;
        done=true;signal?.removeEventListener('abort',cancel);
        if(--job.users===0&&!job.done)job.ctl.abort();
        fn(v);
      };
      const cancel=()=>finish(reject,abort874());
      signal?.addEventListener('abort',cancel,{once:true});
      job.promise.then(v=>finish(resolve,v),err=>finish(reject,err));
    });
  }
  function actualDay874(s){
    return typeof s==='string'&&DATE_RE.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  }
  const normalized874=s=>String(s||'').trim().toUpperCase().replace(/[\/-]/g,'.');
  function stamp874(market,ms){
    const local=zoned(new Date(ms),SESSIONS[market].tz);
    const diff=Math.round((Date.UTC(local.y,local.m-1,local.d,local.hh,local.mm,local.ss)-ms)/60000);
    return zYmd(local)+'T'+zHms(local)+(diff>=0?'+':'-')+pad(Math.floor(Math.abs(diff)/60))+':'+pad(Math.abs(diff)%60);
  }
  function acceptable874(q,now,intraday=false){
    if(!q||!SESSIONS[q.market]||!(Number.isFinite(q.price)&&q.price>0)||!actualDay874(q.date)||
       q.currency!==(q.market==='TW'?'TWD':'USD')||q.quoteCacheStatus&&q.quoteCacheStatus!=='fresh')return false;
    const market=q.market,cal=session(market,now),tz=SESSIONS[market].tz;
    if(q.date>cal.date||dayInfo(market,q.date)?.closed||[0,6].includes(new Date(q.date).getUTCDay()))return false;
    const latest=lastClose(market,now);
    if(latest&&q.date<zYmd(zoned(new Date(latest),tz)))return false;
    const raw=q.time||q.quoteAt,ms=raw?Date.parse(raw):0;
    if(raw&&(!ms||ms>+now+120000||zYmd(zoned(new Date(ms),tz))!==q.date))return false;
    if(q.date===cal.date&&(cal.open||cal.state==='pre')&&(!ms||cal.state==='pre'||q.priceKind==='close'))return false;
    if(ms){
      const s=SESSIONS[market],start=wallToUtc(q.date,s.open,tz),end=wallToUtc(q.date,closeMinutes(s,dayInfo(market,q.date)),tz);
      // Vendors can timestamp the closing print a few seconds after the bell.
      if(ms<start||ms>end+120000)return false;
      if(!cal.open&&q.date===cal.date&&ms<end-60000)return false;
      if(intraday&&(!cal.open||q.date!==cal.date||ms>end))return false;
    }
    return !intraday||!!ms;
  }
  function fxOK874(f,now){
    const at=Date.parse(f?.time);
    return Number.isFinite(f?.rate)&&f.rate>0&&Number.isFinite(at)&&at<=+now+120000&&+now-at<14*DAY;
  }
  function fxDay874(f){return f.date||today(new Date(f.time))}
  async function attempt874(key,fn,signal){
    check874(signal);
    const block=quiet874.get(key);
    if(block&&Date.now()>=block.at&&Date.now()<block.until)return null;
    try{return await fn()}
    catch(e){
      check874(signal);
      if(e?.status===429)quiet874.set(key,{at:Date.now(),until:Date.now()+Math.min(120,Math.max(2,+e.retryAfter||30))*1000});
      return null;
    }
  }
  function split874(a,size){const parts=[];for(let i=0;i<a.length;i+=size)parts.push(a.slice(i,i+size));return parts}
  function fromService874(x,q,now){
    if(q.market!==x.market||q.symbol!==x.symbol||!acceptable874(q,now))return null;
    const time=q.priceKind==='close'?0:Date.parse(q.quoteAt)||0;
    const source=String(q.source||'行情服務').replace(/ (?:上櫃收盤|上市收盤|最新行情|最新成交)$/,'');
    const result=quoteRecord(x,{price:q.price,now,date:q.date,time,change:q.change,changePct:q.changePercent,name:q.name,source});
    return {...result,instrumentType:q.instrumentType,dataState:q.dataState||'unknown',fallback:true};
  }
  async function query874(list,currencies,now,signal,mode) {
    const wanted=new Map(list.map(x=>[x.key,x]));
    const out={fetchedAt:now.toISOString(),quotes:{},fx:{},errors:[],skipped:[]};
    const ids=[...new Set(list.map(x=>cnyesId(x.market,x.symbol)).concat(currencies.map(c=>'FX:'+c+'TWD:FOREX')))].sort();
    let reached=false;
    // Use at most two batched quote calls. Only unresolved IDs continue.
    await pool(split874(ids,30),2,async chunk=>{
      const j=await attempt874('cnyes',()=>getJson(CNYES+chunk.join(',')+'?column=G',3600,signal),signal);
      if(!Array.isArray(j?.data))return;
      reached=true;
      parseCnyes({data:j.data.filter(r=>chunk.includes(String(r?.['0']||r?.['800013']||'')))},wanted,out,now);
    });
    check874(signal);
    const missing=()=>list.filter(x=>!out.quotes[x.key]);
    const needFx=()=>currencies.filter(c=>!fxOK874(out.fx[c],now));
    async function backupFx(){
      const codes=needFx();
      if(!codes.length)return;
      for(const c of codes)delete out.fx[c];
      await attempt874('fx',()=>fxFallback(out,codes,signal),signal);
    }
    if(mode==='modern'){
      const outstanding=missing().filter(x=>!x.symbol.includes('/'));
      const chunks=split874(outstanding,20);
      if(!chunks.length&&needFx().includes('USD'))chunks.push([]);
      await pool(chunks,2,async chunk=>{
        const body={instruments:chunk.map(({market,symbol})=>({market,symbol}))};
        if(chunk===chunks[0]&&needFx().includes('USD'))body.includeFx=true;
        const data=await attempt874('service',()=>postJson(SERVICE+'quotes',body,4300,signal),signal);
        if(!Array.isArray(data?.quotes)||!Array.isArray(data?.errors))return;
        reached=true;
        for(const x of chunk){
          const matches=data.quotes.filter(q=>q?.market===x.market&&q.symbol===x.symbol);
          const q=matches.length===1&&fromService874(x,matches[0],now);
          if(q)out.quotes[x.key]=q;
        }
        const f=data.fx;
        if(f&&needFx().includes('USD')&&actualDay874(f.date)){
          const rate={rate:f.rate,time:f.date+'T00:00:00Z',date:f.date,source:f.source||'Frankfurter'};
          if(fxOK874(rate,now))out.fx.USD=rate;
        }
      });
    }
    check874(signal);
    // Whole quotes only. FinMind and TWSE remain independent last resorts.
    const remaining=mode==='intraday'?[]:missing(),until=Date.now()+7800;
    await Promise.all([backupFx(),pool(remaining,4,async x=>{
      if(Date.now()>=until)return;
      let q=await attempt874('finmind',()=>finmindQuote(x,now,signal),signal);
      if(!acceptable874(q,now)&&x.market==='TW'&&Date.now()<until)
        q=await attempt874('twse',()=>twseQuote(x,now,signal),signal);
      if(acceptable874(q,now)){out.quotes[x.key]={...q,fallback:true};reached=true}
    })]);
    check874(signal);
    for(const c of needFx())delete out.fx[c];
    out.reached=reached;
    return out;
  }
  async function collect874(list,currencies,now,signal,mode){
    check874(signal);
    const ids=list.map(x=>x.key).concat(currencies.map(c=>'FX:'+c));
    const prefix=mode+'|'+Math.floor(+now/60000)+'|';
    const jobs=new Set(),newIds=new Set();
    for(const id of ids){
      const job=jobs874.get(prefix+id);
      if(job&&!job.ctl.signal.aborted)jobs.add(job);else newIds.add(id);
    }
    if(newIds.size){
      const job={ctl:new AbortController(),users:0,done:false};
      for(const id of newIds)jobs874.set(prefix+id,job);
      const assets=list.filter(x=>newIds.has(x.key)),fx=currencies.filter(c=>newIds.has('FX:'+c));
      job.promise=query874(assets,fx,now,job.ctl.signal,mode).finally(()=>{
        job.done=true;
        for(const id of newIds)if(jobs874.get(prefix+id)===job)jobs874.delete(prefix+id);
      });
      jobs.add(job);
    }
    const data=await Promise.all([...jobs].map(job=>join874(job,signal)));
    check874(signal);
    const result={quotes:{},fx:{},reached:data.some(d=>d.reached)};
    for(const d of data){
      for(const {key} of list)if(d.quotes[key])result.quotes[key]={...d.quotes[key]};
      for(const c of currencies)if(d.fx[c])result.fx[c]={...d.fx[c]};
    }
    return result;
  }
  async function recover874(items,options={}){
    const now=new Date(),list=items.filter(x=>validSymbol(x.market,x.symbol)).map(({market,symbol})=>({market,symbol,key:market+':'+symbol}));
    if(offline())throw marketError('目前離線，價格維持不變。','offline');
    const d=await collect874(list,options.fx?['USD']:[],now,options.signal,options.intraday?'intraday':'classic');
    const quotes=[];
    for(const q of Object.values(d.quotes)){
      if(!acceptable874(q,now,!!options.intraday))continue;
      const live=q.kind==='live';
      quotes.push({market:q.market,symbol:q.symbol,name:q.name||'',currency:q.currency,price:q.price,
        change:q.change,changePercent:q.changePct,date:q.date,source:q.source+' 備援',providerTime:q.providerTime,
        quoteAt:live&&q.time?stamp874(q.market,Date.parse(q.time)):'',priceKind:live?'latest':'close',
        dataState:live?'unknown':'latest',instrumentType:q.instrumentType});
    }
    const f=d.fx.USD;
    return {quotes,fx:f?{rate:f.rate,date:fxDay874(f),source:f.source}:null};
  }
