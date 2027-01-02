  function parseCnyes(j,wanted,out,now){
    const rows=Array.isArray(j?.data)?j.data:[];
    const byCode=new Map(),conflicts=new Set();
    wanted.forEach(x=>{
      const id=cnyesId(x.market,x.symbol);
      if(!byCode.has(id))byCode.set(id,[]);
      byCode.get(id).push(x);
    });
    for(const r of rows){
      if(!isObj(r))continue;
      const id=String(r['0']||r['800013']||'');
      if(r['0']&&r['800013']&&r['0']!==r['800013'])continue;
      const raw=r['6'],price=typeof raw==='number'?raw:typeof raw==='string'&&/^\d+(\.\d+)?$/.test(raw)?Number(raw):NaN;
      const time=num(r['200007'])*1000;
      if(!Number.isFinite(price)||price<=0||!Number.isFinite(time)||time<=0||time>+now+120000||time<+now-16*DAY)continue;
      const fx=/^FX:([A-Z]{3})TWD:FOREX$/.exec(id);
      if(fx){
        const record={rate:round(price,6),time:new Date(time).toISOString(),source:'鉅亨網'};
        if(fxOK874(record,now))out.fx[fx[1]]=record;
        continue;
      }
      const change=num(r['11']),prev=price-change;
      for(const x of byCode.get(id)||[]){
        if(conflicts.has(x.key))continue;
        const q=quoteRecord(x,{now,price,change,changePct:r['56']!=null?num(r['56']):prev>0?change/prev*100:0,
          high:num(r['12']),low:num(r['13']),time,name:r['200009'],source:'鉅亨網'});
        q.instrumentType=r['200061']==='ETF'?'etf':'stock';
        if(!acceptable874(q,now))continue;
        const prior=out.quotes[x.key];
        if(prior){
          if(prior.time>q.time)continue;
          if(prior.time===q.time&&prior.price!==q.price){delete out.quotes[x.key];conflicts.add(x.key);continue}
        }
        out.quotes[x.key]=q;
      }
    }
  }
