// Per-account cash ledger. All trade amounts remain in the asset's settlement currency.
// See TWSE trading/holiday, SEC 2024-62, DTC 23034-25. Broker-confirmed dates take precedence.
;(function(root){
 'use strict';
 const day=s=>typeof s==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const today=api=>api.today12?.()||root.SalaryMateMarket.today();
 const list=x=>Array.isArray(x)?x:[],obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const acct=a=>String(a.account||'主帳戶'),ccy=a=>a.currency||'TWD';
 const currencies=['TWD','USD','JPY','HKD','EUR'];
 const valid=x=>Number.isFinite(x)&&Math.abs(x)<=1e13;
 const cents=x=>Math.sign(x)*Math.round(Math.abs(x)*(1+Number.EPSILON)*100);
 const num=(x,n=2)=>Number.isFinite(x)?x.toLocaleString('zh-TW',{maximumFractionDigits:n}):'—';
 const key=(...v)=>JSON.stringify(v);
 const raw=s=>s.sm79?.invest87?.brokers;
 const base=s=>JSON.stringify([s.stockPortfolio,raw(s)]);
 const fail=msg=>{throw Error(msg)};
 const names={opening:'日初現金',cash:'資金異動',settle:'交割日期',check:'券商對帳',buy:'買進',sell:'賣出',dividend:'股息'};
 const fixed=new Set(['2026-02-12','2026-02-13','2027-02-02','2027-02-03']);
 const twClosed=new Set('01-01 02-04 02-05 02-08 02-09 02-10 03-01 04-05 04-06 04-30 06-09 09-15 09-28 10-11 10-25 12-24 12-31'.split(' '));
 function estimate(trade,market){
   if(!day(trade))return '';
   if(!['TW','US'].includes(market))return '';
   let n=market==='TW'||trade<'2024-05-28'?2:1;
   for(let i=1;i<=30;i++){
     const d=new Date(Date.parse(trade)+i*86400000),wd=d.getUTCDay(),iso=d.toISOString().slice(0,10),md=iso.slice(5);
     if(wd===0||wd===6)continue;
     if(market==='TW'&&fixed.has(iso)){if(!--n)return iso;continue}
     if(market==='TW'&&iso.startsWith('2027-')&&twClosed.has(md))continue;
     if(market==='US'&&(md==='11-11'||(wd===1&&md==='11-12')||(wd===1&&md>='10-08'&&md<='10-14')))continue;
     let closed=false;
     try{closed=root.SalaryMateInsights?.dayInfo?.(market,iso)?.closed}catch{}
     if(closed||md==='01-01'||md==='12-25')continue;
     if(!--n)return iso
   }
   return ''
 }
 const identity=r=>r.kind==='cash'?r.id:r.kind==='settle'?key('settle',r.txId):key(r.kind,r.account,r.currency,r.date,r.assetId||'');
 function remap(records,m={}){
   const out={};
   for(const r of Object.values(records||{})){
     if(!obj(r))continue;
     const row={...r,account:m.account?.(r.account)??r.account};
     if(r.txId)row.txId=m.tx?.(r.txId)??r.txId;
     if(r.assetId)row.assetId=m.asset?.(r.assetId)??r.assetId;
     if(r.kind==='cash'&&row.account!==r.account)row.id=key('cash',row.account,r.id);
     row.id=identity(row);
     if(typeof row.id==='string'&&row.id!=='__proto__')out[row.id]=row
   }
   return out
 }
 function model(api,scope='',asOf=today(api)){
   const state=api.state(),p=state.stockPortfolio||{};
   if(!day(asOf)||asOf>today(api))fail('請選擇今天或更早的日期。');
   const byAsset=new Map(list(p.assets).map(a=>[a.id,a])),accounts=new Set([...byAsset.values()].map(acct));
   const warnings=new Set(),rows=[],settled=new Map(),funds=new Map(),ledger=[],groups=new Map(),statements=[];
   const pocket=(name,cur)=>{
     const k=key(name,cur);
     if(!funds.has(k))funds.set(k,{account:name,currency:cur,flows:[],in:0,out:0,unknown:0});
     return funds.get(k)
   };
   function accepts(account){return !scope||scope===account}
   for(const [id,r] of Object.entries(raw(state)||{})){
     if(!obj(r)||!['cash','opening','settle','check'].includes(r.kind)||!day(r.date)||typeof r.account!=='string'||!r.account.trim()||!currencies.includes(r.currency)||id!==r.id||id!==identity(r)||!valid(r.amount)){
       warnings.add('有未能識別的券商設定，已略過。');continue
     }
     accounts.add(r.account);
     if(!accepts(r.account))continue;
     rows.push(r);
     const f=pocket(r.account,r.currency);
     if(r.kind==='settle')settled.set(r.txId,r);
     if(r.date>asOf)continue;
     if(r.kind==='opening'&&(!f.start||r.date>f.start.date))f.start=r;
     if(r.kind==='cash')f.flows.push({date:r.date,cash:cents(r.amount)});
     if(r.kind==='check')statements.push(r)
   }
   for(const name of accounts)if(accepts(name))for(const c of ['TWD','USD'])pocket(name,c);
   const book=root.SMInvest83.book(state,+asOf.slice(0,4),asOf);
   const calendar=new Map();
   for(const t of book.events){
     const a=t.asset,account=acct(a),currency=ccy(a);
     if(!accepts(account)||!['buy','sell','dividend'].includes(t.type))continue;
     const f=pocket(account,currency);
     const fees=Number(t.fee??0)+Number(t.tax??0);
     const gross=t.type==='dividend'?Number(t.amount):t.price*t.quantity;
     const cash=cents((t.type==='buy'?-gross:gross)-fees);
     if(t.invalidSale||!Number.isSafeInteger(cash)||gross<0||fees<0){
       warnings.add('有賣超或無效金額，請核對交易。');f.unknown++;continue
     }
     const override=settled.get(t.id);
     const manual=override&&override.account===account&&override.currency===currency&&override.date>=t.date&&override.assetId===a.id&&override.tradeDate===t.date&&override.tradeType===t.type;
     if(manual)settled.delete(t.id);
     const index=key(a.market,t.date);
     if(!manual&&t.type!=='dividend'&&!calendar.has(index))calendar.set(index,estimate(t.date,a.market));
     const date=manual?override.date:t.type==='dividend'?t.date:calendar.get(index);
     const line={account,currency,tx:t,cash,date,manual:!!manual};
     ledger.push(line);
     if(!date)f.unknown++;
     else if(date>asOf)f[cash<0?'out':'in']+=Math.abs(cash);
     else f.flows.push(line)
   }
   for(const r of settled.values())if(r.tradeDate<=asOf)warnings.add('部分手動交割日與原交易不符，已停止採用。');
   const totals=new Map();
   for(const f of funds.values()){
     const net=f.flows.reduce((n,x)=>!f.start||x.date>=f.start.date?n+x.cash:n,0);
     f.activity=net/100;f.balance=f.start&&!f.unknown?(cents(f.start.amount)+net)/100:null;
     f.in/=100;f.out/=100;
     f.after=f.balance===null?null:(cents(f.balance)+cents(f.in)-cents(f.out))/100;
     if(f.unknown)warnings.add('有交易缺少交割日或金額，相關餘額暫停計算。');
     if(!f.start&&!f.flows.length&&!f.unknown&&!f.in&&!f.out)continue;
     const row=totals.get(f.currency)||{currency:f.currency,in:0,out:0,balance:0,missing:0};
     row.in+=f.in;row.out+=f.out;
     if(f.balance===null)row.missing++;
     else row.balance+=f.balance;
     totals.set(f.currency,row)
   }
   let value=0,cost=0,estimated=0,stale=0,realized=0;
   const held=new Map();
   for(const h of book.holdings){
     const a=h.asset;
     if(!accepts(acct(a)))continue;
     held.set(a.id,h);realized+=h.realizedTwd;
     if(!h.quantity)continue;
     const k=key(a.market,a.symbol.toUpperCase(),ccy(a));
     const g=groups.get(k)||{asset:a,parts:[],quantity:0,cost:0,value:0};
     g.parts.push(h);g.quantity+=h.quantity;g.cost+=h.costTwd;g.value+=h.marketValueTwd;
     groups.set(k,g);
     value+=h.marketValueTwd;cost+=h.costTwd;estimated+=+h.estimated;stale+=+h.stale
   }
   for(const [i,r] of statements.entries()){
     const h=held.get(r.assetId),f=funds.get(key(r.account,r.currency));
     const expected=r.assetId?h&&acct(h.asset)===r.account&&ccy(h.asset)===r.currency&&r.date===asOf?h.quantity:null:r.date===asOf?f?.balance:null;
     const delta=expected==null?null:+(r.amount-expected).toFixed(r.assetId?8:2);
     statements[i]={...r,expected,delta}
   }
   return {accounts:[...accounts].sort(),asOf,scope,totals:[...totals.values()],funds:[...funds.values()],rows,warnings:[...warnings],statements,
    groups:[...groups.values()].sort((a,b)=>b.value-a.value),ledger:ledger.sort((a,b)=>(b.date||'9999').localeCompare(a.date||'9999')),value,cost,estimated,stale,realized}
 }


 function save(api,baseline,form,remove=false){
   const s=api.state(),p=s.stockPortfolio||{};
   if(!form.ack)fail('請先核對並勾選確認。');
   if(base(s)!==baseline||root.SalaryMateShell?.fresh8?.()===false)fail('帳本已變動，請重新開啟後再試。');
   if(raw(s)!=null&&!obj(raw(s)))fail('券商設定異常，請檢查備份。');
   const old=raw(s)||{};
   let row;
   if(remove){
     if(!Object.hasOwn(old,form.id))fail('找不到這筆紀錄。');
   }else{
     const kind=form.kind;
     if(!['opening','cash','settle','check'].includes(kind))fail('請選擇紀錄類型。');
     row={kind,account:String(form.account||'').trim(),currency:form.currency,date:form.date,amount:Number(form.amount),note:String(form.note||'').trim().slice(0,120)};
     if(!day(row.date)||kind!=='settle'&&row.date>today(api))fail('請核對日期，現金與對帳日期不能晚於今天。');
     if(kind==='settle'){
       const t=list(p.transactions).find(t=>t.id===form.txId);
       const a=t&&list(p.assets).find(a=>a.id===t.assetId);
       if(!a||t.date>today(api)||!['buy','sell'].includes(t.type)||row.date<t.date)fail('交割日不能早於成交日。');
       Object.assign(row,{account:acct(a),currency:ccy(a),assetId:a.id,txId:t.id,tradeDate:t.date,tradeType:t.type,amount:0})
     }else{
       if(!row.account||row.account.length>120||!currencies.includes(row.currency))fail('請填寫券商帳戶與幣別。');
       if(!String(form.amount??'').trim()||!valid(row.amount))fail('請輸入有效金額或股數。');
       if(kind==='check'&&form.assetId){
         const a=list(p.assets).find(a=>a.id===form.assetId);
         if(!a||acct(a)!==row.account||ccy(a)!==row.currency||row.amount<0)fail('請核對持股、帳戶、幣別及實際股數。');
         row.assetId=a.id
       }
       if(!Number.isFinite(row.amount)||+row.amount.toFixed(row.assetId?8:2)!==row.amount)fail(row.assetId?'股數至多八位小數。':'金額至多兩位小數。');
       if(kind==='cash'){
         if(!row.amount)fail('資金異動不能為零。');
         row.id='cash-'+(root.crypto.randomUUID?.()||Array.from(root.crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join(''));
       }
       if(kind==='check'){
         const m=model(api,row.account,row.date);
         if(row.assetId)row.expectedAtSave=m.groups.flatMap(g=>g.parts).find(h=>h.asset.id===row.assetId)?.quantity??0;
         else row.expectedAtSave=m.funds.find(f=>f.currency===row.currency)?.balance;
         if(row.expectedAtSave==null)fail('請先登記該幣別的日初現金，並確認沒有待補的交割日。');
       }
     }
     row.id=identity(row);
   }
   if(!api.commit(state=>{
     if(base(state)!==baseline)return false;
     const x=state.sm79.invest87??={};
     if(!obj(x))return false;
     const records=x.brokers??={};
     if(remove)delete records[form.id];
     else records[row.id]=row;
     return true
   }))fail('未能儲存。請重新開啟後核對帳本。');
   return row
 }
 function open(api){
   if(root.document?.documentElement?.hasAttribute?.('data-private12'))return api.toast('請先顯示金額再檢視券商帳戶。');
   const d=api.dialog('券商帳戶與交割','<div class="br87"></div>'),el=d.querySelector('.br87'),e=api.esc;
   let scope='',at=today(api),tab='funds',limit=20,m,baseline,active;
   const find=s=>el.querySelector(s);
   const tell=t=>{find('[role=status]').textContent=t};
   const opt=(v,l,on=false)=>'<option value="'+e(v)+'"'+(on?' selected':'')+'>'+e(l)+'</option>';
   const btn=(k,l,x='')=>'<button type="button" data-br="'+k+'" '+x+'>'+l+'</button>';
   const stat=(t,v)=>'<div><small>'+e(t)+'</small><b>'+e(v)+'</b></div>';
   const name=a=>e([a.symbol,a.name].filter(Boolean).join(' '));
   const line=(l,r)=>'<div class="br-line"><span>'+l+'</span><b>'+r+'</b></div>';
   const more=n=>n>limit?btn('more','顯示更多 · 尚有 '+(n-limit)+' 筆'):'';
   const sorted=(items)=>items.slice().sort((a,b)=>b.date.localeCompare(a.date));
   function holdings(){
     return '<small>同市場、代號及幣別合併顯示。先按帳戶計算先進先出成本，再加總新台幣金額。點選標的展開各帳戶。</small>'+
       (m.groups.length?m.groups.slice(0,limit).map(g=>`<details><summary>${name(g.asset)} · ${num(g.quantity,8)} 股 · ${g.parts.length} 戶</summary>
       ${line('總成本',num(g.cost))}${line('總市值',num(g.value))}
       ${g.parts.map(h=>`<article>${line(e(acct(h.asset)),num(h.quantity,8)+' 股')}<small>成本 ${num(h.costTwd)} · 市值 ${num(h.marketValueTwd)}${h.estimated?'（成本暫估）':h.stale?'（舊報價）':''}</small><small>剩餘批次 ${h.lots.length} 筆 · 原幣均價 ${e(ccy(h.asset))} ${num(h.avgCost,6)}</small></article>`).join('')}</details>`).join('')+more(m.groups.length):'<p>目前沒有持股。</p>')
   }
   function funds(){
     const actual=m.funds.filter(f=>f.start||f.flows.length||f.out||f.in||f.unknown);
     return `<small>以下按原幣分列，僅供核對，不會重複加到個人資產。日初現金以所選日期當天或之前最近一筆為準，計入起算當天起的資金異動、交割款及實收股息。</small>
       ${actual.slice(0,limit).map(f=>`<article>${line(e(f.account)+' · '+e(f.currency),f.balance==null?'餘額待核對':num(f.balance))}
        <small>${f.start?e(f.start.date)+' 日初 '+num(f.start.amount):'尚無日初現金'} · ${f.start?'期間':'已知'}淨變動 ${num(f.activity)}</small>
        <div class="br-stats">${stat('待收',num(f.in))}${stat('待付',num(f.out))}${stat('交割後預估',num(f.after))}</div>
        ${f.after<0?'<small class="br-warn">依目前估算，交割後餘額不足。</small>':''}</article>`).join('')||'<p>先登記券商帳戶的日初現金，再核對交割後餘額。也可以在投資頁新增有帳戶名稱的標的。</p>'}
        ${more(actual.length)}`
   }
   function schedule(){
     const pending=m.ledger.filter(x=>!x.date||x.date>at).reverse(),history=m.ledger.filter(x=>x.date&&x.date<=at);
     const rows=pending.concat(history);
     return `<small>成交日按市場當地日期計。台股普通交易以 T+2、美股自 2024/05/28 起以 T+1 試算。排除週末並參考可用的市場日曆，交易日與銀行交割日可能不同，請按券商帳單更正。股息採入帳日。</small>
       <h3>待交割或待補日期 ${pending.length} 筆</h3>${rows.slice(0,limit).map((r,i)=>`${i===pending.length?'<h3>已到期與股息</h3>':''}
       <article>${line(name(r.tx.asset),e(r.currency)+' '+num(r.cash/100))}
        <small>${e(r.account)} · ${e(r.tx.date)} ${names[r.tx.type]} ${r.tx.type==='dividend'?'':num(+r.tx.quantity,8)+' 股'}</small>
        ${r.tx.type==='dividend'?'':`<div class="br-line"><span>${r.date?(r.manual?'指定 ':'估計 ')+e(r.date):'待補交割日'}</span>${btn('settle','更正交割日','data-id="'+e(r.tx.id)+'"')}</div>`}
       </article>`).join('')}${more(rows.length)}`
   }
   function journal(){
     const rows=sorted(m.rows.filter(r=>tab==='checks'?r.kind==='check':r.kind!=='check'));
     const byAsset=new Map(list(api.state().stockPortfolio?.assets).map(a=>[a.id,a]));
     const byId=new Map(m.statements.map(s=>[s.id,s]));
     return (tab==='checks'?'<small>差異為券商數字減帳本數字。其他日期顯示儲存時的差異；切換至對帳日可按目前帳本重算。</small>':'<small>此處只管理手動紀錄。移除指定交割日會恢復原估算，不會刪除原交易。</small>')+
       (rows.slice(0,limit).map(r=>{
         const a=byAsset.get(r.assetId),n=r.kind==='check'&&r.assetId?8:2,check=byId.get(r.id);
         const actual=at===r.date?check?.expected:r.expectedAtSave;
         const delta=actual==null?null:+(r.amount-actual).toFixed(n);
         return `<article>${line(e(r.account)+' · '+names[r.kind],r.kind==='settle'?'':num(r.amount,n)+(r.assetId?' 股':' '+e(r.currency)))}
          <small>${e(r.date)} ${r.assetId?(a?name(a):'原標的已移除'):''} ${e(r.note||'')}</small>
          ${r.kind==='check'?line((at===r.date?'重算':'當時')+'帳本 '+num(actual,n),'<span class="'+(delta?'br-warn':'')+'">差異 '+num(delta,n)+'</span>'):''}
          <div class="br-line">${r.date<=today(api)&&r.date!==at?btn('asof','看當日','data-date="'+e(r.date)+'"'):''}${btn('remove','移除','data-id="'+e(r.id)+'"')}</div>
         </article>`
       }).join('')||'<p>尚無紀錄。</p>')+more(rows.length)
   }


   function paint(message=''){
     active=null;m=model(api,scope,at);baseline=base(api.state());
     const map={funds:'資金',hold:'持股',schedule:'交割',checks:'對帳',journal:'紀錄'};
     el.innerHTML=`<div class="br-pair"><label>券商帳戶<select name="scope">${opt('','全部帳戶')}${m.accounts.map(a=>opt(a,a,a===scope)).join('')}</select></label>
       <label>截至當天日終<input name="at" type="date" max="${today(api)}" value="${at}"></label></div>
       <div class="br-hero"><small>持股市值 · 新台幣</small><strong>$${num(m.value)}</strong>
       <small>持股成本 ${num(m.cost)} · 累計已實現 ${num(m.realized)}</small>
       ${m.estimated||m.stale?`<small>${m.estimated} 筆成本暫估 · ${m.stale} 筆舊報價</small>`:''}
       ${m.totals.map(f=>`<div class="br-total">${line(e(f.currency)+' 現金',f.missing?'餘額待核對':num(f.balance))}<small>待收 ${num(f.in)} · 待付 ${num(f.out)}${f.missing?' · '+f.missing+' 戶未完成設定':''}</small></div>`).join('')}</div>
       <div class="br-actions">${btn('opening','日初現金')}${btn('cash','資金異動')}${btn('check','新增對帳')}</div>
       <div role="status" aria-live="polite">${e(message)}</div>
       ${m.warnings.map(t=>'<small class="br-warn">'+e(t)+'</small>').join('')}
       <div class="br-tabs">${Object.entries(map).map(([k,l])=>btn(k,l,'aria-pressed="'+(k===tab)+'"')).join('')}</div>
       ${tab==='funds'?funds():tab==='hold'?holdings():tab==='schedule'?schedule():journal()}`
   }
   function editor(kind,id){
     const rm=kind==='remove',manual=kind==='settle',check=kind==='check';
     const tx=manual?m.ledger.find(r=>r.tx.id===id):null;
     const record=rm?m.rows.find(r=>r.id===id):null;
     const account=scope||m.accounts[0]||'主帳戶';
     const options=m.accounts.map(a=>opt(a,a,a===account)).join('');
     const choices=currencies.map(c=>opt(c,c,c==='TWD')).join('');
     const type=check?'券商對帳':rm?'移除紀錄':names[kind];
     if((rm&&!record)||(manual&&!tx))return;
     if((check||kind==='cash')&&!m.accounts.length){tell('請先登記帳戶的日初現金。');return}
     active={kind,id};
     el.innerHTML=`<h3>${type}</h3>
      <form novalidate>
        ${rm?`<p>移除 ${e(record.date)} ${e(record.account)} 的${names[record.kind]}？原始交易仍會保留。</p>`:manual?`<p>${e(tx.account)} · ${name(tx.tx.asset)} · ${tx.tx.date} ${names[tx.tx.type]} ${e(tx.currency)} ${num(tx.cash/100)}</p>
          <label>實際交割日<input type="date" name="date" min="${tx.tx.date}" value="${tx.date||''}"></label>`:`
        <div class="br-pair"><label>券商帳戶${kind==='opening'?`<input name="account" maxlength="120" value="${e(account)}" list="accounts87"><datalist id="accounts87">${options}</datalist>`:`<select name="account">${options}</select>`}</label>
        <label>幣別<select name="currency">${choices}</select></label></div>
        ${check?'<label>核對項目<select name="assetId"></select></label>':''}
        <div class="br-pair"><label>日期<input type="date" name="date" max="${today(api)}" value="${at}"></label>
        <label><span data-amount-label>${kind==='opening'?'日初現金餘額':check?'券商日終現金':'異動金額'}</span><input type="number" step="any" name="amount" placeholder="0.00"></label></div>
        <small>${kind==='opening'?'帳戶名稱須與持股中的券商帳戶完全一致。填入當天所有異動及交割前的餘額，後續以最近一次日初資料起算。':kind==='cash'?'存入記正數，提領記負數。買賣交割與實收股息已自動列入，請勿重複登記。':'可核對日終現金或成交庫存股數。差額只作紀錄，不會改寫交易或餘額。'}</small>`}
        ${rm?'':'<label>備註（選填）<input name="note" maxlength="120"></label>'}
        <small data-preview></small>
        <label class="br-ack"><input type="checkbox" name="ack">${rm?'我已確認移除這筆紀錄。':'我已核對帳戶及內容，確認儲存。'}</label>
        <div role="status" aria-live="polite"></div>
        <div class="br-actions">${btn('cancel','取消')}${btn('save',rm?'確認移除':'確認儲存','class="br-go"')}</div>
      </form>`;
     const form=find('form'),field=k=>form.elements.namedItem(k),assets=list(api.state().stockPortfolio?.assets);
     const renderAssets=()=>{
       if(!check)return;
       const hs=assets.filter(a=>acct(a)===field('account').value&&ccy(a)===field('currency').value);
       field('assetId').innerHTML=opt('','現金餘額')+hs.map(a=>opt(a.id,a.symbol+' '+a.name+' · 股數')).join('')
     };
     const values=()=>{
       const value=k=>field(k)?.value;
       return {kind,id,txId:manual?id:'',date:value('date'),account:value('account'),currency:value('currency'),assetId:value('assetId'),amount:value('amount'),note:value('note'),ack:field('ack').checked}
     };
     const update=()=>{
       const r=values(),out=find('[data-preview]');
       if(rm)return;
       out.textContent=Object.hasOwn(raw(api.state())||{},identity(r))?'已存在相同項目，儲存會取代該筆紀錄。':'';
       if(check){
         find('[data-amount-label]').textContent=r.assetId?'券商股數':'券商日終現金';
         if(day(r.date)&&r.date<=today(api)){
           const test=r.date===at&&(!scope||scope===r.account)?m:model(api,r.account,r.date);
           const have=r.assetId?test.groups.flatMap(g=>g.parts).find(h=>h.asset.id===r.assetId)?.quantity??0:test.funds.find(f=>f.currency===r.currency&&f.account===r.account)?.balance;
           out.textContent+=have==null?'請先設定日初現金並核對交割日。':'帳本 '+num(have,8)+(r.amount!==''?' · 差異 '+num(+r.amount-have,r.assetId?8:2):'')
         }
       }
     };
     form.oninput=ev=>{
       if(ev.target===field('ack'))return;
       field('ack').checked=false;
       if(ev.target===field('account')||ev.target===field('currency'))renderAssets();
       update()
     };
     form.onsubmit=ev=>ev.preventDefault();
     active.values=values;renderAssets();update();d.scrollTop=0
   }
   el.addEventListener('change',ev=>{
     if(active)return;
     const t=ev.target;
     if(t.name==='scope')scope=t.value;
     else if(t.name==='at'){
       if(!day(t.value)||t.value>today(api)){t.value=at;tell('請選擇今天或更早的日期。');return}
       at=t.value
     }else return;
     limit=20;paint()
   });
   el.addEventListener('click',ev=>{
     const b=ev.target.closest('[data-br]');if(!b||!el.contains(b))return;
     const k=b.dataset.br;
     try{
       if(active){
         if(k==='cancel'){paint();return}
         if(k!=='save')return;
         const remove=active.kind==='remove';
         const row=save(api,baseline,active.values(),remove);
         if(row){
           if(scope)scope=row.account;
           if(row.kind!=='settle')at=row.date;
           tab=row.kind==='check'?'checks':row.kind==='settle'?'schedule':'funds'
         }else if(scope)scope='';
         paint(remove?'已移除紀錄。':'已儲存。');d.scrollTop=0;return
       }
       if(['opening','cash','check','remove','settle'].includes(k)){editor(k,b.dataset.id);return}
       if(k==='more')limit+=30;
       else{
         limit=20;
         if(k==='asof')at=b.dataset.date;
         else if(['funds','hold','checks','schedule','journal'].includes(k))tab=k;
         else return
       }
       paint()
     }catch(err){tell(err.message||'請核對輸入內容。')}
   });
   paint();return d
 }
 root.SMBrokers87=Object.freeze({open,model,estimate,save,base,remap});
})(window);

