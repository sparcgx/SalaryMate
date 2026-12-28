// Run against the final one-file release. No duplicated FIFO/valuation algorithm.
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
const src=readFileSync(process.argv[2]||new URL('../../releases/web/v8.3.0/SalaryMate.html',import.meta.url),'utf8')
const shell=src.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1]
function slice(t,a,b){
 const i=t.indexOf(a),j=t.indexOf(b,i+a.length)
 assert.ok(i>=0&&j>i,'missing code: '+a+' / '+b)
 return t.slice(i,j)
}
const all=Object.fromEntries([...src.matchAll(/id="smx-ui-v([567])">(.*?)<\/script>/gs)].map(m=>[m[1],JSON.parse(m[2])]))
const ctx=vm.createContext({})
ctx.window=ctx
function install(t,name){
 const pos=t.indexOf('root.'+name+' = Object.freeze('),start=t.lastIndexOf('(function (root) {',pos),end='})(globalThis);'
 assert.ok(pos>=0&&start>=0,name)
 vm.runInContext(t.slice(start,t.indexOf(end,pos)+end.length),ctx)
}
install(shell,'SalaryMatePortfolio')
install(all[5],'SalaryMateStocks')
const module=readFileSync(new URL('./invest.js',import.meta.url),'utf8').replace(/\r\n?/g,'\n').trim()
assert(shell.includes(module),'released shell contains investment workspace')
vm.runInContext(module,ctx)
const today='2026-12-24'
const trade=(id,time,type,price,quantity=10,more={})=>({id,assetId:'a',date:today,time,type,price,quantity,fx:1,tax:0,fee:0,amount:0,note:'',...more})
const example=(txs=[],over={})=>({stockPortfolio:{assets:[{id:'a',symbol:'0050',name:'測試',market:'TW',currency:'TWD',account:'帳戶甲',quotePrice:130,quoteFx:1,quoteDate:today,...over}],transactions:txs},investmentRecords:[]})
const purchase=()=>trade('a','10:00','buy',100)
const value=s=>ctx.SMInvest83.book(s,2026,today)

