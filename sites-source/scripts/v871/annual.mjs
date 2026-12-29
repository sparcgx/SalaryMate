// An actual bonus belongs to its payslip. The ledger has one pay date and one
// set of deductions per slip. Keep payroll / attendance periods untouched.
function paidPeriod871(r) {
  const date = window.SMYearEnd871.date(r);
  return date ? {year: +date.slice(0, 4), month: +date.slice(5, 7)}
              : {year: +r.year, month: +r.month};
}
function paidRecords871(year = ui.selectedYear, through = 12) {
  return state.records.filter(r => {
    if (ui.companyFilter !== 'ALL' && r.companyId !== ui.companyFilter) return false;
    const p = paidPeriod871(r);
    return p.year === +year && p.month >= 1 && p.month <= through;
  });
}
const helpers = [paidPeriod871, paidRecords871].join('\n') + '\n';
const basis = '薪資與獎金依入帳日統計，未填時沿用計薪年月。年終試算不列入所得。';

function once(source, anchor, replacement) {
  const parts = source.split(anchor);
  if (parts.length !== 2) throw Error('Annual 8.7.1 anchor ' + (parts.length - 1) + ' × ' + anchor.slice(0, 80));
  return parts.join(replacement);
}

// The annual statement covers the whole year. Only the comparison / period
// subtotals use the cutoff. Keep the original payroll-month analysis in the
// detailed report, including overtime, leave and comp time.
function paidComparison871(year, throughMonth) {
  const slips = [...paidRecords871(year, throughMonth), ...paidRecords871(year - 1, throughMonth)];
  return window.SalaryMateAnnual.analyze(slips.map(r => ({...r, ...paidPeriod871(r)})),
    {year, throughMonth, companyId: ui.companyFilter});
}
function paidSummary871(data) {
  const t = taxStats(data.throughMonth);
  return '<p><b>依入帳日統計（1～' + data.throughMonth + ' 月）</b>　應發 ' + annualMoney(t.gross)
    + '（含獎金欄 ' + annualMoney(t.bonus) + '）　估算薪資所得 ' + annualMoney(t.taxable)
    + '　已預扣 ' + annualMoney(t.tax) + '　薪資實領 ' + annualMoney(t.net)
    + '。未填入帳日沿用計薪年月，年終試算不計入。</p>';
}
function classic(s) {
  const start = 'const taxStats = () => {';
  const i = s.indexOf(start), j = s.indexOf('const overtimeForScope =', i);
  if (i < 0 || j <= i) throw Error('Missing v5 tax stats');
  const original = s.slice(i, j);
  let tax = once(original, start, 'const taxStats = (throughMonth = 12) => {');
  tax = once(tax, 'filteredRecords().forEach((record) => {',
    'const paid = paidRecords871(ui.selectedYear, throughMonth);\n      paid.forEach((record) => {');
  tax = once(tax, 'taxable: rows.reduce(', `gross: paid.reduce((sum, r) => sum + gross(r), 0),
        bonus: paid.reduce((sum, r) => sum + numberValue(r.bonus), 0),
        net: paid.reduce((sum, r) => sum + mainNet(r), 0),
        taxable: rows.reduce(`);
  s = once(s, original, helpers + paidComparison871 + '\n' + paidSummary871 + '\n' + tax);
  const years = '...state.records.map((record) => Number(record.year)),';
  s = once(s, years, years + '\n        ...state.records.map(r => paidPeriod871(r).year).filter(Boolean),');
  s = once(s, '彙整各發薪公司薪資所得、預扣稅與勞退自提，供申報前核對。</p>', basis + '</p>');
  s = once(s, '年度同期比較與收入結構</h3>', '依計薪月比較與分析收入</h3>');
  s = once(s, '年度總覽\',v5Button(', '年度總覽（計薪月）\',v5Button(');
  s = once(s, '${escapeHtml(annualCoverageText(data))}</p><table><caption>已登錄收入摘要',
    '${escapeHtml(annualCoverageText(data))}</p>${paidSummary871(data)}<table><caption>已登錄收入摘要（計薪月）');
  const csv = 'downloadBlob(window.SalaryMateAnnual.csv(rows),\'text/csv;charset=utf-8\',`SalaryMate_${data.year}_01-';
  s = once(s, csv, `const paid = taxStats(data.throughMonth);
      rows.push([], ['給付年度','截止月','薪資應發','其中獎金欄','估算薪資所得','已預扣所得稅','薪資實領'],
        [data.year, data.throughMonth, paid.gross, paid.bonus, paid.taxable, paid.tax, paid.net], ['${basis}']);
      ` + csv);
  // Older native startup sources may use only the fallback renderTax page.
  if (s.includes('const v5TaxPageAll =')) {
    s = once(s, 'withAllCompanies(() => filteredRecords().length)', 'withAllCompanies(() => paidRecords871().length)');
    s = once(s, 'const stats = taxStats(), data = annualAnalysisData(), year = Number(ui.selectedYear);',
      `const stats = taxStats(), payroll = annualAnalysisData(), year = Number(ui.selectedYear);
      const data = paidComparison871(year, payroll.throughMonth);`);
    s = once(s, '彙整這一年所有發薪公司的薪資所得、預扣稅與勞退自提，供申報前核對扣繳憑單；不受上方「目前公司」選擇影響。',
      '彙整全部發薪公司。' + basis);
    s = once(s, '年度、全部發薪公司`', '年度、全部發薪公司。全年應發 ${annualMoney(stats.gross)}（含獎金欄 ${annualMoney(stats.bonus)}），薪資實領 ${annualMoney(stats.net)}`');
    s = once(s, 'title: `同期比較（1～${data.throughMonth} 月）`', 'title: `依入帳日比較（1～${data.throughMonth} 月）`');
    s = once(s, '薪資、加班、請假與補休在各月份的分布。', '這裡依計薪月分析薪資、加班、請假與補休。');
    s = once(s, '${annualStructureHtml(data)}${annualMonthlyTable(data)}</details>', '${annualStructureHtml(payroll)}${annualMonthlyTable(payroll)}</details>');
  } else {
    // Native classic has no shared settings builder. The same analysis widget
    // appears under both income overview and tax, so only project tax rows.
    const a = s.indexOf('const renderAnnualAnalysis = () => {'), b = s.indexOf('const previewAnnualReport =', a);
    if (a < 0 || b < 0) throw Error('Missing native comparison');
    const original = s.slice(a, b);
    let widget = once(original, 'const renderAnnualAnalysis = () => {', 'const renderAnnualAnalysis = (byPayment = false) => {');
    widget = once(widget, 'const data=annualAnalysisData();',
      'const payroll=annualAnalysisData(), data=byPayment ? {...paidComparison871(payroll.year,payroll.throughMonth),scopeName:payroll.scopeName} : payroll;');
    widget = once(widget, '依計薪月比較與分析收入', "${byPayment?'依入帳日比較與分析收入':'依計薪月比較與分析收入'}");
    widget = once(widget, '查看月度明細與工時摘要', '查看計薪月明細與工時摘要');
    widget = once(widget, '${annualMonthlyTable(data)}', '${annualMonthlyTable(payroll)}');
    s = once(s, original, widget);
    const taxPage = s.slice(s.indexOf('const renderTax = () => {'), s.indexOf('全年所得與扣繳摘要</h3>'));
    s = once(s, taxPage, once(taxPage, '${renderAnnualAnalysis()}', '${renderAnnualAnalysis(true)}'));
    s = once(s, '${ui.selectedYear} 年全部月份；公司篩選相同，上方同期比較依指定截止月計算。',
      '${ui.selectedYear} 年應發 ${annualMoney(stats.gross)}（含獎金欄 ${annualMoney(stats.bonus)}），實領 ${annualMoney(stats.net)}。上方比較依指定截止月計算。');
    s = once(s, "const header = ['年份','月份','發薪公司','計薪方式',",
      "const byPayment = ui.tab === 'tax' && v5.annualTab === 'tax';\n      const header = [byPayment?'計薪年份':'年份',byPayment?'計薪月份':'月份','發薪公司','計薪方式',");
    s = once(s, 'const rows = sortedRecords().map((record) => [record.year, record.month,',
      'const rows = sortedRecords(byPayment ? paidRecords871() : undefined).map((record) => [record.year, record.month,');
    s = once(s, '${ui.selectedYear}_salary_records.csv', "${ui.selectedYear}_${byPayment?'paid_':''}salary_records.csv");
  }
  return s;
}

