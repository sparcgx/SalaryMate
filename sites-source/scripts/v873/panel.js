/* SalaryMate v8.7.3 · 智慧分析共用介面 */
(function(root){
'use strict';
const SI=root.SalaryMateInsights, doc=root.document;
const css='/* insert stylesheet */';
const esc=SI.esc, list=a=>Array.isArray(a)?a:[];
const formats=new Map();
const number=(v,d=2)=>{
  if(!Number.isFinite(v))return '—';
  if(!formats.has(d))formats.set(d,new Intl.NumberFormat('zh-TW',{maximumFractionDigits:d}));
  return formats.get(d).format(Math.abs(v)<0.5*10**-d?0:v);
};
function pct(n,sign=true,d=2){
  if(!Number.isFinite(n))return '—';
  if(n!==0&&Math.abs(n)<0.5*10**-d)return (n<0?'略低於':'略高於')+'0%';
  return (sign&&n>0?'+':'')+number(n,d)+'%';
}
const price=n=>number(n,n<1?6:4);
const market=a=>a.market==='TW'?'台股':'美股';
const at=ms=>Number.isFinite(ms)?new Date(ms).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
const icon=path=>`<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const refreshIcon=icon('M3 11a9 9 0 0 1 15-5l2 2 M20 3v5h-5 M21 13a9 9 0 0 1-15 5l-2-2 M4 21v-5h5');
const graphIcon=icon('M3 4v16h18 M6 15l5-6 4 3 6-8 M16 4h5v5');
const button=(act,label,val='',on,attrs='')=>`<button type="button" data-sm873="${act}" data-val="${esc(val)}"${on==null?'':' aria-pressed="'+on+'"'} ${attrs}>${label}</button>`;
const option=(key,label,selected)=>`<option value="${esc(key)}"${selected?' selected':''}>${esc(label)}</option>`;
const offline=()=>root.navigator?.onLine===false;
const state={key:'',other:'',mode:'price',range:60,ma:{20:true,60:true},cursor:'',shock:10};
const jobs=new Map(),errors=new Map();
let live=null,token=0,timer=0,watch=null,unplot=null;
const errorFor=g=>errors.get(g.key)?.message;
const ready=(g,v)=>!offline()&&!jobs.has(g.key)&&!errorFor(g)&&!!v?.fresh&&v.result.status==='ready';
const name=g=>market(g.a)+' · '+g.symbol+' '+(g.a.name||'')+(g.accounts.length>1?'（'+g.accounts.length+' 筆）':'');
const chosen=ctx=>ctx.groups.find(g=>g.key===state.key);
const other=ctx=>ctx.groups.find(g=>g.key===state.other);
const focused=()=>live?.host.isConnected;
const selected=ctx=>[chosen(ctx),other(ctx)].filter(Boolean);
/* insert positions */
/* insert chart */
function method(){
  return `<details class="sm873-box sm873-method" data-keep873="method">
    <summary>計算方法與判讀規則</summary>
    ${SI.METHOD.map(t=>'<p>'+esc(t)+'</p>').join('')}
    <p>先查詢公開行情服務，無法連線時嘗試 FinMind 每日收盤。臨時休市以已確認的交易日曆為準。</p>
    <p>延伸閱讀　<a href="https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/RSI" target="_blank" rel="noopener noreferrer">Fidelity RSI 指南</a></p>
  </details>`;
}
function byline(g,v){
  const err=errorFor(g);
  if(offline())return v?'離線 · 上次資料':'目前離線';
  if(err)return v?'更新失敗 · 上次資料':'更新失敗';
  if(jobs.has(g.key))return v?'正在核對收盤價':'正在查詢';
  if(!v)return '等待查詢';
  if(!v.fresh)return v.disk?'本機保存':'等待更新';
  return v.result.status==='ready'?'收盤已核對':'暫停判讀';
}
function header(ctx,g,v) {
  const select=ctx.groups.map(x=>option(x.key,name(x),x.key===g.key)).join('');
  const updating=jobs.has(g.key);
  const buttons=button('refresh',refreshIcon+(updating?'更新中':'更新分析'),'',null,'class="sm873-primary"'+(updating?' disabled':''))+
    button('detail','個股明細');
  const others=ctx.groups.filter(x=>x!==g);
  return `<div class="sm873-title sm873-row">
    <h3><span class="sm873-glyph">${graphIcon}</span>智慧分析</h3>
    <span class="sm873-status" role="status" data-good="${ready(g,v)}">${byline(g,v)}</span>
  </div>
  <div class="sm873-tools">
    <label><span>分析標的</span><select data-sm873="asset" name="insightAsset">${select}</select></label>
    ${others.length?`<label><span>比較標的</span><select data-sm873="other">${option('','不比較',!state.other)+others.map(x=>option(x.key,name(x),x.key===state.other)).join('')}</select></label>`:''}
    <div class="sm873-actions">${buttons}</div>
  </div>`;
}

function instrument(ctx,g,r){
  const a=g.a;
  const avatar=ctx.options.renderIcon?.(a)||SI.icons.avatar(a);
  const name=String(a.name||'')===g.symbol?'':esc(a.name);
  const close=r?.unadjusted?r.bars.at(-1):null;
  const chg=close?.change;
  const sign=chg>0?'up':chg<0?'down':'same';
  return `<div class="sm873-row sm873-name">
    <div class="sm873-symbol"><span class="sm873-avatar">${avatar}</span>
      <div><h4>${esc(g.symbol)} <span>${name}</span></h4>
        <span class="sm873-fine">${market(a)} · ${a.currency}${close?' · '+esc(close.date)+' 收盤':' · 等待有效收盤價'}</span>
      </div>
    </div>
    ${close?`<div class="sm873-last"><b>${price(close.close)}</b>
      <span class="sm873-move" data-dir="${sign}">${Number.isFinite(chg)?'單日 '+esc(pct(chg)):'單日 —'}</span></div>`:''}
  </div>`;
}
function bullet(items){return items.length?'<ul>'+items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':''}
function decision(g,v){
  const r=v?.result, t=r?.metrics;
  if(!ready(g,v)){
    const err=errorFor(g), busy=jobs.has(g.key);
    const msg=offline()?'連線後可重新核對最新收盤。':err?err:busy?'正在比對交易日與收盤資料。':!v?'查詢只會送出市場和股票代號。':!v.fresh?'請更新後再判讀。':'';
    const items=[...(msg?[msg]:[]),...list(r?.issues)];
    return `<div class="sm873-box sm873-call sm873-paused">
      <h4>${!v&&busy?'正在讀取行情':'暫停方向判讀'}</h4>
      ${bullet(items)}${v&&!v.fresh?'<p>上次取得的資料僅供回顧。</p>':''}
      ${err&&!offline()?button('refresh','重新查詢'):''}
    </div>`;
  }
  return `<div class="sm873-box sm873-call" data-signal="${esc(r.signal)}">
    <div class="sm873-kicker">趨勢判讀 · 規則分析</div>
    <h4>${esc(r.title)}</h4><p>${esc(r.summary)}</p>
    ${bullet(r.reasons.slice(0,2))}
    <div class="sm873-meter">
      <div class="sm873-row"><strong>RSI（14）</strong><b>${number(t.rsi,1)}</b></div>
      <div class="sm873-axis sm873-rsi" aria-hidden="true"><i style="left:${t.rsi}%"></i></div>
      <div class="sm873-row"><small>30 以下偏弱</small><small>70 以上偏熱</small></div>
    </div>
    <div class="sm873-next"><strong>下次收盤可觀察</strong>
      <p>20 日線目前為 ${price(t.sma20)} ${g.a.currency}。留意收盤是否${t.distance20>0?'維持在線上':t.distance20<0?'回到線上':'離開這條均線'}，並比對動能是否同向。</p>
    </div>
    <small>未還原價格，僅供研究參考。未涵蓋個人財務狀況。</small>
  </div>`;
}
function metrics(r){
  const m=r?.observations;
  if(!m)return '';
  const low=r.bars.slice(-60).reduce((a,b)=>a.close<=b.close?a:b);
  const pos=m.high===low.close?50:Math.min(100,Math.max(0,100*(m.price-low.close)/(m.high-low.close)));
  const from=m.maxDrawdown===null?'需 60 筆連續收盤':m.maxDrawdown===0?'期間內未回落':m.peakDate.slice(5)+' 至 '+m.troughDate.slice(5);
  const fields=[
    ...[5,20,60].map(k=>[k+' 日漲跌',pct(m['change'+k]),m['change'+k]==null?'需 '+(k+1)+' 筆連續收盤':'自 '+r.bars.at(-k-1).date.slice(5)+' 收盤']),
    ['RSI（14）',number(m.rsi,1),m.rsi==null?'需 15 筆收盤':m.rsi>=70?'動能偏熱':m.rsi<=30?'動能偏弱':'介於 30 與 70'],
    ['20 日均線',price(m.sma20),'乖離 '+pct(m.distance20)],
    ['60 日均線',price(m.sma60),'乖離 '+pct(m.distance60)],
    ['20 日年化波動',pct(m.volatility,false,1),'對數報酬 · 樣本估計'],
    ['60 日最大回落',pct(m.maxDrawdown,false),from],
    ['距 60 日高點',pct(m.currentDrawdown,false),m.currentDrawdown===null?'需 60 筆連續收盤':m.highDate.slice(5)+' · '+price(m.high)]
  ];
  return `<div class="sm873-box sm873-statbox"><div class="sm873-row"><h4>收盤指標</h4>
    <span class="sm873-fine">${r.asOf} · 固定期間</span></div>
    <dl class="sm873-stats">${fields.map(([k,v,n])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd><small>${esc(n)}</small></div>`).join('')}</dl>
    ${m.sma60===null?'':`<div class="sm873-meter">
      <div class="sm873-row"><strong>近 60 日收盤區間</strong><span>${m.high===low.close?'期間持平':'最新 '+price(m.price)}</span></div>
      <div class="sm873-axis" aria-hidden="true"><i style="left:${pos}%"></i></div>
      <div class="sm873-row"><small>低 ${price(low.close)} · ${low.date.slice(5)}</small><small>高 ${price(m.high)} · ${m.highDate.slice(5)}</small></div>
    </div>`}</div>`;
}
function risks(r){
  const items=[...list(r?.risks)];
  const m=r?.observations;
  if(m?.sma60!=null){
    if(!items.length)items.push('歷史波動與回落只描述過去的價格變化，未涵蓋流動性或突發事件。');
    if(m.currentDrawdown<0)items.push('相較 '+m.highDate+' 的 60 日高點，最近收盤已回落 '+pct(-m.currentDrawdown,false)+'。回到該高點仍需上漲 '+pct((m.high/m.price-1)*100,false)+'。');
  }
  if(!items.length)return '';
  return `<div class="sm873-box sm873-risk"><h4>價格風險</h4>${bullet(items)}</div>`;
}
function compare(ctx,g,v){
  const x=other(ctx);
  if(!x)return '';
  const w=SI.cached(x.a);
  const row=(k,a,b,tag='span')=>`<div role="row"><span role="rowheader">${esc(k)}</span><${tag} role="cell">${esc(a)}</${tag}><${tag} role="cell">${esc(b)}</${tag}></div>`;
  const a=ready(g,v)?v.result.metrics:null,b=ready(x,w)?w.result.metrics:null;
  const values=(label,k,fmt=pct)=>row(label,fmt(a?.[k]),fmt(b?.[k]));
  return `<div class="sm873-box sm873-comp"><div class="sm873-row"><h4>兩檔對照</h4>${button('uncompare','取消比較')}</div>
    <div role="table" aria-label="收盤指標比較">
      ${row('標的',g.symbol+' · '+g.a.currency,x.symbol+' · '+x.a.currency,'b')}
      ${row('收盤日',v?.result.asOf||'—',w?.result.asOf||'—')}
      ${row('狀態',byline(g,v),byline(x,w))}
      ${values('20 日漲跌','change20')}${values('RSI（14）','rsi',n=>number(n,1))}
      ${values('年化波動','volatility',n=>pct(n,false,1))}${values('最大回落','maxDrawdown',n=>pct(n,false))}
    </div>
    <p class="sm873-fine">各依當地交易日和原幣收盤計算，波動取 20 日，回落取 60 日。不同市場的交易日可能不一致，未計股息或匯率。資料未核對時以「—」顯示。</p>
    ${!b?`<p class="sm873-caution">${esc(errorFor(x)||w?.result.issues[0]||byline(x,w))}</p>`:''}
    ${source(w,x)}
  </div>`;
}
function source(v,g){
  if(!v)return '';
  const {history:h,result:r}=v;
  const url=/^https:\/\/(?:www\.twse\.com\.tw|www\.tpex\.org\.tw|www\.nasdaq\.com)\//.test(h.sourceUrl||'')?h.sourceUrl:'';
  const label=esc(h.source||'公開行情');
  return `<div class="sm873-source">${esc(g.symbol)} · ${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:label} · ${r.bars.length} 筆 · ${esc(at(v.loaded))} 取得${h.via==='finmind'?' · 備援來源':''}
    ${r.notes.length?`<p>${esc(r.notes.join(' '))}</p>`:''}</div>`;
}
function storage(){
  return `<div class="sm873-storage sm873-fine">
    <label><input type="checkbox" data-sm873="local" ${SI.optIn()?'checked':''}> 在這台裝置保存收盤價</label>
    <span>最多 8 檔，有效 30 天。保留市場、代號、收盤及來源，取消勾選會清除本機保存。共用裝置請勿啟用。</span>
    ${SI.diskError()?'<strong role="alert">儲存空間無法存取，請檢查裝置或瀏覽器設定。</strong>':''}
  </div>`;
}
/* insert controller */
})(window);
