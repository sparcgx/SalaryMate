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
