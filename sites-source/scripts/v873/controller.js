function content(ctx){
  const g=chosen(ctx);
  if(!g){
    const attrs=ctx.n===5?'data-stock="asset"':'data-action="open-asset-modal"';
    return `<div class="sm873-box sm873-empty"><h3>智慧分析</h3>
      <h4>從一檔股票或 ETF 開始</h4><p>加入台股或美股標的後，即可查看收盤走勢、動能和持股風險。基金與其他市場目前無法判讀。</p>
      <button type="button" class="sm873-primary" ${attrs}>＋ 新增標的</button></div>${method()}`;
  }
  const v=SI.cached(g.a), r=v?.result;
  return `${header(ctx,g,v)}
    <div class="sm873-main">
      <div class="sm873-box sm873-market" aria-busy="${jobs.has(g.key)}">
        ${instrument(ctx,g,r)}${chartBlock(r,g.a)}
        ${!r?.bars.length?`<div class="sm873-blank"><span>${graphIcon}</span>${jobs.has(g.key)?'正在讀取歷史收盤價…':'尚未取得可用的收盤價'}</div>`:''}
        ${source(v,g)}
      </div>
      ${decision(g,v)}
    </div>
    ${compare(ctx,g,v)}
    <div class="sm873-main sm873-bottom">
      ${metrics(r)}
      <div class="sm873-side">${risks(r)}${exposure(g)}</div>
    </div>
    ${method()}${storage()}`;
}
function paint(){
  if(!focused())return;
  const {host}=live;
  const control=doc.activeElement;
  const key=host.contains(control)?control?.dataset?.sm873:'';
  const remember=[...host.querySelectorAll('details[open]')].map(e=>e.dataset.keep873||'events');
  unplot?.();unplot=null;
  const body=host.querySelector('.sm873-body');
  body.innerHTML=content(live);
  for(const d of body.querySelectorAll('details'))if(remember.includes(d.dataset.keep873||'events'))d.open=true;
  const g=chosen(live);
  if(g)unplot=attachPlot(host,SI.cached(g.a)?.result);
  if(key){
    const next=[...host.querySelectorAll('[data-sm873]')].find(e=>e.dataset.sm873===key&&e.dataset.val===control.dataset.val);
    if(next&&!next.disabled)next.focus({preventScroll:true});
  }
}
function stopUnused(keep=[]){
  for(const [key,ctl] of jobs)if(!keep.includes(key)){
    jobs.delete(key);ctl.abort();
  }
}
function pause(){
  clearTimeout(timer);stopUnused();
}
function dispose(){
  pause();watch?.disconnect();watch=null;unplot?.();unplot=null;live=null;
}
function pump(force=false){
  if(!focused())return;
  clearTimeout(timer);
  const groups=selected(live);
  stopUnused(groups.map(g=>g.key));
  if(doc.hidden||!groups.length||offline()){pause();paint();return;}
  const now=Date.now();
  for(const g of groups){
    if(jobs.has(g.key))continue;
    const v=SI.cached(g.a),err=errors.get(g.key);
    if(!force&&(v?.fresh||err&&now-err.at<60000))continue;
    errors.delete(g.key);
    const ctl=new AbortController();
    jobs.set(g.key,ctl);
    SI.load(g.a,{signal:ctl.signal,force}).then(()=>{
      if(!ctl.signal.aborted)errors.delete(g.key);
    }).catch(err=>{
      if(!ctl.signal.aborted&&err?.name!=='AbortError'){
        if(errors.size>=24)errors.delete(errors.keys().next().value);
        errors.set(g.key,{at:Date.now(),message:err?.message||'目前無法取得歷史收盤價。'});
      }
    }).finally(()=>{
      if(jobs.get(g.key)!==ctl)return;
      jobs.delete(g.key);
      if(!focused()||doc.hidden)return;
      paint();schedule();
    });
  }
  paint();schedule();
}
function schedule(){
  clearTimeout(timer);
  if(!focused()||doc.hidden||offline()||!chosen(live))return;
  // A fast clock check handles market close and stale data without touching
  // the DOM during a read, and avoids polling inactive instruments.
  timer=setTimeout(()=>{
    if(!focused())return dispose();
    const changed=selected(live).some(g=>!SI.cached(g.a)?.fresh&&!jobs.has(g.key)&&!errorFor(g));
    if(changed)pump();else schedule();
  },30000);
}
function refresh(){pump(true)}
function resume(){pump()}
function reset(){
  dispose();errors.clear();state.key='';state.other='';state.cursor='';
}
function detail(){
  const a=chosen(live)?.a;
  if(!a)return;
  if(live.options.detail)live.options.detail(a.id);
  else if(root.SM79api)root.SMPortfolio12?.open(root.SM79api,a.id);
}
function redraw(control){
  const g=chosen(live),host=live.host,box=host.querySelector('.sm873-chart');
  const r=g&&SI.cached(g.a)?.result;
  if(!box||!r)return paint();
  const expanded=box.querySelector('details')?.open;
  const refocus=doc.activeElement===control;
  unplot?.();unplot=null;
  box.outerHTML=chartBlock(r,g.a);
  if(expanded)host.querySelector('.sm873-ev')?.setAttribute('open','');
  unplot=attachPlot(host,r);
  if(refocus)host.querySelector('[data-sm873="'+control.dataset.sm873+'"][data-val="'+control.dataset.val+'"]')?.focus({preventScroll:true});
}
function control(e){
  if(!focused()||live.host!==e.currentTarget)return;
  const b=e.target.closest('[data-sm873]');
  if(!b||b.disabled||e.type!==(b.tagName==='BUTTON'?'click':'change'))return;
  const key=b.dataset.sm873, val=b.dataset.val, g=chosen(live);
  e.stopPropagation();
  switch(key){
    case 'asset':
      if(b.value===state.other)state.other=state.key;
      state.key=b.value;state.cursor='';return pump();
    case 'other':state.other=b.value;return pump();
    case 'uncompare':state.other='';return pump();
    case 'refresh':return refresh();
    case 'detail':return detail();
    case 'range':if([20,60,120].includes(+val)){state.range=+val;state.cursor='';}break;
    case 'line':if([20,60].includes(+val))state.ma[val]=!state.ma[val];break;
    case 'mode':state.mode=val==='drawdown'?val:'price';break;
    case 'shock':if([5,10,20].includes(+val))state.shock=+val;break;
    case 'local':SI.setOptIn(b.checked);break;
    default:return;
  }
  if(g&&['range','line','mode'].includes(key))return redraw(b);
  if(g)paint();
}
function mount(ctx){
  if(ctx.id!==token)return;
  const host=doc.querySelector('[data-signals873="'+ctx.id+'"]');
  if(!host)return;
  watch?.disconnect();unplot?.();unplot=null;
  live={...ctx,host};
  if(!doc.getElementById('signals873-style')){
    const s=doc.createElement('style');s.id='signals873-style';s.textContent=css;doc.head.append(s);
  }
  host.addEventListener('click',control);
  host.addEventListener('change',control);
  watch=new MutationObserver(()=>{
    if(live?.host===host&&!host.isConnected&&live.id===token)dispose();
  });
  watch.observe(doc.documentElement,{childList:true,subtree:true});
  pump();
}
function render(n,p,options={}){
  const groups=positions(p);
  if(!groups.some(g=>g.key===state.key)){state.key=groups[0]?.key||'';state.cursor='';}
  if(!groups.some(g=>g.key===state.other)||state.key===state.other)state.other='';
  const ctx={id:++token,n,options,groups};
  queueMicrotask(()=>mount(ctx));
  return `<section class="sm873" data-ui873="${n}" data-signals873="${ctx.id}" aria-label="智慧分析">
    <div class="sm873-hidden">金額遮蔽中，解除遮蔽後可查看智慧分析。</div><div class="sm873-body"></div>
  </section>`;
}
root.addEventListener('offline',()=>{pause();paint()});
root.addEventListener('online',()=>{if(focused()){errors.clear();pump()}});
root.addEventListener('pagehide',pause);
root.addEventListener('pageshow',resume);
doc.addEventListener('visibilitychange',()=>doc.hidden?pause():resume());
root.SMSignals873=Object.freeze({render,refresh,pause,resume,reset,positions,storageChanged:paint});
