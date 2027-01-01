import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,setup,navigate,open,close,press,ready,wait,same,diagnostic,dialog,raw,key,desktop,target,android,legacy,buildHash,directory} from './environment.mjs';
const browser=await launch();
const result={target,buildHash,views:[],errors:[]};
const group=['records','yearEndEstimates','stockPortfolio','investmentRecords','salaryAdjustments','futureField'];
const compare=(before,after)=>group.forEach(key=>assert.deepEqual(after[key],before[key],key));
const status=(p,re)=>p.locator(dialog+' .smt-status').filter({hasText:re}).waitFor();
const sets=p=>p.locator('[data-backup-id]');
const stored=p=>p.evaluate(async()=>{
  if(window.SalaryMateDesktop)return (await SalaryMateDesktop.backupHistory()).entries;
  const db=await new Promise((ok,no)=>{const req=indexedDB.open('SalaryMate.history.1');req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);});
  try {
    return await new Promise((ok,no)=>{const req=db.transaction('entries').objectStore('entries').getAll();req.onsuccess=()=>ok(req.result.reverse());req.onerror=()=>no(req.error);});
  }finally{db.close();}
});
async function count(p,num) {
  for(let i=0;i<45;i++){
    try {if((await stored(p)).length===num)return;}
    catch(e){if(!desktop || !e.message.includes('DESKTOP_BUSY'))throw e;}
    await p.waitForTimeout(90);
  }
  assert.equal((await stored(p)).length,num);
}
try{
 for(const v of [5,6,7]){
  const {p,ctx,errors}=await setup(browser,v,legacy);
  const row={v,passed:[]};result.views.push(row);
  const pass=name=>{row.passed.push(name);console.log(v,name);};
  try {
    await p.waitForFunction(()=>SM79api.state().sm79?.invest83?.history?.length>0,null,{timeout:16000});
    const start=await raw(p);
    await navigate(p,v);
    // Advance time without replacing the real scheduler, storage, or save hooks.
    await p.clock.install({time:new Date('2027-01-01T06:00:00Z')});
    await open(p,'options');
    if(desktop){await press(p,'choose');await status(p,/已選定/);}
    await p.locator('#desktopOptionsForm [name=enabled]').check();
    await p.locator('#desktopOptionsForm [name=intervalMinutes]').selectOption('5');
    await p.locator('#desktopOptionsForm [name=retention]').selectOption('10');
    await press(p,'apply');await status(p,/已儲存設定/);await close(p);
    await p.clock.fastForward(4*60000);await count(p,0);
    await p.clock.fastForward(61000);await count(p,1);
    assert.equal((await stored(p))[0].reason,'auto');
    await p.clock.fastForward(301000);assert.equal((await stored(p)).length,1);
    pass('5 minute timer, unchanged skip');
    await p.evaluate(()=>{const s=SM79api.state();s.records[0].bonus+=123;SM79api.save();});
    await p.clock.fastForward(301000);await count(p,2);
    assert.equal((await raw(p)).records[0].bonus,123);
    await p.evaluate(()=>{const s=SM79api.state();s.records[0].bonus-=123;SM79api.save();});
    await p.clock.fastForward(301000);await count(p,3);
    pass('changed ledger creates verified copy');
    const original=(await stored(p)).map(x=>x.id);
    await open(p,'backups');
    for(let i=0;i<9;i++){
      const previous=(await stored(p))[0].id;
      await press(p,'save');
      await p.waitForFunction(id=>document.querySelector('[data-backup-id]')?.dataset.backupId!==id && !document.querySelector('dialog.sm-tools[aria-busy]'),String(previous));
    }
    const entries=await stored(p);
    assert.equal(entries.length,10);
    assert(!entries.some(x=>original.slice(1).includes(x.id)));
    assert.equal(entries.at(-1).id,original[0]);
    pass('retention after 12 writes, newest 10 kept');
    const before=await raw(p);
    if(!desktop) {
      await p.evaluate(async id=>{
        const req=indexedDB.open('SalaryMate.history.1');
        await new Promise((ok,no)=>{req.onsuccess=()=>ok();req.onerror=no;});
        const db=req.result,tx=db.transaction('payloads','readwrite');
        tx.objectStore('payloads').put('{"damaged":true}',id);
        await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no;});db.close();
      },entries[0].id);
      await press(p,'restore');await status(p,/損壞/);
      assert.equal(await p.locator('.sm-d').count(),0);
      compare(before,await raw(p));
      p.once('dialog',d=>d.dismiss());await press(p,'remove');await wait(p);
      assert.equal(await sets(p).count(),10);
      p.once('dialog',d=>d.accept());await press(p,'remove');await status(p,/已刪除/);
      assert.equal(await sets(p).count(),9);
      pass('damaged backup, delete guard and isolation');
      await p.evaluate(()=>{
        window.oldAdd=IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add=function(...args){
          if(this.name==='payloads'){this.transaction.abort();return {};}
          return oldAdd.apply(this,args);
        };
      });
      await press(p,'save');await status(p,/操作未完成|空間不足|無法使用/);
      await p.evaluate(()=>{IDBObjectStore.prototype.add=window.oldAdd;});
      assert.equal((await stored(p)).length,9);
      compare(before,await raw(p));
      pass('aborted write kept all other snapshots');
      await p.evaluate(()=>{
        window.oldOpen=IDBFactory.prototype.open;
        IDBFactory.prototype.open=function(){throw new DOMException('Storage disabled','QuotaExceededError');};
      });
      await press(p,'save');await status(p,/無法使用|空間不足/);
      await p.evaluate(()=>{IDBFactory.prototype.open=window.oldOpen;});
      assert.equal((await stored(p)).length,9);
      pass('storage unavailable leaves ledger intact');
    }
    await p.evaluate(k=>{
      const data=JSON.parse(rawGet(k));data.records[0].bonus=5454;
      rawPut(k,JSON.stringify(data)); // independent write, bypass this view's data adapter
    },key);
    await press(p,'save');await status(p,/另一個視窗/);
    await press(p,'restore');await status(p,/另一個視窗/);
    assert.equal((await raw(p)).records[0].bonus,5454);
    await close(p);pass('stale read fails closed');
    await p.evaluate(([k,state])=>rawPut(k,JSON.stringify(state)),[key,before]);
    await p.reload();await ready(p,v);await navigate(p,v);await open(p,'backups');
    await sets(p).first().waitFor();
    compare(before,await raw(p));
    assert.deepEqual((await raw(p)).records.map(r=>r.regularHours),[0,0,0]);
    await close(p);
    const success=await p.evaluate(()=>SalaryMateShell.withClear8(()=>false));
    assert.equal(success,false);assert.equal((await stored(p)).length,desktop?10:9);
    await p.evaluate(()=>SalaryMateShell.withClear8(()=>true));
    await count(p,desktop?10:0);
    if(!desktop)assert.equal(await p.evaluate(()=>localStorage.getItem('salarymate_tools872_preferences')),null);
    pass(desktop?'clear retains external backup files':'clear guarded by successful ledger reset');
    assert.deepEqual(errors,[]);
    row.ok=true;
  }catch(e){result.errors.push({v,stack:e.stack?.slice(0,900)});console.error(e.message.slice(0,183));await diagnostic(p,'history-v'+v);}
  finally{await ctx.close();}
 }
}finally{
  await browser.close();await writeFile(join(directory,'history.json'),JSON.stringify(result,null,2)+'\n');
  if(result.errors.length || result.views.some(r=>!r.ok))process.exitCode=1;
}
