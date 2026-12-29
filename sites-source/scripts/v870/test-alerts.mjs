// Exercise the same quote cache, FIFO, income and plan adapters as the offline build.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto as crypto} from 'node:crypto';
const read=file=>readFileSync(file,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v8.7.0/SalaryMate.html',import.meta.url));
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const src=file=>read(new URL('./'+file+'.js',import.meta.url)).trim();
const alerts=src('alerts');
if(html.includes('v8.7.0'))assert(shell.includes(alerts));
function part(anchor,scope='window'){
 const i=shell.indexOf(anchor),end='})('+scope+');',start=Math.max(shell.lastIndexOf('(function (root) {',i),shell.lastIndexOf('(function(root){',i)),j=shell.indexOf(end,i);
 assert(start>=0&&i>start&&j>i,'Missing module '+anchor);
 return shell.slice(start,j+end.length)
}
const code=[part('root.SalaryMatePortfolio = Object.freeze','globalThis'),part('root.SalaryMateMarket = Object.freeze'),
 part('root.SMInvest83=Object.freeze'),part('root.SMDiv83=Object.freeze'),alerts].join('\n;');
const yesterday='2026-12-31',today='2027-01-01';
const buy=(id,number,amt=10)=>({assetId:id,id:number,date:yesterday,type:'buy',time:'10:30',quantity:amt,price:50,fx:1,fee:1,tax:0});
const rule=(kind,value,assetId='a')=>({assetId,kind,value});
function fixture(view=7){
 const w={crypto,localStorage:{getItem:()=>null},SMAllocation87:{summary:()=>({due:[],deviations:[]})}};
 w.window=w;
 runInNewContext(code,w);
 const p={assets:['a','b','c'].map(id=>({id,name:'測試 '+id,account:'券商'+id,symbol:id==='c'?'0050':'2330',currency:'TWD',market:'TW',
  quotePrice:100,quoteChangePercent:3,quoteDate:yesterday,quoteFx:1})),transactions:[buy('a','b1'),buy('b','b2'),buy('c','b3',20)]};
 const s={sm79:{legacy:'untouched'},stockPortfolio:p};
 const api={state:()=>s,today12:()=>today,year:()=>2026,view,commit(fn){return fn(s)!==false}};
 const a=w.SMAlerts87,summary=()=>a.summary(api),save=(op,input)=>a.save(api,a.token(s),op,input);
 const rows=kind=>summary().items.filter(x=>x.kind===kind);
 return {s,p,a,w,api,summary,save,rows}
}
for(const view of [5,6,7])test(view+' · watch rules and issuer weights across two brokerage accounts',()=>{
 const {p,s,summary,save,rows}=fixture(view),initial=JSON.stringify(s);
 assert.equal(summary().weights[0].pct,50);assert.equal(summary().weights.length,2);
 assert.equal(rows('weight').length,2);assert.equal(JSON.stringify(s),initial);
 save('settings',{concentration:50,deviation:5,stale:7});
 assert.equal(rows('weight').length,0);
 save('add',rule('above',100));save('add',rule('below',95));save('add',rule('up',3));save('add',rule('down',2.5));
 assert.equal(rows('price').length,2);
 p.assets[0].quotePrice=95;p.assets[0].quoteChangePercent=-2.5;
 assert.equal(rows('price').length,2);assert.match(rows('price')[0].title,/95 TWD/);
 p.assets[0].quoteChangePercent=-2.499;p.assets[0].quotePrice=95.1;
 assert.equal(rows('price').length,0);
 assert.equal(s.sm79.legacy,'untouched');assert.equal(p.transactions.length,3);
 assert.equal(summary().count,summary().items.length)
});
test('Management, duplicate and stale edits, rejected save and legacy metadata',()=>{
 const {s,a,api,save,rows}=fixture();
 const before=a.token(s);
 save('add',rule('above',90));
 const id=s.sm79.invest87.alerts[0].id;
 assert.equal(rows('price').length,1);
 assert.throws(()=>a.save(api,before,'remove',{id}),/變更/);
 assert.throws(()=>save('add',rule('above',90)),/已存在/);
 save('toggle',{id});assert(!rows('price').length);
 save('edit',{...rule('below',100),id});assert(!rows('price').length);
 save('toggle',{id});assert.equal(rows('price').length,1);
 assert.throws(()=>a.save({...api,commit:()=>false},a.token(s),'remove',{id}),/未能儲存/);
 assert.equal(rows('price').length,1);
 save('remove',{id});assert.equal(rows('price').length,0);
 const full=JSON.stringify(s);
 for(const r of [rule('down',101),rule('up',-1),rule('below',0),rule('above',Infinity),rule('constructor',10),rule('above',5,'unknown')])
   assert.throws(()=>save('add',r));
 for(const st of [-1,1.5,366,''])assert.throws(()=>save('settings',{concentration:20,deviation:4,stale:st}));
 assert.equal(JSON.stringify(s),full)
});
test('Stale or missing prices withhold watch alerts, including watched assets without positions',()=>{
 const {p,save,rows,summary}=fixture();
 p.transactions.shift();save('add',rule('above',90));
 assert.equal(rows('price').length,1);
 save('settings',{concentration:100,deviation:8,stale:0});
 assert(!rows('price').length);assert.equal(rows('quote').length,3);
 for(const a of p.assets)a.quoteDate=today;
 assert.equal(rows('price').length,1);assert(!rows('quote').length);
 p.assets[0].quoteDate='2027-01-02';p.assets[1].quoteDate='2026-02-29';
 assert(!rows('price').length);assert.equal(rows('quote').length,2);assert.equal(summary().weights.length,0);
 p.assets.shift();assert.match(rows('price')[0].title,/不存在/)
});
test('Currency freshness is independent of share price, invalid FX prevents concentration estimates',()=>{
 const {p,rows,summary}=fixture();
 const a=p.assets[2];
 Object.assign(a,{market:'US',currency:'USD',quoteFx:32,quoteFxDate:'2026-12-25'});
 assert.equal(rows('quote').length,0);
 a.quoteFxDate='2026-12-24';assert.match(rows('quote')[0].detail,/匯率已過 8 天/);
 assert(summary().stale);assert(summary().weights.length);
 a.quoteFx=0;assert(summary().estimated);assert(!summary().weights.length);
 a.quoteFx=32;delete a.quoteFxDate;assert.match(rows('quote')[0].detail,/日期不明/)
});
test('Over-sale and invalid records are sorted by urgency. No cross-account FIFO netting',()=>{
 const {p,summary,rows}=fixture();
 p.transactions.push({...buy('b','bad1',11),type:'sell',date:'2027-01-03'});
 assert.equal(rows('transaction')[0].level,'review');assert(summary().weights.length);
 p.transactions.push({...buy('a','bad2',11),type:'sell',date:today});
 assert.equal(summary().items[0].level,'critical');assert.equal(rows('transaction').length,2);
 assert(!summary().weights.length);
 p.transactions.push(buy('a','b1'),buy('missing','bad3'),{...buy('b','bad4'),date:'2026-02-29'});
 assert.equal(rows('transaction').length,5);assert.equal(summary().counts.critical,4)
});
test('Cross-year dividend reminders, pre-entries and reconciliation',()=>{
 const {p,s,rows}=fixture();
 s.sm79.invest83={dividends:{plans:[
   {assetId:'a',expected:40,exDate:'2026-12-23',date:yesterday,known:true},
   {assetId:'b',expected:40,exDate:'2026-12-23',date:today,known:true},
   {assetId:'c',expected:40,exDate:'2026-12-23',date:'2027-01-07',known:true}
 ]}};
 assert.equal(rows('dividend').filter(x=>x.level==='review').length,2);
 assert.equal(rows('dividend').filter(x=>x.level==='notice').length,1);
 p.transactions.push({...buy('a','paid',0),type:'dividend',amount:41,date:yesterday});
 assert(rows('dividend').some(x=>x.title.includes('待核對')));
 s.sm79.invest83.dividends.links=[{exDate:'2026-12-23',assetId:'a',txId:'paid',expected:40}];
 const posts=rows('dividend');assert(posts.some(x=>x.title.includes('已記股息')));assert.equal(posts.length,3)
});
test('Recurring plans, seven-day horizon and deviation threshold',()=>{
 const {w,save,rows}=fixture();
 w.SMAllocation87.summary=()=>({due:[yesterday,today,'2027-01-08','2027-01-09'].map(date=>({date,label:'月計畫',amount:50})),
   deviations:[{label:'目標 A',actual:50,target:45},{label:'目標 B',actual:50,target:54.99}]});
 assert.equal(rows('plan').length,3);assert.equal(rows('plan').filter(x=>x.level==='notice').length,1);
 assert.equal(rows('allocation').length,1);
 save('settings',{concentration:40,deviation:4,stale:7});assert.equal(rows('allocation').length,2)
});
test('Empty old backup does not create a rule. Privacy mode prevents opening',()=>{
 const {s,w,api,a,summary}=fixture();delete s.sm79;delete s.stockPortfolio;
 assert.equal(summary().count,0);assert(!s.sm79);
 w.document={documentElement:{hasAttribute:n=>n==='data-private12'}};
 assert.match(a.open({...api,toast:t=>t}),/顯示金額/)
});

test('Integrated allocation and plan modules clear matched reminders across the year boundary',()=>{
 const {w,s,p,rows}=fixture();
 runInNewContext(src('allocation'),w);
 s.sm79.invest87={
   targets:{account:{budget:0,ratios:[{key:'券商a',percent:40},{key:'券商b',percent:30},{key:'券商c',percent:30}]}},
   plans:[{id:'auto',name:'試驗',start:'2027-01',day:1,items:[{assetId:'a',amount:500}],links:[]}]
 };
 assert.equal(rows('allocation').length,3);
 assert.equal(rows('plan').length,1);
 p.transactions.push({...buy('a','today-buy'),date:today});
 s.sm79.invest87.plans[0].links=[{month:'2027-01',assetId:'a',txId:'today-buy'}];
 assert.equal(rows('plan').length,0)
});
