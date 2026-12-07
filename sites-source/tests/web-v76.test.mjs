import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {buildWebRelease} from '../scripts/build-web-v76.mjs';

const root = new URL('../releases/web/v7.6.1/', import.meta.url);
const source = file => readFile(new URL(file, root),'utf8');
const blocks = html => Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi), m=>m[1]);
const shell = [await source('src/portfolio.js'), await source('src/shell.js')].join('\n');
const key = 'salarymate_v5_full_state';
const record = {id:'salary01',companyId:'comp_demo_tw',year:2026,month:11,baseSalary:48000,mealAllowance:2000,attendanceBonus:1000,nightAllowance:500,
  laborIns:500,healthIns:400,taxWithheld:100,pensionSelf:1200,customEarnings:[{name:'測試津貼',amount:300}]};
const company = {id:'comp_demo_tw',name:'驗收測試公司',employmentMode:'monthly',baseSalary:48000,mealAllowance:0,isCurrent:true,workHoursPerDay:8};
const fixture = {schemaVersion:15,appVersion:'5.3.2',companies:[company],records:[record],overtimeLogs:[],leaveRecords:[],
  compTimeCredits:[],compTimeSettlements:[],salaryAdjustments:[],yearEndEstimates:[],investmentRecords:[],
  stockPortfolio:{assets:[{id:'tw1',market:'TW',symbol:'2330',currency:'TWD',name:'台股測試',lastPrice:120}],
  transactions:[{id:'buy1',assetId:'tw1',date:'2026-11-02',type:'buy',quantity:10,price:100,fee:0,tax:0,fx:1}]},
  uiPreferences:{}, futureField:{memo:'保留'}};
function context(map,code) {
  class Storage {
    getItem(k){return map.get(k)??null;} setItem(k,v){map.set(k,String(v));} removeItem(k){map.delete(k);}
  }
  const noop = ()=>{};
  const document = {addEventListener:noop, getElementById:()=>null, write:noop, querySelector:()=>null,querySelectorAll:()=>[],
    documentElement:{dataset:{},getAttribute:()=>null,setAttribute:noop,style:{}}, body:{dataset:{}}};
  const location = new URL('https://example.test/dev/v5.0.0-dev.2/?ui='+code);
  const ctx = vm.createContext({Storage,localStorage:new Storage(),document,location,URL,URLSearchParams, console,
    addEventListener:noop,dispatchEvent:noop,setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop,
    MutationObserver:class {observe(){} disconnect(){}},matchMedia:()=>({matches:false,addEventListener:noop}),navigator:{onLine:false},Intl,structuredClone});
  ctx.window=ctx;ctx.self=ctx;
  new vm.Script(shell).runInContext(ctx);
  return ctx;
}
test('startup reads the ledger for automatic migration only when no view was selected',()=>{
  class Reads extends Map {
    count = 0;
    get(name) { if (name === key) this.count++; return super.get(name); }
  }
  for(const code of ['v5','v6','v7']) {
    const map=new Reads([[key,JSON.stringify(fixture)]]);
    assert.equal(context(map,code).SalaryMateShell.current,code);
    assert.equal(map.count,0);
    assert.equal(context(map,'auto').SalaryMateShell.current,code);
    assert.equal(map.count,0);
  }
  const legacy=new Reads([[key,JSON.stringify(fixture)]]);
  assert.equal(context(legacy,'auto').SalaryMateShell.current,'v5');
  assert.equal(legacy.count,1);
});
test('all 30 original script blocks compile and the hosted Worker policy allows their prepared content', async()=>{
  const web=await buildWebRelease();
  let count=1;
  new vm.Script(shell);
  for (const code of ['v7','v6','v5']) {
    const html=await source('src/'+code+'.html');
    for(const script of blocks(html)){new vm.Script(script);count++;}
    for(const body of blocks(globalThis.SalaryMateWebView.prepareView(code,html))) {
      const sum=createHash('sha256').update(body.replace(/\r\n?/g,'\n')).digest('base64');
      assert.ok(web.policy.includes("'sha256-"+sum+"'"));
    }
  }
  assert.equal(count,30);
  assert.match(web.policy,/script-src-attr 'none'/);
  assert.doesNotMatch(web.policy.split('; ').find(d=>d.startsWith('script-src ')),/unsafe-inline|unsafe-eval|\*/);
});
test('Schema 15 shared storage, historical salary and backup round trip across 7 → 5 → 6 → 7',()=>{
  const map=new Map([[key,JSON.stringify(fixture)]]);
  for (const code of ['v7','v5','v6','v7']) {
    const ctx=context(map,code);
    const active=JSON.parse(ctx.localStorage.getItem(key));
    assert.equal(active.companies[0].id,company.id);
    assert.equal(active.records[0].id,record.id);
    ctx.localStorage.setItem(key,JSON.stringify(active));
    const backup=ctx.SalaryMateShell.completeExport(JSON.parse(ctx.localStorage.getItem(key)));
    assert.equal(backup.records[0].attendanceBonus,1000);
    assert.equal(backup.futureField.memo,'保留');
    assert.equal(backup.stockPortfolio.transactions[0].id,'buy1');
    const restored=ctx.SalaryMateShell.adaptIncoming(JSON.parse(JSON.stringify(backup)));
    ctx.SalaryMateShell.commitImport('replace');
    ctx.localStorage.setItem(key,JSON.stringify(restored));
    assert.equal(JSON.parse(map.get(key)).records[0].nightAllowance,500);
    assert.equal(JSON.parse(map.get(key)).schemaVersion,15);
  }
});
for(const code of ['v6','v7']) test(code+' payroll, settings, overtime, leave, holdings and historical company retention', async()=>{
  const map=new Map([[key,JSON.stringify(fixture)]]);
  const ctx=context(map,code);
  const core=blocks(await source('src/'+code+'.html')).find(s=>s.includes('function calcRecordNet('));
  const entry=/loadFromStorage\(\);\s*renderApp\(\);\s*\}\)\(\);\s*$/;
  assert.match(core,entry);
  const testEntry=`loadFromStorage();
    globalThis.actual={state,pay:calcRecordNet(state.records[0]),hourly:companyHourlyRate(state.companies[0]),
    overtime:calcOvertimePay({id:'ot1',hours:3,type:'weekday',hourlyRate:200}),
    leave:calcLeaveDeduction({companyId:'comp_demo_tw',type:'sick',date:'2026-11-02',durationMode:'hours',customHours:4,paidRatio:50}),
    stocks:calculatePortfolio(2026)};})();`;
  new vm.Script(core.replace(entry,()=>testEntry)).runInContext(ctx);
  const x=ctx.actual;
  assert.equal(x.state.records[0].id,record.id);
  assert.equal(x.state.companies[0].name,company.name);
  assert.equal(x.pay,49600);
  assert.equal(x.hourly,200);
  assert.equal(x.overtime,870);
  assert.equal(x.leave,400);
  assert.equal(x.stocks.totalCostTwd,1000);
  assert.equal(x.stocks.holdings[0].quantity,10);
  assert.ok(map.has(key));
});
