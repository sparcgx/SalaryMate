// Offline regression suite for the investment workspace. Uses the release's own
// FIFO, finance, import, dividend and performance modules. No network or DOM needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.3.0/SalaryMate.html',import.meta.url));
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const shipped=html.includes('v8.3.0')||shell.includes('root.SMInvest83=');
const src=name=>{
  const code=read(new URL('./'+name+'.js',import.meta.url)).trim();
  if(shipped)assert(shell.includes(code),'Different '+name+'.js bundled in release');
  return code
};
function moduleBody(anchor,scope='window'){
  const i=shell.indexOf(anchor),end='})('+scope+');';
  const start=Math.max(shell.lastIndexOf('(function (root) {',i),shell.lastIndexOf('(function(root){',i));
  const stop=shell.indexOf(end,i);
  assert(i>start&&start>=0&&stop>i,'Missing module '+anchor);
  return shell.slice(start,stop+end.length)
}
const code=[
  moduleBody('root.SalaryMatePortfolio = Object.freeze','globalThis'),
  moduleBody('root.SM8Money=Object.freeze'),
  moduleBody('root.SM8Sync=Object.freeze'),
  src('perf'),src('div'),src('invest')
].join('\n;');
function viewHtml(view){
  const id='id="smx-ui-v'+view+'">',start=html.indexOf(id);
  assert(start>=0,'Missing interface '+view);
  return JSON.parse(html.slice(start+id.length,html.indexOf('</script>',start)))
}
const date='2027-01-10';
function stock(id,extras={}){
  return {id,symbol:'ETF01',name:'測試',account:'帳戶'+id,market:'TW',currency:'TWD',
    quotePrice:120,quoteDate:date,quoteFx:1,...extras}
}
function tx(id,assetId,type,when,quantity,price,extras={}){
  return {id,assetId,type,date:when,quantity,price,time:'09:30',fee:0,tax:0,fx:1,...extras}
}
function setup(view=7){
  const s={companies:[],records:[],investmentRecords:[],stockPortfolio:{assets:[],transactions:[]},sm79:{preserve:'legacy'}};
  const w={SM79:{connect:api=>api},localStorage:{getItem:()=>null}};
  w.window=w;
  runInNewContext(code,w);
  const api=w.SM79.connect({view,state:()=>s,year:()=>2027,month:()=>1,today12:()=>date,commit(fn){return fn(s)!==false}});
  const readBook=()=>w.SMInvest83.book(s,api.year(),api.today12());
  return {w,s,p:s.stockPortfolio,api,readBook}
}
const near=(actual,expected)=>assert(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-7,actual+' != '+expected);
const plain=o=>JSON.parse(JSON.stringify(o));

