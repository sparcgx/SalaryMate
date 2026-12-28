/* SalaryMate 7.9 · local pay periods, review and close */
;(function(root){
 'use strict';
 const clone=s=>JSON.parse(JSON.stringify(s)),list=x=>Array.isArray(x)?x:[],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const fmt=x=>Number(x||0).toLocaleString('zh-TW',{maximumFractionDigits:2}), ym=(y,m)=>y+'-'+String(m).padStart(2,'0');
 const key=(id,y,m)=>JSON.stringify([String(id),Number(y),Number(m)]);
 const rows=(s,id,y,m)=>list(s.records).filter(r=>r.companyId===id&&+r.year===+y&&+r.month===+m);
 const ext=raw=>{const x=raw?.sm79;return x&&typeof x==='object'&&!Array.isArray(x)?clone(x):{}};
 const validPeriod=(y,m)=>Number.isInteger(+y)&&+y>=1900&&+y<=2199&&Number.isInteger(+m)&&+m>=1&&+m<=12;
 const locks=s=>list(s?.sm79?.locks).filter(a=>a&&typeof a.companyId==='string'&&validPeriod(a.year,a.month)&&list(s.companies).some(c=>c.id===a.companyId));
 function compSummary(s,id,day,entries){
   const match=r=>id==='ALL'||r.companyId===id;
   const ledger=root.SM79Time.ledger({credits:list(s.compTimeCredits).filter(match),logs:list(s.overtimeLogs).filter(match),settlements:list(s.compTimeSettlements).filter(match),
     leaves:list(s.leaveRecords).filter(l=>match(l)&&l.type==='compensatory'&&l.compTimeLinked&&l.status==='confirmed').map(l=>({...l,compTimeEntries:entries(l)})),today:day});
   return {...ledger.totals,remaining:ledger.totals.available,issues:ledger.violations.length};
 }
 function period(c,y,m) {
   const type=c.payrollPeriodType, a=type==='prev16'?16:type==='custom'?Number(c.payrollCycleStartDay)||1:1, b=type==='prev16'?15:type==='custom'?Number(c.payrollCycleEndDay)||31:31;
   const date=(month,d)=>new Date(Date.UTC(y,month-1,Math.max(1,Math.min(d,new Date(Date.UTC(y,month,0)).getUTCDate())))).toISOString().slice(0,10);
   return {start:date(m-(a>b?1:0),a),end:date(m,b)};
 }
 function facts(s,id,y,m) {
   const c=s.companies.find(x=>x.id===id);
   if(!c)return null;
   const {start,end}=period(c,y,m);
   const within=d=>d>=start&&d<=end;
   const records=rows(s,id,y,m).map(({reconciliation,note,updatedAt,...r})=>r);
   const logs=list(s.overtimeLogs).filter(l=>l.companyId===id&&within(l.date));
   const leave=list(s.leaveRecords).filter(l=>l.companyId===id&&(l.startDate||l.date)<=end&&(l.endDate||l.startDate||l.date)>=start);
   const credits=list(s.compTimeCredits).filter(l=>l.companyId===id&&(within(l.earnedAt)||logs.some(o=>o.id===l.sourceId)));
   const settled=list(s.compTimeSettlements).filter(l=>l.companyId===id&&within(l.date));
   return {start,end,records,logs,leave,credits,settled};
 }
 function protect(old,s,permission){
   if(!old)return;
   const isLock=(l,k)=>key(l.companyId,l.year,l.month)===k;
   function deny(l){const e=Error(ym(l.year,l.month)+' 已鎖定，請先到「薪資月結」解鎖。');e.smClosed=true;throw e}
   for(const l of locks(old)){
     const {companyId:id,year:y,month:m}=l,k=key(id,y,m);
     if(!locks(s).some(x=>isLock(x,k))&&permission!==k)deny(l);
     if(!same(facts(old,id,y,m),facts(s,id,y,m))||!same(rows(old,id,y,m),rows(s,id,y,m)))deny(l);
   }
   let changed=0;
   const prev=new Map(list(old.records).map(r=>[r.id,r]));
   for(const r of list(s.records)){
     const before=prev.get(r.id);
     if(!before?.reconciliation?.reviewed||!r.reconciliation?.reviewed)continue;
     if(before.companyId!==r.companyId||+before.year!==+r.year||+before.month!==+r.month||!same(facts(old,before.companyId,before.year,before.month),facts(s,r.companyId,r.year,r.month))){
       r.reconciliation={...r.reconciliation,reviewed:false,changedAt:new Date().toISOString()};changed++;
     }
   }
   return changed
 }
 function notice(msg){
   const host=Array.from(document.querySelectorAll?.('dialog[open]')||[]).at(-1)||document.body;
   if(!host?.append)return;
   document.getElementById('n79status')?.remove();
   const n=document.createElement('div');n.id='n79status';n.setAttribute('role','status');n.textContent=msg;host.append(n);
   setTimeout(()=>n.remove(),4400)
 }
 function dialog(title,content){
   const el=document.createElement('dialog');el.className='n79';el.setAttribute('aria-label',title);
   el.innerHTML='<div class="n79-head"><b>'+esc(title)+'</b><button type="button" aria-label="關閉視窗" class="n79-close">×</button></div><div class="n79-body">'+content+'</div>';
   el.querySelector('.n79-close').onclick=()=>el.close();
   el.addEventListener('close',()=>el.remove(),{once:true});
   el.addEventListener('click',e=>e.stopPropagation());
   document.body.append(el);el.showModal();return el
 }
 function closeMonth(api){
   const c=api.company();if(!c){notice('請先設定一家公司。');return}
   let y=+api.year(), m=+api.month();
   const d=dialog('薪資月結','<div class="n79-period"><button type="button" aria-label="上個月">‹</button><b></b><button type="button" aria-label="下個月">›</button></div><div class="n79-review"></div>');
   const out=d.querySelector('.n79-review');
   d.querySelectorAll('.n79-period button').forEach((b,i)=>b.onclick=()=>{const dt=new Date(y,m+(i?0:-2),1);if(dt.getFullYear()<1900||dt.getFullYear()>2199)return;y=dt.getFullYear();m=dt.getMonth()+1;paint()});
   function paint(){
     const id=c.id, r=rows(api.state(),id,y,m), closed=api.locked(id,y,m),ready=r.length>0&&r.every(x=>x.reconciliation?.reviewed&&api.valid(x));
     d.querySelector('.n79-period b').textContent=y+' 年 '+m+' 月';
     const {start,end}=api.period(c,y,m), total=r.reduce((n,x)=>n+api.net(x),0);
     out.innerHTML=`<div class="n79-book"><span>${esc(c.name)} · ${esc(start)} 至 ${esc(end)}</span><strong>$${fmt(total)}</strong><span>${r.length} 張薪資單 · ${closed?'已鎖定':!r.length?'尚未登錄':ready?'已核對':'待核對'}</span></div>
      <p>${closed?'薪資、加班與請假已受保護。解鎖會留下紀錄。':ready?'鎖定後如要修改這期的薪資單或出勤，須先手動解鎖。':'請先到薪資頁新增並核對本月所有薪資單。'}</p>
      <div class="n79-list">${r.map(x=>'<div><span>'+esc(x.payDate||'未填入帳日')+' · '+(x.reconciliation?.reviewed&&api.valid(x)?'已核對':'待核對')+'</span><b>$'+fmt(api.net(x))+'</b></div>').join('')}</div>
      <button type="button" class="n79-go" ${!ready&&!closed?'disabled':''}>${closed?'解鎖本月':'鎖定本月'}</button>
      <h4>月結紀錄</h4><div class="n79-list">${list(api.state().sm79?.history).filter(x=>x?.companyId===id&&x.year===y&&x.month===m).slice(-6).reverse().map(x=>'<div><span>'+esc(new Date(x.at).toLocaleString('zh-TW'))+'</span><b>'+(x.lock?'鎖定':'解鎖')+' · $'+fmt(x.net)+'</b></div>').join('')||'尚無異動'}</div>`;
     out.querySelector('button').onclick=()=>{
       if(closed&&!root.confirm('確定解除 '+ym(y,m)+' 的月結鎖定？'))return;
       if(api.changeLock(id,y,m,!closed)){paint();notice(closed?'已解除鎖定':'本月已鎖定')}
     }
   }paint()
 }
 function connect(a){
   let baseline,permission='',dirty=0;
   const api={...a,esc,dialog,toast:notice,locked:(id,y,m)=>locks(a.state()).some(l=>key(l.companyId,l.year,l.month)===key(id,y,m)),
     commit(fn){
       const s=a.state(),snapshot=clone(s);
       try{
         s.sm79 ||= {};
         if(fn(s)===false||!a.save()){a.restore(snapshot);return false}
       }catch(e){a.restore(snapshot);if(!e.smClosed)notice('變更未儲存，請重新確認。');return false}
       a.render();return true;
     },
     changeLock(companyId,year,month,lock){
       if(!validPeriod(year,month))return false;
       const billed=rows(a.state(),companyId,year,month);
       if(lock===api.locked(companyId,year,month))return false;
       if(lock&&(!billed.length||!billed.every(x=>x.reconciliation?.reviewed&&api.valid(x)))){
         notice('請先核對本期的所有薪資單。');return false
       }
       const net=billed.reduce((sum,x)=>sum+api.net(x),0);
       if(!Number.isFinite(net))return false;
       const k=key(companyId,year,month),item={companyId,year,month,at:new Date().toISOString(),lock,net};
       permission=k;
       try{return api.commit(s=>{
         s.sm79.locks=locks(s).filter(t=>key(t.companyId,t.year,t.month)!==k);
         if(lock)s.sm79.locks.push(item);
         s.sm79.history=list(s.sm79.history).concat(item).slice(-360)
       })}finally{permission=''}
     },
     before(){
       try{dirty=protect(baseline,a.state(),permission)}
       catch(e){
         a.restore(clone(baseline));
         setTimeout(()=>{a.render();notice(e.message)},20);
         throw e;
       }
     },
     track(){baseline=clone(a.state());if(dirty)setTimeout(()=>notice('出勤或薪資有異動，請重新核對相關薪資單。'),70);dirty=0},
     mount(main,tab,backup){
       if(!main||!main.querySelector||!document.createElement||!main.insertBefore)return;
       main.querySelector('.n79bar')?.remove();
       if(!['dashboard','payroll','records','calendar','overtime'].includes(tab)&&!backup)return;
       const c=api.company();if(!backup&&!c)return;
       const b=document.createElement('section'); b.className='n79bar';b.setAttribute('aria-label','薪資與出勤工具');
       const icon={pay:'M3 4h18v16H3z M3 9h18M7 14h4M7 17h2M16 14h1',shift:'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18M8 16l2 2 5-4',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',reset:'M3 4v6h6M4 10a9 9 0 1 1 1 8M12 7v5l3 2'};
       const svg=p=>'<svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="'+icon[p]+'"/></svg>';
       const button=(k,t,fn)=>{const bt=document.createElement('button');bt.type='button';bt.dataset.n79=k;bt.innerHTML=svg(k)+'<span>'+t+'</span>';bt.onclick=fn;b.append(bt)};
       if(backup)button('reset','匯入前快照',()=>root.SMMerge.restore(api));
       else {
         const m=api.month(),y=api.year(),closed=api.locked(c.id,y,m);
         if(tab==='dashboard'){
           const r=root.SMForecast.summary(api);
           const label=document.createElement('div');label.className='n79-lead';
           label.innerHTML=`<span>${esc(c.name)} · ${m} 月預估實領</span><strong>$${fmt(r.net)}</strong><small>${r.diff==null?'加班 '+fmt(r.hours)+' h':'實領差額 '+(r.diff>0?'+':'')+'$'+fmt(r.diff)}</small>`;
           b.append(label);
         }
         if(tab!=='calendar'&&tab!=='overtime')button('pay','薪資預估',()=>root.SMForecast.open(api));
         if(!['records','payroll'].includes(tab))button('shift','批次加班與排班',()=>root.SMShifts.open(api));
         button('lock',closed?'已鎖定 · 月結':'薪資月結',()=>closeMonth(api));
         if(tab==='calendar')for(const day of main.querySelectorAll('.cal-cell[data-date],[data-v5="day"][data-date]')){
           const val=root.SMShifts.shiftFor?.(api.state(),c.id,day.dataset.date);
           if(val){const badge=document.createElement('span');badge.className='n79-shift';badge.textContent=val+'班';day.append(badge);day.setAttribute('aria-label',(day.getAttribute('aria-label')||day.dataset.date)+' '+val+'班')}
         }
       }
       const title=main.querySelector('.vh,.view-header,.page-head,.ss-head,.v5-page-head');
       if(title?.parentElement)title.after(b);else main.insertBefore(b,main.firstChild)
     }
   };
   root.SM79api=api;api.track();
   root.addEventListener?.('error',e=>{if(e.error?.smClosed)e.preventDefault()});
   return api;
 }
 root.SM79={connect,ext,protect,period,compSummary};
})(window);
