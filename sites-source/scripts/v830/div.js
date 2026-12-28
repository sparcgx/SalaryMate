/* Dividend calendar. The transaction ledger remains the only source of actual cash. */
;(function(root){
 'use strict';
 const list=v=>Array.isArray(v)?v:[];
 const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const pad=n=>String(n).padStart(2,'0');
 const day=s=>typeof s==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const gap=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
 const cents=v=>Math.round(v*100),round=v=>cents(v)/100;
 const good=v=>Number.isFinite(v)&&v>=0&&v<=1e12;
 const sum=(rows,f)=>rows.reduce((n,r)=>n+cents(f(r)||0),0)/100;
 const now=api=>api.today12?.()||root.SalaryMateMarket.today();
 const makeId=()=>root.crypto.randomUUID?.()||Array.from(root.crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const key=(aid,ex)=>JSON.stringify([aid,ex]);
 const money=n=>Number.isFinite(n)?(n<0?'−':'')+'$'+Math.abs(round(n)).toLocaleString('zh-TW',{maximumFractionDigits:2}):'待核對';
 const paid=t=>round((+t.amount-(+t.fee||0)-(+t.tax||0))*Number(t.fx));
 const cost=t=>round((t.quantity*t.price+(+t.fee||0)+(+t.tax||0))*Number(t.fx));
 const read=s=>s.sm79?.invest83?.dividends||{};
 const skip=m=>{throw Error(m)};
 const title={forecast:'預估',announce:'已公告',ex:'已除息待收',due:'逾期待核對',posted:'已入帳',future:'已預登'};
 function classify(x,today){
   if(x.tx)return x.date<=today?'posted':'future';
   if(!x.known)return 'forecast';
   if(x.date<today&&x.payKnown)return 'due';
   return x.exDate<=today?'ex':'announce'
 }
 function model(api,yr=+api.year()){
   const today=now(api),s=api.state(),p=s.stockPortfolio||{},d=read(s),assets=list(p.assets),txs=list(p.transactions);
   const asset=new Map(assets.map(a=>[a.id,a])),m=root.SalaryMateMarket;
   const active=txs.filter(t=>asset.has(t.assetId)&&day(t.date)&&t.date<=today);
   const holds=active.filter(t=>t.type!=='dividend').map(t=>t.type==='split'?{...t,quantity:t.ratio||t.quantity}:t);
   const schedule=new Map(),links=new Map(list(d.links).filter(obj).map(r=>[r.txId,r]));
   const warnings=new Set();
   let fc=null;
   try{
     // Rebuild the confirmed schedule without MK's broad receipt suppression.
     // Include actuals on the first pass for customer-configured projections.
     const options={now:today+'T12:00:00+08:00',months:12};
     fc=m.forecast({assets,transactions:active},options);
     const dates=active.length!==holds.length?m.forecast({assets,transactions:holds},options):fc;
     for(const ev of [...fc.events,...fc.due,...dates.events.filter(x=>!x.estimate),...dates.due]){
       if(!day(ev.exDate)||!day(ev.payDate)||!asset.has(ev.assetId)||!(ev.perShare>0))continue;
       const known=!ev.estimate&&!/推算|推估/.test(ev.src||'');
       const fk=key(ev.assetId,ev.exDate);
       if(schedule.has(fk))continue;
       schedule.set(fk,{id:fk,asset:asset.get(ev.assetId),date:ev.payDate,exDate:ev.exDate,payKnown:ev.payKnown,known,
         expected:ev.fx>0?ev.net:null,event:ev});
     }
   }catch{warnings.add('目前無法取得市場配息資料，已保留手動計畫和帳本明細。')}
   for(const x of list(d.plans)){
     if(!x||!asset.has(x.assetId)||!day(x.exDate)||!day(x.date)||!good(x.expected))continue;
     const id=key(x.assetId,x.exDate);
     schedule.set(id,{id,asset:asset.get(x.assetId),date:x.date,exDate:x.exDate,payKnown:!!x.known,known:!!x.known,expected:x.expected,manual:true})
   }
   const rows=[],buys=active.filter(t=>t.type==='buy'),available=new Map(buys.map(t=>[t.id,cost(t)]));
   const divs=txs.filter(t=>t.type==='dividend'&&asset.has(t.assetId)&&day(t.date)).slice();
   const rank=t=>links.has(t.id)?0:t.exDividendDate?1:2;
   divs.sort((a,b)=>rank(a)-rank(b)||a.date.localeCompare(b.date));
   const sightings=new Set();
   for(const t of divs){
     const a=asset.get(t.assetId),l=links.get(t.id),link=l?.assetId===t.assetId?l:null;
     const exDate=day(link?.exDate)?link.exDate:day(t.exDividendDate)?t.exDividendDate:'',net=paid(t);
     if(!good(net)){warnings.add('有股息的金額或匯率不完整，請先檢查交易。');continue}
     const id=key(t.assetId,exDate);
     let match=schedule.get(id);
     if(!exDate&&!link){
       const near=[...schedule.values()].filter(x=>x.asset.id===t.assetId&&x.exDate<=t.date&&Math.abs(gap(x.date,t.date))<=5);
       const exact=near.filter(x=>x.date===t.date);
       if(exact.length===1)match=exact[0];else if(t.date<=today&&near.length===1)match=near[0];
     }
     if(match)schedule.delete(match.id);
     const expected=good(link?.expected)?link.expected:match?.expected??null;
     const stamp=JSON.stringify([t.assetId,t.date,+t.amount]);
     if(sightings.has(stamp))warnings.add('同帳戶有同日同額股息，請核對交易是否重複。');
     sightings.add(stamp);
     let reinvest=0;
     if(link?.buyId){
       const buy=buys.find(b=>b.id===link.buyId&&b.assetId===t.assetId&&b.date>=t.date);
       if(buy&&good(link.reinvest)&&link.reinvest<=net&&link.reinvest<=available.get(buy.id)){
         reinvest=link.reinvest;
         available.set(buy.id,round(available.get(buy.id)-reinvest))
       }else warnings.add('有再投入連結已失效，請重新核對股息與買進紀錄。')
     }
     rows.push({asset:a,tx:t,date:t.date,net,expected,exDate:exDate||match?.exDate||'',diff:expected==null?null:round(net-expected),
       reinvest,link,auto:!!match&&!link&&!exDate,source:match})
   }
   rows.push(...schedule.values());
   for(const x of rows)x.status=classify(x,today);
   rows.sort((a,b)=>a.date.localeCompare(b.date));
   const year=rows.filter(x=>+x.date.slice(0,4)===yr),settled=year.filter(x=>x.status==='posted');
   const goal=good(d.goals?.[yr])?d.goals[yr]:0;
   const received=sum(settled,x=>x.net),expected=sum(year.filter(x=>x.status!=='posted'),x=>x.tx?x.net:x.expected);
   const reinvest=sum(settled,x=>x.reinvest);
   const due=year.filter(x=>x.status==='due');
   const yields=[];
   if(fc)try{
     const book=root.SalaryMatePortfolio.calculate({stockPortfolio:{assets,transactions:holds},investmentRecords:[]},+today.slice(0,4));
     for(const h of book.holdings){
       const e=fc.perAsset.find(z=>z.assetId===h.asset.id);
       if(!e||!e.count||!(e.annualPerShare>0)||!(h.avgCost>0))continue;
       yields.push({asset:h.asset,cost:e.annualPerShare/h.avgCost*100,market:h.asset.quotePrice>0&&day(h.asset.quoteDate)&&h.asset.quoteDate<=today?e.annualPerShare/h.asset.quotePrice*100:null})
     }
   }catch{warnings.add('請檢查持股成本後再試算殖利率。')}
   return {today,rows,year,received,expected,reinvest,goal,dueCount:due.length,assets,buys,yields,warnings:[...warnings]}
 }
 const base=s=>JSON.stringify([s.stockPortfolio,read(s)]);
 function save(api,token,fn){
   if(base(api.state())!==token)skip('交易或對帳資料已變更，請返回後重新確認。');
   if(!api.commit(s=>{
     const i=s.sm79.invest83||={};
     const d=i.dividends||={};
     if(!obj(i)||!obj(d)||d.goals!=null&&!obj(d.goals)||['plans','links'].some(k=>d[k]!=null&&!Array.isArray(d[k])))return false;
     fn(d,s.stockPortfolio)
   }))skip('未能儲存，請檢查帳本狀態。')
 }
 function record(api,token,input,item){
   const a=api.state().stockPortfolio.assets.find(z=>z.id===input.assetId);
   if(!a||item&&a.id!==item.asset.id)skip('請重新選擇帳戶。');
   const {date,amount,fee,tax,fx}=input;
   if(!day(date)||date>now(api)||item?.exDate>date)skip('實際入帳日不可早於除息日或晚於今天。');
   if(![amount,fee,tax,fx].every(good)||amount<=0||fx<=0||fx>1e6||a.currency==='TWD'&&fx!==1||amount<fee+tax||!good(amount*fx))skip('請檢查總額、扣款及匯率。');
   const txs=api.state().stockPortfolio.transactions;
   const same=txs.filter(t=>t.type==='dividend'&&t.assetId===a.id);
   if(same.some(t=>t.date===date&&+t.amount===amount||item?.exDate&&item.exDate===t.exDividendDate))skip('此帳戶已有相符股息，請改核對既有交易。');
   if(item&&list(read(api.state()).links).some(l=>l?.assetId===a.id&&l.exDate===item.exDate&&same.some(t=>t.id===l.txId)))skip('這筆預估已核對。');
   const net=round((amount-fee-tax)*fx);
   if(!input.separate&&list(api.state().investmentRecords).some(t=>t.date===date&&cents(t.amount)===cents(net)))skip('投資收入已有同日同額紀錄，請先核對以免重複計入。');
   if(!input.ack)skip('請先核對並勾選確認。');
   const id=makeId();
   const tx={id,assetId:a.id,date,time:'09:00',type:'dividend',amount,fee,tax,fx,price:0,quantity:0,ratio:1,note:'股息中心核對入帳'};
   if(item?.exDate)tx.exDividendDate=item.exDate;
   save(api,token,(d,p)=>{
     p.transactions.push(tx);
     if(item)(d.links||=[]).push({txId:id,assetId:a.id,exDate:item.exDate,expected:item.expected})
   });
   return tx
 }
 function reconcile(api,token,item,expected,buyId,reinvest){
   const t=item.tx;
   if(!t||t.date>now(api)||expected!==null&&!good(expected)||!good(reinvest))skip('請檢查核對資料。');
   if(buyId||reinvest){
     const txs=api.state().stockPortfolio.transactions;
     const b=txs.find(x=>x.id===buyId&&x.assetId===t.assetId&&x.type==='buy'&&x.date>=t.date&&x.date<=now(api));
     const ids=new Set(txs.filter(x=>x.type==='dividend'&&x.assetId===t.assetId).map(x=>x.id));
     const used=sum(list(read(api.state()).links).filter(x=>x?.buyId===buyId&&x.txId!==t.id&&ids.has(x.txId)),x=>x.reinvest);
     if(!b||!reinvest||reinvest>paid(t)||!good(cost(b))||cents(used+reinvest)>cents(cost(b)))skip('請選擇同帳戶的買進。再投入金額不可超過實收或買進未分配成本。')
   }
   save(api,token,d=>{
     d.links=list(d.links).filter(l=>l?.txId!==t.id);
     d.links.push({txId:t.id,assetId:t.assetId,exDate:item.exDate,expected,buyId,reinvest})
   })
 }
 function plan(api,token,assetId,exDate,date,expected,known,remove=false){
   if(!api.state().stockPortfolio.assets.some(a=>a.id===assetId)||!day(exDate)||!day(date)||date<exDate||!good(expected)||expected<=0)skip('請選擇標的，發放日不可早於除息日，預估淨額須大於零。');
   save(api,token,d=>{
     d.plans=list(d.plans).filter(x=>x?.assetId!==assetId||x.exDate!==exDate);
     if(!remove)d.plans.push({assetId,exDate,date,expected,known})
   })
 }


 function open(api,year=+api.year(),month=+api.month()){
   const d=api.dialog('股息中心','<div class="dv83"></div>');
   const box=d.querySelector('.dv83'),e=api.esc,selector=s=>box.querySelector(s),assetName=a=>e(a.symbol+' '+a.name+' · '+(a.account||'主帳戶'));
   const button=(k,t,extra='')=>`<button type="button" data-dv="${k}" ${extra}>${t}</button>`;
   const tags=['forecast','announce','ex','posted','due','future'];
   let pick='',detail='',limit=20,m,baseline,active=null,busy=false;
   const badge=s=>`<span class="d83tag" data-st="${s}">${title[s]}</span>`;
   const total=(t,v)=>`<div><small>${t}</small><b>${v}</b></div>`;
   const report=msg=>{const line=selector('[role=status]');if(line)line.textContent=msg};
   const jump=()=>{d.scrollTop=0};
   function calendar(){
     const ym=year+'-'+pad(month),marks={};
     const mark=(date,x,ex)=>{
       if(!date?.startsWith(ym))return;
       const n=+date.slice(-2);
       (marks[n]||=[]).push({x,ex})
     };
     for(const x of m.rows){mark(x.date,x,false);if(x.date!==x.exDate)mark(x.exDate,x,true)}
     const days=new Date(Date.UTC(year,month,0)).getUTCDate(),offset=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
     const tiles=Array.from({length:days},(_,i)=>{
       const n=i+1,iso=ym+'-'+pad(n),hits=marks[n]||[];
       const dots=[...new Set(hits.map(r=>r.ex?'ex':r.x.status))].map(s=>`<i data-st="${s}"></i>`).join('');
       return button('day',`<span>${n}</span><small>${dots}</small>`,`data-id="${iso}" aria-label="${iso}，${hits.length} 筆" aria-pressed="${pick===iso}" ${iso===m.today?'aria-current="date"':''}`)
     }).join('');
     return `<div class="d83line"><strong>${year} 年 ${month} 月</strong><div class="d83row">${button('prev','‹','aria-label="上一月"')}${button('now','本月')}${button('next','›','aria-label="下一月"')}</div></div>
       <div class="d83cal">${[...'一二三四五六日'].map(t=>'<small>'+t+'</small>').join('')}${'<i></i>'.repeat(offset)}${tiles}</div>
       <div class="d83key">${tags.map(badge).join('')}</div><small>點選日期查看除息及入帳明細。綠點為實收，除息日另以橙點標記。</small>`
   }
   function row(x){
     const t=x.tx,idx=m.rows.indexOf(x),act=(k,label)=>button(k,label,'data-i="'+idx+'"');
     const pending=t?x.net:x.expected;
     return `<article>
       <div class="d83line"><strong>${assetName(x.asset)}</strong>${badge(x.status)}</div>
       <div class="d83line"><small>${x.exDate?'除息 '+x.exDate+' · ':''}${t?'入帳':x.payKnown?'發放':'估發'} ${x.date}</small><b>${money(pending)}</b></div>
       ${t?`<small>${e(x.asset.currency)} 總額 ${+t.amount} · 費用 ${+t.fee||0} · 稅及扣繳 ${+t.tax||0} · 匯率 ${+t.fx}</small>`:
         x.event?`<small>${e(x.event.src||'市場資料')} · ${e(x.event.shares)} 股 × ${e(x.event.perShare)} ${e(x.asset.currency)} · 預估費稅 ${money(x.event.nhi+x.event.fee+x.event.tax)}</small>`:'<small>手動預計淨額</small>'}
       ${x.auto?'<small>依帳戶及相近日期暫配，請核對。</small>':''}
       ${x.status==='posted'&&x.expected!=null?`<small>預估 ${money(x.expected)} · 實收差額 ${x.diff>0?'+':''}${money(x.diff)}</small>`:''}
       ${x.reinvest?`<small>連結買進 · 再投入 ${money(x.reinvest)}</small>`:''}
       <div class="d83row">${t?(x.status==='posted'?act('link','核對／再投入'):''):((x.exDate<=m.today?act('post','核對入帳'):'')+(x.manual?act('edit','調整預估')+act('remove','移除預估'):''))}</div></article>`
   }
   function paint(msg=''){
     active=null;
     m=model(api,year);baseline=base(api.state());
     const ym=year+'-'+pad(month),yr=m.year;
     const totals=Array.from({length:12},(_,i)=>{
       const rows=yr.filter(x=>+x.date.slice(5,7)===i+1);
       return {a:sum(rows.filter(x=>x.status==='posted'),x=>x.net),b:sum(rows.filter(x=>x.status!=='posted'),x=>x.tx?x.net:x.expected)}
     });
     const peak=Math.max(...totals.map(t=>t.a+t.b),1),pct=m.goal?Math.min(100,100*m.received/m.goal):0;
     const graph=totals.map(({a,b},i)=>button('month',`<span class="d83track"><i style="height:${100*b/peak}%"></i><i style="height:${100*a/peak}%"></i></span>${i+1}`,`data-i="${i+1}" aria-pressed="${i+1===month}" aria-label="${i+1}月 實收 ${money(a)} 待收 ${money(b)}"`)).join('');
     const visible=m.rows.filter(x=>detail==='due'?x.status==='due'&&yr.includes(x):pick?x.date===pick||x.exDate===pick:x.date.startsWith(ym)||x.exDate?.startsWith(ym));
     const upcoming=m.rows.filter(x=>!x.tx&&x.date>=m.today&&gap(x.date,m.today)<=14);
     const yld=m.yields.map(v=>`<div class="d83line"><span>${assetName(v.asset)}</span><b>${v.cost.toFixed(2)}% ／ ${v.market==null?'待報價':v.market.toFixed(2)+'%'}</b></div>`).join('');
     box.innerHTML=`<div class="d83line"><div class="d83row">${button('yp','‹','aria-label="上一年"')}<strong>${year} 年</strong>${button('yn','›','aria-label="下一年"')}</div>${button('goal',m.goal?'調整目標':'設定目標')}</div>
       <div class="d83hero"><div class="d83metrics">${total('全年實收淨額',money(m.received))}${total('尚待入帳估計',money(m.expected))}${total('已再投入',money(m.reinvest))}</div>
       ${m.goal?`<progress max="100" value="${pct}"></progress><small>目標 ${money(m.goal)} · 已達 ${(100*m.received/m.goal).toFixed(1)}% · ${m.received>=m.goal?'已達標':'尚差 '+money(m.goal-m.received)}</small>`:''}
       <div class="d83plot">${graph}</div><small>新台幣 · 深色為實收，淺色為待收估計。僅統計持股現金股息。</small></div>
       <div class="d83row">${button('add','＋ 實收股息','class="d83go"')}${button('plan','＋ 預計配息')}${button('fetch','更新公告')}</div>
       <div role="status" aria-live="polite">${e(msg)}</div>
       ${m.dueCount?button('due','逾期待核對 '+m.dueCount+' 筆 · 查看全年','class="d83warn"'):''}
       ${upcoming.length?`<small>近期發放 · 14 天內有 ${upcoming.length} 筆，最近為 ${upcoming[0].date} ${assetName(upcoming[0].asset)}</small>`:''}
       ${m.warnings.map(w=>'<small>'+e(w)+'</small>').join('')}
       <div class="d83cols"><div class="d83block">${calendar()}</div>
       <div class="d83block"><div class="d83line"><strong>${detail==='due'?'全年逾期':pick||month+' 月'} · ${visible.length} 筆</strong>${pick||detail?button('all','全月'):''}</div>
       <small>${month} 月實收 ${money(totals[month-1].a)} · 待收 ${money(totals[month-1].b)}</small>
       ${visible.slice(0,limit).map(row).join('')||'<p>此區間尚無股息紀錄。可更新公告或新增預計配息。</p>'}
       ${visible.length>limit?button('more','顯示更多'):''}</div></div>
       <details><summary>預估殖利率 · 成本／市價</summary><small>按未來 12 個月預估每股現金股息除以目前的每股成本或市價。僅採市場模組之估算，不含手動單筆預計淨額。</small>${yld||'<small>尚無足夠的配息與持股成本資料。</small>'}</details>
       <small>沿用配息預估設定與本機快取，涵蓋往後 12 個月及最近 60 天已發放的公告。自訂預估及實收依帳本顯示。缺少匯率的估計不計入總額。核對後只新增一筆股息交易，現金流會自動帶入。</small>`;
   }
   function editor(k,x){
     if(!m.assets.length&&k!=='goal'){report('請先在投資頁建立股票或 ETF 標的。');return}
     active={k,x};
     const a=x?.asset||m.assets[0],v=x?.event?root.SalaryMateMarket.toTransaction(x.event):{};
     const amount=(label,name,value='',step='0.01')=>`<label>${label}<input name="${name}" type="number" min="0" step="${step}" value="${e(value)}" inputmode="decimal"></label>`;
     const date=(label,name,t)=>`<label>${label}<input name="${name}" type="date" required value="${t}"></label>`;
     const choose=`<label>標的與帳戶<select name="asset" ${x?'disabled':''}>${m.assets.map(z=>`<option value="${e(z.id)}" ${z===a?'selected':''}>${assetName(z)} · ${e(z.currency)}</option>`).join('')}</select></label>`;
     let body='',label='儲存',options=[];
     if(k==='goal')body=amount(year+' 年實收淨額目標（新台幣，填 0 取消）','goal',m.goal||'');
     else if(k==='link'){
       const buys=m.buys.filter(t=>t.assetId===a.id&&t.date>=x.date);
       options=m.rows.filter(r=>!r.tx&&r.asset.id===a.id&&r.exDate<=x.date);
       const match=!x.tx.exDividendDate&&(x.exDate||options.length)?`<label>對應配息<select name="match"><option value="">不連結預計配息</option>${x.exDate?'<option selected value="current">目前對應 · 除息 '+x.exDate+'</option>':''}${options.map((r,i)=>'<option value="'+i+'">除息 '+r.exDate+' · 發放 '+r.date+' · '+money(r.expected)+'</option>').join('')}</select></label>`:'';
       body=`<h3>${assetName(a)} · 實收 ${money(x.net)}</h3>${match}${amount('預估淨額（台幣，選填）','expected',x.expected??'')}
        <small>僅連結同帳戶已買進的這檔標的，不新增交易，也不會自動下單。</small>
        <label>再投入的買進<select name="buy"><option value="">未連結</option>${buys.map((b,i)=>`<option value="${e(b.id)}" ${x.link?.buyId===b.id?'selected':''}>${i+1} · ${b.date} ${e(b.time)} · ${+b.quantity} 股 · ${money(cost(b))}</option>`).join('')}</select></label>
        ${amount('已再投入金額（台幣）','reinvest',x.reinvest||0)}`;
     }else if(k==='remove'){
       body=`<p>移除 ${assetName(a)} ${x.exDate} 的手動預估？實收交易會保留，原有市場公告可再次顯示。</p>`;
       label='確認移除'
     }else if(k==='plan'||k==='edit'){
       const value=x?.exDate||pick||year+'-'+pad(month)+'-15';
       body=choose+`<div class="d83fields">${date('除息日','exDate',value)}${date('發放日','date',x?.date||value)}</div>
       ${amount('預估實收淨額（台幣）','expected',x?.expected??'')}
       <label class="d83check"><input name="known" type="checkbox" ${x?.known?'checked':''}>已公告除息日及發放日</label>
       <small>同帳戶同除息日的手動預估優先顯示。此項不列入實收。</small>`
     }else{
       body=choose+date('實際入帳日','date',x?.date<=m.today?x.date:pick&&pick<=m.today?pick:m.today)+
         `<div class="d83fields">${amount('股息總額（原幣）','amount',v.amount??'','any')}${amount('費用（原幣）','fee',v.fee??0,'any')}${amount('稅與扣繳（原幣）','tax',v.tax??0,'any')}${amount('台幣匯率','fx',v.fx||a.quoteFx||'','any')}</div>
         <b data-dv-net></b>
         <label class="d83check" data-dv-separate hidden><input type="checkbox" name="separate">投資收入已有同日同額紀錄。我已確認兩筆收入不同。</label>
         <label class="d83check"><input type="checkbox" name="ack">我已核對帳戶、入帳日、費稅與實收，確認新增一筆股息。</label>`;
       label='確認入帳'
     }
     box.innerHTML=`<form>${body}<div role="status"></div><div class="d83row">${button('cancel','返回')}<button type="submit" class="d83go" data-dv="save">${label}</button></div></form>`;
     const f=selector('form'),field=name=>f.elements.namedItem(name);
     if(k==='edit')field('exDate').readOnly=true;
     if(field('match'))field('match').onchange=ev=>{
       const selection=ev.target.value;
       field('expected').value=selection==='current'?x.expected??'':options[selection]?.expected??''
     };
     if(field('amount')){
       const calc=()=>{
         const z=m.assets.find(b=>b.id===field('asset').value);
         field('fx').readOnly=z?.currency==='TWD';
         if(field('fx').readOnly)field('fx').value='1';
         const n=round((+field('amount').value- Number(field('fee').value)-Number(field('tax').value))*Number(field('fx').value));
         const separate=selector('[data-dv-separate]');
         separate.hidden=!list(api.state().investmentRecords).some(t=>t.date===field('date').value&&cents(t.amount)===cents(n));
         field('separate').checked=false;
         selector('[data-dv-net]').textContent='實收 '+money(n)+(x?.expected!=null?' · 預估 '+money(x.expected)+' · 差額 '+money(n-x.expected):'')
       };
       f.oninput=ev=>{
         if(ev.target===field('ack')||ev.target===field('separate'))return;
         if(ev.target===field('asset'))field('fx').value=m.assets.find(b=>b.id===field('asset').value)?.quoteFx||'';
         field('ack').checked=false;calc()
       };calc()
     }
     f.onsubmit=ev=>{
       ev.preventDefault();ev.stopPropagation();
       if(!active||busy||!d.open)return;
       const val=n=>field(n).value,num=n=>val(n)===''?NaN:Number(val(n));
       busy=true;
       try{
         let result='已儲存';
         if(k==='goal'){
           const g=num('goal');if(!good(g))skip('請填寫有效目標。');
           save(api,baseline,r=>{(r.goals||={})[year]=g})
         }else if(k==='link'){
           const exDate=!field('match')||val('match')==='current'?x.exDate:options[val('match')]?.exDate||'';
           reconcile(api,baseline,{...x,exDate},val('expected')===''?null:num('expected'),val('buy'),num('reinvest'))
         }
         else if(k==='remove')plan(api,baseline,a.id,x.exDate,x.date,x.expected,x.known,true);
         else if(k==='edit'||k==='plan'){
           if(k==='plan'&&list(read(api.state()).plans).some(r=>r?.assetId===val('asset')&&r.exDate===val('exDate')))skip('已有同日手動預估，請點「調整預估」。');
           plan(api,baseline,val('asset'),val('exDate'),val('date'),num('expected'),field('known').checked)
         }else{
           record(api,baseline,{assetId:val('asset'),date:val('date'),amount:num('amount'),fee:num('fee'),tax:num('tax'),fx:num('fx'),ack:field('ack').checked,separate:field('separate').checked},x);
           result='已新增股息，現金流會自動帶入。'
         }
         if(field('date')){year=+val('date').slice(0,4);month=+val('date').slice(5,7)}
         pick=detail='';paint(result);jump()
       }catch(err){report(err.message)}finally{busy=false}
     };jump()
   }
   box.onclick=async ev=>{
     const b=ev.target.closest('button[data-dv]');if(!b||busy)return;
     const k=b.dataset.dv,i=+b.dataset.i;
     if(k==='save')return;
     if(['plan','goal','add','link','post','remove','edit'].includes(k)){editor(k,m.rows[i]);return}
     if(k==='fetch'){
       if(!m.assets.length){report('請先新增標的。');return}
       busy=true;b.disabled=true;report('正在更新配息公告…');
       try{const r=await root.SalaryMateMarket.fetchDividends(m.assets,{force:true});if(d.open)paint(r.errors.length?'部分公告尚無法更新，保留可用資料。':'已更新配息公告。')}
       catch{report('無法取得公告，已保留原有資料。')}
       finally{busy=false;b.disabled=false}return
     }
     if(k==='more'){limit+=20;paint();return}
     if(k==='day'){pick=pick===b.dataset.id?'':b.dataset.id;detail='';paint();return}
     pick=detail='';limit=20;
     if(k==='due')detail='due';
     if(k==='prev')month--;if(k==='next')month++;
     if(k==='yp')year--;if(k==='yn')year++;
     if(k==='month')month=i;
     if(k==='now'){year=+m.today.slice(0,4);month=+m.today.slice(5,7)}
     if(month<1){month=12;year--}if(month>12){month=1;year++}
     if(year<1900){year=1900;month=1}if(year>2199){year=2199;month=12}
     paint();if(k==='cancel')jump()
   };
   paint();return d
 }
 root.SMDiv83=Object.freeze({open,model,summary(api){const {received,expected,dueCount,goal}=model(api);return {received,expected,dueCount,goal}},record,plan,reconcile,base})
})(window);

