// Exercise the generated renderer, not the Android template it is built from.
// A 5.0 payroll item has already been converted by the desktop exportPayload API.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setImmediate as tick} from 'node:timers/promises';
import vm from 'node:vm';

const read=name=>readFile(new URL('../../native-desktop/www/'+name,import.meta.url),'utf8');
const runtime=await read('desktop-runtime.js');
const expression=(await read('startup.js')).match(/^\s*exportPayload: (\(\) => JSON\.stringify\(.+\)),\s*$/m)?.[1];
assert.ok(expression,'No classic exportPayload implementation');
const ledger=JSON.parse(await readFile(new URL('../android871/legacy-export.json',import.meta.url),'utf8'));
assert.equal(ledger.records[0].attendanceBonus,1000);
assert.equal(ledger.records[0].nightAllowance,500);

for(const platform of ['win32','darwin'])for(const mode of ['folder','plain','encrypted']){
  test(platform+' '+mode+' saves one complete payroll conversion',async()=>{
    const state=structuredClone(ledger),listeners=new Map(),saved=[];
    let conversions=0,encryptionInput;
    const status={},button={},password='synthetic-test';
    const env={
      state,APP_VERSION:'5.3.2',SCHEMA_VERSION:15,
      URL:class extends URL{}, Blob,addEventListener(){},
      document:{
        getElementById:id=>id==='appDialog'?{open:true}:null,
        addEventListener:(name,fn)=>listeners.set(name,fn)
      },
      SalaryMateDesktop:{platform,saveDocument:async file=>{
        saved.push(file);return {verified:true,fileName:file.fileName,size:Buffer.byteLength(file.data)};
      }},
      SalaryMateShell:{version:'8.7.1',completeExport:value=>{
        // Converting twice would read removed classic-only line items as zero.
        assert.equal(++conversions,1);
        return value;
      }},
      SalaryMateBackup:{encrypt:async(input,key)=>{
        assert.equal(key,password);encryptionInput=structuredClone(input);return {testEnvelope:true};
      }}
    };
    env.window=env;
    vm.createContext(env);
    env.SalaryMateData={exportPayload:vm.runInContext(expression,env)};
    vm.runInContext(runtime,env);
    const event=target=>({target,preventDefault(){},stopImmediatePropagation(){}});
    if(mode==='folder'){
      const view=env.SalaryMateDesktopFiles.createDriveUI({openDialog(){}});
      view.open();
      const panel={isConnected:true,querySelector:()=>status,querySelectorAll:()=>[button]};
      button.dataset={desktopDrive:'save'};button.closest=()=>panel;
      listeners.get('click')(event({closest:()=>button}));
    }else{
      const form={id:'backupExportForm',isConnected:true,dataset:{},reportValidity:()=>true,
        elements:{encrypted:{checked:mode==='encrypted'},password:{value:password},confirmation:{value:password}},
        querySelector:sel=>sel==='.backup-status'?status:button};
      listeners.get('submit')(event(form));
    }
    await tick();
    assert.equal(conversions,1);
    assert.equal(saved.length,1,status.textContent);
    assert.match(status.textContent,/已完整儲存並驗證/);
    assert.equal(button.disabled,false);
    const file=JSON.parse(saved[0].data);
    if(mode==='encrypted')assert.deepEqual(file,{testEnvelope:true});
    const result=encryptionInput||file;
    for(const field of ['records','yearEndEstimates','salaryAdjustments','stockPortfolio','investmentRecords','futureField'])
      assert.deepEqual(result[field],ledger[field],field);
    assert.deepEqual(state,ledger);
  });
}