function family(s, id) {
  const marker = 'function getScopedRecords(year = ui.selectedYear) {';
  s = once(s, marker, helpers + marker);
  const years = 'for(const r of state.yearEndEstimates) add(r?.year);';
  s = once(s, years, years + '\n        for(const r of state.records) add(paidPeriod871(r).year);');
  s = once(s, 'fn: { getScopedRecords, calcTaxableSalary,', 'fn: { getScopedRecords, paidRecords871, calcTaxableSalary,');
  s = once(s, '${getScopedRecords(year).length} 張薪資單', '${paidRecords871(year).length} 張薪資單');
  s = once(s, 'const records = getScopedRecords(ui.selectedYear);', 'const records = paidRecords871();');
  s = once(s, 'const curScopeRecs = records.filter(r => r.month <= cutoff);', 'const curScopeRecs = paidRecords871(ui.selectedYear, cutoff);');
  s = once(s, 'const prevScopeRecs = getScopedRecords(Number(ui.selectedYear) - 1).filter(r => r.month <= cutoff);',
    'const prevScopeRecs = paidRecords871(Number(ui.selectedYear) - 1, cutoff);');
  s = once(s, '計薪月數', '薪資單數');
  s = once(s, '${row.count} 個月', '${row.count} 張');
  const description = id === 6 ? '支援指定截止月份與去年同期比較，' : '課稅所得已扣除免稅伙食津貼';
  s = once(s, description, basis + description);
  s = once(s, 'const recs = getScopedRecords(ui.selectedYear);',
    `const byPayment = ui.tab === 'annual' && ui.annualSubTab === 'tax';
        const recs = byPayment ? paidRecords871().sort((a,b) => paidPeriod871(b).month - paidPeriod871(a).month) : getScopedRecords(ui.selectedYear);`);
  const header = "const rows = [['年份', '月份', '入帳日',";
  s = once(s, header, "const rows = [[byPayment ? '計薪年份' : '年份', byPayment ? '計薪月份' : '月份', '入帳日',");
  s = once(s, '`SalaryMate_${ui.selectedYear}_薪資明細.csv`', "`SalaryMate_${ui.selectedYear}_${byPayment ? '給付年度' : ''}薪資明細.csv`");
  return s;
}

