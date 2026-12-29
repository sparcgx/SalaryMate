// Only bonus estimates use this module. A simulation never posts a payslip.
(function installYearEnd871(root) {
  'use strict';
  const number = x => Number.isFinite(+x) ? +x : 0;
  const positive = x => Math.max(0, number(x));
  const amount = x => Math.round(positive(x));
  const fmt = n => amount(n).toLocaleString('zh-TW');
  const validDate = d => typeof d === 'string' && /^(19|20|21|22)\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  function date(r) {
    if (validDate(r?.payDate)) return r.payDate;
    const first = r?.year + '-' + String(r?.month).padStart(2,'0') + '-01';
    return validDate(first) ? first : '';
  }
  const modes = ['fixed','base','meal'];
  function preferred(company) {
    const mode = company?.annualPayTables?.yearEndBasis;
    return modes.includes(mode) ? mode : 'meal';
  }
  function remember(company, mode) {
    if (company && modes.includes(mode)) company.annualPayTables = {...company.annualPayTables, yearEndBasis:mode};
  }
  function payProfile(state, company, end) {
    const c = company || {};
    const latest = (state.salaryAdjustments || []).filter(a => a?.companyId === c.id && validDate(a.effectiveDate) && a.effectiveDate <= end)
      .sort((a,b) => a.effectiveDate.localeCompare(b.effectiveDate) || String(a.id).localeCompare(String(b.id))).at(-1);
    const p = {...c, ...latest};
    const base = p.employmentMode === 'dispatch_hourly'
      ? amount(number(p.baseHourlyRate) * number(p.regularHours ?? p.defaultRegularHours ?? 174))
      : positive(p.baseSalary);
    const items = Array.isArray(p.fixedEarnings) ? p.fixedEarnings : [];
    const extra = (field,key) => items.some(x => x?.id === key) ? 0 : number(p[field]);
    const meal = base + positive(p.mealAllowance);
    const fixed = meal + number(p.positionAllowance) + extra('attendanceBonus','smx-attendance') +
      extra('nightAllowance','smx-night') + items.reduce((s,x) => s + number(x?.amount), 0);
    return {base, meal, fixed};
  }
  function options(mode, amounts, classic=false) {
    const labels = {fixed:'經常性全薪',base:'本薪／底薪',meal:'本薪＋伙食津貼'};
    return modes.map(key => `<option value="${key}" ${mode===key?'selected':''}>${labels[key]} $${fmt(amounts[key])}</option>`).join('') +
      (classic ? `<option value="custom" ${mode==='custom'?'selected':''}>自訂金額</option>` : '');
  }
  const payment = (draft, year) => validDate(draft.paymentDate) ? draft.paymentDate : year+'-12-31';
  function inputs(fd, old, year) {
    const raw = fd.get('paymentDate');
    const paymentDate = validDate(raw) ? raw : '';
    const prior = fd.get('priorBonus');
    const reset = (paymentDate || year+'-12-31') !== payment(old,year);
    return {paymentDate, insuredAmount:amount(fd.get('insuredAmount')) || '',
      priorBonus:reset || prior == null || prior === '' ? '' : amount(prior)};
  }
  function context(state, company, draft, year) {
    const day = payment(draft,year), payYear = +day.slice(0,4);
    const threshold = root.SalaryMatePeriods.threshold(payYear);
    const wage = payProfile(state,company,day).fixed;
    const bracket = root.SalaryMateReference?.insurance?.(wage,'一般勞工',payYear);
    const insured = amount(draft.insuredAmount) || amount(bracket?.healthGrade);
    const autoPrior = (state.records || []).reduce((sum,r) => {
      if (!company || r?.companyId !== company.id || !positive(r.bonus)) return sum;
      const paid = date(r);
      return paid && paid < day && +paid.slice(0,4) === payYear ? sum + amount(r.bonus) : sum;
    },0);
    const prior = draft.priorBonus == null || draft.priorBonus === '' ? autoPrior : amount(draft.priorBonus);
    return {day, payYear, threshold, insured, prior, autoPrior,
      estimated:!amount(draft.insuredAmount), rate:payYear>=2021 ? 211 : payYear>=2016 ? 191 : payYear>=2013 ? 200 : 0};
  }
  // Taiwan resident, non-monthly pay. Tax drops fractions of a dollar.
  // Supplementary NHI rounds each payment, without the dividend minimum.
  function deductions(gross, threshold, rate, ctx) {
    const bonus = amount(gross);
    const tax = bonus >= threshold ? Math.floor(bonus * Math.min(100,positive(rate)) / 100) : 0;
    const feeBase = ctx?.insured ? Math.min(bonus,1e7,Math.max(0,ctx.prior + bonus - 4*ctx.insured)) : 0;
    const premium = feeBase ? Math.round(feeBase * ctx.rate / 10000) : 0;
    return {tax, feeBase, premium, net:bonus-tax-premium};
  }
  function simulation(state, company, draft, year) {
    const amounts = payProfile(state,company,year+'-12-31');
    const ctx = context(state,company,draft,year);
    const basis = amounts[modes.includes(draft.baseMode) ? draft.baseMode : 'fixed'];
    const gross = amount(basis * number(draft.months ?? 2.5));
    return {amounts, ctx, basis, gross, ...deductions(gross,ctx.threshold.value,draft.rate ?? 5,ctx)};
  }
  function fields(draft, ctx, view) {
    const cl = view===7 ? 'input' : view===6 ? 'input-field' : 'field';
    const label = view===7 ? 'field' : view===6 ? 'field-group' : '';
    const wrap = (title,content) => `<label class="${label} ye871-field"><span class="field-label">${title}</span>${content}</label>`;
    const numeric = (key,value,auto,min) => `<input class="${cl}" type="number" inputmode="numeric" min="${min}" step="1" name="${key}" value="${value}" placeholder="自動 ${fmt(auto)}">`;
    return wrap('預計給付日',`<input class="${cl}" type="date" min="1900-01-01" max="2200-12-31" name="paymentDate" value="${ctx.day}">`) +
      wrap('健保投保金額',numeric('insuredAmount',amount(draft.insuredAmount)||'',ctx.insured,1)) +
      wrap('同年已發獎金（不含本次）',numeric('priorBonus',draft.priorBonus == null || draft.priorBonus === '' ? '' : amount(draft.priorBonus),ctx.autoPrior,0));
  }
  function explain(ctx, feeBase) {
    return `<div class="ye871-note"><p>${ctx.payYear} 年給付 · 境內居住者非每月薪資，單次達 $${fmt(ctx.threshold.value)} 按全額預扣 5%${ctx.threshold.known?'':'（門檻暫估，請核實）'}。試算不計入已入帳所得。</p>
      <p>投保金額${ctx.estimated?'暫估':''} $${fmt(ctx.insured)}，同年已發 $${fmt(ctx.prior)}。本次超過四倍投保金額的計費部分 $${fmt(feeBase)} × ${ctx.rate/100}%。</p>
      <p>空白時依固定薪資估算投保級距，累計同公司給付日前薪資單的獎金。請按給付當月投保額及未計入投保額的獎勵性獎金核對。同日或另發獎金請手動補入。調整給付日後，累計金額會重新帶入。</p></div>`;
  }
  root.SMYearEnd871 = Object.freeze({date,preferred,remember,payProfile,options,payment,inputs,context,deductions,simulation,fields,explain});
})(window);
