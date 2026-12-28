// v8.1 Investment workspace. Work from the shared ledger, never a second set of trades.
;(function(root){
 'use strict';
 const list=x=>Array.isArray(x)?x:[],num=x=>Number.isFinite(+x)?+x:0;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:d}):'—';
 const money=x=>Number.isFinite(x)?(x<0?'−':'')+'$'+fmt(Math.abs(x)):'—';
 const pct=n=>Number.isFinite(n)?fmt(n)+'%':'—',quantity=q=>fmt(q,8)+' 股';
 const account=a=>a.account||'主帳戶', label=a=>[a.symbol,a.name].filter(Boolean).join(' ');
 const txLabels={opening:'期初',buy:'買進',sell:'賣出',dividend:'股息',split:'分割'};
 const isDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const today=api=>api.today12?.()||new Date(Date.now()+28800000).toISOString().slice(0,10);
 function book(state,year,until){
   const round=n=>Math.sign(n)*Math.round((Math.abs(n)+Math.abs(n)*Number.EPSILON)*100)/100;
   const p=state.stockPortfolio||{},assets=list(p.assets).map(a=>a.currency==='TWD'?{...a,quoteFx:1}:a);
   const twd=new Set(assets.filter(a=>a.currency==='TWD').map(a=>a.id));
   const transactions=list(p.transactions).filter(t=>t&&isDay(t.date)&&t.date<=until)
    .map(t=>twd.has(t.assetId)?{...t,fx:1}:t)
    .map(t=>t.type==='split'?{...t,quantity:t.ratio||t.quantity}:t);
   const investmentRecords=list(state.investmentRecords).filter(r=>r&&isDay(r.date)&&r.date<=until);
   const result=root.SalaryMatePortfolio.calculate({stockPortfolio:{assets,transactions},investmentRecords},year);
   const invested=new Map();
   for(const t of result.events){
     if(t.type!=='buy'&&t.type!=='opening')continue;
     const c=(num(t.quantity)*num(t.price)+num(t.fee)+num(t.tax))*num(t.fx||(t.asset.currency==='USD'?32.1:1));
     invested.set(t.assetId,(invested.get(t.assetId)||0)+c)
   }
   const old=d=>isDay(d)&&Date.parse(until)-Date.parse(d)>7*86400000;
   for(const h of result.holdings){
     const a=h.asset;
     h.investedTwd=invested.get(a.id)||0;
     h.estimated=h.quantity>0&&!(a.quotePrice>0&&isDay(a.quoteDate)&&a.quoteDate<=until&&(a.currency==='TWD'||a.quoteFx>0&&(!a.quoteFxDate||isDay(a.quoteFxDate)&&a.quoteFxDate<=until)));
     h.stale=h.quantity>0&&!h.estimated&&(old(a.quoteDate)||(a.currency!=='TWD'&&old(a.quoteFxDate)));
     h.marketValueTwd=round(h.estimated?h.costTwd:h.marketValueTwd);
     h.unrealizedTwd=h.estimated?0:h.marketValueTwd-h.costTwd;
     h.roiPct=h.costTwd>0?h.unrealizedTwd/h.costTwd*100:0;
     h.gain=h.realizedTwd+h.unrealizedTwd+h.dividendsTwd;
     h.totalPct=h.investedTwd>0?h.gain/h.investedTwd*100:null
   }
   result.totalMarketValueTwd=round(result.holdings.reduce((s,h)=>s+h.marketValueTwd,0));
   result.totalUnrealizedTwd=result.totalMarketValueTwd-result.totalCostTwd;
   result.totalRoiPct=result.totalCostTwd>0?result.totalUnrealizedTwd/result.totalCostTwd*100:0;
   return result
 }
 const icons={overview:'M4 19V5M4 19h16M7 14l4-5 4 2 5-7',hold:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',search:'M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',div:'M4 5h16v15H4zM4 10h16M8 3v4m8-4v4m-8 8h2m4 0h2',perf:'M4 20h16M6 16v-4m6 4V5m6 11V8'};
 const icon=k=>icons[k]?'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>':'';
 const button=(k,t,id='',attrs='')=>'<button type="button" data-i83="'+k+'" '+(id?'data-a83="'+esc(id)+'" ':'')+attrs+'>'+icon(k)+esc(t)+'</button>';
 const metric=(t,v,n='')=>'<div><small>'+esc(t)+'</small><strong>'+esc(v)+'</strong>'+(n?'<small>'+esc(n)+'</small>':'')+'</div>';
 const grid=(items,c='')=>'<div class="i83-grid '+c+'">'+items.map(x=>metric(...x)).join('')+'</div>';
 const option=(value,name,on)=>'<option value="'+esc(value)+'"'+(on?' selected':'')+'>'+esc(name)+'</option>';
 const select=(k,name,items,current)=>'<label>'+name+'<select name="'+k+'">'+items.map(([v,t])=>option(v,t,v===current)).join('')+'</select></label>';
 const storage='salarymate.invest83.ui';
 function prefs(){try{return JSON.parse(root.localStorage.getItem(storage))||{}}catch{return {}}}
 function savePref(options){try{root.localStorage.setItem(storage,JSON.stringify({...prefs(),...options}))}catch{}}
 const openDetail=(api,id)=>root.SMPortfolio12.open(api,id);
 const digits=(x,f)=>Number.isFinite(x)?f(x):'—';
 function trade(api,id,type,edit=''){
   if(!api.state().stockPortfolio?.assets?.some(a=>a.id===id))return api.toast('找不到這檔標的，請先確認持股。');
   if(root.document.documentElement.hasAttribute('data-private12'))return api.toast('請先顯示金額再登錄交易。');
   api.trade83(id,type,edit)
 }
 function route(api,k,id,d,edit){
   if(!['overview','hold','search','div','perf','detail','buy','sell','dividend','edit','csv'].includes(k))return;
   if(d?.open)d.close();
   if(k==='overview')return overview(api);
   if(k==='hold')return holdings(api);
   if(k==='search')return search(api,id);
   if(k==='div')return root.SMDiv83.open(api);
   if(k==='perf')return root.SMPerf83.open(api);
   if(k==='detail')return openDetail(api,id);
   if(k==='csv'){const el=root.SMPortfolio12.open(api);el.querySelector('[data-pf="csv"]').click();return}
   trade(api,id,k,edit)
 }
 function bind(el,api,d){
   el.addEventListener('click',e=>{
     const b=e.target.closest('[data-i83]');if(!b||!el.contains(b)||b.disabled)return;
     e.stopPropagation();route(api,b.dataset.i83,b.dataset.a83,d,b.dataset.tx83)
   })
 }
 function dialog(api,title,html){
   const d=api.dialog(title,'<section class="i83">'+html+'</section>');
   d.classList.add('i83-modal');const el=d.querySelector('.i83');bind(el,api,d);return el
 }
 function shortcuts(a,sell=true){
   return '<div class="i83-row i83-actions">'+button('buy','買進',a.id)+(sell?button('sell','賣出',a.id):'')+button('dividend','記股息',a.id)+button('detail','明細',a.id)+'</div>'
 }
 function overview(api){
   const now=today(api),b=book(api.state(),api.year(),now),s=root.SMPerf83.summary(api),d=root.SMDiv83.summary(api);
   const active=b.holdings.filter(h=>h.quantity>0).sort((a,b)=>b.marketValueTwd-a.marketValueTwd);
   const warnings=active.filter(h=>h.stale||h.estimated);
   const pending=list(api.state().stockPortfolio?.transactions).filter(t=>t.date>now);
   const daily=active.filter(h=>!h.estimated&&!h.stale&&h.asset.quoteDate===now&&h.asset.quoteChange!=null&&Number.isFinite(+h.asset.quoteChange));
   const movement=daily.reduce((sum,h)=>sum+h.quantity*h.asset.quoteChange*h.fx,0);
   const top=[...b.holdings].filter(h=>h.investedTwd>0).sort((x,y)=>y.gain-x.gain);
   dialog(api,'投資總覽',`<div class="i83-hero"><small>持股市值 · 新台幣 · ${esc(now)}</small><strong>${money(b.totalMarketValueTwd)}</strong>
   <div>${active.length} 筆持倉　成本暫估 ${active.filter(h=>h.estimated).length} 筆　待生效 ${pending.length} 筆</div></div>
   ${grid([['累計買進含期初',money(s.invested)],['累計含息損益',money(s.profit)],['當日股價影響',daily.length?money(movement):'待今日報價',daily.length+'/'+active.length+' 筆有今日漲跌'],['未實現損益',money(s.unrealized)],['已實現損益',money(s.realized)],['實收淨股息',money(s.dividends)],['累計含息報酬',pct(s.roi),'按累計投入'],['年化報酬 XIRR',pct(s.xirr)],['待核對股息',d.dueCount+' 筆',api.year()+' 年']])}
   <p>損益為截至今日的累計值。當日股價影響以現有股數乘當日漲跌及已存匯率，未含盤中交易及匯差。年度分析與歷史曲線可在績效分析查看。</p>
   <div class="i83-row">${button('perf','績效分析')+button('div','股息中心')+button('search','查交易')}</div>
   ${warnings.length?'<h3>報價待更新</h3><p>'+warnings.map(h=>esc(h.asset.symbol)+' · '+(h.estimated?'採成本暫估':'報價或匯率逾 7 天')).join('　')+'</p>':''}
   <h3>持股市值分布</h3>${active.map(h=>`<div class="i83-weight"><div class="i83-line">${button('detail',label(h.asset),h.asset.id)}<b>${money(h.marketValueTwd)}</b></div><div class="i83-line"><small>${esc(account(h.asset))}</small><small>${pct(b.totalMarketValueTwd?h.marketValueTwd*100/b.totalMarketValueTwd:0)}</small></div><div class="i83-gauge"><i style="width:${b.totalMarketValueTwd?h.marketValueTwd*100/b.totalMarketValueTwd:0}%"></i></div></div>`).join('')||'<p>目前沒有持股。可由「券商 CSV」匯入或在投資頁新增標的。</p>'}
   <h3>累計含息損益排行</h3>${top.map(h=>`<div class="i83-line">${button('detail',label(h.asset)+' · '+account(h.asset),h.asset.id)}<b>${money(h.gain)} · ${pct(h.totalPct)}</b></div>`).join('')||'<p>尚無交易</p>'}`)
 }
 const filtered=(a,q)=>[a.symbol,a.name,account(a),a.market].join(' ').toLowerCase().includes(q.toLowerCase().trim());
 function holdings(api){
   const el=dialog(api,'持股管理','<div data-hold83></div>');
   renderHold(el.querySelector('[data-hold83]'),api)
 }
 const fields={quantity:'股數',price:'最新報價',cost:'成本均價',value:'市值',unreal:'未實現',div:'淨股息',gain:'含息損益',pct:'含息報酬'};
 function renderHold(place,api){
   const st=api.state(),rows=book(st,api.year(),today(api)).holdings,pr=prefs();
   const accts=Array.from(new Set(rows.map(h=>account(h.asset))));
   const mode=pr.mode==='list'?'list':'cards',columns=Array.isArray(pr.columns)?pr.columns:Object.keys(fields);
   place.innerHTML=`<div class="i83-line"><h3>持股管理</h3><div class="i83-row"><button type="button" data-mode83="cards">卡片</button><button type="button" data-mode83="list">表格</button></div></div>
   <div class="i83-filter"><label>搜尋標的<input name="symbol" type="search" placeholder="代號、名稱或帳戶"></label>
   ${select('account','券商帳戶',[['','全部帳戶'],...accts.map(x=>[x,x])],'')}
   ${select('market','市場',[['','全部市場'],['TW','台股'],['US','美股'],['fav','自選']],'')}
   ${select('sort','排序',[['value','市值由高到低'],['gain','含息損益'],['pct','含息報酬率'],['symbol','代號'],['quantity','股數']],pr.sort||'value')}</div>
   <div class="i83-line"><label class="i83-check"><input type="checkbox" name="hide" ${pr.hide===false?'':'checked'}>隱藏已出清／零股數</label>
   <details><summary>欄位與漲跌色</summary><div class="i83-row">${Object.entries(fields).map(([k,t])=>'<label class="i83-check"><input name="col" type="checkbox" value="'+k+'" '+(columns.includes(k)?'checked':'')+'>'+t+'</label>').join('')}</div>
   ${select('color','漲跌配色',[['market','台股紅漲、美股綠漲'],['red','紅漲綠跌'],['green','綠漲紅跌']],pr.color||'market')}</details></div>
   <div data-table83></div>`;
   const q=k=>place.querySelector('[name="'+k+'"]'),target=place.querySelector('[data-table83]');
   let layout=mode,page=0;
   const draw=()=>{
     const keys=[...place.querySelectorAll('[name=col]:checked')].map(n=>n.value),sort=q('sort').value,m=q('market').value,color=q('color').value;
     place.querySelectorAll('[data-mode83]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.mode83===layout)));
     const visible=rows.filter(h=>(!q('hide').checked||h.quantity>0)&&filtered(h.asset,q('symbol').value)&&(!q('account').value||q('account').value===account(h.asset))&&(!m||(m==='fav'?h.asset.favorite:h.asset.market===m)));
     const score=h=>({gain:h.gain,pct:h.totalPct??-Infinity,quantity:h.quantity,value:h.marketValueTwd}[sort]);
     visible.sort((a,b)=>sort==='symbol'?String(a.asset.symbol).localeCompare(b.asset.symbol):score(b)-score(a));
     const total=visible.reduce((s,h)=>s+h.marketValueTwd,0);
     const entry=(h,table)=>{
       const a=h.asset,green=color==='green'||(color==='market'&&a.market==='US');
       const name=button('detail',label(a),a.id)+'<small>'+esc(account(a))+' · '+esc(a.currency)+' · '+(h.estimated?'成本暫估':h.stale?'舊報價 '+esc(a.quoteDate):esc(a.quoteDate||'待報價'))+'</small>';
       const values={quantity:quantity(h.quantity),price:a.quotePrice>0?fmt(+a.quotePrice,6):'待報價',cost:fmt(h.avgCost,6),value:money(h.marketValueTwd),unreal:h.estimated?'待報價':money(h.unrealizedTwd),div:money(h.dividendsTwd),gain:money(h.gain),pct:pct(h.totalPct)};
       const cells=keys.map(k=>{const val=k==='unreal'?h.unrealizedTwd:['gain','pct'].includes(k)?h.gain:0;
         const col=val?(val>0===green?'i83-green':'i83-red'):'';
         return table?'<td class="'+col+'">'+values[k]+'</td>':'<div><small>'+fields[k]+'</small><b class="'+col+'">'+values[k]+'</b></div>'
       }).join('');
       return table?'<tr><th>'+name+'</th>'+cells+'</tr>':'<div class="i83-card">'+name+'<div class="i83-fields">'+cells+'</div>'+shortcuts(a,h.quantity>0)+'</div>'
     };
     const table=layout==='list';
     target.innerHTML='<p>'+visible.length+' 筆　篩選市值 '+money(total)+'　'+(root.navigator?.onLine===false?'離線 · ':'')+'按標的名稱查看詳情</p>'+
       (visible.length?(table?'<div class="i83-scroll" tabindex="0" aria-label="持股表格"><table><thead><tr><th>標的</th>'+keys.map(k=>'<th>'+fields[k]+'</th>').join('')+'</tr></thead><tbody>':'<div class="i83-cards">')+visible.slice(page*18,page*18+18).map(h=>entry(h,table)).join('')+(table?'</tbody></table></div>':'</div>'):'<p>沒有符合的標的。取消隱藏可查看零股數標的。</p>')+paginate(visible.length,page,18);
   };
   place.oninput=e=>{if(e.target===q('symbol')){page=0;draw()}};
   place.onchange=e=>{
     if(e.target.name==='col'&&!place.querySelector('[name=col]:checked'))e.target.checked=true;
     page=0;savePref({sort:q('sort').value,hide:q('hide').checked,color:q('color').value,columns:[...place.querySelectorAll('[name=col]:checked')].map(n=>n.value)});draw()
   };
   place.onclick=e=>{
     const b=e.target.closest('button');if(!b)return;
     if(b.dataset.mode83){layout=b.dataset.mode83;savePref({mode:layout});draw()}
     if(b.dataset.page83){page+=Number(b.dataset.page83);draw();target.scrollIntoView?.({block:'nearest'})}
   };
   draw()
 }
 function paginate(n,page,batch){
   if(n<=batch)return '';
   return '<div class="i83-line"><button type="button" data-page83="-1" '+(!page?'disabled':'')+'>上一頁</button><small>'+(page+1)+' / '+Math.ceil(n/batch)+'</small><button type="button" data-page83="1" '+((page+1)*batch>=n?'disabled':'')+'>下一頁</button></div>'
 }


 function search(api,id=''){
   const p=api.state().stockPortfolio||{},assets=list(p.assets),byId=new Map(assets.map(a=>[a.id,a])),accounts=Array.from(new Set(assets.map(account)));
   const rows=list(p.transactions).map(t=>({...t,asset:byId.get(t.assetId)})).reverse().sort((a,b)=>(b.date+' '+(b.time||'')).localeCompare(a.date+' '+(a.time||'')));
   const years=[...new Set([String(api.year()),...rows.map(t=>t.date.slice(0,4))])].sort().reverse();
   const el=dialog(api,'交易搜尋',`<div class="i83-filter"><label>搜尋標的或備註<input type="search" name="q" placeholder="名稱、代號、備註"></label>
   ${select('asset','標的',[['','所有標的'],...assets.map(a=>[a.id,label(a)+' · '+account(a)])],id)}
   ${select('account','帳戶',[['','全部帳戶'],...accounts.map(a=>[a,a])],'')}
   ${select('type','交易類型',[['','全部類型'],...Object.entries(txLabels)],'')}
   ${select('year','年度',[['','歷年'],...years.map(y=>[y,y+' 年'])],'')}
   <label>起日<input type="date" name="from"></label><label>迄日<input type="date" name="to"></label></div>
   <div class="i83-row"><button type="button" data-reset83>重設條件</button><button type="button" data-export83>匯出清單 CSV</button>${button('csv','券商匯入')}</div><div data-results83></div>`);
   const out=el.querySelector('[data-results83]'),get=k=>el.querySelector('[name="'+k+'"]').value.trim().toLowerCase();
   let page=0,filteredRows=[];
   function draw(){
     const q=get('q'),year=get('year'),from=get('from'),to=get('to'),type=get('type'),acct=get('account'),asset=get('asset');
     filteredRows=rows.filter(t=>t.asset&&(!q||filtered(t.asset,q)||String(t.note||'').toLowerCase().includes(q))&&(!asset||String(t.assetId).toLowerCase()===asset)&&(!type||t.type===type)&&(!acct||account(t.asset).toLowerCase()===acct)&&(!year||t.date.startsWith(year+'-'))&&(!from||t.date>=from)&&(!to||t.date<=to));
     const at=today(api);
     out.innerHTML='<p role="status">'+(from&&to&&from>to?'起日不可晚於迄日。':filteredRows.length+' 筆交易 · 由新到舊')+'</p>'+filteredRows.slice(page*25,page*25+25).map(t=>`<div class="i83-tx"><div><small>${esc(t.date+' '+(t.time||''))}　${t.date>at?'待生效 · ':''}${esc(txLabels[t.type]||t.type)}</small>
       ${button('detail',label(t.asset),t.assetId)}<small>${esc(account(t.asset))}　${esc(t.note)}</small></div>
       <div><b>${t.type==='dividend'?money((t.amount-num(t.tax)-num(t.fee))*num(t.fx||1))+' 淨額':t.type==='split'?fmt(+(t.ratio||t.quantity),8)+' 倍':quantity(+t.quantity)+' × '+fmt(+t.price,8)+' '+esc(t.asset.currency)}</b>
       <small>費 ${fmt(num(t.fee),6)}　稅 ${fmt(num(t.tax),6)}　匯率 ${fmt(num(t.fx),6)}</small></div>
       ${button('edit','編輯',t.assetId,'data-tx83="'+esc(t.id)+'"')}</div>`).join('')+paginate(filteredRows.length,page,25);
     el.querySelector('[data-export83]').disabled=!filteredRows.length
   }
   el.oninput=()=>{page=0;draw()};
   el.onchange=()=>{page=0;draw()};
   el.querySelector('[data-reset83]').onclick=()=>{el.querySelectorAll('input,select').forEach(n=>n.value='');page=0;draw()};
   el.onclick=e=>{const btn=e.target.closest('[data-page83]');if(btn){page+=Number(btn.dataset.page83);draw();out.scrollIntoView?.({block:'start'})}};
   el.querySelector('[data-export83]').onclick=()=>{
     if(root.document.documentElement.hasAttribute('data-private12'))return api.toast('請先顯示金額再匯出。');
     const cell=s=>'"'+String(s??'').replace(/^[\s]*[=+@-]/,x=>"'"+x).replaceAll('"','""')+'"';
     const data=[['日期','時間','市場','代號','名稱','帳戶','幣別','交易類型','股數','成交價','股息總額','手續費','交易稅','匯率','備註'],...filteredRows.map(t=>[t.date,t.time,t.asset.market,t.asset.symbol,t.asset.name,account(t.asset),t.asset.currency,txLabels[t.type],t.ratio||t.quantity,t.price,t.amount,t.fee,t.tax,t.fx,t.note])];
     const a=root.document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+data.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='投資交易_'+today(api)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   };
   draw()
 }
 // Use the existing historical price service only after an explicit request.
 function plot(bars,events,avg){
   const rows=bars.filter(b=>isDay(b.date)&&b.close>0&&Number.isFinite(b.close)).slice().sort((a,b)=>a.date.localeCompare(b.date)).slice(-120);
   if(rows.length<2)return '<p>尚無足夠的歷史收盤價。</p>';
   const costs=avg>0?[avg]:[],data=rows.map(b=>b.close).concat(costs),lo=Math.min(...data),hi=Math.max(...data);
   const y=v=>151-(v-lo)/(hi-lo||1)*131,x=i=>12+496*i/(rows.length-1);
   const buys=new Set(events.filter(t=>t.type==='buy').map(t=>t.date)),sales=new Set(events.filter(t=>t.type==='sell'&&!t.invalidSale).map(t=>t.date));
   const graph=rows.map((b,i)=>(i?'L':'M')+x(i)+','+y(b.close)).join(' ');
   const marks=rows.map((b,i)=>(buys.has(b.date)?'<circle cx="'+x(i)+'" cy="'+(y(b.close)+6)+'" r="4" fill="#019581"><title>'+b.date+' 買進</title></circle>':'')+(sales.has(b.date)?'<rect x="'+(x(i)-4)+'" y="'+(y(b.close)-10)+'" width="8" height="8" fill="#d77925"><title>'+b.date+' 賣出</title></rect>':'')).join('');
   return `<svg role="img" aria-label="收盤走勢與交易日期" viewBox="0 0 520 170" class="i83-chart"><path d="${graph}" stroke="currentColor" stroke-width="2.6" fill="none"/>${avg>0?'<path d="M12 '+y(avg)+'H508" stroke="currentColor" stroke-width="1.4" stroke-dasharray="6 4"/>':''}${marks}</svg>
   <div class="i83-line"><small>${rows[0].date} · ${fmt(rows[0].close,5)}</small><small>${rows.at(-1).date} · ${fmt(rows.at(-1).close,5)}</small></div>
   <small>收盤價 · 綠圓買進、橘方賣出（依成交日標在收盤價附近）${avg>0?' · 虛線為期末均價 '+fmt(avg,5):''}</small>`
 }
 function enrich(api,d,box,a,all,y){
   const p=api.state().stockPortfolio,end=[today(api),y+'-12-31'].sort()[0];
   const assets=p.assets.filter(v=>all?v.symbol?.toUpperCase()===a.symbol?.toUpperCase()&&a.market===v.market&&a.currency===v.currency:v.id===a.id),ids=new Set(assets.map(v=>v.id));
   const {holdings:hs,events}=book({stockPortfolio:{assets,transactions:p.transactions.filter(t=>ids.has(t.assetId))}},y,end);
   const sum=k=>hs.reduce((n,h)=>n+h[k],0);
   const invested=sum('investedTwd'),returned=events.reduce((n,t)=>n+(t.type==='sell'&&!t.invalidSale?(t.quantity*t.price-num(t.fee)-num(t.tax))*num(t.fx||1):0),0);
   const gain=sum('gain'),qty=sum('quantity'),avg=qty?sum('costNative')/qty:0,one=assets.length===1;
   const endPrice=a.quotePrice>0&&a.quoteDate&&a.quoteDate<=end?fmt(+a.quotePrice,6)+' '+a.currency:'待報價';
   const target=box.ownerDocument.createElement('div');target.className='i83';
   target.innerHTML=`<div class="i83-line"><b>${esc(label(a))}</b><span>${esc(endPrice)} ${endPrice==='待報價'?'':esc(a.quoteDate)}</span></div>
   ${grid([['買進含期初',money(invested)],['賣出淨回收',money(returned)],['累計淨股息',money(sum('dividendsTwd'))],['原幣均價',qty?fmt(avg,6):'—'],['含息損益',money(gain)],['含息報酬',pct(invested?100*gain/invested:null)]])}
   ${hs.some(h=>h.estimated)?'<small>有部位缺少適用報價，暫以成本估值。</small>':hs.some(h=>h.stale)?'<small>有部位採用逾 7 天的報價或匯率。</small>':''}
   <div class="i83-row">${one?button('buy','買進',a.id)+(qty?button('sell','賣出',a.id):'')+button('dividend','記股息',a.id):''}${button('search','查交易',one?a.id:'')}<button type="button" data-history83>載入收盤走勢</button></div>
   <div data-chart83 aria-live="polite"></div>
   <details><summary>分帳戶成本與歷年股息</summary>${hs.map(h=>'<p>'+esc(account(h.asset))+' · '+quantity(h.quantity)+' · 成本 '+money(h.costTwd)+'</p>').join('')}
   ${Object.entries(events.reduce((r,t)=>{if(t.type==='dividend')r[t.date.slice(0,4)]=(r[t.date.slice(0,4)]||0)+t.divTwd;return r},{})).map(([year,amount])=>'<p>'+esc(year)+' 年淨股息 '+money(amount)+'</p>').join('')}</details>`;
   box.querySelector('.pf-grid')?.after(target);bind(target,api,d);
   const b=target.querySelector('[data-history83]'),chart=target.querySelector('[data-chart83]'),si=root.SalaryMateInsights;
   const render=data=>{chart.innerHTML=plot(list(data?.history?.bars).filter(v=>v.date<=end),events,avg)};
   if(si?.supported(a)){
     const cache=si.cached(a);if(cache)render(cache);
     b.onclick=async()=>{b.disabled=true;chart.textContent='讀取公開行情中…';
       try{const data=await si.load(a,{force:true});if(target.isConnected)render(data)}
       catch{chart.textContent='無法取得收盤價，請檢查連線。交易與成本明細仍可離線查看。'}
       finally{b.disabled=false}}
   }else b.hidden=true;
 }
 function merge(local,incoming,candidate,mode){
   if(['replace','restore'].includes(mode))return;
   const remote=incoming.sm79?.invest83;if(!remote||typeof remote!=='object')return;
   const a=local.sm79?.invest83||{},dest=(candidate.sm79||={}).invest83||={};
   const overwrite=mode==='merge'||mode==='overwrite';
   const union=(l,r,key)=>[...new Map((overwrite?[...list(l),...list(r)]:[...list(r),...list(l)]).filter(x=>x&&typeof x==='object').map(x=>[key(x),x])).values()];
   if(remote.history)dest.history=union(a.history,remote.history,t=>t.date).sort((i,j)=>String(i.date).localeCompare(String(j.date)));
   const l=a.dividends||{},r=remote.dividends;
   if(r)dest.dividends={...l,goals:overwrite?{...l.goals,...r.goals}:{...r.goals,...l.goals},plans:union(l.plans,r.plans,x=>JSON.stringify([x.assetId,x.exDate])),links:union(l.links,r.links,x=>x.txId)}
 }
 function toolbar(main,api){
   const parent=main.querySelector('.n79bar');if(!parent)return;
   const doc=main.ownerDocument,el=doc.createElement('div');el.className='i83 i83-panel';
   const tab=api.view===5?main.querySelector('[data-stock-tab]')?.dataset.stockTab:api.part83();
   const first=tab==='holdings'||tab==='stocks'||tab==='overview';
   const p=api.state().stockPortfolio||{},has=list(p.transactions).length;
   const want=first&&has&&root.matchMedia?.('(max-width: 720px)').matches;
   el.innerHTML=`<div class="i83-nav">${button('overview','投資總覽')+button('hold','持股管理')+button('search','交易搜尋')+button('div','股息中心')+button('perf','績效分析')}</div>
   ${want?'<details class="i83-mobile" '+(prefs().fold?'':'open')+'><summary>手機持股檢視</summary><div data-mobile83></div></details>':''}`;
   if(want){
     const mobile=el.querySelector('details');
     const paint=()=>{if(mobile.open&&!mobile.querySelector('[data-table83]'))renderHold(mobile.querySelector('[data-mobile83]'),api)};
     mobile.ontoggle=()=>{savePref({fold:!mobile.open});paint()};paint()
   }
   parent.prepend(el);bind(el,api,null);
   const filter=main.querySelector('.fin8mini'),tray=parent.querySelector('.tray12');
   if(filter&&tray){for(const b of [...filter.querySelectorAll('button')]){b.onclick=e=>{e.stopPropagation();root.SM8Money.open(api,b.dataset.fin8)};tray.append(b)}filter.remove()}
   if(api.view===5)return;
   // Attach to original elements without interfering with editing buttons.
   const hook=(node,id)=>{
     if(!node||!id||node.closest('button,a,[role="button"]'))return;
     node.classList.add('i83-link');node.tabIndex=0;node.setAttribute('role','button');node.title='開啟個股明細';
     node.onclick=e=>{e.preventDefault();e.stopPropagation();openDetail(api,id)};
     node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();node.click()}}
   };
   if(tab==='transactions'||tab==='dividends'){
     for(const btn of main.querySelectorAll('[data-action="edit-stock-tx-modal"]')){
       const t=p.transactions.find(x=>x.id===btn.dataset.id);
       hook(btn.closest('tr')?.querySelector(tab==='transactions'?'td:nth-child(2) strong':'td:nth-child(2) strong')||btn.closest('.li')?.querySelector('.li-title'),t?.assetId)
     }
   }
   if(tab==='insights'){
     const hs=book(api.state(),api.year(),today(api)).holdings.sort((a,b)=>b.gain-a.gain);
     const nodes=api.view===7?main.querySelectorAll('.list .li .li-title'):main.querySelectorAll('[data-ranking83]');
     nodes.forEach((node,i)=>{const a=hs[i]?.asset;if(a&&node.textContent.includes(a.symbol))hook(node,a.id)})
   }
 }
 function attach(api){
   const mount=api.mount;let timer;
   const queue=()=>{
     clearTimeout(timer);
     if(!list(api.state().stockPortfolio?.transactions).length)return;
     timer=setTimeout(()=>{
       if(root.document.querySelector('dialog[open],.modal-backdrop.open,.modal-overlay.open,.modal-root:not(:empty),#modalRoot:not(:empty)')||root.document.activeElement?.matches('input,textarea,select,[contenteditable]'))return;
       try{root.SMPerf83.capture(api)}catch{api.toast('本日投資快照未儲存，請檢查本機儲存空間。')}
     },1500)
   };
   api.mount=(main,tab,backup)=>{
     mount(main,tab,backup);
     if(!main?.ownerDocument||!main.querySelector)return;
     if(tab==='portfolio'||tab==='investment')toolbar(main,api);
     if(tab==='dashboard'||tab==='portfolio'||tab==='investment')queue()
   };
   if(root.document?.addEventListener){
     root.document.addEventListener('visibilitychange',()=>{if(!root.document.hidden)queue()});
     root.document.addEventListener('close',queue,true);
     root.setInterval?.(()=>{if(!root.document.hidden)queue()},15*60*1000)
   }
 }
 root.SMInvest83=Object.freeze({book,overview,holdings,search,enrich,trade,plot,merge});
 if(root.SM79?.connect){
   const connect=root.SM79.connect;
   root.SM79.connect=function(...args){const api=connect.apply(this,args);attach(api);return api}
 }
 if(root.SM8Sync?.mix){
   const mix=root.SM8Sync.mix;
   root.SM8Sync=Object.freeze({...root.SM8Sync,mix(a,b,c,mode){const out=mix(a,b,c,mode);merge(a,b,c,mode);return out}})
 }
})(window);