for(const v of [6,7]) {
 const t=all[v]
 const payload='else if (form.id === \'stockTxModalForm\') {'
 const submit=vm.compileFunction(slice(t,payload,"} else if (form.id === 'passiveModalForm')").slice(payload.length),['form','FormData','state','num','calculatePortfolio','window','saveToStorage','closeModal','renderApp','showToast','ui'])
 const modal=slice(t,'function openStockTxModal(','function openPassiveModal(')
 function edit(state,id,data,ok=true){
   const item=state.stockPortfolio.transactions.find(t=>t.id===id)
   const values={...item,...data}
   let saved=false,notice=''
   submit({dataset:{editId:id}},class{get(k){return values[k]??null}},state,Number,()=>value(state),ctx,()=>saved=ok,()=>{},()=>{},m=>notice=m,{selectedYear:2026})
   return {saved,notice}
 }
 test(v+' · native editor separates time, fees and tax, labels broker and split',()=>{
   assert.match(modal,/name="time"/)
   assert.match(modal,/name="tax"|numIn\('tax'/)
   assert.match(modal,/esc\(a\.account/)
   assert.match(modal,/分割／合併/)
   assert.doesNotMatch(modal,/手續費＋證交稅/)
   assert.match(t,/activity83=.*SalaryMatePortfolio\.calculate/)
   assert.match(t,/ev.date>todayIso\(\)\?'待入帳'/)
 })
 test(v+' · editing a note preserves intraday FIFO, tax and metadata',()=>{
   const b=trade('b','12:00','buy',120,10,{tax:4,fee:6,brokerId:'old-field'})
   const state=example([purchase(),b,trade('c','13:00','sell',130)])
   assert.equal(edit(state,'b',{note:'備註'}).saved,true)
   assert.deepEqual({...state.stockPortfolio.transactions[1]},{...b,note:'備註'})
   const h=value(state).holdings[0]
   assert.equal(h.realizedTwd,300)
   assert.equal(h.costTwd,1210)
   assert.equal(h.investedTwd,2210)
   assert.equal(edit(state,'c',{time:'09:00'}).saved,false)
   assert.equal(edit(state,'b',{tax:-1}).saved,false)
   assert.equal(edit(state,'b',{time:'22:61'}).saved,false)
   assert.equal(edit(state,'b',{price:1},false).saved,false)
   assert.equal(state.stockPortfolio.transactions[1].price,120)
 })
 test(v+' · split edit preserves ratio and cost, verifies future sales too',()=>{
   const s=example([purchase(),trade('s','11:00','split',0,2,{ratio:2}),trade('c','12:00','sell',120,20,{date:'2027-01-01'})])
   assert.equal(edit(s,'s',{note:'分割'}).saved,true)
   assert.equal(s.stockPortfolio.transactions[1].ratio,2)
   assert.equal(value(s).holdings[0].quantity,20)
   assert.equal(value(s).holdings[0].costTwd,1000)
   assert.equal(edit(s,'s',{quantity:1}).saved,false)
   assert.equal(edit(s,'a',{quantity:9}).saved,false)
   assert.equal(edit(s,'s',{quantity:3}).saved,true)
   assert.equal(s.stockPortfolio.transactions[1].ratio,3)
   assert.equal(value(s).holdings[0].quantity,30)
 })
 test(v+' · sale of 0%, 50%, 100% uses the same cumulative denominator',()=>{
   const top=vm.compileFunction(slice(t,'const ranked = [...p.holdings].map','const topHolding')+'return ranked[0]',['p'])
   for(const qty of [0,50,100]){
     const s=example([trade('a','09:00','opening',100,100)],{quotePrice:120})
     if(qty)s.stockPortfolio.transactions.push(trade('b','11:00','sell',120,qty))
     const h=top(value(s))
     assert.equal(h.totalReturnTwd,2000)
     assert.equal(h.totalReturnPct,20)
   }
   assert.equal(top(value(example())).totalReturnPct,null)
 })
 test(v+' · filtered holdings, income and weights use identical scope',()=>{
   const scope=vm.compileFunction(slice(t,'const scope83=ui.','const activity83=ui.')+'return p',['ui','state','todayIso','window','calculatePortfolio'])
   const s=example([purchase(),trade('b','11:00','buy',130,1,{assetId:'b',fx:30})])
   s.stockPortfolio.assets.push({...s.stockPortfolio.assets[0],id:'b',currency:'USD',market:'US',quoteFx:30,favorite:true})
   s.investmentRecords.push({date:today,amount:100})
   function filter(market,fav=false){return scope({selectedYear:2026,portfolioSubTab:'holdings',stockMarketFilter:market,stockFilterFav:fav},s,()=>today,ctx,()=>value(s))}
   assert.equal(filter('ALL').totalMarketValueTwd,5200)
   assert.equal(filter('ALL').totalYearPassiveTwd,100)
   assert.equal(filter('TW').totalYearPassiveTwd,0)
   assert.equal(filter('TW').totalMarketValueTwd,1300)
   assert.equal(filter('ALL',true).totalMarketValueTwd,3900)
   assert.equal(filter('TW').holdings[0].marketValueTwd/filter('TW').totalMarketValueTwd,1)
 })
}


const classic=vm.compileFunction(slice(all[5],'    const investmentRows =','    const stocksUI =')+'return [investmentTotal(),stockPortfolioModel()]',['window','state','todayIso','ui','calculationCache'])
const classicBook=s=>classic(ctx,s,()=>today,{selectedYear:2026},{stockModels:new Map()})
test('5, 6, 7 · future trades and future cash excluded from valuation and receipts',()=>{
 const s=example([purchase(),trade('f','14:00','buy',150,20,{date:'2027-01-01'}),trade('d','14:01','dividend',0,0,{amount:30,tax:2,fee:1}),trade('d2','14:02','dividend',0,0,{date:'2026-12-25',amount:100})])
 s.investmentRecords.push({date:today,amount:42},{date:'2026-12-25',amount:1000})
 const [received,classic]=classicBook(s)
 const b=value(s)
 assert.equal(received,69)
 assert.equal(b.totalYearPassiveTwd,69)
 assert.equal(b.totalMarketValueTwd,1300)
 assert.equal(classic.value,1300)
 assert.equal(b.holdings[0].investedTwd,1000)
 assert.equal(b.events.length,2)
 assert.equal(ctx.SalaryMatePortfolio.calculate(s,2026).events.length,4)
 assert.equal(ctx.SalaryMateStocks.calculate(s.stockPortfolio,2026).events.length,4)
})
for(const [msg,fields,amount,estimated,stale] of [
 ['missing price',{quotePrice:null},1000,true,false],
 ['future price',{quoteDate:'2027-01-01'},1000,true,false],
 ['USD with missing FX',{quoteFx:null,currency:'USD',market:'US'},1000,true,false],
 ['7 calendar days',{quoteDate:'2026-12-17'},1300,false,false],
 ['8 calendar days',{quoteDate:'2026-12-16'},1300,false,true],
 ['old FX',{quoteFx:31,currency:'USD',market:'US',quoteFxDate:'2026-12-01'},40300,false,true]
]){
 test('5, 6, 7 · '+msg,()=>{
   const s=example([purchase()],fields),shared=value(s),[,c]=classicBook(s)
   assert.equal(c.value,amount)
   assert.equal(c.holdings[0].estimated83,estimated)
   assert.equal(c.holdings[0].stale83,stale)
   assert.equal(shared.totalMarketValueTwd,amount)
   assert.equal(shared.totalUnrealizedTwd,amount-1000)
   assert.equal(shared.holdings[0].estimated,estimated)
   assert.equal(shared.holdings[0].stale,stale)
 })
}