for(const view of [5,6,7])test('v'+view+' · shared FIFO, year transition, same symbol in two accounts, USD and future cut-off',()=>{
  const text=viewHtml(view);
  assert(text.includes('SM79.connect(')&&text.includes('SM8Sync?.mix('),'Missing view adapter');
  if(shipped)assert(text.includes('trade83'),'Missing transaction adapter');
  const {w,s,p,api,readBook}=setup(view);
  p.assets.push(stock('a'),stock('b',{quotePrice:88}),stock('c',{market:'US',symbol:'XYZ',currency:'USD',quotePrice:10,quoteFx:32}));
  p.transactions.push(
    tx('buy','a','buy','2026-12-31',5,100,{time:'10:00',fee:2}),
    tx('old','a','opening','2026-12-31',5,80,{time:'09:00'}),
    tx('split','a','split','2027-01-01',view===5?0:2,0,view===5?{ratio:2}:{}),
    tx('sell','a','sell','2027-01-02',10,60,{tax:3,fee:1}),
    tx('a-div','a','dividend','2026-12-31',0,0,{amount:20,tax:1}),
    tx('b-buy','b','buy','2027-01-01',3,79),
    tx('b-sell','b','sell','2027-01-03',3,84,{fee:2}),
    tx('c-buy','c','buy','2026-12-30',5,8,{fx:30,fee:1}),
    tx('c-div','c','dividend',date,0,0,{amount:3,tax:1,fx:31}),
    tx('later','a','sell','2027-01-11',10,99),
    tx('later-div','c','dividend','2027-01-11',0,0,{amount:9,fx:34})
  );
  s.investmentRecords.push({date,amount:10},{date:'2027-03-01',amount:100},{date:'2026-12-31',amount:1000});
  const before=JSON.stringify(s),b=readBook(),r=w.SMPerf83.summary(api),f=w.SM8Money.summary(api);
  const [a,closed,usd]=b.holdings;
  assert.equal(JSON.stringify(s),before,'Reading the portfolio mutated an old ledger');
  assert.equal(b.events.length,9);
  near(a.quantity,10);near(a.avgCost,50.2);near(a.costTwd,502);near(a.investedTwd,902);
  near(a.realizedTwd,196);near(a.gain,196+698+19);near(a.totalPct,913/902*100);
  near(closed.quantity,0);near(closed.gain,13);near(closed.totalPct,1300/237);
  near(usd.marketValueTwd,1600);near(usd.dividendsTwd,62);near(b.yearRealizedTwd,209);
  near(b.yearStockDivTwd,62);near(b.yearExtraPassiveTwd,10);near(b.totalYearPassiveTwd,72);
  near(b.totalMarketValueTwd,2800);near(r.value,b.totalMarketValueTwd);near(f.assets,r.value);
  near(r.cost,b.totalCostTwd);near(r.unrealized,b.totalUnrealizedTwd);
  near(r.profit,b.holdings.reduce((n,h)=>n+h.gain,0));
  near(r.dividends,81);near(r.years[0].dividends,b.yearStockDivTwd);near(f.flow,72);
  assert(w.SMPerf83.capture(api));assert.equal(s.sm79.invest83.history[0].value,2800);
  assert.equal(s.sm79.preserve,'legacy');assert(!w.SMPerf83.capture(api));
});

