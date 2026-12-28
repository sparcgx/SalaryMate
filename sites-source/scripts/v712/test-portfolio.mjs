/* node test-portfolio.mjs [path/to/SalaryMate.html]
   Exercise the shipped FIFO engines, including 5.0 validation. No DOM or packages required. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const read=f=>readFileSync(f,'utf8').replace(/\r\n?/g,'\n');
const html=read(process.argv[2]||new URL('../../releases/web/v7.12.0/SalaryMate.html',import.meta.url));
const view=JSON.parse(html.match(/<script type="application\/json" id="smx-ui-v5">([\s\S]*?)<\/script>/)[1]);
const shell=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
const engine=(s,key)=>{
 const end=s.indexOf('root.'+key+' = Object.freeze(');
 const start=s.lastIndexOf('(function (root) {',end);
 assert.ok(start>=0&&end>=0,'Cannot extract '+key);
 return s.slice(start,s.indexOf('})(globalThis);',end)+'})(globalThis);'.length);
};
const source=read(new URL('./portfolio.js',import.meta.url)).replace('Object.freeze({open,mount})','Object.freeze({open,mount,parse,plan,history,template})');
for(const classic of [false,true]){
 const ctx=createContext({});
 runInContext(engine(shell,'SalaryMatePortfolio'),ctx);
 if(classic)runInContext(engine(view,'SalaryMateStocks'),ctx);
 runInContext(source,ctx);
 const {parse,plan,history,template}=ctx.SMPortfolio12;
 const empty={assets:[],transactions:[],marketData:{autoRefresh:false}};
 const test=(s,p=empty)=>plan(p,parse(s));
 const standard='日期,代號,交易類型,股數,成交價\n';
 const first=standard+'2026-12-28,0050,買入,100,72';
 const single=test(first);
 assert.equal(single.issues.length,0);
 assert.equal(single.next.assets[0].symbol,'0050');
 assert.equal(single.next.assets[0].priceUpdateMode,'manual');
 assert.equal(single.next.marketData.autoRefresh,false);
 assert.equal(empty.assets.length+empty.transactions.length,0,'Preview mutated source');
 assert.equal(test(first,single.next).duplicates.length,1);
 assert.equal(test(first+'\n2026/12/28,0050,buy,100,72').added.length,1);
 assert.equal(test('資料日期,代號,買賣,股數,成交價\n20261228,0050,buy,1,72'.replace('資料日期','日期')).added.length,1);
 const bank='\ufeff'+template+[
 '115/12/26,09:30,0050,"一,二",期初,100,10,0,0,,TW,TWD,1,甲,"引號""與換行\n結束"',
 '20270101,10:00,0050,ETF,賣出,110,15,2,3,,TW,TWD,1,甲,',
 '20261231,1010,0050,ETF,買入,20,12,2,0,,TW,TWD,1,甲,',
 '2027/01/01,09:00,0050,ETF,買入,100,11,0,0,,TW,TWD,1,乙,',
 '2027-01-02,09:30,0050,ETF,股息,,,1,2,80,TW,TWD,1,甲,',
 '2028-01-02,09:30,0050,ETF,買入,10,14,0,0,,TW,TWD,1,甲,'
 ].join('\r\n');
 const r=test(bank);
 assert.equal(r.issues.length,0,JSON.stringify(r.issues));
 assert.equal(r.assetCount,2);
 assert.equal(r.added.length,6);
 const p=r.next,id=p.assets[0].id;
 assert.equal(p.assets[0].name,'一,二');
 assert.equal(p.transactions[0].note,'引號"與換行\n結束');
 const h=history(p,id,2027,true),only=history(p,id,2027,false);
 assert.equal(h.carry,120);
 assert.equal(h.basis,1242);
 assert.equal(h.qty,110);
 assert.equal(h.after.totalCostTwd,1221);
 assert.equal(h.after.yearRealizedTwd,524);
 assert.equal(h.after.yearStockDivTwd,77);
 assert.equal(h.unrealized,null);
 assert.equal(only.qty,10);
 assert.equal(only.after.totalCostTwd,121);
 assert.equal(only.after.holdings[0].lots[0].date,'2026-12-31');
 assert.equal(only.after.events.length,4);
 Object.assign(p.assets[0],{quotePrice:20,quoteDate:'2028-01-02'});
 assert.equal(history(p,id,2027,false).unrealized,null);
 p.assets[0].quoteDate='2027-01-02';
 assert.equal(history(p,id,2027,false).unrealized,79);
 assert.equal(test(first,p).issues.length,1,'ambiguous account');
 const earlier='交易日期,證券代號,交易別,成交股數,成交單價,帳戶\n2026/12/31,0050,現賣,11,18,甲';
 assert.match(test(earlier,p).issues[0].message,/既有交易/,'earlier sale invalidates later sale');
 assert.equal(test('date;symbol;action;qty;price;fx;fee\n20261229;AAPL;buy;2;100;32;1\n20270105;AAPL;sell;1;120;33;0').issues.length,0);
 const usd=test('date\tsymbol\taction\tqty\tprice\tfx\tfee\n20261229\tAAPL\tbuy\t2\t100\t32\t1\n20270105\tAAPL\tsell\t1\t120\t33\t0').next;
 assert.equal(history(usd,usd.assets[0].id,2027,true).after.yearRealizedTwd,744);
 const mapped=parse('成交日,證券代號,交易類型,下單股數,成交價格\n2026/12/28,2330,買入,"1,000",30');
 mapped.map.quantity=3;
 assert.equal(plan(empty,mapped).added[0].t.quantity,1000);
 mapped.map.quantity=4;
 assert.throws(()=>plan(empty,mapped),/一次/);
 assert.throws(()=>test('日期,交易日期,代號,交易類型,股數,成交價\n20261229,20261229,2330,buy,2,10'),/多欄/);
 assert.throws(()=>parse('日期,代號\n20261229,"2330'),/未關閉/);
 assert.throws(()=>parse('日期,代號\n'+'20261229,2330\n'.repeat(2001)),/2,000/);
 for(const row of ['2027-02-29,0050,buy,1,1','20261228,AAPL,buy,2,5','20261228,0050,buy,-1,12','20261228,0050,buy,0,2','20261228,0050,融券,1,3','20261228,0050,sell,100,72','20261228,=A1,buy,2,5','20261228,0050,buy,1,000,10']){
   assert.ok(test(standard+row).issues.length,row);
 }
 assert.equal(test(first.replace('成交價','成交價,備註')+',=SUM(1)').issues.length,1);
 assert.equal(test('日期,代號,類型,股息,稅\n20261228,0050,股息,10,20').issues.length,1);
 assert.equal(test('日期,代號,類型,股數,成交價,時間\n20261228,0050,buy,10,20,25:00').issues.length,1);
 const split={...p,transactions:[...p.transactions,{id:'split',type:'split',assetId:id,ratio:2,time:'12:00',date:'2027-02-12',tax:0,fee:0,fx:1}]};
 assert.equal(history(split,id,2027,false).qty,20);
 assert.equal(history(split,id,2027,false).after.totalCostTwd,121);
 console.log('Portfolio CSV, FIFO and yearly reports passed · '+(classic?'5.0':'6.0 / 7.0'));
}


/* Drive the dialog callbacks in a fresh, isolated ledger. This is not a layout test. */
{
 const ctx=createContext({});
 runInContext(engine(shell,'SalaryMatePortfolio'),ctx);
 runInContext(source,ctx);
 const nodes=new Map();
 function node(key){
   if(nodes.has(key))return nodes.get(key);
   const n={value:'',hidden:false,checked:false,disabled:false,setAttribute(k,v){this[k]=v},
     querySelector(sel){
       if(sel==='div')return node(key+'-body');
       if(sel==='.pf12 textarea')return node('paste');
       const k=sel.match(/\[data-pf="?(.*?)"?\]/)?.[1];
       if(k==='prev'||k==='next')return null;
       assert.ok(k,sel);return node(k)
     },
     set innerHTML(value){
       this.html=value;
       for(const [,id,opts] of value.matchAll(/<select data-pf="([^"]+)">([\s\S]*?)<\/select>/g)){
         node(id).value=opts.match(/<option value="([^"]*)" selected>/)?.[1]??'';
       }
       if(value.includes('data-pf="confirm"')){node('confirm').disabled=true;node('ack').checked=false}
     }
   };
   nodes.set(key,n);return n;
 }
 const state={stockPortfolio:{assets:[],transactions:[]}},api={
   state:()=>state,year:()=>2026,esc:t=>String(t??'').replaceAll('<','&lt;'),
   dialog(title,html){const d=node('dialog');d.innerHTML=html;return d},
   commit(fn){if(api.fail)return false;return fn(state)!==false},toast(msg){api.saved=msg}
 };
 const trigger=k=>node(k).onclick();
 const input=text=>{node('paste').value=text;node('paste').oninput();trigger('preview')};
 const ack=()=>{node('ack').checked=true;node('ack').onchange();assert.equal(node('confirm').disabled,false)};
 const csv='日期,代號,名稱,類型,股數,成交價\n2026-12-29,0050,<img>,買入,100,72';
 ctx.SMPortfolio12.open(api);
 trigger('csv');input(csv);
 assert.match(node('rows').html,/&lt;img>/);
 assert.ok(node('confirm').disabled);
 trigger('confirm');
 assert.equal(state.stockPortfolio.transactions.length,0);
 ack();state.stockPortfolio.marketData={autoRefresh:false};trigger('confirm');
 assert.match(node('error').textContent,/已變動/);
 assert.equal(state.stockPortfolio.transactions.length,0);
 api.fail=true;input(csv);ack();trigger('confirm');
 assert.match(node('error').textContent,/寫入失敗/);
 assert.equal(state.stockPortfolio.transactions.length,0);
 api.fail=false;input(csv);ack();trigger('confirm');
 assert.equal(state.stockPortfolio.transactions.length,1);
 assert.match(node('history').html,/7,200/);
 assert.match(api.saved,/已匯入 1 筆/);
 trigger('csv');input(csv);
 assert.match(node('results').html,/沒有可新增/);
 assert.ok(!node('results').html.includes('data-pf="confirm"'));
 input(csv+'\n2027-01-07,0050,ETF,賣出,120,80');
 assert.match(node('results').html,/整批暫停/);
 assert.ok(!node('results').html.includes('data-pf="confirm"'));
 console.log('Portfolio dialog callbacks passed · review, conflict, save failure, duplicate, over-sale');
}

