'use strict';
// Same isolated localhost fixture, guard and iframe as check.js. No market requests.
async function verify83(){
 if(busy)return false;
 busy=true;stopped=false;log.textContent='';
 const say=line=>{log.textContent+=line+'\n'};
 let count=0,errors=0,layouts=0;
 const ok=(condition,message)=>{if(!condition)throw Error(message);count++};
 const widths=[1440,390,320],tools=['overview','hold','search','div','perf'];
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
   const mark=name=>{step=name;statusLine.textContent='v8.3 · 介面 '+v+' · '+step};
   try{
    mark('載入測試帳本');await setup(v);offline();
    const w=win(),d=doc(),api=w.SM79api;
    const stockPage=v===5?'investment:stocks':'portfolio:holdings';
    const panel='.i83-panel ',modal='dialog.n79[open]';
    const get=selector=>d.querySelector(selector),inside=selector=>get(modal)?.querySelector(selector);
    const click=(selector,scope=inside)=>{
     const el=scope(selector);
     ok(el&&!el.disabled,'missing/disabled '+selector+' '+(inside('[role=status]')?.innerText||'').slice(0,95));
     el.click()
    };
    const open=k=>{
     click(panel+'[data-i83="'+k+'"]',get);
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
     const visible=[];
     for(const el of dialog.querySelectorAll('button,input,select,textarea')){
      const b=rect(el);
      if(!b.width||!b.height||el.closest('.i83-scroll'))continue;
      const name=el.name||el.getAttribute('aria-label')||el.innerText?.trim().slice(0,14)||item(el);
      check(b.left>=box.left-2&&b.right<=box.right+2,'outside '+name);
      for(const other of visible)if(shared(b,other.b))check(false,'overlap '+other.name+' / '+name);
      visible.push({b,name})
     }
     check(visible.length>1,'missing controls');layouts++
    };
    ok(api?.view===v&&w.SMInvest83&&w.SMPerf83&&w.SMDiv83,'investment modules');
    const state=()=>api.state(),txs=()=>state().stockPortfolio.transactions;
    ok(txs().some(t=>t.id==='t0')&&state().stockPortfolio.assets[0]?.symbol==='2330','expected synthetic fixture');
    const today=w.SMPerf83.summary(api).today;
    // Keep one eligible purchase even on machines dated before the fixture.
    if(txs().find(t=>t.id==='t0').date>today){
     ok(api.commit(s=>{s.stockPortfolio.transactions.find(t=>t.id==='t0').date=today}),'fixture date')
    }
    showPage(v,stockPage);await tick();
    for(const [i,styleName] of styles.entries()){
     if(stopped)break;
     resize(1440);apply(styleName,['horizon','ultraviolet','riviera'][i%3]);await tick();
     for(const k of tools){
      mark(styleName+' / '+k);
      open(k);for(const width of widths)fit(width,k);
      if(k==='hold'){
       click('details>summary');ok(inside('details[open] [name=color]'),'open settings');
       for(const width of widths)fit(width,'open columns')
      }
      await end()
     }
    }
    if(stopped)break;
    apply('default','horizon');resize(390);await tick();
    mark('手機持股與明細');
    showPage(v,stockPage);await tick();
    ok(get(panel+'[data-mobile83]'),'missing mobile holdings');
    open('hold');
    click('[data-mode83="list"]');ok(inside('[data-table83] table'),'list');
    click('[data-mode83="cards"]');ok(inside('.i83-card'),'cards');
    click('[data-table83] [data-i83=detail]');await tick();
    ok(inside('[data-history83]')&&inside('.pf12')?.innerText.includes('2330'),'detail 2330');
    for(const width of widths)fit(width,'detail');
    await end();
    mark('交易搜尋');
    open('search');
    const results=()=>inside('[data-results83]').querySelectorAll('[data-tx83]');
    ok(results().length===txs().length,'search total');
    set('[name=q]','不存在的代號');
    ok(!results().length&&inside('[data-export83]').disabled,'empty filter');
    set('[name=q]','2330');set('[name=type]','dividend');set('[name=year]','2027');
    ok(results().length===1&&results()[0].dataset.tx83==='t4','type/year/symbol');
    set('[name=from]','2027-01-07');ok(!results().length,'from date');
    click('[data-reset83]');ok(results().length===txs().length,'reset');await end();
    mark('當日快照與期間');
    const points=s=>(s.sm79?.invest83?.history||[]).filter(t=>t.date===today);
    w.SMPerf83.capture(api);
    ok(points(state()).length===1,'first snapshot '+today);
    const oldDiv=points(state())[0].dividends;
    open('perf');
    for(const range of ['1','3','6','12','ytd','all']){
     const sel='[data-perf-range="'+range+'"]';click(sel);
     ok(inside(sel).getAttribute('aria-pressed')==='true'&&inside('.perf83-output').textContent.trim(),'range '+range)
    }
    set('[data-perf-mode]','dividends');ok(inside('[data-perf-mode]').value==='dividends','metric');
    await end();
    mark('股息目標與入帳');
    const dv=k=>click('[data-dv="'+k+'"]'),year=api.year(),goal=36005;
    const goalOf=s=>s.sm79?.invest83?.dividends?.goals?.[year];
    const status=()=>inside('[role=status]')?.textContent||'';
    open('div');dv('goal');set('[name=goal]',goal);dv('save');await tick();
    ok(goalOf(state())===goal,'goal '+status());
    const before=txs().length;
    const post=()=>{
     dv('add');set('[name=date]',today);set('[name=amount]',456);set('[name=fee]',4);set('[name=tax]',2);
     ok(inside('[data-dv-net]').textContent.includes('450'),'preview net')
    };
    post();for(const width of widths)fit(width,'receipt');
    dv('save');ok(txs().length===before&&inside('[name=ack]'),'confirmation required');
    click('[name=ack]');dv('save');await tick();
    const paid=s=>s.stockPortfolio.transactions.filter(t=>t.type==='dividend'&&t.assetId==='tw1'&&t.date===today&&t.amount===456&&t.fee===4&&t.tax===2);
    ok(txs().length===before+1&&paid(state()).length===1,'receipt '+status());
    post();click('[name=ack]');dv('save');
    ok(txs().length===before+1&&status().includes('相符股息'),'duplicate check '+status());
    await end();
    mark('同日更新與備份');
    w.SMPerf83.capture(api);
    const verifySaved=(s,label)=>{
     ok(goalOf(s)===goal&&paid(s).length===1,label+' goal/receipt');
     ok(points(s).length===1&&points(s)[0].dividends===oldDiv+450,label+' net '+JSON.stringify(points(s)))
    };
    verifySaved(state(),'same-day');
    ok(!w.SMPerf83.capture(api),'duplicate snapshot should be a no-op');
    verifySaved(w.SalaryMateShell.completeExport(state()),'backup');
    mark('金額遮蔽');
    showPage(v,'dashboard');await tick();click('.tray12 [data-act12=privacy]',get);
    showPage(v,stockPage);await tick();
    ok(get('html[data-private12]')&&get('[data-money12]'),'disabled mask');
    click(panel+'[data-i83=perf]',get);
    ok(!get(modal),'private chart');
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
  statusLine.textContent='v8.3 '+(stopped?'STOP':errors?'FAIL '+errors:'PASS')+' · '+count+' 斷言 · '+layouts+' 版面'
 }
 return !errors&&!stopped
}
$('t83').onclick=verify83;
$('bundle83').onclick=async()=>{
 if(busy)return;
 const reports=[];let failed=false;
 for(const [name,fn] of [['8.3',verify83],['8.0',$('bundle8').onclick]]){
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
 statusLine.textContent='V83 ALL '+(stopped?'STOPPED':failed?'DONE · FAIL':'DONE · PASS')
};

