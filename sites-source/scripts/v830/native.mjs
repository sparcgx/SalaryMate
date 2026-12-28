// Build-time changes only. All replacements must still match the shipped view.
function once(s,a,b){
 const p=s.split(a);
 if(p.length!==2) throw Error('Unexpected native investment anchor: '+(p.length-1)+' × '+a.slice(0,95));
 return p.join(b)
}
function segment(s,a,b,transform){
 const p=s.indexOf(a),q=s.indexOf(b,p+1);
 if(p<0||q<0)throw Error('Missing investment section '+a+' → '+b);
 return s.slice(0,p)+transform(s.slice(p,q))+s.slice(q)
}

// The classic desktop edition has these controls in a separate source file.
export function patchStocksUI(s){
 s=once(s,"'費用＋稅額', '現金流 TWD'","'手續費', '稅額', '現金流 TWD'");
 s=once(s,'${num(t.fee+t.tax)} ${t.asset.currency}','${num(t.fee,6)} ${t.asset.currency}</td><td>${num(t.tax,6)} ${t.asset.currency}');
 s=once(s,'const plan=form._dividendPlan;',`if(row.type==='split')row.quantity=row.ratio;
          const plan=form._dividendPlan;`);
 s=once(s,'const m=model(),held=m.holdings.filter(s=>s.quantity>0),legacyTotal=api.legacyTotal(),income=m.yearDividends+legacyTotal;',`
      let m=model();
      const scoped83=view.tab==='overview'&&(view.search||view.exchange||view.category||view.favorites);
      if(scoped83){
        const holdings=m.holdings.filter(h=>stockMatches(h.asset));
        const sum=k=>holdings.reduce((n,h)=>n+(h[k]||0),0);
        m={...m,holdings,pricedValue:sum('value'),unrealized:sum('unrealized'),cost:sum('costTwd'),
           yearRealized:sum('yearRealized'),yearDividends:sum('yearDividends')};
      }
      const held=m.holdings.filter(s=>s.quantity>0),legacyTotal=api.legacyTotal(),income=m.yearDividends+legacyTotal;
      const estimated83=held.filter(s=>s.estimated83).length;
      const quality83=[held.length+' 檔持股',estimated83?estimated83+' 檔成本暫估':'',held.some(s=>s.stale83)?'含逾 7 日報價':''].filter(Boolean).join(' · ');
      `);
 s=once(s,"m.missing?'已定價持股市值':'持股總市值'","scoped83?'篩選持股市值':'持股總市值'");
 s=once(s,"m.missing?`\${m.missing} 檔缺少股價；此為部分市值`:`\${held.length} 檔持股 · 依各檔價格日期`","quality83");
 s=once(s,"m.missing?'待補齊股價':signed(m.unrealized)","signed(m.unrealized)");
 s=once(s,"\${s.value==null?'待更新股價':money(s.value)}","\${money(s.value)}\${s.estimated83?'<small>成本暫估</small>':s.stale83?'<small>報價逾 7 日</small>':''}");
 s=once(s,"signed(s.unrealized),'TWD',tone(s.unrealized)","signed(s.unrealized),s.estimated83?'TWD · 成本暫估':s.stale83?'TWD · 報價逾 7 日':'TWD',tone(s.unrealized)");
 s=once(s,"\${eventTable(m.events.filter(t=>t.inYear&&matches(t.asset)","${eventTable(core.calculate(p(),api.year()).events.filter(t=>t.inYear&&matches(t.asset)");
 s=once(s,"${esc(t.date)}<small>\${esc(t.time)}</small>","\${esc(t.date)}<small>\${esc(t.time)}\${t.date>api.today()?' · 待入帳':''}</small>");
 s=once(s,'\${signed(t.cash)}</td>','\${t.date>api.today()?"待入帳":signed(t.cash)}</td>');
 s=once(s,"\${t.type==='sell'?signed(t.realized)+fifoDetail(","${t.type==='sell'&&t.date<=api.today()?signed(t.realized)+fifoDetail(");
 return s;
}

