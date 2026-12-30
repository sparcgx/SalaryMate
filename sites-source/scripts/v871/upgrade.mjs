import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {patchAnnual} from './annual.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const hash = text => "'sha256-"+createHash('sha256').update(text.replace(/\r\n?/g,'\n')).digest('base64')+"'";
const scripts = text => [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
function once(text, from, to) {
  const pieces = text.split(from);
  if (pieces.length !== 2) throw Error('Expected one anchor, found '+(pieces.length-1)+': '+from.slice(0,100));
  return pieces.join(to);
}
function range(text, start, end, replacement) {
  const a=text.indexOf(start), b=text.indexOf(end,a+start.length);
  assert(a>=0 && b>a,'Missing range '+start);
  return text.slice(0,a)+replacement+text.slice(b);
}
const title=['年終獎金試算修正','Year-end bonus calculator fixes'];
const items=[
 ['年終預設採本薪＋伙食津貼，依公司記住計算基準。','Use base pay plus the meal allowance by default and remember the basis per employer.'],
 ['依給付年度計算預扣稅、健保補充保費與實領，已存薪資和年終紀錄保持原樣。','Calculate withholding, supplementary NHI and net pay by payment year. Preserve existing payroll and bonus records.'],
 ['封裝 2 修正每日投資快照儲存時，月薪紀錄的零工時被改為 174 小時的問題。','Build 2 preserves zero regular hours in monthly payroll when saving daily investment snapshots.']
];
function version(s) {
  const list=s.match(/\[\["v8\.7\.0".*?\]\]\]/)?.[0];
  const prev='  {"version":"8.7.0","date":"2026-12-29"';
  if(list)s=once(s,list,'@@YE_HISTORY@@');
  if(s.includes(prev))s=once(s,prev,'@@YE_PREV@@');
  s=s.replaceAll('8.7.0','8.7.1').replaceAll('v8.7.1-desktop.1','v8.7.1-desktop.2');
  if(list)s=once(s,'@@YE_HISTORY@@',JSON.stringify([['v8.7.1',title[0],'2026-12-30',true,items.map(a=>a[0])],...JSON.parse(list).map(r=>{r[3]=false;return r})]));
  if(s.includes('@@YE_PREV@@'))s=once(s,'@@YE_PREV@@','  '+JSON.stringify({version:'8.7.1',date:'2026-12-30',title,items})+',\n'+prev);
  return s;
}
export function patchClassic871(input) {
  // The separate native release history is already populated by desktop-871.
  let s=input.includes("version:'8.7.0',package:1") ? input.replaceAll(/^(?!\s*\{version:).*8\.7\.0.*$/gm,line=>line.replaceAll('8.7.0','8.7.1')) : version(input);
  s=once(s,"['base', 'fixed', 'custom'].includes(record.baseMode)", "['base', 'fixed', 'meal', 'custom'].includes(record.baseMode)");
  s=once(s,"id: String(record.id || newId('yearend')),",`...record, id: String(record.id || newId('yearend')),`);
  s=once(s,"baseMode: 'base',","baseMode: SMYearEnd871.preferred(company),");
  s=once(s,"selectedGradeId: 'grade_a',","selectedGradeId: 'no_merit',");
  s=once(s,'const selectedGradeId = grades.some','const selectedGradeId = record.selectedGradeId === "no_merit" ? "no_merit" : grades.some');
  s=once(s,'const gradeOptions = normalizeYearEndGrades(draft.gradeRules)',`const gradeOptions = '<option value="no_merit" '+(draft.selectedGradeId==='no_merit'?'selected':'')+'>不另計績效</option>'+normalizeYearEndGrades(draft.gradeRules)`);
  s=once(s,'const selectedGrade = grades.find',`const selectedGrade = draft?.selectedGradeId==='no_merit' ? {name:'不另計績效',multiplier:0} : grades.find`);
  s=once(s,"const baseAmount = draft?.baseMode === 'fixed'",`const baseAmount = draft?.baseMode === 'meal'
        ? Math.max(0,salaryProfileBasePay(profile)) + Math.max(0,numberValue(profile.mealAllowance))
        : draft?.baseMode === 'fixed'`);
  s=range(s,'const withholding = grossBonus >= threshold','        profile,',`const ctx = SMYearEnd871.context(state, company, draft, draft.year);
      const {tax:withholding,premium,feeBase,net} = SMYearEnd871.deductions(grossBonus,threshold,draft.withholdingRate,ctx);
      return {
        ctx,premium,feeBase,
`);
  s=once(s,'netBonus: grossBonus - withholding','netBonus: net');
  s=s.replaceAll('預估總額扣除預扣稅','扣除預扣稅及健保補充保費').replace('Estimated gross payment minus withholding','Gross less tax and supplementary NHI');
  const total='<div class="summary-grand"><span>預估實領</span><strong>$${money(result.netBonus)}';
  s=once(s,total,'<div class="summary-row"><span>健保補充保費</span><b class="text-rose">−$${money(result.premium)}</b></div>\n          '+total);
  s=range(s,'<b>公式：</b>（計算基數 × 固定月數','</div>`;', '${SMYearEnd871.explain(result.ctx,result.feeBase)}（固定月數＋績效月數）× 基準，加上額外調整後按年資比例計算。自訂扣繳值優先，預扣不等於年度應納稅額。');
  s=once(s,'既有試算：總金額 > 86,001 時估列 5%','境內居住者非每月給付薪資達給付年度起扣標準時預扣 5%');
  s=s.replaceAll('此為既有公司規則試算，非通用法定扣繳門檻。實際扣繳','實際扣繳');
  s=once(s,'threshold: draft?.withholdingThreshold, rate: draft?.withholdingRate,','threshold: draft?.withholdingThreshold, rate: draft?.withholdingRate, bonusContext: draft ? SMYearEnd871.context(state,company,draft,draft.year) : null,');
  s=range(s,'<label><span class="field-label">計算基數</span><select class="field-select" name="baseMode">','</select></label>',`<label class="ye871-basis"><span class="field-label">計算基準</span><select class="field-select" name="baseMode">\${SMYearEnd871.options(draft.baseMode,{base:salaryProfileBasePay(profile),fixed:salaryProfileTotal(profile),meal:salaryProfileBasePay(profile)+Math.max(0,numberValue(profile.mealAllowance))},true)}`);
  const field='<label><span class="field-label">自訂預扣稅門檻';
  s=once(s,field,'${SMYearEnd871.fields(draft,SMYearEnd871.context(state,company,draft,draft.year),5)}\n              '+field);
  s=once(s,'SalaryMatePeriods.threshold(draft.year).known','SalaryMatePeriods.threshold(+SMYearEnd871.payment(draft,draft.year).slice(0,4)).known');
  s=once(s,'ui.yearEndDraft = normalizeYearEndEstimate({',`const paymentFields = SMYearEnd871.inputs(data,ui.yearEndDraft,ui.selectedYear);
      const prevDay=SMYearEnd871.payment(ui.yearEndDraft,ui.selectedYear), nextDay=SMYearEnd871.payment(paymentFields,ui.selectedYear);
      if(prevDay!==nextDay){
        form.elements.priorBonus.value='';
        if(+data.get('withholdingThreshold')===SalaryMatePeriods.threshold(+prevDay.slice(0,4)).value){
          const auto=SalaryMatePeriods.threshold(+nextDay.slice(0,4)).value;
          data.set('withholdingThreshold',String(auto)); form.elements.withholdingThreshold.value=auto;
        }
      }
      ui.yearEndDraft = normalizeYearEndEstimate({`);
  s=once(s,"baseMode: data.get('baseMode'),","...paymentFields, baseMode: data.get('baseMode'),");
  s=once(s,'results.innerHTML = yearEndResultsHtml(draft, company);',`results.innerHTML = yearEndResultsHtml(draft, company);
        const ctx=SMYearEnd871.context(state,company,draft,draft.year);
        const fields=$('#yearEndForm').elements;
        fields.priorBonus.placeholder='自動 '+money(ctx.autoPrior);
        fields.insuredAmount.placeholder='自動 '+money(ctx.insured);`);
  s=once(s,'if (duplicateIndex >= 0) state.yearEndEstimates[duplicateIndex] = draft;',`SMYearEnd871.remember(getCompany(draft.companyId),draft.baseMode);
        if (duplicateIndex >= 0) state.yearEndEstimates[duplicateIndex] = draft;`);
  // Deduplicate a confirmation, not two independent imports in quick succession.
  s=once(s,"const commitBackupImport = (imported,mode,kept) => {","const commitBackupImport = (imported,mode,kept,token) => {");
  s=once(s,"const lock = 'restore:commit';","const lock = 'restore:commit:' + token;");
  s=once(s,"commitBackupImport(candidate,mode,review.kept);","commitBackupImport(candidate,mode,review.kept,token);");
  for(const k of ['premium','withholding']){
    s=once(s,'−$${money(result.'+k+')}','${result.'+k+'?"−":""}$${money(result.'+k+')}');
  }
  return patchAnnual(s,5);
}
function modern(input,id){
  let s=version(input);
  // A v5 monthly ledger may explicitly store 0. A background investment
  // snapshot saves the entire ledger, so this field must survive hydration.
  // Keep dispatch-hourly defaults and all pay calculations unchanged.
  s=once(s,'const regHours = num(r.regularHours || 174);',
    "const regHours = mode === 'monthly' && r.regularHours === 0 ? 0 : num(r.regularHours || 174);");
  s=once(s,"{baseMode:'fixed',months:2.5,rate:5}","{baseMode:SMYearEnd871.preferred(company),months:2.5,rate:5}");
  s=range(s,'const record={companyId:company.id,year:Number(ui.selectedYear),','      function mergeCompanyYears',`const previous=simFor(company);
        const day=SMYearEnd871.inputs(fd,previous,ui.selectedYear);
        const year=Number(ui.selectedYear);
        const record={companyId:company.id,year,...day,
          baseMode:['base','fixed','meal'].includes(fd.get('baseMode'))?fd.get('baseMode'):'meal',
          months:clamp(num(fd.get('months')),0,24),
          threshold:SalaryMatePeriods.threshold(+SMYearEnd871.payment(day,year).slice(0,4)).value,rate:previous.rate??5};
        const before=state.yearEndEstimates, book=company.annualPayTables;
        const index=before.findIndex(x=>simKey(x)===simKey(record));
        state.yearEndEstimates=before.slice();
        if(index<0)state.yearEndEstimates.push(record);
        else state.yearEndEstimates[index]={...before[index],...record};
        SMYearEnd871.remember(company,record.baseMode);
        if(saveToStorage())return true;
        state.yearEndEstimates=before;
        if(book===undefined)delete company.annualPayTables;else company.annualPayTables=book;
        showToast('無法儲存年終試算，已保留原設定。');
        return false;
      }
`);
  // Keep pay tables (including the company preference) when editing a company.
  const companyId="id: editId || uid('comp'),";
  s=once(s,companyId,companyId+"\n            ...(editId && state.companies.find(c=>c.id===editId)?.annualPayTables ? {annualPayTables:state.companies.find(c=>c.id===editId).annualPayTables} : {}),");
  s=range(s,'function renderYearEndSubView() {','        return `',`function renderYearEndSubView() {
        const comp = getActiveCompany(), est = simFor(comp);
        const {amounts,ctx,basis:basisVal,gross:grossBonus,tax:withheldTax,premium,feeBase,net:netBonus}=SMYearEnd871.simulation(state,comp,est,ui.selectedYear);
        const thr=ctx.threshold;

`);
  s=once(s,"base: comp ? (est.baseMode === 'base' ? companyBasePay(comp) : companyFixedTotal(comp)) : null", "base: comp ? basisVal : null, bonusContext:ctx");
  s=once(s,id===6?'${ui.selectedYear} 年單次給付達':'${ui.selectedYear} 年非固定薪資單次給付達','${ctx.payYear} 年非每月給付達');
  s=range(s,'<option value="fixed" ${est.baseMode','</select>','${SMYearEnd871.options(est.baseMode,amounts)}');

  const formEnd=s.indexOf('</form>',s.indexOf('<form id="yearEndSimForm"'));
  assert(formEnd>0);
  s=s.slice(0,formEnd)+'${SMYearEnd871.fields(est,ctx,'+id+')}\n              '+s.slice(formEnd);
  const taxRow=id===6?'<div class="receipt-row"><span>預估預扣所得稅（':'<div class="srow"><span>預扣所得稅（';
  s=once(s,taxRow,(id===6?'<div class="receipt-row"><span>健保補充保費</span><b class="num" style="color:var(--rose)">-$${fmtMoney(premium)}</b></div>':'<div class="srow"><span>健保補充保費</span><b>${moneyMinus(premium)}</b></div>')+'\n                '+taxRow);
  const end=s.indexOf('</section>`;',formEnd);
  assert(end>0);
  s=s.slice(0,end)+'${SMYearEnd871.explain(ctx,feeBase)}\n            '+s.slice(end);
  // Update summaries without destroying the focused numeric/date input mid-edit.
  s=range(s,"if(!saveSimulation(fd))return;","        } else if (e.target.closest('#divForecastSimForm'))",`if(!form.checkValidity())return;
          if(!saveSimulation(fd)){ renderApp(); return; }
          const temp=document.createElement('template');
          temp.innerHTML=renderYearEndSubView();
          const fresh=temp.content.querySelector('#yearEndSimForm');
          const table=document.querySelector('[data-pay-page="bonus"]');
          if(table)table.replaceWith(temp.content.querySelector('[data-pay-page="bonus"]'));
          if(e.target.name==='paymentDate')form.elements.priorBonus.value=fresh.elements.priorBonus.value;
          for(const key of ['priorBonus','insuredAmount'])form.elements[key].placeholder=fresh.elements[key].placeholder;
          const panel=form.parentElement;
          // Preserve the form to allow decimal input.
          for(const el of [...panel.children])if(el!==form)el.remove();
          while(fresh.previousElementSibling)panel.prepend(fresh.previousElementSibling);
          while(fresh.nextElementSibling)panel.append(fresh.nextElementSibling);
`);
  if(id===6)for(const k of ['premium','withheldTax']){
    s=once(s,'-$${fmtMoney('+k+')}','${'+k+'?"−":""}$${fmtMoney('+k+')}');
  }
  return patchAnnual(s,id);
}

function shell(input) {
  let s=version(input);
  s=once(s,'APK v7.7.8 · 新功能請使用網頁版','薪伴 v8.7.1 · 與舊版並存，請先匯出備份');
  s=once(s,"title: year + ' 年度回顧', desc: desc","title: year + ' 年度回顧（按計薪月）', desc: desc");
  s=once(s,"年還沒有薪資單，記下之後就能看回顧。","計薪年度還沒有薪資單。跨年入帳請看下方所得統計。");
  s=once(s,'known:y>=2020&&y<=2026','known:y>=2020&&y<=2027');
  s=once(s,'健保署尚未公告 116 年分級表，依最低工資 30,900 元推算','依健保署 116 年受僱者負擔金額表草案估算，請核對實際投保額');
  s=once(s,'function estimate(base, fixed, merit, threshold, rate) {','function estimate(base, fixed, merit, threshold, rate, ctx) {');
  s=range(s,'const tax = gross == null || threshold == null','  function bonusValues',`const d = gross == null || threshold == null || rate == null ? null : root.SMYearEnd871.deductions(gross,threshold,rate,ctx);
    return {fixedPay:f == null ? null : Math.round(f), meritPay:m == null ? null : Math.round(m), gross, tax:d?.tax??null, premium:d?.premium??null, net:d?.net??null};
  }
`);
  s=once(s,'estimate(base,fixed,merit,threshold,rate);','estimate(base,fixed,merit,threshold,rate,ctx.bonusContext);');
  s=once(s,'${fmt(v.tax)}</td><td class="sm-net">','${fmt(v.tax)}</td><td>${fmt(v.premium)}</td><td class="sm-net">');
  s=once(s,'>預扣稅金</th><th rowspan="2" scope="col">預估實領','>預扣稅金</th><th rowspan="2" scope="col">補充保費</th><th rowspan="2" scope="col">預估實領');
  s=once(s,'計算基數 ${fmt(base)} 元。預扣前合計達','${amount(yearData(book,ctx.year).bonus?.base)==null?"依下方試算基準":"沿用總表自訂基準"} ${fmt(base)} 元。預扣前合計達');
  s=once(s,"patch.bonus={base:num('base'),threshold:num('threshold'),rate:num('rate'),",`const override = key => amount(old.bonus?.[key])==null && num(key)===amount(ctx[key]) ? null : num(key);
      patch.bonus={base:override('base'),threshold:override('threshold'),rate:override('rate'),`);
  s=once(s,'function collect(form,kind,previous,year)','function collect(form,kind,previous,year,ctx)');
  s=once(s,'collect(form,kind,book,year)','collect(form,kind,book,year,ctx)');
  s=range(s,'function yearBonus(api,c,y){','  function annual(api,c,y,selected,entry){',`function yearBonus(api,c,y){
    const classic=api.view===5, state=api.state();
    const paid=list(state.yearEndEstimates).filter(r=>{
      if(!r || !!r.id!==classic || (r.companyId||r.legacyCompany)!==c.id)return false;
      return +root.SMYearEnd871.payment(r,r.year||r.legacyYear).slice(0,4)===+y;
    });
    if(!paid.length)return null;
    // An explicitly saved simulation supersedes the same undated legacy draft.
    return [...new Set(paid.map(r=>+(r.year||r.legacyYear)))].reduce((total,year)=>{
      const r=paid.find(x=>+x.year===year)||paid.find(x=>+x.legacyYear===year);
      return total+(classic?n(api.yearEnd(r,c)):root.SMYearEnd871.simulation(state,c,r,year).net);
    },0);
  }
`);
  s=once(s,'const styles = `\n.sm-pay{','const styles = `\n'+read('year-end.css')+'\n.sm-pay{');
  return read('year-end.js')+'\n'+patchAnnual(s,0);
}

export function upgrade871(input){
  const ids=[];
  let html=input.replace(/(<script type="application\/json" id="smx-ui-v([567])">)(.*?)<\/script>/gs,(_,open,id,data)=>{
    ids.push(id);
    const original=JSON.parse(data);
    let view=id==='5'?patchClassic871(original):modern(original,+id);
    const before=scripts(original),after=scripts(view);
    assert.equal(before.length,after.length);
    before.forEach((x,i)=>{if(x!==after[i])view=view.replaceAll(hash(x),hash(after[i]))});
    return open+JSON.stringify(view).replaceAll('</','<\\/')+'</script>';
  });
  assert.equal(ids.sort().join(''),'567');
  const original=html.match(/<script id="smx-shell">([\s\S]*?)<\/script>/)[1];
  return once(html,original,shell(original));
}
