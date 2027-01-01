// Regression coverage for persistent local data and the one-step cloud undo.
// Run with Node 24. An optional argument selects a standalone SalaryMate HTML.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {webcrypto} from 'node:crypto';

const read=file=>readFileSync(file,'utf8').replace(/\r\n?/g,'\n');
const release=new URL('../../releases/web/v8.0.0/SalaryMate.html',import.meta.url);
const file=process.argv[2]||(existsSync(release)?release:new URL('../SalaryMate_v8.0.0_offline.html',import.meta.url));
const html=read(file),shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const views=Object.fromEntries(Array.from(html.matchAll(/id="smx-ui-(v[567])">(.*?)<\/script>/gs),m=>[m[1],JSON.parse(m[2])]));
function block(from,to) {
  const start=shell.indexOf(from),end=shell.indexOf(to,start+from.length);
  assert(start>=0&&end>start,'Missing shell section '+from);
  return shell.slice(start,end);
}
const storage=block('  var DATA_KEY = ','  /* ---------- 介面選擇的畫面')+
  '\nwindow.SalaryMateShell={'+block('    withClear8:','    completeExport: completeExport,')+'};';
const merge=block('/* Compare the candidate produced','})(window);')+'})(window);';
const modules=[merge,...['finance.js','sync.js'].map(name=>read(new URL(name,import.meta.url)))].join('\n;\n');
const dataKey='salarymate_v5_full_state',snapshotKey='salarymate_ui_snapshots';
const undoKey='salarymate.v8.before-push',linkKey='salarymate.v8.pair',pendingKey='salarymate.v8.pending-push';
const ledger=(amount=26000)=>({
  companies:[{id:'only',name:'最後一家公司'}],records:[],
  sm79:{reminders:{backup:30},finance8:{
    accounts:[{id:'acc1',kind:'asset',name:'薪轉帳戶',category:'存款',date:'2026-12-29',amount}],
    entries:[{id:'cash1',kind:'expense',name:'捷運',category:'交通',date:'2026-12-29',amount:40}]
  }}
});
function device(db,ui='v7'){
  // A fresh prototype per page is necessary because the real shell patches it.
  class Storage {
    getItem(k){return db.get(k)??null}
    setItem(k,v){db.set(k,String(v))}
    removeItem(k){db.delete(k)}
  }
  const ctx=createContext({Storage,localStorage:new Storage(),URLSearchParams,
location:{search:'?ui='+ui},addEventListener(){},cleared:0,historyClears:0,updates:0,
SMTools872:{changed(){ctx.updates++},clearHistory(){ctx.historyClears++}},
    SalaryMateMarket:{clearData(){ctx.cleared++}}
  });
  ctx.window=ctx;
  runInContext(modules,ctx);
  runInContext(storage,ctx);
  assert.equal(ctx.current,ui);
  return ctx;
}
for(const ui of ['v5','v6','v7']){
  test(ui+' · deleting the last company preserves independent finances after reload',()=>{
    const before=ledger(),db=new Map([[dataKey,JSON.stringify(before)],[snapshotKey,'[]']]);
    const ctx=device(db,ui),ls=ctx.localStorage;
    const next=JSON.parse(ls.getItem(dataKey));
    next.companies=[];
    ls.setItem(dataKey,JSON.stringify(next));
    // Reading in the original tab can hide the bug through the lastSeen cache.
    const reloaded=JSON.parse(device(db,ui).localStorage.getItem(dataKey));
    assert.deepEqual(reloaded.companies,[]);
    assert.deepEqual(reloaded.sm79,before.sm79);
    assert.deepEqual(JSON.parse(JSON.stringify(ctx.completeData(reloaded,before))).sm79,before.sm79);
    assert.equal(ctx.cleared,0);
assert.equal(ctx.historyClears,0);
if(storage.includes('SMTools872.changed'))assert.equal(ctx.updates,1);
    assert.equal(db.get(snapshotKey),'[]');
  });
  test(ui+' · explicitly clearing a finance-only ledger also removes its snapshot',()=>{
    const before={...ledger(),companies:[]};
    assert.match(views[ui],/window\.SalaryMateShell\.withClear8\(/);
    const db=new Map([[dataKey,JSON.stringify(before)],[snapshotKey,'[]'],
      [linkKey,'{}'],[pendingKey,'{}'],[undoKey,'{}']]);
    const ctx=device(db,ui);
    ctx.localStorage.getItem(dataKey);
    const reset=ctx.SalaryMateShell.withClear8;
    const copy=new Map(db);
    assert.equal(reset(()=>false),false);
assert.equal(ctx.historyClears,0);
    assert.deepEqual(db,copy);
    assert.equal(ctx.clearing8,false);
    assert.equal(reset(()=>{
      ctx.localStorage.setItem(dataKey,JSON.stringify({companies:[],records:[],sm79:{}}));
      return true;
    }),true);
    assert.equal(ctx.clearing8,false);
    const reloaded=JSON.parse(device(db,ui).localStorage.getItem(dataKey));
    assert.deepEqual(reloaded.sm79,{});
    assert.equal(ctx.cleared,1);
if(storage.includes('SMTools872.clearHistory'))assert.equal(ctx.historyClears,1);
    for(const key of [snapshotKey,linkKey,pendingKey,undoKey])assert.equal(db.has(key),false,key);
  });
}

// Run the full upload button handler, including encryption and recovery writes.
// A fake fetch response supplies only the server's result. No network is used.
async function upload(status){
  const db=new Map(),calls=[],source=ledger(400),cloud=ledger(200);
  let remote;
  const localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
  function client(){
    const ctx=createContext({crypto:webcrypto,TextEncoder,TextDecoder,AbortController,atob,btoa,
      setTimeout,clearTimeout,localStorage,SalaryMateShell:{completeExport:d=>d,fresh8:()=>true},
      fetch:async (url,{method,headers})=>{
        calls.push([method,new Headers(headers).get('X-SM-Revision')]);
        if(method==='GET')return new Response(JSON.stringify(remote),{headers:{'X-SM-Revision':'versionB'}});
        if(status==='offline')throw new TypeError('Connection lost before receiving the response');
        return new Response(null,{status,headers:{'X-SM-Revision':'versionD'}});
      }
    });
    ctx.window=ctx;
    runInContext(modules,ctx);
    return ctx.SM8Sync;
  }
  const seed=client(),code=seed.newCode(),id=await seed.identity(code);
  remote=await seed.seal(id,cloud);
  const prior=JSON.stringify({packet:await seed.seal(id,ledger(100)),id:id.id,rev:'versionA'});
  const pair=JSON.stringify({id:id.id,code,remember:true,rev:'versionB',at:Date.now(),hash:await seed.fingerprint(cloud)});
  db.set(undoKey,prior);
  db.set(linkKey,pair);
  let click;
  const content={addEventListener:(type,handler)=>{if(type==='click')click=handler}},notice={};
  const fields={'.s8content':content,'.s8notice':notice,'[name=ack8]':{checked:true},'[name=pair8]':{value:code}};
  const dialog={open:true,querySelector:k=>fields[k],addEventListener(){},setAttribute(){},removeAttribute(){}};
  const app=client();
  app.open({dialog:()=>dialog,state:()=>source,esc:s=>s});
  for(const name of ['check','push','confirm']){
    assert(content.innerHTML.includes('data-sync="'+name+'"'),'Missing '+name+' in '+notice.textContent);
    await click({target:{closest:()=>({dataset:{sync:name}})}});
  }
  assert.deepEqual(calls,[['GET',null],['PUT','versionB']]);
  assert.deepEqual(source,ledger(400));
  const saved=JSON.parse(db.get(undoKey));
  if(status===204){
    assert.equal(saved.rev,'versionB');
    assert.equal(JSON.parse(db.get(linkKey)).rev,'versionD');
    assert.equal(db.has(pendingKey),false);
  }else{
    if(status===412){
      assert.match(notice.textContent,/另一台裝置/);
      assert.equal(db.has(pendingKey),false);
    }
    if(status==='offline'){
      const pending=JSON.parse(db.get(pendingKey));
      assert.equal(pending.rev,'versionB');
      const restored=await app.unseal(id,pending.packet);
      assert.deepEqual(JSON.parse(JSON.stringify(restored.data)),cloud);
    }
    assert.equal(db.get(undoKey),prior,'Failed upload destroyed the previous recoverable cloud version');
    assert.equal(JSON.parse(db.get(linkKey)).rev,'versionB');
  }
  const recovered=await app.unseal(id,saved.packet);
  assert.deepEqual(JSON.parse(JSON.stringify(recovered.data)),ledger(status===204?200:100));
}
for(const status of [412,413,503])test('HTTP '+status+' · rejected upload preserves prior cloud undo',()=>upload(status));
test('Lost response · both prior undo and unconfirmed upload recovery remain readable',()=>upload('offline'));
test('HTTP 204 · a successful upload replaces undo with the displaced cloud version',()=>upload(204));