function patchClassic(s){
 if(s.includes('root.SalaryMateStocksUI = '))s=patchStocksUI(s);
 s=once(s,'const result=window.SalaryMateStocks.calculate(portfolio,year,today);',`const result=window.SalaryMateStocks.calculate(portfolio,year,today);
      // Keep the classic FIFO events and lot breakdown. Only harmonise valuation.
      if(result.holdings.length&&window.SMInvest83){
        const shared=new Map(window.SMInvest83.book(state,year,today).holdings.map(h=>[h.asset.id,h]));
        for(const h of result.holdings){
          const view=shared.get(h.asset.id);
          h.estimated83=h.quantity>0&&(!view||view.estimated);
          h.stale83=h.quantity>0&&!!view?.stale;
          h.value=h.estimated83?h.costTwd:(view?.marketValueTwd??0);
          h.unrealized=h.value-h.costTwd;
          h.returnPct=h.costTwd>0&&!h.estimated83?h.unrealized/h.costTwd*100:null;
        }
        result.missing=0;
        result.value=result.pricedValue=result.holdings.reduce((n,h)=>n+h.value,0);
        result.unrealized=result.value-result.cost;
      }`);
 s=once(s,'legacyInvestmentTotal = () => investmentRows().reduce','legacyInvestmentTotal = () => investmentRows().filter(r=>r.date<=todayIso()).reduce');
 s=once(s,'const rows=investmentRows(),total=rows.reduce','const rows=investmentRows(),received83=rows.filter(r=>r.date<=todayIso()),total=received83.reduce');
 s=once(s,"['收入筆數',rows.length+' 筆']","['已入帳筆數',received83.length+' 筆']");
 s=once(s,'const entries=rows.filter(r=>Number(r.date.slice(5,7))===i+1);','const entries=received83.filter(r=>Number(r.date.slice(5,7))===i+1);');
 s=once(s,'\${escapeHtml(r.date)} · \${escapeHtml(r.kind)}','\${escapeHtml(r.date)} · \${r.date>todayIso()?"待入帳 · ":""}\${escapeHtml(r.kind)}');
 return s
}

function patchEditor(s,v){
 s=once(s,'fee: num(tx.fee) + num(tx.tax), fx: tx.fx, note: tx.note','fee: num(tx.fee), tax: num(tx.tax), fx: tx.fx, note: tx.note');
 s=segment(s,'function openStockTxModal(','function openPassiveModal(',form=>{
   form=once(form,"fee: 20,","time: '09:30', fee: 0, tax: 0,");
   form=once(form,': prefill ?',": prefill?.type==='dividend' ?");
   form=once(form,'\${esc(a.symbol)} \${esc(a.name)}','\${esc(a.symbol)} \${esc(a.name)} · \${esc(a.account || "主帳戶")}');
   if(v===7){
     form=once(form,"opt('opening', '期初持股成本', tx.type === 'opening')","opt('opening', '期初持股成本', tx.type === 'opening') + opt('split','分割／合併',tx.type==='split')");
     form=once(form,"\${fld('股數', numIn('quantity', tx.quantity, 'min=\"0\" step=\"any\"'), { hint: '配息可填 0' })}",`\${fld('成交時間','<input type="time" class="input" name="time" required value="'+esc(tx.time||'09:30')+'">')}
            \${fld('股數／分割倍數', numIn('quantity', tx.type==='split'?(tx.ratio||tx.quantity):tx.quantity, 'min="0" step="any"'), { hint: '配息可填 0，分割 1 股變 2 股填 2' })}`);
     form=once(form,"\${fld('手續費＋證交稅', numIn('fee', num(tx.fee) + num(tx.tax), 'min=\"0\" step=\"any\"'))}",`\${fld('手續費', numIn('fee', num(tx.fee), 'min="0" step="any"'))}
            \${fld('交易稅／扣繳稅額', numIn('tax', num(tx.tax), 'min="0" step="any"'))}`);
   }else{
     form=once(form,'期初持股成本 (Opening)</option>',`期初持股成本 (Opening)</option>
                <option value="split" \${tx.type==='split'?'selected':''}>分割／合併</option>`);
     form=once(form,'股數 (配息可填 0)</span>',`成交時間</span>
              <input type="time" class="input-field" name="time" value="\${esc(tx.time||'09:30')}" required>
            </label>
            <label class="field-group">
              <span class="field-label">股數／分割倍數 (1 股變 2 股填 2，配息可填 0)</span>`);
     form=once(form,'\${num(tx.quantity)}',"\${num(tx.type==='split'?(tx.ratio||tx.quantity):tx.quantity)}");
     form=once(form,'手續費＋證交稅</span>',`手續費</span>`);
     form=once(form,'name="fee" value="\${num(tx.fee) + num(tx.tax)}"',`name="fee" value="\${num(tx.fee)}" min="0" step="any">
            </label>
            <label class="field-group">
              <span class="field-label">交易稅／扣繳稅額</span>
              <input type="number" class="input-field" name="tax" value="\${num(tx.tax)}"`);
     form=form.replace(/step="(?:0\.0001|0\.01|1)"/g,'step="any"');
   }
   return form
 });
 return s
}