function shell(s) {
  s = once(s, 'var records = f.getScopedRecords(year);', 'var records = f.paidRecords871(year);');
  s = once(s, 'var cur = records.filter(function (r) { return r.month <= cutoff; }), prev = f.getScopedRecords(year - 1).filter(function (r) { return r.month <= cutoff; });',
    'var cur = f.paidRecords871(year, cutoff), prev = f.paidRecords871(year - 1, cutoff);');
  s = once(s, '計薪月數', '薪資單數');
  s = once(s, "r.count + ' 個月', money(r.gross)", "r.count + ' 張', money(r.gross)");
  s = once(s, "tot('count') + ' 個月', money(tot('gross'))", "tot('count') + ' 張', money(tot('gross'))");
  s = once(s, '課稅所得已扣除免稅伙食津貼', basis + '課稅所得已扣除免稅伙食津貼');
  s = once(s, '每家發薪公司一列，金額與扣繳憑單逐欄對照。', "全年應發 ' + money(tot('gross')) + '（含獎金欄 ' + money(sum(records, function(r){return r.bonus;})) + '），請與扣繳憑單對照。");
  return s;
}

export function patchAnnual(s, id) {
  switch (+id) {
    case 0: return shell(s);
    case 5: return classic(s);
    case 6: case 7: return family(s, +id);
    default: throw Error('Unexpected annual view ' + id);
  }
}
