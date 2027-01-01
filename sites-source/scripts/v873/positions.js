// Group the same listed instrument across accounts. The alert module supplies
// the validated, as-of-today book along with the user's own risk thresholds.
function positions(p){
  const groups=new Map(), rows=list(p?.assets);
  const group=a=>{
    if(!SI.supported(a))return null;
    const key=SI.keyOf(a), symbol=key.slice(3);
    if(!(a.market==='TW'?/^[0-9A-Z]{2,12}$/:/^[A-Z][A-Z0-9.-]{0,14}$/).test(symbol))return null;
    if(!groups.has(key))groups.set(key,{key,symbol,a,accounts:[],qty:0,value:0,dates:new Set(),quotes:[]});
    return groups.get(key);
  };
  for(const a of rows)group(a)?.accounts.push(a);
  if(!groups.size)return [];
  let summary=null;
  try{
    const api=root.SM79api;
    const ctx={state:()=>({sm79:api?.state()?.sm79,stockPortfolio:p}),
      today12:()=>api?.today12?.()||root.SalaryMateMarket.today()};
    summary=validatePositions873(ctx);
  }catch{}
  const {book,estimated,damaged,stale,cfg}=summary||{};
  const total=book?.totalMarketValueTwd;
  let issue=!book||damaged?'有交易無法核對，請先檢查交易紀錄。':
    estimated?'有持股缺少有效報價或匯率，部分市值仍是估算。':
    stale?'持股報價或匯率的日期不明，或已超過設定的 '+cfg.stale+' 天。':'';
  for(const h of list(book?.holdings)){
    if(!(h.quantity>0))continue;
    const g=group(h.asset);
    if(!g)continue;
    g.qty+=h.quantity;g.value+=h.marketValueTwd;
    g.dates.add(h.asset.quoteDate);
    g.quotes.push({date:h.asset.quoteDate,price:Number(h.asset.quotePrice)});
    if(h.asset.currency!=='TWD')g.dates.add(h.asset.quoteFxDate);
  }
  for(const g of groups.values()){
    g.issue=issue;
    g.limit=cfg?.concentration??30;
    g.unknown=!book||damaged;
    g.weight=!issue&&g.qty>0&&Number.isFinite(total)&&total>0&&g.value>0&&g.value<=total+0.01?
      Math.min(100,100*g.value/total):null;
    g.dates=[...g.dates].filter(d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)).sort();
  }
  return [...groups.values()].sort((a,b)=>b.value-a.value);
}
function exposure(g){
  const heading=`<div class="sm873-row"><h4>持股風險</h4><span class="sm873-fine">${g.accounts.length>1?'合計 '+g.accounts.length+' 筆同代號標的':'依持股紀錄'}</span></div>`;
  let html='';
  if(g.unknown)html=`<p>${esc(g.issue)}暫停計算部位占比。</p>`;
  else if(!g.qty)html='<p>目前沒有持股。可先追蹤近期波動和回落幅度，評估自己能承受的變動。</p>';
  else if(g.weight===null)html=`<p>持有 ${number(g.qty,8)} 股。${esc(g.issue)}暫停計算占比與跌幅情境。</p>`;
  else{
    const elevated=g.weight>g.limit;
    const recent=SI.cached(g.a)?.result?.bars.at(-1);
    const differs=recent&&g.quotes.some(q=>q.date===recent.date&&Math.abs(q.price-recent.close)>1e-8);
    const dates=g.dates.length?g.dates[0]+(g.dates.length>1?' 至 '+g.dates.at(-1):''):'—';
    const controls=[5,10,20].map(n=>button('shock',n+'%',n,n===state.shock)).join('');
    html=`<div class="sm873-row sm873-weight">
        <b>${pct(g.weight,false)}</b><span>${number(g.qty,8)} 股 · NT$${number(g.value)}</span>
      </div>
      <div class="sm873-bar" aria-hidden="true"><span style="width:${g.weight}%"></span><i style="left:${g.limit}%"></i></div>
      <p class="${elevated?'sm873-caution':''}">占全部持股市值${elevated?'已超過':'未超過'}集中度門檻 ${number(g.limit)}%。${elevated?'單一標的的波動對整體影響較大。':''}</p>
      ${differs?'<p class="sm873-caution">持股頁報價和同日收盤不同，以下試算沿用持股頁金額。請核對報價。</p>':''}
      <div class="sm873-row sm873-stress"><strong>假設股價下跌</strong><div class="sm873-tabs" role="group" aria-label="假設跌幅">${controls}</div></div>
      <p class="sm873-hit" data-stress873>持股市值將減少 <strong>NT$${number(g.value*state.shock/100)}</strong>，約占全部持股 <strong>${pct(g.weight*state.shock/100,false)}</strong>。</p>
      <p class="sm873-fine">以持股頁報價及匯率（${esc(dates)}）估算，其他部位、股數和匯率固定。情境僅作試算。</p>`;
  }
  return `<div class="sm873-box sm873-position">${heading}${html}</div>`;
}
