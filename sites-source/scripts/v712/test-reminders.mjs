// node test-reminders.mjs [path/to/SalaryMate.html]
// Optional local HTML input replaces the ledger fixture with the actual shared ledger.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=readFileSync(new URL('./reminders.js',import.meta.url),'utf8');
let ledger;
if (process.argv[2]) {
  const shell=readFileSync(process.argv[2],'utf8').match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  const pos=shell.indexOf('window.SM79Time=Object.freeze');
  assert(pos>=0, 'shared time ledger not found');
  const context={window:{}};
  runInNewContext(shell.slice(shell.lastIndexOf('(() => {',pos),shell.indexOf('})();',pos)+5),context,{timeout:3000});
  ledger=context.window.SM79Time.ledger;
}
function session() {
  const a={id:'a',name:'<公司 A>'}, b={id:'b',name:'B'};
  const s={companies:[a,b],records:[],leaveRecords:[],overtimeLogs:[],compTimeCredits:[],compTimeSettlements:[],
    sm79:{reminders:{profiles:[],backup:0}}};
  const f={s,a,b,c:a,year:2026,date:'2026-12-29',locks:[],local:new Map(),commits:0};
  const listeners={}, out={
    addEventListener(k,h) {listeners[k]=h;},
    querySelector(){return {focus(){}};}
  };
  const api={
    state:()=>s,company:()=>f.c,year:()=>f.year,today12:()=>f.date,month:()=>1,
    esc:t=>String(t).replaceAll('<','&lt;'),dialog:(title,body)=>({querySelector:()=>out,close(){f.closed=true}}),
    valid:r=>!r.invalid,locked:(id,y,m)=>f.locks.includes(m),
    period:(c,y,m)=>({end:new Date(Date.UTC(y,m-1,Math.min(c.end||31,new Date(Date.UTC(y,m,0)).getUTCDate()))).toISOString().slice(0,10)}),
    annual12:()=>f.annual,entries12:l=>l.entries,
    go12(route,detail){f.target={route,...detail};},
    commit(fn){if (f.deny) return false; fn(s); f.commits++; return true;}
  };
  const window={SM79api:api,localStorage:{getItem:k=>f.local.get(k),setItem:(k,v)=>f.local.set(k,v)},
    SM79Time:{ledger:ledger || (({credits,leaves,settlements})=>{
      assert.equal(leaves.length,1);
      assert.equal(credits.length,1);
      assert.equal(settlements.length,1);
      const [credit]=credits;
      return {rows:[{credit,remaining:credit.hours-leaves[0].compTimeEntries[0].hours-settlements[0].hours}]};
    })}};
  runInNewContext(src,{window});
  const tool=window.SMRemind12;
  f.items=()=>Array.from(tool.items(api));
  f.find=g=>f.items().find(i=>i.group===g);
  f.open=()=>tool.open(api);
  f.click=(name,i)=>listeners.click({target:{closest:()=>({dataset:{rem12:name},closest:()=>i===undefined?null:{dataset:{i}}})}});
  f.submit=values=>listeners.submit({preventDefault(){},target:{elements:values}});
  f.html=()=>out.innerHTML;
  f.export=()=>tool.markExport();
  f.pref=opts=>{s.sm79.reminders.profiles=[{companyId:'a',...opts}];};
  return f;
}

test('Read-only counts, dates from native pay period, locked month, inactive and missing company',()=>{
  const f=session();
  const before=JSON.stringify(f.s);
  assert.equal(f.items().length,1);
  assert.equal(f.find('cutoff').due,'2026-12-31');
  assert.equal(JSON.stringify(f.s),before);
  assert.equal(f.commits,0);
  f.a.end=15;
  assert.equal(f.items().length,0);
  f.date='2026-12-12';
  assert.equal(f.find('cutoff').due,'2026-12-15');
  f.a.end=25;
  f.date='2026-12-24';
  assert.equal(f.find('cutoff').due,'2026-12-25');
  f.locks=[12];
  assert.deepEqual(f.items(),[]);
  f.locks=[];
  f.a.employmentStartDate='2027-01-01';
  assert.deepEqual(f.items(),[]);
  f.c=null;
  f.open();
  assert.match(f.html(),/請先選擇公司/);
  assert.deepEqual(f.items(),[]);
});

test('Only configured dates generate missing pay reminders, actual dates take precedence, pay months clamp to leap dates',()=>{
  const f=session();
  assert.equal(f.find('pay'),undefined);
  f.pref({payday:31,offset:1});
  assert.equal(f.items().find(r=>r.group==='pay' && r.due==='2026-12-31').detail.month,11);
  f.year=2028;
  f.date='2028-02-28';
  assert.equal(f.find('pay').due,'2028-02-29');
  f.date='2028-03-01';
  assert.match(f.find('pay').title,/1 月尚未登錄/);
  f.s.records=[{id:'r',companyId:'a',year:2028,month:1,payDate:'2028-03-03'}];
  assert.equal(f.find('pay').due,'2028-03-03');
  assert.equal(f.find('review'),undefined);
  f.c=f.b;
  assert.equal(f.find('pay'),undefined);
  f.c=f.a;
  f.year=2027;
  assert.equal(f.find('pay'),undefined);
});

