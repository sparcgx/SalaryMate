'use strict';
const $=id=>document.getElementById(id),fr=$('frame'),statusLine=$('status'),log=$('log');
const styles='default glass autumn doodle cream dusk pencil studio macaron-luxe pixel-luxe'.split(' '),palettes='horizon aurora blossom opal citrus synthwave afterglow ember supernova riviera sorbet absinthe lagoon sunset ultraviolet reef'.split(' ');
let stopped=false,failures={},total=0,warn=new Map(),busy=false;
const choices=(id,list)=>$(id).replaceChildren(...list.map(k=>new Option(k,k)));
const nav67={dashboard:'',payroll:'ledger calculator yearend raises',calendar:'split overtime-list leave-list comptime',portfolio:'holdings transactions dividends insights signals',annual:'tax companies brackets appearance backup system'};
const nav5={dashboard:'',records:'',calendar:'calendar overtime leave comp',investment:'overview stocks transactions income insights analysis watchlist',tax:'overview tax tools',settings:'work tax brackets appearance backup system'};
const pages=v=>Object.entries(v===5?nav5:nav67).flatMap(([k,keys])=>keys.split(' ').map(s=>s?k+':'+s:k));
const sel=()=>Number($('ver').value);
function switchPages(){choices('page',pages(sel()));$('page').value=(sel()===5?'settings':'annual')+':appearance'}
$('ver').onchange=switchPages;switchPages();choices('style',styles);choices('palette',palettes);choices('width',[1440,1920,1280,1100,1024,860,768,430,390,360,320]);
const tick=()=>new Promise(r=>requestAnimationFrame(r));
const idle=()=>new Promise(r=>setTimeout(r,1));
const doc=()=>fr.contentDocument,win=()=>fr.contentWindow;
const item=e=>e.localName+(e.id?'#'+e.id:e.classList?.length?'.'+[...e.classList].slice(0,2).join('.'):'');
function resize(width){fr.style.width=width+'px';fr.style.transform='scale('+Math.min(1,(window.innerWidth-38)/width)+')';}
function issue(name,key,detail=''){const id=key+' '+name;const cur=failures[id]||={n:0,example:detail};cur.n++;}
const results=()=>Object.entries(failures).map(([k,v])=>k+' ×'+v.n+' '+v.example).join('\n');
async function setup(v){
 const fixture=await (await fetch('fixture.json')).json();
 const key='salarymate_v5_full_state';
 if (location.hostname!=='127.0.0.1' && location.hostname!=='localhost') throw Error('Use a clean localhost profile');
 if(!localStorage.getItem('layout_test_778') && localStorage.length)throw Error('Use a new empty localhost origin');
 localStorage.setItem('layout_test_778','1');localStorage.setItem('salarymate_v5_language','zh');
 const old=JSON.parse(localStorage.getItem(key)||'{}');
 if(localStorage.getItem(key)&&(!old.companies?.length||!old.companies.every(x=>String(x.name).startsWith('測試公司'))))throw Error('Use fresh test data');
 localStorage.setItem(key,JSON.stringify(fixture));localStorage.setItem('salarymate_ui_intro_72','1');localStorage.setItem('salarymate_shared_palette_v1','horizon');localStorage.setItem('salarymate_shared_style_v1','default');
 resize(1440);
 await new Promise((ok,fail)=>{fr.onload=ok;fr.onerror=fail;fr.src='SalaryMate.html?ui=v'+v+'&test='+Date.now()});
 for(let j=0;j<100&&!win().SalaryMateThemeBridge;j++)await tick();
 if(!win().SalaryMateThemeBridge)throw Error('no bridge '+v+' '+doc().body.innerText.slice(0,130));
 await tick();
}
function apply(style,palette){
 let bridge=win().SalaryMateThemeBridge;
 bridge.set({style,palette});
}
function showPage(v,page){
 const [main,sub]=page.split(':');
 const click=selector=>{let btn=doc().querySelector(selector);if(!btn)throw Error('MISSING '+selector);btn.click();};
 if(v===7){
   click('[data-nav="'+main+'"]');
   if(sub)click('[data-nav="'+page+'"]');
 }else if(v===6){
   click('.nav-tab[data-tab="'+main+'"]');
   if(sub)click('[data-'+({payroll:'payroll',calendar:'cal',portfolio:'port',annual:'ann'})[main]+'-sub="'+sub+'"]');
 }else{
   click('.tab-btn[data-tab="'+main+'"]');
   if(sub)click(main==='investment'?'[data-stock="tab"][data-id="'+sub+'"]':'[data-v5="'+({calendar:'work',tax:'annual',settings:'settings'})[main]+'-tab"][data-value="'+sub+'"]');
 }
 win().scrollTo(0,0);
}
const rect=e=>e.getBoundingClientRect();
const shared=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>3&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>3;
function measure(v,p,s,w){
 const d=doc(),root=d.documentElement,view=d.querySelector('main'),base=v+' '+p,extra=s+' '+w;
 const flag=(name,desc='')=>issue(name,base,extra+' '+desc);
 const max=root.clientWidth;
 if(root.scrollWidth-max>2)flag('body overflow',root.scrollWidth-max);
 if(!view||!view.textContent.trim())return flag('empty');
 const all=[...view.querySelectorAll('section,article,aside,header,form,nav,.grid,.row,.panel,.soft-card,.band,.ss-choices,.ss-grid,.ss-rail,.ss-main,.ss-card,.card,.stock-panel,.stock-stats,.v5-home-grid,.v5-tabs,.cal-grid,.cal-top,.sub-nav,.vh,.page-head,.view-header,.ss-head,.panel-head,.form-actions,.card-head,.ss-row,.ss-ui-grid,.action-row,button,select,input,.stock-heading,.stock-tabs')];
 const groups=new Set([view]);
 for(let e of all){
  const b=rect(e);if(!b.width||!b.height)continue;
  const cs=win().getComputedStyle(e);
  if(e.matches('section,aside,header,nav,form,.row,.grid,.panel,.soft-card,.band,.ss-choices,.ss-main,.ss-card,.card,.stock-panel,.page-head,.vh,.view-header,.cal-top,.panel-head,.card-head,.form-actions,.ss-head,.stock-heading,.stock-stats'))groups.add(e);
  if(e.scrollWidth-e.clientWidth>4&&cs.overflowX==='visible'&&e.clientWidth>0&&!e.matches('input,select')){
    const perf=e.matches('article.slip,.grid.g-hero')&&e.querySelector('.perf');
    const delta=e.scrollWidth-e.clientWidth;
    if(perf&&delta<=Math.abs(parseFloat(win().getComputedStyle(perf,'::after').right))&&
       !Array.from(e.querySelectorAll('*')).some(k=>rect(k).width&&rect(k).right>b.right+3&&win().getComputedStyle(k).visibility!=='hidden'))warn.set('perf',(warn.get('perf')||0)+1);
    else flag('spill '+item(e),delta);
  }
  if(cs.position==='relative'&&cs.top!=='auto'&&Math.abs(parseFloat(cs.top))>=15)flag('offset '+item(e),cs.top);
  if(b.right>max+3||b.left< -3){
   let a=e.parentElement;
   while(a&&a!==d.body&&a!==view&&win().getComputedStyle(a).overflowX==='visible')a=a.parentElement;
   if(a===view||a===d.body)flag('outside '+item(e));
  }
 }
 for(const e of groups){
   if(e.children.length>32)continue;
   const boxes=[];
   for(const c of e.children){
     const b=rect(c);if(b.width<=4||b.height<=4)continue;
     const cs=win().getComputedStyle(c);
     if(['absolute','fixed'].includes(cs.position)||cs.visibility==='hidden'||cs.display==='inline'||c.matches('svg,style,script,dialog,option,.sr-only'))continue;
     for(const [other,box] of boxes)if(shared(b,box))flag('collision '+item(e)+' '+item(other)+' '+item(c),Math.round(Math.min(b.bottom,box.bottom)-Math.max(b.top,box.top))+'px');
     boxes.push([c,b]);
   }
 }
 const bar=d.querySelector('.top-capsule,.ctx,.topbar');
 if(bar&&win().getComputedStyle(bar).position==='sticky'){
  const bottom=rect(bar).height+parseFloat(win().getComputedStyle(bar).top||0);
  for(const el of d.querySelectorAll('.ss-rail,.day-card,.day-inspector,.studio-preview,.studio-receipt-preview,.v5-agenda')){
    const cs=win().getComputedStyle(el);
    if(rect(el).width&&cs.position==='sticky'&&parseFloat(cs.top)<bottom-1)flag('sticky '+item(el),[cs.top,Math.round(bottom)]);
  }
 }
 total++;
}
async function run(mode){
 if(busy)return;busy=true;stopped=false;warn.clear();log.textContent='';total=0;failures={};
 try{
  for(const v of mode==='show'?[sel()]:[7,6,5]){
   statusLine.textContent='開啟 v'+v;await setup(v);
   const current=mode==='show'?$('page').value:(v===5?'settings':'annual')+':appearance';
   if(mode==='show'){apply($('style').value,$('palette').value);await tick();showPage(v,current);resize(+$('width').value);statusLine.textContent='預覽 '+v+' '+current;return;}
   if(mode==='pal'){await verifyPalettes(v,current);continue}
   for(const [i,s] of styles.entries()){
    resize(1440);apply(s,i%3===1?'ultraviolet':i%3===2?'riviera':'horizon');await tick();
    for(const page of pages(v)){
     if(stopped)return;
     try{resize(1440);showPage(v,page);
     for(const width of [1440,1024,390]){
       resize(width);void doc().documentElement.clientWidth;win().dispatchEvent(new (win().Event)('resize'));
       measure(v,page,s,width);
     }}catch(e){issue(e.message,String(v)+' '+page,s)}
    }
    statusLine.textContent='v'+v+' '+s+' '+total;log.textContent=results();await tick();
   }
  }
  statusLine.textContent='DONE '+total+' 檢查，'+Object.keys(failures).length+' 類異常，'+(warn.get('perf')||0)+' 處票券裝飾';log.textContent=results();
 }catch(e){log.textContent=results()+'\n'+e.stack;statusLine.textContent+=' ERROR'}finally{busy=false}
}
$('run').onclick=()=>run('all');$('show').onclick=()=>run('show');$('stop').onclick=()=>{stopped=true};$('pal').onclick=()=>run('pal');


