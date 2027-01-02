 const pending874=new Map();
 async function public874(path,body,signal){
   if(signal?.aborted)fail('行情更新已取消，保留原價格。');
   if(typeof navigator!=='undefined'&&navigator.onLine===false)fail('目前離線，保留原價格。');
   const k=Math.floor(Date.now()/60000)+'|'+path+JSON.stringify(body);
   let job=pending874.get(k);
   if(!job||job.ctl.signal.aborted){
     job={ctl:new AbortController(),users:0,done:false};
     job.promise=request(path,body,job.ctl.signal).finally(()=>{
       job.done=true;if(pending874.get(k)===job)pending874.delete(k);
     });
     pending874.set(k,job);
   }
   job.users++;
   return new Promise((resolve,reject)=>{
     let done=false;
     const finish=(fn,val)=>{
       if(done)return;done=true;signal?.removeEventListener('abort',cancel);
       if(--job.users===0&&!job.done)job.ctl.abort();
       fn(val);
     };
     const cancel=()=>finish(reject,Error('行情更新已取消，保留原價格。'));
     signal?.addEventListener('abort',cancel,{once:true});
     job.promise.then(v=>finish(resolve,v),e=>finish(reject,e));
   });
 }
 async function batch874(path,items,signal,opts={}){
   if(signal?.aborted)fail('行情更新已取消，保留原價格。');
   const lookup=path.endsWith('/lookup'),isPrice=path.endsWith('/quotes')||lookup;
   const body=lookup?items[0]:{instruments:items,...(isPrice?{includeFx:true}:{}),...(opts.intraday?{intraday:true}:{})};
   let result={quotes:[],errors:[],fx:null,fetchedAt:new Date().toISOString()};
   try{
     const d=await public874(path,body,signal);
     result={...d,quotes:d.quotes.filter(q=>items.some(x=>x.market===q?.market&&x.symbol===q.symbol)),errors:[...d.errors]};
   }catch(e){
     result.errors=(items.length?items:[{kind:'fx'}]).map(x=>({...x,message:e.message}));
   }
   if(signal?.aborted)fail('行情更新已取消，保留原價格。');
   const mk=root.SalaryMateMarket;
   if(!isPrice||!mk?.recover874)return result;
   const now=new Date(),ok=q=>mk.acceptable874(q,now,!!opts.intraday);
   const valid=[],need=[];
   for(const item of items){
     const matches=result.quotes.filter(q=>item.market===q.market&&item.symbol===q.symbol);
     if(matches.length===1&&ok(matches[0]))valid.push(matches[0]);else need.push(item);
   }
   const fx=(!lookup||items[0].market==='US')&&(!positive(result.fx?.rate)||!core.dateOK(result.fx?.date)||result.fx.date>mk.today(now));
   if(fx)result.fx=null;
   const saved=result.quotes;
   result.quotes=valid;
   if(!need.length&&!fx)return result;
   let alt;
   try{alt=await mk.recover874(need,{signal,fx,intraday:!!opts.intraday})}catch{}
   if(signal?.aborted)fail('行情更新已取消，保留原價格。');
   if(fx&&alt?.fx)result.fx=alt.fx;
   for(const item of need){
     const same=q=>item.market===q?.market&&item.symbol===q.symbol;
     const old=saved.find(same),q=alt?.quotes.find(same);
     if(q&&ok(q)){
       const next={...q};
       if(old){
         Object.assign(next,marketInfo(old));
         for(const k of ['netAssetValue','navStatus','intradayNav','intradayNavStatus'])if(old[k]!=null)next[k]=old[k];
         if(!next.name)next.name=old.name;
       }
       result.quotes.push(next);
       result.errors=result.errors.filter(e=>!same(e));
     }else{
       // Keep usable metadata/NAV while preventing any expired price write.
       if(old)result.quotes.push({...old,price:null});
       if(!result.errors.some(same))result.errors.push({...item,message:'暫時查不到有效報價'});
     }
   }
   return result;
 }
 async function fetchQuotes(assets,path='/api/stocks/quotes',signal,options={}){
   const includeFx=path.endsWith('/quotes');
   const items=[...new Map(assets.filter(a=>includeFx?core.quoteEligible(a):['TW','US'].includes(a.market)).map(a=>[a.market+':'+a.symbol.toUpperCase(),{market:a.market,symbol:a.symbol.toUpperCase()}])).values()];
   const result={quotes:[],errors:[],fx:null,fetchedAt:new Date().toISOString(),requestedKeys:items.map(i=>i.market+':'+i.symbol)};
   if(!items.length&&!includeFx)return result;
   const chunks=[];
   for(let i=0;i<Math.max(1,items.length);i+=12)chunks.push(items.slice(i,i+12));
   let next=0;
   const results=[];
   async function run(){
     while(next<chunks.length){
       const i=next++;
       results[i]=await batch874(path,chunks[i],signal,options);
     }
   }
   await Promise.all(Array.from({length:Math.min(2,chunks.length)},run));
   if(signal?.aborted)fail('行情更新已取消，保留原價格。');
   for(const d of results){
     result.quotes.push(...d.quotes);result.errors.push(...d.errors);
     if(d.fx&&(!result.fx||d.fx.date>result.fx.date))result.fx=d.fx;
     if(d.fetchedAt>result.fetchedAt)result.fetchedAt=d.fetchedAt;
   }
   return result;
 }
