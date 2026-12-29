// Portfolio mix and monthly contributions. All links refer to existing trades.
;(function(root){
 'use strict';
 const arr=a=>Array.isArray(a)?a:[],obj=o=>o&&typeof o==='object'&&!Array.isArray(o);
 const str=x=>String(x??'').trim();
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fail=s=>{throw Error(s)};
 const finite=Number.isFinite;
 const fmt=(n,d=2)=>finite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:d}):'—';
 const money=n=>finite(n)?(n<0?'−':'')+'$'+fmt(Math.abs(n)):'—';
 const pct=n=>finite(n)?fmt(n)+'%':'—';
 const round=x=>Math.sign(x)*Math.round((Math.abs(x)+Number.EPSILON*Math.abs(x))*100)/100;
 const sum=(xs,f)=>round(xs.reduce((v,x)=>v+f(x),0));
 const today=api=>api.today12?.()||new Date(Date.now()+28800000).toISOString().slice(0,10);
 const month=m=>typeof m==='string'&&/^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(m);
 const index=m=>+m.slice(0,4)*12+(+m.slice(5)-1);
 const pad=n=>String(n).padStart(2,'0'),ym=i=>Math.floor(i/12)+'-'+pad(i%12+1);
 function dueDay(m,d){
   return m+'-'+pad(Math.min(d,new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate()))
 }
 const read=s=>s?.sm79?.invest87||{};
 const plans=s=>arr(read(s).plans);
 const token=s=>JSON.stringify([s.stockPortfolio,read(s).targets,read(s).plans,s.sm79?.invest83?.dividends]);
 function store(api,before,fn){
   if(before!==token(api.state()))fail('帳本已變動，請重新開啟工具後再核對。');
   if(!api.commit(s=>{
     const ext=(s.sm79||={}).invest87||={};
     if(!obj(ext)||ext.plans!=null&&!Array.isArray(ext.plans)||ext.targets!=null&&!obj(ext.targets))return false;
     fn(ext);return true
   }))fail('無法儲存這次變更，請檢查帳本與儲存空間。')
 }
 const groupNames={market:'市場',industry:'產業',currency:'幣別',account:'券商帳戶',symbol:'標的'};
 const account=a=>str(a.account)||'主帳戶';
 const nameOf=a=>[str(a.symbol),str(a.name)].filter(Boolean).join(' ');
 const caption=a=>a?nameOf(a)+' · '+account(a):'已移除標的';
 function groupOf(a,k){
   if(k==='symbol')return [JSON.stringify([a.market,str(a.symbol).toUpperCase(),a.currency]),nameOf(a)+' · '+a.currency];
   if(k==='account')return [account(a),account(a)];
   if(k==='market')return [a.market||'OTHER',a.market==='TW'?'台股':a.market==='US'?'美股':str(a.market)==='OTHER'?'其他市場':str(a.market)||'其他市場'];
   if(k==='currency')return [a.currency||'TWD',a.currency||'TWD'];
   const sector=str(a.industryOverride)||str(a.marketInfo?.industry)||str(a.industry)||'未分類';
   return [sector,sector]
 }
 const bookOf=api=>root.SMInvest83.book(api.state(),api.year(),today(api));
 function ratios(weights){
   const basis=weights.map(v=>Math.round(v*100));
   if(!basis.length||weights.some((v,i)=>!finite(v)||v<0||v>100||Math.abs(v*100-basis[i])>1e-6))fail('每個目標請填 0 到 100，最多兩位小數。');
   if(basis.reduce((s,x)=>s+x,0)!==10000)fail('目標比例合計須為 100%。');
   return basis
 }
 const cashOK=n=>finite(n)&&n>=0&&n<=1e12&&Math.abs(round(n)-n)<1e-6;
 // Allocate integer cents by largest remainder to keep the budget exact.
 function distribute(cents,weights){
   const total=weights.reduce((s,n)=>s+n,0);
   if(!total)return weights.map(()=>0);
   const raw=weights.map(n=>n/total*cents),amounts=raw.map(Math.floor);
   const order=raw.map((x,i)=>[i,x-amounts[i]]).sort((a,b)=>b[1]-a[1]);
   let rest=cents-amounts.reduce((s,n)=>s+n,0);
   for(let j=0;j<rest;j++)amounts[order[j][0]]++;
   return amounts
 }
 function rebalance(rows,weights,budget){
   const basis=ratios(weights);
   if(!cashOK(budget)||basis.length!==rows.length)fail('投入金額請填 0 至一兆元，最多兩位小數。');
   const deposit=Math.round(budget*100),values=rows.map(r=>Math.round(r.value*100)),total=values.reduce((s,x)=>s+x,0);
   if(!Number.isSafeInteger(total+deposit)||values.some(n=>n<0||!Number.isSafeInteger(n)))fail('請檢查持股金額。');
   const targets=distribute(total+deposit,basis);
   const diffs=values.map((v,i)=>targets[i]-v);
   const added=distribute(deposit,diffs.map(v=>Math.max(v,0)));
   return rows.map((r,i)=>({...r,target:weights[i],gap:diffs[i]/100,add:added[i]/100,
     after:total+deposit?(values[i]+added[i])/(total+deposit)*100:0}))
 }
 function allocation(api,group='market',book=bookOf(api)){
   if(!Object.hasOwn(groupNames,group))fail('請選擇分類。');
   const map=new Map(),saved=read(api.state()).targets?.[group];
   const weights=new Map(arr(saved?.ratios).filter(obj).map(r=>[r.key,r.percent]));
   const stale=book.holdings.filter(h=>h.stale).length,estimated=book.holdings.filter(h=>h.estimated).length;
   const invalid=book.events.some(t=>t.invalidSale||t.type==='split'&&!(t.balance>0));
   for(const h of book.holdings){
     const [key,label]=groupOf(h.asset,group);
     if(!map.has(key))map.set(key,{key,label,value:0,count:0});
     const r=map.get(key);r.value+=h.marketValueTwd;if(h.quantity>0)r.count++
   }
   const total=book.totalMarketValueTwd;
   const rows=[...map.values()].map(r=>({...r,value:round(r.value),actual:total?r.value/total*100:0,target:weights.get(r.key)??0}))
     .sort((a,b)=>b.value-a.value||a.label.localeCompare(b.label,'zh-TW'));
   const missing=arr(saved?.ratios).filter(v=>v?.percent>0&&!map.has(v.key));
   let valid=!!saved&&!missing.length;
   try{ratios(rows.map(r=>r.target))}catch{valid=false}
   return {rows,total,valid,estimated,invalid,stale,missing,budget:cashOK(saved?.budget)?saved.budget:0}
 }
 function saveTarget(api,before,group,weights,budget){
   const {rows}=allocation(api,group);
   rebalance(rows,weights,budget);
   const target={budget,ratios:rows.map(({key,label},i)=>({key,label,percent:weights[i]}))};
   store(api,before,x=>{(x.targets||={})[group]=target})
 }
 function validPlan(p){
   return obj(p)&&typeof p.id==='string'&&!!p.id&&month(p.start)&&(!p.end||month(p.end)&&p.end>=p.start)&&
     Number.isInteger(p.day)&&p.day>=1&&p.day<=31&&arr(p.items).length>0&&p.items.every(r=>r&&typeof r.assetId==='string'&&r.amount>0&&cashOK(r.amount))&&
     new Set(p.items.map(r=>r.assetId)).size===p.items.length&&(!p.links||Array.isArray(p.links))
 }
 function savePlan(api,before,input){
   const state=api.state(),old=plans(state).find(p=>p?.id===input.id);
   if(input.id&&!old)fail('找不到這筆計畫。');
   const p={...old,id:old?.id||root.crypto.randomUUID(),name:str(input.name),start:input.start,end:input.end||'',day:input.day,
     items:arr(input.items).map(({assetId,amount})=>({assetId,amount})),links:arr(old?.links)};
   if(!p.name||p.name.length>60)fail('請填寫 60 字內的計畫名稱。');
   if(!validPlan(p))fail('請確認月份、每月 1 至 31 日、不同帳戶標的及正數金額，最多兩位小數。');
   if(p.items.some(r=>!arr(state.stockPortfolio?.assets).some(a=>a.id===r.assetId)))fail('有標的已不存在，請重新選擇。');
   if(p.links.some(l=>!l||l.month<p.start||p.end&&l.month>p.end||!p.items.some(r=>r.assetId===l.assetId)))fail('修改範圍含已核對交易，請先解除該筆核對。');
   store(api,before,x=>{x.plans=old?x.plans.map(o=>o.id===old.id?p:o):[...arr(x.plans),p]});
   return p.id
 }
 function removePlan(api,before,id){
   store(api,before,x=>{x.plans=arr(x.plans).filter(p=>p?.id!==id)})
 }
 const purchase=(t,a)=>t&&a&&t.assetId===a.id&&t.type==='buy'&&Number(t.quantity)>0&&Number(t.price)>=0&&
   + (t.fee||0)>=0&&+(t.tax||0)>=0&&(a.currency==='TWD'||t.fx>0)?round((t.quantity*t.price+(+t.fee||0)+(+t.tax||0))*(a.currency==='TWD'?1:t.fx)):null;
 function eligible(t,a,p,m,now){
   const amount=purchase(t,a);
   return month(m)&&m>=p.start&&(!p.end||m<=p.end)&&t?.date<=now&&t.date>=m+'-01'&&t.date<ym(index(m)+2)+'-01'&&finite(amount)&&amount>0
 }
 function link(api,before,id,m,assetId,txIds){
   const state=api.state(),all=plans(state),p=all.find(p=>p?.id===id),a=arr(state.stockPortfolio?.assets).find(a=>a.id===assetId);
   if(!validPlan(p)||!p.items.some(x=>x.assetId===assetId)||!month(m)||m<p.start||p.end&&m>p.end)fail('請重新選擇計畫期別。');
   const matching=l=>l?.month===m&&l.assetId===assetId;
   const used=new Set(all.flatMap(plan=>arr(plan?.links).filter(l=>l&&(plan.id!==id||!matching(l))).map(l=>l.txId)));
   const trades=bookOf(api).events;
   const txns=new Map(trades.map(t=>[t.id,t]));
   if(!Array.isArray(txIds)||new Set(txIds).size!==txIds.length||txIds.some(key=>used.has(key)))fail('同一筆買進只能核對一次。');
   if(txIds.some(key=>!key||!eligible(txns.get(key),a,p,m,today(api))||trades.filter(t=>t.id===key).length!==1))fail('請選擇相同帳戶標的在當月或次月已登錄的買進。');
   const links=arr(p.links).filter(l=>!matching(l)).concat(txIds.map(txId=>({month:m,assetId,txId})));
   store(api,before,x=>{x.plans=x.plans.map(o=>o.id===p.id?{...o,links}:o)})
 }


 // Only attribute P&L to plan purchases. Other lots still consume their FIFO position.
 function results(book,chosen){
   const queues=new Map(),items=new Map(),raw=new Map();
   for(const h of book.holdings)queues.set(h.asset.id,{lots:[],i:0,h});
   for(const t of [...book.events].reverse()){
     const q=queues.get(t.assetId);
     if(!q)continue;
     if(t.type==='buy'||t.type==='opening'){
       const tag=chosen.has(t.id)?t.id:null;
       if(tag)raw.set(tag,{id:t.assetId,count:+t.quantity,units:+t.quantity,gross:t.price*t.quantity,cost:purchase(t,t.asset),value:0});
       q.lots.push({qty:+t.quantity,tag})
     }else if(t.type==='split'&&t.quantity>0){
       for(let i=q.i;i<q.lots.length;i++){
         const l=q.lots[i];l.qty*=t.quantity;
         if(l.tag)raw.get(l.tag).units*=t.quantity
       }
     }else if(t.type==='sell'&&!t.invalidSale&&t.quantity>0){
       let n=t.quantity;
       const unit=(t.price*t.quantity-(+t.fee||0)-(+t.tax||0))*t.fx/t.quantity;
       while(n>1e-9&&q.i<q.lots.length){
         const lot=q.lots[q.i],sold=Math.min(n,lot.qty);
         if(lot.tag)raw.get(lot.tag).value+=sold*unit;
         n-=sold;lot.qty-=sold;if(lot.qty<=1e-9)q.i++
       }
     }
   }
   for(const {h,lots,i} of queues.values())for(const lot of lots.slice(i))if(lot.tag){
     const point=raw.get(lot.tag);
     point.value+=lot.qty*h.price*h.fx;
     if(h.estimated)point.estimated=true;
     if(h.stale)point.stale=true
   }
   return raw
 }
 function model(api,year=+api.year(),full=true){
   const s=api.state(),now=today(api),book=bookOf(api);
   const end=new Date(Date.parse(now)+7*864e5).toISOString().slice(0,10);
   const active=plans(s).filter(validPlan),assets=arr(s.stockPortfolio?.assets),byId=new Map(assets.map(a=>[a.id,a]));
   const buys=book.events.filter(t=>t.type==='buy'),trades=new Map(buys.map(t=>[t.id,t]));
   const used=new Set(),ambiguous=new Set(),all=new Set(),matches=new Map(),reinvest=new Map();
   const key=(p,m,a)=>JSON.stringify([p.id,m,a]);
   for(const t of buys){if(all.has(t.id))ambiguous.add(t.id);all.add(t.id)}
   const notices=new Set();
   if(plans(s).length!==active.length)notices.add('部分計畫格式不完整，未納入統計。');
   for(const p of active)for(const l of arr(p.links)){
     const tx=trades.get(l?.txId);
     if(!tx||ambiguous.has(tx.id)||used.has(tx.id)||!p.items.some(x=>x.assetId===l.assetId)||!eligible(tx,byId.get(l.assetId),p,l.month,now)){
       notices.add('有重複或失效的買進關聯，請重新核對。');continue
     }
     const k=key(p,l.month,l.assetId);if(!matches.has(k))matches.set(k,[]);
     matches.get(k).push(tx);used.add(l.txId)
   }
   if(used.size&&arr(s.sm79?.invest83?.dividends?.links).length){
     try{
       for(const row of root.SMDiv83.model(api).rows)if(row.status==='posted'&&row.reinvest>0){
         const k=row.link.buyId;reinvest.set(k,round((reinvest.get(k)||0)+row.reinvest))
       }
     }catch{notices.add('股息關聯無法讀取。')}
   }
   const points=full?results(book,used):new Map(),months=Array.from({length:12},(_,i)=>({month:year+'-'+pad(i+1),planned:0,paid:0,reinvest:0}));
   const due=[],rows=[],plansWithStats=[];
   let monthly=0,dueCount=0;
   const invalid=book.events.some(t=>t.invalidSale||t.type==='split'&&!(t.balance>0));
   if(invalid)notices.add('有交易數量異常，請先核對持股。');
   for(const p of active){
     const stats=[];
     for(const item of p.items){
       const a=byId.get(item.assetId);
       if(!a)notices.add('計畫包含已移除標的，請更新計畫。');
       const label=str(p.name)+' · '+caption(a);
       const last=Math.min(index(p.end||'2199-12'),Math.max(index(end.slice(0,7)),year*12+11));
       let count=0,cost=0,gross=0,value=0,estimated=false,stale=false,funded=0;
       for(let i=index(p.start);i<=last;i++){
         const m=ym(i),date=dueDay(m,p.day),txs=matches.get(key(p,m,item.assetId))||[];
         const paid=sum(txs,t=>purchase(t,a)),reused=sum(txs,t=>reinvest.get(t.id)||0);
         if(date<=end&&!txs.length){
           due.push({label,date,amount:item.amount});
           if(date<=now)dueCount++
         }
         if(m===now.slice(0,7))monthly+=item.amount;
         if(Math.floor(i/12)===year){
           const slot=months[i%12];
           slot.planned=round(slot.planned+item.amount);slot.paid=round(slot.paid+paid);slot.reinvest=round(slot.reinvest+reused);
           if(full)rows.push({p,assetId:item.assetId,a,m,date,txs,planned:item.amount,paid,reinvest:reused,label})
         }
         if(full)for(const t of txs){
           const r=points.get(t.id);
           if(r){count+=r.count;cost+=r.cost;gross+=r.gross;value+=r.value;estimated||=r.estimated;stale||=r.stale;funded+=reinvest.get(t.id)||0}
         }
       }
       if(full)stats.push({a,amount:item.amount,count,cost:round(cost),average:count?gross/count:null,profit:cost&&!estimated&&!invalid?round(value-cost):null,
         performance:cost&&!estimated&&!invalid?(value/cost-1)*100:null,stale,reinvest:round(funded)})
     }
     if(full)plansWithStats.push({p,stats})
   }
   due.sort((a,b)=>a.date.localeCompare(b.date));rows.sort((a,b)=>a.date.localeCompare(b.date));
   const deviations=[];
   for(const k of Object.keys(groupNames))if(read(s).targets?.[k]){
     const x=allocation(api,k,book);
     if(x.valid&&!x.invalid&&!x.estimated&&x.total>0)for(const a of x.rows)deviations.push({label:groupNames[k]+' · '+a.label,actual:a.actual,target:a.target})
   }
   return {assets,active,rows,months,due,dueCount,used,buys,plansWithStats,monthly:round(monthly),planned:sum(months,m=>m.planned),paid:sum(months,m=>m.paid),
     reinvest:sum(months,m=>m.reinvest),deviations,notices:[...notices]}
 }
 function forecast(amount,n,annual){
   if(!cashOK(amount)||!Number.isInteger(n)||n<1||n>600||!finite(annual)||annual< -99||annual>100)fail('試算期數須為 1 到 600 個月，假設年報酬率範圍為 −99% 至 100%。');
   const rate=Math.expm1(Math.log1p(annual/100)/12);
   const value=rate===0?amount*n:amount*Math.expm1(n*Math.log1p(rate))/rate;
   if(!Number.isSafeInteger(Math.round(value*100)))fail('試算結果太大，請調低金額或縮短期數。');
   return round(value)
 }
 const button=(k,label,attr='')=>'<button type="button" data-al87="'+k+'" '+attr+'>'+esc(label)+'</button>';
 const opt=(k,label,sel=false)=>'<option value="'+esc(k)+'"'+(sel?' selected':'')+'>'+esc(label)+'</option>';
 const number=(name,value,attrs='')=>`<input type="number" name="${name}" value="${esc(value)}" ${attrs} inputmode="decimal">`;
 const met=(k,v)=>'<div><small>'+esc(k)+'</small><b>'+esc(v)+'</b></div>';
 const bar=(v,target)=>`<div class="alTrack"><span style="width:${Math.max(0,Math.min(v||0,100))}%"></span>${finite(target)?'<i style="left:'+Math.min(99.6,target)+'%"></i>':''}</div>`;
 function open(api,mode='allocation'){
   if(root.document?.documentElement?.hasAttribute?.('data-private12'))return api.toast('請先顯示金額再查看投資計畫。');
   const d=api.dialog('資產配置與定期定額','<div class="al87"><div class="alRow" data-alnav></div><div class="alMain"></div><div role="status"></div></div>');
   const host=d.querySelector('.al87'),out=host.querySelector('.alMain'),nav=host.querySelector('[data-alnav]'),status=host.querySelector('[role=status]');
   const q=s=>out.querySelector(s),qa=s=>[...out.querySelectorAll(s)],field=n=>q('[name="'+n+'"]'),value=n=>field(n).value;
   const numeric=n=>value(n).trim()===''?NaN:Number(value(n));
   let group='market',year=+api.year(),period='all',start=0,before;
   const report=msg=>{status.textContent=msg||'';if(msg)status.scrollIntoView?.({block:'nearest'})};
   const run=fn=>(...args)=>{try{fn(...args)}catch(e){report(e?.message||'請核對輸入資料。')}};
   const on=(k,fn)=>{const b=q('[data-al87="'+k+'"]');if(b)b.onclick=run(fn)};
   function reset(next){
     mode=next;before=token(api.state());report('');
     nav.innerHTML=button('allocation','資產配置','aria-pressed="'+(mode==='allocation')+'"')+button('plans','定期定額','aria-pressed="'+(mode==='plans')+'"');
     nav.querySelector('[data-al87=allocation]').onclick=run(mix);
     nav.querySelector('[data-al87=plans]').onclick=run(schedule);
     d.scrollTop=0
   }
   function mix(){
     reset('allocation');
     const x=allocation(api,group),rows=x.rows;
     out.innerHTML=`<div class="alHero"><small>目前持股市值 · 新台幣</small><strong>${money(x.total)}</strong><small>截至 ${esc(today(api))} · 依${groupNames[group]}彙總 · 不含交割現金</small></div>
       <div class="alPair"><label>分析方式<select name="group">${Object.entries(groupNames).map(([k,v])=>opt(k,v,k===group)).join('')}</select></label>
       <label>試算新增投入（元）${number('budget',x.budget,'min="0" step="0.01"')}</label></div>`;
     field('group').onchange=run(()=>{group=value('group');mix()});
     if(!rows.length){out.insertAdjacentHTML('beforeend','<p>請先在投資頁建立標的，便可設定配置目標。</p>');return}
     out.insertAdjacentHTML('beforeend',`${x.estimated||x.stale||x.invalid?'<p class="alWarning">'+[x.estimated?x.estimated+' 筆採成本暫估':'',x.stale?x.stale+' 筆報價或匯率逾 7 天':'',x.invalid?'有無效交易':''].filter(Boolean).join(' · ')+'。試算僅供參考。</p>':''}
       ${x.missing.length?'<p class="alWarning">先前目標已無對應標的，請重新配置。'+x.missing.map(t=>esc(t.label)).join('、')+'</p>':''}
       <div class="alRow"><b>現況與目標</b>${button('current','沿用現況')+button('equal','平均分配')}</div>
       ${rows.map((r,i)=>`<div class="alItem"><div class="alMix"><div><b>${esc(r.label)}</b><small>${money(r.value)} · 現占 ${pct(r.actual)} · ${r.count} 筆持倉</small></div>
       <label>目標 % ${number('percent',r.target,'min="0" max="100" step="0.01" aria-label="'+esc(r.label)+' 目標百分比"')}</label></div>
       <div data-preview="${i}">${bar(r.actual,r.target)}</div></div>`).join('')}
       <div data-al-total></div>
       <div class="alRow">${button('simulate','再平衡試算')+button('saveTarget','儲存目標','class="alGo"')}</div>
       <small>各分類獨立設定，須合計 100%。只買進時，新增資金按不足金額比例分配。完全調整顯示投入後達成目標所需的淨變動，負值代表需減少。未計交易費稅與最小交易單位，不產生交易。</small>`);
     const inputs=qa('[name=percent]'),weights=()=>inputs.map(n=>n.value===''?NaN:+n.value);
     function preview(strict=false){
       const w=weights(),budget=numeric('budget'),all=w.reduce((s,v)=>s+v,0);
       const title=q('[data-al-total]');
       title.textContent='目標合計 '+pct(all)+' · 請設定合計 100% 的比例及新增投入';
       let sim;
       try{sim=rebalance(rows,w,budget)}catch(e){
         qa('[data-preview]').forEach((n,i)=>n.innerHTML=bar(rows[i].actual,w[i]));
         if(strict)throw e;return
       }
       title.innerHTML=`<b>目標合計 100% · 投入後 ${money(x.total+budget)}</b><small>色帶為現況，直線為目標。${x.total?'':'目前無持倉。'}</small>`;
       qa('[data-preview]').forEach((n,i)=>{
         const r=sim[i];
         n.innerHTML=bar(r.actual,r.target)+'<small>偏離 '+fmt(r.actual-r.target)+' 個百分點 · 完全調整 '+money(r.gap)+'</small><b>只買進 '+money(r.add)+'　占比變為 '+pct(r.after)+'</b>'
       })
     }
     for(const n of [...inputs,field('budget')])n.oninput=()=>{report('');preview()};
     for(const k of ['equal','current'])on(k,()=>{
       report('');
       if(k==='current'&&!x.total)fail('沒有市值可沿用，請直接輸入目標。');
       const points=distribute(10000,rows.map(r=>k==='equal'?1:r.value));
       inputs.forEach((el,i)=>el.value=points[i]/100);preview()
     });
     on('simulate',()=>{report('');preview(true)});
     on('saveTarget',()=>{saveTarget(api,before,group,weights(),numeric('budget'));mix();report('已儲存'+groupNames[group]+'配置目標和試算金額。')});
     preview()
   }


   function schedule(){
     reset('plans');
     const state=api.state(),modelNow=model(api,year),now=today(api);
     const m=modelNow,filtered=m.rows.filter(x=>period==='all'||(period==='due'?x.date<=now&&!x.txs.length:x.m===period));
     start=Math.max(0,Math.min(start,Math.floor(Math.max(0,filtered.length-1)/12)*12));
     const years=new Set([year,+api.year(),+now.slice(0,4)]);
     for(const n of [...years]){if(n>1900)years.add(n-1);if(n<2199)years.add(n+1)}
     for(const p of m.active){years.add(+p.start.slice(0,4));if(p.end)years.add(+p.end.slice(0,4))}
     const executed=m.rows.filter(r=>r.txs.length).length;
     const ratio=m.planned?100*m.paid/m.planned:null;
     out.innerHTML=`<div class="alHero"><small>${year} 年已核對買進 · 新台幣</small>
       <strong>${money(m.paid)}</strong>${bar(ratio)}
       <small>全年預計 ${money(m.planned)}　進度 ${pct(ratio)} · ${executed} / ${m.rows.length} 筆已核對</small>
       <small>其中股息再投入 ${money(m.reinvest)}，已含於買進成本。</small></div>
       <div class="alRow">${button('new','新增定期定額','class="alGo"')+button('div','股息中心')+button('forecast','累積試算')}</div>
       <small>每月依計畫日列出預計扣款，月底不足天數則用當月最後一天。核對既有買進才列入實際投入。工具不會下單或扣款。</small>
       ${m.dueCount?'<div class="alWarning">各年度共 '+m.dueCount+' 筆已到期待核對。'+button('oldest','查看最早一期')+'</div>':''}
       ${m.notices.map(x=>'<p class="alWarning">'+esc(x)+'</p>').join('')}
       ${m.plansWithStats.map(({p,stats},i)=>`<div class="alItem"><div class="alRow"><b>${esc(p.name)}</b>${button('edit','編輯','data-plan="'+i+'"')}</div>
       <small>${esc(p.start)} 起 ${p.end?'至 '+esc(p.end):'持續執行'} · 每月 ${p.day} 日 · ${money(sum(p.items,t=>t.amount))}</small>
       <details><summary>累計成本與績效 · ${stats.length} 檔</summary>
       ${stats.map(r=>`<div class="alStats"><b>${esc(caption(r.a))}　每月 ${money(r.amount)}</b>
       <small>累計成本 ${money(r.cost)} · 其中股息再投入 ${money(r.reinvest)}</small>
       <small>原始成交 ${fmt(r.count,8)} 股 · 平均成交價 ${esc(r.a?.currency)} ${fmt(r.average,6)}</small>
       <small>價差損益 ${money(r.profit)} · 報酬率 ${pct(r.performance)}${r.stale?' · 舊報價':''}</small></div>`).join('')}
       <small>依所有已核對的買進計算，成交均價以原始股數加權、不含費稅。損益依該帳戶先進先出，拆併股後追蹤已售淨回收及持倉市值，扣除買進成本，未含股息。缺少必要報價顯示「—」。</small>
       ${button('remove','刪除計畫','data-plan="'+i+'"')}</details></div>`).join('')||'<p>還沒有計畫。可以為多個帳戶或標的分別設定每月投入金額。</p>'}
       <div class="alPair"><label>計畫年度<select name="year">${[...years].sort((a,b)=>b-a).map(y=>opt(y,y+' 年',y===year)).join('')}</select></label>
       <label>期別<select name="period">${opt('all','全年',period==='all')+opt('due','到期待核對',period==='due')+m.months.map(t=>opt(t.month,t.month+' · '+money(t.paid),period===t.month)).join('')}</select></label></div>
       <b>預計與實際 · ${filtered.length} 筆</b>
       ${filtered.slice(start,start+12).map((r,i)=>`<div class="alItem">
         <small>${r.date} · ${r.txs.length?'已核對':r.date<=now?'到期待核對':'預計扣款'}</small>
         <b>${esc(r.label)}</b><small>預計 ${money(r.planned)}　實際 ${money(r.paid)}　差額 ${money(r.paid-r.planned)}</small>
         ${r.txs.map(t=>'<small>'+esc(t.date)+' 成交 '+fmt(+t.quantity,8)+' 股 × '+fmt(+t.price,6)+' '+esc(r.a?.currency)+'</small>').join('')}
         ${r.reinvest?'<small>含股息再投入 '+money(r.reinvest)+'</small>':''}
         <div class="alRow">${button('link',r.txs.length?'調整核對':'核對買進','data-row="'+(start+i)+'"')}
         ${r.a&&r.date<=now?button('trade','登錄買進','data-row="'+(start+i)+'"'):''}</div>
       </div>`).join('')||'<p>此區間沒有符合的計畫。</p>'}
       <div class="alRow">${start?button('prev','上一頁'):''}${start+12<filtered.length?button('next','下一頁'):''}</div>`;
     const refresh=()=>{start=0;schedule()};
     field('year').onchange=()=>{year=+value('year');period='all';refresh()};
     field('period').onchange=()=>{period=value('period');refresh()};
     on('prev',()=>{start-=12;schedule()});
     on('next',()=>{start+=12;schedule()});
     on('oldest',()=>{year=+m.due[0].date.slice(0,4);period='due';refresh()});
     on('new',()=>edit(null,m));
     on('div',()=>{d.close();root.SMDiv83.open(api)});
     on('forecast',()=>project(m));
     qa('[data-plan]').forEach(b=>b.onclick=run(()=>{
       const p=m.active[+b.dataset.plan];
       if(b.dataset.al87==='edit')edit(p,m);
       else{
         if(!root.confirm('刪除「'+p.name+'」與核對連結？所有原始交易仍會保留。'))return;
         removePlan(api,before,p.id);refresh();report('已刪除計畫，原始交易保留。')
       }
     }));
     qa('[data-row]').forEach(b=>b.onclick=run(()=>{
       const r=filtered[+b.dataset.row];
       if(b.dataset.al87==='trade'){d.close();root.SMInvest83.trade(api,r.assetId,'buy');return}
       review(r,m)
     }))
   }
   function edit(p,m){
     if(!m.assets.length)fail('請先在投資頁建立標的。');
     const now=today(api);
     report('');d.scrollTop=0;
     out.innerHTML=`<b>${p?'編輯':'新增'}定期定額</b>
     <label>計畫名稱<input type="text" maxlength="60" name="name" value="${esc(p?.name||'每月投入')}" autocomplete="off"></label>
     <div class="alPair"><label>開始月份<input type="month" name="start" placeholder="YYYY-MM" value="${esc(p?.start||now.slice(0,7))}"></label>
     <label>結束月份（可留空）<input type="month" name="end" placeholder="YYYY-MM" value="${esc(p?.end||'')}"></label></div>
     <label>每月扣款日（1 至 31 日）${number('day',p?.day||+now.slice(8),'min="1" max="31" step="1"')}</label>
     <small>每檔金額以新台幣計。相同標的在不同券商可分別設定。若調整歷史金額，將一併改變過往計畫值。</small>
     <div class="alLines"></div><div class="alRow">${button('add','加入標的')}<b data-al-sum></b></div>
     <div class="alRow">${button('cancel','返回')+button('savePlan','儲存計畫','class="alGo"')}</div>`;
     const total=()=>{q('[data-al-sum]').textContent='每月合計 '+money(sum(qa('[name=amount]'),x=>Number(x.value)))};
     function add(item){
       const selected=new Set(qa('[name=assetId]').map(el=>el.value));
       const initial=item?.assetId||m.assets.find(a=>!selected.has(a.id))?.id;
       const absent=initial&&!m.assets.some(a=>a.id===initial);
       const line=out.ownerDocument.createElement('div');line.className='alLine';
       line.innerHTML=`<label>帳戶與標的<select name="assetId">${absent?opt(initial,'已移除標的',true):''}${m.assets.map(a=>opt(a.id,caption(a)+' · '+a.currency,a.id===initial)).join('')}</select></label>
         <label>月投入（元）${number('amount',item?.amount??'','min="0.01" step="0.01"')}</label>${button('drop','移除')}`;
       q('.alLines').append(line);
       line.querySelector('button').onclick=()=>{line.remove();total()};
       line.querySelector('input').oninput=total;total()
     }
     if(p)p.items.forEach(add);else add();
     on('add',()=>add());on('cancel',schedule);
     on('savePlan',()=>{
       const input={id:p?.id,name:value('name'),day:numeric('day'),start:value('start'),end:value('end'),items:qa('.alLine').map(l=>({assetId:l.querySelector('select').value,amount:+l.querySelector('input').value}))};
       savePlan(api,before,input);year=+input.start.slice(0,4);period='all';start=0;schedule();report('已儲存計畫。請核對實際成交後再連結。')
     })
   }
   function review(r,m){
     report('');d.scrollTop=0;
     const ids=new Set(r.txs.map(t=>t.id));
     const candidates=m.buys.filter(t=>(!m.used.has(t.id)||ids.has(t.id))&&eligible(t,r.a,r.p,r.m,today(api)));
     out.innerHTML=`<b>${esc(r.label)}</b><small>${r.date} 預計 ${money(r.planned)}。可選當月、次月已成交且未連結其他期別的同帳戶買進。取消勾選可解除核對，不更動原始交易。</small>
       ${candidates.map(t=>`<label class="alTick"><input type="checkbox" name="txId" value="${esc(t.id)}" ${ids.has(t.id)?'checked':''}><span>${esc(t.date)} ${esc(t.time)}　${fmt(+t.quantity,8)} 股 × ${fmt(+t.price,6)} ${esc(r.a.currency)}<small>含費稅成本 ${money(purchase(t,r.a))}　${esc(t.note)}</small></span></label>`).join('')||'<p>此期沒有可核對的買進。請先檢查交易日期及帳戶。</p>'}
       <div class="alRow">${button('cancel','返回')+button('saveLink','儲存核對','class="alGo"')}</div>`;
     on('cancel',schedule);
     on('saveLink',()=>{
       const selected=qa('[name=txId]:checked').map(t=>t.value);
       if(!selected.length&&!arr(r.p.links).some(l=>l.assetId===r.assetId&&l.month===r.m))fail('請先勾選對應的買進。');
       link(api,before,r.p.id,r.m,r.assetId,selected);schedule();report(selected.length?'已核對買進，未新增交易。':'已解除核對，原始交易保留。')
     })
   }
   function project(m){
     report('');d.scrollTop=0;
     out.innerHTML=`<b>每月投入累積試算</b>
       <label>每月固定投入（元）${number('cash',m.monthly,'step="0.01" min="0"')}</label>
       <div class="alPair"><label>月數${number('length',12,'step="1" min="1" max="600"')}</label>
       <label>假設年報酬率 % ${number('rate',0,'step="any"')}</label></div>
       <small>預填本月所有計畫金額，假設往後每月底等額投入、收益按月複利再投入，未計費稅及匯差。結果僅代表自訂假設，不代表實際報酬。</small>
       <div class="alRow">${button('cancel','返回')+button('calc','試算','class="alGo"')}</div><div data-alForecast></div>`;
     on('cancel',schedule);
     on('calc',()=>{
       report('');const amount=numeric('cash'),n=numeric('length'),annual=numeric('rate');
       const target=q('[data-alForecast]');target.innerHTML='';
       const end=forecast(amount,n,annual);
       target.innerHTML='<div class="alHero"><small>期末試算金額</small><strong>'+money(end)+'</strong><small>總投入 '+money(n*amount)+'　假設收益 '+money(end-n*amount)+'</small></div>'
     })
   }
   run(mode==='plans'?schedule:mix)();return d
 }
 root.SMAllocation87=Object.freeze({open,allocation,rebalance,saveTarget,savePlan,removePlan,link,model,token,forecast,
   summary(api){const {dueCount,due,monthly,planned,paid,reinvest,months,deviations}=model(api,+api.year(),false);return {dueCount,due,monthly,planned,paid,reinvest,months,deviations}}
 })
})(window);
