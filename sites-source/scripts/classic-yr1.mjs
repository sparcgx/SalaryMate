// Port of the verified YR1 classic changes. Preserve all native hooks and unrelated
// source bytes. The assembler will hash the final inline scripts for its own CSP.
const classicPatches = [
  ["v5.date=button.dataset.date;const p=parseDateParts(v5.date);v5.month=p.month;ui.selectedYear=p.year;", "const p=parseDateParts(button.dataset.date);if(p.year!==Number(ui.selectedYear)&&!commitUiPreferencePatch({selectedYear:p.year}))return;v5.date=button.dataset.date;v5.month=p.month;", 1],
  ["        currentYear,\n        ui.selectedYear,", "        currentYear-1, currentYear, currentYear+1,\n        ...state.companies.flatMap(c=>Object.keys(c.annualPayTables?.years||{})).map(Number).filter(y=>Number.isInteger(y)&&y>=1900&&y<=2200),\n        ui.selectedYear,", 1],
  ["record.withholdingThreshold ?? 86001", "record.withholdingThreshold ?? SalaryMatePeriods.threshold(record.year || currentYear).value", 1],
  ["<span class=\"field-label\">自訂預扣稅門檻</span>", "<span class=\"field-label\">自訂預扣稅門檻${SalaryMatePeriods.threshold(draft.year).known ? \"\" : \"（預設值沿用前期，請核實給付年度）\"}</span>", 1],
  ["        const dates = enumerateIsoDates(startDate, endDate).filter((date) => record.includeWeekends || !isWeekend(date));", "        const off = SalaryMatePeriods.dayOffLookup();\n        const dates = enumerateIsoDates(startDate, endDate).filter(date => record.includeWeekends || !off(date));", 1],
  ["納入週六、週日", "納入週末及政府放假日", 2],
  ["Include Saturdays and Sundays", "Include weekends and government holidays", 1],
  ["const annual = c ? annualLeaveSummary(c) : null", "const annual = c ? annualLeaveSummary(c, Number(ui.selectedYear)===Number(todayIso().slice(0,4))?todayIso():ui.selectedYear+\"-12-31\") : null", 1],
  ["ui.selectedYear=d.getFullYear();v5.month=", "if(d.getFullYear()!==Number(ui.selectedYear)&&!commitUiPreferencePatch({selectedYear:d.getFullYear()}))return;v5.month=", 1],
  ["v5.date=todayIso();v5.month=Number(v5.date.slice(5,7));ui.selectedYear=Number(v5.date.slice(0,4));renderAll();", "const now=todayIso(),year=Number(now.slice(0,4));if(year!==Number(ui.selectedYear)&&!commitUiPreferencePatch({selectedYear:year}))return;v5.date=now;v5.month=Number(now.slice(5,7));renderAll();", 1],
  ["v5.date=isoDate(d.getFullYear(),d.getMonth()+1,d.getDate());v5.month=d.getMonth()+1;ui.selectedYear=d.getFullYear();", "if(d.getFullYear()!==Number(ui.selectedYear)&&!commitUiPreferencePatch({selectedYear:d.getFullYear()}))return;v5.date=isoDate(d.getFullYear(),d.getMonth()+1,d.getDate());v5.month=d.getMonth()+1;", 1]
];

export function classicYR1(s) {
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  let source = s.replace(/\r\n?/g, '\n');
  for (const [i,[oldText,newText,expected]] of classicPatches.entries()) {
    const before = source.split(oldText).length - 1;
    const after = source.split(newText).length - 1;
    if (before === 0 && after === expected) continue;
    if (before !== expected || after !== 0) {
      throw new Error('Classic rollover patch ' + (i+1) + ' expected ' + expected + ' original matches, found ' + before + ' original and ' + after + ' patched.');
    }
    source = source.split(oldText).join(newText);
  }
  return eol === '\n' ? source : source.replaceAll('\n', eol);
}