function patchSaving(s){
 s=once(s,'base.stockPortfolio = {\n            assets: raw.stockPortfolio.assets.map',`const tw83=new Set(raw.stockPortfolio.assets.filter(a=>(a.currency||(a.market==='US'?'USD':'TWD'))==='TWD').map(a=>String(a.id)));
          base.stockPortfolio = {
            assets: raw.stockPortfolio.assets.map`);
 s=once(s,'fx: num(t.fx || 1),',"fx: tw83.has(String(t.assetId))?1:num(t.fx || 1),");
 // Keep extra broker and split fields on form edits and after a reload.
 s=once(s,"quoteDate: String(a.quoteDate || todayIso()),","quoteDate: String(a.quoteDate || ''),");
 s=once(s,"quoteFx: num(a.quoteFx || (a.market === 'US' ? 32.15 : 1)),","quoteFx: (a.currency||(a.market==='US'?'USD':'TWD'))==='TWD'?1:num(a.quoteFx),");
 s=once(s,'raw.stockPortfolio.transactions.map(t => ({','raw.stockPortfolio.transactions.map(t => ({\n              ...t,');
 s=once(s,"time: String(t.time || '09:30'),\n              quantity: num(t.quantity),","time: String(t.time || '09:30'),\n              quantity: num(t.type==='split'?(t.ratio||t.quantity):t.quantity),");
 s=segment(s,"else if (form.id === 'stockTxModalForm') {","else if (form.id === 'passiveModalForm')",block=>{
    block=once(block,'const tx = {',`const original83=editId&&state.stockPortfolio.transactions.find(t=>t.id===editId);
          if(editId&&!original83){showToast('這筆交易已不存在，請重新開啟交易紀錄');return}
          const tx = {
            ...(original83||{}),`);
    block=once(block,"time: '09:30',","time: String(fd.get('time') || original83?.time || '09:30'),");
    block=once(block,"tax: 0,","tax: fd.get('tax')==null?num(original83?.tax):num(fd.get('tax')),");
    block=once(block,"fx: Math.max(0.001, num(fd.get('fx') || 1)),","fx: num(fd.get('fx')),");
    block=once(block,'const txs = state.stockPortfolio.transactions;',String.raw`const txs = state.stockPortfolio.transactions;
          const asset83=state.stockPortfolio.assets.find(a=>a.id===tx.assetId);
          if(!asset83||!['buy','sell','opening','dividend','split'].includes(tx.type)||
             !/^\d{4}-\d\d-\d\d$/.test(tx.date)||!Number.isFinite(Date.parse(tx.date))||new Date(tx.date).toISOString().slice(0,10)!==tx.date||
             !/^([01]\d|2[0-3]):[0-5]\d$/.test(tx.time)||tx.tax<0||tx.fee<0||tx.fx<=0||
             ![tx.quantity,tx.price,tx.amount,tx.fee,tx.tax,tx.fx].every(Number.isFinite)){
            showToast('請確認標的、成交時間、金額及稅費');return
          }
          if(asset83.currency==='TWD'&&tx.fx!==1){showToast('台幣交易匯率須為 1');return}
          if(tx.type!=='dividend'&&(tx.quantity<=0||tx.price<0)){showToast('股數或分割倍數須大於 0，成交價不可為負');return}
          if(tx.type==='dividend'&&(!(tx.amount>=0)||tx.fee+tx.tax>tx.amount)){showToast('股息費稅不可高於股息金額');return}
          if((tx.type==='split'||tx.type==='opening')&&(tx.fee||tx.tax)){showToast('分割與期初持股的費稅須填 0，期初成本請含費');return}
          if(tx.type==='dividend'&&original83?.assetId===tx.assetId&&tx.exDividendDate>tx.date){showToast('入帳日不可早於除息日');return}
          if(tx.type==='split')tx.ratio=tx.quantity;
          else if(original83?.type==='split')delete tx.ratio;
          if(original83?.type==='dividend'&&(tx.type!=='dividend'||original83.assetId!==tx.assetId)){
            for(const k of ['dividendAnnouncement','dividendPlanKey','exDividendDate','cashDividend'])delete tx[k]
          }`);
    block=once(block,'const invalidBefore = new Set(calculatePortfolio().events.filter(e=>e.invalidSale).map(e=>e.id));',`const bad83=e=>e.invalidSale||e.type==='split'&&!(e.balance>0);
          const invalidBefore = new Set(window.SalaryMatePortfolio.calculate(state,ui.selectedYear).events.filter(bad83).map(e=>e.id));`);
    block=once(block,'check.events.some(e=>e.invalidSale &&','check.events.some(e=>bad83(e) &&');
    block=segment(block,'          if (editId) {','          closeModal();',()=>`          state.stockPortfolio.transactions = proposed;
          if(!saveToStorage()){
            state.stockPortfolio.transactions=txs;
            showToast('交易未儲存，請重新整理並核對資料');return
          }
`);
    return block
 });
 s=once(s,`state.stockPortfolio.transactions = state.stockPortfolio.transactions.filter(t => t.id !== id);
          saveToStorage();`,`const prior=state.stockPortfolio.transactions;
          const proposed=prior.filter(t=>t.id!==id);
          const bad83=e=>e.invalidSale||e.type==='split'&&!(e.balance>0);
          const invalidBefore=new Set(window.SalaryMatePortfolio.calculate(state,ui.selectedYear).events.filter(bad83).map(t=>t.id));
          const check=window.SalaryMatePortfolio.calculate({...state,stockPortfolio:{...state.stockPortfolio,transactions:proposed}},ui.selectedYear);
          if(check.events.some(t=>bad83(t)&&!invalidBefore.has(t.id))){showToast('刪除後其他交易的持股將不足，請先核對歷史交易');return}
          state.stockPortfolio.transactions=proposed;
          if(!saveToStorage()){state.stockPortfolio.transactions=prior;showToast('未能刪除，請重新整理後再試');return}`);
 return s
}