test('Valid, stale, future and missing quotes and FX have matching valuations',()=>{
  const {w,p,api,readBook}=setup();
  p.transactions.push(tx('usdBuy','a','buy','2026-01-01',10,5,{fx:28}));
  for(const [fields,estimated,stale] of [
    [{},0,0],[{quoteDate:'2027-01-03'},0,0],[{quoteDate:'2027-01-02'},0,1],
    [{quoteFxDate:'2027-01-02'},0,1],[{quoteFxDate:'2027-01-11'},1,0],
    [{quoteDate:'2027-01-11'},1,0],[{quoteDate:'2026-02-29'},1,0],
    [{quotePrice:0},1,0],[{quotePrice:null},1,0],[{quoteFx:0},1,0],[{quoteFxDate:'bad'},1,0]
  ]){
    p.assets[0]=stock('a',{market:'US',currency:'USD',quoteFx:31,quotePrice:6,...fields});
    const b=readBook(),h=b.holdings[0],r=w.SMPerf83.summary(api),f=w.SM8Money.summary(api);
    near(b.totalMarketValueTwd,estimated?1400:1860);
    near(r.value,b.totalMarketValueTwd);near(f.assets,r.value);near(+h.estimated,estimated);near(+h.stale,stale);
    near(r.estimated,estimated);near(f.estimated,estimated);near(r.stale,stale);
    if(estimated){assert.equal(r.profit,null);assert.equal(r.xirr,null)}
    else near(r.profit,460)
  }
});
test('Fractional lots use the same cent rounding in overview, snapshots and net worth',()=>{
  const {w,p,api,readBook}=setup();
  for(const id of ['a','b']){
    p.assets.push(stock(id,{quotePrice:10.05}));
    p.transactions.push(tx(id,id,'buy',date,0.1,10))
  }
  const b=readBook(),r=w.SMPerf83.summary(api),f=w.SM8Money.summary(api);
  near(f.assets,2.02);near(r.value,f.assets);near(b.totalMarketValueTwd,r.value);
  near(b.totalUnrealizedTwd,r.unrealized);near(b.holdings.reduce((v,h)=>v+h.gain,0),r.profit)
});
test('Empty legacy state, invalid sale, impossible dates and missing tickers do not create snapshots',()=>{
  const {w,p,api,readBook}=setup();
  const empty=w.SMInvest83.book({},2027,date);
  assert.equal(empty.totalMarketValueTwd,0);assert.equal(empty.totalRoiPct,0);
  p.assets.push(stock('a'));
  p.transactions.push(tx('bad','a','sell',date,10,10),tx('day','a','buy','2026-02-29',9,99),tx('unknown','x','buy',date,1,10));
  const b=readBook();
  assert.equal(b.events.length,1);assert(b.events[0].invalidSale);near(b.holdings[0].gain,0);
  assert.equal(b.holdings[0].totalPct,null);assert(!w.SMPerf83.capture(api));
});
test('Chart uses the last 120 valid trading days, filters invalid sales and labels a flat series',()=>{
  const {w}=setup(),plot=w.SMInvest83.plot;
  const bars=Array.from({length:121},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),close:50}));
  const d=bars[1].date,last=bars.at(-1).date;
  const events=[{date:d,type:'buy'},{date:d,type:'sell',invalidSale:true},{date:last,type:'sell'},{date:bars[0].date,type:'buy'}];
  const input=[...bars].reverse().concat([{date:'2026-02-29',close:20},{date:'2026-01-02',close:Infinity},{date:'<bad>',close:1}]);
  const graph=plot(input,events,50);
  assert.match(graph,/role="img"/);assert.match(graph,/stroke-dasharray/);
  assert(!graph.includes('2026-01-01'));assert(graph.includes(d+' 買進'));assert(graph.includes(last+' 賣出'));
  assert.equal(graph.match(/<circle/g)?.length,1);assert.equal(graph.match(/<rect/g)?.length,1);
  assert.doesNotMatch(graph,/NaN|Infinity|<bad>|2026-02-29/);
  assert.equal(input[0].date,last,'Unsorted source array mutated');
  assert.doesNotMatch(plot(bars,[],0),/stroke-dasharray/);
  assert.doesNotMatch(plot(bars.slice(0,1),[],0),/<svg/)
});

