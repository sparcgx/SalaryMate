;(function(root){
 'use strict';
 const icon={
   assets:'M3 10 12 4l9 6H3Zm2 3v5m5-5v5m4-5v5m5-5v5M3 21h18',
   flow:'M3 7h17l-4-4M21 17H4l4 4',
   ocr:'M3 8V4h4m10 0h4v4m0 8v4h-4M7 20H3v-4M8 8h8v8H8zM2 12h20',
   sync:'M3 11a9 9 0 0 1 16-5l2 3m0-6v6h-6M21 13a9 9 0 0 1-16 5l-2-3m0 6v-6h6'
 };
 const titles={assets:'資產負債',flow:'現金流',ocr:'薪資單辨識',sync:'跨裝置同步'};
 const svg=k=>'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon[k]+'"/></svg>';
 function show(api,k){
   if(k==='ocr')return root.SM8OCR.open(api);
   if(k==='sync')return root.SM8Sync.open(api);
   return root.SM8Money.open(api,k)
 }
 function add(api,main,tab,backup){
   if(!main?.querySelector||!main.insertBefore||!root.document?.createElement)return;
   main.querySelector('.fin8')?.remove();
   const home=tab==='dashboard',pay=['payroll','records'].includes(tab),stock=['portfolio','investment'].includes(tab);
   if(!home&&!pay&&!backup&&!stock)return;
   const host=main.querySelector('.n79bar');
   const panel=document.createElement('section');panel.setAttribute('aria-label','個人財務');panel.className='fin8'+(home?' fin8home':' fin8mini');
   const fmt=n=>new Intl.NumberFormat('zh-TW',{style:'currency',currency:'TWD',maximumFractionDigits:2,minimumFractionDigits:0}).format(n);
   let report;
   if(home)try{report=root.SM8Money.summary(api)}catch{}
   function card(k){
     const cash=k==='flow',value=report?.[cash?'flow':'net'],good=Number.isFinite(value)&&!report.incomplete;
     const title=cash&&report?report.year+' 年 '+report.month+' 月淨現金流':'總淨值'+(report?.estimated?'（含估算）':'');
     return '<button type="button" class="fin8card" data-fin8="'+k+'"><span>'+svg(k)+titles[k]+'<i aria-hidden="true">↗</i></span><small>'+title+'</small><strong>'+(good?fmt(value):'查看明細')+'</strong></button>'
   }
   const btn=k=>'<button type="button" data-fin8="'+k+'">'+svg(k)+'<span>'+titles[k]+'</span></button>';
   panel.innerHTML=home?card('assets')+card('flow')+'<div class="fin8tools">'+btn('ocr')+btn('sync')+'</div>':(pay?btn('ocr')+btn('flow'):backup?btn('sync'):btn('assets')+btn('flow'));
   panel.onclick=e=>{const b=e.target.closest('[data-fin8]');if(b){e.stopPropagation();show(api,b.dataset.fin8)}};
   if(host){if(home)host.before(panel);else host.after(panel)}
   else main.insertBefore(panel,main.firstChild)
 }
 const connect=root.SM79.connect;
 root.SM79.connect=function(...args){
   const api=connect.apply(this,args),mount=api.mount;
   api.mount=(main,tab,backup)=>{mount(main,tab,backup);add(api,main,tab,backup)};
   return api
 };
})(window);