function patchTotals(s,v){
 s=once(s,'return window.SalaryMatePortfolio.calculate(state, year);','return window.SMInvest83.book(state, year, todayIso());');
 s=once(s,'const divPart = state.investmentRecords\n','const divPart = state.investmentRecords.filter(r=>r.date<=todayIso())\n');
 s=once(s,'const yearPassives = state.investmentRecords.filter(r => String(r.date).startsWith(String(ui.selectedYear)));',`const entries83=state.investmentRecords.filter(r=>String(r.date).startsWith(String(ui.selectedYear)));
          const yearPassives = entries83.filter(r=>r.date<=todayIso());
          const later83=entries83.filter(r=>r.date>todayIso());`);
 s=once(s,"const p = calculatePortfolio(ui.selectedYear);\n        const allHoldings = p.holdings.filter(h => h.quantity > 0 || state.stockPortfolio.assets.some(a => a.id === h.asset.id));\n        const activeHoldings = allHoldings.filter(h => {\n          if (ui.stockFilterFav) return Boolean(h.asset.favorite);\n          if (ui.stockMarketFilter !== 'ALL') return h.asset.market === ui.stockMarketFilter;\n          return true;\n        });",`const scope83=ui.portfolioSubTab==='holdings'&&(ui.stockFilterFav||ui.stockMarketFilter!=='ALL');
        const filtered83=()=>{
          const assets=state.stockPortfolio.assets.filter(a=>ui.stockFilterFav?!!a.favorite:a.market===ui.stockMarketFilter);
          const ids=new Set(assets.map(a=>a.id));
          return window.SMInvest83.book({...state,stockPortfolio:{...state.stockPortfolio,assets,transactions:state.stockPortfolio.transactions.filter(t=>ids.has(t.assetId))},investmentRecords:[]},ui.selectedYear,todayIso())
        };
        const p=scope83?filtered83():calculatePortfolio(ui.selectedYear);
        const activeHoldings=p.holdings;
        const valuation83=activeHoldings.some(h=>h.quantity>0&&h.estimated)?'含成本暫估':activeHoldings.some(h=>h.quantity>0&&h.stale)?'含逾 7 日報價':'';
        const activity83=ui.portfolioSubTab==='transactions'?window.SalaryMatePortfolio.calculate(state,ui.selectedYear).events:[];`);
 s=once(s,"totalReturnPct: h.costTwd > 0 ? ((h.unrealizedTwd + h.realizedTwd + h.dividendsTwd) / h.costTwd) * 100 : 0,","totalReturnPct: h.investedTwd > 0 ? ((h.unrealizedTwd + h.realizedTwd + h.dividendsTwd) / h.investedTwd) * 100 : null,");
 s=once(s,'\${fmtDec(h.totalReturnPct, 1)}%',"\${h.totalReturnPct==null?'—':fmtDec(h.totalReturnPct, 1)+'%'}");
 s=once(s,'\${ui.selectedYear} 股息與被動收入','\${ui.selectedYear} \${scope83?"篩選持股股息":"股息與被動收入"}');
 s=once(s,v===7?'const dayChange = mkDayChange(p.holdings);':'const dc = mk6DayChange(p.holdings);',v===7?'const dayChange = valuation83?null:mkDayChange(p.holdings);':'const dc = valuation83?null:mk6DayChange(p.holdings);');
 s=once(s,"記股息／被動收入","記其他收入");
 s=once(s,'value="\${fmtDec(h.price, 2).replace(/,/g, \'\')}"','value="\${h.asset.quotePrice>0?num(h.asset.quotePrice):\'\'}" placeholder="待報價"');
 s=once(s,v===7?'\${quoteSrcHtml(h.asset)}':'\${mk6Src(h.asset)}',(v===7?'\${quoteSrcHtml(h.asset)}':'\${mk6Src(h.asset)}')+'\${h.estimated?"<small>成本暫估</small>":h.stale?"<small>報價逾 7 日</small>":""}');
 if(v===6){
   s=once(s,'含息總報酬率排行榜 (未實現＋已實現＋歷史股息)</h2>','含息總損益排行（依金額排序）</h2><p>報酬率分母採歷來買進與期初成本，非年化。</p>');
   s=once(s,'!divEvents.length && !yearPassives.length','!divEvents.length && !entries83.length');
   s=once(s,'持倉總市值 (折合 TWD)','\${scope83?"篩選持股市值":"持倉總市值"} (TWD)');
   s=once(s,'依各標的最新填報市價與匯率計算','\${valuation83||"依各標的最新填報市價與匯率計算"}');
   s=once(s,'交易紀錄 (\${p.events.length})','交易紀錄 (\${state.stockPortfolio.transactions.length})');
   s=once(s,'\${yearPassives.map(iv =>','\${entries83.map(iv =>');
   s=once(s,'\${esc(iv.date)} \${iv.note ?', '\${esc(iv.date)} \${iv.date>todayIso()?"待入帳":""} \${iv.note ?');
 }else{
   s=once(s,"label: '持股市值（台幣）'","label: scope83?'篩選持股市值':'持股市值（台幣）'");
   s=once(s,'未實現＋已實現＋歷年股息，換算台幣','依累計含息損益金額排序。報酬率分母採歷來買進與期初成本，非年化。');
   s=once(s,'%，依最新市價與匯率','%，\${valuation83||"依最新市價與匯率"}');
   s=once(s,'\${items.length ? `<div class="list">\${items.map(x => `',`\${later83.map(iv=>'<div class="li"><span>'+esc(iv.date)+' · 待入帳 · '+esc(iv.name)+'</span><button type="button" class="btn btn-sm" data-action="edit-passive-modal" data-id="'+esc(iv.id)+'">編輯</button><button type="button" class="btn btn-sm" data-action="delete-passive" data-id="'+esc(iv.id)+'">刪除</button></div>').join('')}
                \${items.length ? \`<div class="list">\${items.map(x => \``);
 }
 s=segment(s,"if (ui.portfolioSubTab === 'transactions') {","if (ui.portfolioSubTab === 'insights') {",b=>{
    b=b.replaceAll('p.events','activity83');
    b=once(b,'手續費＋稅</th>',v===7?'手續費</th><th class="num">稅額</th>':'手續費</th><th>稅額</th>');
    b=once(b,'${fmtDec(num(ev.fee) + num(ev.tax), 1)}','${fmtDec(num(ev.fee), 2)}</td><td class="num">${fmtDec(num(ev.tax), 2)}');
    b=once(b,'colspan="10"','colspan="11"');
    b=once(b,"ev.quantity ? fmtDec(ev.quantity, 2)","ev.type==='split'?'× '+fmtDec(ev.ratio||ev.quantity,6):ev.quantity ? fmtDec(ev.quantity, 2)");
    b=once(b," : fmtDec(ev.price, 2)}"," : ev.type==='split'?'—':fmtDec(ev.price, 2)}");
    b=once(b,"\${ev.invalidSale ? '持股不足・待核對'","\${ev.date>todayIso()?'待入帳':ev.invalidSale ? '持股不足・待核對'");
    return once(b,'\${esc(ev.asset.name)}','\${esc(ev.asset.name)} · \${esc(ev.asset.account||"主帳戶")}');
 });
 return s;
}

export function patchNative(s,v){
 if(+v===5)return patchClassic(s);
 return patchTotals(patchSaving(patchEditor(s,+v)),+v);
}