test('Unreviewed and stale reconciliations are grouped within the selected company and year',()=>{
  const f=session();
  const base={companyId:'a',year:2026,month:8,reconciliation:{reviewed:true}};
  f.s.records=[base,{...base,month:7,invalid:true},{...base,month:10,reconciliation:null},
    {...base,year:2025,invalid:true},{...base,companyId:'b',invalid:true}];
  assert.equal(f.items().filter(r=>r.group==='review').length,1);
  assert.match(f.find('review').title,/^2 張/);
  assert.equal(f.find('review').detail.month,10);
  f.locks=[7,10];
  assert.equal(f.find('review'),undefined);
});

test('Overtime uses the natural month and original hour types. Escalation supersedes completion',()=>{
  const f=session();
  f.a.end=15;
  const log={companyId:'a',date:'2026-12-01',type:'weekday',hours:39};
  f.s.overtimeLogs=[log,{...log,type:'holiday'},{...log,date:'2026-11-30'},{...log,companyId:'b'}];
  assert.deepEqual(f.items(),[]);
  f.s.overtimeLogs.push({...log,type:'restday',hours:1});
  assert.match(f.find('hours').info,/接近/);
  f.open();
  f.click('done',0);
  assert.deepEqual(f.items(),[]);
  log.hours=45;
  assert.match(f.find('hours').info,/已達/);
  f.s.overtimeLogs.push({...log,type:'weekend',hours:.5});
  assert.match(f.find('hours').info,/已超過/);
  f.year=2027;
  assert.equal(f.find('hours'),undefined);
});

test('Annual leave end is exclusive and comp expiry is inclusive, with linked time and payouts deducted'+(ledger?' (shared ledger)':' (fixture)'),()=>{
  const f=session();
  f.annual={remaining:1.5,end:'2027-01-01'};
  const credit={companyId:'a',id:'c1',earnedAt:'2026-11-15',expiresAt:'2026-12-29',hours:8};
  f.s.compTimeCredits=[credit,{...credit,companyId:'b',id:'c2'}];
  const leave={id:'l1',companyId:'a',type:'compensatory',compTimeLinked:true,status:'confirmed',entries:[{date:'2026-11-16',hours:2}]};
  f.s.leaveRecords=[leave,{...leave,status:'planned'},{...leave,companyId:'b'},{...leave,compTimeLinked:false}];
  f.s.compTimeSettlements=[{id:'p1',creditId:'c1',companyId:'a',date:'2026-11-17',hours:1.5}];
  assert.equal(f.items().find(r=>r.route==='leave').due,'2026-12-31');
  assert.match(f.items().find(r=>r.route==='comptime').title,/^4\.5 小時/);
  f.date='2026-12-30';
  assert.equal(f.items().find(r=>r.route==='comptime'),undefined);
  f.annual.remaining=0;
  assert.equal(f.find('leave'),undefined);
});

test('Deferral lasts one local day. Completion is scoped, reversible, and cannot modify the original ledger',()=>{
  const f=session();
  f.open();
  assert.ok(!f.html().includes('<公司 A>'));
  f.click('snooze',0);
  assert.deepEqual(f.items(),[]);
  f.date='2026-12-30';
  assert.equal(f.items().length,1);
  f.open();
  f.click('done',0);
  assert.deepEqual(f.items(),[]);
  f.c=f.b;
  assert.equal(f.items().length,1);
  f.c=f.a;
  f.click('history');
  f.click('restore',0);
  assert.equal(f.items().length,1);
  f.open();
  f.click('go',0);
  assert.equal(f.closed,true);
  assert.deepEqual(f.target,{route:'calendar',year:2026,month:12,companyId:'a'});
  assert.deepEqual(f.s.records,[]);
});

test('Settings persist per company and preserve the entire state on write rejection',()=>{
  const f=session();
  f.open();
  const fields=Object.fromEntries(['pay','cutoff','leave','review','hours'].map(k=>['toggle_'+k,{checked:k!=='cutoff'}]));
  for (const [key,value] of Object.entries({payday:30,offset:0,lead:4,expiry:20,hours:41,backup:7})) fields[key]={...fields[key],value};
  f.click('settings');
  const names=[...f.html().matchAll(/ name="([^"]+)"/g)].map(x=>x[1]);
  assert.deepEqual(names.sort(),Object.keys(fields).sort());
  f.deny=true;
  const before=JSON.stringify(f.s);
  f.submit(fields);
  assert.equal(JSON.stringify(f.s),before);
  f.deny=false;
  f.submit(fields);
  assert.equal(f.find('cutoff'),undefined);
  assert.ok(f.items().some(r=>r.group==='pay' && r.due==='2026-12-30'));
  f.c=f.b;
  assert.equal(f.find('cutoff').due,'2026-12-31');
  assert.equal(f.find('pay'),undefined);
});

test('Shared backups require data, use the more recent record, and recur even after dismissal',()=>{
  const f=session();
  f.s.sm79.reminders.backup=7;
  assert.equal(f.find('backup'),undefined);
  f.s.stockPortfolio={transactions:[{id:'t'}]};
  assert.ok(f.find('backup'));
  f.s.uiPreferences={lastBackupAt:'2026-12-27'};
  assert.equal(f.find('backup'),undefined);
  f.export();
  assert.deepEqual([...f.local.values()],['2026-12-29']);
  f.year=2027;
  f.date='2027-01-04';
  assert.equal(f.find('backup'),undefined);
  f.date='2027-01-05';
  assert.ok(f.find('backup'));
  f.open();
  f.click('done',0);
  f.c=f.b;
  assert.equal(f.find('backup'),undefined);
  f.date='2027-01-12';
  assert.ok(f.find('backup'));
});
