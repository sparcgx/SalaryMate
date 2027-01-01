  function report() {
    ensureRead();
    const state=api.state(), year=+api.year(), limit=Math.max(1, Math.min(12,+view.cutoff() || 12));
    const years=new Set([year,year-1,year+1]);
    for (const r of state.records) {years.add(+r.year);years.add(+view.paid(r).year);}
    const members=new Map(state.companies.map(c=>[String(c.id),c.name]));
    const labels=['應發薪資','代扣與自提','薪資實領','兼職收入','合計入帳','應稅試算'];
    const amt=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:2});
    const money=n=>amt.format(n/100);
    let payload;
    const d=show('年度 PDF',`<div class="smt-grid smt-filters">
        ${select('公司範圍','scope',option('ALL','全部公司',view.scope())+[...members].map(([id,name])=>option(id,name,view.scope())).join(''))}
        ${select('年度','year',[...years].filter(y=>y>=1900&&y<=2199).sort((a,b)=>b-a).map(y=>option(y,y+' 年',year)).join(''))}
        ${select('截止月份','cutoff',Array.from({length:12},(_,i)=>option(i+1,i+1+' 月',limit)).join(''))}
        ${select('統計依據','basis',option('earned','計薪月','earned')+option('paid','給付日','earned'))}
      </div>
      <div class="smt-report" aria-live="polite"></div>
      <div class="smt-buttons">${btn('pdf',native?'儲存 PDF':'列印或另存 PDF',true)}
      ${api.view===5 && view.classic ? btn('classic','原年度整合報表') : ''}</div>
      ${native?'':'<p class="smt-hint">在系統列印畫面選擇「另存為 PDF」。可用選項依裝置與瀏覽器而異。</p>'}`,async key=>{
      if (key==='classic') {d.close();return view.classic();}
      ensureRead();
      if (key!=='pdf' || !payload) return;
      const file=payload;
      if (native) {
        const saved=await native.exportPdf(file);
        if (!saved.verified) fail('PDF 驗證未完成，請重新儲存。');
        status(d,'PDF 已儲存並驗證。');return;
      }
      if (typeof root.print!=='function') fail('此裝置沒有可用的列印服務。');
      // WebView printing may render asynchronously. Retain the isolated
      // print tree until afterprint or the user leaves the report.
      stopPrint();
      const page=doc.createElement('div');
      page.id='smt-print'; page.setAttribute('aria-hidden','true'); page.innerHTML=file.html;
      doc.body.append(page);doc.documentElement.classList.add('smt-printing');
      root.addEventListener('afterprint',stopPrint,{once:true});
      try {await root.print();} catch(e){stopPrint();throw e;}
    },'smt-wide');
    function stopPrint() {
      root.removeEventListener('afterprint',stopPrint);
      doc.documentElement.classList.remove('smt-printing');
      doc.getElementById('smt-print')?.remove();
    }
    function render() {
      stopPrint();
      const read=name=>d.querySelector('[name="'+name+'"]').value;
      const yr=+read('year'), last=+read('cutoff'), scope=read('scope'), byPay=read('basis')==='paid';
      const monthly=new Map(), totals=labels.map(()=>0);
      let count=0;
      for (const row of state.records) {
        if (scope!=='ALL' && String(row.companyId)!==scope) continue;
        const period=byPay?view.paid(row):row;
        const month=+period.month;
        if (+period.year!==yr || !(month>=1 && month<=last)) continue;
        const values=monthly.get(month)||labels.map(()=>0);
        const gross=Math.round(view.gross(row)*100), net=Math.round(view.net(row)*100);
        const side=Math.round((Number(row.sideIncome)||0)*100);
        const amounts=[gross,gross-net,net,side,net+side,Math.round(view.taxable(row)*100)];
        if (!amounts.every(Number.isSafeInteger)) fail('薪資金額異常，請先確認這筆紀錄。');
        amounts.forEach((n,i)=>{values[i]+=n;totals[i]+=n;});
        monthly.set(month,values); count++;
      }
      const tr=(name,values)=>`<tr><th scope="row">${name}</th>${values.map(v=>'<td>'+money(v)+'</td>').join('')}</tr>`;
      const name=scope==='ALL'?'全部公司':members.get(scope);
      const html=`<section class="annual-report"><h2>${yr} 年薪資報表</h2>
        <p>${esc(name)} · 1 至 ${last} 月 · 依${byPay?'給付日':'計薪月'}統計 · ${count} 筆紀錄</p>
        ${count?`<table><caption>金額單位為新臺幣元</caption>
        <thead><tr><th scope="col">月份</th>${labels.map(l=>'<th scope="col">'+l+'</th>').join('')}</tr></thead>
        <tbody>${[...monthly].sort((a,b)=>a[0]-b[0]).map(([m,a])=>tr(m+' 月',a)).join('')}</tbody><tfoot>${tr('合計',totals)}</tfoot></table>`:
          '<p class="smt-empty">此範圍尚無薪資紀錄，請調整公司、年度或截止月份。</p>'}
        <p class="hint">僅計入已登記的薪資。未登記月份、投資紀錄及未入帳的年終試算均未列入。${byPay?'未填有效給付日的紀錄按計薪月統計。':''}應稅金額僅供試算。</p></section>`;
      const preview=d.querySelector('.smt-report');
      preview.innerHTML=html;
      const table=preview.querySelector('table');
      if (table) {
        const scroll=doc.createElement('div');
        scroll.className='smt-table'; scroll.tabIndex=0;
        scroll.setAttribute('role','region'); scroll.setAttribute('aria-label','月度明細');
        for(const row of table.querySelectorAll('tbody tr,tfoot tr')){
          row.querySelectorAll('td').forEach((cell,i)=>{cell.dataset.smtTitle=labels[i];});
        }
        table.before(scroll); scroll.append(table);
      }
      d.querySelector('[data-smt="pdf"]').disabled=!count;
      payload=count?{html,fileName:'SalaryMate_'+yr+'_01-'+String(last).padStart(2,'0')+'_report.pdf',landscape:true}:null;
    }
    d.addEventListener('change',render);
    d.addEventListener('close',stopPrint,{once:true});
    render();
  }
