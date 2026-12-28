/* Shared across the three views. Appearance and shortcut preferences stay on this device. */
(function(root){
 'use strict';
 const key='salarymate.studio12',doc=root.document;
 const load=()=>{try{return JSON.parse(root.localStorage.getItem(key))||{}}catch{return {}}};
 let pref=load(),current;
 function change(diff){
   pref={...pref,...diff};
   try{root.localStorage.setItem(key,JSON.stringify(pref))}catch{current?.toast?.('儲存空間無法使用，這次的設定僅在目前頁面生效。')}
   reflect();
 }
 const icons={
  remind:'M5 17h14l-2-3V9A5 5 0 0 0 7 9v5z M10 20q2 2 4 0M12 2v2',
  customize:'M3 4h7v7H3z M14 4h7v4h-7zM3 15h7v5H3z M14 12h7v8h-7z',
  privacy:'M3 3l18 18M9 5a12 12 0 0 1 12 7l-2 3M5 7l-3 5q5 9 14 6 M9 9a4 4 0 0 0 6 6',
  stock:'M3 20V4M3 20h18M6 14l4-5 4 3 7-8M16 4h5v5',
  quick:'M14 2L4 14h7l-1 8 10-13h-7z',
  overtime:'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0M12 7v5l3 2',
  leave:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1',
  backup:'M4 15v5h16v-5M12 3v13M7 11l5 5 5-5',
  appearance:'M12 2a10 10 0 1 0 0 20q3 0 2-4t4-4q4 0 4-3Q21 3 12 2ZM7 11h1M11 7h1M16 8h1',
  payroll:'M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6M9 12h6'
 };
 const names={remind:'智慧提醒',customize:'自訂首頁',privacy:'隱藏金額',stock:'個股明細與券商匯入',quick:'快捷操作',overtime:'記加班',leave:'記請假',payroll:'薪資紀錄',backup:'備份管理',appearance:'主題配色'};
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+icons[k]+'"/></svg>';
 const button=(k,label)=>'<button type="button" data-act12="'+k+'">'+icon(k)+'<span>'+(label||names[k])+'</span></button>';
 const levels=['soft','normal','bold'];
 function reflect(){
   const h=doc?.documentElement;if(!h?.setAttribute)return;
   h.setAttribute('data-wash',levels.includes(pref.tone)?pref.tone:'normal');
   h.toggleAttribute?.('data-plain12',!!pref.plain);
   for(const b of doc.querySelectorAll?.('[data-tone12]')||[])b.setAttribute('aria-pressed',String(b.dataset.tone12===h.getAttribute('data-wash')));
   for(const b of doc.querySelectorAll?.('[data-art12]')||[])b.setAttribute('aria-pressed',String(!pref.plain));
 }
 function controls(en){
   let t=levels.includes(pref.tone)?pref.tone:'normal';
   return '<div class="tone12"><div class="vista12" aria-hidden="true"></div><div class="tones12"><strong>'+(en?'Background intensity':'背景濃度')+'</strong><div role="group" aria-label="'+(en?'Intensity':'背景濃度')+'">'+levels.map((k,i)=>'<button type="button" aria-pressed="'+(t===k)+'" data-tone12="'+k+'">'+(en?['Soft','Classic','Rich']:['柔和','標準','濃彩'])[i]+'</button>').join('')+'</div><button type="button" aria-pressed="'+!pref.plain+'" data-art12>'+(en?'Scene art':'場景插畫')+'</button></div></div>';
 }
 const groups={
   5:[['.v5-home-summary','本月薪資'],['.v5-quick-actions','常用操作'],['.v5-home-grid','出勤與摘要'],['.v5-recent','最近薪資']],
   6:[['.hero-bento','薪資與收支'],['.bento-split-main','收入趨勢與出勤'],['.bento-grid-2','最近薪資與投資']],
   7:[['.grid.g-hero','薪資與本月狀態'],['.panel.mb','每月收入'],['.grid.g-3','今日與帳本摘要']]
 };
 const links=['overtime','leave','stock','payroll','backup','appearance'];
 function config(v){
   const saved=pref['view'+v]||{}, all=groups[v].map((_,i)=>i);
   const order=[...new Set([...(Array.isArray(saved.order)?saved.order:[]),...all])].filter(i=>all.includes(i));
   const hide=all.filter(i=>Array.isArray(saved.hide)&&saved.hide.includes(i));
   const pins=links.filter(k=>Array.isArray(pref.pins)&&pref.pins.includes(k));
   return {order,hide,pins}
 }
 function arrange(main,v){
   const {order,hide}=config(v);
   const nodes=groups[v].map(r=>main.querySelector(r[0]));
   const first=nodes.find(Boolean);if(!first)return;
   const parent=first.parentElement;
   const slots=nodes.filter(e=>e?.parentElement===parent).map(e=>parent.insertBefore(doc.createComment('section'),e));
   order.filter(i=>nodes[i]?.parentElement===parent).forEach((i,j)=>{
     const el=nodes[i];el.classList.toggle('hide12',hide.includes(i));slots[j].replaceWith(el);
   });
 }
 function customize(api){
   const v=api.view,d=api.dialog('自訂首頁','<div class="editor12"></div>'),host=d.querySelector('.editor12');
   let {order,hide,pins}=config(v);
   function draw(){
     host.innerHTML='<h3>首頁區塊 · '+v+'.0</h3><p>勾選要顯示的區塊，可用箭頭調整順序。每個介面分別記住排列。</p>'+
     order.map((id,i)=>'<div class="row12"><label><input type="checkbox" data-g12="'+id+'" '+(hide.includes(id)?'':'checked')+'>'+groups[v][id][1]+'</label>'+[-1,1].map(dir=>'<button type="button" data-dir12="'+dir+'" data-i12="'+i+'" aria-label="'+(dir<0?'上移':'下移')+groups[v][id][1]+'" '+(order[i+dir]==null?'disabled':'')+'>'+(dir<0?'↑':'↓')+'</button>').join('')+'</div>').join('')+
     '<h3>釘選捷徑</h3><p>三個介面共用，最多選三個。按 Ctrl 或 ⌘ + K 也可開啟快捷操作。</p><div class="pins12">'+links.map(k=>'<label><input type="checkbox" data-pin12="'+k+'" '+(pins.includes(k)?'checked':'')+'>'+names[k]+'</label>').join('')+'</div><div class="actions12"><button type="button" data-reset12>回復預設</button><button type="button" class="n79-go" data-save12>套用首頁</button></div>';
   }
   host.onchange=e=>{
     const t=e.target,a=t.dataset;
     if(a.g12!=null)hide=t.checked?hide.filter(i=>i!==+a.g12):[...hide,+a.g12];
     if(a.pin12){
       if(t.checked&&pins.length>=3){t.checked=false;api.toast('最多釘選三個捷徑。');return}
       pins=t.checked?[...pins,a.pin12]:pins.filter(k=>k!==a.pin12);
     }
   };
   host.onclick=e=>{
     const a=e.target.closest('button')?.dataset;if(!a)return;
     if(a.dir12){
       let i=+a.i12,j=i+Number(a.dir12);if(order[j]==null)return;
       [order[i],order[j]]=[order[j],order[i]];draw();
       host.querySelector('[data-i12="'+j+'"]:not(:disabled)')?.focus();
     }
     if(a.reset12!=null){order=groups[v].map((_,i)=>i);hide=[];pins=[];draw()}
     if(a.save12!=null){change({['view'+v]:{order,hide},pins});d.close();api.render()}
   };draw()
 }
 function go(route,month){
   const api=current,v=api.view,classic=v===5;
   if(['calendar','comptime','leave'].includes(route)&&Number.isInteger(month)&&month>=1&&month<=12)api.setMonth12(month);
   const dest={payroll:classic?'records':'payroll:ledger',calendar:classic?'calendar:calendar':'calendar:split',leave:classic?'calendar:leave':'calendar:leave-list',comptime:classic?'calendar:comp':'calendar:comptime',backup:classic?'settings:backup':'annual:backup',appearance:classic?'settings:appearance':'annual:appearance',dashboard:'dashboard'}[route];
   if(!dest)return;
   const [a,b]=dest.split(':'),click=s=>{let el=doc.querySelector(s);if(el)el.click();return !!el};
   const ok=click(v===7?'[data-nav="'+a+'"]':(classic?'.tab-btn':'.nav-tab')+'[data-tab="'+a+'"]');
   if(!ok){api.toast('請從導覽列開啟對應頁面。');return}
   if(b)click(v===7?'[data-nav="'+dest+'"]':classic?'[data-v5="'+(a==='calendar'?'work':'settings')+'-tab"][data-value="'+b+'"]':'[data-'+({calendar:'cal',annual:'ann',payroll:'payroll'})[a]+'-sub="'+b+'"]');
   root.scrollTo(0,0);
 }
 function action(k){
   const a=current;if(!a)return;
   if(k==='privacy'){privacy(!masked);return}
   if(k==='customize')return customize(a);
   if(k==='remind')return root.SMRemind12.open(a);
   if(k==='stock')return root.SMPortfolio12.open(a);
   if(k==='quick'){
     const d=a.dialog('快捷操作','<div class="quick12">'+[...links,'remind','customize','privacy'].map(x=>button(x,x==='privacy'&&masked?'顯示金額':'')).join('')+'</div><p>Ctrl / ⌘ + K 開啟快捷操作。隱藏金額僅遮蔽畫面，檔案與匯出內容仍保留原始資料。</p>');
     d.querySelector('.quick12').onclick=e=>{const b=e.target.closest('[data-act12]');if(b){d.close();action(b.dataset.act12)}};return
   }
   if(k==='overtime'||k==='leave'){
     if(!a.company())return a.toast('請先建立公司。');
     const act=a.view===5?'add-'+k:'open-'+k+'-modal';
     let b=doc.querySelector('[data-action="'+act+'"]');
     if(b)b.click();else{b=doc.createElement('button');b.type='button';b.hidden=true;b.dataset.action=act;doc.body.append(b);b.click();b.remove()}
     return
   }
   go(k)
 }
 // A visual mask only. No transaction, input value or exported data is changed.
 let masked=false,observer;
 function conceal(node){
   if(!node||node.nodeType!==1||node.matches('script,style,template,option,svg,[data-act12],#show12'))return;
   const value=Array.from(node.childNodes).filter(n=>n.nodeType===3).map(n=>n.data).join('');
   node.toggleAttribute('data-money12',/[$＄€¥£]|(?:NTD?|TWD|USD|JPY|HKD|EUR|CNY)\s*[+\-\d]|[\d,]+(?:\.\d+)?\s*(?:元|萬|億|股|張|%|％)|\d,\d{3}|^\s*[+\-−(]?\s*\d+(?:\.\d+)?\s*\)?\s*$/.test(value))
 }
 function scan(el){conceal(el);for(const n of el?.querySelectorAll?.('*')||[])conceal(n)}
 function privacy(on){
   masked=on;
   doc.documentElement.toggleAttribute('data-private12',on);observer?.disconnect();
   if(on){
     scan(doc.body);
     observer=new MutationObserver(batch=>{for(const m of batch){
       if(m.type==='characterData')conceal(m.target.parentElement);
       else{conceal(m.target);for(const el of m.addedNodes)if(el.nodeType===1)scan(el)}
     }});
     observer.observe(doc.body,{subtree:true,childList:true,characterData:true});
     const b=doc.createElement('button');b.id='show12';b.type='button';b.textContent='顯示金額';b.onclick=()=>privacy(false);doc.body.append(b);
     current.toast('金額已遮蔽。匯出檔案仍包含完整資料。')
   }else{
     doc.querySelector('#show12')?.remove();
     for(const e of doc.querySelectorAll('[data-money12]'))e.removeAttribute('data-money12')
   }
   doc.querySelectorAll('[data-act12="privacy"] span').forEach(t=>t.textContent=on?'顯示金額':'隱藏金額');
 }
 function attach(api){
   current=api;reflect();api.go12=go;
   const original=api.mount;
   api.mount=(main,tab,backup)=>{
     original(main,tab,backup);
     if(!main?.querySelector||!doc.createElement||!main.insertBefore)return;
     main.querySelectorAll?.('.added12').forEach(el=>el.remove());
     const home=tab==='dashboard',invest=tab==='portfolio'||tab==='investment';
     if(!home&&!invest&&!backup)return;
     let bar=main.querySelector('.n79bar');
     if(!bar){
       bar=doc.createElement('section');bar.className='n79bar added12';bar.setAttribute('aria-label','工作區工具');
       let title=main.querySelector('.vh,.view-header,.page-head,.ss-head,.v5-page-head');
       if(title)title.after(bar);else main.insertBefore(bar,main.firstChild)
     }
     if(home)arrange(main,api.view);
     const row=doc.createElement('div');row.className='tray12 added12';
     const ks=invest?['stock','quick']:home?['remind','quick','privacy','customize',...config(api.view).pins]:['remind','quick'];
     const n=home||backup?root.SMRemind12.items(api).length:0;
     row.innerHTML=(home?'<div class="art12" aria-hidden="true"></div>':'')+ks.map(k=>button(k,k==='remind'&&n?'智慧提醒 · '+n:k==='privacy'&&masked?'顯示金額':'')).join('');
     row.onclick=e=>{const b=e.target.closest('[data-act12]');if(b){e.stopPropagation();action(b.dataset.act12)}};
     bar.append(row);
     if(invest)root.SMPortfolio12.mount(main,api)
   }
 }
 root.SMStudio12={attach,controls};
 if(root.SM79?.connect){const connect=root.SM79.connect;root.SM79.connect=function(...args){const api=connect.apply(this,args);attach(api);return api}}
 doc?.addEventListener?.('click',e=>{
   const b=e.target.closest?.('[data-tone12],[data-art12]');if(!b)return;
   e.stopPropagation();change(b.dataset.tone12?{tone:b.dataset.tone12}:{plain:!pref.plain})
 },true);
 doc?.addEventListener?.('keydown',e=>{
   if(!current||!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k'||e.target.closest?.('textarea,input,select,[contenteditable]')||doc.querySelector('dialog[open],.modal-backdrop.open,.modal-overlay.open'))return;
   e.preventDefault();action('quick')
 });
})(window);
