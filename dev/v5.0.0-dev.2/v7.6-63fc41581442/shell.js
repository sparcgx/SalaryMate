// Company-scoped annual pay comparison tables for the three SalaryMate interfaces.
(function installPayTables(root) {
  'use strict';
  const gradeNames = ['A+', 'A', 'A−', 'B', 'C', 'D', '未達考核資格'];
  const parts = ['底薪', '額外', '全勤'];
  const extras = [['promotion', '晉升加給'], ['previousPromotion', '前一年度晉升加給'], ['position', '職務加給'], ['other', '其他']];
  const contexts = new Map();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
  const amount = value => value === '' || value == null || !['number','string'].includes(typeof value) || !Number.isFinite(Number(value)) ? null : Number(value);
  const format = new Intl.NumberFormat('zh-TW', {maximumFractionDigits:3});
  const fmt = value => amount(value) === null ? '—' : format.format(Number(value));
  const validYear = value => Number.isInteger(Number(value)) && Number(value) >= 1900 && Number(value) <= 2200;
  const yearData = (book, year) => book?.years?.[year] || {};
  const bandName = (book, i) => String(book?.levels?.[i] || `第 ${i + 1} 級`).slice(0, 24);
  const dateYear = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && validYear(value.slice(0,4)) ? Number(value.slice(0,4)) : null;

  function estimate(base, fixed, merit, threshold, rate) {
    const pay = months => base == null || months == null ? null : base * months;
    const f = pay(fixed), m = pay(merit);
    const gross = f == null || m == null ? null : Math.round(f + m);
    const tax = gross == null || threshold == null || rate == null ? null : (gross >= threshold ? Math.round(gross * rate / 100) : 0);
    return {fixedPay:f == null ? null : Math.round(f), meritPay:m == null ? null : Math.round(m), gross, tax, net:tax == null ? null : gross - tax};
  }
  function bonusValues(ctx, book, year) {
    const rule = yearData(book, year).bonus || {};
    return {base:amount(rule.base) ?? amount(ctx.base), threshold:amount(rule.threshold) ?? amount(ctx.threshold),
      rate:amount(rule.rate) ?? amount(ctx.rate), grades: Array.isArray(rule.grades) ? rule.grades : []};
  }
  function milestones(ctx, book) {
    const byYear = new Map();
    function add(date, label) {
      const year = dateYear(date);
      if (!year || !label) return;
      const list = byYear.get(year) || [];
      if (!list.some(x => x.date === date && x.label === label)) list.push({date,label});
      byYear.set(year, list);
    }
    add(ctx.company?.employmentStartDate, '入職');
    for (const record of ctx.adjustments || []) {
      if (record.companyId === ctx.company?.id && record.reason === 'promotion') add(record.effectiveDate, record.note || '晉升');
    }
    for (const key of Object.keys(book?.years || {})) {
      const entry = yearData(book,key).raise;
      if (entry && dateYear(entry.eventDate) === Number(key)) add(entry.eventDate, entry.eventName);
    }
    for (const list of byYear.values()) list.sort((a,b) => a.date.localeCompare(b.date));
    return byYear;
  }

  const styles = `
.sm-pay{margin:1rem 0;padding:clamp(.8rem,2vw,1.5rem);min-width:0;max-width:100%;box-sizing:border-box;color:inherit;border:1px solid var(--line,#b7c5c9);border-radius:1rem;background:var(--paper,var(--surface,#fff))}
.sm-pay *,.sm-pay-dialog *{box-sizing:border-box}
.sm-pay-head,.sm-pay-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem 1rem}
.sm-pay-head h2,.sm-pay-dialog h2{margin:0;font-size:1.18rem;line-height:1.4}.sm-pay-head p,.sm-pay-hint{margin:.35rem 0 .7rem;line-height:1.55;font-size:.94rem}
.sm-pay-actions{justify-content:flex-start}.sm-pay button,.sm-pay-dialog button,.sm-pay-actions input,.sm-pay-dialog input{font:inherit;color:inherit;border-radius:.45rem;border:1px solid var(--line,#a1afb5);padding:.42rem .6rem;background:var(--paper,var(--surface,#fff))}
.sm-pay button,.sm-pay-dialog button{cursor:pointer;font-weight:600}.sm-pay button:focus-visible,.sm-pay-dialog :focus-visible,.sm-pay-scroll:focus-visible{outline:2px solid var(--brand,#206c76);outline-offset:-2px}
.sm-pay-actions input{width:5.8rem}.sm-pay-actions label{display:flex;align-items:center;gap:.4rem}
.sm-pay-scroll{max-width:100%;min-width:0;overflow-x:auto;margin:.8rem 0;isolation:isolate;overscroll-behavior-x:contain}
.sm-pay table,.sm-pay-dialog table{width:100%;border-spacing:0;border-collapse:separate;font:inherit;font-size:.94rem;color:inherit;font-variant-numeric:tabular-nums}
.sm-pay th,.sm-pay td,.sm-pay-dialog th,.sm-pay-dialog td{padding:.53rem .62rem;text-align:right;white-space:nowrap;border:0;border-bottom:1px solid var(--line,#c0ccd0);line-height:1.4}
.sm-pay thead th,.sm-pay-dialog th{font-weight:650;background:var(--surface-soft,var(--paper-2,#eef3f4))}.sm-pay .sm-rowhead,.sm-pay .sm-level,.sm-pay-dialog tbody th{text-align:left}
.sm-pay .sm-rowhead,.sm-pay .sm-level{position:sticky;left:0;z-index:1;background:var(--paper,var(--surface,#fff))}
.sm-pay .sm-level{max-width:10rem;white-space:normal;overflow-wrap:anywhere;min-width:5rem;border-right:1px solid var(--line,#c0ccd0)}
.sm-pay .sm-group tr:first-child>*{border-top:1px solid var(--brand,#64888e)}.sm-pay .sm-net{font-weight:750;color:var(--brand,var(--accent,inherit))}
.sm-pay tbody:nth-of-type(even) td{background:color-mix(in srgb,currentColor 4%,transparent)}
.sm-pay .sm-year{padding:.2rem .35rem;border:0;text-decoration:underline;text-underline-offset:.18em;background:transparent}
.sm-pay .sm-events{white-space:normal;min-width:8rem;vertical-align:top}.sm-pay .sm-event{display:block;margin-bottom:.25rem}.sm-pay .sm-event time{display:block;font-size:.86rem}
.sm-pay-dialog{color:inherit;background:var(--paper,var(--surface,Canvas));border:1px solid var(--line,#a1afb5);border-radius:.8rem;padding:0;margin:auto;width:min(46rem,94vw);max-width:94vw;max-height:88vh;overflow:auto}
.sm-pay-dialog::backdrop{background:#17282e85}.sm-pay-dialog form{margin:0;padding:1.1rem;display:block;color:inherit}
.sm-pay-dialog h2{margin-bottom:.85rem}.sm-pay-dialog .sm-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:.6rem .9rem;margin:.7rem 0}
.sm-pay-dialog label{display:grid;gap:.28rem;font-size:.93rem}.sm-pay-dialog input{width:100%;min-width:0}
.sm-pay-dialog .sm-grid th,.sm-pay-dialog .sm-grid td{padding:.24rem;text-align:left}
.sm-pay-dialog .sm-grid input{padding:.37rem .25rem;font-size:.95rem}
.sm-pay-dialog .sm-footer{position:sticky;bottom:0;background:var(--paper,var(--surface,Canvas));display:flex;align-items:center;justify-content:flex-end;gap:.5rem;padding:.65rem 0 .1rem;margin-top:.6rem}.sm-pay-dialog [role=alert]{color:var(--danger,#a43c36);flex:1}
.sm-pay-dialog button[type=submit]{color:white;background:#215e65;border-color:#215e65}
@media(max-width:520px){.sm-pay{padding:.7rem}.sm-pay th,.sm-pay td{padding:.45rem .48rem}.sm-pay-dialog form{padding:.72rem}.sm-pay-dialog .sm-grid{table-layout:fixed}.sm-pay-dialog .sm-grid th:first-child{width:29%}}
`;
  function ensureStyles() {
    if (document.getElementById('salarymate-pay-tables-css')) return;
    const style = document.createElement('style');
    style.id = 'salarymate-pay-tables-css'; style.textContent = styles; document.head.append(style);
  }
  function bonusTable(ctx, book) {
    const {base,threshold,rate,grades} = bonusValues(ctx,book,ctx.year);
    const rows = gradeNames.map((label,i) => {
      const row = grades[i] || {}, fixed = amount(row.fixed), merit = amount(row.merit);
      const v = estimate(base,fixed,merit,threshold,rate);
      return `<tr><th class="sm-rowhead" scope="row">${label}</th><td>${i===6 ? '不列入' : amount(row.share) == null ? '—' : fmt(row.share)+'%'}</td><td>${fmt(fixed)}</td><td>${fmt(v.fixedPay)}</td><td>${fmt(merit)}</td><td>${fmt(v.meritPay)}</td><td>${fmt(v.gross)}</td><td>${fmt(v.tax)}</td><td class="sm-net">${fmt(v.net)}</td></tr>`;
    });
    const total = (start,end) => {
      const shares = gradeNames.slice(start,end).map((_,i) => amount(grades[start+i]?.share));
      return shares.some(x=>x==null) ? '—' : fmt(shares.reduce((a,b)=>a+b,0))+'%';
    };
    return `<div class="sm-pay-scroll" tabindex="0" role="region" aria-label="年終各級距試算"><table aria-label="年終各級距試算"><thead><tr><th class="sm-rowhead" rowspan="2" scope="col">級距</th><th rowspan="2" scope="col">人數占比</th><th colspan="2" scope="colgroup">固定獎金</th><th colspan="2" scope="colgroup">績效獎金</th><th rowspan="2" scope="col">預扣前合計</th><th rowspan="2" scope="col">預扣稅金</th><th rowspan="2" scope="col">預估實領</th></tr><tr><th>月數</th><th>金額</th><th>月數</th><th>金額</th></tr></thead><tbody>${rows.slice(0,4).join('')}</tbody><tbody class="sm-group">${rows.slice(4,6).join('')}</tbody><tbody class="sm-group">${rows[6]}</tbody></table></div>
<p class="sm-pay-hint">全廠人數占比　A+～B：${total(0,4)}　C～D：${total(4,6)}　合計：${total(0,6)}</p>
<p class="sm-pay-hint">計算基數 ${fmt(base)} 元。預扣前合計達 ${fmt(threshold)} 元時，按 ${fmt(rate)}% 試算預扣。</p>`;
  }
  function raiseTable(ctx, book) {
    const events = milestones(ctx,book);
    const years = new Set(Array.from({length:8},(_,i)=>Number(ctx.year)+1-i).filter(validYear));
    for (const key of Object.keys(book?.years || {})) if(validYear(key) && yearData(book,key).raise) years.add(Number(key));
    for (const key of events.keys()) years.add(key);
    const cols = [...years].sort((a,b)=>b-a);
    const cells = value => cols.map(y=>`<td>${fmt(value(yearData(book,y).raise || {}))}</td>`).join('');
    const fullRow = (title,value) => `<tr><th class="sm-rowhead" colspan="2" scope="row">${title}</th>${cells(value)}</tr>`;
    const groups = Array.from({length:7},(_,i)=> `<tbody class="sm-group">${parts.map((part,j)=>`<tr>${j===0?`<th class="sm-level" scope="rowgroup" rowspan="3">${esc(bandName(book,i))}</th>`:''}<th scope="row">${part}</th>${cells(row=>row.bands?.[i]?.[j])}</tr>`).join('')}</tbody>`).join('');
    return `<div class="sm-pay-scroll" tabindex="0" role="region" aria-label="歷年調薪對照"><table aria-label="歷年調薪對照"><thead><tr><th class="sm-rowhead" colspan="2" scope="col">年度</th>${cols.map(y=>`<th scope="col"><button class="sm-year" type="button" data-pay-edit="raise" data-pay-year="${y}" aria-label="編輯 ${y} 年調薪">${y}</button></th>`).join('')}</tr></thead><tbody>${fullRow('新進人員起薪',row=>row.starting)}</tbody>${groups}<tbody class="sm-group">${extras.map(([key,label])=>fullRow(label,row=>row[key])).join('')}</tbody><tbody><tr><th class="sm-rowhead" colspan="2" scope="row">入職／晉升生效日</th>${cols.map(y=>`<td class="sm-events">${(events.get(y)||[]).map(e=>`<span class="sm-event">${esc(e.label)}<time>${esc(e.date)}</time></span>`).join('') || '—'}</td>`).join('')}</tr></tbody></table></div>`;
  }
  function render(kind,ctx) {
    ensureStyles(); contexts.set(kind, ctx);
    const bonus = kind==='bonus', title = bonus ? '年終級距總表' : '歷年調薪總表';
    if (!ctx.company) return `<section class="sm-pay"><h2>${title}</h2><p>建立公司後即可填寫總表。</p></section>`;
    const book = ctx.company.annualPayTables || {};
    const controls = bonus ? `<button type="button" data-pay-edit="bonus">編輯年終級距</button>` :
      `<label>年度 <input type="number" data-pay-year-input min="1900" max="2200" step="1" value="${ctx.year}" aria-label="要填寫的調薪年度"></label><button type="button" data-pay-edit="raise">填寫年度調薪</button>`;
    return `<section class="sm-pay" data-pay-page="${kind}"><div class="sm-pay-head"><div><h2>${title}</h2><p>${esc(ctx.company.name)}${bonus?' · '+esc(ctx.year)+' 年':' · 各級距每月調整金額（元）'}</p></div><div class="sm-pay-actions">${controls}</div></div>${bonus ? bonusTable(ctx,book) : raiseTable(ctx,book)}</section>`;
  }
  const input = (name,value,label,attrs='') => `<input name="${name}" aria-label="${esc(label)}" ${attrs} value="${esc(value)}">`;
  const number = (name,value,label,attrs='min="0" step="1"') => input(name,value,label,`type="number" ${attrs}`);
  const field = (label,control) => `<label>${label}${control}</label>`;
  function bonusFields(ctx,book,year) {
    const v = bonusValues(ctx,book,year);
    return `<div class="sm-fields">${field('計算基數（元）',number('base',v.base,'計算基數','min="0" step="any" required'))}${field('預扣門檻（元）',number('threshold',v.threshold,'預扣門檻','min="0" step="1" required'))}${field('預扣率（%）',number('rate',v.rate,'預扣率','min="0" max="100" step="any" required'))}</div>
<p class="sm-pay-hint">填入全廠各級距占比與發放月數。沒有發放請填 0，空白保留為未填。</p>
<table class="sm-grid"><thead><tr><th>級距</th><th>占比 %</th><th>固定月數</th><th>績效月數</th></tr></thead><tbody>${gradeNames.map((name,i)=>{
      const row=v.grades[i]||{};
      return `<tr><th scope="row">${name}</th><td>${i<6?number('share'+i,row.share,name+' 占比','min="0" max="100" step="any"'):'—'}</td><td>${number('fixed'+i,row.fixed,name+' 固定月數','min="0" step="any"')}</td><td>${number('merit'+i,row.merit,name+' 績效月數','min="0" step="any"')}</td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function raiseFields(book,year) {
    const row=yearData(book,year).raise||{};
    return `<div class="sm-fields">${field('新進人員起薪（元）',number('starting',row.starting,'新進人員起薪'))}</div>
<p class="sm-pay-hint">金額填每月增加或減少的元數。級距名稱適用於此公司所有年度。</p>
<table class="sm-grid"><thead><tr><th>級距名稱</th>${parts.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${Array.from({length:7},(_,i)=>`<tr><th scope="row">${input('level'+i,bandName(book,i),`第 ${i+1} 級名稱`,'maxlength="24" required')}</th>${parts.map((part,j)=>`<td>${number('band'+i+'_'+j,row.bands?.[i]?.[j],bandName(book,i)+' '+part,'step="1"')}</td>`).join('')}</tr>`).join('')}</tbody></table>
<div class="sm-fields">${extras.map(([key,label])=>field(label,number(key,row[key],label,'step="1"'))).join('')}</div>
<div class="sm-fields">${field('職級／異動名稱',input('eventName',row.eventName,'職級／異動名稱','maxlength="60"'))}${field('生效日期',input('eventDate',row.eventDate,'生效日期',`type="date" min="${year}-01-01" max="${year}-12-31"`))}</div>
<p class="sm-pay-hint">總表用於對照。個人實際調薪仍在調薪紀錄登記。</p>`;
  }
  function collect(form,kind,previous,year) {
    const text = name=>String(form.elements.namedItem(name)?.value || '').trim();
    const num = name=>amount(text(name));
    const old=yearData(previous,year);
    const patch={...old};
    let levels=previous.levels;
    if(kind==='bonus') {
      patch.bonus={base:num('base'),threshold:num('threshold'),rate:num('rate'),
        grades:gradeNames.map((_,i)=>({share:i<6?num('share'+i):null,fixed:num('fixed'+i),merit:num('merit'+i)}))};
    } else {
      const eventName=text('eventName'),eventDate=text('eventDate');
      if(Boolean(eventName)!==Boolean(eventDate)) throw Error('請一起填寫異動名稱與生效日期，或兩欄都留白。');
      levels=Array.from({length:7},(_,i)=>text('level'+i));
      if(levels.some(x=>!x)) throw Error('請填寫七個級距的名稱。');
      patch.raise={starting:num('starting'),bands:levels.map((_,i)=>parts.map((p,j)=>num('band'+i+'_'+j))),
        ...Object.fromEntries(extras.map(([key])=>[key,num(key)])),eventName,eventDate};
    }
    return {...previous,...(levels?{levels}:{}),years:{...previous.years,[year]:patch}};
  }
  function openEditor(button) {
    const panel=button.closest('[data-pay-page]'),kind=button.dataset.payEdit,ctx=contexts.get(kind);
    if(!panel || !ctx?.company || document.querySelector('dialog.sm-pay-dialog[open]')) return;
    const yearInput=panel.querySelector('[data-pay-year-input]');
    if(!button.dataset.payYear && yearInput && (!yearInput.value || !yearInput.reportValidity())) {yearInput.focus();return;}
    const year=Number(button.dataset.payYear || yearInput?.value || ctx.year);
    if(!validYear(year)) return;
    const book=ctx.company.annualPayTables||{};
    const dialog=document.createElement('dialog');
    dialog.className='sm-pay-dialog';dialog.setAttribute('aria-labelledby','sm-pay-editor-title');
    dialog.innerHTML=`<form><h2 id="sm-pay-editor-title">${year} 年${kind==='bonus'?'年終級距':'調薪'} · ${esc(ctx.company.name)}</h2>${kind==='bonus'?bonusFields(ctx,book,year):raiseFields(book,year)}<div class="sm-footer"><span role="alert"></span><button type="button" data-pay-cancel>取消</button><button type="submit">儲存</button></div></form>`;
    const form=dialog.querySelector('form');
    form.addEventListener('submit',event=>{
      event.preventDefault();event.stopPropagation();
      if(!form.reportValidity()) return;
      try {
        const next=collect(form,kind,book,year);
        if(!panel.isConnected || contexts.get(kind)!==ctx || !ctx.save(next)) throw Error('資料未儲存。請確認帳本及公司後再試一次。');
        dialog.close(); panel.outerHTML=render(kind,ctx);
        document.querySelector(`[data-pay-page="${kind}"] [data-pay-edit]`)?.focus();
      } catch(err) {dialog.querySelector('[role=alert]').textContent=err.message;}
    });
    dialog.querySelector('[data-pay-cancel]').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{dialog.remove();if(button.isConnected)button.focus();},{once:true});
    document.body.append(dialog);dialog.showModal();
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-pay-edit]');
    if(button){event.preventDefault();openEditor(button);}
  });
  root.SalaryMatePayTables=Object.freeze({render,estimate});
})(globalThis);

// Shared by the 6.0 and 7.0 views, including the offline HTML build.
(function (root) {
  'use strict';
  const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const zero = () => ({qty: 0, costNative: 0, costTwd: 0});

  function addTotals(left, right) {
    return {
      qty: left.qty + right.qty,
      costNative: left.costNative + right.costNative,
      costTwd: left.costTwd + right.costTwd
    };
  }

  // Each purchase moves to the selling stack once between splits. Save the
  // newer lots' sums so selling a large lot never subtracts away a small one.
  class LotQueue {
    constructor() {
      this.incoming = [];
      this.incomingTotals = zero();
      this.forSale = [];
    }

    add(lot) {
      this.incoming.push(lot);
      this.incomingTotals = addTotals(this.incomingTotals, lot);
    }

    sell(quantity) {
      let costTwd = 0;
      while (quantity > 1e-8) {
        if (!this.forSale.length) {
          if (!this.incoming.length) break;
          let after = zero();
          while (this.incoming.length) {
            const lot = this.incoming.pop();
            this.forSale.push({lot, after});
            after = addTotals(lot, after);
          }
          this.incomingTotals = zero();
        }
        const {lot} = this.forSale[this.forSale.length - 1];
        const used = Math.min(quantity, lot.qty);
        const fraction = used / lot.qty;
        const cost = lot.costTwd * fraction;
        costTwd += cost;
        lot.qty -= used;
        lot.costNative -= lot.costNative * fraction;
        lot.costTwd -= cost;
        quantity -= used;
        if (lot.qty <= 1e-8) this.forSale.pop();
      }
      return costTwd;
    }

    totals() {
      const head = this.forSale[this.forSale.length - 1];
      return head ? addTotals(addTotals(head.lot, head.after), this.incomingTotals) : this.incomingTotals;
    }

    ordered() {
      return this.forSale.slice().reverse().map(entry => entry.lot).concat(this.incoming);
    }

    split(ratio) {
      const lots = this.ordered();
      this.forSale = [];
      this.incoming = [];
      this.incomingTotals = zero();
      for (const lot of lots) {
        lot.qty *= ratio;
        this.add(lot);
      }
      return this.incomingTotals.qty;
    }
  }

  function calculate(state, year) {
    const p = state.stockPortfolio || { assets: [], transactions: [] };
    const posMap = new Map();
    const books = new Map();
    for (const a of p.assets) {
      books.set(a.id, new LotQueue());
      posMap.set(a.id, {
        asset: a,
        quantity: 0,
        costNative: 0,
        costTwd: 0,
        realizedTwd: 0,
        yearRealizedTwd: 0,
        dividendsTwd: 0,
        yearDividendsTwd: 0
      });
    }
    const ordered = [...p.transactions].sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')));
    const events = [];

    for (const t of ordered) {
      const s = posMap.get(t.assetId);
      if (!s) continue;
      const book = books.get(t.assetId);
      const fx = num(t.fx || (s.asset.currency === 'USD' ? 32.1 : 1));
      const inYear = String(t.date).slice(0, 4) === String(year);
      let realized = 0;
      let divTwd = 0;

      if (t.type === 'buy' || t.type === 'opening') {
        const costNative = num(t.quantity) * num(t.price) + num(t.fee) + num(t.tax);
        const costTwd = costNative * fx;
        book.add({ qty: num(t.quantity), costNative, costTwd, date: t.date });
        s.quantity += num(t.quantity);
        s.costNative += costNative;
        s.costTwd += costTwd;
      } else if (t.type === 'sell') {
        const matchedCostTwd = book.sell(Math.min(num(t.quantity), s.quantity));
        const proceedsTwd = (num(t.quantity) * num(t.price) - num(t.fee) - num(t.tax)) * fx;
        realized = proceedsTwd - matchedCostTwd;
        s.realizedTwd += realized;
        if (inYear) s.yearRealizedTwd += realized;
        const remaining = book.totals();
        s.quantity = remaining.qty;
        s.costNative = remaining.costNative;
        s.costTwd = remaining.costTwd;
      } else if (t.type === 'dividend') {
        divTwd = (num(t.amount) - num(t.fee) - num(t.tax)) * fx;
        s.dividendsTwd += divTwd;
        if (inYear) s.yearDividendsTwd += divTwd;
      } else if (t.type === 'split' && num(t.quantity) > 0) {
        s.quantity = book.split(num(t.quantity));
      }
      events.push({ ...t, asset: s.asset, realized, divTwd, balance: s.quantity });
    }

    const holdings = [...posMap.values()].map(s => {
      const a = s.asset;
      const fx = num(a.quoteFx || (a.currency === 'USD' ? 32.1 : 1));
      const price = a.quotePrice != null ? num(a.quotePrice) : (s.quantity > 0 ? s.costNative / s.quantity : 0);
      const marketValueTwd = s.quantity * price * fx;
      const unrealizedTwd = marketValueTwd - s.costTwd;
      const roiPct = s.costTwd > 0 ? (unrealizedTwd / s.costTwd) * 100 : 0;
      const avgCost = s.quantity > 0 ? s.costNative / s.quantity : 0;
      return { ...s, lots: books.get(a.id).ordered(), avgCost, price, fx, marketValueTwd, unrealizedTwd, roiPct };
    });

    const totalMarketValueTwd = holdings.reduce((s, h) => s + h.marketValueTwd, 0);
    const totalCostTwd = holdings.reduce((s, h) => s + h.costTwd, 0);
    const totalUnrealizedTwd = totalMarketValueTwd - totalCostTwd;
    const totalRoiPct = totalCostTwd > 0 ? (totalUnrealizedTwd / totalCostTwd) * 100 : 0;
    const yearRealizedTwd = holdings.reduce((s, h) => s + h.yearRealizedTwd, 0);
    const yearStockDivTwd = holdings.reduce((s, h) => s + h.yearDividendsTwd, 0);
    const yearExtraPassiveTwd = state.investmentRecords
      .filter(r => String(r.date).slice(0, 4) === String(year))
      .reduce((s, r) => s + num(r.amount), 0);

    return {
      holdings,
      events: events.reverse(),
      totalMarketValueTwd,
      totalCostTwd,
      totalUnrealizedTwd,
      totalRoiPct,
      yearRealizedTwd,
      yearStockDivTwd,
      yearExtraPassiveTwd,
      totalYearPassiveTwd: yearStockDivTwd + yearExtraPassiveTwd
    };
  }

  root.SalaryMatePortfolio = Object.freeze({calculate});
})(globalThis);