async function verifyPalettes(v,page){
 const d=doc(),cw=win(),style=(el,pseudo)=>cw.getComputedStyle(el,pseudo),br=cw.SalaryMateThemeBridge;
 showPage(v,page);
 for(const s of styles){
   apply(s,'horizon');await tick();
   let paints=new Set(),scenes=new Set(),strokes=new Set();
   for(let n=0;n<palettes.length;n++){
     if(stopped)return;
     const pal=palettes[(n+1)%16],key=[v,s].join(' ');
     const cards=()=>Array.from(d.querySelectorAll('button.sv-choice'));
     if(cards().length!==16)throw Error(key+' count '+cards().length);
     const btn=cards().find(e=>e.dataset.sv===pal);
     btn.click();for(let loop=0;loop<70&&br.get().palette!==pal;loop++)await tick();
     const now=br.get();
     const attr=d.documentElement.getAttribute(v===5?'data-v5-palette':'data-palette');
     if(now.style!==s||now.palette!==pal||attr!==pal)issue('mismatch',key,JSON.stringify([pal,now,attr]));
     const act=cards().filter(e=>e.getAttribute('aria-pressed')==='true');
     if(act.length!==1||act[0]?.dataset.sv!==pal||!act[0]?.querySelector('.sv-tick svg'))issue('marked',key,pal+' '+act.length);
     const a=act[0]||cards()[0],scene=a.querySelector('.sv-scene');
     if(!rect(scene).width)issue('hidden',key,pal);
     scenes.add(style(scene).backgroundImage);strokes.add(style(scene,'::before').backgroundImage);
     const surface=v===7?d.querySelector('.desk-layer'):d.body;
     const bg=style(surface).backgroundImage;paints.add(bg);
     if(!bg.includes('radial-gradient'))issue('no mesh',key,pal+' '+bg.slice(0,70));
     total++;
   }
   const counts=[paints.size,scenes.size,strokes.size];
   if(counts.some(a=>a!==16))issue('distinct',v+' '+s,counts.join('/'));
   statusLine.textContent='配色 v'+v+' '+s+' '+total;log.textContent=results();await tick();
 }
}


