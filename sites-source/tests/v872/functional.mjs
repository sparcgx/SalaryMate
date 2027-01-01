import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {launch,setup,navigate,open,close,press,ready,wait,same,diagnostic,dialog,raw,key,desktop,target,android,legacy,buildHash,directory} from './environment.mjs';
const browser=await launch();
const report={target,buildHash,started:new Date(),browser:browser.version(),rows:[],failures:[]};
const action=(p,name)=>p.locator(dialog+' [data-smt="'+name+'"]');
const status=(p,pattern)=>p.locator('.sm-tools[open] .smt-status').filter({hasText:pattern}).waitFor();
const controls=['quick','backups','pdf','options','updates'];
const readCounts=p=>p.locator('[data-backup-id]').count();
const checkBefore=(p,x)=>p.waitForFunction(n=>document.querySelectorAll('[data-backup-id]').length===n,x);
const protectedKeys=['records','investmentRecords','stockPortfolio','yearEndEstimates','salaryAdjustments','futureField'];
function compare(a,b) {
  for (const field of protectedKeys) assert.deepEqual(b[field],a[field],field+' changed');
}
try {
  for (const v of [5,6,7]) {
    const row={v,tests:[]};
    report.rows.push(row);
    const pass=name=>{row.tests.push(name);console.log(target,v,name);};
    const {p,ctx,errors,requests,meta}=await setup(browser,v,legacy);
    let id=await p.evaluate(()=>window.runId);
    try {
      await p.waitForFunction(()=>SM79api.state().sm79?.invest83?.history?.length>0,null,{timeout:18000});
      const baseline=await raw(p);
      const reload=async()=>{
        await p.reload();await ready(p,v);id=await p.evaluate(()=>window.runId);await navigate(p,v);
      };
      assert.equal(await p.locator('[data-smt-pin]').count(),1);
      await p.locator('[data-smt-pin]').click();await close(p);
      await navigate(p,v);
      assert(!/工具會在 5.0/.test(await p.locator('main').innerText()));
      pass('home pin and five entries');
      for (const kind of controls) {
        await open(p,kind);await same(p,id,v);
        assert.equal(await p.locator(dialog).count(),1);
        if(kind==='backups')await p.locator('.smt-empty').waitFor();
        await close(p);
      }
      pass('in-place dialogs');
      if(desktop) {
        for (const kind of controls) {
          await p.evaluate(k=>window.hostCommand(k),kind);await p.locator(dialog).waitFor();
          if(kind==='backups')await p.locator('.smt-empty').waitFor();
          await same(p,id,v); await close(p);
        }
        assert((await p.evaluate(()=>testCalls)).includes('contentReady'));
        pass('tray/menu commands');
      }
      for(const [kind,form] of Object.entries(v===5?{record:'recordForm',overtime:'overtimeForm',leave:'leaveForm',transaction:'stockForm'}:
        {record:'payrollStudioForm',overtime:'overtimeModalForm',leave:'leaveModalForm',transaction:'stockTxModalForm'})){
        await open(p,'quick');await press(p,kind);
        const editor=p.locator('dialog[open] #'+form);await editor.waitFor();
        const field=editor.locator('input:not([readonly]):not([disabled]):is([type="text"],[type="number"],[type="date"],:not([type])),textarea:not([disabled])').first();
        const value=await field.evaluate(e=>{
          e.value=e.type==='date'?'2026-02-03':e.type==='number'?'152':'留在目前表單';
          e.dispatchEvent(new Event('input',{bubbles:true}));return e.value;
        });
        await p.evaluate(()=>window.SalaryMateDesktop?hostCommand('backups'):SMTools872.open('backups'));
        await wait(p);await same(p,id,v);
        assert.equal(await p.locator(dialog).count(),0);
        assert.equal(await field.inputValue(),value);
        compare(baseline,await raw(p));pass(kind+' form and draft guard');
        await reload();
      }
      await open(p,'options');
      const prefs=p.locator('#desktopOptionsForm');
      if(desktop){await press(p,'choose');await status(p,/已選定/);}
      assert(!await prefs.locator('[name=enabled]').isChecked());
      await prefs.locator('[name=enabled]').check();
      await prefs.locator('[name=intervalMinutes]').selectOption('5');
      await prefs.locator('[name=retention]').selectOption('10');
      await prefs.locator('[name=shortcutEnabled]').check();
      await prefs.locator('[name=shortcut]').selectOption('CommandOrControl+Shift+Y');
      if(!desktop)await prefs.locator('[name=pin]').uncheck();
      p.once('dialog',box=>box.dismiss());
      await p.keyboard.press('Escape');await wait(p);
      assert.equal(await p.locator(dialog).count(),1);
      await press(p,'apply');await status(p,/已儲存設定/);await close(p);
      await reload();
      await open(p,'options');
      assert(await prefs.locator('[name=enabled]').isChecked());
      assert.equal(await prefs.locator('[name=intervalMinutes]').inputValue(),'5');
      assert.equal(await prefs.locator('[name=retention]').inputValue(),'10');
      assert.equal(await prefs.locator('[name=shortcut]').inputValue(),'CommandOrControl+Shift+Y');
      await close(p);
    if(!desktop) {
        await p.keyboard.press('Control+Shift+Y');
        await p.locator('#desktopQuickPanel').waitFor();
        await close(p);
      }
      pass('settings persist and dismissal guard');
      await open(p,'pdf');
      const choice=(name,value)=>p.locator(dialog+' [name="'+name+'"]').selectOption(value);
      await choice('scope','a');await choice('cutoff','12');await choice('year','2026');
      const totals=()=>p.locator('.smt-report tfoot td').allTextContents();
      const before=await totals();
      await choice('basis','paid');
      const early=await totals();
      await choice('year','2027');
      const late=await totals();
      assert.equal(early[2],'41,600');
      assert.equal(late[2],'137,575');
      assert.equal(before[2],'179,175');
      await choice('basis','earned');
      assert(await action(p,'pdf').isDisabled());
      await choice('basis','paid');
      await press(p,'pdf');
      await p.waitForFunction(()=>!!(window.pdfRequest?.html || window.printed));
      const printed=await p.evaluate(()=>window.pdfRequest?.html||window.printed);
      assert(printed.includes('137,575') && !printed.includes('41,600') && !printed.includes('<script'));
      if(android) {
      const request=await p.evaluate(()=>window.androidReport);
      assert.deepEqual(Object.keys(request).sort(),['note','rows','scope','title','unit']);
      assert.equal(request.title,'2027 年薪資報表');
      assert.match(request.scope,/給付日/);
      assert.equal(request.rows.length,3);
      assert(request.rows.every(r=>r.length===7));
      assert.equal(request.rows.at(-1)[3],'137,575');
      assert.equal(request.rows[0][0],'月份');
      assert.equal(request.rows.at(-1)[0],'合計');
      assert.equal(await p.locator('#smt-print').count(),0);
    } else if(!desktop) {
        await p.emulateMedia({media:'print'});
        assert.equal(await p.locator('main:visible').count(),0);
        assert(await p.locator('#smt-print table').isVisible());
        const pdf=await p.pdf({landscape:true,preferCSSPageSize:true,format:'A4',path:join(directory,'annual-v'+v+'.pdf')});
        assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
        await p.emulateMedia({media:'screen'});
      } else assert.equal(await p.evaluate(()=>pdfRequest.fileName),'SalaryMate_2027_01-12_report.pdf');
      await close(p);
      assert.equal(await p.locator('#smt-print').count(),0);
      row.net={earned2026:before[2],paid2026:early[2],paid2027:late[2]};
      pass('PDF scope, payroll vs payment, empty range, print privacy');
      await open(p,'updates');
      if(desktop){
        await p.locator('[data-update-action="check"]').click();
        await p.waitForFunction(()=>testCalls.includes('checkUpdates'));
      }else{
        assert.equal(requests.length,0);
        await press(p,'check');await status(p,/最新公開版本/);
        meta.json={web:'8.10.0',android:'8.10.0'};
        await press(p,'check');await status(p,/已有 v8.10.0/);
        meta.json={web:'invalid',android:'invalid'};
        await press(p,'check');await status(p,/無法查證/);
        assert.equal(requests.length,3);
        for (const req of requests) {
          assert.equal(req.data,null);assert.equal(req.method,'GET');
          assert(!req.headers.cookie&&!req.headers.referer);
        }
        await ctx.setOffline(true);await press(p,'check');await status(p,/離線/);await ctx.setOffline(false);
      }
      await close(p);await same(p,id,v);
      pass('update checks and privacy');
      await open(p,'backups');await press(p,'save');await status(p,/已儲存並驗證/);await checkBefore(p,1);
      if(android){
        await press(p,'export');await p.waitForFunction(()=>!!window.savedAndroid);
        const backup=await p.evaluate(()=>savedAndroid);
        assert.match(backup.fileName,/\.json$/);compare(baseline,JSON.parse(backup.text));
      }else if(!desktop){
        const downloaded=p.waitForEvent('download');
        await press(p,'export');const dl=await downloaded;
        const contents=JSON.parse(await readFile(await dl.path(),'utf8'));
        compare(baseline,contents);assert.equal(contents.exportInfo.appVersion,'8.7.2');
      }
      await close(p);await reload();await open(p,'backups');await checkBefore(p,1);
      pass('verified backup, reload, original fields');
      async function review(mode) {
        await press(p,mode);
        if(v===5){
          const form=p.locator('#backupImportForm');await form.waitFor();
          assert.equal(await form.locator('[name="mode"]:checked').inputValue(),mode==='restore'?'restore':'overwrite');
          if(mode==='restore')await form.locator('[name="restoreAck"]').check();
          await p.locator('#appDialog [data-action="confirm-action"]').click();
        }
        await p.locator('.sm-d [data-confirm]').waitFor();
      }
      await review('merge');
      await p.locator('.sm-d [data-abort]').click();
      await wait(p);
      await reload();compare(baseline,await raw(p));pass('cancel merge without writes');
      const changed=await raw(p); changed.records[0].bonus=6543;
      await p.evaluate(([k,s])=>window.rawPut(k,JSON.stringify(s)),[key,changed]);
      await reload();await open(p,'backups');await checkBefore(p,1);
      await review('restore');
      const acknowledge=p.locator('.sm-d [data-ack]');
      assert(await p.locator('.sm-d [data-confirm]').isDisabled());
      assert.equal((await raw(p)).records[0].bonus,6543);
      await acknowledge.check();await p.locator('.sm-d [data-confirm]').click();
      await p.waitForFunction(k=>JSON.parse(window.rawGet(k)).records[0].bonus===0,key);
      await reload();await open(p,'backups');await checkBefore(p,2);
      assert.match(await p.locator('[data-backup-id]').first().innerText(),/匯入前/);
      assert.deepEqual((await raw(p)).records.map(r=>r.regularHours),[0,0,0]);
      await close(p);await same(p,id,v);
      pass('confirmed restore with pre-import recovery copy');
      assert.deepEqual(errors,[]);
      assert.deepEqual(await p.evaluate(()=>issues.filter(x=>x.startsWith('script-src'))),[]);
      row.passed=true;
    }catch(e) {
      report.failures.push({v,error:(e.stack||String(e)).slice(0,1050),errors:errors.slice(0,2)});
      console.error('FAIL',v,e.message.slice(0,244));
      await diagnostic(p,'functional-v'+v);
    }finally {await ctx.close();}
  }
}finally{
  await browser.close();report.finished=new Date();
  await writeFile(join(directory,'functional.json'),JSON.stringify(report,null,2)+'\n');
  if(report.failures.length || report.rows.length!==3 || report.rows.some(r=>!r.passed))process.exitCode=1;
}
