  // Refresh only eligible symbols; the caller retains all manual holdings.
  async function fetchQuotes(assets,opts={}){
    const now=opts.now!=null?new Date(opts.now):new Date();
    const out={fetchedAt:new Date().toISOString(),quotes:{},fx:{},errors:[],skipped:[]};
    check874(opts.signal);
    if(offline())throw marketError('目前離線，價格維持不變。','offline');
    const wanted=new Map(),currencies=new Set();
    for(const a of assets||[]){
      if(!isObj(a))continue;
      const market=marketOf(a),symbol=cleanSymbol(a.symbol),key=market+':'+symbol;
      let message='';
      if(market==='OTHER')message='其他市場標的請手動輸入價格';
      else if(held(a))message=a.priceUpdateMode==='manual'?'在 5.0 設成手動維護，不自動更新':'基金請手動更新淨值';
      else if(!validSymbol(market,symbol))message='代號格式無法自動查詢';
      if(message){out.skipped.push({key,symbol,message});continue}
      wanted.set(key,{market,symbol,key});
      const c=a.currency||(market==='US'?'USD':'TWD');
      if(FX_CODES.includes(c))currencies.add(c);
    }
    if(!wanted.size)return out;
    const list=[...wanted.values()],d=await collect874(list,[...currencies],now,opts.signal,'modern');
    out.quotes=d.quotes;out.fx=d.fx;
    for(const {key,symbol} of list)if(!out.quotes[key])
      out.errors.push({key,symbol,message:symbol+' 暫時查不到有效報價，已保留原價'});
    for(const c of currencies)if(!out.fx[c])
      out.errors.push({key:'FX:'+c,symbol:c,message:c+' 匯率查詢失敗，沿用原本的匯率'});
    if(!Object.keys(out.quotes).length)
      throw marketError(d.reached?'這次沒有查到有效報價，請確認代號，價格維持不變。':'連不上報價服務，請確認網路後再試，價格維持不變。','empty');
    return out;
  }