async function verify79(){
 if(busy)return;
 busy=true;log.innerText='';let count=0;
 const say=m=>log.textContent+=m+'\n';
 for(const v of [7,6,5]){
  try{
   statusLine.textContent=v+' 啟動';
   await setup(v);await tick();
   const w=win(),d=doc(),a=w.SM79api;
   const ok=(x,n)=>{if(!x)throw Error(n);count++};
   const get=q=>{const el=d.querySelector(q);if(!el)throw Error('MISSING '+q+' '+d.body.innerText.slice(0,105));return el};
   const click=q=>get(q).click();
   const open=(i)=>click('.n79bar button:nth-of-type('+i+')');
   const end=async()=>{click('.n79-close');await tick();await idle()};
   ok(a,'api '+d.body.innerText.slice(0,90));ok(a.company()?.id==='a','company');
   ok(d.querySelectorAll('.n79bar button[data-n79]').length===3,'tools '+d.body.innerText.slice(0,90));
   const size=width=>{resize(width);void d.body.offsetWidth;w.dispatchEvent(new w.Event('resize'))};
   function fit(name){const el=get('dialog.n79[open]');ok(el.scrollWidth<=el.clientWidth+2,name+' overflow '+el.scrollWidth+'/'+el.clientWidth);ok(el.getBoundingClientRect().width<=d.documentElement.clientWidth,name+' wide')}
   for(const s of styles){
    apply(s,s==='pixel-luxe'||s==='dusk'?'ultraviolet':'horizon');
    for(const i of [1,2,3]){
     open(i);for(const sizeVal of [1440,768,390,360]){size(sizeVal);fit(s+' '+i+' '+sizeVal)}
     get('dialog.n79').close();get('dialog.n79').remove();
    }
   }
   size(390);apply('default','horizon');
   open(1);ok(get('[data-sf-annual]').innerText.includes('年度收入預測'),'年度');
   const field=get('[data-sf-field="target"]');field.value=61234;field.dispatchEvent(new w.Event('input',{bubbles:true}));click('.sf-go');
   ok(JSON.stringify(a.state().sm79?.goals||{}).includes('61234'),'goal');await end();
   open(2);click('[data-cmd="sat"]');click('[data-cmd="h10"]');const len=a.state().overtimeLogs.length;click('[data-cmd="save"]');ok(a.state().overtimeLogs.length>len,'batch '+get('.smb79').innerText.slice(-218));
   click('[data-cmd="undo"]');ok(a.state().overtimeLogs.length===len,'undo');await end();
   const r=a.state().records.find(r=>r.companyId==='a'&&r.year==2026&&r.month==1);
   ok(r,'record '+a.year()+' '+a.month());
   ok(!a.changeLock(r.companyId,r.year,r.month,true),'lock before review');
   ok(a.commit(s=>{
     let z=s.records.find(x=>x.id===r.id);z.reconciliation={reviewed:true};
     if(v===5){
       const rec=w.SalaryMateReconcile;
       z.reconciliation.actual=Object.fromEntries(rec.rows(z).map(row=>[row.key,row.expected]));
       z.reconciliation.fingerprint=rec.fingerprint(z,{warnings:[],logs:[],leave:[0,0,0,'unsynced'],leaves:[]});
     }
   }),'review before lock');
   ok(a.changeLock(r.companyId,r.year,r.month,true),'lock');
   ok(a.state().sm79.history.at(-1).net===a.net(r),'lock amount');
   const base=r.baseSalary;
   ok(!a.commit(s=>{s.records.find(z=>z.id===r.id).baseSalary+=200}),'lock bypass');
   ok(a.state().records.find(z=>z.id===r.id).baseSalary===base,'rollback');
   ok(a.changeLock(r.companyId,r.year,r.month,false,0),'unlock');
   ok(a.commit(s=>{s.records.find(z=>z.id===r.id).reconciliation={reviewed:true}}),'review');
   ok(a.commit(s=>{s.records.find(z=>z.id===r.id).baseSalary+=200}),'write');
   ok(!a.state().records.find(z=>z.id===r.id).reconciliation?.reviewed,'needs review');
   showPage(v,(v===5?'settings':'annual')+':backup');ok(d.querySelector('.n79bar [data-n79=reset]')?.offsetWidth,'snapshot '+d.body.dataset.page+' '+d.querySelector('.n79bar')?.innerText);
   showPage(v,v===5?'calendar:calendar':'calendar:split');ok(d.querySelector('.n79bar')?.innerText.includes('批次加班'),'calendar');
   say('v'+v+' PASS '+count);
  }catch(e){say('v'+v+' '+e.stack.slice(0,350))}
 }
 statusLine.textContent='DONE '+count+' assertions';busy=false;
}
$('check79').onclick=verify79;


