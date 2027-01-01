// A refresh launched on portfolio entry must not migrate payroll, settings,
// transactions, account names, or unknown fields via a normalized view. This
// function runs inside the original optimistic-concurrency and quota guard.
// Its only argument with persistent identity is a fresh parse of the raw book.
export function mergeQuotes873(raw, before, after) {
  const target=raw?.stockPortfolio;
  if(![target,before,after].every(p=>Array.isArray(p?.assets)))throw Error('Missing quotation context');
  const byId=rows=>{
    const map=new Map();
    for(const a of rows){
      if(a?.id==null)continue;
      const id=String(a.id);
      map.set(id,map.has(id)?null:a);
    }
    return map;
  };
  const old=byId(before.assets),saved=byId(target.assets);
  const fields=['quotePrice','quoteDate','quoteFx','quoteFxDate','quoteSource',
    'quoteChange','quoteChangePercent','quoteCheckedAt','quoteMode','quoteProviderTime',
    'quoteMarketAt','quoteDataState','quotePriceKind','marketInfo',
    'netAssetValue','navCheckedAt','navStatus','intradayNav','intradayNavStatus','intradayCheckedAt'];
  const matches=(a,b)=>a&&b&&a.market===b.market&&String(a.symbol).toUpperCase().trim()===String(b.symbol).toUpperCase().trim()
    &&(!a.currency||!b.currency||a.currency===b.currency);
  const delta=(a,b,names)=>{
    const patch={};
    for(const name of names){
      if(!Object.prototype.hasOwnProperty.call(b,name)||b[name]===undefined)continue;
      if(a?.[name]===b[name]||JSON.stringify(a?.[name])===JSON.stringify(b[name]))continue;
      patch[name]=b[name];
    }
    return patch;
  };
  for(const asset of after.assets){
    if(!asset)continue;
    const id=String(asset.id), prior=old.get(id), dest=saved.get(id);
    const patch=delta(prior,asset,fields);
    if(!Object.keys(patch).length)continue;
    if(!matches(prior,asset)||!matches(dest,asset))throw Error('Ambiguous quote identity');
    if(patch.marketInfo)patch.marketInfo={...dest.marketInfo,...patch.marketInfo};
    Object.assign(dest,patch);
    if(!String(dest.name??'').trim() && !String(prior.name??'').trim() && asset.name)dest.name=asset.name;
  }
  if(before.marketData!==after.marketData&&after.marketData){
    const patch=delta(before.marketData,after.marketData,
      ['fx','lastAttemptAt','lastSyncAt','lastCloseSync','requested','updated','status']);
    if(Object.keys(patch).length){
      if(target.marketData!=null&&(typeof target.marketData!=='object'||Array.isArray(target.marketData)))throw Error('Invalid market data');
      if(patch.lastCloseSync)patch.lastCloseSync={...target.marketData?.lastCloseSync,...patch.lastCloseSync};
      target.marketData={...target.marketData,...patch};
    }
  }
  return raw;
}
