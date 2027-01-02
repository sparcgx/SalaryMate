  async function lookup(market,symbol,signal){
    const sym=cleanSymbol(symbol);
    if(!validSymbol(market,sym))return null;
    if(offline())throw marketError('目前離線','offline');
    const key=market+':'+sym,now=new Date();
    const d=await collect874([{key,market,symbol:sym}],market==='US'?['USD']:[],now,signal,'modern');
    const q=d.quotes[key];
    if(!q){
      if(!d.reached)throw marketError('連不上報價服務','network');
      return null;
    }
    const f=market==='US'?d.fx.USD:{rate:1,time:now.toISOString(),source:''};
    const result={fetchedAt:now.toISOString(),quotes:d.quotes,fx:d.fx,errors:[],skipped:[]};
    return {market,symbol:sym,name:q.name,price:q.price,change:q.change,changePct:q.changePct,currency:q.currency,
      kind:q.instrumentType||'stock',date:q.date,quoteKind:q.kind,source:q.source,providerTime:q.providerTime,
      fx:f?.rate||0,fxSource:f?.source||'',fxTime:f?.time||'',result,key};
  }