$('cross79').onclick=async()=>{
 if(busy)return; busy=true; log.innerText='';let count=0;
 try{
  const ok=(expr,n)=>{if(!expr)throw Error(n);count++};
  await setup(7);
  const target=JSON.stringify(['a',2027,1]);
  const api=win().SM79api;
  ok(api.commit(s=>{
   s.sm79.shifts=[{companyId:'a',schedule:{mode:'custom',anchor:'2026-12-31',cycle:'日夜休休'}}];
   s.sm79.goals={[target]:{target:64321}};
   s.records.find(x=>x.companyId==='a'&&x.year==2026&&x.month==1).reconciliation={reviewed:true}
  }),'write');
  ok(api.changeLock('a',2026,1,true),'lock');
  win().SMMerge.checkpoint(api.state());
  for(const v of [6,5,7]){
   statusLine.textContent='跨介面 '+v;
   await new Promise((ok,fail)=>{fr.onload=ok;fr.onerror=fail;fr.src='SalaryMate.html?ui=v'+v+'&test='+Date.now()});
   for(let j=0;j<120&&!win().SM79api;j++)await tick();
   await tick();
   const w=win(),a=w.SM79api;
   ok(a?.view===v,'API');
   ok(a.state().sm79.goals[target].target===64321,'goal');
   ok(a.locked('a',2026,1),'lost lock');
   ok(!a.locked('b',2026,1),'wrong company');
   ok(w.SMShifts.shiftFor(a.state(),'a','2027-01-01')==='夜','shift');
   ok(w.SMShifts.shiftFor(a.state(),'b','2027-01-01')==='','shift company');
   ok(!a.commit(s=>{s.records.find(z=>z.companyId==='a'&&z.year==2026&&z.month==1).baseSalary+=200}),'lock bypass');
   ok(a.commit(s=>{s.sm79.lastViewTest=v}),'other save');
   ok(w.SalaryMateShell.completeExport(a.state()).sm79.goals[target].target===64321,'export');
   w.SMMerge.restore(a);
   const pane=doc().querySelector('dialog.n79[open]');
   ok(pane?.querySelector('[data-restore]'),'open snapshot');
   pane.close();await tick();
   log.textContent+='v'+v+' PASS '+count+'\n';
  }
  statusLine.textContent='DONE '+count;
 }catch(e){log.textContent+=e.stack.slice(0,245);statusLine.textContent+=' ERROR'}finally{busy=false}
}

