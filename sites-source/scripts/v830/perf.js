// Investment ledger performance, in TWD. All dates are local calendar dates.
;(function(root){
 'use strict';
 const rows=a=>Array.isArray(a)?a:[];
 const day=x=>typeof x==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const pad=n=>String(n).padStart(2,'0'),fmt=n=>n.toLocaleString('zh-TW',{maximumFractionDigits:2});
 const valid=Number.isFinite,round=n=>Math.sign(n)*Math.round((Math.abs(n)+Math.abs(n)*Number.EPSILON)*100)/100;
 const money=n=>valid(n)?(n<0?'−':'')+'$'+fmt(Math.abs(round(n))):'—',pct=n=>valid(n)?fmt(n)+'%':'—';
 function todayOf(api){
   const t=api.today12?.();if(day(t))return t;
   const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
 }
 // Solve XNPV in log(1+r) space, with a 365-day basis. Cash-flow dates
 // already include sale proceeds, net dividends and any final valuation.
 function xirr(flows){
   const map=new Map();
   for(const {date,amount} of flows){
     if(!day(date)||!valid(amount))return null;
     map.set(date,(map.get(date)||0)+amount)
   }
   const data=[...map].filter(([,a])=>Math.abs(a)>1e-8).sort((a,b)=>a[0].localeCompare(b[0]));
   if(data.length<2||data[0][1]>=0||!data.some(([,a])=>a>0))return null;
   let signs=0,last=0;
   const base=Date.parse(data[0][0]),pts=data.map(([date,a])=>{
     if(a*last<0)signs++;last=a;
     return [(Date.parse(date)-base)/31536000000,a]
   });
   const span=pts.at(-1)[0];
   const npv=r=>{
     let total=0;
     for(const [t,n] of pts)total+=n*Math.exp(-r*(t-(r<0?span:0)));
     return total
   };
   // Search for an isolated root. Decline ambiguous, extreme or unbracketed cases.
   let lo=-18,hi=18;
   if(signs>1){
     let bracket=null,v=npv(lo),prev=lo;
     for(let i=1;i<=360;i++){
       const x=i/10-18,f=npv(x);
       if(f===0)continue;
       if(f*v<0){if(bracket)return null;bracket=[prev,x]}
       prev=x;v=f
     }
     if(!bracket)return null;
     [lo,hi]=bracket
   }
   const left=npv(lo),right=npv(hi);
   if(!valid(left)||!valid(right)||left*right>=0)return null;
   for(let i=0;i<68;i++){
     const m=(lo+hi)/2,f=npv(m);
     if(!valid(f))return null;
     if(f===0){lo=hi=m;break}
     if(left*f>0)lo=m;else hi=m
   }
   return Math.expm1((lo+hi)/2)*100
 }
 // A transaction-prefix checksum prevents using obsolete valuations after backfills.
 // Remarks and cosmetic data are intentionally excluded. Not an authentication check.
 const stamp=(num,str)=>{
   for(let i=0;i<str.length;i++)num=Math.imul(num^str.charCodeAt(i),16777619);
   return num>>>0
 };
 function snapshot(api){
   const state=api.state(),today=todayOf(api),p=state.stockPortfolio||{};
   const assets=rows(p.assets),ids=new Map(assets.map(a=>[a.id,a]));
   let invalid=ids.size!==assets.length,estimated=0,stale=0,value=0,fxGain=0;
   const seen=new Set(),transactions=[];
   for(const tx of rows(p.transactions)){
     if(!day(tx?.date)){invalid=true;continue}
     if(tx.date>today)continue;
     const a=ids.get(tx.assetId),type=tx.type;
     if(!a||!['opening','buy','sell','split','dividend'].includes(type)||tx.id&&seen.has(tx.id)){invalid=true;continue}
     if(tx.id)seen.add(tx.id);
     const t={...tx,time:tx.time||'09:30',fx:a.currency==='TWD'?1:+tx.fx,fee:+(tx.fee??0),tax:+(tx.tax??0)};
     if(type==='split')t.quantity=+(tx.ratio||tx.quantity);
     const nonneg=x=>valid(x)&&x>=0;
     if(!nonneg(t.fee)||!nonneg(t.tax)||type!=='split'&&!(valid(t.fx)&&t.fx>0)||
       (type==='dividend'?!nonneg(+t.amount)||+t.amount<t.fee+t.tax:!(valid(+t.quantity)&&+t.quantity>0)||type!=='split'&&!nonneg(+t.price))){
       invalid=true;continue
     }
     transactions.push(t)
   }
   const book=root.SalaryMatePortfolio.calculate({stockPortfolio:{assets,transactions},investmentRecords:[]},+today.slice(0,4));
   const events=book.events.slice().reverse();
   const cash=[],yearMap=new Map(),daily=new Map(),closed=[],lots=[],buyIds=new Set();
   let invested=0,recovered=0,dividends=0,fees=0,hash=2166136261,opening=false;
   for(const t of events){
     const a=t.asset,buy=t.type==='opening'||t.type==='buy',sell=t.type==='sell',div=t.type==='dividend';
     if(t.invalidSale||t.type==='split'&&!(t.balance>0)){invalid=true;continue}
     if(buy)buyIds.add(a.id);
     if(t.type==='opening')opening=true;
     const fee=t.type==='split'?0:(t.fee+t.tax)*t.fx;
     const gross=buy||sell?t.quantity*t.price*t.fx:0;
     const add=buy?gross+fee:0,out=sell?gross-fee:0,net=div?t.divTwd:0;
     const year=t.date.slice(0,4);
     if(!yearMap.has(year))yearMap.set(year,{year,fees:0,dividends:0,realized:0,invested:0,recovered:0,months:{}});
     const annual=yearMap.get(year);
     annual.invested+=add;annual.recovered+=out;annual.dividends+=net;annual.fees+=fee;annual.realized+=t.realized;
     const m=annual.months[+t.date.slice(5,7)]??={flow:0,realized:0,dividends:0};
     m.flow+=out+net-add;m.realized+=t.realized;m.dividends+=net;
     invested+=add;recovered+=out;dividends+=net;fees+=fee;
     if(!daily.has(t.date))daily.set(t.date,{date:t.date,add:0,out:0});
     const r=daily.get(t.date);r.add+=add;r.out+=out+net;
     hash=stamp(hash,JSON.stringify([a.id,a.symbol,a.currency,t.date,t.time,t.type,div?0:+t.quantity,add,out,net,fee,t.type==='split'?0:t.fx]));
     r.stamp=hash.toString(36);
     if(add||out||net)cash.push({date:t.date,amount:out+net-add})
   }
   // Re-evaluate FIFO in original currency to isolate the exchange effect of
   // matched cost at the disposal rate. Currency gains are already in P&L.
   if(assets.some(a=>a.currency!=='TWD')&&transactions.some(t=>t.type==='sell')){
     const native=root.SalaryMatePortfolio.calculate({stockPortfolio:{
       assets:assets.map(a=>({...a,currency:'TWD',quoteFx:1})),
       transactions:transactions.map(t=>({...t,fx:1}))
     },investmentRecords:[]},+today.slice(0,4)).events;
     book.events.forEach((t,i)=>{if(t.type==='sell'&&!t.invalidSale)fxGain+=t.realized-native[i].realized*t.fx})
   }
   for(const h of book.holdings){
     const a=h.asset;
     if(!(h.quantity>0)){
       if(buyIds.has(a.id))closed.push({symbol:a.symbol,account:a.account,profit:h.realizedTwd+h.dividendsTwd});
       continue
     }
     const fx=a.currency==='TWD'?1:a.quoteFx;
     for(const lot of h.lots){
       lots.push({symbol:a.symbol,account:a.account,date:lot.date,qty:lot.qty,days:(Date.parse(today)-Date.parse(lot.date))/86400000})
     }
     const priced=a.quotePrice>0&&day(a.quoteDate)&&a.quoteDate<=today&&fx>0&&
       (a.currency==='TWD'||!a.quoteFxDate||day(a.quoteFxDate)&&a.quoteFxDate<=today);
     if(!priced)estimated++;
     else{
       if(Date.parse(today)-Date.parse(a.quoteDate)>604800000||a.currency!=='TWD'&&a.quoteFxDate&&Date.parse(today)-Date.parse(a.quoteFxDate)>604800000)stale++;
       if(a.currency!=='TWD')fxGain+=h.costNative*fx-h.costTwd
     }
     value+=round(priced?h.quantity*a.quotePrice*fx:h.costTwd)
   }
   const cost=book.totalCostTwd,realized=book.holdings.reduce((n,h)=>n+h.realizedTwd,0);
   if(![value,invested,recovered,fees,dividends,fxGain,cost,realized].every(n=>valid(n)&&Number.isSafeInteger(Math.round(n*100))))invalid=true;
   const point={date:today,value:round(value),invested:round(invested),recovered:round(recovered),dividends:round(dividends),estimated,stale,stamp:hash.toString(36)};
   return {today,point,invalid,estimated,stale,opening,value:point.value,invested,recovered,dividends,fees,fxGain:estimated?null:fxGain,
     cost,realized,closed,lots,daily:[...daily.values()],cash,yearMap,hasTrades:events.length>0}
 }
 const rawHistory=s=>s.sm79?.invest83?.history;
 const active=new WeakSet();
 function capture(api){
   if(!api?.commit||active.has(api)||root.document?.querySelector?.('dialog[open]'))return false;
   active.add(api);
   try{
     const s=api.state(),old=rawHistory(s);
     if(!rows(s.stockPortfolio?.transactions).length||old!=null&&!Array.isArray(old))return false;
     if(root.SalaryMateShell?.fresh8?.()===false)return false;
     if(api.view===5&&root.SalaryMateShell?.completeExport){
       const p=root.SalaryMateShell.completeExport(s)?.stockPortfolio;
       if(rows(p?.transactions).length!==s.stockPortfolio.transactions.length)return false
     }
     const r=snapshot(api);
     if(r.invalid||!r.hasTrades)return false;
     const prev=rows(old).find(h=>h?.date===r.today);
     if(prev&&Object.keys(r.point).every(k=>r.point[k]===prev[k]))return false;
     return api.commit(state=>{
       if(rawHistory(state)!==old)return false;
       const box=state.sm79.invest83??={};
       if(!box||typeof box!=='object'||Array.isArray(box))return false;
       box.history=rows(old).filter(h=>h?.date!==r.today).concat(r.point);
       return true
     })
   }catch{return false}finally{active.delete(api)}
 }


 // Only trust points compatible with the transactions through that date.
 function usable(history,result){
   if(!result.hasTrades||result.invalid)return {history:[],excluded:0};
   const byDay=new Map(),dups=new Set();
   let excluded=0;
   for(const item of rows(history)){
     if(item?.date===result.today)continue;
     if(!day(item?.date)||item.date>result.today||![item.value,item.invested,item.recovered,item.dividends].every(n=>valid(n)&&Math.abs(n)<1e14)||
        item.value<0||item.invested<0||!Number.isSafeInteger(item.estimated)||item.estimated<0){excluded++;continue}
     if(byDay.has(item.date))dups.add(item.date);
     byDay.set(item.date,item)
   }
   const points=[];
   let i=0,previous;
   for(const date of [...byDay.keys()].sort()){
     while(i<result.daily.length&&result.daily[i].date<=date)previous=result.daily[i++];
     const p=byDay.get(date);
     if(dups.has(date)||!previous||previous.stamp!==p.stamp){excluded++;continue}
     points.push(p)
   }
   return {history:points.concat(result.point),excluded}
 }
 // End-of-local-day observations. Purchases are start-of-day capital; sale
 // proceeds and net dividends are end-of-day withdrawals. Do not bridge a
 // day with an unobserved cash flow or a flow lacking its opening valuation.
 function linked(points,daily){
   const empty={twr:null,drawdown:null};
   if(points.length<2||points.some(p=>p.estimated))return empty;
   let cursor=0,wealth=1,peak=1,trough=0,links=0;
   for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i];
     let add=0,out=0;
     while(cursor<daily.length&&daily[cursor].date<=b.date){
       const f=daily[cursor++];
       if(f.date<=a.date||!f.add&&!f.out)continue;
       if(f.date!==b.date||Date.parse(b.date)-Date.parse(a.date)!==86400000)return empty;
       add+=f.add;out+=f.out
     }
     const capital=a.value+add;
     if(capital===0&&b.value===0&&out===0)continue;
     if(!(capital>0)||b.value+out<0)return empty;
     wealth*=((b.value+out)/capital);
     if(!valid(wealth))return empty;
     links++;peak=Math.max(peak,wealth);trough=Math.min(trough,wealth/peak-1)
   }
   return links?{twr:(wealth-1)*100,drawdown:100*trough}:empty
 }
 function summary(api){
   const r=snapshot(api),s=api.state();
   const {history,excluded}=usable(rawHistory(s),r);
   const measured=!r.estimated&&!r.invalid&&r.hasTrades;
   const x=measured?xirr(r.cash.concat({date:r.today,amount:r.value})):null;
   const unrealized=measured?r.value-r.cost:null;
   const profit=measured?r.realized+r.dividends+unrealized:null;
   const byDate=new Map(history.filter(h=>!h.estimated).map(h=>[h.date,h]));
   const years=[];
   if(r.hasTrades){
     const t=+r.today.slice(0,4),start=+r.daily[0]?.date.slice(0,4);
     for(let y=t;y>=start;y--){
       const year=String(y),totals=r.yearMap.get(year)||{year,fees:0,dividends:0,realized:0,invested:0,recovered:0};
       const first=y===start,prev=byDate.get((y-1)+'-12-31'),last=byDate.get(y===t?r.today:year+'-12-31');
       const annual=(first||prev)&&last?last.value-(prev?.value||0)+totals.dividends+totals.recovered-totals.invested:null;
       const months=[],until=y===t?+r.today.slice(5,7):12;
       for(let i=1;i<=until;i++){
         const m=totals.months?.[i]||{flow:0,realized:0,dividends:0};
         const date=new Date(Date.UTC(y,i,0)).toISOString().slice(0,10);
         const before=new Date(Date.UTC(y,i-1,0)).toISOString().slice(0,10);
         const begin=byDate.get(before),finish=byDate.get(date>r.today?r.today:date);
         const known=m.flow!==0||r.daily[0]?.date<=date;
         const change=known&&finish&&(begin||before<r.daily[0]?.date)?finish.value-(begin?.value||0)+m.flow:null;
         months.push({...m,month:i,profit:change})
       }
       const base=(y-1)+'-12-31';
       const period=history.filter(p=>p.date>=base&&p.date<=year+'-12-31');
       const twr=prev&&last?linked(period,r.daily).twr:null;
       years.push({...totals,months,profit:annual,twr})
     }
   }
   return {...r,history,excluded,years,...linked(history,r.daily),xirr:valid(x)?x:null,profit,unrealized,roi:r.invested>0&&measured?profit*100/r.invested:null}
 }
 function since(today,period){
   if(period==='all')return '';
   if(period==='ytd')return today.slice(0,4)+'-01-01';
   const d=new Date(today),n=d.getUTCDate();
   d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-Number(period));
   const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0));
   d.setUTCDate(Math.min(n,last.getUTCDate()));
   return d.toISOString().slice(0,10)
 }
 const periods=[['1','近月'],['3','近季'],['6','半年'],['12','一年'],['ytd','今年'],['all','全部']];
 const modeNames={value:'持股市值',growth:'累計投入與回收',profit:'含息損益',dividends:'實收股息'};
 function plot(points,mode){
   if(!points.length)return '<p>這段期間沒有有效快照。</p>';
   const series={
     value:[['持股市值',p=>p.value],['買入減賣出淨額',p=>p.invested-p.recovered]],
     growth:[['市值加回收與股息',p=>p.value+p.recovered+p.dividends],['累計投入',p=>p.invested]],
     profit:[['含息損益',p=>p.estimated?null:p.value+p.recovered+p.dividends-p.invested]],
     dividends:[['實收股息',p=>p.dividends]]
   }[mode];
   const values=series.map(([name,f])=>points.map(f));
   const validValues=values.flat().filter(valid);
   if(!validValues.length)return '<p>待有效報價齊全後顯示損益。</p>';
   const top=validValues.reduce((a,v)=>Math.max(a,v)),bottom=validValues.reduce((a,v)=>Math.min(a,v));
   const padding=(top-bottom||Math.max(1,Math.abs(top)))*.12;
   const start=Date.parse(points[0].date),span=Date.parse(points.at(-1).date)-start;
   const x=i=>span?Math.round(10+620*(Date.parse(points[i].date)-start)/span):320;
   const y=v=>Math.round(14+165*(top+padding-v)/(top-bottom+padding*2));
   const grid=Array.from({length:5},(_,i)=>'<path class="perf83-grid" d="M2 '+(14+41*i)+'h636"/>').join('');
   const zero=top>0&&bottom<0?'<path class="perf83-zero" d="M2 '+y(0)+'h636"/>':'';
   function line(row,i){
     let path='',dots='',move=true;
     for(let j=0;j<row.length;j++){
       const n=row[j];if(!valid(n)){move=true;continue}
       const px=x(j),py=y(n);
       path+=(move?'M':'L')+px+' '+py;move=false;
       if(row.length<=44||j===0||j===row.length-1||!valid(row[j-1])||!valid(row[j+1])){
         const marker=points[j].estimated&&mode!=='dividends'?' class="perf83-est"':'';
         dots+='<circle'+marker+' cx="'+px+'" cy="'+py+'" r="'+(j===row.length-1?5:3)+'"/>';
       }
     }
     return '<g class="perf83-series'+i+'"><path d="'+path+'"/>'+dots+'</g>'
   }
   return `<div class="perf83-legend">${series.map(([label],i)=>'<span><i class="perf83-key'+i+'"></i>'+label+' <b>'+money(values[i].at(-1))+'</b></span>').join('')}</div>
   <div class="perf83-scale">範圍　${money(bottom)} ～ ${money(top)}</div>
   <svg role="img" aria-label="${modeNames[mode]}，共 ${points.length} 天的快照，金額範圍 ${money(bottom)} 到 ${money(top)}" viewBox="0 0 640 192" preserveAspectRatio="none">${grid}${zero}${values.map(line).join('')}</svg>
   <div class="perf83-axis"><span>${points[0].date}</span><span>${points.length===1?'當日':points.at(-1).date}</span></div>`
 }
 function metric(title,value,note=''){
   return `<div><small>${title}</small><strong>${value}</strong>${note?'<small>'+note+'</small>':''}</div>`
 }
 function open(api){
   if(root.document?.documentElement?.hasAttribute?.('data-private12'))return api.toast('請先顯示金額再查看績效。');
   capture(api);
   const d=api.dialog('投資績效與每日快照','<div class="perf83"></div>');
   const main=d.querySelector('.perf83'),r=summary(api);
   if(r.invalid){main.innerHTML='<p>有遺漏標的、重複、金額或持股數異常的交易，請先核對紀錄。</p>';return d}
   if(!r.hasTrades){main.innerHTML='<p>目前還沒有已成交的投資紀錄。登記交易後，這裡會顯示成本、總損益與每日快照。未來的交易到當日才計入。</p>';return d}
   const e=api.esc,saved=rows(rawHistory(api.state())).some(h=>h?.date===r.today&&h.stamp===r.point.stamp&&h.value===r.value&&h.estimated===r.estimated);
   let period='all',mode='value';
   const button=(attr,key,label)=>`<button type="button" data-${attr}="${key}">${label}</button>`;
   function months(row){
     const size=Math.max(1,...row.months.map(m=>Math.abs(m.profit||0)));
     return '<p>月損益按月底市值變化扣除淨投入並加計股息。缺月末估值時，仍可核對當月已實現與股息。</p>'+
       row.months.map(m=>`<div class="perf83-month">${m.month} 月<span><i class="${m.profit<0?'loss83':''}" style="width:${Math.abs(m.profit||0)/size*100}%"></i></span><b>${money(m.profit)}</b><small>已實現 ${money(m.realized)}　淨股息 ${money(m.dividends)}</small></div>`).join('')
   }
   main.innerHTML=`<section class="perf83-head"><div><small>累計含息損益 · 新台幣</small><strong>${money(r.profit)}</strong>
     <span>${r.estimated?'待報價 · 暫不計報酬':'累計報酬 '+pct(r.roi)}　截至 ${r.today}</span></div><div><small>持股市值${r.estimated?'（含暫估）':''}</small><b>${money(r.value)}</b><small>剩餘成本 ${money(r.cost)}</small></div></section>
     ${r.estimated?'<p class="perf83-note">'+r.estimated+' 檔缺有效報價或匯率，以成本暫估。無法確認的損益與報酬暫不列示。</p>':''}
     ${r.stale?'<p class="perf83-note">'+r.stale+' 檔報價或匯率距今超過 7 天，市值沿用最後已存資料。</p>':''}
     <div class="perf83-metrics">${metric('已實現損益',money(r.realized))}${metric('未實現損益',money(r.unrealized))}${metric('實收股息',money(r.dividends))}
      ${metric('年化報酬 · XIRR',pct(r.xirr),r.xirr==null?'缺有效現金流或估值':'依投入及回收日期')}
      ${metric('其中匯率損益',money(r.fxGain),'已含於買賣與持股損益') + metric('累計費用與稅',money(r.fees),'已從損益扣除')}</div>
     <section class="perf83-chart"><div class="perf83-row"><h3>歷史趨勢</h3><label>指標　<select data-perf-mode>${Object.entries(modeNames).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')}</select></label></div>
     <div class="perf83-tabs">${periods.map(([k,t])=>button('perf-range',k,t)).join('')}</div>
     <div class="perf83-output"></div></section>
     <p>僅在開啟帳本時保留當日最新快照，未開啟的日期不補估。線段只連接已有觀測值。${saved?'':'當日數值尚未存檔。'}${r.excluded?'交易異動或資料異常，已排除 '+r.excluded+' 筆快照。':''}</p>
     <section><h3>年度損益</h3><p>跨年持股需要前一年底與該年底的有效快照，本年度用今日市值。資料不足顯示「—」。</p>
      ${r.years.map(row=>`<details><summary><b>${row.year} 年</b>　含息損益 ${money(row.profit)}</summary><div class="perf83-metrics">${metric('已實現',money(row.realized))+metric('淨股息',money(row.dividends))+metric('費用與稅',money(row.fees))+metric('買入與期初',money(row.invested))+metric('賣出淨額',money(row.recovered))+metric('本年 TWR',pct(row.twr))}</div>${months(row)}</details>`).join('')}</section>
     <details><summary>在庫批次與持有天數 · ${r.lots.length} 筆</summary>
       <p>持有天數以買入或期初登錄日至今日的日曆天數計算，當天為 0 天。</p>
       <div class="perf83-points" data-perf-lots></div></details>
     <details><summary>已出清標的 · ${r.closed.length} 筆</summary>
       ${r.closed.map(c=>`<div class="perf83-row"><span>${e(c.symbol)} · ${e(c.account||'主帳戶')}</span><b>${money(c.profit)}</b></div>`).join('')||'<p>尚無已出清部位。</p>'}</details>
     <details><summary>計算方式與限制</summary>
       <p>統計全部證券帳戶的持股，排除現金餘額、手動被動收入與未來交易。累計含息損益為市值加賣出淨額、實收股息，再扣累計買進和期初成本。累計報酬以累計買進及期初成本為分母，並非年化報酬。</p>
       <p>XIRR 將每次買入視為投入，賣出及股息視為回收，今日持股市值視為最後回收，按實際間隔及每年 365 天換算。短期年化易偏高或偏低。${r.opening?'期初持股以登錄日期及含費成本視為投入，未計登錄日前的報酬。':''}日期不足或無法求得可靠單一解時留白。</p>
       <p>時間加權報酬（TWR）自區間內第一筆快照起算。買入視為日初投入，賣出淨額及實收股息視為日末取回，各段報酬逐段相乘。最大回撤為此累積報酬曲線由高點至後續低點的最大跌幅，僅涵蓋有快照的日期，未捕捉日內變動。缺少資金異動日或前一天的估值時不計。</p>
       <p>匯率影響以原幣成本乘上賣出或估值時與買進時的匯差，含已出清部位。股息直接使用入帳匯率。歷年估值採當時已存行情，可能不是收盤價。</p></details>`;
   const lotBox=main.querySelector('[data-perf-lots]');
   let offset=0;
   function loadLots(){
     lotBox.querySelector('button')?.remove();
     const chunk=r.lots.slice(offset,offset+25);offset+=chunk.length;
     lotBox.insertAdjacentHTML('beforeend',chunk.map(l=>`<div class="perf83-row"><span>${e(l.symbol)} · ${e(l.account||'主帳戶')} · ${l.date}</span><span>${l.qty.toLocaleString('zh-TW',{maximumFractionDigits:8})} 股</span><b>${l.days} 天</b></div>`).join('')+(offset<r.lots.length?button('perf-lots-more','next','更多批次'):''));
     if(offset<r.lots.length)lotBox.querySelector('button').onclick=loadLots
   }
   if(lotBox&&r.lots.length)loadLots();
   function redraw(){
     for(const b of main.querySelectorAll('[data-perf-range]'))b.setAttribute('aria-pressed',String(b.dataset.perfRange===period));
     const lower=since(r.today,period),selected=r.history.filter(p=>p.date>=lower);
     const stats=linked(selected,r.daily),approx=selected.filter(p=>p.estimated).length;
     main.querySelector('.perf83-output').innerHTML=plot(selected,mode)+
       `<div class="perf83-metrics">${metric('區間報酬 · TWR',pct(stats.twr))+metric('最大回撤',pct(stats.drawdown))+metric('快照天數',String(selected.length))}</div>
       <p>${selected.length<2?'至少需要兩天快照才能比較績效。':approx?approx+' 天含成本暫估，暫不計算區間報酬及回撤。':stats.twr===null?'缺少資金異動日的前後估值，或期間沒有可評估的持股。':'區間以首末快照為準。'} </p>
       <details><summary>查看每日快照</summary><div class="perf83-points"></div></details>`;
     const points=main.querySelector('.perf83-points');
     let n=selected.length;
     function more(){
       const slice=selected.slice(Math.max(0,n-25),n).reverse();n=Math.max(0,n-25);
       points.querySelector('button')?.remove();
       points.insertAdjacentHTML('beforeend',slice.map(p=>`<div class="perf83-row"><b>${p.date}</b><span>市值 ${money(p.value)}${p.estimated?'（暫估）':''}</span><span>累計投入 ${money(p.invested)}</span><span>賣出淨額 ${money(p.recovered)}</span><span>淨股息 ${money(p.dividends)}</span></div>`).join('')+(n?button('perf-more','next','較早紀錄'):''));
       if(n)points.querySelector('button').onclick=more
     }
     more()
   }
   main.querySelector('[data-perf-mode]').onchange=ev=>{mode=ev.target.value;redraw()};
   for(const b of main.querySelectorAll('[data-perf-range]'))b.onclick=()=>{period=b.dataset.perfRange;redraw()};
   redraw();return d
 }
 root.SMPerf83=Object.freeze({summary,capture,open,xirr,linked});
})(globalThis);