/* SalaryMate v7.6 行情與配息引擎（7.0、6.0、5.0 三個介面共用）
   ・股價：鉅亨網報價（台股上市櫃與 ETF、美股、匯率）。查不到時改用 FinMind 收盤價，台股上市再退到證交所
   ・交易時段：休市日來自智慧分析的日曆（內建＋證交所開休市表＋政府日曆＋指數確認的臨時休市）
   ・配息：台股用 FinMind 股利政策＋證交所除權除息預告表；美股先問 SalaryMate 行情服務，
     沒有的話用 FinMind 調整後收盤價推算除息；都查不到時用自己記過的配息紀錄推估
   ・只會傳送股票代號，不會傳送持股、成本、帳戶等資料；查詢結果只存在這台裝置 */
(function (root) {
  'use strict';

  var VERSION = '7.6.1';
  var PREFS_KEY = 'salarymate_market_prefs';
  var CACHE_KEY = 'salarymate_market_cache';
  var DAY = 86400000;
  var CNYES = 'https://ws.api.cnyes.com/ws/api/v1/quote/quotes/';
  var FINMIND = 'https://api.finmindtrade.com/api/v4/data';
  var TWSE = 'https://www.twse.com.tw/rwd/zh';
  var ERAPI = 'https://open.er-api.com/v6/latest/USD';
  var FXCDN = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json';
  var SERVICE = 'https://salarymate.sparcgx2420.chatgpt.site/api/stocks/portable/';
  var FX_CODES = ['USD', 'JPY', 'HKD', 'EUR'];
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var PRIVACY = '更新時只把股票代號傳給鉅亨網、FinMind、證交所與 SalaryMate 行情服務查詢行情與配息；持股數量、成本和帳戶都不會傳出。';

  /* ---------- 小工具 ---------- */
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function round(x, d) { var f = Math.pow(10, d == null ? 2 : d); return Math.round(num(x) * f) / f; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { root.localStorage.removeItem(k); } catch (e) { /* 忽略 */ } }
  function readJson(k) { try { var v = JSON.parse(lsGet(k) || 'null'); return isObj(v) ? v : {}; } catch (e) { return {}; } }
  function okDate(s) { s = String(s || '').slice(0, 10); return DATE_RE.test(s) ? s : ''; }
  function isoUTC(ms) { var d = new Date(ms); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(iso, n) { return isoUTC(Date.parse(iso + 'T00:00:00Z') + n * DAY); }
  function addMonths(iso, n) {
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + n, d = +iso.slice(8, 10);
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + pad(m + 1) + '-' + pad(Math.min(d, last));
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY); }
  function rocToIso(s) {
    var m = /(\d{2,3})\D+(\d{1,2})\D+(\d{1,2})/.exec(String(s || ''));
    if (!m) return '';
    var iso = (+m[1] + 1911) + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    return DATE_RE.test(iso) ? iso : '';
  }
  function cleanSymbol(s) { return String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ''); }
  function marketOf(a) { return a && a.market === 'US' ? 'US' : (a && a.market === 'TW' ? 'TW' : 'OTHER'); }
  function keyOf(a) { return marketOf(a) + ':' + cleanSymbol(a && a.symbol); }
  function validSymbol(market, s) { return market === 'TW' ? /^[0-9A-Z]{4,6}$/.test(s) : (market === 'US' ? /^[A-Z][A-Z0-9.\-\/]{0,9}$/.test(s) : false); }
  function cnyesId(market, s) { return market === 'TW' ? 'TWS:' + s + ':STOCK' : 'USS:' + s.replace(/[\-\/]/g, '.') + ':STOCK'; }
  function plainUs(s) { return String(s).replace(/[.\-\/]/g, ''); }

  /* ---------- 時區與交易時段 ---------- */
  var fmts = {};
  function zoned(date, tz) {
    var f = fmts[tz];
    if (!f) {
      f = fmts[tz] = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
      });
    }
    var o = {};
    f.formatToParts(date).forEach(function (p) { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, hh: (+o.hour) % 24, mm: +o.minute, ss: +o.second,
      wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
  }
  function zYmd(z) { return z.y + '-' + pad(z.m) + '-' + pad(z.d); }
  function zHms(z) { return pad(z.hh) + ':' + pad(z.mm) + ':' + pad(z.ss); }
  function today(now) { return zYmd(zoned(now || new Date(), 'Asia/Taipei')); }
  function twTime(ms) { var z = zoned(new Date(ms), 'Asia/Taipei'); return zYmd(z) + ' ' + zHms(z); }
  /* 某時區的「當地時間」換成 UTC 毫秒 */
  function wallToUtc(iso, minutes, tz) {
    var guess = Date.parse(iso + 'T00:00:00Z') + minutes * 60000;
    var z = zoned(new Date(guess), tz);
    var seen = Date.UTC(z.y, z.m - 1, z.d, z.hh, z.mm);
    return guess - (seen - guess);
  }

  var SESSIONS = {
    TW: { tz: 'Asia/Taipei', open: 540, close: 810, name: '台股' },
    US: { tz: 'America/New_York', open: 570, close: 960, name: '美股' }
  };
  var STATE_LABEL = { open: '盤中', pre: '尚未開盤', closed: '已收盤', weekend: '休市', holiday: '休市' };

  /* 休市日、提早收盤：交給智慧分析的日曆（沒有載入或沒有那一年的資料時回傳 null） */
  function dayInfo(market, iso) {
    var SI = root.SalaryMateInsights;
    if (!SI || typeof SI.dayInfo !== 'function') return null;
    try { return SI.dayInfo(market, iso); } catch (e) { return null; }
  }
  function closeMinutes(s, info) {
    var m = info && /^(\d{2}):(\d{2})$/.exec(info.early || '');
    return m ? (+m[1]) * 60 + (+m[2]) : s.close;
  }
  function session(market, now, lastQuoteIso) {
    var s = SESSIONS[market];
    if (!s) return null;
    now = now || new Date();
    var z = zoned(now, s.tz), mins = z.hh * 60 + z.mm, weekday = z.wd >= 1 && z.wd <= 5;
    var date = zYmd(z), info = weekday ? dayInfo(market, date) : null, close = closeMinutes(s, info);
    var state = !weekday ? 'weekend' : (info && info.closed ? 'holiday' : (mins < s.open ? 'pre' : (mins < close ? 'open' : 'closed')));
    /* 平日卻一直拿到前幾天的報價：多半是國定假日休市 */
    if (state === 'open' && lastQuoteIso && mins > s.open + 30) {
      var qd = zYmd(zoned(new Date(lastQuoteIso), s.tz));
      if (qd < date) state = 'holiday';
    }
    return {
      market: market, state: state, open: state === 'open',
      settling: weekday && state !== 'holiday' && mins >= close && mins < close + 10,
      date: date, label: s.name + STATE_LABEL[state], early: info && info.early ? info.early : ''
    };
  }
  function clock(now, latest) {
    latest = latest || {};
    return { TW: session('TW', now, latest.TW), US: session('US', now, latest.US) };
  }
  /* 最近一次收盤的時間（UTC 毫秒） */
  function lastClose(market, now) {
    var s = SESSIONS[market];
    now = now || new Date();
    var z = zoned(now, s.tz), date = zYmd(z), mins = z.hh * 60 + z.mm;
    for (var i = 0; i < 16; i++) {
      var d = addDays(date, -i), wd = new Date(d + 'T00:00:00Z').getUTCDay();
      if (wd === 0 || wd === 6) continue;
      var info = dayInfo(market, d), close = closeMinutes(s, info);
      if (info && info.closed) continue;
      if (i === 0 && mins < close) continue;
      return wallToUtc(d, close, s.tz);
    }
    return 0;
  }

  /* ---------- 偏好設定（每台裝置各自保存，備份時一起匯出） ---------- */
  var DEFAULTS = { auto: true, interval: 60, method: 'lastYear', nhi: true, nhiRate: 2.11, nhiMin: 20000, remitFee: 10, usTax: 30 };
  function clamp(x, lo, hi, dflt) { var n = Number(x); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; }
  function cleanPlan(p) {
    if (!isObj(p)) return null;
    var per = [0, 1, 2, 4, 12].indexOf(Number(p.perYear)) >= 0 ? Number(p.perYear) : 0;
    var share = clamp(p.perShare, 0, 1e6, NaN);
    if (!isFinite(share)) return null;
    var start = clamp(p.startMonth, 1, 12, 0) | 0;
    return { perShare: round(share, 6), perYear: per, startMonth: start || null };
  }
  function prefs() {
    var v = readJson(PREFS_KEY), out = {};
    Object.keys(DEFAULTS).forEach(function (k) { out[k] = DEFAULTS[k]; });
    out.auto = v.auto !== false;
    out.interval = [30, 60, 300].indexOf(Number(v.interval)) >= 0 ? Number(v.interval) : DEFAULTS.interval;
    out.method = ['lastYear', 'latest', 'average'].indexOf(v.method) >= 0 ? v.method : DEFAULTS.method;
    out.nhi = v.nhi !== false;
    out.nhiRate = clamp(v.nhiRate, 0, 10, DEFAULTS.nhiRate);
    out.nhiMin = clamp(v.nhiMin, 0, 1e7, DEFAULTS.nhiMin);
    out.remitFee = clamp(v.remitFee, 0, 1000, DEFAULTS.remitFee);
    out.usTax = clamp(v.usTax, 0, 100, DEFAULTS.usTax);
    out.plans = {};
    if (isObj(v.plans)) Object.keys(v.plans).forEach(function (k) { var p = cleanPlan(v.plans[k]); if (p) out.plans[k] = p; });
    return out;
  }
  function savePrefs(p) {
    var keep = {};
    Object.keys(DEFAULTS).forEach(function (k) { keep[k] = p[k]; });
    keep.plans = p.plans || {};
    lsSet(PREFS_KEY, JSON.stringify(keep));
  }
  function setPrefs(patch) {
    var p = prefs();
    Object.keys(patch || {}).forEach(function (k) { if (k !== 'plans' && Object.prototype.hasOwnProperty.call(DEFAULTS, k)) p[k] = patch[k]; });
    savePrefs(p);
    return prefs();
  }
  function setPlan(key, plan) {
    var p = prefs(), clean = plan ? cleanPlan(plan) : null;
    if (clean) p.plans[key] = clean; else delete p.plans[key];
    savePrefs(p);
    return clean;
  }
  /* 備份用：計算設定與各檔自訂預估（不含自動更新開關這類裝置設定） */
  function exportSettings() {
    var p = prefs();
    return { method: p.method, nhi: p.nhi, nhiRate: p.nhiRate, nhiMin: p.nhiMin, remitFee: p.remitFee, usTax: p.usTax, plans: p.plans };
  }
  function importSettings(obj, replace) {
    if (!isObj(obj)) return;
    var p = prefs();
    ['method', 'nhi', 'nhiRate', 'nhiMin', 'remitFee', 'usTax'].forEach(function (k) { if (obj[k] != null) p[k] = obj[k]; });
    if (replace) p.plans = {};
    if (isObj(obj.plans)) Object.keys(obj.plans).forEach(function (k) { var c = cleanPlan(obj.plans[k]); if (c) p.plans[k] = c; });
    savePrefs(p);
  }
  /* 清空全部資料時：刪掉快取與自訂預估，保留自動更新這類裝置設定 */
  function clearData() {
    lsDel(CACHE_KEY);
    var p = prefs();
    p.plans = {};
    savePrefs(p);
    /* 智慧分析的日曆與歷史收盤快取一起清掉 */
    if (root.SalaryMateInsights) root.SalaryMateInsights.clearData();
  }

  /* ---------- 快取 ---------- */
  function cache() { return readJson(CACHE_KEY); }
  function saveCache(c) {
    if (isObj(c.div)) {
      var keys = Object.keys(c.div);
      if (keys.length > 80) keys.sort(function (a, b) { return num(c.div[a].at) - num(c.div[b].at); }).slice(0, keys.length - 80).forEach(function (k) { delete c.div[k]; });
    }
    if (!lsSet(CACHE_KEY, JSON.stringify(c))) lsDel(CACHE_KEY);
  }

  /* ---------- 網路 ---------- */
  function marketError(msg, code) { var e = new Error(msg); e.code = code || 'market'; return e; }
  function offline() { return root.navigator && root.navigator.onLine === false; }
  function getJson(url, ms, signal) {
    var c = new AbortController();
    var timer = setTimeout(function () { c.abort(); }, ms || 12000);
    var onAbort = function () { c.abort(); };
    if (signal) {
      if (signal.aborted) c.abort();
      else signal.addEventListener('abort', onAbort);
    }
    return fetch(url, { method: 'GET', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: c.signal })
      .then(function (r) {
        if (!r.ok) throw marketError('HTTP ' + r.status, 'http');
        return r.json();
      })
      .finally(function () { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); });
  }
  function postJson(url, body, ms, signal) {
    var c = new AbortController();
    var timer = setTimeout(function () { c.abort(); }, ms || 12000);
    var onAbort = function () { c.abort(); };
    if (signal) { if (signal.aborted) c.abort(); else signal.addEventListener('abort', onAbort); }
    return fetch(url, { method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: c.signal })
      .then(function (r) { if (!r.ok) throw marketError('HTTP ' + r.status, 'http'); return r.json(); })
      .finally(function () { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); });
  }
  /* 同時最多 n 個請求，避免一次對外送出太多 */
  function pool(items, n, fn) {
    var i = 0;
    var worker = function () {
      if (i >= items.length) return Promise.resolve();
      var item = items[i++];
      return Promise.resolve().then(function () { return fn(item); }).catch(function () { /* 個別失敗由 fn 記錄 */ }).then(worker);
    };
    var runners = [];
    for (var k = 0; k < Math.min(n, items.length); k++) runners.push(worker());
    return Promise.all(runners);
  }

  /* ---------- 股價 ---------- */
  function quoteRecord(x, f) {
    var now = f.now || new Date();
    var ms = f.time ? +f.time : 0;
    var s = session(x.market, now);
    var date = f.date || (ms ? zYmd(zoned(new Date(ms), SESSIONS[x.market].tz)) : today(now));
    var live = Boolean(ms) && s && s.open && date === s.date;
    return {
      key: x.key, market: x.market, symbol: x.symbol,
      currency: x.market === 'TW' ? 'TWD' : 'USD',
      name: String(f.name || ''),
      price: round(f.price, 4),
      change: round(f.change, 4),
      changePct: round(f.changePct, 2),
      high: f.high > 0 ? round(f.high, 4) : null,
      low: f.low > 0 ? round(f.low, 4) : null,
      date: date,
      time: ms ? new Date(ms).toISOString() : '',
      providerTime: ms ? twTime(ms) : date + ' 收盤',
      kind: live ? 'live' : 'close',
      source: f.source
    };
  }
  function parseCnyes(j, wanted, out, now) {
    var rows = j && Array.isArray(j.data) ? j.data : [];
    var usPlain = {};
    wanted.forEach(function (x) { if (x.market === 'US') usPlain[plainUs(x.symbol)] = x; });
    rows.forEach(function (d) {
      if (!isObj(d)) return;
      var id = String(d['0'] || d['800013'] || '');
      var m = /^(TWS|USS):([^:]+):STOCK$/.exec(id);
      if (m) {
        var x = m[1] === 'TWS' ? wanted.get('TW:' + m[2]) : usPlain[plainUs(m[2])];
        var price = num(d['6']);
        if (!x || !(price > 0)) return;
        var change = num(d['11']), prev = price - change;
        out.quotes[x.key] = quoteRecord(x, {
          now: now, price: price, change: change,
          changePct: d['56'] != null ? num(d['56']) : (prev > 0 ? change / prev * 100 : 0),
          high: num(d['12']), low: num(d['13']), time: num(d['200007']) * 1000,
          name: d['200009'], source: '鉅亨網'
        });
        return;
      }
      m = /^FX:([A-Z]{3})TWD:FOREX$/.exec(id);
      if (m && num(d['6']) > 0) {
        var t = num(d['200007']) * 1000;
        out.fx[m[1]] = { rate: round(d['6'], 6), time: t ? new Date(t).toISOString() : out.fetchedAt, source: '鉅亨網' };
      }
    });
  }
  function finmindQuote(x, now, signal) {
    var start = addDays(today(now), -14);
    var ds = x.market === 'TW' ? 'TaiwanStockPrice' : 'USStockPrice';
    var sym = x.market === 'US' ? x.symbol.replace(/[.\/]/g, '-') : x.symbol;
    return getJson(FINMIND + '?dataset=' + ds + '&data_id=' + encodeURIComponent(sym) + '&start_date=' + start, 12000, signal).then(function (j) {
      var rows = j && Array.isArray(j.data) ? j.data.filter(isObj).slice() : [];
      rows.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var last = rows[rows.length - 1], prevRow = rows[rows.length - 2];
      if (!last) return null;
      var close = num(x.market === 'TW' ? last.close : last.Close);
      if (!(close > 0) || !okDate(last.date)) return null;
      var change = x.market === 'TW' ? num(last.spread) : (prevRow ? close - num(prevRow.Close) : 0);
      var prev = close - change;
      return quoteRecord(x, { now: now, price: close, change: change, changePct: prev > 0 ? change / prev * 100 : 0,
        high: num(last.max || last.High), low: num(last.min || last.Low), date: okDate(last.date), source: 'FinMind' });
    });
  }
  function twseQuote(x, now, signal) {
    var t = today(now);
    var tryMonth = function (back) {
      var ym = addMonths(t.slice(0, 8) + '01', -back);
      return getJson(TWSE + '/afterTrading/STOCK_DAY?date=' + ym.replace(/-/g, '') + '&stockNo=' + encodeURIComponent(x.symbol) + '&response=json', 12000, signal).then(function (j) {
        var rows = j && j.stat === 'OK' && Array.isArray(j.data) ? j.data : [];
        for (var i = rows.length - 1; i >= 0; i--) {
          var r = rows[i], date = rocToIso(r[0]), close = num(String(r[6]).replace(/,/g, ''));
          if (date && close > 0) {
            var change = num(String(r[7]).replace(/[,X+\s]/g, ''));
            return quoteRecord(x, { now: now, price: close, change: change, changePct: close - change > 0 ? change / (close - change) * 100 : 0,
              high: num(String(r[4]).replace(/,/g, '')), low: num(String(r[5]).replace(/,/g, '')), date: date, source: '證交所' });
          }
        }
        if (back < 1) return tryMonth(back + 1);
        return null;
      });
    };
    return tryMonth(0);
  }
  function fxFallback(out, codes, signal) {
    var fill = function (rates, twd, time, source, lower) {
      codes.forEach(function (c) {
        if (out.fx[c]) return;
        var v = c === 'USD' ? 1 : num(rates[lower ? c.toLowerCase() : c]);
        if (twd > 0 && v > 0) out.fx[c] = { rate: round(twd / v, 6), time: time, source: source };
      });
    };
    return getJson(ERAPI, 10000, signal).then(function (j) {
      var r = j && isObj(j.rates) ? j.rates : {};
      fill(r, num(r.TWD), new Date(num(j && j.time_last_update_unix) * 1000 || Date.now()).toISOString(), 'ExchangeRate-API', false);
    }).catch(function () { /* 換下一個來源 */ }).then(function () {
      if (codes.every(function (c) { return out.fx[c]; })) return null;
      return getJson(FXCDN, 10000, signal).then(function (j) {
        var u = j && isObj(j.usd) ? j.usd : {};
        fill(u, num(u.twd), okDate(j && j.date) ? j.date + 'T00:00:00Z' : new Date().toISOString(), 'currency-api', true);
      });
    });
  }

  /* 5.0（v5.3.2）設成「手動維護價格」的標的與基金：三個介面都不自動查詢股價 */
  function held(a) {
    if (!isObj(a)) return false;
    if (a.priceUpdateMode === 'manual') return true;
    return (a.typeOverride || (isObj(a.marketInfo) ? a.marketInfo.instrumentType : '')) === 'fund';
  }

  /* 查詢 assets 裡台股、美股的最新價格與需要的匯率。不會修改資料 */
  function fetchQuotes(assets, opts) {
    opts = opts || {};
    var now = opts.now ? new Date(opts.now) : new Date();
    var out = { fetchedAt: new Date().toISOString(), quotes: {}, fx: {}, errors: [], skipped: [] };
    if (offline()) return Promise.reject(marketError('目前離線，價格維持不變。', 'offline'));
    var wanted = new Map(), currencies = [];
    (assets || []).forEach(function (a) {
      if (!isObj(a)) return;
      var market = marketOf(a), sym = cleanSymbol(a.symbol);
      if (market === 'OTHER') { out.skipped.push({ key: market + ':' + sym, symbol: sym, message: '其他市場標的請手動輸入價格' }); return; }
      if (held(a)) { out.skipped.push({ key: market + ':' + sym, symbol: sym, message: a.priceUpdateMode === 'manual' ? '在 5.0 設成手動維護，不自動更新' : '基金請手動更新淨值' }); return; }
      if (!validSymbol(market, sym)) { out.skipped.push({ key: market + ':' + sym, symbol: sym, message: '代號格式無法自動查詢' }); return; }
      wanted.set(market + ':' + sym, { key: market + ':' + sym, market: market, symbol: sym });
      var cur = String(a.currency || '');
      if (cur && cur !== 'TWD' && FX_CODES.indexOf(cur) >= 0 && currencies.indexOf(cur) < 0) currencies.push(cur);
    });
    var list = Array.from(wanted.values());
    if (!list.length) return Promise.resolve(out);
    var ids = list.map(function (x) { return cnyesId(x.market, x.symbol); })
      .concat(currencies.map(function (c) { return 'FX:' + c + 'TWD:FOREX'; }));
    var chunks = [];
    for (var i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
    var cnyesError = null;
    return chunks.reduce(function (p, chunk) {
      return p.then(function () {
        return getJson(CNYES + chunk.join(',') + '?column=G', 10000, opts.signal)
          .then(function (j) { parseCnyes(j, wanted, out, now); })
          .catch(function (e) { cnyesError = e; });
      });
    }, Promise.resolve()).then(function () {
      var missing = list.filter(function (x) { return !out.quotes[x.key]; });
      return pool(missing, 3, function (x) {
        return finmindQuote(x, now, opts.signal).catch(function () { return null; }).then(function (q) {
          if (q) return q;
          return x.market === 'TW' ? twseQuote(x, now, opts.signal).catch(function () { return null; }) : null;
        }).then(function (q) {
          if (q) out.quotes[x.key] = q;
          else out.errors.push({ key: x.key, symbol: x.symbol, message: x.symbol + ' 查不到報價' + (cnyesError ? '（連線失敗）' : '，請確認代號') });
        });
      });
    }).then(function () {
      var missingFx = currencies.filter(function (c) { return !out.fx[c]; });
      if (!missingFx.length) return null;
      return fxFallback(out, missingFx, opts.signal).catch(function () { return null; }).then(function () {
        missingFx.filter(function (c) { return !out.fx[c]; }).forEach(function (c) {
          out.errors.push({ key: 'FX:' + c, symbol: c, message: c + ' 匯率查詢失敗，沿用原本的匯率' });
        });
      });
    }).then(function () {
      if (!Object.keys(out.quotes).length && list.length) {
        throw marketError(cnyesError ? '連不上報價服務，請確認網路後再試，價格維持不變。' : '這次沒有查到任何報價，請確認代號，價格維持不變。', 'empty');
      }
      return out;
    });
  }

  /* 把查到的報價寫進標的（6.0/7.0 與 5.0 的欄位名稱相同）。
     auto=true：當天手動改過的價格不覆蓋 */
  function applyQuotes(assets, result, opts) {
    opts = opts || {};
    var t = today(opts.now ? new Date(opts.now) : new Date());
    var res = { updated: [], changed: [], kept: [], errors: [], held: [] };
    (assets || []).forEach(function (a) {
      if (!isObj(a)) return;
      var market = marketOf(a);
      if (market === 'OTHER') return;
      if (held(a)) { res.held.push(a.id); return; }
      var key = keyOf(a), q = result && result.quotes ? result.quotes[key] : null;
      if (!q) return;
      var cur = a.currency || q.currency;
      if (cur !== q.currency) { res.errors.push({ id: a.id, symbol: a.symbol, message: a.symbol + ' 的幣別是 ' + cur + '，報價是 ' + q.currency + '，沒有更新' }); return; }
      if (opts.auto && a.quoteMode !== 'auto' && a.quoteDate === t) { res.kept.push(a.id); return; }
      if (a.quoteMode === 'auto' && okDate(a.quoteDate) && q.date < a.quoteDate) { res.kept.push(a.id); return; }
      var fx = 1, fxDate = q.date;
      if (cur !== 'TWD') {
        var f = result.fx ? result.fx[cur] : null;
        fx = f && f.rate > 0 ? f.rate : num(a.quoteFx);
        fxDate = f ? today(new Date(f.time)) : String(a.quoteFxDate || q.date);
        if (!(fx > 0)) { res.errors.push({ id: a.id, symbol: a.symbol, message: a.symbol + ' 缺少匯率，沒有更新' }); return; }
      }
      var before = a.quotePrice == null ? null : num(a.quotePrice);
      a.quotePrice = q.price;
      a.quoteChange = q.change;
      a.quoteChangePercent = q.changePct;
      a.quoteDate = q.date;
      a.quoteFx = cur === 'TWD' ? 1 : round(fx, 6);
      a.quoteFxDate = fxDate;
      a.quoteSource = q.source + (/[A-Za-z]$/.test(q.source) ? ' ' : '') + (q.kind === 'live' ? '盤中' : '收盤');
      a.quoteProviderTime = q.providerTime;
      a.quoteCheckedAt = result.fetchedAt;
      a.quoteMode = 'auto';
      /* 5.0（v5.3.2）用來判斷「盤中報價／收盤資料」的欄位 */
      a.quoteMarketAt = q.kind === 'live' && q.time ? q.time : '';
      a.quotePriceKind = q.kind === 'live' ? 'latest' : 'close';
      a.quoteDataState = 'latest';
      if (!String(a.name || '').trim() && q.name) a.name = q.name;
      res.updated.push(a.id);
      if (before !== q.price) res.changed.push({ id: a.id, dir: before == null ? 0 : (q.price > before ? 1 : -1) });
    });
    return res;
  }

  /* 給畫面用的價格說明：盤中 13:25、收盤 11/27、手動 11/26 */
  function quoteLabel(a, now) {
    if (!isObj(a) || a.quotePrice == null || a.quotePrice === '') return { tone: 'none', text: '尚未設定價格', title: '' };
    var d = okDate(a.quoteDate), md = d ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : '';
    if (a.priceUpdateMode === 'manual') return { tone: 'manual', text: '手動維護' + (md ? ' ' + md : ''), title: '在 5.0 設成手動維護價格，不會自動更新' + (d ? '（價格日期 ' + d + '）' : '') };
    if (a.quoteMode !== 'auto') return { tone: 'manual', text: '手動' + (md ? ' ' + md : ''), title: '手動輸入的價格' + (d ? '（' + d + '）' : '') };
    var src = String(a.quoteSource || '').replace(/盤中|收盤/g, '').trim();
    var pt = String(a.quoteProviderTime || ''), market = marketOf(a);
    var s = SESSIONS[market] ? session(market, now) : null;
    /* 5.0（v5.3.2）抓的價格用 quotePriceKind／quoteMarketAt 標示是不是盤中成交 */
    var intraday = a.quotePriceKind ? a.quotePriceKind === 'latest' : /盤中/.test(String(a.quoteSource || ''));
    var live = intraday && s && s.open && d === s.date;
    var at = Date.parse(a.quoteMarketAt || '');
    var hm = isFinite(at) && SESSIONS[market] ? (function (z) { return [pad(z.hh) + ':' + pad(z.mm)]; })(zoned(new Date(at), SESSIONS[market].tz)) : /\d{2}:\d{2}/.exec(pt);
    if (live) return { tone: 'live', text: '盤中 ' + (hm ? hm[0] : ''), title: src + ' 盤中報價，' + (pt || (hm ? hm[0] : '')) };
    return { tone: 'close', text: '收盤 ' + md, title: src + ' 收盤價' + (pt ? '，' + pt : '') + (market === 'US' ? '（美東交易日）' : '') };
  }

  /* 查一個代號的名稱、最新價格、今日漲跌與匯率（新增標的時自動帶入）。
     鉅亨網查不到就改用 FinMind／證交所收盤價；美股一併查美元匯率。回傳的 result 可直接交給 applyQuotes */
  function lookup(market, symbol, signal) {
    var sym = cleanSymbol(symbol);
    if (!validSymbol(market, sym)) return Promise.resolve(null);
    if (offline()) return Promise.reject(marketError('目前離線', 'offline'));
    var now = new Date(), x = { key: market + ':' + sym, market: market, symbol: sym };
    var wanted = new Map([[x.key, x]]);
    var out = { fetchedAt: new Date().toISOString(), quotes: {}, fx: {}, errors: [], skipped: [] };
    var kind = '', reached = false;
    var ids = [cnyesId(market, sym)].concat(market === 'US' ? ['FX:USDTWD:FOREX'] : []);
    return getJson(CNYES + ids.join(',') + '?column=G', 8000, signal).then(function (j) {
      reached = true;
      parseCnyes(j, wanted, out, now);
      (j && Array.isArray(j.data) ? j.data : []).forEach(function (d) {
        if (isObj(d) && /:STOCK$/.test(String(d['0'] || d['800013'] || ''))) kind = String(d['200061'] || '') === 'ETF' ? 'etf' : 'stock';
      });
    }).catch(function (e) { if (signal && signal.aborted) throw e; }).then(function () {
      if (out.quotes[x.key]) return null;
      return finmindQuote(x, now, signal).catch(function () { return null; }).then(function (q) {
        if (!q && market === 'TW') return twseQuote(x, now, signal).catch(function () { return null; });
        return q;
      }).then(function (q) { if (q) out.quotes[x.key] = q; });
    }).then(function () {
      if (market !== 'US' || out.fx.USD) return null;
      return fxFallback(out, ['USD'], signal).catch(function () { return null; });
    }).then(function () {
      var q = out.quotes[x.key];
      if (!q) { if (!reached) throw marketError('連不上報價服務', 'network'); return null; }
      var fx = market === 'US' ? out.fx.USD || null : { rate: 1, time: out.fetchedAt, source: '' };
      return {
        market: market, symbol: sym, name: q.name, price: q.price, change: q.change, changePct: q.changePct,
        currency: q.currency, kind: kind || 'stock', date: q.date, quoteKind: q.kind, source: q.source, providerTime: q.providerTime,
        fx: fx ? fx.rate : 0, fxSource: fx ? fx.source : '', fxTime: fx ? fx.time : '', result: out, key: x.key
      };
    });
  }

  /* ---------- 配息資料 ---------- */
  function parseFinmindDividends(rows) {
    return (Array.isArray(rows) ? rows : []).map(function (r) {
      if (!isObj(r)) return null;
      var cash = round(num(r.CashEarningsDistribution) + num(r.CashStatutorySurplus), 6);
      var stock = round(num(r.StockEarningsDistribution) + num(r.StockStatutorySurplus), 6);
      var exDate = okDate(r.CashExDividendTradingDate) || okDate(r.StockExDividendTradingDate);
      if (!(cash > 0 || stock > 0) || !exDate) return null;
      return { exDate: exDate, payDate: okDate(r.CashDividendPaymentDate), cash: cash, stock: stock, label: String(r.year || ''), src: 'FinMind' };
    }).filter(Boolean).sort(function (a, b) { return a.exDate.localeCompare(b.exDate); });
  }
  function parseT48u(rows) {
    return (Array.isArray(rows) ? rows : []).map(function (r) {
      if (!Array.isArray(r)) return null;
      var exDate = rocToIso(r[0]), sym = cleanSymbol(r[1]), kind = String(r[3] || '');
      var ratio = num(r[4]), cashText = String(r[7] || '').trim();
      var cash = /^[\d.]+$/.test(cashText) ? num(cashText) : null;
      if (!exDate || !sym || !(kind.indexOf('息') >= 0 || ratio > 0)) return null;
      if (kind.indexOf('息') < 0) cash = 0;
      return { symbol: sym, exDate: exDate, cash: cash, stock: round(ratio * 10, 6), name: String(r[2] || '') };
    }).filter(Boolean);
  }
  function dividendData() {
    var c = cache();
    var at = 0;
    if (isObj(c.div)) Object.keys(c.div).forEach(function (k) { at = Math.max(at, num(c.div[k] && c.div[k].at)); });
    return { div: isObj(c.div) ? c.div : {}, t48u: c.t48u && Array.isArray(c.t48u.rows) ? c.t48u.rows : [], at: at, t48uAt: c.t48u ? num(c.t48u.at) : 0 };
  }
  /* ---------- 美股配息 ----------
     1. SalaryMate 行情服務（與 5.0 同一個服務；目前只支援台股時，7 天後再試）
     2. FinMind 美股的調整後收盤價：除息日當天「調整後÷收盤」會往上跳，跳的幅度就是 配息÷前一日收盤 */
  function median(a) {
    var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length;
    return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN;
  }
  /* 兩次除息之間「調整後÷收盤」是固定的；先找出跳動的日子，再用前後各最多 20 天的中位數算，
     減少調整後價格只到小數兩位造成的誤差 */
  function deriveUsDividends(rows) {
    rows = (rows || []).filter(function (r) { return isObj(r) && okDate(r.date) && num(r.Close) > 0 && num(r.Adj_Close) > 0; })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    if (rows.length < 30) return null;
    var f = rows.map(function (r) { return num(r.Adj_Close) / num(r.Close); });
    if (!f.some(function (v) { return Math.abs(v - 1) > 1e-4; })) return null;   // 沒有調整過的價格：推不出來
    var idx = [];
    for (var i = 1; i < rows.length; i++) {
      var ratio = f[i - 1] / f[i];
      if (!(ratio < 1 - 2e-4) || 1 - ratio > 0.08) continue;   // 跳太大：多半是分割或資料錯誤
      if (idx.length && daysBetween(okDate(rows[idx[idx.length - 1]].date), okDate(rows[i].date)) < 5) continue;
      idx.push(i);
    }
    return idx.map(function (i, k) {
      var lo = k ? idx[k - 1] : 0, hi = k + 1 < idx.length ? idx[k + 1] : rows.length;
      var before = median(f.slice(Math.max(lo, i - 20), i)), after = median(f.slice(i, Math.min(hi, i + 20)));
      var simple = num(rows[i - 1].Close) * (1 - f[i - 1] / f[i]);
      var refined = num(rows[i - 1].Close) * (1 - before / after);
      var cash = refined > 0 && Math.abs(refined / simple - 1) < 0.3 ? refined : simple;
      return { exDate: okDate(rows[i].date), payDate: '', cash: round(cash, 4), stock: 0, label: '', src: 'FinMind 推算' };
    });
  }
  function usServiceDividends(sym, signal) {
    var year = +today().slice(0, 4);
    return Promise.all([year - 1, year].map(function (y) {
      return postJson(SERVICE + 'dividends', { market: 'US', symbol: sym, year: y }, 15000, signal);
    })).then(function (list) {
      var ev = [];
      list.forEach(function (d) {
        if (!d || !Array.isArray(d.announcements)) throw marketError('格式不正確');
        d.announcements.forEach(function (r) {
          if (!isObj(r) || r.market !== 'US' || cleanSymbol(r.symbol) !== sym || !okDate(r.exDividendDate)) return;
          if (r.paymentDate && !okDate(r.paymentDate)) return;
          var cash = r.cashDividend == null ? null : num(r.cashDividend);
          if (cash != null && !(cash >= 0)) return;
          if (ev.some(function (e) { return e.exDate === r.exDividendDate; })) return;
          ev.push({ exDate: okDate(r.exDividendDate), payDate: okDate(r.paymentDate), cash: cash == null ? null : round(cash, 6), stock: 0, label: '', src: '行情服務' });
        });
      });
      if (!ev.length) throw marketError('沒有美股配息');
      return ev.sort(function (a, b) { return a.exDate.localeCompare(b.exDate); });
    });
  }
  function usFinmindDividends(sym, signal) {
    var start = addDays(today(), -400);
    return getJson(FINMIND + '?dataset=USStockPrice&data_id=' + encodeURIComponent(sym.replace(/[.\/]/g, '-')) + '&start_date=' + start, 15000, signal).then(function (j) {
      if (!j || !Array.isArray(j.data)) throw marketError('格式不正確');
      var ev = deriveUsDividends(j.data);
      if (!ev) throw marketError('沒有調整後價格可推算');
      return ev;
    });
  }
  function usDividends(sym, c, signal) {
    var svc = isObj(c.usService) ? c.usService : {};
    var trySvc = !(svc.off > Date.now());
    var viaService = trySvc ? usServiceDividends(sym, signal).then(function (ev) { c.usService = {}; return ev; }, function (e) {
      if (signal && signal.aborted) throw e;
      c.usService = { off: Date.now() + 7 * DAY };
      return null;
    }) : Promise.resolve(null);
    return viaService.then(function (ev) { return ev || usFinmindDividends(sym, signal); });
  }

  /* 下載持股的配息資料（12 小時內查過就用快取）：台股 FinMind＋證交所預告；美股見上方 */
  function fetchDividends(assets, opts) {
    opts = opts || {};
    var c = cache(), now = Date.now(), errors = [], fetched = 0;
    c.div = isObj(c.div) ? c.div : {};
    var syms = [], us = [];
    (assets || []).forEach(function (a) {
      var s = cleanSymbol(a && a.symbol), m = marketOf(a);
      if (m === 'TW' && validSymbol('TW', s) && syms.indexOf(s) < 0) syms.push(s);
      if (m === 'US' && validSymbol('US', s) && us.indexOf(s) < 0) us.push(s);
    });
    if (!syms.length && !us.length) return Promise.resolve({ fetched: 0, errors: [], data: dividendData() });
    if (offline()) return Promise.resolve({ fetched: 0, errors: [{ symbol: '', message: '目前離線，先用上次的配息資料' }], data: dividendData(), offline: true });
    var need = syms.filter(function (s) { return opts.force || !c.div[s] || now - num(c.div[s].at) > 12 * 3600000; });
    var needUs = us.filter(function (s) { var k = 'US:' + s; return opts.force || !c.div[k] || now - num(c.div[k].at) > 12 * 3600000; });
    var start = addDays(today(), -430);
    return pool(needUs, 2, function (s) {
      return usDividends(s, c, opts.signal).then(function (ev) {
        c.div['US:' + s] = { at: now, events: ev, src: ev.length ? ev[0].src : '' };
        fetched++;
      }).catch(function () {
        c.div['US:' + s] = { at: now - 6 * 3600000, events: [], src: '', missing: true };   // 6 小時後再試
        errors.push({ symbol: s, message: s + ' 的美股配息查不到公開資料，改用配息紀錄推估', us: true });
      });
    }).then(function () { return pool(need, 3, function (s) {
      return getJson(FINMIND + '?dataset=TaiwanStockDividend&data_id=' + s + '&start_date=' + start, 15000, opts.signal).then(function (j) {
        if (!j || !Array.isArray(j.data)) throw marketError('格式不正確');
        c.div[s] = { at: now, events: parseFinmindDividends(j.data) };
        fetched++;
      }).catch(function () { errors.push({ symbol: s, message: s + ' 的配息資料暫時查不到' }); });
    }); }).then(function () {
      if (!syms.length) return null;
      if (!opts.force && c.t48u && now - num(c.t48u.at) < 6 * 3600000) return null;
      return getJson(TWSE + '/exRight/TWT48U?response=json', 15000, opts.signal).then(function (j) {
        if (j && j.stat === 'OK') c.t48u = { at: now, rows: parseT48u(j.data) };
      }).catch(function () { errors.push({ symbol: '', message: '證交所除權除息預告表暫時查不到' }); });
    }).then(function () {
      /* 同時可能有另一個下載（例如智慧分析）也寫了快取：重新讀一次，每一檔留較新的那份 */
      var fresh = cache();
      fresh.div = isObj(fresh.div) ? fresh.div : {};
      Object.keys(c.div).forEach(function (k) { if (!isObj(fresh.div[k]) || num(c.div[k].at) >= num(fresh.div[k].at)) fresh.div[k] = c.div[k]; });
      if (c.t48u && (!fresh.t48u || num(c.t48u.at) >= num(fresh.t48u.at))) fresh.t48u = c.t48u;
      if (c.usService) fresh.usService = c.usService;
      saveCache(fresh);
      return { fetched: fetched, errors: errors, data: dividendData() };
    });
  }

  /* ---------- 預計配息 ---------- */
  function positions(portfolio) {
    var map = {};
    (portfolio && Array.isArray(portfolio.assets) ? portfolio.assets : []).forEach(function (a) {
      if (isObj(a) && a.id != null) map[a.id] = { asset: a, steps: [], divs: [] };
    });
    var tx = (portfolio && Array.isArray(portfolio.transactions) ? portfolio.transactions : [])
      .filter(function (t) { return isObj(t) && map[t.assetId] && DATE_RE.test(String(t.date || '')); })
      .slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)) || String(a.time || '').localeCompare(String(b.time || '')); });
    var qty = {};
    tx.forEach(function (t) {
      var p = map[t.assetId], q = qty[t.assetId] || 0;
      if (t.type === 'buy' || t.type === 'opening') q += num(t.quantity);
      else if (t.type === 'sell') q = Math.max(0, q - num(t.quantity));
      else if (t.type === 'split') { var r = num(t.ratio) > 0 ? num(t.ratio) : num(t.quantity); if (r > 0) q *= r; }
      else if (t.type === 'dividend') p.divs.push(t);
      qty[t.assetId] = q;
      p.steps.push({ date: t.date, qty: q });
    });
    return map;
  }
  /* 除息日前一天收盤時的持股 */
  function sharesBefore(p, date) {
    var q = 0;
    for (var i = 0; i < p.steps.length; i++) { if (p.steps[i].date < date) q = p.steps[i].qty; else break; }
    return Math.round(q * 1e6) / 1e6;
  }
  function freqLabel(n) { return ({ 12: '月配', 6: '雙月配', 4: '季配', 3: '一年 3 次', 2: '半年配', 1: '年配' })[n] || (n ? '一年 ' + n + ' 次' : '—'); }

  /* 未來 12 個月（以發放日計）每一筆預計入帳。portfolio 可以是 6.0/7.0 或 5.0 的 stockPortfolio */
  function forecast(portfolio, opts) {
    opts = opts || {};
    var P = prefs();
    if (isObj(opts.prefs)) Object.keys(opts.prefs).forEach(function (k) { P[k] = opts.prefs[k]; });
    var now = opts.now ? new Date(opts.now) : new Date();
    var t = today(now);
    var months = Math.max(1, Math.min(24, opts.months || 12));
    var startMonth = t.slice(0, 7) + '-01';
    var end = addMonths(startMonth, months);
    var data = opts.data || dividendData();
    var pos = positions(portfolio);
    var events = [], due = [], perAsset = [];

    Object.keys(pos).forEach(function (id) {
      var p = pos[id], a = p.asset, market = marketOf(a), sym = cleanSymbol(a.symbol), key = market + ':' + sym;
      var current = sharesBefore(p, addDays(t, 1));
      var plan = P.plans[key] || null;
      var fx = a.currency && a.currency !== 'TWD' ? num(a.quoteFx) : 1;
      var basis = 'none', list = [];
      /* 1. 已知的配息（FinMind、證交所預告） */
      if (market === 'TW') {
        var d = data.div && data.div[sym];
        if (d && Array.isArray(d.events)) list = d.events.map(function (e) { var c = {}; Object.keys(e).forEach(function (k) { c[k] = e[k]; }); return c; });
        (data.t48u || []).forEach(function (r) {
          if (r.symbol !== sym) return;
          var hit = list.filter(function (e) { return Math.abs(daysBetween(e.exDate, r.exDate)) <= 5; })[0];
          if (hit) { if (!(hit.cash > 0) && r.cash > 0) hit.cash = r.cash; }
          else list.push({ exDate: r.exDate, payDate: '', cash: r.cash, stock: r.stock, label: '', src: '證交所預告' });
        });
        if (list.length) basis = list.some(function (e) { return e.src === 'FinMind'; }) ? 'FinMind' : '證交所預告';
      } else if (market === 'US') {
        var u = data.div && data.div['US:' + sym];
        if (u && Array.isArray(u.events) && u.events.length) {
          list = u.events.map(function (e) { var c = {}; Object.keys(e).forEach(function (k) { c[k] = e[k]; }); return c; });
          basis = u.events[0].src || 'FinMind 推算';
        }
      }
      /* 2. 沒有公開資料：用自己的配息紀錄（發放日當作入帳日） */
      if (!list.length && p.divs.length) {
        p.divs.forEach(function (tx) {
          var held = sharesBefore(p, tx.date);
          if (!(held > 0) || !(num(tx.amount) > 0)) return;
          list.push({ exDate: addDays(tx.date, -14), payDate: tx.date, cash: round(num(tx.amount) / held, 6), stock: 0, label: '', src: '配息紀錄', fromRecord: true });
        });
        if (list.length) basis = '配息紀錄';
      }
      list.sort(function (x, y) { return x.exDate.localeCompare(y.exDate); });
      var lagList = list.filter(function (e) { return e.payDate; }).map(function (e) { return daysBetween(e.exDate, e.payDate); }).filter(function (n) { return n > 0 && n < 120; });
      /* 美股推算的除息日沒有發放日：用自己記過的入帳日估算除息到入帳相隔幾天 */
      if (!lagList.length && market === 'US' && list.length && p.divs.length) {
        p.divs.forEach(function (tx) {
          var ex = list.filter(function (e) { return e.exDate <= tx.date && daysBetween(e.exDate, tx.date) <= 45; }).pop();
          if (ex) lagList.push(daysBetween(ex.exDate, tx.date));
        });
      }
      var lag = lagList.length ? lagList[lagList.length - 1] : (market === 'TW' ? 25 : 14);
      var recorded = function (e) {
        var from = e.fromRecord ? e.payDate : e.exDate, to = addDays(e.payDate || addDays(e.exDate, lag), 30);
        return p.divs.some(function (tx) { return tx.date >= from && tx.date <= to; });
      };
      var withAmount = list.filter(function (e) { return e.cash > 0; });
      var latestCash = withAmount.length ? withAmount[withAmount.length - 1].cash : 0;
      var past = list.filter(function (e) { return e.exDate <= t && e.exDate > addDays(t, -366) && e.cash > 0; });
      var avgCash = past.length ? past.reduce(function (s, e) { return s + e.cash; }, 0) / past.length : latestCash;
      var samePeriod = function (exIso) {
        var target = addMonths(exIso, -12), best = null;
        list.forEach(function (e) {
          if (!(e.cash > 0) || e.exDate > t) return;
          var gap = Math.abs(daysBetween(e.exDate, target));
          if (gap <= 45 && (!best || gap < best.gap)) best = { gap: gap, cash: e.cash };
        });
        return best ? best.cash : 0;
      };
      var estimate = function (base, exIso) {
        if (plan && plan.perShare > 0) return plan.perShare;
        if (P.method === 'latest') return latestCash || base;
        if (P.method === 'average') return round(avgCash, 6) || base;
        return base || (exIso ? samePeriod(exIso) : 0) || latestCash;
      };
      var mine = [];
      var push = function (e, status, perShare, shares) {
        var payDate = e.payDate || addDays(e.exDate, lag);
        mine.push({ assetId: a.id, key: key, symbol: sym, name: String(a.name || sym), market: market, currency: a.currency || (market === 'US' ? 'USD' : 'TWD'),
          exDate: e.exDate, payDate: payDate, payKnown: Boolean(e.payDate), perShare: round(perShare, 6), stockPerShare: e.stock || 0,
          shares: shares, status: status, src: e.src, label: e.label || '' });
      };
      var known = [];
      list.forEach(function (e) {
        if (e.fromRecord) return;
        if (e.exDate > t) {
          if (!(current > 0)) return;
          known.push(e);
          if (e.cash == null) push(e, plan && plan.perShare > 0 ? 'manual' : 'pending', estimate(0, e.exDate), current);
          else if (e.cash > 0 || e.stock > 0) push(e, 'announced', e.cash, current);
          return;
        }
        var held = sharesBefore(p, e.exDate);
        if (!(held > 0) || !(e.cash > 0)) return;
        var pay = e.payDate || addDays(e.exDate, lag);
        if (pay >= t) { known.push(e); if (!recorded(e)) push(e, 'exdiv', e.cash, held); }
        else if (pay >= addDays(t, -60) && !recorded(e)) push(e, 'due', e.cash, held);
      });
      /* 3. 依過去 12 個月的配息推估明年同期 */
      var near = function (iso) { return known.some(function (k) { return Math.abs(daysBetween(k.exDate, iso)) <= 40; }); };
      var skipProjection = plan && plan.perShare === 0;
      if (current > 0 && !skipProjection) {
        var bases = list.filter(function (e) { return e.cash > 0 && e.exDate <= t && e.exDate > addDays(t, -366); });
        var planned = plan && plan.perShare > 0 && plan.perYear > 0 && plan.perYear !== bases.length;
        if (planned || (!bases.length && plan && plan.perShare > 0)) {
          var per = plan.perYear || 4, step = 12 / per;
          var first = plan.startMonth || (+t.slice(5, 7) % 12) + 1;
          for (var k = 0; k < per; k++) {
            var mIdx = ((first - 1 + k * step) % 12) + 1;
            var ex = t.slice(0, 4) + '-' + pad(mIdx) + '-15';
            if (ex <= t) ex = addMonths(ex, 12);
            if (near(ex)) continue;
            push({ exDate: ex, payDate: addDays(ex, market === 'TW' ? 25 : 14), stock: 0, src: '自訂' }, 'manual', plan.perShare, current);
          }
        } else {
          bases.forEach(function (b) {
            var ex = addMonths(b.exDate, 12);
            if (ex <= t || near(ex)) return;
            var pay = b.payDate ? addMonths(b.payDate, 12) : addDays(ex, lag);
            push({ exDate: ex, payDate: pay, stock: 0, src: b.src, label: b.label }, plan && plan.perShare > 0 ? 'manual' : 'projected', estimate(b.cash), current);
          });
        }
      }
      /* 4. 金額 */
      mine.forEach(function (e) {
        var tw = e.market === 'TW';
        var native = tw ? Math.floor(e.shares * e.perShare + 1e-7) : round(e.shares * e.perShare, 2);
        var rate = e.currency === 'TWD' ? 1 : (fx > 0 ? fx : 0);
        var gross = tw ? native : Math.round(native * rate);
        var nhi = tw && P.nhi && gross >= P.nhiMin ? Math.round(Math.min(gross, 1e7) * P.nhiRate / 100) : 0;
        var fee = tw && gross > 0 ? Math.min(P.remitFee, gross) : 0;
        var taxNative = e.market === 'US' ? round(native * P.usTax / 100, 2) : 0;
        var tax = Math.round(taxNative * rate);
        e.cashNative = native;
        e.fx = rate;
        e.gross = gross;
        e.nhi = nhi;
        e.fee = fee;
        e.tax = tax;
        e.taxNative = taxNative;
        e.net = Math.max(0, gross - nhi - fee - tax);
        e.stockShares = tw && e.stockPerShare > 0 ? Math.floor(e.shares * e.stockPerShare / 10 + 1e-7) : 0;
        e.estimate = ['pending', 'projected', 'manual'].indexOf(e.status) >= 0;
        e.id = e.key + '@' + e.exDate;
        if (e.status === 'due') due.push(e);
        else if (e.payDate >= t && e.payDate < end) events.push(e);
      });
      var inWin = mine.filter(function (e) { return e.status !== 'due' && e.payDate >= t && e.payDate < end; });
      var perYear = inWin.filter(function (e) { return e.perShare > 0; }).length;
      perAsset.push({
        assetId: a.id, key: key, symbol: sym, name: String(a.name || sym), market: market, currency: a.currency || 'TWD',
        shares: current, price: a.quotePrice == null ? 0 : num(a.quotePrice), fx: fx,
        basis: plan && plan.perShare >= 0 ? '自訂' : basis, plan: plan,
        detected: freqLabel(list.filter(function (e) { return e.cash > 0 && e.exDate > addDays(t, -366) && e.exDate <= t; }).length),
        frequency: freqLabel(perYear), count: perYear,
        lastPerShare: latestCash,
        annualPerShare: round(inWin.reduce(function (s, e) { return s + e.perShare; }, 0), 6),
        annualNet: inWin.reduce(function (s, e) { return s + e.net; }, 0),
        annualGross: inWin.reduce(function (s, e) { return s + e.gross; }, 0),
        next: inWin.slice().sort(function (x, y) { return x.payDate.localeCompare(y.payDate); })[0] || null
      });
    });

    events.sort(function (x, y) { return x.payDate.localeCompare(y.payDate) || x.exDate.localeCompare(y.exDate) || x.symbol.localeCompare(y.symbol); });
    due.sort(function (x, y) { return x.payDate.localeCompare(y.payDate); });
    var buckets = [];
    for (var i = 0; i < months; i++) {
      var ym = addMonths(startMonth, i).slice(0, 7);
      buckets.push({ ym: ym, year: +ym.slice(0, 4), month: +ym.slice(5, 7), gross: 0, net: 0, solid: 0, estimate: 0, count: 0 });
    }
    var sum = { gross: 0, net: 0, nhi: 0, fee: 0, tax: 0, solid: 0, estimate: 0, count: events.length };
    events.forEach(function (e) {
      var b = buckets.filter(function (x) { return x.ym === e.payDate.slice(0, 7); })[0];
      if (b) { b.gross += e.gross; b.net += e.net; b.count++; if (e.estimate) b.estimate += e.net; else b.solid += e.net; }
      sum.gross += e.gross; sum.net += e.net; sum.nhi += e.nhi; sum.fee += e.fee; sum.tax += e.tax;
      if (e.estimate) sum.estimate += e.net; else sum.solid += e.net;
    });
    var held = perAsset.filter(function (x) { return x.shares > 0; });
    held.sort(function (x, y) { return y.annualNet - x.annualNet || x.symbol.localeCompare(y.symbol); });
    return {
      today: t, end: end, months: buckets, events: events, due: due, perAsset: held, totals: sum,
      next: events[0] || null,
      missing: held.filter(function (x) { return !x.count && x.basis === 'none'; }),
      dataAt: data.at || 0, prefs: P
    };
  }

  /* 一筆預計配息換成股息交易（6.0/7.0 的欄位；5.0 另外補 ratio） */
  function toTransaction(e) {
    var tw = e.market === 'TW';
    return {
      type: 'dividend', assetId: e.assetId, date: e.payDate, time: '09:00', quantity: 0, price: 0,
      amount: e.cashNative, fee: tw ? e.fee : 0, tax: tw ? e.nhi : e.taxNative, fx: e.currency === 'TWD' ? 1 : round(e.fx, 6),
      note: '預計配息入帳（' + (Math.round(e.shares * 1000) / 1000) + ' 股 × ' + e.perShare + '）' + (e.nhi ? '，含補充保費 ' + e.nhi : '')
    };
  }

  /* ---------- 盤中自動更新 ---------- */
  function marketsOf(assets) {
    var m = [];
    (assets || []).forEach(function (a) { var k = marketOf(a); if (k !== 'OTHER' && !held(a) && m.indexOf(k) < 0) m.push(k); });
    return m;
  }
  /* 價格是否過時：盤中超過 5 分鐘沒更新，或還沒抓到最近一次收盤價 */
  function isStale(assets, now) {
    now = now || new Date();
    var list = (assets || []).filter(function (a) { return isObj(a) && marketOf(a) !== 'OTHER' && !held(a) && validSymbol(marketOf(a), cleanSymbol(a.symbol)); });
    if (!list.length) return false;
    return list.some(function (a) {
      var checked = Date.parse(a.quoteCheckedAt || '') || 0;
      var s = session(marketOf(a), now);
      if (s.open) return +now - checked > 5 * 60000;
      return checked < lastClose(marketOf(a), now) + 2 * 60000;
    });
  }
  /* cfg.run(reason) 由介面提供；cfg.active() 回傳目前是否顯示投資頁；cfg.assets() 回傳標的 */
  function autoLoop(cfg) {
    var last = 0, busy = false, stopped = false;
    var tick = function () {
      if (stopped || busy) return;
      var P = prefs();
      if (!P.auto || document.visibilityState !== 'visible' || offline()) return;
      if (cfg.active && !cfg.active()) return;
      var assets = cfg.assets ? cfg.assets() : [];
      var cl = clock();
      var live = marketsOf(assets).some(function (m) { return cl[m] && (cl[m].open || cl[m].settling); });
      if (!live || Date.now() - last < P.interval * 1000) return;
      busy = true;
      last = Date.now();
      Promise.resolve().then(function () { return cfg.run('auto'); }).catch(function () { /* 狀態由介面顯示 */ }).then(function () { busy = false; });
    };
    var timer = setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    root.addEventListener('online', tick);
    return {
      stop: function () { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', tick); root.removeEventListener('online', tick); },
      poke: tick,
      ran: function () { last = Date.now(); },
      busy: function () { return busy; }
    };
  }

  /* 更新結果的一句話說明 */
  function resultText(result, applied) {
    if (!result) return '';
    var n = applied ? applied.updated.length : Object.keys(result.quotes || {}).length;
    var src = {};
    Object.keys(result.quotes || {}).forEach(function (k) { var q = result.quotes[k]; src[q.source + (/[A-Za-z]$/.test(q.source) ? ' ' : '') + (q.kind === 'live' ? '盤中' : '收盤')] = true; });
    var parts = ['已更新 ' + n + ' 檔'];
    var names = Object.keys(src);
    if (names.length) parts.push(names.join('、'));
    if (applied && applied.kept.length) parts.push(applied.kept.length + ' 檔保留今天手動輸入的價格');
    return parts.join('，');
  }

  /* 沒有查詢的標的，依原因合併成一句：1 檔其他市場標的請手動輸入價格；1 檔基金請手動更新淨值 */
  function skippedText(result) {
    var count = {}, order = [];
    ((result && result.skipped) || []).forEach(function (s) {
      var m = String(s && s.message || '');
      if (!m) return;
      if (!count[m]) { count[m] = 0; order.push(m); }
      count[m] += 1;
    });
    return order.map(function (m) { return count[m] + ' 檔' + m; }).join('；');
  }

  root.SalaryMateMarket = Object.freeze({
    version: VERSION,
    privacy: PRIVACY,
    prefs: prefs, setPrefs: setPrefs, setPlan: setPlan, planKey: keyOf,
    exportSettings: exportSettings, importSettings: importSettings, clearData: clearData,
    today: today, clock: clock, session: session, lastClose: lastClose,
    fetchQuotes: fetchQuotes, applyQuotes: applyQuotes, quoteLabel: quoteLabel, lookup: lookup, resultText: resultText, skippedText: skippedText, deriveUsDividends: deriveUsDividends,
    fetchDividends: fetchDividends, dividendData: dividendData, forecast: forecast, toTransaction: toTransaction,
    autoLoop: autoLoop, isStale: isStale, marketsOf: marketsOf, freqLabel: freqLabel,
    _test: { held: held, parseCnyes: parseCnyes, parseFinmindDividends: parseFinmindDividends, parseT48u: parseT48u, rocToIso: rocToIso, addMonths: addMonths, positions: positions, sharesBefore: sharesBefore, wallToUtc: wallToUtc }
  });
})(window);
/* SalaryMate v7.5 智慧分析與原創股票圖示（7.0、6.0 使用，三個介面結論一致）
   ・分析規則、交易日曆與向量圖示取自 5.0（v5.3.2）：20／60 日均線、Wilder RSI(14)、20 日年化波動、60 日最大回落
   ・歷史收盤價先向 5.0 使用的同一個行情服務查詢，查不到改用 FinMind 的日收盤資料
   ・日曆沒列出的臨時休市（例如 2026/10/23 薔琵颱風）：加權指數或 SPY 那天也沒有成交，就當作休市
   ・查詢只送出市場與股票代號；持股與部位占比都在本機計算，不會傳出 */