$('t12').onclick=async()=>{
 if(busy)return;
 busy=true;log.innerText='';let count=0;
 const ok=(t,m)=>{if(!t)throw Error(m);count++};
 for(const v of [7,6,5]){
  try{
   statusLine.textContent='工作區 '+v;
   await setup(v);localStorage.removeItem('salarymate.studio12');await setup(v);
   win().fetch=async()=>{throw new TypeError('Offline CSV QA')};
   Object.defineProperty(win().navigator,'onLine',{value:false,configurable:true});
   const d=doc(),w=win(),a=w.SM79api,q=s=>d.querySelector(s),click=s=>{let el=q(s);ok(el,'missing '+s);el.click()},close=async()=>{q('dialog[open]')?.close();await tick()};
   const action=k=>click('.tray12 [data-act12="'+k+'"]'),bounds=(sel,label)=>{let el=q(sel);ok(el&&el.clientWidth&&el.scrollWidth<=el.clientWidth+2,label+' overflow '+el?.scrollWidth+'/'+el?.clientWidth)};
   showPage(v,'dashboard');resize(390);await tick();
   ok(a,'dashboard '+d.body.innerText.slice(0,100));
   action('privacy');ok(q('html[data-private12]')&&q('[data-money12]'),'privacy');click('#show12');ok(!q('[data-money12]'),'privacy reset');
   action('quick');bounds('.quick12','quick');await close();
   action('customize');bounds('.editor12','editor');click('[data-g12="0"]');click('[data-i12="0"][data-dir12="1"]');click('[data-pin12="stock"]');click('[data-save12]');await tick();
   ok(q('.hide12')&&q('.tray12 [data-act12=stock]'),'custom');
   action('customize');click('[data-reset12]');click('[data-save12]');await tick();ok(!q('.hide12'),'reset');
   action('remind');bounds('.rem12','reminders');click('[data-rem12="settings"]');q('.rem12 [name=payday]').value='15';click('[data-rem12="save"]');await tick();
   ok(a.state().sm79.reminders.profiles[0].payday===15,'reminder prefs');await close();
   showPage(v,(v===5?'settings':'annual')+':appearance');await tick();bounds('.tone12','tone');
   const bg=()=>w.getComputedStyle(q(v===7?'.desk-layer':'body')).backgroundImage;
   const paints=new Set();for(const t of ['bold','normal','soft']){click('[data-tone12="'+t+'"]');ok(q('html').dataset.wash===t,'tone');paints.add(bg())}
   ok(paints.size===3,'wash '+paints.size);click('[data-art12]');ok(q('html[data-plain12]'),'plain');click('[data-art12]');click('[data-tone12="normal"]');
   showPage(v,v===5?'investment:stocks':'portfolio:holdings');await tick();action('stock');click('[data-pf="csv"]');
   bounds('.pf12','pf');const el=q('.pf12 textarea');el.value='日期,代號,交易類型,股數,成交價\n2026-12-28,0050,買入,100,72';el.dispatchEvent(new w.Event('input',{bubbles:true}));click('[data-pf="preview"]');await tick();
   ok(q('[data-pf="confirm"]')?.disabled,'no confirmation '+q('.pf12').innerText.slice(-125));bounds('.pf12','csv');
   // A price refresh between preview and confirmation must not overwrite the changed asset or import silently.
   const before=a.state().stockPortfolio.transactions.length;
   Object.assign(a.state().stockPortfolio.assets[0],{quotePrice:178.5,quoteDate:'2026-12-28',quoteFx:1});
   click('[data-pf="ack"]');click('[data-pf="confirm"]');await tick();
   ok(q('[data-pf="error"]')?.innerText.includes('重新預覽')&&a.state().stockPortfolio.transactions.length===before,'stale preview was not rejected');
   click('[data-pf="preview"]');await tick();click('[data-pf="ack"]');click('[data-pf="confirm"]');await tick();
   ok(a.state().stockPortfolio.transactions.length===before+1&&a.state().stockPortfolio.assets.find(r=>r.id==='tw1')?.quotePrice===178.5,'import must preserve refreshed quote '+q('[data-pf="error"]')?.innerText);
   ok(JSON.stringify(a.state().stockPortfolio).includes('0050'),'csv saved '+(q('[data-pf="error"]')?.textContent||q('#n79status')?.textContent||q('.pf12')?.innerText.slice(-85)));await close();
   showPage(v,'dashboard');action('quick');click('.quick12 [data-act12=backup]');ok(q('[data-n79=reset]'),'jump to backup');
   log.textContent+='v'+v+' PASS '+count+'\n';
  }catch(e){log.textContent+=v+' '+e.stack.slice(0,270)+'\n'}
 }
 busy=false;statusLine.textContent='工作區完成 '+count;
};
$('combo').onclick=async()=>{
 const summary=[];
 for(const fn of [$('t12').onclick,verify79,$('cross79').onclick,()=>run('pal'),()=>run('all')]){
  await fn();summary.push(statusLine.textContent+' '+log.textContent.slice(0,600));if(stopped)break;
 }
 log.textContent=summary.join('\n');statusLine.textContent='ALL DONE'
};
