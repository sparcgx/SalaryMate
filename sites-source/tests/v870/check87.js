'use strict';
// Same isolated localhost fixture, guard and iframe as check.js. No market requests.
async function verify87(){
 if(busy)return false;
 busy=true;stopped=false;log.textContent='';
 const say=line=>{log.textContent+=line+'\n'};
 let count=0,errors=0,layouts=0;
 const ok=(condition,message)=>{if(!condition)throw Error(message);count++};
 const widths=[1440,390,320],tools=['brokers','allocation','plans','alerts','goals'];
 const offline=()=>{
   const w=win();
   w.fetch=async()=>{throw new TypeError('Offline investment QA')};
   Object.defineProperty(w.navigator,'onLine',{value:false,configurable:true});
 };
 try{
  for(const v of [7,6,5]){
   if(stopped)break;
   let step='fixture';
   const mismatches=new Map();
   const mark=name=>{step=name;statusLine.textContent='v8.7 · 介面 '+v+' · '+step};
   try{
    mark('載入測試帳本');await setup(v);offline();
    const w=win(),d=doc(),api=w.SM79api;
    const stockPage=v===5?'investment:stocks':'portfolio:holdings';
    const panel='.g87-nav ',modal='dialog.n79[open]';
    const get=selector=>d.querySelector(selector),inside=selector=>get(modal)?.querySelector(selector);
    const click=(selector,scope=inside)=>{
     const el=scope(selector);
     ok(el&&!el.disabled,'missing/disabled '+selector+' '+(inside('[role=status]')?.innerText||'').slice(0,95));
     el.click()
    };
    const open=k=>{
     click(panel+'[data-go87="'+k+'"]',get);
     ok(get(modal),'no dialog '+k)
    };
    const end=async()=>{get(modal)?.close();await tick();ok(!get(modal),'unexpected open dialog')};
    const set=(sel,value)=>{
     const el=inside(sel);ok(el,'missing '+sel);el.value=String(value);
     el.dispatchEvent(new w.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
    };
    const fit=(width,key)=>{
     resize(width);
     const dialog=get(modal);
     ok(dialog,'missing '+key);
     const box=rect(dialog);
     const check=(pass,reason)=>{
      if(!pass){
       const k=key+' '+reason;
       if(!mismatches.has(k))mismatches.set(k,step+' @'+width)
      }
     };
     check(box.width>0&&box.left>=-2&&box.right<=width+2,'viewport');
     check(dialog.scrollWidth<=dialog.clientWidth+3,'scroll '+dialog.scrollWidth+'/'+dialog.clientWidth);
     const area=dialog.querySelector('.n79-body'),title=dialog.querySelector('.n79-head');
     const clip=area&&w.getComputedStyle(area).overflowY==='auto'?rect(area):null;
     if(clip){
      check(clip.height>40&&clip.top>=rect(title).bottom-1,'header covers form');
      check(area.scrollWidth<=area.clientWidth+3,'inner scroll '+area.scrollWidth+'/'+area.clientWidth)
     }
     const visible=[];
     for(const el of dialog.querySelectorAll('button,input,select,textarea')){
      const b=rect(el);
      if(!b.width||!b.height||el.closest('details:not([open]),[hidden],.i83-scroll')||
         w.getComputedStyle(el).visibility!=='visible')continue;
      const table=el.closest('table');
      if(table&&['auto','scroll'].includes(w.getComputedStyle(table.parentElement).overflowX))continue;
      const name=el.name||el.getAttribute('aria-label')||el.innerText?.trim().slice(0,14)||item(el);
      check(b.left>=box.left-2&&b.right<=box.right+2,'outside '+name);
      if(el.tagName==='BUTTON')check(el.scrollWidth<=el.clientWidth+3,'button text '+name);
      const bounds=clip&&area.contains(el)?{left:b.left,right:b.right,top:Math.max(clip.top,b.top),bottom:Math.min(clip.bottom,b.bottom)}:b;
      for(const other of visible)if(shared(bounds,other.b))check(false,'overlap '+other.name+' / '+name);
      visible.push({b:bounds,name})
     }
     check(visible.length>1,'missing controls');layouts++
    };
    ok(api?.view===v&&w.SMInvest83&&w.SMHub87&&w.SMAllocation87&&w.SMAlerts87&&w.SMBrokers87,'investment modules');
    const state=()=>api.state(),txs=()=>state().stockPortfolio.transactions;
    ok(txs().some(t=>t.id==='t0')&&state().stockPortfolio.assets[0]?.symbol==='2330','expected synthetic fixture');
    const today=api.today12();
    // Keep one eligible purchase even on machines dated before the fixture.
    if(txs().find(t=>t.id==='t0').date>today){
     ok(api.commit(s=>{s.stockPortfolio.transactions.find(t=>t.id==='t0').date=today}),'fixture date')
    }
    showPage(v,stockPage);await tick();
    const allWidths=k=>{for(const width of widths)fit(width,k)};
    const ext=()=>state().sm79?.invest87||{};
    const info=()=>inside('[role=status]')?.textContent||inside('[role=alert]')?.textContent||'';
    const t0=txs().find(t=>t.id==='t0'),start=t0.date.slice(0,7),n0=txs().length;
    const b=k=>click('[data-br="'+k+'"]'),a=k=>click('[data-al87="'+k+'"]'),r=k=>click('[data-risk87="'+k+'"]');
    const g=k=>click('[data-g87="'+k+'"]'),pf=k=>click('[data-pf="'+k+'"]');
    const input=(k,x)=>set('[name="'+k+'"]',x);
    for(const [i,styleName] of styles.entries()){
     if(stopped)break;
     resize(1440);apply(styleName,['horizon','ultraviolet','riviera'][i%3]);await tick();
     for(const width of widths){
      resize(width);
      const buttons=[...d.querySelectorAll(panel+'[data-go87]')].map(el=>rect(el)).filter(box=>box.width&&box.height);
      ok(buttons.length===tools.length,styleName+' nav buttons @'+width);
      for(const [j,box] of buttons.entries()){
       if(box.left< -2||box.right>width+2||buttons.slice(j+1).some(other=>shared(box,other)))
        mismatches.set('nav '+tools[j],styleName+' @'+width);
      }
     }
     for(const k of tools){
      mark(styleName+' / '+k);
      open(k);for(const width of widths)fit(width,k);
      await end()
     }
    }
    if(stopped)break;
    resize(390);apply('default','horizon');showPage(v,stockPage);await tick();

    mark('券商日初餘額與確認');
    open('brokers');b('opening');input('amount',12345.67);input('currency','TWD');
    allWidths('opening');
    b('save');ok(!Object.keys(ext().brokers||{}).length&&inside('[name=ack]'),'ack required');
    click('[name=ack]');b('save');await tick();
    const opened=x=>Object.values(x.brokers||{}).some(o=>o.kind==='opening'&&o.currency==='TWD'&&o.amount===12345.67&&o.date===today);
    ok(opened(ext()),'opening '+info());
    for(const k of ['hold','schedule','checks','journal']){
     b(k);ok(inside('[data-br="'+k+'"]').getAttribute('aria-pressed')==='true','tab '+k);
     allWidths('brokers '+k)
    }
    await end();

    mark('資產配置與再平衡');
    open('allocation');
    for(const key of ['currency','industry','account','symbol','market']){
     input('group',key);ok(inside('[name=group]').value===key&&inside('[name=percent]'),'allocation '+key)
    }
    input('budget',1200);input('percent',95);a('saveTarget');
    ok(!ext().targets?.market,'invalid total saved');
    a('equal');a('simulate');
    ok(inside('[data-al-total] b')?.textContent.includes('100%'),'simulation '+info());
    a('saveTarget');await tick();
    ok(ext().targets?.market?.budget===1200,'market target '+info());await end();

    mark('定期計畫與成交核對');
    open('plans');a('new');input('name','測試月投入');input('start',start);input('end',start);
    input('day',1);input('assetId','tw1');input('amount',4500);allWidths('plan editor');
    a('savePlan');await tick();
    ok(ext().plans?.[0]?.items?.[0]?.amount===4500,'plan '+info());
    a('link');click('[name=txId][value=t0]');allWidths('match purchase');a('saveLink');await tick();
    ok(ext().plans[0].links?.[0]?.txId==='t0'&&txs().length===n0,'link '+info());
    const [y,m]=start.split('-').map(Number),cash=w.SMHub87.month(api,y,m);
    ok(cash.planned===4500&&cash.paid===1010&&cash.unmatched===3490,'cash flow '+[cash.planned,cash.paid,cash.unmatched]);
    await end();

    mark('到價條件與重複攔截');
    open('alerts');
    const rule=()=>{r('add');input('assetId','tw1');input('kind','above');input('value',188.5)};
    rule();allWidths('alert editor');r('save');await tick();
    const assigned=x=>x.alerts?.filter(t=>t.assetId==='tw1'&&t.kind==='above'&&t.value===188.5).length===1;
    ok(assigned(ext()),'alert '+info());
    rule();r('save');ok(assigned(ext())&&info().includes('已存在'),'duplicate rule '+info());
    await end();

    mark('預算與財務目標');
    open('goals');g('now');const current=today.slice(0,7);
    ok(inside('[name=period]').value===current,'current month');
    click('[data-budget87] summary');input('rate',25);input('reserve',2000);allWidths('budget editor');
    click('[data-limit87] [type=submit]');await tick();
    ok(ext().budgets?.[current]?.rate===25,'budget '+info());
    g('next');ok(inside('[name=reserve]')?.valueAsNumber===2000,'inherited budget');
    g('new');input('title','測試預備金');input('kind','manual');input('target',80000);input('amount',20000);
    allWidths('goal editor');click('[data-goal87] [type=submit]');await tick();
    ok(ext().goals?.[0]?.amount===20000&&inside('.g87')?.textContent.includes('25%'),'goal '+info());
    ok(txs().length===n0,'unexpected trade');await end();

    mark('CSV 自訂欄位與匯入確認');
    const headers=['日期','代號','交易類型','股數','QA87金額欄'],csvKey=JSON.stringify(headers);
    const csv=async qty=>{
     click('.tray12 [data-act12=stock]',get);pf('csv');
     set('.pf12 textarea',headers.join(',')+'\n'+today+',0050,買入,'+qty+',72');
     pf('preview');await tick()
    };
    await csv(100);
    ok(inside('[data-pf=map-price]')?.value==='-1','unknown header matched');
    set('[data-pf=map-price]',4);pf('preview');await tick();
    ok(inside('.g87-compare')?.textContent.includes('0050'),'compare '+inside('[data-pf=error]')?.textContent);
    if(!inside('[data-pf=remember87]')?.checked)pf('remember87');
    ok(!ext().csv?.[csvKey]&&!inside('[data-pf=remembered87]')?.textContent&&txs().length===n0&&inside('[data-pf=confirm]')?.disabled,'preview wrote to ledger');
    allWidths('CSV preview');
    pf('ack');pf('confirm');await tick();
    ok(ext().csv?.[csvKey]?.map?.price===4&&txs().length===n0+1,'save CSV mapping '+inside('[data-pf=error]')?.textContent);
    await end();
    mark('第二份 CSV 套用同欄位');
    await csv(50);
    ok(inside('[data-pf=remembered87]')?.textContent.includes('已套用')&&inside('[data-pf=map-price]')?.value==='4'&&inside('.g87-compare'),'mapping not applied');
    await end();
    const verifySaved=(s,label)=>{
     const x=s.sm79?.invest87||{},p=s.stockPortfolio;
     ok(opened(x)&&assigned(x),label+' broker/alert');
     ok(x.targets?.market?.budget===1200&&x.targets.market.ratios[0].percent===100,label+' allocation');
     ok(x.plans?.[0]?.links?.[0]?.txId==='t0'&&x.plans[0].items[0].assetId==='tw1',label+' plan');
     ok(x.budgets?.[current]?.reserve===2000&&x.goals?.[0]?.name==='測試預備金'&&x.goals[0].target===80000,label+' budget/goals');
     ok(x.csv?.[csvKey]?.map?.price===4&&p.transactions.length===n0+1&&p.assets.some(o=>o.symbol==='0050'),label+' CSV')
    };
    verifySaved(state(),'ledger');verifySaved(w.SalaryMateShell.completeExport(state()),'backup');
    mark('五項工具金額遮蔽');
    showPage(v,'dashboard');await tick();click('.tray12 [data-act12=privacy]',get);
    showPage(v,stockPage);await tick();
    ok(get('html[data-private12]')&&get('[data-money12]'),'disabled mask');
    for(const k of tools){
     click(panel+'[data-go87="'+k+'"]',get);ok(!get(modal),'private dialog '+k)
    }
    click('#show12',get);ok(!get('[data-money12]')&&!get('html[data-private12]'),'privacy reset');
    mark('重開帳本');
    // Keep the saved ledger. Calling setup again would replace it with the fixture.
    await new Promise((resolve,reject)=>{
     fr.onload=resolve;fr.onerror=()=>reject(Error('reload failed'));
     fr.src='SalaryMate.html?ui=v'+v+'&test='+Date.now()
    });
    for(let n=0;n<120&&!win().SM79api;n++)await tick();
    offline();await tick();
    ok(win().SM79api?.view===v,'reload API');
    const fresh=win().SM79api;
    verifySaved(fresh.state(),'reopen');
    verifySaved(win().SalaryMateShell.completeExport(fresh.state()),'reopened backup');
    if(!mismatches.size)say('v'+v+' PASS · '+count+' 斷言 · '+layouts+' 版面（累計）')
   }catch(err){
    errors++;say('v'+v+' FAIL '+step+' '+String(err?.stack||err).slice(0,400))
   }finally{
    if(mismatches.size){
     errors+=mismatches.size;
     say('v'+v+' FAIL · '+mismatches.size+' 類版面異常\n'+[...mismatches].slice(0,12).map(([why,where])=>where+' '+why).join('\n'))
    }
   }
  }
 }finally{
  busy=false;
  statusLine.textContent='v8.7 '+(stopped?'STOP':errors?'FAIL '+errors:'PASS')+' · '+count+' 斷言 · '+layouts+' 版面'
 }
 return !errors&&!stopped
}
$('t87').onclick=verify87;
$('bundle87').onclick=async()=>{
 if(busy)return;
 const reports=[];let failed=false;
 for(const [name,fn] of [['8.7',verify87],['8.3',$('bundle83').onclick]]){
  try{
   const pass=await fn();
   const result=statusLine.textContent+'\n'+log.textContent;
   reports.push(result);
   if(pass===false||/\b(?:FAIL|ERROR|\w*Error)\b|[1-9]\d* 類異常/.test(result))failed=true
  }catch(err){
   failed=true;busy=false;
   reports.push('v'+name+' ERROR '+String(err?.stack||err).slice(0,480))
  }
  if(stopped)break
 }
 log.textContent=reports.join('\n\n');
 statusLine.textContent='V87 ALL '+(stopped?'STOPPED':failed?'DONE · FAIL':'DONE · PASS');
 return !failed&&!stopped
};