test('TWD rates left in legacy records cannot scale balance, cost, income or realized return',()=>{
  const {s,p,api,w,readBook}=setup();
  p.assets.push(stock('a',{quoteFx:31.5}));
  p.transactions.push(tx('b','a','buy','2027-01-01',2,100,{fx:31.5}),
    tx('s','a','sell','2027-01-02',1,105,{fx:31}),
    tx('d','a','dividend',date,0,0,{fx:30,amount:4,tax:1}));
  const saved=JSON.stringify(s);
  const b=readBook(),r=w.SMPerf83.summary(api);
  near(b.totalMarketValueTwd,120);near(b.totalMarketValueTwd,r.value);
  near(b.totalCostTwd,100);near(b.yearStockDivTwd,3);near(b.yearRealizedTwd,5);
  near(b.holdings[0].gain,28);near(b.holdings[0].gain,r.profit);
  assert.equal(JSON.stringify(s),saved)
});
function mixFixture(remote){
  const val=remote?200:100,only=remote?'b':'a',year=remote?2028:2026;
  const at=remote?'2027-01-03':'2027-01-01',shared='2027-01-02';
  const point=(date,value)=>({date,value,invested:50,recovered:0,dividends:0,estimated:0,stale:0,stamp:'fixture'});
  const plan=assetId=>({assetId,exDate:shared,date,expected:val,known:true});
  const link=assetId=>({assetId,txId:'receipt-'+assetId,exDate:shared,expected:val});
  return {sm79:{
    other:only,finance8:{accounts:[{id:'bank',kind:'asset',amount:val,name:'銀行',category:'活存',date}],entries:[]},
    invest83:{history:[point(shared,val),point(at,val)],dividends:{
      goals:{[year]:val,2027:val},plans:[plan('shared'),plan(only)],links:[link('shared'),link(only)]
    }}
  }}
}
for(const mode of ['merge','overwrite','copy'])test(mode+' · ledger mix preserves old settings and merges each investment collection by its key',()=>{
  const {w}=setup(),local=mixFixture(false),remote=mixFixture(true),before=JSON.stringify([local,remote]);
  const value=mode==='copy'?100:200;
  const result=w.SM8Sync.mix(local,remote,{},mode);
  assert.equal(JSON.stringify([local,remote]),before);
  assert.equal(result.sm79.other,'a');near(result.sm79.finance8.accounts[0].amount,value);
  const {history,dividends:d}=result.sm79.invest83;
  assert.deepEqual(plain(history.map(x=>x.date)),['2027-01-01','2027-01-02','2027-01-03']);
  near(history[1].value,value);assert.deepEqual(plain(d.goals),{2026:100,2027:value,2028:200});
  assert.equal(d.plans.length,3);assert.equal(d.links.length,3);
  near(d.plans.find(x=>x.assetId==='shared').expected,value);
  near(d.links.find(x=>x.txId==='receipt-shared').expected,value);
  const again=w.SM8Sync.mix(result,remote,{},mode);
  assert.deepEqual(plain(again.sm79),plain(result.sm79),'Repeated merge should be idempotent');
});
test('Complete restore and replace accept old backups without investment metadata. Merge keeps local extensions.',()=>{
  const {w}=setup(),local=mixFixture(false),incoming=mixFixture(true);
  for(const mode of ['restore','replace']){
    assert.deepEqual(plain(w.SM8Sync.mix(local,incoming,{},mode).sm79),incoming.sm79);
    assert.deepEqual(plain(w.SM8Sync.mix(local,{}, {},mode).sm79),{});
  }
  const candidate={};
  w.SMInvest83.merge({},incoming,candidate,'merge');
  assert.equal(candidate.sm79.invest83.history.length,2);
  assert.deepEqual(plain(w.SM8Sync.mix(local,{}, {},'merge').sm79),local.sm79);
  const damaged={sm79:{finance8:{accounts:[],entries:[{}]}}};
  assert.throws(()=>w.SM8Sync.mix(local,damaged,{},'merge'),/財務/);
});
test('Real snapshots survive JSON and cloud merge, but edited lots invalidate pre-edit observations',()=>{
  const {w,s,api,p}=setup();
  let now='2027-01-09';
  api.today12=()=>now;
  p.assets.push(stock('a',{quotePrice:100,quoteDate:now}));
  p.transactions.push(tx('b','a','buy','2027-01-01',10,100));
  assert(w.SMPerf83.capture(api));
  const incoming=plain(s);
  now=date;Object.assign(p.assets[0],{quoteDate:now,quotePrice:110});
  delete s.sm79.invest83;
  assert(w.SMPerf83.capture(api));
  const merged=w.SM8Sync.mix(s,incoming,plain(s),'merge');
  const target={...api,state:()=>merged};
  const r=w.SMPerf83.summary(target);
  assert.equal(r.history.length,2);near(r.twr,10);near(r.value,1100);
  merged.stockPortfolio.transactions[0].price=101;
  const edited=w.SMPerf83.summary(target);
  assert.equal(edited.history.length,1);assert.equal(edited.excluded,1);assert.equal(edited.twr,null)
});
test('Individual stock history respects the year boundary, uses cached data and requests refresh only on click',async()=>{
  const {w,api,p}=setup();
  p.assets.push(stock('a',{name:'<test>'}),stock('b'),stock('us',{currency:'USD',market:'US'}));
  p.transactions.push(tx('a','a','buy','2026-01-01',1,100),tx('b','b','buy','2026-01-01',2,100),
    tx('us','us','buy','2026-01-01',3,10,{fx:30}),tx('later','a','sell','2027-01-01',1,120));
  let loads=0,inserted;
  const graph={},btn={},target={isConnected:true,addEventListener(){},querySelector:k=>k==='[data-history83]'?btn:graph};
  const box={ownerDocument:{createElement:()=>target},querySelector:()=>({after:x=>{inserted=x}})};
  const cached={history:{bars:[{date:'2026-01-01',close:100},{date:'2026-12-31',close:120},{date:'2027-01-01',close:121}]}};
  w.SalaryMateInsights={supported:()=>true,cached:()=>cached,load:async()=>{loads++;return cached}};
  w.SMInvest83.enrich(api,{},box,p.assets[0],true,2026);
  assert.equal(inserted,target);assert.match(target.innerHTML,/\$300/);
  assert.match(target.innerHTML,/&lt;test&gt;/);assert.doesNotMatch(target.innerHTML,/<test>/);
  assert.match(graph.innerHTML,/2026-12-31/);assert.doesNotMatch(graph.innerHTML,/2027-01-01/);
  assert.equal(loads,0);await btn.onclick();assert.equal(loads,1);assert(!btn.disabled);
  w.SalaryMateInsights.load=async()=>{throw Error('offline')};
  await btn.onclick();assert.match(graph.textContent,/離線/);assert(!btn.disabled)
});
if(shipped)for(const mode of ['copy','overwrite'])test('v5 · real backup '+mode+' remaps income, dividend estimates and reinvestment links',()=>{
  const {w}=setup(5),view=viewHtml(5);
  const modules=new Map([...view.matchAll(/<script data-module="([^"]+)">([\s\S]*?)<\/script>/g)].map(m=>[m[1],m[2]]));
  assert.match(view,/SM8Sync\?\.mix\(state,planned\.incoming83/);
  for(const key of ['comp-time.js','stocks.js','backup.js']){
    assert(modules.has(key),'Missing v5 '+key);runInNewContext(modules.get(key),w)
  }
  const state=id=>({
    companies:[],records:[],leaveRecords:[],overtimeLogs:[],compTimeCredits:[],compTimeSettlements:[],
    salaryAdjustments:[],yearEndEstimates:[],investmentRecords:[],sm79:{},
    stockPortfolio:{assets:[stock(id,{account:'主帳戶'})],transactions:[
      tx('buy-'+id,id,'buy','2026-12-01',10,100),
      tx('div-'+id,id,'dividend','2027-01-02',0,0,{amount:110}),
      tx('rebuy-'+id,id,'buy','2027-01-03',1,100)
    ]}
  });
  const local=state('local'),remote=state('import');
  const plan={assetId:'import',exDate:'2026-12-31',date:'2027-01-02',expected:109,known:true};
  const link={txId:'div-import',assetId:'import',exDate:plan.exDate,expected:109,buyId:'rebuy-import',reinvest:100};
  remote.sm79.invest83={dividends:{plans:[plan],links:[link]}};
  const before=JSON.stringify([local,remote]);
  const planned=w.SalaryMateBackup.merge(local,remote,mode,'test');
  const merged=w.SM8Sync.mix(local,planned.incoming83,planned.next,mode);
  assert.equal(JSON.stringify([local,remote]),before);
  const {assets,transactions}=merged.stockPortfolio,{plans,links}=merged.sm79.invest83.dividends;
  assert.equal(assets.length,mode==='copy'?2:1);
  const id=assets.at(-1).id;
  assert.notEqual(id,'import');assert.equal(plans[0].assetId,id);assert.equal(links[0].assetId,id);
  const rows=transactions.filter(t=>t.assetId===id);
  assert.equal(rows.length,3);
  assert.equal(links[0].txId,rows.find(t=>t.type==='dividend').id);
  assert.equal(links[0].buyId,rows.find(t=>t.date==='2027-01-03').id);
  const api={state:()=>merged,view:5,year:()=>2027,month:()=>1,today12:()=>date};
  const r=w.SMDiv83.model(api);near(r.reinvest,100);near(r.received,mode==='copy'?220:110)
});
