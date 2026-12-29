/* Read-only portfolio checks and local quote alerts. No timers, feeds or orders. */
;(function(root){
 'use strict';
 const list=x=>Array.isArray(x)?x:[];
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const day=s=>typeof s==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const age=(today,d)=>day(d)?(Date.parse(today)-Date.parse(d))/86400000:NaN;
 const numeric=x=>x!==null&&x!==''&&typeof x!=='boolean'&&Number.isFinite(+x);
 const positive=x=>numeric(x)&&+x>0;
 const fmt=(n,d=2)=>Number(n).toLocaleString('zh-TW',{maximumFractionDigits:d});
 const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const symbol=a=>[a.symbol,a.name].filter(Boolean).join(' ')||'未命名標的';
 const label=a=>symbol(a)+' · '+(a.account||'主帳戶');
 const defaults={concentration:30,deviation:5,stale:7};
 const names={above:'報價達到或高於',below:'報價跌至或低於',up:'漲幅達到',down:'跌幅達到'};
 const levels={critical:'優先檢查',review:'待核對',notice:'提醒'};
 const cats={transaction:'交易',quote:'報價與匯率',price:'到價與漲跌',weight:'集中度',dividend:'股息',plan:'定期定額',allocation:'配置偏離'};
 const destinations={hold:'檢視持股',search:'查交易',div:'核對股息',plans:'查看計畫',allocation:'查看配置',rules:'管理條件'};
 const byPct=k=>k==='up'||k==='down';
 const condition=(r,a)=>names[r.kind]+' '+fmt(r.value,8)+(byPct(r.kind)?'%':' '+(a?.currency||''));
 const read=s=>s.sm79?.invest87?.alerts;
 const token=s=>JSON.stringify(read(s)??[]);
 const validConfig=r=>['concentration','deviation'].every(k=>positive(r?.[k])&&+r[k]<=100)&&Number.isInteger(r?.stale)&&r.stale>=0&&r.stale<=365;
 const validRule=r=>obj(r)&&typeof r.id==='string'&&r.id&&typeof r.assetId==='string'&&Object.hasOwn(names,r.kind)&&positive(r.value)&&+r.value<=(r.kind==='down'?100:1e12);
 const fail=t=>{throw Error(t)};
 function save(api,before,op,data={}){
   const state=api.state(),source=read(state);
   if(before!==token(state))fail('條件已變更，請返回清單後重新確認。');
   if(source!=null&&!Array.isArray(source))fail('提醒設定格式不完整，請先檢查備份。');
   const rows=list(source).slice();
   if(op==='settings'){
     const cfg={id:'settings',concentration:+data.concentration,deviation:+data.deviation,stale:+data.stale};
     if(!validConfig(cfg)||!numeric(data.stale))fail('比例和偏離門檻須大於 0 且不超過 100。報價期限請填 0 至 365 的整數。');
     const i=rows.findIndex(x=>x?.id==='settings');
     if(i<0)rows.push(cfg);else rows[i]={...rows[i],...cfg}
   }else{
     const id=data.id,i=rows.findIndex(r=>r?.id===id),old=rows[i];
     if(op!=='add'&&(!id||id==='settings'||!old))fail('找不到條件，請重新確認。');
     if(op==='remove')rows.splice(i,1);
     else if(op==='toggle')rows[i]={...old,enabled:old.enabled===false};
     else if(op==='add'||op==='edit'){
       const a=list(state.stockPortfolio?.assets).find(x=>x?.id===data.assetId);
       if(!a)fail('請先選擇有效的標的。');
       const row={...(op==='edit'?old:{}),id:op==='edit'?id:root.crypto.randomUUID?.()||[...root.crypto.getRandomValues(new Uint8Array(16))].join('-'),
         assetId:a.id,kind:data.kind,value:+data.value,enabled:op==='add'||old.enabled!==false};
       if(!validRule(row))fail('條件須填寫正數，跌幅不可超過 100%。');
       if(rows.some(r=>r?.assetId===row.assetId&&r.id!==row.id&&r.kind===row.kind&&+r.value===row.value))fail('相同的提醒條件已存在。');
       if(op==='edit')rows[i]=row;else rows.push(row)
     }else fail('無法辨識此項操作。')
   }
   if(!api.commit(s=>{
     if(token(s)!==before)return false;
     s.sm79||={};const ext=s.sm79.invest87||={};
     if(!obj(ext))return false;
     ext.alerts=rows;return true
   }))fail('未能儲存提醒，請重新載入再試一次。')
 }
 function summary(api){
   const s=api.state(),p=s.stockPortfolio||{},today=api.today12?.()||root.SalaryMateMarket.today();
   const all=list(read(s)),stored=all.find(x=>x?.id==='settings');
   const cfg=validConfig(stored)?{concentration:+stored.concentration,deviation:+stored.deviation,stale:stored.stale}:{...defaults};
   const rules=all.filter(r=>r?.id!=='settings'&&validRule(r)),items=[],counts={critical:0,review:0,notice:0};
   const emit=(level,kind,title,detail,route)=>{items.push({level,kind,title,detail,route});counts[level]++};
   if((read(s)!=null&&!Array.isArray(read(s)))||stored&&!validConfig(stored)||all.length!==rules.length+(stored?1:0))
     emit('review','price','提醒設定不完整','請檢查提醒條件與門檻。無法辨識的設定暫不使用。','rules');
   const assets=list(p.assets).filter(a=>a&&a.id);
   const byId=new Map(assets.map(a=>[a.id,a])),txs=list(p.transactions);
   const watched=new Set(rules.filter(r=>r.enabled!==false).map(r=>r.assetId));
   const ids=new Set(),valid=[];let damaged=assets.length!==list(p.assets).length||assets.length!==byId.size;
   if(damaged)emit('critical','transaction','標的識別碼重複或缺漏','請檢查持股與券商帳戶。','hold');
   let future=false;
   for(const t of txs){
     const a=byId.get(t?.assetId),type=t?.type,fee=t?.fee??0,tax=t?.tax??0;
     const reason=!a?'找不到交易標的':!t.id||ids.has(t.id)?'交易識別碼缺漏或重複':!day(t.date)?'無效的成交日':
       !['buy','opening','sell','split','dividend'].includes(type)?'無效的交易類別':
       t.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)?'無效的成交時間':
       !numeric(fee)||!numeric(tax)||fee<0||tax<0?'費用或稅額有誤':
       type==='split'?(!positive(t.ratio||t.quantity)||+fee||+tax?'分割比例或費稅有誤':''):
       a.currency!=='TWD'&&!positive(t.fx)?'缺少交易匯率':
       type==='dividend'?(!numeric(t.amount)||+t.amount<+fee+(+tax)?'股息或扣繳金額有誤':''):
       !positive(t.quantity)||!numeric(t.price)||+t.price<0?'股數或成交價有誤':'';
     if(reason){
       damaged=true;
       emit('critical','transaction',reason,[t?.date,a?label(a):t?.assetId].filter(Boolean).join(' · ')||'請檢查匯入紀錄。','search');
       continue
     }
     ids.add(t.id);valid.push(t);if(t.date>today)future=true
   }
   const portfolio={stockPortfolio:{assets,transactions:valid}};
   const b=root.SMInvest83.book(portfolio,+today.slice(0,4),today);
   const events=future?root.SMInvest83.book(portfolio,+today.slice(0,4),'2199-12-31').events:b.events;
   for(const t of events){
     if(!t.invalidSale&&!(t.type==='split'&&!(t.balance>0)))continue;
     const planned=t.date>today;if(!planned)damaged=true;
     emit(planned?'review':'critical','transaction',(planned?'預登交易 · ':'')+(t.invalidSale?'賣出庫存不足':'分割時沒有持股'),
       label(t.asset)+' · '+t.date+(t.invalidSale?' · 賣出 '+fmt(t.quantity,8)+' 股，庫存 '+fmt(t.balance,8)+' 股':''),'search')
   }
   const groups=new Map(),fresh=new Set();let stale=false,estimated=false;
   for(const h of b.holdings){
     const a=h.asset,held=h.quantity>0;
     if(!held&&!watched.has(a.id))continue;
     const why=(date,value,unit)=>{
       const days=age(today,date);
       if(!positive(value))return '缺少'+unit;
       if(!Number.isFinite(days))return unit+'日期不明';
       if(days<0)return unit+'日期在未來';
       return days>cfg.stale?unit+'已過 '+days+' 天':''
     };
     const price=why(a.quoteDate,a.quotePrice,'報價'),fx=held&&a.currency!=='TWD'?why(a.quoteFxDate,a.quoteFx,'匯率'):'';
     if(price||fx){
       if(held)stale=true;
       emit('review','quote',label(a),[price,fx,price&&watched.has(a.id)?'暫停判斷到價與漲跌':''].filter(Boolean).join(' · '),'hold')
     }
     if(!price)fresh.add(a.id);
     if(!held)continue;
     if(h.estimated)estimated=true;
     const key=JSON.stringify([a.market,String(a.symbol||a.id).trim().toUpperCase(),a.currency]);
     const group=groups.get(key)||{label:symbol(a),value:0};
     group.value+=h.marketValueTwd;groups.set(key,group)
   }
   for(const r of rules){
     if(r.enabled===false)continue;
     const a=byId.get(r.assetId);
     if(!a){emit('review','price','提醒標的已不存在','請編輯或刪除此條件。','rules');continue}
     if(!fresh.has(a.id))continue;
     const pc=a.quoteChangePercent;
     const daily=numeric(pc)&&+pc!==0?+pc:numeric(a.quoteChange)&&a.quotePrice-a.quoteChange>0?100*a.quoteChange/(a.quotePrice-a.quoteChange):null;
     const val=byPct(r.kind)?daily:+a.quotePrice;
     if(!Number.isFinite(val))continue;
     if((r.kind==='down'?-val:r.kind==='below'?-val:val)>=(r.kind==='below'?-r.value:+r.value)){
       emit('notice','price',label(a)+' · '+condition(r,a),a.quoteDate+' · 報價 '+fmt(a.quotePrice,8)+' '+a.currency+(byPct(r.kind)?' · 漲跌幅 '+fmt(daily)+'%':''),'hold')
     }
   }
   const weights=estimated||damaged||!(b.totalMarketValueTwd>0)?[]:
     [...groups.values()].map(x=>({label:x.label,pct:100*x.value/b.totalMarketValueTwd})).sort((a,b)=>b.pct-a.pct);
   for(const x of weights){
     if(x.pct>cfg.concentration)emit('review','weight',x.label+' · 占 '+fmt(x.pct)+'%','跨帳戶合計市值超過 '+cfg.concentration+'% 門檻'+(stale?'，含待更新行情':''),'allocation')
   }
   try{
     const dividends=root.SMDiv83.model(api);
     for(const x of dividends.rows){
       const name=label(x.asset),days=age(today,x.date);
       if(x.status==='due'||days===0&&x.known&&x.payKnown&&!x.tx)
         emit('review','dividend',name+' · '+(days?'股息逾期':'今日預計入帳'),x.date+' · 尚未核對實收金額','div');
       else if(x.status==='posted'&&x.auto)
         emit('review','dividend',name+' · 股息待核對',x.date+' · 依相近日期暫配，請核對實收。','div');
       else if(x.status==='posted'&&days>=0&&days<7)
         emit('notice','dividend',name+' · 已記股息',x.date+' · 實收 NT$'+fmt(x.net)+(x.diff?' · 較預估差 NT$'+fmt(x.diff):''),'div');
       else if(days<0&&days>=-7&&(x.status==='future'||x.known&&x.payKnown))
         emit('notice','dividend',name+' · '+(x.tx?'已預登股息':'即將發放股息'),x.date+' · 尚未列入已收金額','div')
     }
     for(const warning of dividends.warnings)emit('review','dividend','配息資料待核對',warning,'div')
   }catch{emit('review','dividend','配息檢查未完成','請核對股息與持股紀錄。','div')}
   try{
     const plan=root.SMAllocation87.summary(api);
     for(const r of list(plan.due)){
       const elapsed=age(today,r.date);
       if(!(elapsed>=-7))continue;
       emit(elapsed>=0?'review':'notice','plan',r.label+' · '+(elapsed>0?'逾期未核對':elapsed===0?'今日定期定額':'即將定期定額'),r.date+(positive(r.amount)?' · 預計投入 NT$'+fmt(r.amount):''),'plans')
     }
     if(!estimated&&!damaged)for(const row of list(plan.deviations)){
       const gap=row.actual-row.target;
       if(Number.isFinite(gap)&&Math.abs(gap)>=cfg.deviation)
         emit('review','allocation',row.label+' · '+(gap>0?'高於':'低於')+'目標 '+fmt(Math.abs(gap))+' 個百分點','目前 '+fmt(row.actual)+'% · 目標 '+fmt(row.target)+'%'+(stale?' · 含待更新行情':''),'allocation')
     }
   }catch{emit('review','plan','投資計畫檢查未完成','請檢查定期定額和配置設定。','plans')}
   const priority=Object.keys(levels);
   items.sort((x,y)=>priority.indexOf(x.level)-priority.indexOf(y.level));
   return {items,count:items.length,counts,weights,estimated,damaged,stale,today,cfg,assets,rules}
 }

 function open(api){
   if(root.document?.documentElement?.hasAttribute?.('data-private12'))return api.toast('請先顯示金額再查看投資提醒。');
   const d=api.dialog('智慧提醒與投資風險','<div class="risk87"></div>');
   const body=d.querySelector('.risk87');
   const btn=(action,text,props='')=>'<button type="button" data-risk87="'+action+'" '+props+'>'+esc(text)+'</button>';
   const opt=(key,name,on)=>'<option value="'+esc(key)+'" '+(on?'selected':'')+'>'+esc(name)+'</option>';
   const num=(name,title,value)=>'<label>'+esc(title)+'<input type="number" inputmode="decimal" name="'+name+'" min="0" step="any" required value="'+esc(value)+'"></label>';
   const filters={all:'全部類別',...cats};
   const heading=(text,back='home')=>'<div class="risk87-line"><strong>'+esc(text)+'</strong>'+btn(back,'返回')+'</div>';
   let selected='all',limit=20,before,m,index=-1,active='',byId;
   function set(html,notice=''){
     body.innerHTML='<div role="status">'+esc(notice)+'</div>'+html;d.scrollTop=0;
     const control=body.querySelector('input,select');
     if(control&&active)control.focus({preventScroll:true})
   }
   function refresh(){
     active='';index=-1;before=token(api.state());m=summary(api);byId=new Map(m.assets.map(a=>[a.id,a]))
   }
   function home(){
     refresh();limit=20;
     const metrics=Object.entries(levels).map(([level,title])=>'<div data-level="'+level+'"><span>'+title+'</span><b>'+m.counts[level]+'</b></div>').join('');
     const weights=m.weights.slice(0,3).map(w=>`<div class="risk87-line"><small>${esc(w.label)}</small><b>${fmt(w.pct)}%</b></div><div class="risk87-track"><i style="width:${Math.min(100,w.pct)}%"></i></div>`).join('');
     const tip=m.damaged?'請先檢查交易異常，暫不評估集中度。':m.estimated?'部分持股按成本暫估，暫不評估集中度。':m.weights.length?(m.stale?'含待更新行情，請先確認估值。':'同市場、代號與幣別跨帳戶合計。'):'尚無已定價持股。';
     set(`<div class="risk87-hero">
       <div class="risk87-line"><strong>目前提醒 · ${m.count} 筆</strong><small>${esc(m.today)}</small></div>
       <div class="risk87-metrics">${metrics}</div>
       <small>開啟時以本機已存行情檢查，不在背景推播，也不會下單。近七天的股息與未來七天的執行日一併列示。</small>
       <div class="risk87-row">${btn('add','新增到價提醒','class="risk87-primary"')}${btn('rules','管理條件 · '+m.rules.length)}${btn('settings','設定門檻')}</div>
     </div>
     <div class="risk87-group"><div class="risk87-line"><strong>持股集中度</strong><small>單一標的門檻 ${m.cfg.concentration}%</small></div>
       ${weights}<small>${tip}</small></div>
     <label>篩選提醒<select name="riskFilter">${Object.entries(filters).map(([key,name])=>opt(key,name,key===selected)).join('')}</select></label>
     <div class="risk87-list" aria-live="polite"></div>`);
     drawList()
   }
   function drawList(){
     const filtered=m.items.filter(x=>selected==='all'||x.kind===selected);
     body.querySelector('.risk87-list').innerHTML=filtered.slice(0,limit).map(x=>`<div class="risk87-entry" data-level="${x.level}">
       <div class="risk87-line"><small>${levels[x.level]} · ${cats[x.kind]}</small>${btn('go',destinations[x.route],'data-route="'+x.route+'"')}</div>
       <strong>${esc(x.title)}</strong><small>${esc(x.detail)}</small></div>`).join('')+
       (!filtered.length?'<p>目前沒有符合的提醒。</p>':filtered.length>limit?btn('more','再顯示 '+Math.min(20,filtered.length-limit)+' 筆'):'')
   }
   function rules(notice=''){
     refresh();
     const controls=m.rules.map((r,i)=>{
       const a=byId.get(r.assetId),attr='data-index="'+i+'"';
       const status=!r.enabled&&r.enabled!==undefined?'已暫停':a?'啟用中':'標的已移除';
       return `<div class="risk87-entry"><strong>${a?esc(label(a)):'找不到標的'}</strong><small>${esc(condition(r,a))} · ${status}</small><div class="risk87-row">${btn('edit','編輯',attr)}${btn('toggle',r.enabled===false?'啟用':'暫停',attr)}${btn('remove','刪除',attr)}</div></div>`
     }).join('');
     set(heading('到價與漲跌幅條件')+btn('add','新增提醒','class="risk87-primary"')+(controls||'<p>尚未設定個別標的條件。</p>'),notice)
   }
   function form(kind,i){
     index=i;active=kind;
     const edit=kind==='edit',r=edit?m.rules[i]:null,c=m.cfg;
     if(kind!=='settings'&&!m.assets.length){
       set(heading('新增提醒')+'<p>尚無標的。請先在投資頁新增股票或 ETF。</p>');return
     }
     let content;
     if(kind==='settings'){
       content=num('concentration','單一標的比重超過（%）',c.concentration)+num('deviation','配置偏離達到（百分點）',c.deviation)+num('stale','報價或匯率超過幾天提醒',c.stale)+
         '<p>以日曆日計算。填 0 只接受今天的行情。預設比重 30%、偏離 5 個百分點、期限 7 天，可依需求調整。這些設定只影響提醒。</p>'
     }else{
       content=`<label>帳戶與標的<select name="assetId">${(edit&&!byId.has(r.assetId)?opt('','請重新指定標的',true):'')+m.assets.map(a=>opt(a.id,label(a)+' · '+a.currency,a.id===r?.assetId)).join('')}</select></label>
       <label>條件<select name="kind">${Object.entries(names).map(([k,t])=>opt(k,t,k===r?.kind)).join('')}</select></label>
       ${num('value','提醒值',r?.value??'')}<p data-risk87-help></p><small>到價使用原幣。漲跌幅以已存行情相對前收的百分比判斷。過期報價不會觸發提醒。</small>`
     }
     set(heading(kind==='settings'?'提醒門檻':edit?'編輯條件':'新增提醒',edit?'rules':'home')+
       '<div class="risk87-group">'+content+btn('save','儲存設定','class="risk87-primary"')+'</div>');
     help()
   }
   function help(){
     const info=body.querySelector('[data-risk87-help]');if(!info)return;
     const a=byId.get(body.querySelector('[name=assetId]').value),kind=body.querySelector('[name=kind]').value;
     info.textContent=(byPct(kind)?'填正數百分比，例如 3 代表 3%。':'填寫 '+(a?.currency||'原幣')+' 價格。')+
       (a&&positive(a.quotePrice)&&day(a.quoteDate)?' 最近報價 '+fmt(a.quotePrice,8)+'（'+a.quoteDate+'）':'')
   }
   body.onchange=e=>{
     if(e.target.name==='riskFilter'){selected=e.target.value;limit=20;drawList()}
     else help()
   };
   body.onclick=e=>{
     const b=e.target.closest('[data-risk87]');if(!b||!d.open)return;
     const k=b.dataset.risk87,i=Number(b.dataset.index),r=m.rules[i];
     try{
       if(k==='home')home();
       if(k==='rules')rules();
       if(k==='go'){
         if(b.dataset.route==='rules')return rules();
         d.close();root.SMHub87.go(api,b.dataset.route);return
       }
       if(k==='more'){limit+=20;drawList()}
       if(['edit','settings','add'].includes(k))form(k,i);
       if(k==='remove'){
         set(heading('刪除提醒','rules')+'<p>確定刪除 '+esc(byId.has(r.assetId)?label(byId.get(r.assetId)):'此標的')+' 的提醒條件？交易與持股不受影響。</p>'+btn('confirm','確定刪除','data-index="'+i+'"'))
       }
       if(k==='toggle'||k==='confirm'){
         save(api,before,k==='toggle'?'toggle':'remove',{id:r.id});
         rules(k==='toggle'?'提醒狀態已更新。':'提醒已刪除。')
       }
       if(k==='save'){
         const fields=Object.fromEntries([...body.querySelectorAll('input,select')].map(el=>[el.name,el.value]));
         if(active==='edit')fields.id=m.rules[index].id;
         save(api,before,active,fields);
         if(active==='settings'){home();body.querySelector('[role=status]').textContent='提醒門檻已更新。'}
         else rules('提醒條件已儲存。')
       }
     }catch(err){
       body.querySelector('[role=status]').textContent=err.message||'請確認資料後重試。';
       d.scrollTop=0
     }
   };
   home();return d
 }
 root.SMAlerts87=Object.freeze({summary,open,save,token})
})(window);

