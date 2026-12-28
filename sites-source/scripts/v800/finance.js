/* SalaryMate 8 · TWD balances and cash receipts. Only user-entered rows are stored.
   Keep derived values out of the sync payload and the payroll/portfolio ledgers. */
;(function(root){
 'use strict';
 const list=x=>Array.isArray(x)?x:[];
 const fields=['id','kind','name','category','amount','date'];
 const kinds={asset:'資產',debt:'負債',income:'收入',expense:'支出',transfer:'轉帳'};
 const cats={
   asset:['存款','現金','房地產','交通工具','保單價值','其他資產'],
   debt:['信用卡','房貸','車貸','學貸','信貸','其他負債'],
   income:['額外收入','獎金','利息','租金','退款','其他收入'],
   expense:['餐飲','交通','居家','購物','醫療','保險','休閒','教育','貸款償還','其他支出'],
   transfer:['帳戶互轉','現金提領','證券交割','其他移轉']
 };
 const group=k=>['asset','debt'].includes(k)?'accounts':'entries';
 const day=d=>typeof d==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const pad=n=>String(n).padStart(2,'0'),ym=(y,m)=>y+'-'+pad(m);
 function today(api){
   const t=api.today12?.();if(day(t))return t;
   const d=new Date();return ym(d.getFullYear(),d.getMonth()+1)+'-'+pad(d.getDate())
 }
 const cents=n=>Math.sign(n)*Math.round((Math.abs(n)+Number.EPSILON*Math.abs(n))*100);
 const money=n=>'$'+n.toLocaleString('zh-TW',{maximumFractionDigits:2});
 const fresh=()=>({accounts:[],entries:[]});
 const model=s=>s.sm79?.finance8;
 const string=(v,max)=>typeof v==='string'&&v.length<=max&&v.trim().length>0&&!/[\u0000-\u001f\u007f]/.test(v);
 function validate(f){
   if(f===undefined)return true;
   if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).length!==2)return false;
   let total=0;const ids=new Set();
   for(const k of ['accounts','entries']){
     if(!Object.hasOwn(f,k)||!Array.isArray(f[k])||f[k].length>50000)return false;
     for(const r of f[k]){
       if(!r||Array.isArray(r)||typeof r!=='object'||Object.keys(r).length!==fields.length||!fields.every(x=>Object.hasOwn(r,x)))return false;
       if(!string(r.id,96)||!/^[a-zA-Z0-9_-]+$/.test(r.id)||['__proto__','constructor','prototype'].includes(r.id)||ids.has(r.id))return false;
       if(!string(r.name,64)||!string(r.category,24)||!day(r.date)||typeof r.kind!=='string'||!Object.hasOwn(kinds,r.kind)||group(r.kind)!==k)return false;
       if(!Number.isFinite(r.amount)||r.amount<(k==='entries'?0.01:0)||r.amount>1e12||cents(r.amount)/100!==r.amount)return false;
       total+=cents(r.amount);if(!Number.isSafeInteger(total))return false;
       ids.add(r.id)
     }
   }
   return true
 }
 // Retain distinct transactions with the same amount and date. A source ID is
 // counted once even if an older import repeated it; cross-source conflicts are flagged.
 function compute(api,year=+api.year(),month=+api.month()){
   const s=api.state(),limit=today(api),raw=model(s),valid=validate(raw),f=valid&&raw||fresh();
   const holds=[],entries=[],companies=new Map(list(s.companies).map(c=>[c.id,c.name]));
   const months=Array.from({length:12},(_,i)=>({month:i+1,income:0,expense:0}));
   const seen=new Set(),seenDividends=new Set(),seenReceipts=new Set(),warnings=new Set();
   let assets=0,debts=0,stock=0,missing=0,future=0,estimated=0,incomplete=!valid;
   const warn=msg=>{warnings.add(msg);incomplete=true};
   if(!valid)warn('手動財務資料格式異常，暫不計入。請先核對備份。');
   function unique(key,id){
     if(!id)return true;
     const token=key+'|'+id;
     if(seen.has(token)){warnings.add('來源含重複編號，重複紀錄只計一次。');return false}
     seen.add(token);return true
   }
   function add(date,name,category,value,source,manual=null){
     if(!day(date)||date.slice(0,4)!==String(year))return;
     if(date>limit){future++;return}
     if(!Number.isFinite(value)||!Number.isSafeInteger(cents(value))){warn('部分金額異常，未列入收支。');return}
     const v=cents(value),kind=manual?.kind||(v<0?'expense':'income');
     if(!v)return;
     const m=+date.slice(5,7),token=date+'|'+v;
     if(source==='股息')seenDividends.add(token);
     if(source==='投資收入'&&seenDividends.has(token))warnings.add('有投資收入與股息同日同額，請核對是否重複登錄。');
     if(source==='手動'&&kind!=='transfer'&&seenReceipts.has(token))warnings.add('手動收支與自動帶入有同日同額紀錄，請核對。');
     if(!manual)seenReceipts.add(token);
     if(kind!=='transfer')months[m-1][kind]+=Math.abs(v);
     entries.push({kind,date,name,category,source,amount:Math.abs(v)/100,id:manual?.id||'',month:m})
   }
   for(const r of f.accounts){
     if(r.kind==='asset')assets+=cents(r.amount);else debts+=cents(r.amount)
   }
   const legacyPrefix='legacy-investment-',passive=list(s.investmentRecords);
   const legacy=new Set(passive.map(i=>i.sourceRecordId||(String(i.id||'').startsWith(legacyPrefix)?i.id.slice(legacyPrefix.length):'')).filter(Boolean));
   for(const r of list(s.records)){
     if(!unique('salary',r.id))continue;
     const date=r.payDate,owner=companies.get(r.companyId)||'薪資單';
     if(!day(date)){
       if(+r.year===year)missing++
     }else if(date.startsWith(year+'-')){
       try{
         const rec=r.reconciliation,actual=rec?.actual?.net;
         const confirmed=rec?.reviewed===true&&Number.isFinite(actual);
         // Some 6/7 reconciliations include legacy side income. The current
         // salary adapter always excludes it. Match either representation
         // without charging that legacy receipt to both periods.
         const base=api.net(r);
         const combined=confirmed&&r.sideIncome&&cents(actual)===cents(base+Number(r.sideIncome));
         const value=confirmed&&!combined?actual:base;
         add(date,owner+' · '+r.year+' 年 '+r.month+' 月','薪資',value,confirmed?'核對實領':'薪資單')
       }catch{warn('部分薪資單無法計算，請檢查原始紀錄。')}
     }
     // The classic layout migrates legacy side income to investmentRecords
     // on the first day of the payroll month. Match its date in the newer views.
     if(r.sideIncome&&!legacy.has(r.id))add(ym(r.year,r.month)+'-01','原副業收入','舊副業收入',+r.sideIncome,'投資收入')
   }
   const p=s.stockPortfolio;
   if(p&&list(p.assets).length+list(p.transactions).length){
     try{
       const transactions=list(p.transactions).filter(t=>day(t.date)&&t.date<=limit&&unique('trade',t.id)).map(t=>t.type==='split'?{...t,quantity:t.ratio||t.quantity}:t);
       const ids=new Set(p.assets.map(a=>a.id));
       if(transactions.some(t=>!ids.has(t.assetId)))warn('部分交易沒有對應標的，無法納入。');
       const book=root.SalaryMatePortfolio.calculate({stockPortfolio:{assets:p.assets,transactions},investmentRecords:[]},year);
       for(const h of book.holdings){
         if(!(h.quantity>0))continue;
         const a=h.asset,priced=a.quotePrice>0&&day(a.quoteDate)&&a.quoteDate<=limit&&
          (a.currency==='TWD'||a.quoteFx>0&&(!a.quoteFxDate||day(a.quoteFxDate)&&a.quoteFxDate<=limit));
         const value=priced?h.marketValueTwd:h.costTwd;
         if(!Number.isFinite(value)||!Number.isSafeInteger(cents(value))){warn('部分持股數值異常，未納入資產。');continue}
         if(!priced)estimated++;
         stock+=cents(value);
         holds.push({name:a.symbol+' '+(a.name||''),category:a.account||'主帳戶',date:priced?a.quoteDate:'依持有成本',amount:cents(value)/100})
       }
       for(const t of book.events){
         if(t.invalidSale){warn('持股紀錄有賣超，請先核對交易。');continue}
         if(t.type==='dividend')add(t.date,t.asset.symbol+' '+(t.asset.account||''),'股息',t.divTwd,'股息')
       }
     }catch{warn('持股明細暫時無法載入，請檢查投資頁。')}
   }
   for(const i of passive){
     if(!unique('passive',i.id))continue;
     if(i.sourceTransactionId&&seen.has('trade|'+i.sourceTransactionId))continue;
     add(i.date,i.name||'投資收入',i.kind||'投資收入',+i.amount,'投資收入')
   }
   for(const r of f.entries)add(r.date,r.name,r.category,r.kind==='expense'?-r.amount:r.amount,'手動',r);
   for(const a of months){a.flow=(a.income-a.expense)/100;a.income/=100;a.expense/=100}
   const {income,expense,flow}=months[month-1]||{income:0,expense:0,flow:0};
   const sum=k=>months.reduce((n,r)=>n+cents(r[k]),0)/100;
   assets+=stock;
   const report={year,month,income,expense,flow,assets:assets/100,debts:debts/100,net:(assets-debts)/100,estimated,incomplete};
   return {report,valid,limit,stock:stock/100,holds,accounts:f.accounts,entries,months,annual:{income:sum('income'),expense:sum('expense'),flow:sum('flow')},missing,future,warnings:[...warnings]}
 }
 const summary=api=>compute(api).report;
 const equal=(a,b)=>!!a&&!!b&&fields.every(k=>a[k]===b[k]);
 function change(api,old,row){
   if(!row&&!old)return false;
   const type=group((old||row).kind);
   return api.commit(s=>{
     const f=model(s)===undefined?fresh():model(s);
     if(!validate(f))return false;
     const arr=f[type].slice(),i=arr.findIndex(r=>r.id===(old||row).id);
     if(old?!equal(arr[i],old):i!==-1)return false;
     if(row&&old&&(old.id!==row.id||old.kind!==row.kind))return false;
     if(!row)arr.splice(i,1);else if(old)arr[i]=row;else arr.push(row);
     const next={...f,[type]:arr};if(!validate(next))return false;
     s.sm79 ||= {};s.sm79.finance8=next;
   })
 }
 const css=`<style>
 dialog.n79 .money8{font-size:.94rem;font-variant-numeric:tabular-nums;line-height:1.55;color:var(--n-ink);overflow-wrap:anywhere;container:money8 / inline-size}
 dialog.n79 .money8 *{min-width:0;max-width:100%;box-sizing:border-box}
 dialog.n79 .money8 :is(h3,h4,b,summary){color:var(--n-ink);line-height:1.5;font-weight:700;margin:0}
 dialog.n79 .money8 h3{font-size:1.1rem}
 dialog.n79 .money8 :is(p,small,label){font-size:.86rem;color:var(--n-muted);margin:0;line-height:1.6;display:block;font-weight:500}
 dialog.n79 .money8 button,dialog.n79 .money8 input,dialog.n79 .money8 select{display:inline-flex;justify-content:center;align-items:center;font:inherit;line-height:1.4;min-height:40px;white-space:normal;color:var(--n-ink);background:var(--n-card);border:1px solid var(--n-line);padding:8px 12px;border-radius:11px;box-shadow:none;cursor:pointer}
 dialog.n79 .money8 input,dialog.n79 .money8 select{display:block;font-size:1rem;appearance:auto;width:100%;margin-top:5px;padding:8px;cursor:text}
 dialog.n79 .money8 :is(button,summary,select){cursor:pointer}
 dialog.n79 .money8 button:hover{border-color:var(--n-accent)}
 dialog.n79 .money8 button:is([aria-pressed=true],.go8){font-weight:700;color:var(--n-on);background:var(--n-accent);border-color:transparent}
 dialog.n79 .money8 .flex8{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
 dialog.n79 .money8 .head8{justify-content:space-between}
 dialog.n79 .money8 .flex8.tabs8{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:5px;border-radius:15px;background:var(--n-bg)}
 dialog.n79 .money8 .tabs8 button{font-weight:700}
 dialog.n79 .money8 .stack8{display:grid;gap:15px;grid-template-columns:minmax(0,1fr)}
 dialog.n79 .money8 .pair8{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px}
 dialog.n79 .money8 .total8{display:grid;gap:11px;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));border-radius:16px;border:1px solid var(--n-line);padding:16px;background:var(--sv-ribbon) top center/100% 5px no-repeat,linear-gradient(108deg,color-mix(in srgb,var(--sv-b,#5790fc) 13%,var(--n-bg)),var(--n-bg) 48%,color-mix(in srgb,var(--sv-d,#2fcaad) 12%,var(--n-card)))}
 dialog.n79 .money8 .total8 strong{display:block;font-size:clamp(1.12rem,3.5cqi,1.5rem);font-weight:800;color:var(--n-ink);line-height:1.35}
 dialog.n79 .money8 .total8>div:first-child strong{font-size:clamp(1.28rem,4cqi,1.7rem)}
 dialog.n79 .money8 :is(.box8,.msg8){padding:13px;border:1px solid var(--n-line);border-radius:14px}
 dialog.n79 .money8 .msg8{background:color-mix(in srgb,#f5b747 11%,var(--n-card));border-left:4px solid #d18719;color:var(--n-ink)}
 dialog.n79 .money8 .line8{display:flex;gap:9px;align-items:center;flex-wrap:wrap;padding:11px 0;border-bottom:1px solid var(--n-line)}
 dialog.n79 .money8 .line8:last-child{border-bottom:0}
 dialog.n79 .money8 .line8>div:first-child{flex:1 1 155px}
 dialog.n79 .money8 .line8 button{font-size:.86rem;min-height:37px;padding:6px 9px}
 dialog.n79 .money8 .line8 strong{color:var(--n-ink);margin-inline-start:auto}
 dialog.n79 .money8 .chart8{display:grid;gap:6px;grid-template-columns:repeat(12,minmax(0,1fr))}
 dialog.n79 .money8 .chart8 button{display:flex;flex-direction:column;align-items:stretch;padding:6px 2px;border-radius:8px;font-size:.8rem;font-weight:700}
 dialog.n79 .money8 .bars8{display:flex;align-items:end;height:54px;justify-content:center;gap:2px;margin-bottom:5px}
 dialog.n79 .money8 .bars8 i{display:block;width:29%;background:#269989;border-radius:4px 4px 0 0}
 dialog.n79 .money8 .bars8 i+i{background:#db8652}
 dialog.n79 .money8 .chart8 button[aria-pressed=true]{color:var(--n-ink);background:var(--n-bg);box-shadow:inset 0 0 0 2px var(--n-accent)}
 dialog.n79 .money8 .tag8{display:inline-block;width:10px;height:10px;border-radius:3px;background:#269989;margin-inline-end:4px}
 dialog.n79 .money8 .out8{background:#db8652}
 dialog.n79 .money8 details>summary{cursor:pointer;min-height:36px}
 dialog.n79 .money8 .between8{display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:4px 0}
 dialog.n79 .money8 .period8{flex-wrap:wrap;justify-content:center;gap:5px}
 dialog.n79 .money8 .period8 select{width:auto;margin:0;padding:7px 4px}
 dialog.n79 .money8 .period8 button{padding:6px 9px;min-width:35px}
 dialog.n79 .money8 .actions8 button{flex:1}
 dialog.n79 .money8 [role=alert]:empty{display:none}
 @container money8 (max-width:500px){
  dialog.n79 .money8 .chart8{grid-template-columns:repeat(6,minmax(0,1fr))}
  dialog.n79 .money8 .total8{padding:14px 12px;grid-template-columns:repeat(2,minmax(0,1fr))}
  dialog.n79 .money8 .total8>div:first-child{grid-column:1/-1}
  dialog.n79 .money8 .line8 .flex8{width:100%;justify-content:end}
  dialog.n79 .money8 .line8>div:first-child{flex-basis:115px}
  dialog.n79 .money8 .actions8 button{padding:7px 6px;font-size:.85rem;flex:1 1 85px}
 }
 @container money8 (max-width:300px){dialog.n79 .money8 .total8{grid-template-columns:1fr}}
 </style>`;
 const uid=()=>root.crypto?.randomUUID?.()||'m8-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 const mk=(a,label,attr='')=>`<button type="button" data-money="${a}" ${attr}>${label}</button>`;
 const option=(id,name,active)=>`<option value="${id}" ${active?'selected':''}>${name}</option>`;
 const totals=(t,labels)=>'<div class="total8">'+Object.keys(labels).map(k=>`<div><small>${labels[k]}</small><strong>${money(t[k])}</strong></div>`).join('')+'</div>';
 const period=(year,month)=>`<div class="flex8 period8">${mk('prev','‹','aria-label="上一月" '+(year===1900&&month===1?'disabled':''))}
   <select aria-label="年度" data-money="year">${Array.from({length:300},(_,i)=>option(i+1900,i+1900+' 年',year===i+1900)).join('')}</select>
   <select aria-label="月份" data-money="month">${Array.from({length:12},(_,i)=>option(i+1,i+1+' 月',month===i+1)).join('')}</select>
   ${mk('next','›','aria-label="下一月" '+(year===2199&&month===12?'disabled':''))}${mk('now','本月')}</div>`;
 function open(api,initial='assets'){
   const e=api.esc,d=api.dialog('個人財務',css+'<div class="money8"></div>');
   const host=d.querySelector('.money8');
   let tab=initial==='flow'?'flow':'assets',year=+api.year(),month=+api.month(),page=0,rows=[],latest,edit=null,removing=false;
   const setDate=date=>{year=+date.slice(0,4);month=+date.slice(5,7)};
   if(!(Number.isInteger(year)&&year>=1900&&year<=2199&&Number.isInteger(month)&&month>=1&&month<=12))setDate(today(api));
   const drawRow=(r,i,sign='')=>`<div class="line8"><div><b>${e(r.name)}</b>
      <small>${e([r.date,r.category,r.source].filter(Boolean).join(' · '))}</small></div>
      <strong>${sign}${money(r.amount)}</strong>
      ${r.id?'<div class="flex8">'+mk('edit','編輯','data-index="'+i+'" aria-label="編輯 '+e(r.name)+'"')+mk('delete','刪除','data-index="'+i+'" aria-label="刪除 '+e(r.name)+'"')+'</div>':''}</div>`;
   function buttons(keys){return '<div class="flex8 actions8">'+keys.map((k,i)=>mk('add-'+k,'＋ '+kinds[k],(!i?'class="go8" ':'')+(!latest.valid?'disabled':''))).join('')+'</div>'}
   function assets(){
     const {report,holds,accounts,stock}=latest;
     rows=accounts.slice().sort((a,b)=>b.date.localeCompare(a.date));
     const pane=(k,value)=>`<div class="box8"><div class="flex8 head8"><h4>${k==='asset'?'自登資產':'未償負債'}</h4><b>${money(value)}</b></div>
       ${rows.map((r,i)=>r.kind===k?drawRow(r,i):'').join('')||'<p>尚無'+kinds[k]+'餘額</p>'}</div>`;
     return `<div class="flex8 head8"><h3>目前淨值</h3><small>${latest.limit} · 新台幣</small></div>
       ${totals(report,{net:'淨值',assets:'總資產',debts:'總負債'})}
       ${buttons(['asset','debt'])}
       <p>以各筆最新餘額計算，與現金流分開記錄。定期編輯同一帳戶的餘額，避免重複新增。投資頁已列入的持股不必再登錄。</p>
       ${pane('asset',(cents(report.assets)-cents(stock))/100)}
       <details class="box8"><summary>持股估值 · ${holds.length} 筆　${money(stock)}</summary>
        <p>依已儲存的報價及匯率估算，沒有可用報價的部位改用持有成本。只納入截至今日的交易。</p>
        ${holds.map(h=>drawRow(h)).join('')||'<p>尚無持股</p>'}</details>
       ${report.estimated?'<p class="msg8">有 '+report.estimated+' 筆持股缺少有效報價或匯率，已按持有成本估算。</p>':''}
       ${pane('debt',report.debts)}`
   }
   function flow(){
     const {report,months,annual,entries,missing,future}=latest;
     rows=entries.filter(r=>r.month===month).sort((a,b)=>b.date.localeCompare(a.date));
     const max=Math.max(1,...months.flatMap(a=>[a.income,a.expense]));
     const bars=months.map(m=>{
       const label=m.month+' 月，收入 '+money(m.income)+'，支出 '+money(m.expense);
       return mk('choose',`<span class="bars8" aria-hidden="true">${[m.income,m.expense].map(v=>'<i style="height:'+(v?Math.max(3,Math.round(v/max*100)):0)+'%"></i>').join('')}</span>${m.month}月`,`data-m="${m.month}" aria-label="${label}" title="${label}" aria-pressed="${m.month===month}"`)
     }).join('');
     const cats=new Map();
     for(const r of rows){
       if(r.kind==='transfer')continue;
       const k=kinds[r.kind]+' · '+r.category;
       cats.set(k,(cats.get(k)||0)+cents(r.amount))
     }
     const pages=Math.ceil(rows.length/25);
     page=Math.max(0,Math.min(page,pages-1));
     return `${period(year,month)}
       ${totals(report,{flow:month+' 月淨現金流',income:'收入',expense:'支出'})}
       ${buttons(['income','expense','transfer'])}
       <div class="box8 stack8">
         <div class="flex8 head8"><h4>${year} 年淨現金流　${money(annual.flow)}</h4>
          <small><i class="tag8"></i>收入 ${money(annual.income)}　<i class="tag8 out8"></i>支出 ${money(annual.expense)}</small></div>
         <div class="chart8">${bars}</div>
       </div>
       <details class="box8"><summary>${month} 月分類合計</summary>
        ${[...cats].sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<div class="between8"><span>'+e(k)+'</span><b>'+money(v/100)+'</b></div>').join('')||'<p>尚無收支。</p>'}</details>
       <div><h4>${month} 月明細 · ${rows.length} 筆</h4>
         <p>全公司合計，依入帳日計算至今日。薪資優先使用已核對實領，其餘取薪資單實領。股息扣除費稅並換算台幣。已自動帶入的收支請回原頁修改。</p>
         <p>預估年終、未實現損益、證券買賣及轉帳不列收支。手動收支不會自動更改資產餘額。</p>
         ${missing||future?'<p class="msg8">本年未計入 '+missing+' 張缺入帳日薪資單、'+future+' 筆尚未到期的收支。</p>':''}
         ${rows.slice(page*25,page*25+25).map((r,i)=>drawRow(r,page*25+i,r.kind==='transfer'?'轉帳 ':r.kind==='expense'?'−':'+')).join('')||'<p>這個月尚無紀錄，可從上方新增收支。</p>'}
       </div>
       ${pages>1?'<div class="flex8 head8">'+mk('previous','上一頁',!page?'disabled':'')+'<small>第 '+(page+1)+' / '+pages+' 頁</small>'+mk('more','下一頁',page===pages-1?'disabled':'')+'</div>':''}`
   }
   function paint(){
     edit=null;removing=false;latest=compute(api,year,month);
     host.innerHTML=`<div class="stack8"><div class="flex8 tabs8">
       ${mk('assets','資產負債','aria-pressed="'+(tab==='assets')+'"')+mk('flow','現金流','aria-pressed="'+(tab==='flow')+'"')}</div>
       ${latest.warnings.map(w=>'<div class="msg8" role="status">'+e(w)+'</div>').join('')}
       ${tab==='assets'?assets():flow()}</div>`;
     d.scrollTop=0;
   }
   function form(kind,row=null,del=false){
     if(!Object.hasOwn(cats,kind))return;
     const isAcct=group(kind)==='accounts',t=today(api),defaultDate=isAcct||ym(year,month)>=t.slice(0,7)?t:ym(year,month)+'-01';
     edit={kind,row};removing=del;
     const heading=(del?'刪除':row?'編輯':'新增')+kinds[kind];
     const options=[...new Set([...cats[kind],row?.category].filter(Boolean))].map(c=>option(e(c),e(c),row?.category===c)).join('');
     host.innerHTML=`<form class="stack8">
       <h3>${heading}</h3>
       ${del?`<p>確認刪除「${e(row.name)}」${money(row.amount)}？刪除後無法直接復原。</p>`:`
        <div class="pair8">
         <label>名稱<input required maxlength="64" autocomplete="off" name="name" value="${e(row?.name||'')}" placeholder="${isAcct?'例如常用帳戶':'例如日常午餐'}"></label>
         <label>分類<select name="category">${options}</select></label>
         <label>${isAcct?'最新餘額':'金額'}（新台幣）<input name="amount" required type="number" inputmode="decimal" step="0.01" min="${isAcct?0:.01}" max="1000000000000" value="${row?.amount??''}" placeholder="0"></label>
         <label>${isAcct?'餘額日期':'入帳日期'}<input name="date" required type="date" min="1900-01-01" max="${t}" value="${row?.date||defaultDate}"></label>
        </div>
        <p>${isAcct?'輸入現有餘額，不必使用負號。更新時請編輯原有帳戶。':kind==='transfer'?'同一人的帳戶間移轉只登錄一筆，不會列為收入或支出。':'不必使用負號。請勿重複登錄薪資或股息。'}</p>`}
       <p role="alert" class="msg8"></p>
       <div class="flex8 actions8">${mk('cancel','取消')}<button type="submit" data-money="save" class="go8">${del?'確認刪除':'儲存'}</button></div>
     </form>`;
     d.scrollTop=0;
     host.querySelector(del?'[data-money="cancel"]':'[name="name"]')?.focus()
   }
   host.addEventListener('click',ev=>{
     const b=ev.target.closest('[data-money]');if(!b||b.tagName!=='BUTTON'||b.disabled)return;
     const a=b.dataset.money;
     if(a==='save')return;
     ev.preventDefault();
     if(a==='cancel')return paint();
     if(a.startsWith('add-'))return form(a.slice(4));
     if(a==='edit'||a==='delete'){
       const item=rows[+b.dataset.index],f=model(api.state());
       if(!item?.id||!validate(f))return;
       const r=f?.[group(item.kind)].find(x=>x.id===item.id);
       if(!equal(item,r)){paint();api.toast('紀錄已變更，請重新選取。');return}
       return form(r.kind,{...r},a==='delete')
     }
     if(a==='more'||a==='previous'){page+=a==='more'?1:-1;paint();host.querySelector('.line8')?.scrollIntoView({block:'center'});return}
     if(a==='assets'||a==='flow')tab=a;
     if(a==='choose')month=+b.dataset.m;
     if(a==='now')setDate(today(api));
     if(a==='next'||a==='prev'){
       const m=month+(a==='next'?1:-1);
       year+=m<1?-1:m>12?1:0;month=(m+11)%12+1
     }
     page=0;paint()
   });
   host.addEventListener('change',ev=>{
     const a=ev.target.dataset.money;
     if(a!=='year'&&a!=='month')return;
     if(a==='year')year=+ev.target.value;else month=+ev.target.value;
     page=0;paint()
   });
   host.addEventListener('submit',ev=>{
     ev.preventDefault();ev.stopPropagation();if(!edit)return;
     const {kind,row}=edit,alert=ev.target.querySelector('[role=alert]');
     let next=null;
     if(!removing){
       const field=k=>ev.target.elements.namedItem(k).value.trim();
       next={id:row?.id||uid(),kind,name:field('name'),category:field('category'),date:field('date'),amount:Number(field('amount'))};
       if(!field('amount')||!validate({...fresh(),[group(kind)]:[next]})||next.date>today(api)){
         alert.textContent='請核對名稱、日期與金額。金額最多兩位小數，日期不得晚於今天。';return
       }
       const targetYear=Number(next.date.slice(0,4));
       const check=group(kind)==='entries'&&targetYear!==year?compute(api,targetYear,month):latest;
       const duplicate=group(kind)==='accounts'?check.accounts.some(a=>a.id!==row?.id&&a.kind===kind&&a.name===next.name):
        check.entries.some(a=>a.id!==row?.id&&a.kind===kind&&a.date===next.date&&a.amount===next.amount);
       if(duplicate&&!root.confirm(group(kind)==='accounts'?'已有同名餘額，確定分開列計？':'同日已有同額紀錄，確認這是另一筆？'))return
     }
     if(!change(api,row,next)){alert.textContent='儲存失敗或資料已變更，請取消後重新檢查。';return}
     if(next&&group(kind)==='entries')setDate(next.date);
     page=0;paint();api.toast(next?'已儲存'+kinds[kind]+'。':'已刪除紀錄。')
   });
   paint();return d
 }
 root.SM8Money=Object.freeze({open,summary,validate});
})(window);
