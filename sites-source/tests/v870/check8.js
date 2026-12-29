async function verify8(){
 if(busy)return;
 busy=true;stopped=false;log.textContent='';let count=0;
 const say=s=>log.textContent+=s+'\n';
 const ok=(f,m)=>{if(!f)throw Error(m);count++};
 const wait=async f=>{for(let i=0;i<130;i++){if(f())return true;await tick()}return false};
 const {salaryMateVault}=await import('./vault.mjs');
 let cloud=new Map(),n=0;
 const bucket={
  async put(k,body,opt){const old=cloud.get(k);if(opt.onlyIf instanceof Headers?!!old:old?.etag!==opt.onlyIf.etagMatches)return null;
  const obj={body,etag:'version00'+(++n),size:body.length};cloud.set(k,obj);return obj},
  async head(k){const row=cloud.get(k);return row?{size:row.size,etag:row.etag}:null},
  async get(k){return cloud.get(k)}
 };
 const testFetch=async(url,opt)=>{
   if(!url.endsWith('/api/v8/vault'))throw Error('unexpected host');
   const h=new Headers(opt.headers);h.set('Origin','null');if(opt.body)h.set('Content-Length',String(opt.body.length));
   return salaryMateVault(new Request(url,{...opt,headers:h}),{BUCKET:bucket})
 };
 for(const v of [7,6,5]){
  try{
   statusLine.textContent='v8 功能 '+v;
   await setup(v);localStorage.removeItem('salarymate.v8.pair');localStorage.removeItem('salarymate.v8.before-push');await setup(v);showPage(v,'dashboard');
   const d=doc(),w=win(),q=s=>[...d.querySelectorAll(s)].find(x=>!x.closest('dialog:not([open])')),a=w.SM79api;
   const click=s=>{let x=q(s);ok(x&&!x.disabled,'missing/disabled '+s+' '+(q('.s8notice')?.textContent||q('.oc-result')?.innerText||'').slice(-105));x.click()};
   const end=async()=>{q('dialog[open]')?.close();await tick()};
   const area=(k,p)=>click('[data-'+k+'="'+p+'"]'),hub=k=>area('fin8',k),money=k=>area('money',k);
   const sync=async k=>{area('sync',k);await wait(()=>!q('dialog[aria-busy=true]'));await tick()};
   const size=(w0,css)=>{resize(w0);const el=q(css);ok(el&&el.clientWidth&&el.scrollWidth<=el.clientWidth+3,css+' width '+w0+' '+el?.scrollWidth+'/'+el?.clientWidth)};
   ok(a&&w.SM8Money&&w.SM8Sync&&w.SM8OCR,'modules');
   w.fetch=testFetch;
   for(const st of styles){
      apply(st,st==='pixel-luxe'?'ultraviolet':'riviera');await tick();
      for(const k of ['assets','flow','ocr','sync']){
        hub(k);for(const wd of [1440,390,320])size(wd,'dialog[open].n79');await end()
      }
   }
   apply('default','horizon');resize(390);await tick();
   const orig=w.SM8Money.summary(a);
   for(const [kind,num] of [['asset',76543],['debt',2700],['income',700],['expense',450]]){
     hub(kind==='asset'||kind==='debt'?'assets':'flow');money('add-'+kind);
     const form=q('.money8 form');form.elements.namedItem('name').value='測試'+kind;form.elements.namedItem('amount').value=num;
     size(390,'.money8');money('save');await tick();ok(a.state().sm79.finance8?.[kind==='asset'||kind==='debt'?'accounts':'entries']?.some(x=>x.amount===num),'write '+kind);await end()
   }
   ok(w.SM8Money.summary(a).net===orig.net+76543-2700,'net');
   const backup=w.SalaryMateShell.completeExport(a.state());
   ok(backup.sm79.finance8.entries.length===2,'backup');
   await verifyCanvas8(w,d,ok);
   const oldCount=a.state().records.length;
   hub('ocr');q('.ocr8 textarea').value='薪資月份 2027 年 11 月　發薪日 2027/12/05\n本薪 45,000　伙食津貼 3,000\n勞保費 1,200　實領金額 46,800';area('oc8','read');await tick();
   ok(q('.ocr8 [name=baseSalary]').value==='45000'&&q('.ocr8 [name=actual]').value==='46800','ocr values '+q('.oc-status')?.innerText);
   ok(q('[data-oc8=save]').disabled,'ack');click('.ocr8 [name=ack]');area('oc8','save');await tick();ok(a.state().records.length===oldCount+1,'salary not saved');await end();
   hub('sync');await sync('probe');ok(q('.s8notice').textContent.includes('通過'),'probe '+q('.s8notice').textContent);
   await sync('new');const code=q('[name=pair8]').value;click('[name=ack8]');await sync('create');
   ok(q('.s8notice').textContent.includes('寫入'),'create '+q('.s8notice').textContent);
   ok(!JSON.stringify([...cloud]).includes('測試公司'),'plaintext');
   await sync('forget');q('[name=pair8]').value=code;await sync('check');
   ok(q('.s8grid')&&q('.s8content h3').textContent.includes('相同'),'compare '+q('.s8notice').textContent);await end();
   const original=JSON.stringify(a.state().sm79.finance8);
   ok(a.commit(s=>{s.sm79.finance8.accounts[0].amount=199}),'edit');
   hub('sync');await sync('check');await sync('pull');
   if(v===5){
     ok(await wait(()=>q('#backupImportForm [name=restoreAck]')),'restore form '+d.body.innerText.slice(0,120));click('#backupImportForm [name=restoreAck]');click('#backupImportForm [data-action=confirm-action]')
   }
   await wait(()=>q('.sm-d [data-ack]'));
   ok(q('.sm-d')?.innerText.includes('資產負債'),'diff '+d.body.innerText.slice(-142));
   click('.sm-d [data-ack]');click('.sm-d [data-confirm]');await tick();await tick();
   ok(JSON.stringify(a.state().sm79.finance8)===original,'restore '+d.body.innerText.slice(-95));
   ok(JSON.parse(localStorage.getItem('salarymate_before_import_v79')).data.sm79.finance8.accounts[0].amount===199,'snapshot');
   ok(a.commit(s=>{s.sm79.finance8.accounts[0].amount=220;s.sm79.finance8.entries.pop()}),'change again');
   showPage(v,'dashboard');hub('sync');await sync('check');await sync('merge');
   if(v===5){await wait(()=>q('#backupImportForm'));click('#backupImportForm [data-action=confirm-action]')}
   await wait(()=>q('.sm-d [data-confirm]'));click('.sm-d [data-confirm]');await tick();await tick();
   ok(a.state().sm79.finance8.accounts[0].amount===220&&a.state().sm79.finance8.entries.length===2,'merge');
   showPage(v,'dashboard');hub('sync');await sync('check');await sync('push');click('[name=ack8]');await sync('confirm');ok(q('.s8notice').textContent.includes('寫入'),'update');
   await sync('check');await sync('delete');click('[name=ack8]');await sync('erase');ok(q('.s8notice').textContent.includes('清除'),'erase');
   await end();say('v'+v+' PASS '+count)
  }catch(e){say(v+' '+e.stack.slice(0,235))}
 }
 busy=false;statusLine.textContent='完成 v8 '+count
}
$('t8').onclick=verify8;
$('bundle8').onclick=async()=>{
 const arr=[];
 for(const fn of [verify8,$('combo').onclick]){
   await fn();arr.push(statusLine.textContent+'\n'+log.textContent);if(stopped)break
 }
 log.textContent=arr.join('\n');statusLine.textContent='V8 ALL DONE';
};
// Local QA only. Send a generated PNG through the real file-input event path.
// Never write sample data to the ledger, change OCR functions or auto-confirm.
async function verifyCanvas8(w,d,ok){
  const api=w.SM79api;
  const original=JSON.stringify(api.state().records);
  const cv=d.createElement('canvas');cv.width=520;cv.height=230;
  const ctx=cv.getContext('2d');
  ok(!!ctx,'OCR fixture canvas');
  const face='400 40px "Noto Sans CJK TC", sans-serif';
  await d.fonts?.ready;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle='#16212e';
  const rows=[['本薪','46000'],['勞保費','1200'],['實發','44800']];
  rows.forEach(([label,value],index)=>{
    const top=54+73*index;
    ctx.font=face;
    [...label].forEach((ch,i)=>ctx.fillText(ch,16+i*48,top));
    ctx.font='400 40px Arial, sans-serif';
    [...value].forEach((ch,i)=>ctx.fillText(ch,252+i*29,top));
  });
  const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/png'));
  ok(blob?.type==='image/png'&&blob.size>0,'OCR PNG encoding');
  const file=new w.File([blob],'test-slip.png',{type:'image/png'});
  const transfer=new w.DataTransfer();
  transfer.items.add(file);
  const trigger=d.querySelector('[data-fin8="ocr"]');
  ok(trigger&&!trigger.disabled&&!d.querySelector('dialog[open]'),'OCR must start from an unobstructed dashboard');
  trigger.click();
  const form=d.querySelector('dialog.n79[open] .ocr8'),dlg=form?.closest('dialog');
  ok(!!dlg,'OCR dialog did not open');
  const el=k=>form.querySelector('[data-oc8="'+k+'"]');
  const get=k=>form.elements.namedItem(k).value;
  const pause=()=>new Promise(resolve=>w.setTimeout(resolve,28));
  try{
    const input=el('file');
    input.files=transfer.files;
    input.dispatchEvent(new w.Event('change',{bubbles:true}));
    const deadline=Date.now()+20000;
    while(el('read').disabled&&Date.now()<deadline)await pause();
    const context=' · '+form.querySelector('.oc-status').textContent.slice(0,90)+' · '+form.querySelector('textarea').value.slice(0,100);
    ok(!el('read').disabled&&!el('picture').hidden,'OCR PNG decoding failed'+context);
    const picture=form.querySelector('canvas');
    ok(picture.width===cv.width&&picture.height===cv.height,'OCR original dimensions'+context);
    ok(get('actual')==='44800','OCR actual amount'+context);
    ok(get('baseSalary')==='46000'&&get('laborIns')==='1200','OCR printed line items'+context);
    ok(!form.elements.namedItem('ack').checked&&el('save').disabled,'OCR must require confirmation');
    ok(JSON.stringify(api.state().records)===original,'OCR preview mutated payroll');
    el('cancel').click();
    await pause();
    ok(!dlg.open&&JSON.stringify(api.state().records)===original,'OCR cancellation changed payroll');
  }finally{
    if(dlg.open)dlg.close();
    cv.width=cv.height=1;
    await pause();
  }
}