(function (root) {
  'use strict';

  const SERVICE = 'https://salarymate.sparcgx2420.chatgpt.site/api/stocks/portable/';
  const FINMIND = 'https://api.finmindtrade.com/api/v4/data?';
  const TWSE_SCHEDULE = 'https://www.twse.com.tw/rwd/zh/holidaySchedule/holidaySchedule?response=json';
  const CACHE_KEY = 'salarymate_insights_cache';
  const FRESH = 10 * 60000;

  const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 2) => Number.isFinite(n) ? new Intl.NumberFormat('zh-TW', { maximumFractionDigits: d }).format(n) : '—';
  const mean = values => values.reduce((s, x) => s + x, 0) / values.length;
  const validDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  const last = list => list[list.length - 1];

  /* ---------- 交易時段與日曆（5.0 v5.3.2 market-hours.js） ---------- */
  // 證交所 2026 開休市表＋10/23 薔琵颱風休市；NYSE 2026–2028。行情服務有更新時會合併進來（只會增加休市日）
  const BASE_CALENDARS = {
    TW: { '2026': { closed: ['01-01', '02-12', '02-13', '02-15', '02-16', '02-17', '02-18', '02-19', '02-20', '02-27', '02-28', '04-03', '04-04', '04-05', '04-06', '05-01', '06-19', '09-25', '09-28', '10-09', '10-10', '10-23', '10-25', '10-26', '12-25'], early: {}, open: [] } },
    US: {
      '2026': { closed: ['01-01', '01-19', '02-16', '04-03', '05-25', '06-19', '07-03', '09-07', '11-26', '12-25'], early: { '11-27': '13:00', '12-24': '13:00' }, open: [] },
      '2027': { closed: ['01-01', '01-18', '02-15', '03-26', '05-31', '06-18', '07-05', '09-06', '11-25', '12-24'], early: { '11-26': '13:00' }, open: [] },
      '2028': { closed: ['01-17', '02-21', '04-14', '05-29', '06-19', '07-04', '09-04', '11-23', '12-25'], early: { '07-03': '13:00', '11-24': '13:00' }, open: [] }
    }
  };
  const ZONES = { TW: 'Asia/Taipei', US: 'America/New_York' };
  const formatters = new Map();
  function marketLocal(at, zone) {
    if (!formatters.has(zone)) formatters.set(zone, new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
    const p = {};
    formatters.get(zone).formatToParts(new Date(at)).forEach(x => { p[x.type] = x.value; });
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
  }
  function zonedMarketTime(date, time, zone) {
    const wall = Date.parse(date + 'T' + time + (time.length === 5 ? ':00' : '') + 'Z');
    if (!Number.isFinite(wall)) return NaN;
    let at = wall;
    for (let i = 0; i < 3; i++) { const p = marketLocal(at, zone); at += wall - Date.parse(p.date + 'T' + p.time + 'Z'); }
    const p = marketLocal(at, zone);
    return p.date === date && p.time === (time.length === 5 ? time + ':00' : time) ? at : NaN;
  }
  function calendarValid(value, year) {
    const valid = day => typeof day === 'string' && /^\d{2}-\d{2}$/.test(day) && new Date(`${year}-${day}T00:00:00Z`).toISOString().slice(0, 10) === `${year}-${day}`;
    try {
      return Boolean(value && Array.isArray(value.closed) && value.closed.length <= 100 && value.closed.every(valid) && Array.isArray(value.open) && value.open.length <= 30 && value.open.every(valid) &&
        value.early && typeof value.early === 'object' && !Array.isArray(value.early) && Object.entries(value.early).length <= 30 && Object.entries(value.early).every(([d, t]) => valid(d) && /^1[0-5]:[0-5]\d$/.test(t)));
    } catch (err) { return false; }
  }
  const copyYear = v => ({ closed: v.closed.slice(), open: v.open.slice(), early: Object.assign({}, v.early) });
  const uniq = list => Array.from(new Set(list)).sort();
  function mergeCalendars(base, extra) {
    const out = { TW: {}, US: {} };
    ['TW', 'US'].forEach(m => {
      Object.keys((base && base[m]) || {}).forEach(y => { out[m][y] = copyYear(base[m][y]); });
      Object.keys((extra && extra[m]) || {}).forEach(y => {
        const v = extra[m][y];
        if (!/^20\d{2}$/.test(y) || !calendarValid(v, y)) return;
        const cur = out[m][y];
        if (!cur) { out[m][y] = copyYear(v); return; }
        cur.closed = uniq(cur.closed.concat(v.closed));
        cur.open = uniq(cur.open.concat(v.open));
        Object.assign(cur.early, v.early);
      });
    });
    return out;
  }
  function marketSession(market, now, calendars) {
    const zone = ZONES[market];
    if (!zone) throw Error('Unsupported market');
    now = now == null ? Date.now() : now;
    calendars = calendars || BASE_CALENDARS;
    const local = marketLocal(now, zone), year = local.date.slice(0, 4), day = local.date.slice(5), calendar = calendars[market] && calendars[market][year];
    const openTime = market === 'TW' ? '09:00' : '09:30', closeTime = (calendar && calendar.early && calendar.early[day]) || (market === 'TW' ? '13:30' : '16:00');
    const opensAt = zonedMarketTime(local.date, openTime, zone), closesAt = zonedMarketTime(local.date, closeTime, zone);
    const weekday = new Date(local.date + 'T12:00:00Z').getUTCDay();
    const holiday = Boolean(calendar && calendar.closed && calendar.closed.indexOf(day) >= 0) || ([0, 6].indexOf(weekday) >= 0 && !(calendar && calendar.open && calendar.open.indexOf(day) >= 0));
    const phase = !calendar ? 'unknown' : holiday ? 'holiday' : now < opensAt ? 'preopen' : now < closesAt ? 'open' : now < closesAt + 5 * 60000 ? 'closing' : 'closed';
    return { market, zone, date: local.date, localTime: local.time, openTime, closeTime, opensAt, closesAt, phase, earlyClose: Boolean(calendar && calendar.early && calendar.early[day]), calendarKnown: Boolean(calendar) };
  }

  /* ---------- 智慧分析（5.0 v5.3.2 stocks-insights.js 的規則，逐字移植） ---------- */
  const supported = a => isObj(a) && ['TW', 'US'].indexOf(a.market) >= 0 && ['fund', 'other'].indexOf(a.typeOverride || (isObj(a.marketInfo) ? a.marketInfo.instrumentType : '')) < 0 && a.currency === (a.market === 'TW' ? 'TWD' : 'USD');
  function rsi(closes, period = 14) {
    if (closes.length < period + 1) return null;
    let gain = 0, loss = 0;
    for (let i = 1; i <= period; i++) { const d = closes[i] - closes[i - 1]; gain += Math.max(0, d) / period; loss += Math.max(0, -d) / period; }
    for (let i = period + 1; i < closes.length; i++) { const d = closes[i] - closes[i - 1]; gain = (gain * (period - 1) + Math.max(0, d)) / period; loss = (loss * (period - 1) + Math.max(0, -d)) / period; }
    return gain === 0 && loss === 0 ? 50 : loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  function expectedClose(market, now, calendars) {
    for (let i = 0; i < 22; i++) { const s = marketSession(market, now - i * 86400000, calendars); if (!s.calendarKnown) return ''; if (s.phase !== 'holiday' && now >= s.closesAt) return s.date; }
    return '';
  }
  function analyze(history, opts) {
    opts = opts || {};
    const now = opts.now == null ? Date.now() : opts.now, calendars = opts.calendars || BASE_CALENDARS;
    const issues = [], bars = [], seen = new Set();
    if (!history || ['TW', 'US'].indexOf(history.market) < 0 || !Array.isArray(history.bars)) return { status: 'unavailable', title: '資料格式不完整', issues: ['未取得有效歷史行情'], bars: [] };
    for (const b of history.bars) {
      if (!b || !validDate(b.date) || typeof b.close !== 'number' || !Number.isFinite(b.close) || b.close <= 0 || seen.has(b.date)) { issues.push('歷史價格或日期不完整'); continue; }
      seen.add(b.date); bars.push(b);
    }
    bars.sort((a, b) => a.date.localeCompare(b.date));
    const expected = expectedClose(history.market, now, calendars), lastBar = last(bars);
    if (!expected) issues.push('交易日曆尚未確認');
    else if ((lastBar && lastBar.date) !== expected) issues.push(lastBar && lastBar.date > expected ? '尚未收盤的價格不納入分析' : '等待最新收盤資料');
    if (history.partial) issues.push('來源有缺漏，請重試');
    if (history.adjustment !== 'unadjusted') issues.push('價格計算基準未確認');
    if (bars.length < 60) issues.push(`需至少 60 筆收盤資料，目前 ${bars.length} 筆`);
    const recent = bars.slice(-60);
    if (expected && recent.length > 1) {
      const first = Date.parse(recent[0].date + 'T12:00:00Z'), end = Date.parse(lastBar.date + 'T12:00:00Z');
      for (let t = first; t <= end; t += 86400000) { const s = marketSession(history.market, t, calendars); if (s.calendarKnown && s.phase !== 'holiday' && !seen.has(s.date)) { issues.push('近期交易日有缺價，暫停建議'); break; } }
    }
    if (recent.some((b, i) => b.corporateAction || (i > 0 && Math.abs(b.close / recent[i - 1].close - 1) >= 0.2))) issues.push('價格跳動或分割／除權事件待核對');
    const result = { bars, expectedDate: expected, asOf: (lastBar && lastBar.date) || '', issues: Array.from(new Set(issues)), status: 'unavailable', title: issues[0] || '等待資料', metrics: null };
    if (issues.length) return result;
    const closes = bars.map(b => b.close), price = lastBar.close, sma20 = mean(closes.slice(-20)), sma60 = mean(closes.slice(-60)), prior20 = mean(closes.slice(-25, -5)), strength = rsi(closes);
    const window21 = closes.slice(-21), returns = window21.slice(1).map((v, i) => Math.log(v / window21[i])), avg = mean(returns);
    const volatility = Math.sqrt(returns.reduce((s, v) => s + (v - avg) ** 2, 0) / (returns.length - 1)) * Math.sqrt(252) * 100;
    let peak = recent[0].close, maxDrawdown = 0;
    for (const b of recent) { peak = Math.max(peak, b.close); maxDrawdown = Math.min(maxDrawdown, (b.close / peak - 1) * 100); }
    const change20 = (price / closes[closes.length - 21] - 1) * 100, distance20 = (price / sma20 - 1) * 100, up = price > sma20 && sma20 > sma60 && sma20 > prior20, down = price < sma20 && sma20 < sma60;
    let signal = 'neutral', title = '中性觀望', summary = '均線與動能方向尚未一致，先觀察價格是否站穩 20 日均線，再考慮新部位。';
    if (down && strength < 45) { signal = 'reduce'; title = '減碼風險評估'; summary = '價格低於 20／60 日均線，短期動能偏弱。已有部位可檢視是否分批減碼；尚未持有可等待趨勢回穩。'; }
    else if (strength >= 70) { signal = 'wait'; title = '偏熱，留意追價'; summary = 'RSI 已進入偏熱區，強勢可能延續，但追高風險上升。新增部位可等待回檔；已有部位檢視集中度與獲利保護。'; }
    else if (strength <= 30) { signal = 'wait'; title = '偏弱，等待止穩'; summary = 'RSI 偏低不代表即將反彈。先等價格與均線回穩，避免只因跌深就加碼。'; }
    else if (up && strength >= 45 && strength <= 65 && distance20 < 5 && volatility < 60) { signal = 'buy'; title = '分批買入觀察'; summary = '價格與均線方向一致向上，動能尚未過熱。可列入分批買入觀察名單，先核對基本面、近期公告與可承受損失。'; }
    else if (up) { signal = 'hold'; title = '續抱觀察'; summary = '趨勢仍偏上行。已有部位可持續觀察；新部位等待更合適的回檔與風險條件，避免一次投入。'; }
    return Object.assign(result, {
      status: 'ready', signal, title, summary,
      metrics: { price, sma20, sma60, rsi: strength, volatility, maxDrawdown, change20, distance20 },
      reasons: [`收盤 ${fmt(price)}，${price >= sma20 ? '高於' : '低於'} 20 日均線 ${fmt(sma20)}。`, `20 日均線${sma20 >= sma60 ? '高於' : '低於'} 60 日均線 ${fmt(sma60)}。`, `RSI(14) ${fmt(strength, 1)}，${strength >= 70 ? '偏熱' : strength <= 30 ? '偏弱' : '介於 30–70 區間'}。`],
      risks: [].concat(recent.some(b => b.nonComparable) ? ['近期含不比價註記，可能涉及除權息；請先核對公告，均線可能受到影響。'] : [], volatility >= 40 ? ['近期價格波動較大，宜降低單筆投入並預留緩衝。'] : [], ['使用未還原每日收盤價；除息、分割與公司事件可能影響指標。', '只分析價格趨勢，未納入即時新聞、財報、估值、費稅與個人風險承受度。'])
    });
  }
  /* 收盤價走勢圖：與 5.0 相同的比例與標示，樣式交給各介面 */
  function chart(bars, range) {
    const rows = bars.slice(-range);
    if (rows.length < 2) return '';
    const values = rows.map(b => b.close), lo = Math.min.apply(null, values), hi = Math.max.apply(null, values), span = hi - lo || lo * 0.02 || 1;
    const x = i => 24 + i / (rows.length - 1) * 712, y = p => 150 - (p - lo) / span * 120;
    const n2 = v => (Math.round(v * 100) / 100).toString();
    const points = rows.map((b, i) => `${n2(x(i))},${n2(y(b.close))}`).join(' ');
    return `<div class="si-chart"><svg viewBox="0 0 760 185" role="img" aria-label="${rows.length} 筆收盤價走勢，${esc(rows[0].date)} 至 ${esc(last(rows).date)}，最低 ${fmt(lo)}，最高 ${fmt(hi)}"><path d="M24 30H736M24 90H736M24 150H736" class="si-gridline"/><polygon points="24,150 ${points} 736,150" class="si-area"/><polyline points="${points}" class="si-line"/><circle cx="736" cy="${n2(y(last(values)))}" r="4.5" class="si-end"/><text x="24" y="177">${esc(rows[0].date)}</text><text x="736" y="177" text-anchor="end">${esc(last(rows).date)}</text></svg><div class="si-bounds"><span>區間最低 ${fmt(lo)}</span><span>區間最高 ${fmt(hi)}</span></div></div>`;
  }

  /* ---------- 原創股票圖示（5.0 v5.3.2 stocks-icons.js，同一套向量圖） ---------- */
  const ICONS = {
    stock: { label: '成長股票', colors: ['#2767cb', '#173d87', '#d8eeff'], art: '<path d="M16 45V32h7v13zm12 0V25h7v20zm12 0V17h7v28z" fill="currentColor" opacity=".9"/><path d="m15 25 11-9 9 3 13-10m-9 0h9v9" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>' },
    etf: { label: 'ETF 組合', colors: ['#8c64e4', '#50308e', '#eee3ff'], art: '<rect x="14" y="13" width="16" height="16" rx="5" fill="#fff"/><rect x="34" y="13" width="16" height="16" rx="5" fill="currentColor" opacity=".7"/><rect x="14" y="33" width="16" height="16" rx="5" fill="currentColor" opacity=".7"/><rect x="34" y="33" width="16" height="16" rx="5" fill="#fff"/><path d="m39 41 3 3 5-6" fill="none" stroke="#7652bb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' },
    fund: { label: '基金配置', colors: ['#d65a8e', '#8e2857', '#ffdeed'], art: '<path d="m12 38 20 12 20-12-20-12z" fill="currentColor" opacity=".45"/><path d="m12 29 20 12 20-12-20-12z" fill="currentColor" opacity=".75"/><path d="m12 20 20 12 20-12-20-12z" fill="#fff"/>' },
    bond: { label: '債券防守', colors: ['#20a595', '#12645d', '#cdfff1'], art: '<path d="m32 11 17 7v13c0 11-10 18-17 21-7-3-17-10-17-21V18z" fill="currentColor" opacity=".88"/><path d="m23 31 6 6 13-14" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' },
    dividend: { label: '股息收益', colors: ['#e5a63b', '#96601c', '#fff1bd'], art: '<ellipse cx="29" cy="43" rx="16" ry="6" fill="currentColor"/><path d="M13 35v7c0 8 32 8 32 0v-7" fill="currentColor" opacity=".6"/><ellipse cx="29" cy="34" rx="16" ry="6" fill="#fff"/><path d="M29 26V13m-6 6 6 6 6-6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="46" cy="18" r="7" fill="currentColor" opacity=".9"/>' },
    tech: { label: '科技晶片', colors: ['#418dd7', '#265090', '#d6f4ff'], art: '<path d="M23 10v7m9-7v7m9-7v7M23 47v7m9-7v7m9-7v7M10 23h7m-7 9h7m-7 9h7m30-18h7m-7 9h7m-7 9h7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><rect x="17" y="17" width="30" height="30" rx="7" fill="#fff"/><rect x="24" y="24" width="16" height="16" rx="4" fill="currentColor"/><path d="m28 32 3 3 6-7" stroke="#3978b7" stroke-width="2" fill="none"/>' },
    global: { label: '全球市場', colors: ['#677bd6', '#354379', '#e3e9ff'], art: '<circle cx="32" cy="32" r="20" fill="currentColor" opacity=".22"/><circle cx="32" cy="32" r="19" fill="none" stroke="#fff" stroke-width="2.5"/><ellipse cx="32" cy="32" rx="9" ry="19" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14 24h36M13 39h38M32 13v38" stroke="currentColor" stroke-width="2.5"/>' },
    insight: { label: '智慧分析', colors: ['#378b83', '#184f53', '#d1fff0'], art: '<path d="M14 46V33m10 13V27m10 19V20" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path d="m44 10 3.2 8.8L56 22l-8.8 3.2L44 34l-3.2-8.8L32 22l8.8-3.2z" fill="#fff"/><circle cx="47" cy="44" r="5" fill="currentColor" opacity=".65"/>' }
  };
  const PRESETS = Object.keys(ICONS).filter(id => id !== 'insight').map(id => [id, ICONS[id].label]);
  function inferIcon(a) {
    a = a || {};
    if (ICONS[a.iconPreset] && a.iconPreset !== 'insight') return a.iconPreset;
    const info = isObj(a.marketInfo) ? a.marketInfo : {};
    const type = a.typeOverride || info.instrumentType || '', words = [a.name, a.group, a.industryOverride, info.industry].join(' ');
    if (/債|bond|treasury/i.test(words)) return 'bond';
    if (/股息|高息|dividend/i.test(words)) return 'dividend';
    if (type === 'etf' || (a.market === 'TW' && /^00\d/.test(a.symbol || ''))) return 'etf';
    if (type === 'fund') return 'fund';
    if (/半導體|科技|晶|semiconductor|technology/i.test(words)) return 'tech';
    return 'stock';
  }
  function iconSvg(key) {
    const v = ICONS[key] || ICONS.stock, light = v.colors[0], dark = v.colors[1], ink = v.colors[2];
    return `<svg class="stock-designed-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect x="1" y="1" width="62" height="62" rx="17" fill="${dark}"/><path d="M18 1h28a17 17 0 0 1 17 17v24C39 53 15 36 1 34V18A17 17 0 0 1 18 1Z" fill="${light}"/><path d="M18 2h28a16 16 0 0 1 16 16" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><g color="${ink}">${v.art}</g></svg>`;
  }
  const CUSTOM_OK = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  /* 標的小圖示：5.0 設成「代號文字」或上傳自訂圖片時照樣顯示 */
  function avatar(a) {
    a = a || {};
    const symbol = String(a.symbol || '').trim().toUpperCase();
    if (a.iconMode === 'symbol') {
      const hue = Array.from(String(a.market + ':' + symbol)).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
      return `<span class="sm-avatar sm-avatar-text" style="--sm-hue:${hue}" aria-hidden="true">${esc(symbol.slice(0, 4))}</span>`;
    }
    if (a.iconMode === 'custom' && typeof a.iconData === 'string' && a.iconData.length <= 140000 && CUSTOM_OK.test(a.iconData)) {
      return `<span class="sm-avatar sm-avatar-img" aria-hidden="true"><img src="${esc(a.iconData)}" alt="" width="32" height="32"></span>`;
    }
    return `<span class="sm-avatar" aria-hidden="true">${iconSvg(inferIcon(a))}</span>`;
  }

  /* ---------- 資料：交易日曆、歷史收盤、休市確認 ---------- */
  let cacheVersion = 0;
  function readCache() { try { const v = JSON.parse(root.localStorage.getItem(CACHE_KEY) || '{}'); return isObj(v) ? v : {}; } catch (err) { return {}; } }
  function writeCache(c) { cacheVersion++; try { root.localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (err) { /* 空間不足就只留在記憶體 */ } }
  try { root.addEventListener('salarymate-reference', () => { cacheVersion++; }); } catch (err) { /* 沒有視窗事件 */ }
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  function withTimeout(signal, ms) {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), ms);
    const stop = () => c.abort();
    if (signal) { if (signal.aborted) c.abort(); else signal.addEventListener('abort', stop, { once: true }); }
    return { signal: c.signal, done: () => { clearTimeout(timer); if (signal) signal.removeEventListener('abort', stop); } };
  }
  async function fetchJson(url, init, signal, ms) {
    if (offline()) throw Error('目前離線');
    const t = withTimeout(signal, ms || 15000);
    try {
      const r = await fetch(url, Object.assign({ credentials: 'omit', signal: t.signal }, init || {}));
      if (!r.ok) throw Error(`行情服務暫時無法使用（${r.status}）`);
      return await r.json();
    } catch (err) {
      if (signal && signal.aborted) throw err;
      if (err && err.name === 'AbortError') throw Error('查詢逾時');
      throw err;
    } finally { t.done(); }
  }
  const post = (path, body, signal, ms) => fetchJson(SERVICE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, signal, ms);
  const isoDay = ms => new Date(ms).toISOString().slice(0, 10);

  let fetchedCalendars = null;
  function storedCalendars() {
    if (fetchedCalendars) return fetchedCalendars;
    const c = readCache();
    fetchedCalendars = isObj(c.calendars) && isObj(c.calendars.data) ? c.calendars.data : {};
    return fetchedCalendars;
  }
  /* 行情服務的最新交易日曆（6 小時內查過就不再查） */
  /* 快取裡的各項資料由不同的下載同時更新：寫入前重新讀一次，只改自己那一項，避免互相蓋掉 */
  function updateCache(fn) { const c = readCache(); fn(c); writeCache(c); }
  async function refreshCalendars(signal) {
    const c0 = readCache();
    if (c0.calendars && Date.now() - Number(c0.calendars.at || 0) < 6 * 3600000) return;
    let entry;
    try {
      const d = await post('sessions', {}, signal, 10000);
      if (!d || !isObj(d.calendars)) throw Error('format');
      fetchedCalendars = mergeCalendars({}, d.calendars);
      entry = { at: Date.now(), data: fetchedCalendars };
    } catch (err) {
      if (signal && signal.aborted) throw err;
      entry = { at: Date.now() - 5 * 3600000, data: storedCalendars() };  // 一小時後再試
    }
    updateCache(c => { c.calendars = entry; });
  }
  /* 證交所「市場開休市日期」（最新公布的一年）：{stat:'ok', fields:['日期','名稱','說明'], data:[['2027-01-01','中華民國開國紀念日','…'], …]}，
     一天一筆。名稱有「開始交易」「最後交易」的是交易日，其餘（含「市場無交易，僅辦理結算交割作業」）是休市。
     也接受 OpenAPI 的 [{Date:'1160101', Name, Description}] 格式 */
  function rocDate(s) {
    s = String(s == null ? '' : s).trim();
    let m = /^(\d{3})(\d{2})(\d{2})$/.exec(s) || /^(\d{2,3})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/.exec(s), y;
    if (m) y = +m[1] + 1911;
    else if ((m = /^(\d{4})[\/.\-]?(\d{2})[\/.\-]?(\d{2})$/.exec(s))) y = +m[1];
    else return '';
    const iso = y + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[3]).padStart(2, '0');
    return validDate(iso) ? iso : '';
  }
  function parseTwseSchedule(j) {
    let rows = null;
    if (isObj(j) && Array.isArray(j.data)) {
      if (j.stat != null && !/^ok$/i.test(String(j.stat))) return null;
      const f = Array.isArray(j.fields) ? j.fields.map(String) : ['日期', '名稱', '說明'];
      const di = f.indexOf('日期'), ni = f.indexOf('名稱'), xi = f.indexOf('說明');
      if (di < 0 || ni < 0) return null;
      rows = j.data.map(r => (Array.isArray(r) ? { Date: r[di], Name: r[ni], Description: xi >= 0 ? r[xi] : '' } : null));
    } else if (Array.isArray(j)) rows = j;
    if (!rows || rows.length < 5 || rows.length > 120) return null;
    const out = {};
    for (const r of rows) {
      if (!isObj(r)) return null;
      const iso = rocDate(r.Date);
      if (!iso) return null;
      const name = String(r.Name || '');
      const y = iso.slice(0, 4), day = iso.slice(5), wd = new Date(iso + 'T12:00:00Z').getUTCDay();
      const cal = out[y] = out[y] || { closed: [], open: [], early: {} };
      if (/開始交易|最後交易/.test(name) && !/無交易/.test(name)) { if (wd === 0 || wd === 6) cal.open.push(day); }
      else if (cal.closed.indexOf(day) < 0) cal.closed.push(day);
    }
    const years = Object.keys(out);
    if (!years.length || years.length > 2) return null;
    for (const y of years) { out[y].closed.sort(); out[y].open.sort(); if (!calendarValid(out[y], y)) return null; }
    return { TW: out };
  }
  /* 證交所最新一年的開休市表（通常每年 12 月前公布隔年）。一天查一次，失敗 4 小時後再試 */
  async function refreshSchedules(signal, force) {
    const c0 = readCache();
    if (!force && c0.twse && Date.now() - Number(c0.twse.at || 0) < 24 * 3600000) return;
    let parsed = null, ok = false;
    try {
      parsed = parseTwseSchedule(await fetchJson(TWSE_SCHEDULE, null, signal, 12000));
      ok = Boolean(parsed);
    } catch (err) {
      if (signal && signal.aborted) throw err;
    }
    updateCache(c => {
      const prev = c.twse && isObj(c.twse.data) ? c.twse.data : {};
      c.twse = ok ? { at: Date.now(), data: mergeCalendars(prev, parsed) } : { at: Date.now() - 20 * 3600000, data: prev };
    });
  }
  /* 那一年還沒有證交所開休市表時，用政府行政機關辦公日曆推估：國定假日、補假不交易，週末（含補班日）不交易。
     農曆年前的「無交易、僅結算」日推不出來，過去之後由加權指數補上 */
  function withGovernment(calendars, now) {
    const R = root.SalaryMateReference;
    if (!R || typeof R.govRows !== 'function') return calendars;
    const y = new Date(now + 8 * 3600000).getUTCFullYear();
    let out = calendars;
    [y - 1, y, y + 1].forEach(year => {
      if (out.TW[year]) return;
      const rows = R.govRows(year);
      if (!Array.isArray(rows) || rows.length < 365) return;
      const closed = rows.filter(r => r[1] && [0, 6].indexOf(new Date(r[0] + 'T12:00:00Z').getUTCDay()) < 0).map(r => String(r[0]).slice(5));
      if (out === calendars) out = mergeCalendars(calendars, {});
      out.TW[year] = { closed: closed.sort(), open: [], early: {}, derived: 'gov' };
    });
    return out;
  }
  /* 加權指數（台股）／SPY（美股）有成交的日子；日曆沒列出、指數也沒成交的平日視為臨時休市 */
  async function referenceDays(market, signal, now) {
    const c = readCache();
    c.reference = isObj(c.reference) ? c.reference : {};
    const hit = c.reference[market];
    if (hit && Array.isArray(hit.dates) && isoDay(hit.at) === isoDay(now) && Date.now() - hit.at < 6 * 3600000) return hit;
    const url = FINMIND + (market === 'TW' ? 'dataset=TaiwanStockPrice&data_id=TAIEX' : 'dataset=USStockPrice&data_id=SPY') + '&start_date=' + isoDay(now - 150 * 86400000);
    const j = await fetchJson(url, null, signal, 15000);
    const dates = (j && Array.isArray(j.data) ? j.data : []).map(r => String(r && r.date || '')).filter(validDate).sort();
    if (dates.length < 20) throw Error('reference');
    const entry = { at: Date.now(), dates };
    updateCache(c2 => { c2.reference = isObj(c2.reference) ? c2.reference : {}; c2.reference[market] = entry; });
    return entry;
  }
  /* 指數涵蓋期間內、日曆沒有列為休市但指數也沒有成交的平日 → 加進休市日；那一年還沒有日曆時，用指數推出已經過去的部分 */
  function withReference(calendars, market, ref) {
    if (!ref || !Array.isArray(ref.dates) || ref.dates.length < 20) return calendars;
    const out = mergeCalendars(calendars, {}), have = new Set(ref.dates);
    const first = Date.parse(ref.dates[0] + 'T12:00:00Z'), end = Date.parse(last(ref.dates) + 'T12:00:00Z');
    for (let t = first; t <= end; t += 86400000) {
      const date = isoDay(t), year = date.slice(0, 4), day = date.slice(5), wd = new Date(t).getUTCDay();
      if (!out[market][year]) out[market][year] = { closed: [], open: [], early: {}, derived: true };
      const cal = out[market][year];
      if (wd === 0 || wd === 6 || have.has(date) || cal.closed.indexOf(day) >= 0) continue;
      cal.closed.push(day);
    }
    Object.keys(out[market]).forEach(y => { out[market][y].closed.sort(); });
    return out;
  }
  /* 內建日曆 ＋ 行情服務 ＋ 證交所開休市表 ＋ 政府日曆推估 ＋ 指數確認的臨時休市。結果依快取版本記住，避免每次重算 */
  const calMemo = new Map();
  function calendarsFor(market, now) {
    now = now == null ? Date.now() : now;
    const key = market + ':' + cacheVersion + ':' + new Date(now + 8 * 3600000).toISOString().slice(0, 10);
    if (calMemo.has(key)) return calMemo.get(key);
    let merged = mergeCalendars(BASE_CALENDARS, storedCalendars());
    const c = readCache();
    if (market === 'TW' && c.twse && isObj(c.twse.data)) merged = mergeCalendars(merged, c.twse.data);
    if (market === 'TW') merged = withGovernment(merged, now);
    const ref = isObj(c.reference) ? c.reference[market] : null;
    const result = ref ? withReference(merged, market, ref) : merged;
    if (calMemo.size > 8) calMemo.clear();
    calMemo.set(key, result);
    return result;
  }
  /* 給 5.0 與行情引擎用：兩個市場合併後的日曆 */
  function autoCalendars(now) { return { TW: calendarsFor('TW', now).TW, US: calendarsFor('US', now).US }; }
  /* 某市場當地某一天：是否休市、是否提早收盤；沒有那一年的日曆回傳 null */
  function dayInfo(market, iso, now) {
    const cals = calendarsFor(market, now), cal = cals[market] && cals[market][String(iso).slice(0, 4)];
    if (!cal) return null;
    const day = String(iso).slice(5), wd = new Date(iso + 'T12:00:00Z').getUTCDay();
    return { closed: cal.closed.indexOf(day) >= 0 || ([0, 6].indexOf(wd) >= 0 && cal.open.indexOf(day) < 0), early: (cal.early && cal.early[day]) || '' };
  }
  /* 背景更新：行情服務日曆、證交所開休市表、指數成交日（各自有快取期限，重複呼叫不會重複下載） */
  let warming = null;
  function warmCalendars(market, force) {
    if (warming) return warming;
    if (offline()) return Promise.resolve(false);
    const now = Date.now(), markets = market ? [market] : ['TW', 'US'];
    warming = Promise.all([
      refreshCalendars().catch(() => null),
      refreshSchedules(null, force).catch(() => null)
    ].concat(markets.map(m => referenceDays(m, null, now).catch(() => null)))).then(() => true, () => false).then(v => { warming = null; cacheVersion++; return v; });
    return warming;
  }
  /* 各年度日曆的來源（設定頁顯示用）：builtin 內建、service 行情服務、twse 證交所、gov 政府日曆推估 */
  function calendarSources(now) {
    now = now == null ? Date.now() : now;
    const c = readCache(), out = { TW: {}, US: {}, twseAt: c.twse ? Number(c.twse.at || 0) : 0, reference: {} };
    ['TW', 'US'].forEach(m => {
      Object.keys(BASE_CALENDARS[m] || {}).forEach(y => { out[m][y] = 'builtin'; });
      const svc = storedCalendars();
      Object.keys((svc && svc[m]) || {}).forEach(y => { if (!out[m][y]) out[m][y] = 'service'; });
      const ref = isObj(c.reference) ? c.reference[m] : null;
      out.reference[m] = ref ? Number(ref.at || 0) : 0;
    });
    if (c.twse && isObj(c.twse.data) && isObj(c.twse.data.TW)) Object.keys(c.twse.data.TW).forEach(y => { if (out.TW[y] !== 'builtin') out.TW[y] = 'twse'; });
    const merged = calendarsFor('TW', now).TW;
    Object.keys(merged).forEach(y => { if (!out.TW[y] && merged[y].derived === 'gov') out.TW[y] = 'gov'; });
    return out;
  }

  function exDividendDays(a) {
    const set = new Set(), M = root.SalaryMateMarket;
    if (!M || a.market !== 'TW') return set;
    try {
      const d = M.dividendData(), sym = String(a.symbol || '').toUpperCase().trim();
      const ev = d.div[sym] && Array.isArray(d.div[sym].events) ? d.div[sym].events : [];
      ev.forEach(e => { if (validDate(e.exDate)) set.add(e.exDate); });
      (d.t48u || []).forEach(r => { if (r.symbol === sym && validDate(r.exDate)) set.add(r.exDate); });
    } catch (err) { /* 沒有配息資料就不標示 */ }
    return set;
  }
  async function serviceHistory(a, signal) {
    const sym = String(a.symbol).toUpperCase();
    const d = await post('history', { market: a.market, symbol: sym }, signal, 15000);
    const h = d && d.history;
    if (!h || !Array.isArray(h.bars) || !d || !Array.isArray(d.errors)) throw Error('行情回傳格式不正確。');
    if (h.market !== a.market || h.symbol !== sym || h.currency !== a.currency) throw Error('歷史行情與目前標的不符');
    return Object.assign({}, h, { via: 'service' });
  }
  async function finmindHistory(a, signal, now) {
    const sym = String(a.symbol).toUpperCase();
    if (a.market === 'TW' && root.SalaryMateMarket) { try { await root.SalaryMateMarket.fetchDividends([a], { signal }); } catch (err) { /* 沒有也沒關係 */ } }
    const url = FINMIND + (a.market === 'TW' ? 'dataset=TaiwanStockPrice&data_id=' : 'dataset=USStockPrice&data_id=') + encodeURIComponent(sym) + '&start_date=' + isoDay(now - 116 * 86400000);
    const j = await fetchJson(url, null, signal, 15000);
    const rows = j && Array.isArray(j.data) ? j.data : [];
    if (!rows.length) throw Error(`查不到 ${sym} 的歷史收盤價`);
    const ex = exDividendDays(a);
    const bars = rows.map(r => {
      const b = { date: String(r.date), close: Number(a.market === 'TW' ? r.close : r.Close), corporateAction: false };
      if (a.market === 'TW') b.nonComparable = ex.has(b.date);
      return b;
    }).filter(b => validDate(b.date) && b.close > 0);
    return { market: a.market, symbol: sym, currency: a.currency, bars, partial: false, adjustment: 'unadjusted', source: a.market === 'TW' ? 'FinMind 台股日收盤（證交所／櫃買中心）' : 'FinMind 美股日收盤', sourceUrl: '', fetchedAt: new Date().toISOString(), via: 'finmind' };
  }

  const memo = new Map();
  const keyOf = a => a.market + ':' + String(a.symbol || '').toUpperCase().trim();
  /* 讀取（必要時下載）一檔標的的歷史收盤，回傳分析結果。10 分鐘內查過就用記憶體裡的資料 */
  async function load(a, opts) {
    opts = opts || {};
    if (!supported(a)) throw Error('只支援台股、美股的股票與 ETF');
    const now = opts.now == null ? Date.now() : opts.now, key = keyOf(a);
    let entry = memo.get(key);
    if (!entry || opts.force || Date.now() - entry.loaded >= FRESH) {
      try { await refreshCalendars(opts.signal); } catch (err) { if (opts.signal && opts.signal.aborted) throw err; }
      if (a.market === 'TW') { try { await refreshSchedules(opts.signal); } catch (err) { if (opts.signal && opts.signal.aborted) throw err; } }
      const errors = [];
      let h = null;
      try { h = await serviceHistory(a, opts.signal); } catch (err) { if (opts.signal && opts.signal.aborted) throw err; errors.push(err.message); }
      if (!h) { try { h = await finmindHistory(a, opts.signal, now); } catch (err) { if (opts.signal && opts.signal.aborted) throw err; errors.push(err.message); } }
      if (!h) throw Error(last(errors) || '歷史行情暫時無法取得');
      if (memo.size >= 24 && !memo.has(key)) memo.delete(memo.keys().next().value);
      entry = { data: h, loaded: Date.now() };
      memo.set(key, entry);
    }
    let calendars = calendarsFor(a.market, now), result = analyze(entry.data, { now, calendars });
    if (result.status !== 'ready' && result.issues.some(x => /近期交易日有缺價|交易日曆尚未確認/.test(x))) {
      try {
        const ref = await referenceDays(a.market, opts.signal, now);
        calendars = withReference(calendars, a.market, ref);
        result = analyze(entry.data, { now, calendars });
      } catch (err) { if (opts.signal && opts.signal.aborted) throw err; }
    }
    return { history: entry.data, result, loaded: entry.loaded, fresh: Date.now() - entry.loaded < FRESH };
  }
  function cached(a) {
    const entry = memo.get(keyOf(a));
    if (!entry) return null;
    const now = Date.now();
    return { history: entry.data, result: analyze(entry.data, { now, calendars: calendarsFor(a.market, now) }), loaded: entry.loaded, fresh: now - entry.loaded < FRESH };
  }
  function clearData() {
    memo.clear(); fetchedCalendars = null; calMemo.clear(); cacheVersion++;
    try { root.localStorage.removeItem(CACHE_KEY); } catch (err) { /* 忽略 */ }
  }

  /* 分析說明（與 5.0 相同的文字） */
  const METHOD = [
    '本功能在本機依固定規則計算，不是生成式 AI，也不預測勝率。至少使用 60 個交易日：20／60 日簡單移動平均、Wilder RSI(14)、20 日對數報酬波動（乘以 √252 年化）與 60 日最大回落。',
    '分批買入觀察：收盤高於 20 日均線、20 日均線高於 60 日且比 5 日前上升；RSI 45–65、距 20 日線小於 5%、年化波動小於 60%。減碼評估：收盤低於 20 日線、20 日線低於 60 日且 RSI 小於 45。其他情況依過熱、偏弱或中性顯示觀察。這些是本版觀察規則，未經獲利回測驗證。',
    '過期、缺價、少於 60 筆或近期單日跳動達 20% 等情況暫停建議。未還原價格可能受除權息、分割影響；尚未涵蓋所有公司事件。分析不會替你下單或更動記帳資料。查詢只送出市場與代號，部位占比留在本機計算。'
  ];

  root.SalaryMateInsights = Object.freeze({
    version: '7.6.1',
    supported, analyze, rsi, expectedClose, marketSession, chart, load, cached, clearData, keyOf, METHOD,
    autoCalendars, dayInfo, warmCalendars, calendarSources,
    icons: Object.freeze({ presets: PRESETS, infer: inferIcon, svg: iconSvg, avatar }),
    fmt, esc,
    _test: { BASE_CALENDARS, mergeCalendars, withReference, withGovernment, calendarsFor, refreshCalendars, refreshSchedules, parseTwseSchedule, rocDate, referenceDays, serviceHistory, finmindHistory, exDividendDays, memo }
  });
})(window);
/* SalaryMate v7.6 公開資料自動更新（7.0、6.0、5.0 三個介面共用）
   ・政府行政機關辦公日曆（人事行政總處公告）：新年度公布後自動下載。來源是 TaiwanCalendar 開放資料轉檔
     （GitHub），內建已有的年份先逐日比對，差異過大就不採用
   ・勞健保級距：依薪資年度套用對應的分級表與費率。115 年為官方分級表；116 年勞保依勞動部 115/11/17 公告，
     健保署尚未公告，先依最低工資推算並標示「預估」
   ・只下載公開資料，不會傳送任何個人資料 */
