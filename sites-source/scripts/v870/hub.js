// SalaryMate 8.7. Derived amounts stay out of the saved ledger.
;(function(root){
 'use strict';
 const rows=v=>Array.isArray(v)?v:[], obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const store=s=>obj(s.sm79?.invest87)?s.sm79.invest87:{};
 const e=v=>String(v??'').replace(/[&<>'"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[x]));
 const fmt=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('zh-TW',{maximumFractionDigits:d}):'—';
 const money=v=>Number.isFinite(v)?(v<0?'−':'')+'$'+fmt(Math.abs(v)):'—';
 const round=v=>Math.sign(v)*Math.round((Math.abs(v)+Math.abs(v)*Number.EPSILON)*100)/100;
 const good=x=>Number.isFinite(x)&&x>=0&&x<=1e12&&round(x)===x;
 const ym=x=>typeof x==='string'&&/^(?:19|20|21)\d\d-(?:0[1-9]|1[0-2])$/.test(x);
 const day=d=>typeof d==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const monthKey=(y,m)=>y+'-'+String(m).padStart(2,'0');
 const diff=(a,b)=>(+a.slice(0,4)- +b.slice(0,4))*12+ +a.slice(5,7)- +b.slice(5,7);
 const id=()=>root.crypto.randomUUID();
 function merge(a,b,c,mode){
   if(['replace','restore'].includes(mode))return;
   const left=store(a),right=store(b);
   if(!Object.keys(right).length)return;
   const overwrite=['merge','overwrite'].includes(mode);
   const both=(l,r)=>overwrite?[l,r]:[r,l];
   const [first,last]=both(left,right),out={...first,...last};
   for(const k of ['brokers','targets','budgets','csv']){
     if(k in left||k in right){
       const [base,extra]=both(left[k],right[k]);
       out[k]={...(obj(base)?base:{}),...(obj(extra)?extra:{})}
     }
   }
   for(const k of ['alerts','goals','plans'])if(k in left||k in right){
     const [base,extra]=both(rows(left[k]),rows(right[k]));
     out[k]=Array.from(new Map(base.concat(extra).filter(r=>r?.id).map(r=>[r.id,r])).values())
   }
   (c.sm79||={}).invest87=out
 }
 // Called on the cloned import before the v5 preview, never on the source file.
 function remap(data,maps,renamed,mode,token){
   if(!data.sm79?.invest87)return;
   const r=store(data),copy=mode==='copy';
   if(copy)for(const t of rows(r.targets?.account?.ratios))if(t&&renamed.has(t.key)){t.key=renamed.get(t.key);t.label=t.key}
   const asset=i=>maps.assets.get(i)??i,tx=i=>maps.transactions.get(i)??i;
   if(r.brokers)r.brokers=root.SMBrokers87.remap(r.brokers,{asset,tx,account:k=>renamed.get(k)||k});
   for(const p of rows(r.plans)){
     if(copy)p.id='plan-'+token+'-'+p.id;
     for(const a of rows(p.items))a.assetId=asset(a.assetId);
     for(const link of rows(p.links)){link.assetId=asset(link.assetId);link.txId=tx(link.txId)}
   }
   for(const a of rows(r.alerts))if(a.assetId){
     if(copy)a.id='alert-'+token+'-'+a.id;
     a.assetId=asset(a.assetId)
   }
 }
 function csvDefault(s,p){
   const key=JSON.stringify(p.headers),m=store(s).csv?.[key];
   if(!obj(m)||!obj(m.map)||JSON.stringify(m.headers)!==key)return false;
   const keys=Object.keys(p.map);
   if(!keys.every(k=>Number.isInteger(m.map[k])&&m.map[k]>=-1&&m.map[k]<p.headers.length))return false;
   p.map=Object.fromEntries(keys.map(k=>[k,m.map[k]]));return true
 }
 function csvSave(s,p,remember){
   if(remember==null)return;
   const key=JSON.stringify(p.headers);
   if(!remember&&!store(s).csv?.[key])return;
   const ext=(s.sm79||={}).invest87||={};
   if(!obj(ext)||ext.csv!=null&&!obj(ext.csv))throw Error('欄位設定無效');
   const csv=ext.csv||={};
   if(remember)csv[key]={headers:p.headers.slice(),map:{...p.map}};
   else delete csv[key]
 }
 function csvCompare(api,old,next,added){
   const end=api.today12(),read=p=>root.SMInvest83.book({stockPortfolio:p},api.year(),end);
   const a=read(old),b=read(next),prior=new Map(a.holdings.map(h=>[h.asset.id,h]));
   const ids=new Set(added.map(x=>x.t.assetId)),later=added.filter(x=>x.t.date>end).length;
   const lines=b.holdings.filter(h=>ids.has(h.asset.id)).map(h=>{
     const prev=prior.get(h.asset.id);
     return '<p><b>'+e(h.asset.symbol)+' · '+e(h.asset.account||'主帳戶')+'</b>　'+fmt(prev?.quantity||0,8)+' → '+fmt(h.quantity,8)+' 股　成本 '+money(prev?.costTwd||0)+' → '+money(h.costTwd)+'</p>'
   });
   return '<details class="g87-compare" open><summary>匯入前後比較 · 截至 '+e(end)+'</summary><p>交易 '+old.transactions.length+' → '+next.transactions.length+' 筆　標的 '+old.assets.length+' → '+next.assets.length+' 筆</p><p>剩餘成本 '+money(a.totalCostTwd)+' → '+money(b.totalCostTwd)+'　未來交易 '+later+' 筆尚未計入持倉</p>'+lines.join('')+'</details>'
 }
 function budgetAt(s,period){
   const budgets=store(s).budgets||{},key=Object.keys(budgets).filter(k=>ym(k)&&k<=period).sort().at(-1),row=budgets[key];
   return row&&good(row.rate)&&row.rate<=100&&good(row.reserve)?{...row,since:key}:{rate:null,reserve:0,since:''}
 }
 function month(api,y,m){
   const s=api.state(),key=monthKey(y,m),now=api.today12(),current=now.slice(0,7);
   const adjusted={...api,year:()=>+y,month:()=>+m};
   const money8=root.SM8Money.summary(adjusted);
   // Reuse the payroll net/reconciliation and pay-date rules. Zero markers exclude legacy side income.
   const payroll={...s,sm79:{},stockPortfolio:null,investmentRecords:rows(s.records).map(r=>({sourceRecordId:r.id,amount:0}))};
   const salary=root.SM8Money.summary({...adjusted,state:()=>payroll}).income;
   // The cash-flow engine keeps the first posted transaction for each id.
   // Do not present a spendable balance until conflicting records are reconciled.
   let damaged=false;
   const seen=new Set(),transactions=rows(s.stockPortfolio?.transactions).filter(t=>{
     if(!day(t?.date)){damaged=true;return false}
     if(t.date>now)return false;
     if(t.id&&seen.has(t.id)){damaged=true;return false}
     if(t.id)seen.add(t.id);
     return true
   });
   const book=root.SMInvest83.book({...s,stockPortfolio:{...s.stockPortfolio,transactions}},+y,now);
   let buys=0,sales=0,div=0,fees=0,invalid=damaged;
   for(const t of book.events){
     if(!t.date.startsWith(key))continue;
     if(t.invalidSale){invalid=true;continue}
     if(t.type==='opening'||t.type==='split')continue;
     const fx=t.asset.currency==='TWD'?1:+t.fx;
     if(!(fx>0)){invalid=true;continue}
     const cost=(+t.fee||0)+(+t.tax||0);fees+=cost*fx;
     if(t.type==='dividend')div+=t.divTwd;
     if(t.type==='buy')buys+=(t.quantity*t.price+cost)*fx;
     if(t.type==='sell')sales+=(t.quantity*t.price-cost)*fx
   }
   const budget=budgetAt(s,key),net=round(buys-sales),flow=money8.flow;
   const plans=root.SMAllocation87.summary(adjusted).months?.find(v=>v.month===key);
   const planned=plans?.planned||0,paid=plans?.paid||0,unmatched=Math.max(0,round(planned-paid));
   const available=round(flow-budget.reserve),cap=budget.rate==null?null:round(salary*budget.rate/100);
   const missing=rows(s.records).filter(r=>+r.year===+y&&+r.month===+m&&!day(r.payDate)).length;
   const uncertain=!!(money8.incomplete||invalid||missing||key>current||!Number.isFinite(net));
   const room=uncertain?null:Math.max(0,round(Math.min(available,cap??Infinity)-Math.max(0,net)));
   return {key,now,current,salary,buys:round(buys),sales:round(sales),fees:round(fees),div:round(div),budget,cap,net,flow,planned,paid,unmatched,
     room,after:round(available-net),ratio:salary?net/salary*100:null,missing,uncertain,report:{...money8,incomplete:!!(damaged||money8.incomplete),stock:book.totalMarketValueTwd}}
 }
 const kinds={net:'總淨值',stock:'持股市值',savings:'存款與現金',manual:'自行記錄'};
 function progress(goal,s,report,current){
   const total=goal.kind==='net'?report.net:goal.kind==='stock'?report.stock:goal.kind==='savings'?
     round(rows(s.sm79?.finance8?.accounts).filter(x=>x.kind==='asset'&&['現金','存款'].includes(x.category)).reduce((a,x)=>a+x.amount,0)):goal.amount;
   const known=Number.isFinite(total)&&(!report.incomplete||goal.kind==='manual');
   const gap=known?round(Math.max(0,goal.target-total)):null;
   const months=diff(goal.due,current)+1;
   return {total:known?total:null,gap,percent:known?total*100/goal.target:null,months,
     need:gap===0?0:months>0&&known?Math.ceil(gap/months):null}
 }
 function validGoal(g){
   return obj(g)&&typeof g.id==='string'&&typeof g.name==='string'&&g.name.trim().length&&g.name.length<=48&&Object.hasOwn(kinds,g.kind)&&ym(g.due)&&good(g.target)&&g.target>0&&good(g.amount)
 }
 function save(api,k,old,row,key){
   if(!['goals','budgets'].includes(k)||k==='budgets'&&(!ym(key)||row&&(!good(row.rate)||row.rate>100||!good(row.reserve)))||k==='goals'&&row&&!validGoal(row))return false;
   return api.commit(s=>{
     const r=s.sm79.invest87||={};if(!obj(r))return false;
     if(k==='goals'){
       const list=r.goals||=[];if(!Array.isArray(list))return false;
       const index=list.findIndex(g=>g.id===(old||row).id);
       if(JSON.stringify(list[index])!==JSON.stringify(old||undefined))return false;
       if(row){if(index<0)list.push(row);else list[index]=row}else if(index>=0)list.splice(index,1)
     }else{
       const map=r.budgets||={};if(!obj(map)||JSON.stringify(map[key])!==JSON.stringify(old))return false;
       if(row)map[key]=row;else delete map[key]
     }
     return true
   })
 }


 const icons={
  brokers:'M3 7l9-4 9 4v2H3zM6 12v5m6-5v5m6-5v5M3 21h18',
  allocation:'M11 3a9 9 0 1 0 10 10H11zM14 3v7h7a9 9 0 0 0-7-7',
  plans:'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M8 3v4m8-4v4M4 10h16M9 15l2 2 4-4',
  alerts:'M5 15V9a7 7 0 0 1 14 0v6l2 3H3zM10 21h4M12 7v4m0 3v.1',
  goals:'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8M16 7l1-5m0 5 5-1'
 };
 const labels={brokers:'券商對帳',allocation:'資產配置',plans:'定期定額',alerts:'風險提醒',goals:'財務目標'};
 const icon=k=>icons[k]?'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+icons[k]+'"/></svg>':'';
 const btn=(k,txt,extra='')=>'<button type="button" data-g87="'+k+'" '+extra+'>'+e(txt)+'</button>';
 function go(api,k){
   if(root.document?.documentElement?.hasAttribute?.('data-private12'))return api.toast('請先顯示金額再開啟。');
   switch(k){
     case 'brokers':return root.SMBrokers87.open(api);
     case 'allocation':case 'plans':return root.SMAllocation87.open(api,k);
     case 'alerts':return root.SMAlerts87.open(api);
     case 'goals':return open(api);
     case 'div':return root.SMDiv83.open(api);
     case 'search':return root.SMInvest83.search(api);
     case 'hold':return root.SMInvest83.holdings(api);
     case 'perf':return root.SMPerf83.open(api);
     case 'flow':case 'assets':return root.SM8Money.open(api,k);
     case 'csv':{const d=root.SMPortfolio12.open(api);d.querySelector('[data-pf=csv]')?.click();return d}
   }
 }
 const card=(k,v,detail='')=>'<div><small>'+e(k)+'</small><strong>'+e(v)+'</strong>'+(detail?'<small>'+e(detail)+'</small>':'')+'</div>';
 const input=(name,label,value,min=0,max=1e12)=>'<label>'+label+'<input type="number" required step="0.01" name="'+name+'" min="'+min+'" max="'+max+'" value="'+e(value??'')+'" inputmode="decimal"></label>';
 const gauge=p=>'<div class="g87-track"><span style="width:'+Math.min(100,Math.max(0,p||0))+'%"></span></div>';
 function open(api){
   const d=api.dialog('薪資與財務目標','<div class="g87"></div>'),main=d.querySelector('.g87');
   let y=+api.year(),m=+api.month()||1,view,old,editor,goals,stored;
   function body(note=''){
     const s=api.state();view=month(api,y,m);
     const {key,now,current,report,ratio,room,budget,cap,flow,net,planned,paid,unmatched,after}=view;
     goals=rows(store(s).goals).filter(validGoal);stored=store(s).budgets?.[key];
     const stamp=now.slice(0,7);
     main.innerHTML=`<div class="g87-row">
       ${btn('prev','‹','aria-label="上個月"')}<input type="month" name="period" aria-label="現金流月份" min="1900-01" max="2199-12" value="${key}">${btn('next','›','aria-label="下個月"')}${btn('now','本月')}
     </div><div class="g87-hero"><small>${e(key)} · 本月尚可投入（試算）</small>
     <strong>${money(room)}</strong><div>${cap==null?'未設薪資比例上限':'薪資上限 '+fmt(budget.rate)+'% · '+money(cap)}　預留 ${money(budget.reserve)}</div>
     <small>${view.uncertain?(key>current?'尚未到這個月份，暫不估算。':'請先檢查薪資入帳日、交易與財務紀錄。'):'以當月已入帳收支為準，不含往月結餘。'}</small></div>
     <div class="g87-grid">${card('薪資實領',money(view.salary),'依入帳日')+card('其他收入',money(round(report.income-view.salary)),'含股息 '+money(view.div))+card('支出',money(report.expense))+card('收支結餘',money(flow))+card('投資淨投入',money(net),'按成交日，含費稅')+card('淨投入／實領',ratio==null?'—':fmt(ratio)+'%','賣出多於買入可為負值')}</div>
     <details><summary>資金如何計算</summary><p>合併所有公司與帳戶的台幣金額。薪資沿用現金流的實領核對規則。收支不含轉帳。當月買入 ${money(view.buys)}，賣出淨回收 ${money(view.sales)}，兩者相減為淨投入，不含期初部位。股息只在收入列計一次。</p>
     <p>可投入上限取收支結餘扣預留額與薪資比例上限的較低者，再扣除正的淨投入，最低為零。預留後資金差額 ${money(after)}。交割日與成交日可能落在不同月份，請另核對券商餘額。</p></details>
     <details data-budget87><summary>調整投入上限與預留額${budget.since?' · '+e(budget.since)+' 起':''}</summary>
     <form data-limit87><div class="g87-two">${input('rate','薪資上限（%）',budget.rate,0,100)+input('reserve','每月預留（元）',budget.reserve)}</div>
     <small>從本月沿用至下一次設定。只調整試算，不會產生轉帳。</small>
     <div class="g87-row"><button class="n79-go" type="submit">儲存預算</button>${stored?btn('clear','移除此月設定'):''}</div><span role="alert"></span></form></details>
     <div class="g87-section"><div class="g87-row"><b>本月定期定額</b>${btn('plans','核對計畫')}</div>
     <p>預計 ${money(planned)}　已連結買進 ${money(paid)}　未配對餘額 ${money(unmatched)}</p>${gauge(planned?paid/planned*100:0)}
     <small>${room==null?'可用額度尚待確認':unmatched>room?'未配對餘額高於可投入試算 '+money(round(unmatched-room))+'，請先核對已成交紀錄。':'未配對金額不會再次從結餘扣款。'}</small></div>
     <div class="g87-row"><h3>財務目標</h3>${btn('new','＋ 新增目標','class="n79-go"')}</div>
     <small>採用截至 ${e(now)} 的最新資產餘額，各目標獨立追蹤。每月所需金額含本月，不預設投資收益。${report.estimated?'持股有成本暫估。':''}</small>
     <div data-editor87></div>
     ${goals.map((g,i)=>{
       const a=progress(g,s,report,stamp);
       return '<div class="g87-section"><div class="g87-row"><b>'+e(g.name)+'</b>'+btn('edit','編輯','data-i="'+i+'"')+'</div><small>'+kinds[g.kind]+' · '+g.due+' 到期</small><div class="g87-row"><b>'+money(a.total)+' / '+money(g.target)+'</b><span>'+(a.percent==null?'—':fmt(a.percent)+'%')+'</span></div>'+gauge(a.percent)+'<small>'+(a.gap==null?'資料不足':!a.gap?'已達成':a.months<=0?'已到期 · 尚差 '+money(a.gap):'尚差 '+money(a.gap)+' · 每月需累積 '+money(a.need))+'</small></div>'
     }).join('')||'<p>建立淨值、持股市值、現金存款或自訂金額目標。</p>'}
     <div class="g87-row">${btn('flow','現金流')+btn('assets','資產負債')+btn('brokers','券商對帳')+btn('allocation','資產配置')}</div><p role="status">${e(note)}</p>`;
     editor=main.querySelector('[data-editor87]');old=null;
     main.querySelector('[name=period]').onchange=ev=>{const v=ev.target.value;if(ym(v)){[y,m]=v.split('-').map(Number);body()}};
     main.querySelector('[data-limit87]').onsubmit=ev=>{
       ev.preventDefault();const f=ev.target;
       if(!save(api,'budgets',stored,{rate:f.elements.rate.valueAsNumber,reserve:f.elements.reserve.valueAsNumber},key))return f.querySelector('[role=alert]').textContent='預算儲存失敗，請核對金額或重新開啟。';
       body('已儲存投入預算。')
     }
   }
   function form(g){
     old=g;editor.innerHTML=`<form data-goal87><label>目標名稱<input name="title" required maxlength="48" placeholder="例如 緊急預備金" value="${e(g?.name)}"></label>
     <div class="g87-two"><label>追蹤方式<select name="kind">${Object.entries(kinds).map(([k,t])=>'<option value="'+k+'" '+(g?.kind===k?'selected':'')+'>'+t+'</option>').join('')}</select></label>
     <label>到期月份<input type="month" name="due" required min="1900-01" max="2199-12" value="${g?.due||view.current}"></label>
     ${input('target','目標金額（元）',g?.target,.01)+input('amount','目前金額（元）',g?.amount||0)}</div>
     <div class="g87-row"><button type="submit" class="n79-go">儲存目標</button>${btn('cancel','取消')+(g?btn('remove','刪除'):'')}</div><span role="alert"></span></form>`;
     const f=editor.querySelector('form'),n=f.elements;
     n.kind.onchange=()=>{n.amount.disabled=n.kind.value!=='manual';n.amount.closest('label').hidden=n.amount.disabled};
     n.kind.onchange();n.title.focus();
     f.onsubmit=ev=>{
       ev.preventDefault();
       const next={id:g?.id||id(),name:n.title.value.trim(),kind:n.kind.value,target:n.target.valueAsNumber,due:n.due.value,amount:n.amount.disabled?0:n.amount.valueAsNumber};
       if(!save(api,'goals',g,next))return f.querySelector('[role=alert]').textContent='請檢查金額、名稱與月份，若資料已變動請重新開啟。';
       body('已儲存目標。')
     }
   }
   main.onclick=ev=>{
     const b=ev.target.closest('[data-g87]');if(!b)return;
     const k=b.dataset.g87;
     if(k==='new'||k==='edit')return form(k==='new'?undefined:goals[+b.dataset.i]);
     if(k==='cancel'){editor.innerHTML='';return}
     if(k==='remove'||k==='clear'){
       if(!root.confirm(k==='remove'?'確定刪除此財務目標？':'確定移除此月預算，改用上一次的設定？'))return;
       const ok=k==='remove'?save(api,'goals',old,null):save(api,'budgets',stored,null,view.key);
       body(ok?'已移除。':'儲存失敗，請重新開啟。');return
     }
     if(['prev','next','now'].includes(k)){
       const dt=new Date(Date.UTC(y,m+(k==='prev'?-2:0),1)),v=k==='now'?view.current:dt.toISOString().slice(0,7);
       if(ym(v)){[y,m]=v.split('-').map(Number);body()}return
     }
     d.close();go(api,k)
   };
   body();return d
 }
 function mount(api,main,tab){
   if(!main?.querySelector||!main.ownerDocument?.createElement)return;
   main.querySelectorAll('.g87-nav').forEach(x=>x.remove());
   const home=tab==='dashboard',pay=tab==='payroll'||tab==='records',invest=tab==='portfolio'||tab==='investment';
   if(!home&&!pay&&!invest)return;
   const where=main.querySelector(invest?'.i83-nav':home?'.n79bar':'.fin8mini');if(!where)return;
   const nav=main.ownerDocument.createElement('div');
   nav.className='g87-nav '+(invest?'g87-main':'g87-compact');nav.setAttribute('aria-label','投資與財務工具');
   const keys=invest?Object.keys(labels):home?['goals','alerts']:['goals'];
   let count=0;
   if(!pay)try{count=root.SMAlerts87.summary(api).count}catch{}
   nav.innerHTML=keys.map(k=>'<button data-go87="'+k+'" type="button">'+icon(k)+'<span>'+labels[k]+'</span>'+(k==='alerts'&&count?'<b>'+count+'</b>':'')+'</button>').join('');
   nav.onclick=ev=>{const b=ev.target.closest('[data-go87]');if(b){ev.stopPropagation();go(api,b.dataset.go87)}};
   if(invest)where.after(nav);else where.append(nav)
 }
 root.SMHub87=Object.freeze({month,progress,save,go,open,merge,remap,csvSave,csvDefault,csvCompare,budgetAt});
 if(root.SM8Sync?.mix){
   const orig=root.SM8Sync.mix;
   root.SM8Sync=Object.freeze({...root.SM8Sync,mix(a,b,c,mode){const r=orig(a,b,c,mode);merge(a,b,c,mode);return r}})
 }
 if(root.SM79?.connect){
   const connect=root.SM79.connect;
   root.SM79.connect=function(...args){
     const api=connect.apply(this,args),base=api.mount;
     api.mount=(main,tab,...rest)=>{base(main,tab,...rest);mount(api,main,tab)};
     return api
   }
 }
})(window);

