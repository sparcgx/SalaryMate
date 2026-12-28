/* Shared per-symbol FIFO history and local broker CSV review. */
;(function(root){
 'use strict';
 const types={buy:'買入',sell:'賣出',opening:'期初',dividend:'股息',split:'分割／合併'};
 const fields={
  date:'日期|成交日期|交易日期|成交日|交易日|入帳日|date|tradedate',
  time:'時間|成交時間|交易時間|time|tradetime',
  symbol:'代號|證券代號|股票代號|商品代號|股號|股票代碼|symbol|ticker|code',
  name:'名稱|股票名稱|證券名稱|商品名稱|股名|name',
  type:'交易類型|類型|交易別|買賣別|買賣|交易種類|交易方式|方向|type|action|side',
  quantity:'股數|成交股數|數量|成交數量|quantity|shares|qty',
  price:'成交價|單價|價格|成交單價|成交價格|均價|平均成本|price|unitprice',
  fee:'手續費|費用|交易費|fee|commission',tax:'交易稅|證交稅|稅額|證券交易稅|稅|tax',
  amount:'股息總額|股利總額|股息金額|股息|股利|現金股利|amount|dividend',
  market:'市場|市場別|market',currency:'幣別|交易幣別|幣種|currency',
  fx:'匯率|換匯匯率|fx|exchangerate',account:'帳戶|帳號|賬戶|券商帳戶|券商|account',note:'備註|note|memo'
 };
 const names=Object.keys(fields), label=k=>fields[k].split('|')[0];
 const template=names.map(label).join(',')+'\r\n';
 const canonical=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[\s_-]/g,'');
 const marketNames={tw:'TW',台股:'TW',臺股:'TW',台灣:'TW',臺灣:'TW',twse:'TW',tpex:'TW',us:'US',美股:'US',美國:'US',nasdaq:'US',nyse:'US',other:'OTHER',其他:'OTHER'};
 const typeNames={buy:'buy',b:'buy',買進:'buy',買入:'buy',買:'buy',現買:'buy',現股買進:'buy',現股買入:'buy',sell:'sell',s:'sell',賣出:'sell',賣:'sell',現賣:'sell',現股賣出:'sell',opening:'opening',期初:'opening',期初持股:'opening',dividend:'dividend',股息:'dividend',股利:'dividend',現金股利:'dividend',配息:'dividend'};
 const currencyNames={台幣:'TWD',新台幣:'TWD',臺幣:'TWD',新臺幣:'TWD',ntd:'TWD',美元:'USD',美金:'USD',港幣:'HKD',日幣:'JPY',日圓:'JPY',歐元:'EUR'};
 const lookup=(map,key)=>Object.prototype.hasOwnProperty.call(map,key)?map[key]:'';
 const upper=s=>String(s??'').trim().toUpperCase(),account=a=>String(a.account||'主帳戶').trim()||'主帳戶';
 const fail=msg=>{throw new Error(msg)};
 function parse(text){
   if(text.length>2*1024*1024)fail('單次檔案上限 2 MB。');
   text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimStart();
   if(!text)fail('請選擇檔案或貼上含標題列的交易。');
   if(text.includes('\0'))fail('請使用 UTF-8 或 Big5 格式的 CSV。');
   const head=text.split('\n',1)[0].replace(/"(?:[^"]|"")*"/g,'');
   const sep=['\t',',',';'].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
   const rows=[];let row=[],s='',quote=false,closed=false,line=1,start=1;
   for(let i=0;i<=text.length;i++){
     const ch=text[i]??'\n';
     if(quote){
       if(ch==='"'){
         if(text[i+1]==='"'){s+='"';i++}else{quote=false;closed=true}
       }else{s+=ch;if(ch==='\n')line++}
     }else if(ch===sep||ch==='\n'){
       row.push(s.trim());s='';closed=false;
       if(row.length>80)fail('欄位超過 80 欄。');
       if(ch==='\n'){
         if(row.some(Boolean))rows.push({line:start,row});
         row=[];start=++line;
         if(rows.length>2001)fail('一次最多匯入 2,000 筆。');
       }
     }else if(ch==='"'&&!s.trim()&&!closed){quote=true;s=''}
     else if(ch==='"'||(closed&&ch.trim()))fail('第 '+line+' 列引號格式錯誤。');
     else s+=ch;
   }
   if(quote)fail('第 '+start+' 列引號未關閉。');
   if(rows.length<2)fail('請包含標題與至少一筆資料。');
   const headers=rows.shift().row, map={};
   if(headers.some(h=>h.length>100))fail('請確認標題列與分隔符號。');
   for(const k of names){
     const aliases=fields[k].split('|').map(canonical);
     const cols=headers.flatMap((h,i)=>aliases.includes(canonical(h))?[i]:[]);
     map[k]=cols.length>1?-2:cols[0]??-1;
   }
   return {headers,rows,map}
 }
 function dateOf(value){
   const m=value.match(/^(\d{3,4})[-/.](\d{1,2})[-/.](\d{1,2})$/)||value.match(/^(\d{3,4})(\d\d)(\d\d)$/);
   if(!m)fail('日期格式錯誤');
   const y=+m[1]+(m[1].length===3?1911:0),d=[y,m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');
   if(y<1900||y>2199||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)fail('日期不存在或超出範圍');
   return d
 }
 function number(value,key,def){
   if(!value&&def!==undefined)return def;
   if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,8})?$/.test(value))fail(label(key)+'請填非負數，最多 8 位小數');
   const n=Number(value.replace(/,/g,''));
   if(n>1e12)fail(label(key)+'超出上限');
   return n
 }
 const uid=()=>root.crypto?.randomUUID?.()||'pf-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 const portfolio=s=>s.stockPortfolio??{assets:[],transactions:[]};
 // 5.0 stores split ratios separately. Both views use the same FIFO order.
 function calculate(p,y){
   const transactions=p.transactions.map(t=>t.type==='split'?{...t,quantity:t.ratio||t.quantity}:t);
   return root.SalaryMatePortfolio.calculate({stockPortfolio:{assets:p.assets,transactions},investmentRecords:[]},y)
 }
 function signature(t){
   return JSON.stringify([t.assetId,t.date,t.time||'09:30',t.type,...(t.type==='dividend'?[+t.amount]:[+t.quantity,+t.price]),+t.fee||0,+t.tax||0,+t.fx||1])
 }
 function plan(p,input){
   const {headers,rows,map}=input;
   if(names.some(k=>map[k]===-2))fail('有多欄符合相同欄位，請展開欄位對照選擇。');
   const used=names.map(k=>map[k]).filter(i=>i>=0);
   if(new Set(used).size!==used.length)fail('同一來源欄位只能配對一次。');
   for(const k of ['date','symbol','type'])if(!(map[k]>=0))fail('請對照「'+label(k)+'」欄位。');
   const assets=[...p.assets],transactions=[...p.transactions],issues=[],duplicates=[],added=[];
   const seen=new Set(transactions.map(signature)),byId=new Map();
   for(const {line,row} of rows){
     try{
       if(row.length!==headers.length)fail('欄位數與標題不同，含千分位的數字請加雙引號');
       const v=Object.fromEntries(names.map(k=>[k,row[map[k]]||'']));
       const date=dateOf(v.date), clock=(v.time||'09:30').match(/^(\d{1,2}):?([0-5]\d)(?::?[0-5]\d)?$/);
       if(!clock||+clock[1]>23)fail('時間請用 09:30 格式');
       const time=clock[1].padStart(2,'0')+':'+clock[2];
       const type=lookup(typeNames,canonical(v.type)), symbol=upper(v.symbol);
       if(!type)fail('僅支援買入、賣出、期初或股息');
       if(!/^[A-Z0-9][A-Z0-9.-]{0,23}$/.test(symbol))fail('代號格式不正確');
       if([v.name,v.account,v.note].some(s=>/^[=+@-]|[\u0000-\u0008\u000b-\u001f]/.test(s)))fail('名稱、帳戶或備註含公式前綴或控制字元');
       if(v.name.length>100||v.account.length>60||v.note.length>500)fail('名稱、帳戶或備註過長');
       const explicit=lookup(marketNames,canonical(v.market));
       if(v.market&&!explicit)fail('市場請用 TW、US 或 OTHER');
       const matches=assets.filter(a=>upper(a.symbol)===symbol&&(!explicit||a.market===explicit)&&(!v.account||account(a)===v.account));
       if(matches.length>1)fail('有多筆同代號標的，請指定市場與帳戶');
       const existing=matches[0];
       const market=explicit||existing?.market||(/^\d/.test(symbol)?'TW':'US');
       const currency=lookup(currencyNames,canonical(v.currency))||upper(v.currency)||existing?.currency||(market==='TW'?'TWD':market==='US'?'USD':'');
       if(!['TWD','USD','HKD','JPY','EUR'].includes(currency)||existing&&existing.currency!==currency)fail('幣別不支援或與既有標的不同');
       const fx=number(v.fx,'fx',currency==='TWD'?1:undefined),fee=number(v.fee,'fee',0),tax=number(v.tax,'tax',0);
       if(fx<=0||currency==='TWD'&&fx!==1)fail('外幣需填正匯率，台幣為 1');
       const dividend=type==='dividend',quantity=dividend?0:number(v.quantity,'quantity'),price=dividend?0:number(v.price,'price'),amount=dividend?number(v.amount,'amount'):0;
       if(!dividend&&(!quantity||!price&&type!=='opening'))fail('請確認股數與成交價');
       if(dividend&&(!amount||amount<fee+tax))fail('股息總額必須大於零且不低於費稅');
       if(type==='opening'&&(fee||tax))fail('期初請填含費平均成本，費稅填零');
       if((quantity*price+amount+fee+tax)*fx>Number.MAX_SAFE_INTEGER)fail('折合金額超過安全範圍');
       const asset=existing||{id:uid(),symbol,name:v.name||symbol,account:v.account||'主帳戶',market,currency,category:market==='TW'&&/^00/.test(symbol)?'etf':'stock',quotePrice:null,quoteDate:'',quoteFx:fx,quoteMode:'manual',priceUpdateMode:'manual',favorite:false};
       const t={id:uid(),assetId:asset.id,date,time,type,quantity,price,amount,fee,tax,fx,note:v.note};
       const key=signature(t);
       if(seen.has(key)){duplicates.push({line,asset,t});continue}
       seen.add(key);if(!existing)assets.push(asset);
       transactions.push(t);added.push({line,asset,t});byId.set(t.id,line);
     }catch(e){issues.push({line,message:e.message})}
   }
   const next={...p,assets,transactions};
   const ids=new Set(assets.map(a=>a.id));
   if(transactions.some(t=>!ids.has(t.assetId)))issues.push({message:'既有交易缺少對應標的，請先修復。'});
   for(const e of calculate(next,0).events){
     if(e.invalidSale||e.type==='split'&&!(e.balance>0)){
       const line=byId.get(e.id);
       issues.push({line,message:(line?'':'既有交易 ')+e.date+' '+e.asset.symbol+' · '+account(e.asset)+(e.invalidSale?' 賣出超過當時持股，當時可賣 '+fmt(e.balance,8)+' 股':' 無持股可分割')});
     }
   }
   if(!issues.length&&root.SalaryMateStocks?.validate)try{root.SalaryMateStocks.validate(next)}catch(e){issues.push({message:e.message})}
   return {next,issues,duplicates,added,assetCount:assets.length-p.assets.length}
 }

 const fmt=(n,digits=2)=>Number(n).toLocaleString('zh-TW',{maximumFractionDigits:digits});
 const group=a=>JSON.stringify([a.market,upper(a.symbol),a.currency]);
 function history(p,assetId,year,allAccounts){
   const anchor=p.assets.find(a=>a.id===assetId);
   if(!anchor)return null;
   const assets=p.assets.filter(a=>allAccounts?group(a)===group(anchor):a.id===assetId);
   const end=year+'-12-31',start=year+'-01-01',ids=new Set(assets.map(a=>a.id));
   const transactions=p.transactions.filter(t=>ids.has(t.assetId)&&t.date<=end);
   const before=calculate({assets,transactions:transactions.filter(t=>t.date<start)},year);
   const after=calculate({assets,transactions},year);
   const sum=(hs,key)=>hs.reduce((n,h)=>n+h[key],0);
   const quoted=after.holdings.filter(h=>h.quantity>0);
   const priced=quoted.every(h=>h.asset.quotePrice>0&&h.asset.quoteDate&&h.asset.quoteDate<=end&&(h.asset.currency==='TWD'||(h.asset.quoteFx>0&&(!h.asset.quoteFxDate||h.asset.quoteFxDate<=end))));
   return {after,qty:sum(after.holdings,'quantity'),carry:sum(before.holdings,'quantity'),basis:before.totalCostTwd,
     unrealized:priced?after.totalUnrealizedTwd:null,quotes:priced?[...new Set(quoted.map(h=>h.asset.quoteDate))].sort():[],start,end};
 }
 const css=`<style>
 dialog.n79 .pf12{font-size:.93rem;line-height:1.55;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;color:var(--n-ink)}
 dialog.n79 .pf12 *{min-width:0;max-width:100%}
 dialog.n79 .pf12 [hidden]{display:none!important}
 dialog.n79 .pf12 :is(button,textarea,select,.pf-file){padding:8px 12px;background:var(--n-card);color:var(--n-ink);border:1px solid var(--n-line);border-radius:10px;font:inherit;line-height:1.4;min-height:41px;margin:0;box-shadow:none;transform:none;white-space:normal;cursor:pointer}
 dialog.n79 .pf12 :is(textarea,select){display:block;width:100%;padding:8px;font-size:1rem;appearance:auto}
 dialog.n79 .pf12 textarea{height:106px;resize:vertical;cursor:text;background:var(--n-bg);white-space:pre;overflow:auto}
 dialog.n79 .pf12 :is(button,.pf-file):hover{border-color:var(--n-accent)}
 dialog.n79 .pf12 :is(button[aria-pressed=true],.n79-go){background:var(--n-accent);color:var(--n-on);font-weight:700}
 dialog.n79 .pf12 :is(label,small,p){font-size:.86rem;line-height:1.6;color:var(--n-muted);font-weight:500;margin:0;display:block}
 dialog.n79 .pf12 :is(summary,h4){color:var(--n-ink);font-size:.96rem;margin:0;font-weight:700}
 dialog.n79 .pf12 summary{cursor:pointer;padding:6px 0}
 dialog.n79 .pf12 :is(section,.pf-stack){display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
 dialog.n79 .pf12 .pf-grid{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}
 dialog.n79 .pf12 .pf-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
 dialog.n79 .pf12 .pf-nav{margin-bottom:14px;display:flex;gap:6px}
 dialog.n79 .pf12 .pf-nav button{flex:1}
 dialog.n79 .pf12 .pf-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;border-radius:14px;border:1px solid var(--n-line);overflow:hidden;background:var(--n-line)}
 dialog.n79 .pf12 .pf-metrics>div{padding:12px;background:linear-gradient(130deg,var(--n-card),color-mix(in srgb,var(--sv-b,#67afec) 9%,var(--n-card)))}
 dialog.n79 .pf12 .pf-metrics>div:nth-child(even){background:linear-gradient(130deg,var(--n-card),color-mix(in srgb,var(--sv-d,#78d9ce) 9%,var(--n-card)))}
 dialog.n79 .pf12 .pf-metrics strong{display:block;color:var(--n-ink);font-weight:720;font-size:1.18rem}
 dialog.n79 .pf12 .pf-list{display:grid;gap:0;margin-top:6px}
 dialog.n79 .pf12 .pf-entry{display:flex;justify-content:space-between;gap:8px 14px;border-top:1px solid var(--n-line);padding:10px 0;align-items:center;flex-wrap:wrap}
 dialog.n79 .pf12 .pf-entry>div{flex:1 1 185px}
 dialog.n79 .pf12 .pf-entry>span{text-align:end;flex:auto}
 dialog.n79 .pf12 :is(.pf-notice,[role=alert]:not(:empty)){background:var(--n-bg);border-radius:10px;padding:12px 14px;border-inline-start:4px solid var(--n-accent)}
 dialog.n79 .pf12 [role=alert]:not(:empty){border-color:#d97734}
 dialog.n79 .pf12 .pf-ack{display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--n-ink)}
 dialog.n79 .pf12 .pf-ack input{width:20px;height:20px;flex:none;appearance:auto;margin:0}
 @media(max-width:570px){dialog.n79 .pf12 .pf-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}dialog.n79 .pf12 .pf-metrics>div{padding:9px}dialog.n79 .pf12 .pf-metrics strong{font-size:1.07rem}dialog.n79 .pf12 .pf-entry>span{text-align:start}}
 </style>`;
 const action=(k,text,attrs='')=>' <button type="button" data-pf="'+k+'" '+attrs+'>'+text+'</button>';
 const metrics=pairs=>'<div class="pf-metrics">'+pairs.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div>';
 function pages(el,items,draw){
   let page=0;const size=15;
   function render(){
     const from=page*size,to=Math.min(from+size,items.length);
     el.innerHTML=(items.length>size?' <div class="pf-row">'+action('prev','上一頁',page?'':'disabled')+'<small>'+(from+1)+' – '+to+' / '+items.length+'</small>'+action('next','下一頁',to===items.length?'disabled':'')+'</div>':'')+'<div class="pf-list">'+(items.length?items.slice(from,to).map(draw).join(''):'<p>此範圍沒有紀錄。</p>')+'</div>';
     const prev=el.querySelector('[data-pf=prev]'),next=el.querySelector('[data-pf=next]');
     if(prev)prev.onclick=()=>{page--;render()};
     if(next)next.onclick=()=>{page++;render()};
   }
   render()
 }
 function open(api,assetId){
   const e=api.esc;
   const d=api.dialog('個股明細與券商匯入',css+`<div class="pf12"><div class="pf-nav">${action('detail','個股明細') + action('csv','券商 CSV')}</div><section data-pf="history"></section><section data-pf="import" hidden>
   <p>僅在本機解析。支援買入、賣出、期初及現金股息。每檔最多 2 MB、2,000 筆，可用 UTF-8 或 Big5。</p>
   <div class="pf-row">${action('file','選擇檔案')}<input data-pf="upload" type="file" accept=".csv,.tsv,.txt,text/csv" hidden>${action('template','下載 CSV 範本')}</div>
   <label>貼上交易（含標題列）<textarea spellcheck="false" aria-label="券商交易 CSV" placeholder="日期,代號,交易類型,股數,成交價&#10;2026-12-28,0050,買入,100,72"></textarea></label>
   <details><summary>欄位與入帳規則</summary><p>用逗號、分號或 Tab 分欄。日期可填 2026-12-28 或 115/12/28。時間精確到分鐘，未填採 09:30，同一分鐘按原有紀錄再按檔案順序入帳。股數請用股，期初填含費均價，股息填稅前總額，費稅填原幣正數，空白為零。</p>
   <p>同代號會沿用唯一相符的帳戶。新增標的預設主帳戶，數字開頭推定台股，字母開頭推定美股。其他市場請填 OTHER 和幣別。外幣每筆需填換算台幣的匯率。新增標的採手動報價。</p>
   <p>同標的與帳戶，若日期、分鐘、類型、股數與價格（或股息）、費稅和匯率相同，視為疑似重複並跳過。相同的分筆成交請另行核對。</p></details>
   <details data-pf="mapping" hidden><summary>欄位對照</summary><div class="pf-grid"></div></details>
   ${action('preview','對照欄位並預覽','class="n79-go"')}<div data-pf="error" role="alert" hidden></div><div class="pf-stack" data-pf="results"></div></section></div>`);
   const find=k=>d.querySelector('.pf12 [data-pf="'+k+'"]'), historyBox=find('history'),result=find('results'),edit=d.querySelector('.pf12 textarea');
   let year=Number(api.year()),all=!assetId,scope='year',pending=null,revision=0;
   const setMode=csv=>{
     find('detail').setAttribute('aria-pressed',String(!csv));find('csv').setAttribute('aria-pressed',String(csv));
     historyBox.hidden=csv;find('import').hidden=!csv;d.scrollTop=0;
   };
   const select=(key,title,opts,active)=>`<label>${title}<select data-pf="${key}">${opts.map(([value,text])=>`<option value="${e(value)}" ${value===active?'selected':''}>${e(text)}</option>`).join('')}</select></label>`;
   function drawHistory(){
     const p=portfolio(api.state()),assets=p.assets;
     let anchor=assets.find(a=>a.id===assetId)||assets[0];
     if(!anchor){
       historyBox.innerHTML='<div class="pf-notice"><h4>尚未建立持股</h4><p>可從券商交易開始，預覽後再決定是否匯入。</p></div>'+action('first','匯入第一份交易','class="n79-go"');
       find('first').onclick=()=>setMode(true);return
     }
     assetId=anchor.id;
     const groups=new Map();
     for(const a of assets)if(!groups.has(group(a)))groups.set(group(a),a);
     const same=assets.filter(a=>group(a)===group(anchor));
     const years=[...new Set([year,+api.year(),...p.transactions.map(t=>Number(t.date.slice(0,4)))])].sort((a,b)=>b-a);
     const {after,qty,carry,basis,unrealized,quotes,start,end}=history(p,assetId,year,all);
     const money=n=>'$'+fmt(n),qtyOf=q=>fmt(q,8)+' 股';
     const bad=after.events.some(t=>t.invalidSale||t.type==='split'&&!t.balance);
     const visible=after.events.filter(t=>scope==='all'||t.date>=start);
     const lots=after.holdings.flatMap(h=>h.lots.map(l=>({...l,asset:h.asset}))).sort((a,b)=>a.date.localeCompare(b.date));
     historyBox.innerHTML=`<div class="pf-grid">
       ${select('symbol','標的',[...groups.values()].map(a=>[a.id,a.symbol+' '+a.name+' · '+a.market+' '+a.currency]),groups.get(group(anchor)).id)}
       ${select('account','帳戶',[['','全部帳戶'],...same.map(a=>[a.id,account(a)])],all?'':assetId)}
       ${select('year','統計年度',years.map(y=>[y,y+' 年']),year)}</div>
       ${bad?'<div role="alert">有賣超或分割異常，請先更正交易。以下統計僅供核對。</div>':''}
       ${metrics([['年初持股',qtyOf(carry)],['期末持股',qtyOf(qty)],['期末成本',money(after.totalCostTwd)],['本年已實現',money(after.yearRealizedTwd)],['本年淨股息',money(after.yearStockDivTwd)],['未實現損益',unrealized==null?'待報價':money(unrealized)]])}
       <p>年初成本 ${money(basis)}，統計至 ${end}，損益與成本以新台幣計。各帳戶採先進先出，分開計算。${unrealized==null?'缺少年度截止日前的可用報價。':quotes.length?'未實現依已存報價估算，報價日 '+e(quotes.join('、'))+'。':''}</p>
       <details><summary>期末持股批次 · ${lots.length} 筆</summary><div data-pf="lots"></div></details>
       <div class="pf-row"><h4>交易明細 · ${visible.length} 筆</h4>${action('yearOnly','本年','aria-pressed="'+(scope==='year')+'"')+action('allYears','含歷年','aria-pressed="'+(scope==='all')+'"')}</div>
       <div data-pf="events"></div>`;
     pages(find('lots'),lots,l=>`<div class="pf-entry"><div><b>${e(l.date)} · ${e(account(l.asset))}</b><small>${qtyOf(l.qty)} · 原幣成本 ${e(l.asset.currency)} ${fmt(l.costNative,6)}</small></div><span>成本 ${money(l.costTwd)}</span></div>`);
     pages(find('events'),visible,t=>`<div class="pf-entry"><div><b>${e(t.date)} ${e(t.time)} · ${e(types[t.type])} ${t.type==='dividend'?fmt(t.amount):t.type==='split'?fmt(t.quantity,8)+' 倍':qtyOf(t.quantity)+' × '+fmt(t.price,8)}</b>
       <small>${e(account(t.asset))} · ${e(t.asset.currency)} · 費稅 ${fmt((+t.fee||0)+(+t.tax||0),6)} · 匯率 ${fmt(t.fx,8)}</small>${t.note?'<small>'+e(t.note)+'</small>':''}</div>
       <span>${t.invalidSale?'賣超，未計入':t.type==='sell'?'已實現 '+money(t.realized):t.type==='dividend'?'淨股息 '+money(t.divTwd):''}<small>帳戶餘額 ${qtyOf(t.balance)}</small></span></div>`);
     find('symbol').onchange=ev=>{assetId=ev.target.value;all=true;drawHistory()};
     find('account').onchange=ev=>{all=!ev.target.value;assetId=ev.target.value||assetId;drawHistory()};
     find('year').onchange=ev=>{year=+ev.target.value;drawHistory()};
     find('yearOnly').onclick=()=>{scope='year';drawHistory()};
     find('allYears').onclick=()=>{scope='all';drawHistory()};
   }

   function reset(clear){
     result.innerHTML='';find('error').hidden=true;
     if(clear){revision++;pending=null;find('mapping').hidden=true;find('mapping').querySelector('div').innerHTML=''}
   }
   function error(msg){find('error').hidden=false;find('error').textContent=msg}
   find('csv').onclick=()=>setMode(true);
   find('detail').onclick=()=>{setMode(false);drawHistory()};
   edit.oninput=()=>reset(true);
   find('template').onclick=()=>{
     const url=URL.createObjectURL(new Blob(['\uFEFF',template],{type:'text/csv;charset=utf-8'}));
     const a=document.createElement('a');a.href=url;a.download='SalaryMate-trades.csv';d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000)
   };
   find('file').onclick=()=>find('upload').click();
   find('upload').onchange=async ev=>{
     const file=ev.target.files[0];if(!file)return;
     reset(true);edit.value='';const token=revision;ev.target.value='';
     try{
       if(file.size>2097152)fail('單次檔案上限 2 MB。');
       const buf=await file.arrayBuffer();
       if(token!==revision||!d.isConnected)return;
       let text;
       try{text=new TextDecoder('utf-8',{fatal:true}).decode(buf)}
       catch{text=new TextDecoder('big5',{fatal:true}).decode(buf)}
       edit.value=text;find('preview').click()
     }catch(err){if(token===revision)error(err instanceof TypeError?'請改存為 UTF-8 CSV。':err.message)}
   };
   find('preview').onclick=()=>{
     reset(false);
     try{
       const mapping=find('mapping');
       if(!pending||pending.text!==edit.value){
         pending={...parse(edit.value),text:edit.value};mapping.hidden=false;
         const choices=[[-1,'未配對'],...pending.headers.map((h,i)=>[i,(i+1)+' · '+h])];
         mapping.querySelector('div').innerHTML=names.map(k=>select('map-'+k,label(k),pending.map[k]===-2?[[-2,'請選擇來源'],...choices]:choices,pending.map[k])).join('');
         mapping.onchange=()=>reset(false);
       }
       for(const k of names)pending.map[k]=+find('map-'+k).value;
       const p=portfolio(api.state()),stamp=JSON.stringify(p),source=edit.value,originalMap=JSON.stringify(pending.map);
       const {issues,duplicates,added,next,assetCount}=plan(p,pending);
       const ready=added.length>0&&!issues.length;
       result.innerHTML=metrics([['待匯入',added.length+' 筆'],['疑似重複',duplicates.length+' 筆'],['異常',issues.length+' 筆']])+`
         <div class="pf-notice" role="status">${issues.length?'整批暫停。請修正下列異常再預覽。':!ready?'沒有可新增的紀錄。':'將新增 '+assetCount+' 個標的。請核對股數、帳戶、幣別與費稅。'}${duplicates.length?' 疑似重複的交易會跳過。':''}</div>
         <div data-pf="rows"></div>
         ${ready?'<label class="pf-ack"><input type="checkbox" data-pf="ack">我已核對資料與跳過項目，同意寫入本機帳本</label>'+action('confirm','確認匯入 '+added.length+' 筆','class="n79-go" disabled'):''}`;
       const skipped=new Set(duplicates);
       pages(find('rows'),[...issues,...duplicates,...added],item=>{
         const {line,message,asset:a,t}=item;
         return message?'<div class="pf-entry"><b>'+(line?'第 '+line+' 列 · ':'')+e(message)+'</b></div>':`<div class="pf-entry"><div><b>第 ${line} 列 · ${skipped.has(item)?'跳過':'新增'} · ${e(a.symbol)} ${e(a.name)}</b><small>${e(a.market)} · ${e(account(a))} · ${t.date} ${t.time}</small><small>${e(t.note)}</small></div>
         <span>${types[t.type]} · ${e(a.currency)} ${t.type==='dividend'?fmt(t.amount,8):fmt(t.quantity,8)+' 股 × '+fmt(t.price,8)}<small>手續費 ${fmt(t.fee,8)} · 稅 ${fmt(t.tax,8)} · 匯率 ${fmt(t.fx,8)}</small></span></div>`
       });
       if(ready){
         const ack=find('ack'),save=find('confirm');
         ack.onchange=()=>{save.disabled=!ack.checked};
         save.onclick=()=>{
           if(!ack.checked||save.disabled)return;
           save.disabled=true;
           if(edit.value!==source||originalMap!==JSON.stringify(Object.fromEntries(names.map(k=>[k,+find('map-'+k).value])))||JSON.stringify(portfolio(api.state()))!==stamp){
             reset(true);error('交易或帳本已變動，請重新預覽。');return
           }
           if(!api.commit(s=>{if(JSON.stringify(portfolio(s))!==stamp)return false;s.stockPortfolio=next})){
             reset(true);error('寫入失敗，請確認帳本與儲存空間後再預覽。');return
           }
           assetId=added[0].asset.id;year=Math.max(...added.map(r=>+r.t.date.slice(0,4)));all=false;scope='all';
           edit.value='';reset(true);setMode(false);drawHistory();
           api.toast('已匯入 '+added.length+' 筆，跳過 '+duplicates.length+' 筆')
         };
       }
       result.scrollIntoView?.({block:'nearest'})
     }catch(err){if(pending)find('mapping').open=true;error(err.message)}
   };
   setMode(false);drawHistory();return d
 }
 // v5 stock names already open the native editor. Do not replace its controls.
 function mount(main,api){
   main.querySelectorAll('[data-inline-price-asset]').forEach(input=>{
     const el=input.closest('tr')?.querySelector('td:first-child .asset-line strong,td:first-child>div>strong');
     if(!el||el.closest('a,button,[role=button]'))return;
     el.setAttribute('role','button');el.tabIndex=0;el.title='查看個股明細';
     el.setAttribute('aria-label',el.textContent+' 個股明細');
     el.style.cssText+=';cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px';
     el.onclick=ev=>{ev.stopPropagation();open(api,input.dataset.inlinePriceAsset)};
     el.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();el.click()}}
   })
 }
 root.SMPortfolio12=Object.freeze({open,mount});
})(globalThis);