(function (root) {
  'use strict';

  var VERSION = '7.6.1';
  var KEY = 'salarymate_reference_updates';
  var DAY = 86400000;
  var CAL_SOURCES = [
    { name: 'GitHub', url: function (y) { return 'https://raw.githubusercontent.com/ruyut/TaiwanCalendar/master/data/' + y + '.json'; } },
    { name: 'jsDelivr', url: function (y) { return 'https://cdn.jsdelivr.net/gh/ruyut/TaiwanCalendar/data/' + y + '.json'; } }
  ];
  var CAL_PAGE = 'https://data.gov.tw/dataset/14718';

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function taipeiYear(now) {
    var d = new Date((now == null ? Date.now() : now) + 8 * 3600000);
    return d.getUTCFullYear();
  }
  function read() {
    try { var v = JSON.parse(root.localStorage.getItem(KEY) || 'null'); return isObj(v) ? v : {}; } catch (e) { return {}; }
  }
  function write(v) { try { root.localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function offline() { return root.navigator && root.navigator.onLine === false; }
  function getJson(url, ms) {
    var c = new AbortController(), timer = setTimeout(function () { c.abort(); }, ms || 12000);
    return fetch(url, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: c.signal })
      .then(function (r) { if (r.status === 404) { var e = new Error('not published'); e.code = 404; throw e; } if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  /* ---------- 政府行政機關辦公日曆 ---------- */
  function builtinYear(year) {
    var ref = root.SalaryMateReferenceData;
    var rows = ref && isObj(ref.calendar) ? ref.calendar[String(year)] : null;
    return Array.isArray(rows) && rows.length >= 365 ? rows : null;
  }
  /* TaiwanCalendar：[{date:'20270101', week:'五', isHoliday:true, description:'開國紀念日'}]，一年一天一筆 */
  function parseYear(json, year) {
    if (!Array.isArray(json)) return null;
    var days = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
    if (json.length !== days) return null;
    var out = [], t = Date.UTC(year, 0, 1);
    for (var i = 0; i < json.length; i++, t += DAY) {
      var r = json[i], d = new Date(t);
      var want = d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
      if (!isObj(r) || String(r.date) !== want || typeof r.isHoliday !== 'boolean') return null;
      var note = String(r.description == null ? '' : r.description).trim();
      if (note.length > 40) return null;
      var wd = d.getUTCDay();
      /* 平日放假一定要有說明（國定假日、補假） */
      if (r.isHoliday && wd !== 0 && wd !== 6 && !note) return null;
      out.push([want.slice(0, 4) + '-' + want.slice(4, 6) + '-' + want.slice(6), r.isHoliday, note]);
    }
    var off = out.filter(function (x) { return x[1]; }).length;
    if (off < 100 || off > 140) return null;
    return out;
  }
  function differences(a, b) {
    var map = {}, n = 0;
    (a || []).forEach(function (r) { map[r[0]] = Boolean(r[1]); });
    (b || []).forEach(function (r) { if (map[r[0]] !== Boolean(r[1])) n++; });
    return n;
  }
  function fetchYear(year) {
    var i = 0, lastErr = null;
    var next = function () {
      if (i >= CAL_SOURCES.length) return Promise.reject(lastErr || new Error('unavailable'));
      var src = CAL_SOURCES[i++];
      return getJson(src.url(year), 12000).then(function (j) {
        var rows = parseYear(j, year);
        if (!rows) throw new Error('format');
        return { rows: rows, src: src.name };
      }).catch(function (e) {
        lastErr = e;
        if (e && e.code === 404) return Promise.reject(e);  // 還沒公布：不用再試其他鏡像
        return next();
      });
    };
    return next();
  }
  var pending = null;
  /* 檢查今年與明年。已有資料的年份每 7 天檢查一次是否修正；還沒有的年份每天檢查一次 */
  function refresh(opts) {
    opts = opts || {};
    if (pending) return pending;
    if (offline() || typeof fetch !== 'function') return Promise.resolve({ changed: false, offline: true });
    var now = opts.now == null ? Date.now() : opts.now, y = taipeiYear(now);
    var st = read();
    st.calendar = isObj(st.calendar) ? st.calendar : {};
    st.checked = isObj(st.checked) ? st.checked : {};
    var years = [y, y + 1].filter(function (yr) {
      var have = Boolean(builtinYear(yr) || st.calendar[yr]);
      var last = num(st.checked[yr]);
      return opts.force || now - last > (have ? 7 : 1) * DAY;
    });
    if (!years.length) return Promise.resolve({ changed: false });
    var changed = [];
    pending = years.reduce(function (p, yr) {
      return p.then(function () {
        return fetchYear(yr).then(function (got) {
          st = read();
          st.calendar = isObj(st.calendar) ? st.calendar : {};
          st.checked = isObj(st.checked) ? st.checked : {};
          st.checked[yr] = now;
          var base = builtinYear(yr), prev = st.calendar[yr] ? st.calendar[yr].rows : null;
          /* 內建已有的年份：只接受小幅修正（例如調整補假），差太多代表來源有問題 */
          if (base && differences(base, got.rows) > 12) { st.lastError = yr + ' 年資料與內建差異過大，未採用'; write(st); return; }
          var same = differences(prev || base, got.rows) === 0 && (prev || base);
          if (!same) {
            st.calendar[yr] = { rows: got.rows, at: now, src: got.src };
            changed.push(yr);
          }
          delete st.lastError;
          write(st);
        }).catch(function (e) {
          st = read();
          st.checked = isObj(st.checked) ? st.checked : {};
          st.checked[yr] = now - (e && e.code === 404 ? 0 : 20 * 3600000);   // 連線失敗：4 小時後再試
          if (!(e && e.code === 404)) st.lastError = '連線失敗，稍後自動重試';
          write(st);
        });
      });
    }, Promise.resolve()).then(function () {
      pending = null;
      if (changed.length) {
        try { root.dispatchEvent(new CustomEvent('salarymate-reference', { detail: { calendar: changed } })); } catch (e) { /* 舊瀏覽器 */ }
      }
      return { changed: changed.length > 0, years: changed };
    }, function (e) { pending = null; throw e; });
    return pending;
  }
  /* 把下載到的年份併進「日期 → {off, note}」的對照表（6.0／7.0 的出勤月曆用） */
  function mergeCalendar(map) {
    var st = read(), n = 0;
    if (!isObj(st.calendar) || !map || typeof map.set !== 'function') return 0;
    Object.keys(st.calendar).forEach(function (yr) {
      var v = st.calendar[yr];
      if (!v || !Array.isArray(v.rows)) return;
      v.rows.forEach(function (r) { map.set(r[0], { off: Boolean(r[1]), note: String(r[2] || '') }); n++; });
    });
    return n;
  }
  /* 5.0 的參考資料：把下載到的年份加進 calendar（凍結前呼叫） */
  function withUpdates(ref) {
    var st = read();
    if (!isObj(ref) || !isObj(ref.calendar) || !isObj(st.calendar)) return ref;
    var cal = {};
    Object.keys(ref.calendar).forEach(function (y) { cal[y] = ref.calendar[y]; });
    Object.keys(st.calendar).forEach(function (y) { if (st.calendar[y] && Array.isArray(st.calendar[y].rows)) cal[y] = st.calendar[y].rows; });
    var out = {};
    Object.keys(ref).forEach(function (k) { out[k] = ref[k]; });
    out.calendar = cal;
    return out;
  }
  /* 某一天在政府日曆上是不是放假：true／false；沒有資料回傳 null */
  function govDay(iso) {
    var y = String(iso).slice(0, 4), st = read();
    var rows = st.calendar && st.calendar[y] && Array.isArray(st.calendar[y].rows) ? st.calendar[y].rows : builtinYear(y);
    if (!rows) return null;
    var idx = Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(+y, 0, 1)) / DAY);
    var r = rows[idx];
    return r && r[0] === iso ? { off: Boolean(r[1]), note: String(r[2] || '') } : null;
  }
  /* 某一年的政府日曆（下載的優先，其次內建）：[[日期, 放假, 說明], ...] */
  function govRows(year) {
    var st = read(), y = String(year);
    if (st.calendar && st.calendar[y] && Array.isArray(st.calendar[y].rows)) return st.calendar[y].rows;
    return builtinYear(y);
  }
  function govYears() {
    var st = read(), out = {};
    var ref = root.SalaryMateReferenceData;
    if (ref && isObj(ref.calendar)) Object.keys(ref.calendar).forEach(function (y) { out[y] = { year: +y, source: 'builtin' }; });
    if (isObj(st.calendar)) Object.keys(st.calendar).forEach(function (y) { if (st.calendar[y]) out[y] = { year: +y, source: 'fetched', at: st.calendar[y].at, src: st.calendar[y].src }; });
    return Object.keys(out).sort().map(function (y) { return out[y]; });
  }

  /* ---------- 勞健保級距 ---------- */
  /* 每月最低工資（勞保、健保第 1 級） */
  var MIN_WAGE = { 2025: 28590, 2026: 29500, 2027: 30900 };
  /* 勞保普通事故費率（另加就業保險 1%）；健保 5.17%，自付比例：勞保 20%、健保 30% */
  var ORDINARY = { 2023: 0.11, 2024: 0.11, 2025: 0.115, 2026: 0.115, 2027: 0.12 };
  var EMPLOYMENT = 0.01, HEALTH = 0.0517;
  var NOTES = {
    2027: { labor: 'official', health: 'estimate', laborNote: '勞動部 115 年 11 月 17 日公告：第 1 級 30,900 元，刪除 30,300 元，其餘不變', healthNote: '健保署尚未公告 116 年分級表，依最低工資 30,900 元推算' }
  };
  var BASE_YEAR = 2026;
  function knownYears() { return Object.keys(MIN_WAGE).map(Number).filter(function (y) { return y >= BASE_YEAR; }).sort(); }
  function relabel(rows) {
    rows.sort(function (a, b) { return a.amount - b.amount; });
    return rows.map(function (r, i) {
      var min = i === 0 ? 0 : rows[i - 1].amount + 1, max = i === rows.length - 1 ? null : r.amount;
      var label = i === 0 ? r.amount + '元以下' : (max === null ? min + '元以上' : min + '元至' + max + '元');
      return { group: r.group, grade: String(i + 1), amount: r.amount, label: label, min: min, max: max };
    });
  }
  /* 依最低工資調整：一般勞工與健保第 1 級改為新的最低工資，低於它的級距刪除；
     部分工時、職訓、庇護性就業保留原本低於最低工資的級距並增設舊的最低工資級距，夾在新舊最低工資之間的級距刪除 */
  function shift(rows, special, oldMin, newMin) {
    var keep = rows.filter(function (r) {
      if (special) return r.amount <= oldMin || r.amount > newMin;
      return r.amount > newMin;
    }).map(function (r) { return { group: r.group, amount: r.amount }; });
    if (!keep.some(function (r) { return r.amount === newMin; })) keep.push({ group: rows[0] ? rows[0].group : '', amount: newMin });
    return relabel(keep);
  }
  var tableMemo = {};
  function tables(year, ref) {
    ref = ref || root.SalaryMateReferenceData;
    if (!ref || !Array.isArray(ref.labor) || !Array.isArray(ref.health)) return null;
    var years = knownYears(), want = Math.max(BASE_YEAR, Math.min(years[years.length - 1], year || BASE_YEAR));
    var key = want + ':' + ref.labor.length + ':' + ref.health.length;
    if (tableMemo[key]) return tableMemo[key];
    var labor = ref.labor.slice(), health = ref.health.slice();
    for (var y = BASE_YEAR + 1; y <= want; y++) {
      var oldMin = MIN_WAGE[y - 1], newMin = MIN_WAGE[y];
      var groups = {};
      labor.forEach(function (r) { (groups[r.group] = groups[r.group] || []).push(r); });
      labor = [];
      Object.keys(groups).forEach(function (g) { labor = labor.concat(shift(groups[g], g !== '一般勞工', oldMin, newMin)); });
      health = shift(health, false, oldMin, newMin);
    }
    var n = NOTES[want] || {};
    return (tableMemo[key] = { year: want, labor: labor, health: health, minWage: MIN_WAGE[want], laborStatus: want === BASE_YEAR ? 'official' : (n.labor || 'estimate'), healthStatus: want === BASE_YEAR ? 'official' : (n.health || 'estimate'), laborNote: n.laborNote || '', healthNote: n.healthNote || '' });
  }
  function rates(year) {
    var ys = Object.keys(ORDINARY).map(Number).sort(), use = ys[0];
    ys.forEach(function (y) { if (y <= year) use = y; });
    return { year: year, ordinary: ORDINARY[use], employment: EMPLOYMENT, health: HEALTH, laborTotal: Math.round((ORDINARY[use] + EMPLOYMENT) * 1000) / 1000, exact: ORDINARY[year] != null };
  }
  function round(x) { return Math.round(Math.round(x * 1e6) / 1e6); }
  /* 與 6.0／7.0 的 lookupInsuranceBrackets 相同的回傳格式，多了年度與資料狀態 */
  function insurance(monthlyWage, groupName, year, ref) {
    year = Math.round(num(year)) || taipeiYear();
    var t = tables(year, ref);
    if (!t) return null;
    var wage = Math.max(1, Math.ceil(num(monthlyWage)));
    var laborRows = t.labor.filter(function (r) { return r.group === (groupName || '一般勞工'); });
    if (!laborRows.length) laborRows = t.labor.filter(function (r) { return r.group === '一般勞工'; });
    var pick = function (rows) { return rows.filter(function (r) { return wage >= r.min && (r.max === null || wage <= r.max); })[0] || rows[rows.length - 1]; };
    var lm = pick(laborRows), hm = pick(t.health), rt = rates(year);
    var laborFee = round(lm.amount * rt.ordinary * 0.2) + round(lm.amount * rt.employment * 0.2);
    var healthFee = round(hm.amount * rt.health * 0.3);
    var gap = year !== t.year;
    return {
      laborGrade: lm.amount, laborGradeNo: lm.grade, laborLabel: lm.label, laborFee: laborFee,
      healthGrade: hm.amount, healthGradeNo: hm.grade, healthLabel: hm.label, healthFee: healthFee,
      year: year, tableYear: t.year, minWage: t.minWage, rates: rt,
      laborStatus: gap ? 'latest' : t.laborStatus, healthStatus: gap ? 'latest' : t.healthStatus,
      note: gap ? (year > t.year ? '尚未取得 ' + year + ' 年分級表，暫用 ' + t.year + ' 年' : year + ' 年分級表未內建，暫用 ' + t.year + ' 年') : [t.laborNote, t.healthNote].filter(Boolean).join('；')
    };
  }
  function statusText(s) { return ({ official: '官方公告', estimate: '預估', latest: '沿用最新' })[s] || ''; }

  /* ---------- 設定頁：自動更新的公開資料一覽 ---------- */
  function fmtDay(ms) { if (!ms) return ''; var d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function overview(now) {
    now = now == null ? Date.now() : now;
    var y = taipeiYear(now), st = read(), SI = root.SalaryMateInsights;
    var gov = govYears(), have = {};
    gov.forEach(function (g) { have[g.year] = g; });
    var nextGov = have[y + 1]
      ? (y + 1) + ' 年' + (have[y + 1].source === 'fetched' ? '已於 ' + fmtDay(have[y + 1].at) + ' 自動下載' : '已內建') + '；' + (y + 2) + ' 年公布後會自動下載'
      : (y + 1) + ' 年' + (num(st.checked && st.checked[y + 1]) ? '尚未公布，每天自動檢查' : '尚未檢查');
    var cs = SI && typeof SI.calendarSources === 'function' ? SI.calendarSources(now) : null;
    var LABEL = { builtin: '內建', service: '行情服務', twse: '證交所', gov: '依政府日曆推估' };
    var marketLine = function (m) {
      if (!cs) return '';
      return Object.keys(cs[m]).sort().filter(function (yr) { return +yr >= y - 1 && +yr <= y + 2; }).map(function (yr) { return yr + '（' + LABEL[cs[m][yr]] + '）'; }).join('、');
    };
    var ins = knownYears().map(function (yr) { var t = tables(yr); return t ? { year: yr, labor: t.laborStatus, health: t.healthStatus, minWage: t.minWage } : null; }).filter(Boolean);
    return {
      year: y,
      gov: { years: gov.map(function (g) { return g.year + (g.source === 'fetched' ? '（自動下載）' : '（內建）'); }).join('、'), next: nextGov, page: CAL_PAGE, error: st.lastError || '' },
      tw: { years: marketLine('TW'), twseAt: cs ? fmtDay(cs.twseAt) : '', referenceAt: cs ? fmtDay(cs.reference.TW) : '' },
      us: { years: marketLine('US'), referenceAt: cs ? fmtDay(cs.reference.US) : '' },
      insurance: ins
    };
  }
  /* 「立即檢查」：政府日曆、證交所開休市表、指數成交日一起更新 */
  function refreshAll() {
    var SI = root.SalaryMateInsights;
    return Promise.all([
      refresh({ force: true }).catch(function () { return null; }),
      SI && typeof SI.warmCalendars === 'function' ? SI.warmCalendars(null, true).catch(function () { return null; }) : null
    ]).then(function (r) { return r[0] || {}; });
  }

  root.SalaryMateReference = Object.freeze({
    version: VERSION, CAL_PAGE: CAL_PAGE,
    refresh: refresh, mergeCalendar: mergeCalendar, withUpdates: withUpdates, freezeWithUpdates: function (ref) { var out = ref; try { out = withUpdates(ref); } catch (e) { out = ref; } return Object.freeze(out); }, govDay: govDay, govRows: govRows, govYears: govYears,
    insurance: insurance, tables: tables, rates: rates, knownYears: knownYears, statusText: statusText, overview: overview, refreshAll: refreshAll,
    status: function () { var st = read(); return { checked: st.checked || {}, lastError: st.lastError || '', years: govYears() }; },
    clearData: function () { try { root.localStorage.removeItem(KEY); } catch (e) { /* 忽略 */ } tableMemo = {}; },
    _test: { parseYear: parseYear, differences: differences, shift: shift, MIN_WAGE: MIN_WAGE, ORDINARY: ORDINARY, KEY: KEY }
  });
})(window);
/* SalaryMate v7.6 三介面外殼
   ・依使用者的選擇載入 7.0、6.0 或 5.0 介面；三個介面原封不動、各自獨立運作
   ・三個介面共用同一份本機資料。儲存時會保留「其他介面才認得」的欄位，切換介面不會遺失資料
   ・5.0 介面沒有全勤獎金、夜班津貼欄位：讀取時轉成公司固定加項，儲存時再轉回原欄位，三邊金額一致
   ・每個介面各自記住自己的主題與動態設定
   ・6.0/7.0 與 5.0 的年終試算格式不同，各自只看得到自己的那一份，互不覆蓋
   ・切換介面前自動保留資料快照（最多 2 份），清空資料時一併刪除
   ・即時股價與預計配息由 SalaryMateMarket（market.js）提供，三個介面共用；
     配息預估設定隨備份匯出、匯入，清空資料時一併刪除
   ・v7.4：5.0 換成 v5.3.2 正式版。三個介面分別放在不執行的 JSON 區塊裡，只解析選到的那一個；
     v5.3.2 讀股票時檢查很嚴格，讀不了的欄位或交易先藏起來（存檔時原樣放回）並提示，不會整個打不開 */
(function () {
  'use strict';

  var SHELL_VERSION = '7.6.1';
  var DATA_KEY = 'salarymate_v5_full_state';
  var CHOICE_KEY = 'salarymate_ui_choice';
  var LOOKS_KEY = 'salarymate_ui_looks';
  var INTRO_KEY = 'salarymate_ui_intro_72';
  var HIDDEN_SEEN_KEY = 'salarymate_ui_hidden_seen';
  var SNAP_KEY = 'salarymate_ui_snapshots';
  var HEAD = '<!DOCTYPE html>\n<html lang="zh-Hant">\n<head>\n<meta charset="utf-8">\n';
  var DOWNLOAD_NAME = 'SalaryMate_v7.6.1_Single_HTML.html';
  var CSS = ".sx{--sx-ink:#17202B;--sx-ink-2:#3F4A58;--sx-ink-3:#5F6A7A;--sx-line:#DCE1E7;--sx-surface:#FFFFFF;--sx-page:#EDF0F3;--sx-accent:#2A43A0;--sx-accent-soft:#E8ECF8;--sx-focus:#2A43A0;font-family:\"Noto Sans TC\",\"PingFang TC\",\"Microsoft JhengHei\",\"Heiti TC\",system-ui,sans-serif;font-size:15px;line-height:1.55;color:var(--sx-ink);-webkit-font-smoothing:antialiased}.sx *,.sx *::before,.sx *::after{box-sizing:border-box}.sx button{font:inherit;color:inherit;cursor:pointer}.sx:focus-visible{outline:2px solid var(--sx-focus);outline-offset:2px}.sx-head h2,.sx-head h1{margin:0;font-size:1.47rem;font-weight:700;letter-spacing:0.01em;line-height:1.3}.sx-head p{margin:6px 0 0;color:var(--sx-ink-3);max-width:62ch}.sx-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:20px}.sx-card{position:relative;display:flex;flex-direction:column;align-items:stretch;min-width:0;padding:10px 10px 14px;text-align:left;background:var(--sx-surface);border:1px solid var(--sx-line);border-radius:16px;transition:border-color 0.15s,box-shadow 0.15s,transform 0.15s}.sx-card:hover{border-color:#AFB8C6;box-shadow:0 10px 24px -16px rgba(23,32,43,0.45)}.sx-card[aria-current=\"true\"]{border-color:var(--sx-accent);box-shadow:0 0 0 3px var(--sx-accent-soft)}.sx-card:active{transform:translateY(1px)}.sx-title{display:flex;align-items:baseline;gap:8px;margin:12px 4px 0}.sx-num{font-size:1.6rem;font-weight:750;letter-spacing:-0.01em;font-variant-numeric:tabular-nums;line-height:1}.sx-name{font-size:1rem;font-weight:650}.sx-desc{margin:6px 4px 0;color:var(--sx-ink-2);font-size:0.9rem}.sx-points{margin:8px 4px 0;padding:0;list-style:none;color:var(--sx-ink-3);font-size:0.84rem}.sx-points li{position:relative;padding-left:12px}.sx-points li::before{content:\"\";position:absolute;left:1px;top:0.72em;width:4px;height:4px;border-radius:50%;background:currentColor}.sx-cta{display:inline-flex;align-items:center;justify-content:center;align-self:flex-start;margin:12px 4px 0;padding:0 14px;height:34px;border-radius:999px;border:1px solid var(--sx-line);font-size:0.87rem;font-weight:600;color:var(--sx-ink);background:#F6F7F9}.sx-card:hover .sx-cta{background:var(--sx-ink);border-color:var(--sx-ink);color:#FFFFFF}.sx-card[aria-current=\"true\"] .sx-cta{background:var(--sx-accent);border-color:var(--sx-accent);color:#FFFFFF}.sx-note{margin:16px 0 0;color:var(--sx-ink-3);font-size:0.84rem}.sx-pv{position:relative;height:118px;border-radius:10px;overflow:hidden}.sx-pv i,.sx-pv b,.sx-pv s{position:absolute;display:block}.sx-pv7{background:#E6EAED}.sx-pv7 .side{left:0;top:0;bottom:0;width:27%;border-right:1px solid #D2D8DF}.sx-pv7 .side b{left:12%;right:14%;height:5px;border-radius:3px;background:#C3CBD5}.sx-pv7 .side b:nth-child(1){top:16px;width:44%;background:#17202B}.sx-pv7 .side b:nth-child(2){top:34px;background:#2A43A0}.sx-pv7 .side b:nth-child(3){top:48px}.sx-pv7 .side b:nth-child(4){top:62px}.sx-pv7 .slip{left:35%;right:8%;top:13px;bottom:13px;background:#FFFFFF;border-radius:6px;box-shadow:0 8px 16px -10px rgba(23,32,43,0.5)}.sx-pv7 .slip::before,.sx-pv7 .slip::after{content:\"\";position:absolute;top:58%;width:10px;height:10px;margin-top:-5px;border-radius:50%;background:#E6EAED}.sx-pv7 .slip::before{left:-5px}.sx-pv7 .slip::after{right:-5px}.sx-pv7 .slip b{left:9%;height:4px;border-radius:2px;background:#D0D6DE}.sx-pv7 .slip b:nth-child(1){top:0;left:0;right:0;height:5px;border-radius:6px 6px 0 0;background:#2A43A0}.sx-pv7 .slip b:nth-child(2){top:15px;width:46%;background:#8C96A5}.sx-pv7 .slip b:nth-child(3){top:27px;width:70%}.sx-pv7 .slip b:nth-child(4){top:37px;width:62%}.sx-pv7 .slip b:nth-child(5){top:61px;width:40%;height:7px;background:#17202B}.sx-pv7 .slip b:nth-child(6){right:9%;left:auto;top:50px;width:26px;height:26px;border-radius:50%;background:none;border:2.5px solid #C4342A;transform:rotate(-12deg)}.sx-pv6{background:radial-gradient(circle at 12% 28%,#F6D4E4 0 26%,transparent 27%),radial-gradient(circle at 88% 30%,#CAF0E7 0 28%,transparent 29%),#FFFEFA}.sx-pv6 .cap{left:6%;right:6%;top:10px;height:18px;border-radius:999px;background:#FFFFFF;border:1px solid #BCCEBF}.sx-pv6 .cap b{top:6px;width:15%;height:5px;border-radius:3px;background:#D9E4DE}.sx-pv6 .cap b:nth-child(1){left:5%;width:18%;background:#294D57}.sx-pv6 .cap b:nth-child(2){left:34%;background:#A64D79}.sx-pv6 .cap b:nth-child(3){left:52%}.sx-pv6 .cap b:nth-child(4){left:70%}.sx-pv6 .c{border-radius:12px;border:2px solid #FFFFFF;box-shadow:0 0 0 1px #C3A6BD,0 3px 0 #C2E6DD}.sx-pv6 .c:nth-child(2){left:6%;top:40px;width:52%;bottom:12px;background:#FFFFFC}.sx-pv6 .c:nth-child(3){left:63%;right:6%;top:40px;height:30px;background:#FCE2EF}.sx-pv6 .c:nth-child(4){left:63%;right:6%;top:78px;bottom:12px;background:#DEF2EB}.sx-pv6 .c:nth-child(2) b{left:10%;height:5px;border-radius:3px;background:#E3D7DF}.sx-pv6 .c:nth-child(2) b:nth-child(1){top:11px;width:44%;background:#A64D79}.sx-pv6 .c:nth-child(2) b:nth-child(2){top:25px;width:70%;height:9px;background:#294D57}.sx-pv6 .c:nth-child(2) b:nth-child(3){top:43px;width:60%}.sx-pv5{background:linear-gradient(135deg,#F1F4F7,#E2E8EE)}.sx-pv5 .side{left:5%;top:10px;bottom:10px;width:22%;border-radius:10px;background:rgba(255,255,255,0.9);box-shadow:0 6px 14px -10px rgba(40,60,80,0.5)}.sx-pv5 .side b{left:16%;right:16%;height:5px;border-radius:3px;background:#CFD7E0}.sx-pv5 .side b:nth-child(1){top:12px;width:52%;background:#1F2A36}.sx-pv5 .side b:nth-child(2){top:32px;height:11px;right:10%;left:10%;border-radius:5px;background:#F2F5F8;box-shadow:0 1px 3px rgba(40,60,80,0.25)}.sx-pv5 .side b:nth-child(3){top:52px}.sx-pv5 .side b:nth-child(4){top:66px}.sx-pv5 .card{left:32%;right:5%;top:10px;bottom:10px;border-radius:12px;background:rgba(255,255,255,0.92);box-shadow:0 6px 14px -10px rgba(40,60,80,0.5)}.sx-pv5 .card>b:nth-child(1){left:8%;top:12px;width:34%;height:5px;border-radius:3px;background:#8592A1}.sx-pv5 .card>b:nth-child(2){left:8%;top:24px;width:46%;height:11px;border-radius:4px;background:#1F2A36}.sx-pv5 .card>b:nth-child(3){right:8%;top:12px;width:22%;height:12px;border-radius:5px;background:#2E6B57}.sx-pv5 .bars{left:8%;right:8%;bottom:12px;height:40px}.sx-pv5 .bars s{bottom:0;width:9%;border-radius:2px 2px 0 0;background:#536477}.sx-pv5 .bars s:nth-child(1){left:0;height:52%}.sx-pv5 .bars s:nth-child(2){left:12.6%;height:92%}.sx-pv5 .bars s:nth-child(3){left:25.2%;height:55%}.sx-pv5 .bars s:nth-child(4){left:37.8%;height:50%}.sx-pv5 .bars s:nth-child(5){left:50.4%;height:54%}.sx-pv5 .bars s:nth-child(6){left:63%;height:57%}.sx-pv5 .bars s:nth-child(7){left:75.6%;height:58%}.sx-pv5 .bars s:nth-child(8){left:88.2%;width:9%;height:60%}.sx-dialog{width:min(920px,calc(100vw - 32px));max-height:calc(100dvh - 32px);margin:auto;padding:26px 26px 22px;border:0;border-radius:20px;background:var(--sx-surface);color:var(--sx-ink);box-shadow:0 30px 70px -20px rgba(10,16,26,0.5);overflow:auto}.sx-dialog::backdrop{background:rgba(14,19,27,0.48)}.sx-dialog .sx-head{padding-right:76px}.sx-close{position:absolute;top:18px;right:18px;height:34px;padding:0 14px;border:1px solid var(--sx-line);border-radius:999px;background:var(--sx-surface);font-size:0.87rem}.sx-close:hover{background:#F2F4F7}.sx-toast{position:fixed;left:50%;bottom:24px;z-index:2147483000;width:min(560px,calc(100vw - 24px));transform:translateX(-50%);display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 12px 12px 16px;border-radius:14px;background:#17202B;color:#F3F5F8;box-shadow:0 18px 40px -14px rgba(10,16,26,0.6)}.sx-toast p{flex:1 1 260px;margin:0;font-size:0.9rem;line-height:1.5}.sx-toast .sx-actions{display:flex;gap:8px;margin-left:auto}.sx-toast button{height:34px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,0.28);background:transparent;color:#FFFFFF;font-size:0.87rem;font-weight:600}.sx-toast button.sx-primary{background:#FFFFFF;border-color:#FFFFFF;color:#17202B}.sx-toast.sx-warn{background:#4A1C1C}.sx-toast:focus-visible{outline-color:#FFFFFF}.sx-launch{margin:0;min-height:100vh;background:var(--sx-page)}.sx-page{width:min(1000px,calc(100vw - 32px));margin:0 auto;padding:56px 0 40px}.sx-brand{margin:0 0 10px;font-size:0.87rem;font-weight:700;letter-spacing:0.02em;color:var(--sx-accent)}.sx-page .sx-head h1{font-size:1.87rem}.sx-page .sx-cards{margin-top:26px}.sx-page .sx-pv{height:132px}@media (max-width:760px){.sx-cards{grid-template-columns:minmax(0,1fr);gap:10px}.sx-card{display:grid;grid-template-columns:112px minmax(0,1fr);column-gap:12px;padding:10px}.sx-card .sx-pv,.sx-page .sx-card .sx-pv{grid-row:1 / span 5;height:100%;min-height:112px}.sx-title{margin-top:2px}.sx-points{display:none}.sx-cta{height:30px;margin-top:8px}.sx-dialog{padding:20px 14px 16px;border-radius:16px}.sx-page{padding-top:32px}.sx-page .sx-head h1{font-size:1.47rem}.sx-toast{bottom:92px}}@media (prefers-reduced-motion:reduce){.sx-card{transition:none}}.sx-snaps{margin-top:16px}.sx-snaps .sx-note{margin:0}.sx-snap-list{margin:8px 0 0;padding:0;list-style:none;display:grid;gap:6px}.sx-snap-list li{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px 8px 12px;border:1px solid var(--sx-line);border-radius:12px;font-size:0.87rem;color:var(--sx-ink-2)}.sx-snap-list li span{flex:1 1 220px;min-width:0}.sx-snap-list button{height:32px;padding:0 14px;border:1px solid var(--sx-line);border-radius:999px;background:var(--sx-surface);font-size:0.84rem;font-weight:600}.sx-snap-list button:hover{background:#F2F4F7}.sx-snap-list button.sx-danger{border-color:#B3261E;background:#B3261E;color:#FFFFFF}.sx-snap-list button.sx-danger:hover{background:#93201A}";

  var UIS = {
    v7: {
      label: '7.0', name: '薪資單與存摺', tag: '最新 v7.6',
      desc: '薪資單與存摺風格的版面，11 種主題與背景特效。',
      points: ['側邊欄導覽，手機有底部分頁', '流光、光環、微粒與流星背景', '即時股價、智慧分析、配息月曆與報稅總表'],
      look: ['palette', 'density', 'motionMode']
    },
    v6: {
      label: '6.0', name: '柔和卡片工作台', tag: 'v6.0 原版',
      desc: '頂部膠囊導覽與柔和卡片，6 種手繪與糖果主題。',
      points: ['原本的 v6.0 介面', '多層背景動畫與選單光感', '加上即時股價、配息預估與智慧分析'],
      look: ['palette', 'density', 'motionMode']
    },
    v5: {
      label: '5.0', name: '簡約側欄', tag: 'v5.3.2 正式版',
      desc: '簡潔的側欄介面，HD-2D、秋日、馬卡龍等介面風格，中英文切換。',
      points: ['盤中行情與漲跌額、ETF 淨值、預計配息', '原創股票圖示、智慧分析、版本中心', '股票成本以先進先出計算，和 7.0、6.0 相同'],
      look: ['interfaceMode', 'colorTheme', 'interfaceStyle', 'hd2dBackground', 'autumnBackground', 'surfaceOpacity', 'motionEffect']
    }
  };
  var ORDER = ['v7', 'v6', 'v5'];

  /* ---------- 本機儲存 ---------- */
  var store = null;
  try { store = window.localStorage; } catch (err) { store = null; }
  var proto = window.Storage ? window.Storage.prototype : null;
  var rawGet = proto && proto.getItem, rawSet = proto && proto.setItem, rawRemove = proto && proto.removeItem;
  function sget(key) { try { return store ? rawGet.call(store, key) : null; } catch (err) { return null; } }
  function sset(key, value) { try { if (store) rawSet.call(store, key, value); return true; } catch (err) { return false; } }
  function sremove(key) { try { if (store) rawRemove.call(store, key); } catch (err) { /* 忽略 */ } }
  function parse(text) { try { return text ? JSON.parse(text) : null; } catch (err) { return null; } }
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function hasId(e) { return isObj(e) && e.id != null && e.id !== ''; }
  function noId(e) { return isObj(e) && !hasId(e); }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function byId(list) { var map = {}; (Array.isArray(list) ? list : []).forEach(function (e) { if (hasId(e)) map[String(e.id)] = e; }); return map; }

  var market = function () { return window.SalaryMateMarket || null; };

  /* ---------- 決定要載入哪個介面 ---------- */
  var query = null;
  try { query = new URLSearchParams(location.search); } catch (err) { query = null; }
  var forced = query ? query.get('ui') : null;
  var saved = sget(CHOICE_KEY);
  var current = UIS[forced] ? forced : (UIS[saved] ? saved : null);
  var autoPicked = false;
  var stored = current ? null : parse(sget(DATA_KEY));
  if (isObj(stored)) {
    /* 已經有資料：沿用最後寫入資料的版本，第一次開啟時再提示可以切換 */
    var ver = String(stored.appVersion || '');
    current = /^5\./.test(ver) ? 'v5' : (/^6\./.test(ver) ? 'v6' : 'v7');
    autoPicked = true;
  }
  if (current && current !== saved) sset(CHOICE_KEY, current);

  /* ---------- 欄位保留：別的介面認得、目前介面不認得的欄位，儲存時原樣留下 ---------- */
  function keep(prev, next) {
    if (isObj(prev) && isObj(next)) {
      var out = {};
      Object.keys(next).forEach(function (k) { out[k] = Object.prototype.hasOwnProperty.call(prev, k) ? keep(prev[k], next[k]) : next[k]; });
      Object.keys(prev).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(next, k)) out[k] = prev[k]; });
      return out;
    }
    if (Array.isArray(prev) && Array.isArray(next) && next.some(hasId) && prev.some(hasId)) {
      var old = byId(prev);
      var known = {};
      next.forEach(function (e) { if (isObj(e)) Object.keys(e).forEach(function (k) { known[k] = true; }); });
      return next.map(function (e) {
        if (!hasId(e)) return e;
        var o = old[String(e.id)];
        if (!isObj(o)) return e;
        var r = {};
        Object.keys(e).forEach(function (k) { r[k] = Object.prototype.hasOwnProperty.call(o, k) ? keep(o[k], e[k]) : e[k]; });
        Object.keys(o).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(e, k) && !known[k]) r[k] = o[k]; });
        return r;
      });
    }
    return next;
  }

  /* ---------- 每個介面各自的外觀 ---------- */
  function looks() { var v = parse(sget(LOOKS_KEY)); return isObj(v) ? v : {}; }
  function overlayLook(s) {
    var mine = looks()[current];
    if (isObj(mine) && isObj(s.uiPreferences)) UIS[current].look.forEach(function (k) { if (mine[k] != null) s.uiPreferences[k] = mine[k]; });
  }
  function rememberLook(s) {
    if (!isObj(s) || !isObj(s.uiPreferences)) return;
    var all = looks(), mine = {};
    UIS[current].look.forEach(function (k) { if (s.uiPreferences[k] != null) mine[k] = s.uiPreferences[k]; });
    all[current] = mine;
    sset(LOOKS_KEY, JSON.stringify(all));
  }

  /* ---------- 假別額度：6.0/7.0 用 annualQuotaMode 等欄位，5.0 用 leavePolicies ---------- */
  var V6_QUOTA = ['annualQuotaMode', 'customAnnualQuotaDays', 'sickQuotaDays', 'personalQuotaDays'];
  function hasV6Quota(c) { return V6_QUOTA.some(function (k) { return c[k] != null; }); }
  function policiesForV5(c) {
    var lp = isObj(c.leavePolicies) ? JSON.parse(JSON.stringify(c.leavePolicies)) : null;
    if (!hasV6Quota(c)) return lp;
    var fresh = !lp;
    lp = lp || {};
    var custom = c.annualQuotaMode === 'custom';
    lp.annual = { mode: custom ? 'custom' : 'auto', quotaDays: custom ? num(c.customAnnualQuotaDays) : num(lp.annual && lp.annual.quotaDays) };
    [['sick', 'sickQuotaDays', 30], ['personal', 'personalQuotaDays', 14]].forEach(function (m) {
      var p = lp[m[0]];
      if (fresh || !isObj(p) || p.mode === 'custom') lp[m[0]] = { mode: 'custom', quotaDays: num(c[m[1]]) || m[2] };
    });
    return lp;
  }
  function quotaFromPolicies(c, lp, prevCompany) {
    var annual = isObj(lp.annual) ? lp.annual : null;
    if (annual) {
      c.annualQuotaMode = annual.mode === 'custom' ? 'custom' : 'auto';
      if (annual.mode === 'custom') c.customAnnualQuotaDays = num(annual.quotaDays);
      else if (prevCompany && prevCompany.customAnnualQuotaDays != null) c.customAnnualQuotaDays = prevCompany.customAnnualQuotaDays;
    }
    [['sick', 'sickQuotaDays', 30], ['personal', 'personalQuotaDays', 14]].forEach(function (m) {
      var p = lp[m[0]];
      if (isObj(p) && p.mode === 'custom' && num(p.quotaDays) > 0) c[m[1]] = num(p.quotaDays);
      else if (prevCompany && prevCompany[m[1]] != null) c[m[1]] = prevCompany[m[1]];
      else if (c[m[1]] == null) c[m[1]] = m[2];
    });
  }

  /* ---------- 6.0／7.0 的讀寫轉換 ---------- */
  var adapt67 = {
    read: function (s) {
      overlayLook(s);
      if (Array.isArray(s.yearEndEstimates)) s.yearEndEstimates = s.yearEndEstimates.filter(noId);
      (Array.isArray(s.companies) ? s.companies : []).forEach(function (c) {
        if (isObj(c) && !hasV6Quota(c) && isObj(c.leavePolicies)) quotaFromPolicies(c, c.leavePolicies, null);
      });
      var sp = s.stockPortfolio;
      if (isObj(sp) && Array.isArray(sp.transactions)) sp.transactions.forEach(function (t) {
        if (isObj(t) && t.type === 'split' && !(num(t.quantity) > 0) && num(t.ratio) > 0) t.quantity = num(t.ratio);
      });
      return s;
    },
    write: function (n, prev) {
      var prevCo = byId(prev && prev.companies);
      (Array.isArray(n.companies) ? n.companies : []).forEach(function (c) {
        var p = isObj(c) ? prevCo[String(c.id)] : null;
        if (!p || !isObj(p.leavePolicies)) return;
        var lp = JSON.parse(JSON.stringify(p.leavePolicies));
        lp.annual = { mode: c.annualQuotaMode === 'custom' ? 'custom' : 'auto', quotaDays: c.annualQuotaMode === 'custom' ? num(c.customAnnualQuotaDays) : num(lp.annual && lp.annual.quotaDays) };
        [['sick', 'sickQuotaDays'], ['personal', 'personalQuotaDays']].forEach(function (m) {
          if (isObj(lp[m[0]]) && lp[m[0]].mode === 'custom') lp[m[0]].quotaDays = num(c[m[1]]);
        });
        c.leavePolicies = lp;
      });
      return n;
    }
  };

  /* ---------- 5.0 的讀寫轉換 ---------- */
  var EXTRA = [['attendanceBonus', 'smx-attendance', '全勤獎金'], ['nightAllowance', 'smx-night', '夜班津貼']];
  var DATE_OK = /^\d{4}-\d{2}-\d{2}$/, TIME_OK = /^([01]\d|2[0-3]):[0-5]\d$/;
  var hidden = { assets: {}, tx: {}, credits: {}, settlements: {} };
  /* v5.3.2 讀股票時用自己的檢查（SalaryMateStocks.validate），任何一筆不合格整份資料都讀不了。
     這裡直接用它的檢查：選填欄位不合格就先拿掉，交易讀不了就先藏起來；存檔時都原樣放回 */
  var STRIP_ASSET = ['favorite', 'priceUpdateMode', 'quoteDataState', 'quotePriceKind', 'quoteMarketAt', 'group', 'industryOverride', 'exchangeOverride',
    'typeOverride', 'iconMode', 'iconPreset', 'iconData', 'marketInfo', 'netAssetValue', 'navStatus', 'intradayNav', 'intradayNavStatus',
    'quoteChange', 'quoteChangePercent', 'dividendForecast', 'dividendPlanOverrides', 'quotePrice'];
  var STRIP_TX = ['exDividendDate', 'cashDividend'];
  var stripped = { assets: {}, tx: {}, marketData: null };
  function passes(core, p) { try { core.validate(clone(p)); return true; } catch (err) { return false; } }
  function stripInto(map, id, obj, key) { (map[String(id)] = map[String(id)] || {})[key] = obj[key]; delete obj[key]; }
  function fitStocks(sp, report) {
    var core = window.SalaryMateStocks;
    if (!core || typeof core.validate !== 'function') { report.unchecked = true; return; }
    var portfolio = function (assets, txs) { var p = { assets: assets, transactions: txs }; if (sp.marketData != null) p.marketData = sp.marketData; return p; };
    if (sp.marketData != null && !passes(core, { assets: [], transactions: [], marketData: sp.marketData })) { stripped.marketData = sp.marketData; delete sp.marketData; }
    if (passes(core, portfolio(sp.assets, sp.transactions))) return;
    var okAsset = {};
    sp.assets = sp.assets.filter(function (a) {
      if (passes(core, portfolio([a], []))) { okAsset[a.id] = true; return true; }
      var bare = clone(a);
      STRIP_ASSET.forEach(function (k) { delete bare[k]; });
      if (!passes(core, portfolio([bare], []))) { hidden.assets[a.id] = true; report.assets += 1; return false; }
      STRIP_ASSET.forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(a, k)) return;
        var one = clone(bare); one[k] = a[k];
        if (!passes(core, portfolio([one], []))) stripInto(stripped.assets, a.id, a, k);
      });
      if (!passes(core, portfolio([a], []))) STRIP_ASSET.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(a, k)) stripInto(stripped.assets, a.id, a, k); });
      okAsset[a.id] = true;
      return true;
    });
    sp.transactions = sp.transactions.filter(function (t) { if (okAsset[t.assetId]) return true; hidden.tx[t.id] = true; report.tx += 1; return false; });
    if (!passes(core, portfolio(sp.assets, []))) return;
    /* 交易照 5.0 計算的順序（日期、時間、原本順序）排好，找出第一筆讀不了的：拿掉選填欄位能讀就留著，否則先藏起來 */
    var order = sp.transactions.map(function (t, i) { return { t: t, i: i }; }).sort(function (x, y) {
      return String(x.t.date).localeCompare(String(y.t.date)) || String(x.t.time).localeCompare(String(y.t.time)) || x.i - y.i;
    }).map(function (x) { return x.t; });
    var good = 0, guard = order.length + 1;
    while (guard-- > 0 && !passes(core, portfolio(sp.assets, order))) {
      var lo = good, hi = order.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (passes(core, portfolio(sp.assets, order.slice(0, mid + 1)))) lo = mid + 1; else hi = mid; }
      var t = order[lo], head = order.slice(0, lo), bare = clone(t);
      STRIP_TX.forEach(function (k) { delete bare[k]; });
      if (passes(core, portfolio(sp.assets, head.concat([bare])))) {
        STRIP_TX.forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(t, k)) return;
          var one = clone(bare); one[k] = t[k];
          if (!passes(core, portfolio(sp.assets, head.concat([one])))) stripInto(stripped.tx, t.id, t, k);
        });
        if (!passes(core, portfolio(sp.assets, head.concat([t])))) STRIP_TX.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(t, k)) stripInto(stripped.tx, t.id, t, k); });
        good = lo + 1;
      } else {
        hidden.tx[t.id] = true; report.tx += 1;
        order.splice(lo, 1);
        good = lo;
      }
    }
    var kept = {};
    order.forEach(function (t) { kept[t.id] = true; });
    sp.transactions = sp.transactions.filter(function (t) { return kept[t.id]; });
  }
  /* 6.0／7.0 可以手動新增沒有加班來源的補休額度；v5.3.2 把它當成帳本異常，補休相關的新增、結算與合併匯入都會被擋下。
     5.0 讀取時先把它（與它的結算）藏起來，存檔時原樣放回 */
  function fitCompTime(s, report) {
    if (!Array.isArray(s.compTimeCredits) || !s.compTimeCredits.length) return;
    var ct = window.SalaryMateCompTime;
    if (!ct || typeof ct.ledger !== 'function') { report.unchecked = true; return; }
    var result = null;
    try { result = ct.ledger({ credits: s.compTimeCredits.filter(isObj), settlements: arr(s.compTimeSettlements).filter(isObj), leaves: arr(s.leaveRecords).filter(isObj), logs: arr(s.overtimeLogs).filter(isObj) }); } catch (err) { return; }
    if (!result || !arr(result.violations).length) return;
    var bad = {};
    arr(result.rows).forEach(function (row) { if (row && arr(row.issues).length && row.credit && row.credit.id) bad[row.credit.id] = true; });
    if (!Object.keys(bad).length) return;
    s.compTimeCredits = s.compTimeCredits.filter(function (c) { if (isObj(c) && bad[c.id]) { hidden.credits[c.id] = true; report.credits += 1; return false; } return true; });
    if (Array.isArray(s.compTimeSettlements)) s.compTimeSettlements = s.compTimeSettlements.filter(function (x) { if (isObj(x) && bad[x.creditId]) { if (hasId(x)) hidden.settlements[x.id] = true; return false; } return true; });
  }
  var adapt5 = {
    read: function (s, report) {
      report = report || { assets: 0, tx: 0, credits: 0 };
      overlayLook(s);
      (Array.isArray(s.companies) ? s.companies : []).forEach(function (c) {
        if (!isObj(c)) return;
        var fe = Array.isArray(c.fixedEarnings) ? c.fixedEarnings.slice() : [];
        EXTRA.forEach(function (m) {
          var amount = num(c[m[0]]);
          if (amount && !fe.some(function (it) { return isObj(it) && it.id === m[1]; })) fe.push({ id: m[1], name: m[2], amount: amount, affectsHourly: true });
        });
        c.fixedEarnings = fe;
        var lp = policiesForV5(c);
        if (lp) c.leavePolicies = lp;
      });
      (Array.isArray(s.records) ? s.records : []).forEach(function (r) {
        if (!isObj(r)) return;
        var items = Array.isArray(r.customEarnings) ? r.customEarnings.slice() : [];
        EXTRA.forEach(function (m) {
          var amount = num(r[m[0]]);
          if (amount && !items.some(function (it) { return isObj(it) && it.sourceKey === m[1]; })) {
            items.push({ id: m[1] + '-' + r.id, name: m[2], amount: amount, affectsHourly: true, sourceType: 'company-fixed', sourceKey: m[1] });
          }
        });
        r.customEarnings = items;
      });
      /* 5.0 新增薪資單時以調薪後的薪資快照為準；快照裡也要有公司的全勤與夜班，金額才會和 6.0/7.0 一樣 */
      var companies = byId(s.companies);
      (Array.isArray(s.salaryAdjustments) ? s.salaryAdjustments : []).forEach(function (a) {
        var c = isObj(a) ? companies[String(a.companyId)] : null;
        if (!c) return;
        var fe = Array.isArray(a.fixedEarnings) ? a.fixedEarnings.slice() : [];
        EXTRA.forEach(function (m) {
          var amount = num(c[m[0]]);
          if (amount && !fe.some(function (it) { return isObj(it) && it.id === m[1]; })) fe.push({ id: m[1], name: m[2], amount: amount, affectsHourly: true });
        });
        a.fixedEarnings = fe;
      });
      if (Array.isArray(s.yearEndEstimates)) s.yearEndEstimates = s.yearEndEstimates.filter(hasId);
      /* 5.0 讀取股票時會嚴格檢查；先修正它不接受的格式，真的讀不了的暫時藏起來，存檔時原樣放回 */
      var sp = s.stockPortfolio;
      if (isObj(sp) && Array.isArray(sp.assets) && Array.isArray(sp.transactions)) {
        var seenKey = {}, okAsset = {}, seenTx = {};
        sp.assets = sp.assets.filter(function (a) {
          if (!hasId(a) || !String(a.symbol || '').trim() || okAsset[a.id]) { report.assets += 1; if (hasId(a)) hidden.assets[a.id] = true; return false; }
          if (!String(a.name || '').trim()) a.name = String(a.symbol).trim();
          var k = [a.market, String(a.symbol).toUpperCase().trim(), String(a.account || '').trim()].join('|');
          if (seenKey[k]) { report.assets += 1; hidden.assets[a.id] = true; return false; }
          seenKey[k] = true; okAsset[a.id] = a;
          if (a.currency === 'TWD' && a.quotePrice != null && a.quoteFx !== 1) a.quoteFx = 1;
          return true;
        });
        sp.transactions = sp.transactions.filter(function (t) {
          if (!hasId(t) || seenTx[t.id] || !okAsset[t.assetId] || !DATE_OK.test(String(t.date || ''))) { report.tx += 1; if (hasId(t)) hidden.tx[t.id] = true; return false; }
          seenTx[t.id] = true;
          if (!TIME_OK.test(String(t.time || ''))) t.time = '09:30';
          if (okAsset[t.assetId].currency === 'TWD' && t.fx !== 1) t.fx = 1;
          if (t.type === 'split' && !(num(t.ratio) > 0) && num(t.quantity) > 0) { t.ratio = num(t.quantity); t.fee = 0; t.tax = 0; }
          return true;
        });
        fitStocks(sp, report);
      }
      fitCompTime(s, report);
      return s;
    },
    write: function (n, prev) {
      var prevCo = byId(prev && prev.companies);
      (Array.isArray(n.companies) ? n.companies : []).forEach(function (c) {
        if (!isObj(c)) return;
        var p = prevCo[String(c.id)] || null;
        var sums = {}, kept = [];
        EXTRA.forEach(function (m) { sums[m[1]] = 0; });
        (Array.isArray(c.fixedEarnings) ? c.fixedEarnings : []).forEach(function (it) {
          if (isObj(it) && Object.prototype.hasOwnProperty.call(sums, it.id)) sums[it.id] += num(it.amount); else kept.push(it);
        });
        /* 5.0 會把公司固定加項一律設成「計入時薪」，這裡還原 6.0/7.0 原本的設定 */
        var prevItems = byId(p && p.fixedEarnings);
        kept.forEach(function (it) { var o = isObj(it) ? prevItems[String(it.id)] : null; if (o && typeof o.affectsHourly === 'boolean') it.affectsHourly = o.affectsHourly; });
        c.fixedEarnings = kept;
        EXTRA.forEach(function (m) { c[m[0]] = sums[m[1]]; });
        if (isObj(c.leavePolicies) && (hasV6Quota(p || {}) || !p)) quotaFromPolicies(c, c.leavePolicies, p);
      });
      (Array.isArray(n.salaryAdjustments) ? n.salaryAdjustments : []).forEach(function (a) {
        if (isObj(a) && Array.isArray(a.fixedEarnings)) a.fixedEarnings = a.fixedEarnings.filter(function (it) { return !(isObj(it) && (it.id === 'smx-attendance' || it.id === 'smx-night')); });
      });
      (Array.isArray(n.records) ? n.records : []).forEach(function (r) {
        if (!isObj(r)) return;
        var sums = {}, kept = [];
        EXTRA.forEach(function (m) { sums[m[1]] = 0; });
        (Array.isArray(r.customEarnings) ? r.customEarnings : []).forEach(function (it) {
          if (isObj(it) && Object.prototype.hasOwnProperty.call(sums, it.sourceKey)) sums[it.sourceKey] += num(it.amount); else kept.push(it);
        });
        r.customEarnings = kept;
        EXTRA.forEach(function (m) { r[m[0]] = sums[m[1]]; });
      });
      /* 5.0 讀取時會把舊的「副業收入」搬到投資收入；這裡搬回薪資單，6.0/7.0 的實領金額不變 */
      var prevInv = byId(prev && prev.investmentRecords);
      var recs = byId(n.records);
      if (Array.isArray(n.investmentRecords)) {
        n.investmentRecords = n.investmentRecords.filter(function (iv) {
          if (!isObj(iv) || typeof iv.id !== 'string' || iv.id.indexOf('legacy-investment-') !== 0 || prevInv[iv.id]) return true;
          var rec = recs[String(iv.sourceRecordId || iv.id.slice('legacy-investment-'.length))];
          if (!rec) return true;
          rec.sideIncome = num(iv.amount);
          return false;
        });
      }
      return n;
    }
  };

  /* ---------- 只屬於某些介面的資料：存檔時把看不到的那一份放回去 ---------- */
  function familyMerge(next, prev) {
    if (!isObj(prev) || !isObj(next)) return;
    var ye = arr(next.yearEndEstimates);
    if (current === 'v5') {
      next.yearEndEstimates = arr(prev.yearEndEstimates).filter(noId).map(clone).concat(ye.filter(hasId));
      var sp = next.stockPortfolio, old = prev.stockPortfolio;
      if (isObj(sp) && isObj(old)) {
        [['assets', hidden.assets], ['transactions', hidden.tx]].forEach(function (m) {
          if (!Array.isArray(sp[m[0]])) return;
          var have = byId(sp[m[0]]);
          arr(old[m[0]]).forEach(function (e) { if (hasId(e) && m[1][e.id] && !have[String(e.id)]) sp[m[0]].push(clone(e)); });
        });
        /* 5.0 讀不了而先拿掉的欄位：5.0 沒有改到的就放回原值 */
        [['assets', stripped.assets], ['transactions', stripped.tx]].forEach(function (m) {
          arr(sp[m[0]]).forEach(function (e) {
            var gone = hasId(e) ? m[1][String(e.id)] : null;
            if (gone) Object.keys(gone).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(e, k)) e[k] = clone(gone[k]); });
          });
        });
        if (stripped.marketData != null && !Object.prototype.hasOwnProperty.call(sp, 'marketData')) sp.marketData = clone(stripped.marketData);
      }
      [['compTimeCredits', hidden.credits], ['compTimeSettlements', hidden.settlements]].forEach(function (m) {
        if (!Array.isArray(next[m[0]]) || !Object.keys(m[1]).length) return;
        var have = byId(next[m[0]]);
        arr(prev[m[0]]).forEach(function (e) { if (hasId(e) && m[1][e.id] && !have[String(e.id)]) next[m[0]].push(clone(e)); });
      });
    } else if ('yearEndEstimates' in next) {
      var ids = byId(ye);
      next.yearEndEstimates = ye.concat(arr(prev.yearEndEstimates).filter(function (x) { return hasId(x) && !ids[String(x.id)]; }).map(clone));
    }
  }
  function isClearing(next, prev) {
    return isObj(prev) && isObj(next) && !arr(next.companies).length && !arr(next.records).length && (arr(prev.companies).length > 0 || arr(prev.records).length > 0);
  }
  function unionById(base, add) {
    if (!isObj(base)) return clone(add);
    var out = clone(base);
    var mergeList = function (a, b) {
      var list = arr(a).map(clone), pos = {};
      list.forEach(function (x, i) { if (hasId(x)) pos[String(x.id)] = i; });
      arr(b).forEach(function (x) { if (hasId(x) && pos[String(x.id)] != null) list[pos[String(x.id)]] = clone(x); else list.push(clone(x)); });
      return list;
    };
    Object.keys(add).forEach(function (k) {
      var a = add[k], b = out[k];
      if (Array.isArray(a) && Array.isArray(b)) out[k] = mergeList(b, a);
      else if (k === 'stockPortfolio' && isObj(a) && isObj(b)) {
        var sp = Object.assign({}, b, clone(a));
        sp.assets = mergeList(b.assets, a.assets); sp.transactions = mergeList(b.transactions, a.transactions);
        out[k] = sp;
      } else if (isObj(a) && isObj(b)) out[k] = Object.assign({}, b, clone(a));
      else out[k] = clone(a);
    });
    return out;
  }
  /* 匯入備份：先暫存原始檔，使用者確定匯入後，存檔時以它為準保留其他介面的欄位 */
  var pendingImport = null, committedImport = null, pendingMarket = null;
  function commitImport(mode) {
    var replace = /^(replace|restore)$/.test(String(mode || 'replace'));
    if (pendingMarket && market()) { try { market().importSettings(pendingMarket, replace); } catch (err) { /* 設定格式不對就略過 */ } }
    pendingMarket = null;
    if (!pendingImport) return;
    committedImport = { raw: pendingImport, replace: replace, mode: String(mode || 'replace') };
    pendingImport = null;
  }
  function completeData(obj, prev) {
    var next = adapter.write(clone(obj), prev);
    if (!isClearing(next, prev)) familyMerge(next, prev);
    return isObj(prev) ? keep(prev, next) : next;
  }

  /* ---------- 攔截這份資料的讀寫 ---------- */
  var adapter = current === 'v5' ? adapt5 : adapt67;
  var lastStored = null, lastSeen = null, lastRaw = null, lastRead = null, readReport = { assets: 0, tx: 0, credits: 0 };
  if (current && proto && store) {
    proto.getItem = function (key) {
      var value = rawGet.call(this, key);
      if (this !== store || key !== DATA_KEY || value == null) return value;
      if (value === lastStored && lastSeen != null) return lastSeen;
      /* 同一份資料每次讀到的文字都一樣：5.0 會比對前後兩次讀取，判斷是不是另一個分頁改過 */
      if (value === lastRaw && lastRead != null) return lastRead;
      try {
        var report = { assets: 0, tx: 0, credits: 0 };
        var text = JSON.stringify(adapter.read(JSON.parse(value), report));
        /* 5.0 的股票檢查還沒載入時讀到的結果不保留，等它載入後再重新轉換一次 */
        if (!report.unchecked) { lastRaw = value; lastRead = text; readReport = report; }
        return text;
      } catch (err) { return value; }
    };
    proto.setItem = function (key, value) {
      if (this !== store || key !== DATA_KEY) return rawSet.call(this, key, value);
      var text = String(value), out = text, clearing = false;
      try {
        var prev = parse(rawGet.call(this, key)), ci = null;
        if (committedImport) {
          ci = committedImport;
          committedImport = null;
          prev = ci.replace ? ci.raw : unionById(prev, ci.raw);
        }
        var next = adapter.write(JSON.parse(text), prev);
        clearing = isClearing(next, prev);
        if (!clearing) familyMerge(next, prev);
        rememberLook(next);
        var merged = isObj(prev) ? keep(prev, next) : next;
        /* 備份裡的配息預估設定另外保存，不放進薪資資料 */
        if (isObj(merged)) delete merged.marketSettings;
        out = JSON.stringify(merged);
      } catch (err) { out = text; }
      if (clearing) { sremove(SNAP_KEY); if (market()) market().clearData(); }
      try { rawSet.call(this, key, out); }
      catch (err) {
        /* 空間不足：先刪掉切換快照再試一次，薪資資料優先 */
        if (sget(SNAP_KEY) == null) throw err;
        sremove(SNAP_KEY);
        rawSet.call(this, key, out);
      }
      lastStored = out; lastSeen = text;
    };
    proto.removeItem = function (key) {
      if (this === store && key === DATA_KEY) { lastStored = null; lastSeen = null; lastRaw = null; lastRead = null; sremove(SNAP_KEY); if (market()) market().clearData(); }
      return rawRemove.call(this, key);
    };
  }

  /* ---------- 介面選擇的畫面 ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  var PREVIEW = {
    v7: '<span class="sx-pv sx-pv7" aria-hidden="true"><i class="side"><b></b><b></b><b></b><b></b></i><i class="slip"><b></b><b></b><b></b><b></b><b></b><b></b></i></span>',
    v6: '<span class="sx-pv sx-pv6" aria-hidden="true"><i class="cap"><b></b><b></b><b></b><b></b></i><i class="c"><b></b><b></b><b></b></i><i class="c"></i><i class="c"></i></span>',
    v5: '<span class="sx-pv sx-pv5" aria-hidden="true"><i class="side"><b></b><b></b><b></b><b></b></i><i class="card"><b></b><b></b><b></b><i class="bars"><s></s><s></s><s></s><s></s><s></s><s></s><s></s><s></s></i></i></span>'
  };
  function cardsHtml(active) {
    return '<div class="sx-cards">' + ORDER.map(function (code) {
      var u = UIS[code], on = code === active;
      return '<button type="button" class="sx-card" data-sx-pick="' + code + '"' + (on ? ' aria-current="true"' : '') + '>' +
        PREVIEW[code] +
        '<span class="sx-title"><span class="sx-num">' + u.label + '</span><span class="sx-name">' + esc(u.name) + '</span></span>' +
        '<span class="sx-desc">' + esc(u.desc) + '</span>' +
        '<ul class="sx-points"><li>' + esc(u.tag) + '</li>' + u.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
        '<span class="sx-cta">' + (on ? '目前使用中' : (active ? '切換到 ' + u.label : '使用 ' + u.label + ' 介面')) + '</span>' +
        '</button>';
    }).join('') + '</div>';
  }

  function cleanUrl() { return String(location.href).split('#')[0].split('?')[0]; }
  /* ---------- 切換前的資料快照 ---------- */
  function snapshots() {
    var v = parse(sget(SNAP_KEY));
    return Array.isArray(v) ? v.filter(function (x) { return isObj(x) && typeof x.data === 'string'; }) : [];
  }
  function takeSnapshot(to) {
    var data = sget(DATA_KEY);
    if (!data || !current) return;
    var list = snapshots();
    if (list[0] && list[0].data === data) list.shift();
    list.unshift({ at: new Date().toISOString(), from: current, to: to, data: data });
    list = list.slice(0, 2);
    if (!sset(SNAP_KEY, JSON.stringify(list)) && !sset(SNAP_KEY, JSON.stringify(list.slice(0, 1)))) sremove(SNAP_KEY);
  }
  function restoreSnapshot(index) {
    var snap = snapshots()[index];
    if (!snap || !isObj(parse(snap.data))) return false;
    rawSet.call(store, DATA_KEY, snap.data);
    lastStored = null; lastSeen = null; lastRaw = null; lastRead = null;
    location.reload();
    return true;
  }

  function switchTo(code) {
    if (!UIS[code]) return;
    if (current && code !== current) takeSnapshot(code);
    sset(CHOICE_KEY, code);
    var clean = cleanUrl();
    if (clean !== String(location.href)) location.replace(clean); else location.reload();
  }

  var host = null;
  function openChooser(trigger) {
    if (host) return;
    try { window.dispatchEvent(new CustomEvent('smx-chooser-open')); } catch (err) { /* 舊瀏覽器 */ }
    host = document.createElement('smx-ui-chooser');
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>:host{all:initial}' + CSS + '</style>' +
      '<dialog class="sx sx-dialog" aria-labelledby="sxTitle">' +
      '<div class="sx-head"><h2 id="sxTitle">選擇介面</h2><p>三種介面共用同一份資料，在任何介面新增或修改的內容，切換後都看得到。切換時頁面會重新載入。</p></div>' +
      '<button type="button" class="sx-close" data-sx-close>關閉</button>' +
      cardsHtml(current) +
      '<div class="sx-snaps"></div>' +
      '</dialog>';
    document.body.appendChild(host);
    var dlg = root.querySelector('dialog');
    var asking = -1;
    var renderSnaps = function () {
      var list = snapshots(), box = root.querySelector('.sx-snaps');
      box.innerHTML = '<p class="sx-note">每個介面會各自記住自己的主題與動態設定。切換前會自動保留一份資料快照' + (list.length ? '，切換後資料不對時可以還原：' : '。') + '</p>' +
        (list.length ? '<ul class="sx-snap-list">' + list.map(function (sn, i) {
          var from = UIS[sn.from] ? UIS[sn.from].label : '?', to = UIS[sn.to] ? UIS[sn.to].label : '?';
          return '<li><span>' + (asking === i ? '還原後，這個時間點之後的變更都會被取代。確定還原嗎？' : esc(fmtTime(sn.at)) + '　從 ' + from + ' 切換到 ' + to + ' 之前的資料') + '</span>' +
            (asking === i
              ? '<button type="button" data-sx-cancel>取消</button><button type="button" class="sx-danger" data-sx-restore="' + i + '">確定還原</button>'
              : '<button type="button" data-sx-ask="' + i + '">還原</button>') + '</li>';
        }).join('') + '</ul>' : '');
    };
    renderSnaps();
    dlg.addEventListener('click', function (e) {
      var ask = e.target.closest('[data-sx-ask]');
      if (ask) { asking = Number(ask.getAttribute('data-sx-ask')); renderSnaps(); var c = root.querySelector('[data-sx-cancel]'); if (c) c.focus(); return; }
      if (e.target.closest('[data-sx-cancel]')) { asking = -1; renderSnaps(); return; }
      var rs = e.target.closest('[data-sx-restore]');
      if (rs) { restoreSnapshot(Number(rs.getAttribute('data-sx-restore'))); return; }
      var pick = e.target.closest('[data-sx-pick]');
      if (pick) { var code = pick.getAttribute('data-sx-pick'); if (code === current) dlg.close(); else switchTo(code); return; }
      if (e.target.closest('[data-sx-close]')) { dlg.close(); return; }
      if (e.target === dlg) {
        var r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      }
    });
    dlg.addEventListener('close', function () {
      if (host) host.remove();
      host = null;
      if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) trigger.focus();
    });
    dlg.showModal();
    var first = root.querySelector('.sx-card:not([aria-current])');
    if (first) first.focus();
  }

  function toast(message, actions, warn) {
    var box = document.createElement('smx-ui-note');
    var root = box.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>:host{all:initial}' + CSS + '</style><div class="sx sx-toast' + (warn ? ' sx-warn' : '') + '" role="' + (warn ? 'alert' : 'status') + '"><p>' + esc(message) + '</p><span class="sx-actions">' +
      actions.map(function (a, i) { return '<button type="button" data-i="' + i + '"' + (a.primary ? ' class="sx-primary"' : '') + '>' + esc(a.label) + '</button>'; }).join('') + '</span></div>';
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-i]');
      if (!b) return;
      box.remove();
      var fn = actions[Number(b.getAttribute('data-i'))].run;
      if (fn) fn(b);
    });
    document.body.appendChild(box);
    return box;
  }

  function sourceHtml() {
    var blocks = ORDER.map(function (code) { return document.getElementById('smx-ui-' + code); }), s = document.getElementById('smx-shell');
    if (!s || blocks.some(function (b) { return !b; })) return '';
    return HEAD + blocks.map(function (b) { return b.outerHTML + '\n'; }).join('') + s.outerHTML + '\n';
  }

  /* 匯入備份時，先用目前介面的方式轉換（5.0 匯入 6.0/7.0 備份時，全勤與夜班不會被丟掉） */
  function adaptIncoming(raw) {
    if (!isObj(raw)) return raw;
    try {
      if (Array.isArray(raw.records) && Array.isArray(raw.companies)) pendingImport = clone(raw);
      pendingMarket = isObj(raw.marketSettings) ? clone(raw.marketSettings) : null;
      var copy = clone(raw);
      if (current !== 'v5') return adapt67.read(copy);
      return adapt5.read(copy, { assets: 0, tx: 0, credits: 0 });
    } catch (err) { return raw; }
  }
  /* 匯出備份：用完整版資料（含其他介面的欄位、不含 5.0 的轉換項目） */
  function completeExport(obj) {
    if (!isObj(obj)) return obj;
    var out = obj;
    try { out = completeData(obj, parse(sget(DATA_KEY))); } catch (err) { out = obj; }
    try { if (market() && isObj(out)) out.marketSettings = market().exportSettings(); } catch (err) { /* 沒有設定也能匯出 */ }
    return out;
  }

  window.SalaryMateShell = Object.freeze({
    version: SHELL_VERSION,
    current: current,
    downloadName: DOWNLOAD_NAME,
    list: function () { return ORDER.map(function (code) { var u = UIS[code]; return { code: code, label: u.label, name: u.name, desc: u.desc, tag: u.tag, current: code === current }; }); },
    open: function (trigger) { openChooser(trigger || null); },
    adaptIncoming: adaptIncoming,
    commitImport: commitImport,
    completeExport: completeExport,
    snapshots: function () { return snapshots().map(function (x) { return { at: x.at, from: x.from, to: x.to, size: x.data.length }; }); },
    switchTo: switchTo,
    sourceHtml: sourceHtml
  });

  /* 任何介面裡標了 data-smx-ui 的按鈕：open 開啟選擇視窗，v7／v6／v5 直接切換 */
  window.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-smx-ui]') : null;
    if (!t) return;
    e.preventDefault();
    e.stopPropagation();
    var v = t.getAttribute('data-smx-ui');
    if (v === 'open') openChooser(t);
    else if (UIS[v] && v !== current) switchTo(v);
  }, true);

  /* ---------- 沒有資料也還沒選過：顯示選擇頁 ---------- */
  if (!current) {
    document.write('<title>SalaryMate · 選擇介面</title>' +
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
      '<meta name="theme-color" content="#EDF0F3">' +
      '<style>' + CSS + '</style></head><body class="sx sx-launch">' +
      '<main class="sx-page"><div class="sx-head"><p class="sx-brand">SalaryMate 個人薪資帳本</p><h1>選擇你想使用的介面</h1>' +
      '<p>三種介面共用同一份資料，之後可以在每個介面的設定裡隨時切換。資料只存在這台裝置的瀏覽器裡。</p></div>' +
      cardsHtml(null) + '</main>' +
      '<script>document.addEventListener("click",function(e){var c=e.target.closest("[data-sx-pick]");if(c)SalaryMateShell.switchTo(c.getAttribute("data-sx-pick"));});<\/script>' +
      '</body></html>');
    return;
  }

  /* ---------- 載入後的提示 ---------- */
  var bootErrors = 0, booted = false;
  window.addEventListener('error', function () { if (!booted) bootErrors += 1; });
  window.addEventListener('load', function () {
    setTimeout(function () {
      booted = true;
      var main = document.getElementById('mainViewport') || document.getElementById('mainContent');
      var failed = current === 'v5' && document.body && document.body.getAttribute('data-data-state') === 'failure';
      if (failed || (bootErrors && (!main || !main.children.length))) {
        var other = current === 'v7' ? 'v6' : 'v7';
        toast(UIS[current].label + ' 介面無法正常讀取目前的資料，資料沒有被更改。可以改用其他介面開啟。', [
          { label: '改用 ' + UIS[other].label, primary: true, run: function () { switchTo(other); } },
          { label: '選擇介面', run: function (b) { openChooser(null); } }
        ], true);
        return;
      }
      var hiddenSig = current === 'v5' && (readReport.assets + readReport.tx + readReport.credits) ?
        JSON.stringify([hidden.assets, hidden.tx, hidden.credits].map(function (m) { return Object.keys(m).sort(); })) : '';
      if (hiddenSig && sget(HIDDEN_SEEN_KEY) !== hiddenSig) {
        var parts = [], why = [];
        if (readReport.assets) { parts.push(readReport.assets + ' 個股票標的'); why.push('同一帳戶代號重複'); }
        if (readReport.tx) { parts.push(readReport.tx + ' 筆股票交易'); why.push('賣出股數超過當時持股'); }
        if (readReport.credits) { parts.push(readReport.credits + ' 筆補休額度'); why.push('補休額度沒有對應的加班紀錄'); }
        toast('5.0 介面讀不了 ' + parts.join('、') + '（例如' + why.join('、') + '），先不顯示。資料沒有刪除，在 5.0 存檔也會原樣保留，可以改用 7.0 檢查。', [
          { label: '改用 7.0', primary: true, run: function () { switchTo('v7'); } },
          { label: '知道了', run: function () { sset(HIDDEN_SEEN_KEY, hiddenSig); } }
        ], true);
        return;
      }
      if (autoPicked && !sget(INTRO_KEY)) {
        sset(INTRO_KEY, '1');
        var note = toast('這個檔案可以在 7.0、6.0、5.0 三種介面之間切換，資料共用。', [
          { label: '看看其他介面', primary: true, run: function () { openChooser(null); } },
          { label: '知道了' }
        ]);
        setTimeout(function () { if (note && note.isConnected) note.remove(); }, 15000);
      }
    }, 900);
  });

  /* v7.6：背景更新公開資料（政府辦公日曆、證交所開休市表、加權指數／SPY 成交日）。三個介面都會做，離線就跳過；
     各項有自己的檢查間隔，重新整理不會重複下載 */
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (navigator.onLine === false) return;
      try { if (window.SalaryMateReference) window.SalaryMateReference.refresh(); } catch (e) { /* 下次再試 */ }
      try { if (window.SalaryMateInsights && window.SalaryMateInsights.warmCalendars) window.SalaryMateInsights.warmCalendars(); } catch (e) { /* 下次再試 */ }
    }, 2500);
  });

  if (current === 'v6' || current === 'v7') {
    window.addEventListener('load', function () {
      const names = {version:'版本中心', desktop:'桌面工具', downloads:'下載應用程式', help:'說明'};
      const release = 'https://github.com/sparcgx/SalaryMate/releases/';
      function link(label, url) {
        return '<p><a rel="noopener noreferrer" target="_blank" href="'+url+'">'+label+'</a></p>';
      }
      function downloads() {
        const base = release+'download/v7.6.1-desktop.5/SalaryMate_v7.6.1_';
        return link('Windows 10／11 · 64 位元',base+'win_x64.exe')+
          link('Mac M 系列 · macOS 13 以上',base+'mac_arm64.dmg')+
          link('Android 安裝檔與使用說明','https://sparcgx.github.io/SalaryMate/apk/')+
          link('單一 HTML 離線網頁',base+'offline.html');
      }
      function show(key) {
        const dialog=document.createElement('dialog');
        dialog.setAttribute('aria-label',names[key]);
        dialog.style.cssText='max-width:min(32rem,88vw);max-height:80vh;overflow:auto;padding:1.4rem;border-radius:1rem;color:CanvasText;background:Canvas';
        const tools={quick:'快捷登記',backups:'自動備份與歷史版本',pdf:'年度 PDF',options:'桌面設定',updates:'桌面更新中心'};
        let body;
        if(key==='version') body='<p>SalaryMate v7.6.1 · 6.0 與 7.0 已整合版本、工具、下載與說明。</p>'+link('本版更新說明',release+'tag/v7.6.1-desktop.5')+link('歷次發行紀錄',release);
        if(key==='downloads') body=downloads();
        if(key==='help') body='<p>三套介面共用此裝置上的帳本。更換裝置前，請先匯出 JSON 備份，再到新裝置匯入。</p><p>薪資與投資數字供個人試算。離線可登記資料，更新行情需要連線。</p><button type="button" data-classic-help>查看授權與隱私（5.0）</button>';
        if(key==='desktop') body=window.SalaryMateDesktop?'<p>選擇後會在 5.0 開啟桌面工具。</p>'+Object.entries(tools).map(([id,label])=>'<p><button type="button" data-native-tool="'+id+'">'+label+'</button></p>').join(''):'<p>安裝 Windows 或 Mac 桌面版即可使用自動備份、年度 PDF 和桌面更新中心。</p>'+downloads();
        dialog.innerHTML='<h2>'+names[key]+'</h2>'+body+'<button type="button" data-close-section autofocus>關閉</button>';
        dialog.addEventListener('close',()=>dialog.remove(),{once:true});
        dialog.addEventListener('click',event=>{
          if(event.target.closest('[data-close-section]')){dialog.close();return;}
          const id=event.target.closest('[data-native-tool]')?.dataset.nativeTool;
          if(id && Object.hasOwn(tools,id))sessionStorage.setItem('salarymate_windows_pending_action',id);
          else if(event.target.closest('[data-classic-help]'))sessionStorage.setItem('salarymate_open_classic_help','1');
          else return;
          dialog.close();switchTo('v5');
        });
        document.body.append(dialog);dialog.showModal();
      }
      function install(scope) {
        for(const anchor of scope.querySelectorAll('button[data-action="download-self-html"]')){
          if(anchor.dataset.sectionsReady || !anchor.matches('.quick-menu-item,.menu-item,#mainViewport button'))continue;
          anchor.dataset.sectionsReady='1';
          for(const [id,name] of Object.entries(names)){
            const b=document.createElement('button');b.type='button';b.className=anchor.className;b.textContent=name;
            b.dataset.salarymateSection=id;anchor.before(b);
          }
        }
      }
      document.addEventListener('click',event=>{
        const button=event.target.closest('[data-salarymate-section]');
        if(button)show(button.dataset.salarymateSection);
      });
      install(document);
      const main=document.getElementById('mainViewport');
      if(main)new MutationObserver(()=>install(main)).observe(main,{childList:true,subtree:true});
    },{once:true});
  } else if(current==='v5'){
    window.addEventListener('load',()=>{
      if(sessionStorage.getItem('salarymate_open_classic_help')){
        sessionStorage.removeItem('salarymate_open_classic_help');
        document.querySelector('[data-action="open-legal"]')?.click();
      }
    },{once:true});
  }
  /* ---------- 載入介面：只解析選到的那一個 ---------- */
  var html = null;
  try { var block = document.getElementById('smx-ui-' + current); html = block ? JSON.parse(block.textContent) : null; } catch (err) { html = null; }
  document.write(html || '<title>SalaryMate</title></head><body><p style="font:16px system-ui;padding:24px">介面資料讀取失敗，請重新下載這個檔案。</p></body></html>');
})();
